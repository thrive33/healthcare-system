"""
v2/federated/privacy.py
隐私处理工具：梯度裁剪 + 差分隐私噪声
"""
from __future__ import annotations

import numpy as np


def clip_update(delta: np.ndarray, clip_norm: float) -> np.ndarray:
    """对客户端更新做 L2 范数裁剪"""
    norm = float(np.linalg.norm(delta))
    if norm <= clip_norm or norm == 0.0:
        return delta
    scale = clip_norm / norm
    return delta * scale


def add_gaussian_noise(vector: np.ndarray, stddev: float, rng: np.random.Generator) -> np.ndarray:
    """添加高斯噪声（模拟 DP-SGD 的高斯机制）"""
    if stddev <= 0:
        return vector
    noise = rng.normal(0.0, stddev, size=vector.shape)
    return vector + noise
