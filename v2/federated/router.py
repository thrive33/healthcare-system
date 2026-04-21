"""
v2/federated/router.py
联邦学习与隐私路由：
- 患者授权管理
- 联邦训练轮次管理
- 客户端更新提交
- 模型与审计查询
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, HTTPException, Query, Header
from pydantic import BaseModel, Field

from federated.engine import get_federated_engine

router = APIRouter(prefix="/federated", tags=["联邦学习与隐私"])


class ConsentGrantRequest(BaseModel):
    patient_id: str = Field(..., description="患者ID")
    scope: str = Field(default="risk_prediction", description="授权范围")


class ConsentRevokeRequest(BaseModel):
    patient_id: str = Field(..., description="患者ID")


class StartRoundRequest(BaseModel):
    selected_clients: List[str] = Field(..., description="参与本轮训练的机构/客户端ID列表")
    min_updates: int = Field(default=2, description="触发聚合所需最小更新数量")
    noise_multiplier: float = Field(default=0.8, description="差分隐私噪声系数")
    clip_norm: float = Field(default=1.0, description="梯度裁剪阈值")


class ClientUpdateRequest(BaseModel):
    client_id: str = Field(..., description="机构/客户端ID")
    num_samples: int = Field(default=1, description="本地训练样本数量")
    delta: List[float] = Field(..., description="本地训练参数更新向量（长度必须等于模型维度）")


class RiskPredictRequest(BaseModel):
    patient_id: str = Field(..., description="患者ID")
    systolic_bp: float = Field(..., description="收缩压")
    diastolic_bp: float = Field(..., description="舒张压")
    glucose: float = Field(..., description="血糖")
    lipid: float = Field(..., description="血脂")
    weight: float = Field(..., description="体重")
    creatinine: float = Field(..., description="肌酐")


class RegisterClientRequest(BaseModel):
    client_id: str = Field(..., description="机构节点ID")
    org_name: str = Field(..., description="机构名称")
    role: str = Field(default="clinic_node", description="节点角色")


@router.post("/consent/grant", summary="患者授权参与联邦学习")
def grant_consent(
    request: ConsentGrantRequest,
    x_role: str = Header(default="patient", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    engine = get_federated_engine()
    record = engine.grant_consent(
        patient_id=request.patient_id,
        scope=request.scope,
        actor={"role": x_role, "id": x_actor_id},
    )
    return {
        "success": True,
        "patient_id": record.patient_id,
        "granted": record.granted,
        "scope": record.scope,
        "updated_at": record.updated_at,
    }


@router.post("/consent/revoke", summary="患者撤回联邦学习授权")
def revoke_consent(
    request: ConsentRevokeRequest,
    x_role: str = Header(default="patient", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    engine = get_federated_engine()
    record = engine.revoke_consent(
        patient_id=request.patient_id,
        actor={"role": x_role, "id": x_actor_id},
    )
    return {
        "success": True,
        "patient_id": record.patient_id,
        "granted": record.granted,
        "scope": record.scope,
        "updated_at": record.updated_at,
    }


@router.get("/consent/status/{patient_id}", summary="查询患者授权状态")
def get_consent_status(patient_id: str):
    engine = get_federated_engine()
    record = engine.get_consent(patient_id=patient_id)
    if not record:
        return {"patient_id": patient_id, "granted": False, "scope": "none", "updated_at": None}

    return {
        "patient_id": record.patient_id,
        "granted": record.granted,
        "scope": record.scope,
        "updated_at": record.updated_at,
    }


@router.post("/round/start", summary="启动联邦训练轮次")
def start_round(
    request: StartRoundRequest,
    x_role: str = Header(default="org_admin", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    try:
        engine = get_federated_engine()
        round_state = engine.start_round(
            selected_clients=request.selected_clients,
            min_updates=request.min_updates,
            noise_multiplier=request.noise_multiplier,
            clip_norm=request.clip_norm,
            actor={"role": x_role, "id": x_actor_id},
        )
        return {
            "success": True,
            "round_id": round_state.round_id,
            "status": round_state.status,
            "selected_clients": round_state.selected_clients,
            "min_updates": round_state.min_updates,
            "noise_multiplier": round_state.noise_multiplier,
            "clip_norm": round_state.clip_norm,
            "started_at": round_state.started_at,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/client/update", summary="提交客户端本地训练更新")
def submit_client_update(
    request: ClientUpdateRequest,
    x_role: str = Header(default="clinic_node", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    try:
        engine = get_federated_engine()
        result = engine.submit_update(
            client_id=request.client_id,
            num_samples=request.num_samples,
            delta=request.delta,
            actor={"role": x_role, "id": x_actor_id},
        )
        return {"success": True, **result}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/client/register", summary="注册联邦机构节点")
def register_client(
    request: RegisterClientRequest,
    x_role: str = Header(default="org_admin", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    try:
        engine = get_federated_engine()
        node = engine.register_client(
            client_id=request.client_id,
            org_name=request.org_name,
            role=request.role,
        )
        return {
            "success": True,
            "client_id": node.client_id,
            "org_name": node.org_name,
            "role": node.role,
            "status": node.status,
            "registered_at": node.registered_at,
            "last_seen_at": node.last_seen_at,
            "actor": {"role": x_role, "id": x_actor_id},
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/clients/register", summary="注册联邦机构节点（兼容路径）")
def register_client_compat(
    request: RegisterClientRequest,
    x_role: str = Header(default="org_admin", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    return register_client(
        request=request,
        x_role=x_role,
        x_actor_id=x_actor_id,
    )


@router.get("/clients", summary="查看已注册联邦节点")
def list_clients():
    engine = get_federated_engine()
    return {"items": engine.list_clients(), "count": len(engine.list_clients())}


@router.get("/round/status", summary="查看联邦训练轮次状态")
def get_round_status():
    engine = get_federated_engine()
    return engine.get_round_status()


@router.get("/model/current", summary="查看当前全局模型")
def get_current_model():
    engine = get_federated_engine()
    return engine.get_model_info()


@router.post("/risk/predict", summary="联邦模型慢病风险预测")
def predict_risk(
    request: RiskPredictRequest,
    x_role: str = Header(default="doctor", alias="X-Role"),
    x_actor_id: str = Header(default="unknown", alias="X-Actor-Id"),
):
    try:
        engine = get_federated_engine()
        return engine.predict_risk(
            patient_id=request.patient_id,
            features=[
                request.systolic_bp,
                request.diastolic_bp,
                request.glucose,
                request.lipid,
                request.weight,
                request.creatinine,
            ],
            actor={"role": x_role, "id": x_actor_id},
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/audit/logs", summary="查询联邦审计日志")
def get_audit_logs(limit: int = Query(default=100, ge=1, le=1000)):
    engine = get_federated_engine()
    return {"items": engine.get_audit_logs(limit=limit), "count": limit}
