"""
v2/graph/state.py
LangGraph 全局状态定义 —— 在所有节点之间流转的数据结构
"""
from typing import TypedDict, List, Optional, Dict, Any
from enum import Enum


class QueryComplexity(str, Enum):
    """查询复杂度评估"""
    SIMPLE = "simple"        # 简单单跳查询
    COMPOUND = "compound"    # 复合多条件查询
    MULTI_HOP = "multi_hop"  # 多跳推理查询（需图谱）
    MULTIMODAL = "multimodal"  # 含文件/图片


class HealthGraphState(TypedDict):
    """
    贯穿整个 LangGraph 状态机的全局状态
    每个节点只读取自己关心的字段，只写入自己负责的字段
    """
    # ── 输入 ─────────────────────────────────────────────────
    user_query: str                      # 用户原始问题
    patient_id: Optional[str]            # 患者 ID（诊所场景使用）
    uploaded_files: List[str]            # 上传文件路径列表（多模态）
    session_id: str                      # 会话 ID，用于追踪

    # ── Planner 规划结果 ──────────────────────────────────────
    query_complexity: Optional[QueryComplexity]   # 复杂度评估
    sub_tasks: List[str]                          # 分解后的子任务列表
    execution_plan: List[str]                     # 执行计划（节点名称序列）
    need_graph_search: bool                       # 是否需要知识图谱检索
    need_multimodal: bool                         # 是否需要多模态解析

    # ── 多模态解析结果 ────────────────────────────────────────
    parsed_documents: List[Dict[str, Any]]        # 解析出的文档内容（PDF/图片/语音）
    extracted_entities: List[Dict[str, str]]      # 提取的医学实体（疾病/症状/药品等）

    # ── 向量检索结果 ──────────────────────────────────────────
    vector_results: List[str]                     # ChromaDB 向量检索结果
    bm25_results: List[str]                       # BM25 关键词检索结果
    hybrid_results: List[str]                     # 混合检索融合后结果（RRF）

    # ── 图谱检索结果 ──────────────────────────────────────────
    graph_triples: List[Dict[str, str]]           # 知识图谱三元组
    graph_paths: List[str]                        # 图谱关系路径描述
    drug_interactions: List[Dict[str, str]]       # 药物相互作用警告

    # ── 报告生成 ──────────────────────────────────────────────
    draft_report: Optional[str]                   # 草稿报告
    final_report: Optional[str]                   # 最终报告
    pdf_path: Optional[str]                       # 生成的 PDF 路径

    # ── Critic 评审 ───────────────────────────────────────────
    critic_score: Optional[float]                 # 报告质量评分 0-10
    critic_feedback: Optional[str]               # 评审反馈意见
    revision_count: int                           # 已修订次数（防无限循环）

    # ── Safety 安全审查 ────────────────────────────────────────
    safety_passed: Optional[bool]                 # 是否通过安全审查
    safety_warnings: List[str]                    # 安全警告列表

    # ── 错误处理 ──────────────────────────────────────────────
    errors: List[str]                             # 错误信息收集
    current_node: Optional[str]                   # 当前执行节点（调试用）
