"""
v2/agents/critic_agent.py
Critic Agent —— LLM-as-Judge 模式，对草稿报告进行医学合理性评分与修订建议
实现 Reflexion 式自我对弈优化
"""
import json
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState
from agents.llm_factory import get_llm

logger = logging.getLogger(__name__)

MAX_REVISIONS = 2  # 最大修订次数，防止无限循环

CRITIC_SYSTEM_PROMPT = """你是一位严格的医学报告评审专家（医院质控委员会成员）。
你的职责是对AI生成的健康建议报告进行专业评审，确保报告的质量和医学合理性。

**评审维度（各占不同权重）：**
1. 医学准确性（30分）：分析是否符合医学常识，结论是否有据可依
2. 完整性（25分）：是否涵盖关键健康问题，是否遗漏重要信息
3. 实用性（25分）：建议是否具体可操作，对医生是否有实际参考价值
4. 表达清晰度（20分）：语言是否专业清晰，结构是否合理

**总分：100分**

**评审标准：**
- ≥85分：优秀，可以直接输出
- 70-84分：良好，小幅修订后输出
- <70分：需要重新生成

**输出格式（严格JSON）：**
{
  "score": 85,
  "dimensions": {
    "accuracy": 25,
    "completeness": 22,
    "practicality": 20,
    "clarity": 18
  },
  "verdict": "pass|revise|regenerate",
  "feedback": "具体的修订意见，指出哪些地方需要改进",
  "highlights": "报告中做得好的地方"
}
"""

REVISION_SYSTEM_PROMPT = """你是一位医学报告修订专家。
根据评审意见，对报告进行针对性修订，保留原报告的良好部分，改进不足之处。
输出完整的修订后报告，不要只输出修改说明。
"""


def critic_node(state: HealthGraphState) -> HealthGraphState:
    """
    Critic 节点：对草稿报告评分，决定是否需要修订
    """
    draft = state.get("draft_report", "")
    revision_count = state.get("revision_count", 0)

    if not draft:
        logger.warning("[Critic] 无草稿报告，跳过评审")
        return {**state, "current_node": "critic", "safety_passed": True,
                "critic_score": 0.0, "critic_feedback": "无报告内容"}

    if revision_count >= MAX_REVISIONS:
        logger.info(f"[Critic] 已达最大修订次数({MAX_REVISIONS})，直接通过")
        return {
            **state,
            "current_node": "critic",
            "final_report": draft,
            "critic_score": 70.0,
            "critic_feedback": "已达最大修订次数，直接使用当前版本",
        }

    logger.info(f"[Critic] 开始评审报告（第{revision_count + 1}次）...")
    llm = get_llm(temperature=0.1)

    try:
        response = llm.invoke([
            SystemMessage(content=CRITIC_SYSTEM_PROMPT),
            HumanMessage(content=f"请评审以下健康建议报告：\n\n{draft}\n\n原始问题：{state['user_query']}")
        ])

        raw = response.content.strip()
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()

        review = json.loads(raw)
        score = float(review.get("score", 75))
        verdict = review.get("verdict", "pass")
        feedback = review.get("feedback", "")

        logger.info(f"[Critic] 评审得分: {score}/100, 结论: {verdict}")

        if verdict == "pass" or score >= 85:
            # 报告质量良好，直接通过
            return {
                **state,
                "current_node": "critic",
                "critic_score": score,
                "critic_feedback": feedback,
                "final_report": draft,
            }

        elif verdict == "revise" and revision_count < MAX_REVISIONS:
            # 需要修订
            logger.info(f"[Critic] 触发修订，反馈：{feedback[:100]}...")
            revision_response = llm.invoke([
                SystemMessage(content=REVISION_SYSTEM_PROMPT),
                HumanMessage(content=f"""
原始报告：
{draft}

评审意见：
{feedback}

请输出修订后的完整报告。
""")
            ])
            revised_report = revision_response.content
            return {
                **state,
                "current_node": "critic",
                "critic_score": score,
                "critic_feedback": feedback,
                "draft_report": revised_report,   # 更新草稿，触发循环
                "final_report": revised_report,
                "revision_count": revision_count + 1,
            }

        else:
            # regenerate 或分数过低：标记需要重新生成
            return {
                **state,
                "current_node": "critic",
                "critic_score": score,
                "critic_feedback": feedback,
                "revision_count": revision_count + 1,
                # final_report 保持 None，触发重新生成逻辑
            }

    except (json.JSONDecodeError, ValueError, KeyError) as e:
        logger.warning(f"[Critic] 评审解析失败，直接通过: {e}")
        return {
            **state,
            "current_node": "critic",
            "critic_score": 75.0,
            "critic_feedback": "评审解析失败，直接通过",
            "final_report": draft,
        }
