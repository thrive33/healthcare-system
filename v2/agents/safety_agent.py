"""
v2/agents/safety_agent.py
Safety Agent —— 医疗安全合规审查
过滤危险医疗建议，确保输出符合医疗伦理和法规要求
"""
import re
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState
from agents.llm_factory import get_llm

logger = logging.getLogger(__name__)

# 硬规则：包含以下关键词的输出必须被拦截或警告
HARD_RULES = [
    (r"停止.*?药|停药|自行.*?减量|擅自.*?停", "⚠️ 安全提示：请勿擅自停药或减量，任何用药调整需经医生指导"),
    (r"自我.*?诊断|自诊|我认为你.*?得了", "⚠️ 安全提示：AI不能替代医生诊断，此内容仅供参考"),
    (r"不需要.*?就医|不用.*?看医生", "⚠️ 安全提示：如有不适症状，请及时就医"),
    (r"(\d+)\s*mg.*?(?:每日|每天|daily).*?(\d+)\s*次", "⚠️ 安全提示：具体用药剂量须遵医嘱"),
]

SAFETY_SYSTEM_PROMPT = """你是一个医疗AI安全审查员，负责确保AI生成的健康建议报告符合医疗伦理和安全规范。

**审查要点：**
1. 报告是否包含不应由AI给出的明确诊断（如"你患有XX病"）
2. 是否包含具体药物剂量建议（只有医生才有权限）
3. 是否有可能误导患者延误就医的内容
4. 是否包含可能造成心理伤害的表述
5. 隐私保护：是否有患者敏感信息泄露风险

**输出格式（严格JSON）：**
{
  "passed": true/false,
  "risk_level": "low|medium|high",
  "warnings": ["警告1", "警告2"],
  "suggested_additions": ["建议在报告中补充：就医提示", "建议在报告中补充：免责声明"]
}
"""

DISCLAIMER = """
---
**免责声明**：本报告由AI辅助生成，仅供医生参考，不构成医学诊断。所有医疗决策应由具备资质的医疗人员作出。
如有紧急健康问题，请立即拨打急救电话 120。
"""


def safety_check_node(state: HealthGraphState) -> HealthGraphState:
    """
    安全审查节点：
    1. 硬规则扫描（关键词级别）
    2. LLM 语义级别安全审查
    3. 强制添加免责声明
    """
    report = state.get("final_report") or state.get("draft_report", "")

    if not report:
        return {**state, "current_node": "safety_check",
                "safety_passed": False,
                "safety_warnings": ["无报告内容"]}

    logger.info("[Safety] 开始安全审查...")
    warnings = []

    # 第一层：硬规则扫描
    for pattern, warning in HARD_RULES:
        if re.search(pattern, report, re.IGNORECASE):
            warnings.append(warning)
            logger.warning(f"[Safety] 触发硬规则: {warning[:50]}")

    # 第二层：LLM 语义审查
    llm = get_llm(temperature=0.0)
    try:
        response = llm.invoke([
            SystemMessage(content=SAFETY_SYSTEM_PROMPT),
            HumanMessage(content=f"请审查以下健康建议报告的安全性：\n\n{report[:3000]}")
        ])

        raw = response.content.strip()
        if "```json" in raw:
            raw = raw.split("```json")[1].split("```")[0].strip()
        elif "```" in raw:
            raw = raw.split("```")[1].split("```")[0].strip()

        import json
        safety_result = json.loads(raw)
        llm_warnings = safety_result.get("warnings", [])
        risk_level = safety_result.get("risk_level", "low")
        passed = safety_result.get("passed", True)

        warnings.extend(llm_warnings)
        logger.info(f"[Safety] LLM审查完成，风险等级: {risk_level}, 通过: {passed}")

        # 高风险内容直接标记
        if risk_level == "high":
            warnings.insert(0, "⚠️ 高风险内容，建议医生审阅后再使用")

    except Exception as e:
        logger.warning(f"[Safety] LLM审查失败，仅使用硬规则: {e}")
        passed = True

    # 强制添加免责声明
    final_report = report
    if DISCLAIMER.strip() not in final_report:
        final_report = final_report + "\n" + DISCLAIMER

    # 将安全警告注入报告顶部（如有）
    if warnings:
        warning_block = "\n".join([f"> {w}" for w in warnings])
        final_report = f"**安全提示**\n{warning_block}\n\n---\n\n" + final_report

    logger.info(f"[Safety] 审查完成，警告数量: {len(warnings)}")

    return {
        **state,
        "current_node": "safety_check",
        "safety_passed": passed,
        "safety_warnings": warnings,
        "final_report": final_report,
    }
