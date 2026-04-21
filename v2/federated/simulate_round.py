"""
v2/federated/simulate_round.py
单机联邦学习仿真脚本（MVP）

运行方式：
python federated/simulate_round.py
"""
from __future__ import annotations

import json
import os
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from federated.engine import get_federated_engine


def main() -> None:
    engine = get_federated_engine()

    # 0) 注册机构节点
    engine.register_client("clinic_a", "A社区卫生服务中心")
    engine.register_client("clinic_b", "B街道卫生院")
    engine.register_client("clinic_c", "C乡镇卫生院")

    # 1) 患者授权模拟
    engine.grant_consent("P001", "risk_prediction", actor={"role": "patient", "id": "P001"})
    engine.grant_consent("P002", "risk_prediction", actor={"role": "patient", "id": "P002"})
    engine.grant_consent("P003", "risk_prediction", actor={"role": "patient", "id": "P003"})

    # 2) 启动联邦轮次
    round_state = engine.start_round(
        selected_clients=["clinic_a", "clinic_b", "clinic_c"],
        min_updates=3,
        noise_multiplier=0.5,
        clip_norm=1.0,
        actor={"role": "org_admin", "id": "federated_demo"},
    )
    print(f"[Round] started: {round_state.round_id}")

    # 3) 三个客户端提交本地更新（模拟）
    rng = np.random.default_rng(seed=2026)
    for idx, client_id in enumerate(["clinic_a", "clinic_b", "clinic_c"]):
        local_delta = rng.normal(loc=0.2 * (idx + 1), scale=0.1, size=engine.model_dim)
        result = engine.submit_update(
            client_id=client_id,
            delta=local_delta.tolist(),
            num_samples=100 + idx * 50,
            actor={"role": "clinic_node", "id": client_id},
        )
        print(f"[Update] {client_id}: {result}")

    # 4) 输出轮次状态 + 全局模型 + 审计日志摘要
    status = engine.get_round_status()
    model_info = engine.get_model_info()
    logs = engine.get_audit_logs(limit=10)

    print("\n=== Round Status ===")
    print(json.dumps(status, ensure_ascii=False, indent=2))

    print("\n=== Model Info ===")
    print(json.dumps(model_info, ensure_ascii=False, indent=2))

    print("\n=== Recent Audit Logs ===")
    print(json.dumps(logs, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
