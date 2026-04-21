"""
v2/agents/planner_agent.py
Planner Agent —— 分析用户查询，评估复杂度，制定执行计划
实现 Tree-of-Thoughts 式的任务分解
"""
import json
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState, QueryComplexity
from agents.llm_factory import get_llm

logger = logging.getLogger(__name__)

PLANNER_SYSTEM_PROMPT = """你是一个医疗查询规划专家。你的职责是分析用户的健康问题，评估其复杂度，并制定最优的信息检索和分析执行计划。

**复杂度定义：**
- simple：单一问题，直接向量检索即可回答（如：查询某患者的血压记录）
- compound：多条件问题，需要同时检索多类信息（如：综合血压+血糖+用药记录分析）
- multi_hop：需要多步推理（如：该患者的用药是否与其肝功能指标存在相互作用）
- multimodal：用户上传了文件（PDF/图片/语音）需要先解析

**执行计划节点说明：**
- multimodal_parser：解析上传的文档/图片/语音
- hybrid_retrieval：混合向量检索（BM25+向量+重排序）
- graph_retrieval：知识图谱检索（疾病-症状-药物关系推理）
- report_generator：生成健康建议报告
- critic：报告质量评审
- safety_check：医疗安全合规审查

**输出格式（严格JSON）：**
{
  "complexity": "simple|compound|multi_hop|multimodal",
  "sub_tasks": ["子任务1描述", "子任务2描述"],
  "execution_plan": ["节点名1", "节点名2", ...],
  "need_graph_search": true/false,
  "need_multimodal": true/false,
  "reasoning": "简要说明为什么这样规划"
}
"""


def planner_node(state: HealthGraphState) -> HealthGraphState:
    """
    Planner 节点：分析查询，制定执行计划
    """
    logger.info(f"[Planner] 开始分析查询: {state['user_query'][:50]}...")
    llm = get_llm(temperature=0.1)

    has_files = bool(state.get("uploaded_files"))

    user_msg = f"""
用户健康问题：{state['user_query']}
是否有上传文件：{"是，文件路径：" + str(state.get('uploaded_files')) if has_files else "否"}
患者ID：{state.get('patient_id', '未指定')}

请分析此查询并给出执行计划。
"""
    try:
        response = llm.invoke([
            SystemMessage(content=PLANNER_SYSTEM_PROMPT),
            HumanMessage(content=user_msg)
        ])

        # 解析 JSON 响应
        raw = response.content.strip()
        # 兼容 markdown 代码块包裹
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()

        plan = json.loads(raw)

        complexity = QueryComplexity(plan.get("complexity", "simple"))
        logger.info(f"[Planner] 复杂度: {complexity}, 执行计划: {plan.get('execution_plan')}")
        logger.info(f"[Planner] 规划理由: {plan.get('reasoning', '')}")

        return {
            **state,
            "current_node": "planner",
            "query_complexity": complexity,
            "sub_tasks": plan.get("sub_tasks", [state["user_query"]]),
            "execution_plan": plan.get("execution_plan", ["hybrid_retrieval", "report_generator", "critic", "safety_check"]),
            "need_graph_search": plan.get("need_graph_search", False),
            "need_multimodal": plan.get("need_multimodal", has_files),
        }

    except (json.JSONDecodeError, KeyError, ValueError) as e:
        logger.warning(f"[Planner] JSON解析失败，使用默认计划: {e}")
        # 降级到默认执行计划
        return {
            **state,
            "current_node": "planner",
            "query_complexity": QueryComplexity.SIMPLE,
            "sub_tasks": [state["user_query"]],
            "execution_plan": ["hybrid_retrieval", "report_generator", "critic", "safety_check"],
            "need_graph_search": False,
            "need_multimodal": has_files,
            "errors": state.get("errors", []) + [f"Planner解析失败: {e}"],
        }
