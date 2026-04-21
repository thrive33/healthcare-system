"""
v2/agents/multimodal_agent.py
多模态解析 Agent —— 支持 PDF病历、检验报告图片OCR、语音输入
自动提取医学实体并结构化存储
"""
import logging
import json
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState
from agents.llm_factory import get_llm
from tools.multimodal_parser import MultimodalParser

logger = logging.getLogger(__name__)

_parser: MultimodalParser | None = None


def _get_parser() -> MultimodalParser:
    global _parser
    if _parser is None:
        _parser = MultimodalParser()
    return _parser


ENTITY_EXTRACT_PROMPT = """你是一个医学信息提取专家。
从以下医疗文档文本中，提取所有关键的医学实体。

**提取的实体类型：**
- disease（疾病）：如高血压、糖尿病、冠心病
- symptom（症状）：如头痛、胸闷、乏力
- drug（药物）：如阿司匹林、二甲双胍、氨氯地平
- lab_value（检验值）：如血糖7.2mmol/L、血压140/90mmHg
- allergy（过敏史）：如青霉素过敏
- procedure（手术/治疗）：如冠状动脉支架术

**输出格式（严格JSON数组）：**
[
  {"type": "disease", "name": "高血压", "value": null, "date": "2023-05"},
  {"type": "lab_value", "name": "空腹血糖", "value": "7.2mmol/L", "date": "2024-01-15"},
  {"type": "drug", "name": "二甲双胍", "value": "500mg/次，每日两次", "date": null}
]

只输出JSON数组，不要任何其他文字。
"""


def multimodal_parser_node(state: HealthGraphState) -> HealthGraphState:
    """
    多模态解析节点：
    1. 解析上传的 PDF / 图片 / 语音文件
    2. 提取文本内容
    3. LLM 抽取医学实体
    4. 结构化存储供后续节点使用
    """
    uploaded_files = state.get("uploaded_files", [])

    if not uploaded_files:
        logger.info("[Multimodal] 无上传文件，跳过解析")
        return {**state, "current_node": "multimodal_parser",
                "parsed_documents": [], "extracted_entities": []}

    logger.info(f"[Multimodal] 开始解析 {len(uploaded_files)} 个文件...")
    parser = _get_parser()
    llm = get_llm(temperature=0.0)

    parsed_docs = []
    all_entities = []

    for file_path in uploaded_files:
        if not os.path.exists(file_path):
            logger.warning(f"[Multimodal] 文件不存在: {file_path}")
            continue

        try:
            # 根据文件类型选择解析方式
            ext = os.path.splitext(file_path)[1].lower()

            if ext == ".pdf":
                result = parser.parse_pdf(file_path)
            elif ext in [".jpg", ".jpeg", ".png", ".bmp", ".tiff"]:
                result = parser.parse_image_ocr(file_path)
            elif ext in [".mp3", ".wav", ".m4a", ".ogg"]:
                result = parser.parse_audio(file_path)
            else:
                logger.warning(f"[Multimodal] 不支持的文件格式: {ext}")
                continue

            parsed_docs.append({
                "file_path": file_path,
                "file_type": ext,
                "content": result.get("text", ""),
                "metadata": result.get("metadata", {}),
                "pages": result.get("pages", 1),
            })

            # 用 LLM 提取医学实体
            content = result.get("text", "")
            if content and len(content.strip()) > 20:
                entity_response = llm.invoke([
                    SystemMessage(content=ENTITY_EXTRACT_PROMPT),
                    HumanMessage(content=f"医疗文档内容：\n{content[:3000]}")
                ])

                raw = entity_response.content.strip()
                if "```json" in raw:
                    raw = raw.split("```json")[1].split("```")[0].strip()
                elif "```" in raw:
                    raw = raw.split("```")[1].split("```")[0].strip()

                entities = json.loads(raw)
                all_entities.extend(entities)
                logger.info(f"[Multimodal] 从 {os.path.basename(file_path)} 提取了 {len(entities)} 个医学实体")

        except json.JSONDecodeError as je:
            logger.warning(f"[Multimodal] 实体提取JSON解析失败: {je}")
        except Exception as e:
            logger.error(f"[Multimodal] 解析文件 {file_path} 失败: {e}")
            parsed_docs.append({
                "file_path": file_path,
                "file_type": ext if 'ext' in dir() else "unknown",
                "content": "",
                "error": str(e),
            })

    logger.info(f"[Multimodal] 解析完成，共提取 {len(all_entities)} 个医学实体")

    return {
        **state,
        "current_node": "multimodal_parser",
        "parsed_documents": parsed_docs,
        "extracted_entities": all_entities,
    }
