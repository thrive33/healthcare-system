"""
v2/agents/report_agent.py
报告生成 Agent —— 综合所有检索结果，生成结构化医疗健康建议报告
同时保存 PDF 文件
"""
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState
from agents.llm_factory import get_llm
from tools.save_pdf import save_report_to_pdf

logger = logging.getLogger(__name__)

REPORT_SYSTEM_PROMPT = """你是一位资深的医学报告撰写专家，具备临床医学、药学和公共卫生背景。
你的任务是综合所有检索到的健康档案信息，撰写一份专业、清晰、有医学依据的健康建议报告。

**报告结构（必须按此结构输出）：**

# 健康档案分析报告

## 一、患者健康概况
（简要描述患者整体健康状况，2-3句话）

## 二、关键健康问题分析
（针对医生询问的问题，结合档案数据进行详细分析，包括相关检验指标、病史、用药情况）

## 三、医学关联发现
（如有知识图谱数据，列出发现的医学关联；如有药物相互作用风险，必须在此标注⚠️）

## 四、个性化健康建议
（基于分析给出具体可操作的建议，分点列出，至少3条）

## 五、随访建议
（建议下次随访时间和重点关注指标）

---
**报告生成说明：**
- 使用简洁专业的医学语言
- 如发现药物相互作用风险，用【⚠️警告】标注
- 如数据不足，明确说明"档案信息有限，建议补充相关检查"
- 不得给出具体药物剂量调整建议（属于医生职权范围）
"""


def report_generator_node(state: HealthGraphState) -> HealthGraphState:
    """
    报告生成节点：综合所有信息生成草稿报告
    """
    logger.info("[Report] 开始生成健康建议报告...")
    llm = get_llm(temperature=0.4)

    # 汇总所有信息源
    hybrid_results = state.get("hybrid_results", [])
    graph_paths = state.get("graph_paths", [])
    drug_interactions = state.get("drug_interactions", [])
    parsed_docs = state.get("parsed_documents", [])
    extracted_entities = state.get("extracted_entities", [])

    # 构建上下文
    context_parts = []

    if hybrid_results:
        context_parts.append(
            "【健康档案检索结果】\n" + "\n---\n".join(hybrid_results[:5])
        )

    if parsed_docs:
        doc_texts = [f"文件：{d.get('file_path','')}\n内容：{d.get('content','')[:500]}"
                     for d in parsed_docs if d.get("content")]
        if doc_texts:
            context_parts.append("【上传文档内容】\n" + "\n---\n".join(doc_texts))

    if extracted_entities:
        entities_text = "\n".join([
            f"- {e.get('type','未知')}：{e.get('name','')}，值：{e.get('value','无')}，日期：{e.get('date','未知')}"
            for e in extracted_entities[:20]
        ])
        context_parts.append(f"【提取的医学实体】\n{entities_text}")

    if graph_paths:
        context_parts.append("【知识图谱关联分析】\n" + "\n".join(graph_paths))

    if drug_interactions:
        warnings = "\n".join([
            f"⚠️ {d.get('drug1','?')} + {d.get('drug2','?')}: {d.get('warning','潜在相互作用')}"
            for d in drug_interactions
        ])
        context_parts.append(f"【药物相互作用警告】\n{warnings}")

    context = "\n\n".join(context_parts) if context_parts else "暂无检索到相关健康档案记录。"

    prompt = f"""
医生询问的问题：{state['user_query']}
患者ID：{state.get('patient_id', '未指定')}
本次修订次数：{state.get('revision_count', 0)}

综合信息如下：
{context}

请按照规定格式生成详细的健康建议报告。
"""

    try:
        response = llm.invoke([
            SystemMessage(content=REPORT_SYSTEM_PROMPT),
            HumanMessage(content=prompt)
        ])
        draft_report = response.content
        logger.info(f"[Report] 草稿报告生成完成，长度：{len(draft_report)} 字符")
    except Exception as e:
        logger.error(f"[Report] 报告生成失败: {e}")
        draft_report = f"报告生成失败：{e}\n\n检索到的原始信息：\n{context[:1000]}"

    # 保存 PDF（草稿阶段先不保存，等 Critic 通过后再保存）
    return {
        **state,
        "current_node": "report_generator",
        "draft_report": draft_report,
    }


def save_final_report_node(state: HealthGraphState) -> HealthGraphState:
    """
    保存最终报告节点：将通过审查的报告保存为 PDF
    """
    final_report = state.get("final_report") or state.get("draft_report", "")
    patient_id = state.get("patient_id", "unknown")

    logger.info("[Report] 保存最终报告为 PDF...")

    try:
        pdf_path = save_report_to_pdf(
            text=final_report,
            filename=f"health_report_{patient_id}_{state['session_id'][:8]}.pdf"
        )
        logger.info(f"[Report] PDF 已保存至: {pdf_path}")
    except Exception as e:
        logger.error(f"[Report] PDF 保存失败: {e}")
        pdf_path = None

    return {
        **state,
        "current_node": "save_report",
        "pdf_path": pdf_path,
        "final_report": final_report,
    }
