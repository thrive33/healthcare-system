"""
v2/graph/health_graph.py
LangGraph 状态机核心 —— 定义节点、边、条件路由，组装完整的健康档案分析工作流
"""
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langgraph.graph import StateGraph, END
from graph.state import HealthGraphState
from agents.planner_agent import planner_node
from agents.multimodal_agent import multimodal_parser_node
from agents.retrieval_agent import retrieval_node
from agents.graph_agent import graph_retrieval_node
from agents.report_agent import report_generator_node, save_final_report_node
from agents.critic_agent import critic_node
from agents.safety_agent import safety_check_node

logger = logging.getLogger(__name__)

MAX_REVISIONS = 2


# ── 条件路由函数 ─────────────────────────────────────────────

def route_after_planner(state: HealthGraphState) -> str:
    """Planner 完成后的路由：是否需要多模态解析"""
    if state.get("need_multimodal") and state.get("uploaded_files"):
        logger.info("[Router] → multimodal_parser")
        return "multimodal_parser"
    logger.info("[Router] → hybrid_retrieval (跳过多模态)")
    return "hybrid_retrieval"


def route_after_retrieval(state: HealthGraphState) -> str:
    """检索完成后的路由：是否需要图谱检索"""
    if state.get("need_graph_search"):
        logger.info("[Router] → graph_retrieval")
        return "graph_retrieval"
    logger.info("[Router] → report_generator (跳过图谱)")
    return "report_generator"


def route_after_critic(state: HealthGraphState) -> str:
    """Critic 评审后的路由：是否需要重新生成"""
    revision_count = state.get("revision_count", 0)
    final_report = state.get("final_report")
    critic_score = state.get("critic_score", 100)

    # 已有最终报告 或 达到最大修订次数 → 进入安全审查
    if final_report or revision_count >= MAX_REVISIONS:
        logger.info(f"[Router] → safety_check (得分:{critic_score}, 修订:{revision_count})")
        return "safety_check"

    # 需要重新生成
    logger.info(f"[Router] → report_generator (重新生成，修订次数:{revision_count})")
    return "report_generator"


def route_after_safety(state: HealthGraphState) -> str:
    """Safety 审查后的路由：直接保存"""
    logger.info("[Router] → save_report")
    return "save_report"


# ── 构建图 ───────────────────────────────────────────────────

def build_health_graph() -> StateGraph:
    """
    构建完整的健康档案分析状态机

    工作流：
    planner
      ├─(有文件)→ multimodal_parser → hybrid_retrieval
      └─(无文件)→ hybrid_retrieval
                    ├─(需图谱)→ graph_retrieval → report_generator
                    └─(不需)→ report_generator
                                  ↓
                              critic
                                ├─(通过)→ safety_check → save_report → END
                                └─(修订)→ report_generator (循环)
    """
    workflow = StateGraph(HealthGraphState)

    # 注册节点
    workflow.add_node("planner", planner_node)
    workflow.add_node("multimodal_parser", multimodal_parser_node)
    workflow.add_node("hybrid_retrieval", retrieval_node)
    workflow.add_node("graph_retrieval", graph_retrieval_node)
    workflow.add_node("report_generator", report_generator_node)
    workflow.add_node("critic", critic_node)
    workflow.add_node("safety_check", safety_check_node)
    workflow.add_node("save_report", save_final_report_node)

    # 入口节点
    workflow.set_entry_point("planner")

    # 条件边
    workflow.add_conditional_edges(
        "planner",
        route_after_planner,
        {
            "multimodal_parser": "multimodal_parser",
            "hybrid_retrieval": "hybrid_retrieval",
        }
    )

    # 多模态 → 向量检索
    workflow.add_edge("multimodal_parser", "hybrid_retrieval")

    # 检索后的条件路由
    workflow.add_conditional_edges(
        "hybrid_retrieval",
        route_after_retrieval,
        {
            "graph_retrieval": "graph_retrieval",
            "report_generator": "report_generator",
        }
    )

    # 图谱 → 报告生成
    workflow.add_edge("graph_retrieval", "report_generator")

    # 报告 → 评审
    workflow.add_edge("report_generator", "critic")

    # 评审后的条件路由（支持循环修订）
    workflow.add_conditional_edges(
        "critic",
        route_after_critic,
        {
            "safety_check": "safety_check",
            "report_generator": "report_generator",
        }
    )

    # 安全审查 → 保存
    workflow.add_conditional_edges(
        "safety_check",
        route_after_safety,
        {"save_report": "save_report"}
    )

    # 保存 → 结束
    workflow.add_edge("save_report", END)

    return workflow.compile()


# 模块级单例
_compiled_graph = None


def get_health_graph():
    """获取编译好的图实例（单例）"""
    global _compiled_graph
    if _compiled_graph is None:
        logger.info("正在编译健康档案分析状态机...")
        _compiled_graph = build_health_graph()
        logger.info("状态机编译完成")
    return _compiled_graph


def run_health_analysis(
    user_query: str,
    patient_id: str = "unknown",
    uploaded_files: list = None,
    session_id: str = None,
) -> dict:
    """
    对外的统一调用入口

    Args:
        user_query: 医生/用户提出的健康问题
        patient_id: 患者 ID
        uploaded_files: 上传文件路径列表
        session_id: 会话 ID

    Returns:
        包含 final_report、pdf_path、safety_warnings 等的结果字典
    """
    import uuid
    if session_id is None:
        session_id = uuid.uuid4().hex

    # 初始状态
    initial_state: HealthGraphState = {
        "user_query": user_query,
        "patient_id": patient_id,
        "uploaded_files": uploaded_files or [],
        "session_id": session_id,
        # 以下字段初始化为空
        "query_complexity": None,
        "sub_tasks": [],
        "execution_plan": [],
        "need_graph_search": False,
        "need_multimodal": False,
        "parsed_documents": [],
        "extracted_entities": [],
        "vector_results": [],
        "bm25_results": [],
        "hybrid_results": [],
        "graph_triples": [],
        "graph_paths": [],
        "drug_interactions": [],
        "draft_report": None,
        "final_report": None,
        "pdf_path": None,
        "critic_score": None,
        "critic_feedback": None,
        "revision_count": 0,
        "safety_passed": None,
        "safety_warnings": [],
        "errors": [],
        "current_node": None,
    }

    graph = get_health_graph()

    logger.info(f"开始执行健康档案分析，session_id={session_id}")
    final_state = graph.invoke(initial_state)
    logger.info(f"分析完成，报告长度: {len(final_state.get('final_report', '') or '')}")

    return {
        "final_report": final_state.get("final_report", ""),
        "pdf_path": final_state.get("pdf_path"),
        "critic_score": final_state.get("critic_score"),
        "safety_passed": final_state.get("safety_passed"),
        "safety_warnings": final_state.get("safety_warnings", []),
        "drug_interactions": final_state.get("drug_interactions", []),
        "execution_plan": final_state.get("execution_plan", []),
        "errors": final_state.get("errors", []),
        "session_id": session_id,
    }
