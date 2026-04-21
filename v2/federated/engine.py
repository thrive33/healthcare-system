"""
v2/federated/engine.py
联邦学习 MVP 引擎：
- 患者授权管理（grant/revoke）
- 联邦轮次管理（start/submit/aggregate）
- 隐私保护（裁剪 + 高斯噪声）
- 审计日志
"""
from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Any

import numpy as np

from federated.privacy import clip_update, add_gaussian_noise
from config import FEDERATED_STATE_PATH


@dataclass
class ConsentRecord:
    patient_id: str
    granted: bool
    scope: str = "risk_prediction"
    updated_at: float = field(default_factory=time.time)


@dataclass
class ClientUpdate:
    client_id: str
    num_samples: int
    clipped_delta: np.ndarray


@dataclass
class RoundState:
    round_id: str
    status: str
    selected_clients: List[str]
    min_updates: int
    received_updates: int
    noise_multiplier: float
    clip_norm: float
    started_at: float = field(default_factory=time.time)
    finished_at: Optional[float] = None


@dataclass
class ClientNode:
    client_id: str
    org_name: str
    role: str = "clinic_node"
    status: str = "active"
    registered_at: float = field(default_factory=time.time)
    last_seen_at: Optional[float] = None


class FederatedEngine:
    """联邦学习内存引擎（单机 MVP）"""

    def __init__(self, model_dim: int = 6, state_path: str = FEDERATED_STATE_PATH):
        self.model_dim = model_dim
        self.global_weights = np.zeros(self.model_dim, dtype=np.float64)
        self.consents: Dict[str, ConsentRecord] = {}
        self.audit_logs: List[Dict[str, Any]] = []
        self.registered_clients: Dict[str, ClientNode] = {}

        self.active_round: Optional[RoundState] = None
        self.client_updates: Dict[str, ClientUpdate] = {}
        self.rng = np.random.default_rng(seed=42)
        self.state_path = Path(state_path)

        self._load_state()

    def _log(self, event: str, detail: Dict[str, Any], actor: Optional[Dict[str, str]] = None) -> None:
        self.audit_logs.append(
            {
                "id": uuid.uuid4().hex,
                "event": event,
                "detail": detail,
                "actor": actor or {"role": "system", "id": "engine"},
                "timestamp": time.time(),
            }
        )
        self._save_state()

    def _serialize_state(self) -> Dict[str, Any]:
        return {
            "model_dim": self.model_dim,
            "global_weights": self.global_weights.tolist(),
            "consents": {
                pid: {
                    "patient_id": rec.patient_id,
                    "granted": rec.granted,
                    "scope": rec.scope,
                    "updated_at": rec.updated_at,
                }
                for pid, rec in self.consents.items()
            },
            "registered_clients": {
                cid: {
                    "client_id": c.client_id,
                    "org_name": c.org_name,
                    "role": c.role,
                    "status": c.status,
                    "registered_at": c.registered_at,
                    "last_seen_at": c.last_seen_at,
                }
                for cid, c in self.registered_clients.items()
            },
            "active_round": (
                {
                    "round_id": self.active_round.round_id,
                    "status": self.active_round.status,
                    "selected_clients": self.active_round.selected_clients,
                    "min_updates": self.active_round.min_updates,
                    "received_updates": self.active_round.received_updates,
                    "noise_multiplier": self.active_round.noise_multiplier,
                    "clip_norm": self.active_round.clip_norm,
                    "started_at": self.active_round.started_at,
                    "finished_at": self.active_round.finished_at,
                }
                if self.active_round
                else None
            ),
            "audit_logs": self.audit_logs[-1000:],
            "saved_at": time.time(),
        }

    def _save_state(self) -> None:
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            self.state_path.write_text(
                json.dumps(self._serialize_state(), ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def _load_state(self) -> None:
        try:
            if not self.state_path.exists():
                return
            raw = self.state_path.read_text(encoding="utf-8")
            data = json.loads(raw)

            self.model_dim = int(data.get("model_dim", self.model_dim))
            self.global_weights = np.asarray(
                data.get("global_weights", [0.0] * self.model_dim), dtype=np.float64
            )

            self.consents = {
                pid: ConsentRecord(
                    patient_id=item.get("patient_id", pid),
                    granted=bool(item.get("granted", False)),
                    scope=item.get("scope", "none"),
                    updated_at=float(item.get("updated_at", time.time())),
                )
                for pid, item in data.get("consents", {}).items()
            }

            self.registered_clients = {
                cid: ClientNode(
                    client_id=item.get("client_id", cid),
                    org_name=item.get("org_name", cid),
                    role=item.get("role", "clinic_node"),
                    status=item.get("status", "active"),
                    registered_at=float(item.get("registered_at", time.time())),
                    last_seen_at=(
                        float(item.get("last_seen_at"))
                        if item.get("last_seen_at") is not None
                        else None
                    ),
                )
                for cid, item in data.get("registered_clients", {}).items()
            }

            active = data.get("active_round")
            if active:
                self.active_round = RoundState(
                    round_id=active.get("round_id", f"round-{uuid.uuid4().hex[:8]}"),
                    status=active.get("status", "completed"),
                    selected_clients=active.get("selected_clients", []),
                    min_updates=int(active.get("min_updates", 1)),
                    received_updates=int(active.get("received_updates", 0)),
                    noise_multiplier=float(active.get("noise_multiplier", 0.8)),
                    clip_norm=float(active.get("clip_norm", 1.0)),
                    started_at=float(active.get("started_at", time.time())),
                    finished_at=(
                        float(active.get("finished_at"))
                        if active.get("finished_at") is not None
                        else None
                    ),
                )

            self.audit_logs = data.get("audit_logs", [])[-1000:]
        except Exception:
            self.consents = {}
            self.audit_logs = []
            self.registered_clients = {}
            self.active_round = None

    # ── 机构节点注册 ───────────────────────────────────────────

    def register_client(self, client_id: str, org_name: str, role: str = "clinic_node") -> ClientNode:
        existing = self.registered_clients.get(client_id)
        if existing:
            existing.org_name = org_name or existing.org_name
            existing.role = role or existing.role
            existing.status = "active"
            existing.last_seen_at = time.time()
            node = existing
            event = "client_updated"
        else:
            node = ClientNode(
                client_id=client_id,
                org_name=org_name or client_id,
                role=role or "clinic_node",
                status="active",
                registered_at=time.time(),
                last_seen_at=time.time(),
            )
            self.registered_clients[client_id] = node
            event = "client_registered"

        self._log(
            event,
            {
                "client_id": node.client_id,
                "org_name": node.org_name,
                "role": node.role,
                "status": node.status,
            },
            actor={"role": "org_admin", "id": client_id},
        )
        return node

    def list_clients(self) -> List[Dict[str, Any]]:
        return [
            {
                "client_id": c.client_id,
                "org_name": c.org_name,
                "role": c.role,
                "status": c.status,
                "registered_at": c.registered_at,
                "last_seen_at": c.last_seen_at,
            }
            for c in self.registered_clients.values()
        ]

    # ── 授权管理 ─────────────────────────────────────────────

    def grant_consent(self, patient_id: str, scope: str, actor: Optional[Dict[str, str]] = None) -> ConsentRecord:
        previous = self.consents.get(patient_id)
        record = ConsentRecord(patient_id=patient_id, granted=True, scope=scope, updated_at=time.time())
        self.consents[patient_id] = record
        self._log(
            "consent_granted",
            {
                "patient_id": patient_id,
                "scope": scope,
                "before": {
                    "granted": previous.granted if previous else False,
                    "scope": previous.scope if previous else "none",
                },
                "after": {"granted": True, "scope": scope},
                "source": "patient_app",
                "note": "患者授权参与联邦学习",
            },
            actor=actor,
        )
        return record

    def revoke_consent(self, patient_id: str, actor: Optional[Dict[str, str]] = None) -> ConsentRecord:
        previous = self.consents.get(patient_id)
        record = ConsentRecord(patient_id=patient_id, granted=False, scope="revoked", updated_at=time.time())
        self.consents[patient_id] = record
        self._log(
            "consent_revoked",
            {
                "patient_id": patient_id,
                "before": {
                    "granted": previous.granted if previous else False,
                    "scope": previous.scope if previous else "none",
                },
                "after": {"granted": False, "scope": "revoked"},
                "source": "patient_app",
                "note": "患者撤回联邦学习授权",
            },
            actor=actor,
        )
        return record

    def get_consent(self, patient_id: str) -> Optional[ConsentRecord]:
        return self.consents.get(patient_id)

    # ── 联邦轮次 ─────────────────────────────────────────────

    def start_round(
        self,
        selected_clients: List[str],
        min_updates: int,
        noise_multiplier: float = 0.8,
        clip_norm: float = 1.0,
        actor: Optional[Dict[str, str]] = None,
    ) -> RoundState:
        if self.active_round and self.active_round.status == "running":
            raise ValueError("已有运行中的联邦训练轮次")

        for client_id in selected_clients:
            if client_id not in self.registered_clients:
                self.register_client(client_id=client_id, org_name=f"机构-{client_id}", role="clinic_node")

        round_id = f"round-{uuid.uuid4().hex[:8]}"
        self.client_updates = {}
        self.active_round = RoundState(
            round_id=round_id,
            status="running",
            selected_clients=selected_clients,
            min_updates=max(1, min_updates),
            received_updates=0,
            noise_multiplier=max(0.0, noise_multiplier),
            clip_norm=max(1e-6, clip_norm),
        )
        self._log(
            "round_started",
            {
                "round_id": round_id,
                "selected_clients": selected_clients,
                "min_updates": min_updates,
                "noise_multiplier": noise_multiplier,
                "clip_norm": clip_norm,
            },
            actor=actor,
        )
        return self.active_round

    def submit_update(
        self,
        client_id: str,
        delta: List[float],
        num_samples: int,
        actor: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        if not self.active_round or self.active_round.status != "running":
            raise ValueError("当前没有运行中的联邦轮次")

        if client_id not in self.active_round.selected_clients:
            raise ValueError(f"client_id={client_id} 不在本轮选中的客户端列表中")

        arr = np.asarray(delta, dtype=np.float64)
        if arr.shape[0] != self.model_dim:
            raise ValueError(f"更新向量维度错误，期望 {self.model_dim}，收到 {arr.shape[0]}")

        clipped = clip_update(arr, self.active_round.clip_norm)
        self.client_updates[client_id] = ClientUpdate(
            client_id=client_id,
            num_samples=max(1, int(num_samples)),
            clipped_delta=clipped,
        )
        self.active_round.received_updates = len(self.client_updates)

        if client_id in self.registered_clients:
            self.registered_clients[client_id].last_seen_at = time.time()

        done = self.active_round.received_updates >= self.active_round.min_updates
        if done:
            self._aggregate_current_round()

        self._log(
            "client_update_received",
            {
                "round_id": self.active_round.round_id,
                "client_id": client_id,
                "received_updates": self.active_round.received_updates,
                "min_updates": self.active_round.min_updates,
            },
            actor=actor,
        )

        return {
            "round_id": self.active_round.round_id,
            "received_updates": self.active_round.received_updates,
            "min_updates": self.active_round.min_updates,
            "aggregation_triggered": done,
        }

    def _aggregate_current_round(self) -> None:
        if not self.active_round:
            return

        updates = list(self.client_updates.values())
        if not updates:
            return

        total_samples = float(sum(u.num_samples for u in updates))
        weighted = np.zeros(self.model_dim, dtype=np.float64)

        for update in updates:
            weighted += update.clipped_delta * (update.num_samples / total_samples)

        noise_std = self.active_round.noise_multiplier * self.active_round.clip_norm / max(total_samples, 1.0)
        noised_update = add_gaussian_noise(weighted, stddev=noise_std, rng=self.rng)

        self.global_weights += noised_update

        self.active_round.status = "completed"
        self.active_round.finished_at = time.time()

        self._log(
            "round_aggregated",
            {
                "round_id": self.active_round.round_id,
                "num_clients": len(updates),
                "noise_std": noise_std,
                "global_weight_norm": float(np.linalg.norm(self.global_weights)),
            },
            actor={"role": "aggregator", "id": "federated_engine"},
        )

    # ── 查询接口 ─────────────────────────────────────────────

    def get_round_status(self) -> Dict[str, Any]:
        if not self.active_round:
            return {"status": "idle", "message": "尚未开始联邦训练轮次"}

        round_info = {
            "round_id": self.active_round.round_id,
            "status": self.active_round.status,
            "selected_clients": self.active_round.selected_clients,
            "min_updates": self.active_round.min_updates,
            "received_updates": self.active_round.received_updates,
            "noise_multiplier": self.active_round.noise_multiplier,
            "clip_norm": self.active_round.clip_norm,
            "started_at": self.active_round.started_at,
            "finished_at": self.active_round.finished_at,
        }
        return round_info

    def get_model_info(self) -> Dict[str, Any]:
        return {
            "model_dim": self.model_dim,
            "global_weights": self.global_weights.tolist(),
            "global_weight_norm": float(np.linalg.norm(self.global_weights)),
            "updated_at": time.time(),
        }

    def predict_risk(
        self,
        features: List[float],
        patient_id: Optional[str] = None,
        actor: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """
        使用当前全局模型做慢病风险预测（MVP）
        - 输入: 6维特征 [收缩压, 舒张压, 血糖, 血脂, 体重, 肌酐]
        - 输出: 风险分值 + 等级 + 主要贡献因子
        """
        feature_vec = np.asarray(features, dtype=np.float64)
        if feature_vec.shape[0] != self.model_dim:
            raise ValueError(f"特征维度错误，期望 {self.model_dim}，收到 {feature_vec.shape[0]}")

        # 简单归一化（按临床常见范围）
        baselines = np.asarray([120.0, 80.0, 5.6, 5.2, 65.0, 90.0], dtype=np.float64)
        scales = np.asarray([40.0, 20.0, 3.0, 2.0, 20.0, 50.0], dtype=np.float64)
        normalized = (feature_vec - baselines) / scales

        # 若全局权重尚未训练，使用一组安全默认权重，避免全部 0 导致无区分度
        if float(np.linalg.norm(self.global_weights)) < 1e-8:
            active_weights = np.asarray([0.45, 0.25, 0.55, 0.20, 0.10, 0.30], dtype=np.float64)
            source = "default_bootstrap"
        else:
            active_weights = self.global_weights
            source = "federated_global"

        logit = float(np.dot(active_weights, normalized))
        score = 1.0 / (1.0 + np.exp(-logit))

        if score >= 0.75:
            level = "high"
            recommendation = "建议7天内完成重点随访，并复核关键指标。"
        elif score >= 0.45:
            level = "medium"
            recommendation = "建议14天内完成随访，关注指标波动趋势。"
        else:
            level = "low"
            recommendation = "建议30天常规随访，保持当前管理方案。"

        names = ["收缩压", "舒张压", "血糖", "血脂", "体重", "肌酐"]
        contrib = (active_weights * normalized).tolist()
        sorted_contrib = sorted(
            [{"feature": names[i], "contribution": float(contrib[i])} for i in range(len(names))],
            key=lambda x: abs(x["contribution"]),
            reverse=True,
        )

        self._log(
            "risk_predicted",
            {
                "patient_id": patient_id,
                "score": score,
                "level": level,
                "source": source,
            },
            actor=actor,
        )

        return {
            "patient_id": patient_id,
            "score": round(score, 4),
            "risk_level": level,
            "recommendation": recommendation,
            "top_factors": sorted_contrib[:3],
            "model_source": source,
            "used_features": {
                "收缩压": feature_vec[0].item(),
                "舒张压": feature_vec[1].item(),
                "血糖": feature_vec[2].item(),
                "血脂": feature_vec[3].item(),
                "体重": feature_vec[4].item(),
                "肌酐": feature_vec[5].item(),
            },
            "predicted_at": time.time(),
        }

    def get_audit_logs(self, limit: int = 100) -> List[Dict[str, Any]]:
        limit = max(1, min(limit, 1000))
        return list(reversed(self.audit_logs[-limit:]))


_engine_singleton: Optional[FederatedEngine] = None


def get_federated_engine() -> FederatedEngine:
    global _engine_singleton
    if _engine_singleton is None:
        _engine_singleton = FederatedEngine(model_dim=6)
    return _engine_singleton
