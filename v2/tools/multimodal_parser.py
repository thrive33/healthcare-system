"""
v2/tools/multimodal_parser.py
多模态文档解析器 —— PDF / 图片OCR / 语音转文字
"""
import logging
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

logger = logging.getLogger(__name__)


class MultimodalParser:
    """多模态解析器，支持 PDF、图片（OCR）、语音（Whisper）"""

    def parse_pdf(self, file_path: str) -> dict:
        """
        解析 PDF 文件（体检报告、出院小结、病历等）
        优先使用 pdfplumber（支持表格），降级到 pdfminer
        """
        text = ""
        metadata = {}
        pages = 0

        # 优先尝试 pdfplumber（表格解析更好）
        try:
            import pdfplumber
            with pdfplumber.open(file_path) as pdf:
                pages = len(pdf.pages)
                metadata = pdf.metadata or {}
                page_texts = []
                for i, page in enumerate(pdf.pages):
                    page_text = page.extract_text() or ""

                    # 提取表格（检验报告常为表格形式）
                    tables = page.extract_tables()
                    for table in tables:
                        for row in table:
                            if row:
                                row_text = " | ".join([str(cell) for cell in row if cell])
                                if row_text.strip():
                                    page_text += "\n" + row_text

                    page_texts.append(f"【第{i+1}页】\n{page_text}")

                text = "\n\n".join(page_texts)
                logger.info(f"[PDF] pdfplumber 解析成功: {os.path.basename(file_path)}, {pages}页")

        except ImportError:
            # 降级到 pdfminer
            try:
                from pdfminer.high_level import extract_text as pdfminer_extract
                text = pdfminer_extract(file_path)
                pages = text.count('\f') + 1
                logger.info(f"[PDF] pdfminer 解析成功: {os.path.basename(file_path)}")
            except Exception as e:
                logger.error(f"[PDF] 解析失败: {e}")
                text = f"PDF解析失败: {e}"

        except Exception as e:
            logger.error(f"[PDF] pdfplumber 解析失败: {e}")
            text = f"PDF解析失败: {e}"

        return {
            "text": text.strip(),
            "metadata": metadata,
            "pages": pages,
            "parser": "pdfplumber" if "pdfplumber" in sys.modules else "pdfminer",
        }

    def parse_image_ocr(self, file_path: str) -> dict:
        """
        图片 OCR 识别（检验报告图片、处方图片等）
        支持中文医疗文档
        优先使用视觉大模型（效果更好），降级到 pytesseract
        """
        import base64

        # 优先尝试视觉大模型 OCR
        try:
            from openai import OpenAI
            from config import ONEAPI_API_BASE, ONEAPI_API_KEY, ONEAPI_CHAT_MODEL

            with open(file_path, "rb") as f:
                image_data = base64.b64encode(f.read()).decode("utf-8")

            ext = os.path.splitext(file_path)[1].lower().lstrip(".")
            mime_map = {"jpg": "jpeg", "jpeg": "jpeg", "png": "png",
                        "bmp": "bmp", "tiff": "tiff"}
            mime = mime_map.get(ext, "jpeg")

            client = OpenAI(base_url=ONEAPI_API_BASE, api_key=ONEAPI_API_KEY)
            response = client.chat.completions.create(
                model=ONEAPI_CHAT_MODEL,
                messages=[{
                    "role": "user",
                    "content": [
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/{mime};base64,{image_data}"}
                        },
                        {
                            "type": "text",
                            "text": "请识别图片中的所有文字内容，特别注意检验指标名称、数值和单位。保持原始格式输出。"
                        }
                    ]
                }],
                max_tokens=2000,
            )
            text = response.choices[0].message.content
            logger.info(f"[OCR] 视觉模型识别成功: {os.path.basename(file_path)}")
            return {"text": text, "metadata": {"method": "vision_model"}, "pages": 1}

        except Exception as e:
            logger.warning(f"[OCR] 视觉模型失败，尝试pytesseract: {e}")

        # 降级到 pytesseract
        try:
            import pytesseract
            from PIL import Image

            image = Image.open(file_path)
            # 支持中文识别
            text = pytesseract.image_to_string(image, lang="chi_sim+eng")
            logger.info(f"[OCR] pytesseract 识别成功: {os.path.basename(file_path)}")
            return {"text": text, "metadata": {"method": "pytesseract"}, "pages": 1}

        except ImportError:
            logger.warning("[OCR] pytesseract 未安装，返回空文本")
            return {
                "text": f"图片文件：{os.path.basename(file_path)}（OCR库未安装，请安装 pytesseract 或确保视觉模型可用）",
                "metadata": {"method": "none"},
                "pages": 1,
            }
        except Exception as e:
            logger.error(f"[OCR] 识别失败: {e}")
            return {"text": f"图片解析失败: {e}", "metadata": {}, "pages": 1}

    def parse_audio(self, file_path: str) -> dict:
        """
        语音转文字（患者口述症状）
        使用 OpenAI Whisper API
        """
        try:
            from openai import OpenAI
            from config import ONEAPI_API_BASE, ONEAPI_API_KEY

            client = OpenAI(base_url=ONEAPI_API_BASE, api_key=ONEAPI_API_KEY)

            with open(file_path, "rb") as audio_file:
                transcript = client.audio.transcriptions.create(
                    model="whisper-1",
                    file=audio_file,
                    language="zh",
                    prompt="这是医疗相关的语音，可能包含症状描述、用药情况、检查结果等信息。"
                )

            text = transcript.text
            logger.info(f"[Audio] Whisper 转录成功: {os.path.basename(file_path)}")
            return {
                "text": text,
                "metadata": {"method": "whisper", "language": "zh"},
                "pages": 1,
            }

        except Exception as e:
            logger.error(f"[Audio] 语音转录失败: {e}")
            return {
                "text": f"语音文件：{os.path.basename(file_path)}（转录失败: {e}）",
                "metadata": {"method": "failed"},
                "pages": 1,
            }

    def parse_structured_json(self, file_path: str) -> dict:
        """
        解析结构化健康数据（JSON/CSV 格式，如可穿戴设备数据）
        """
        import json

        ext = os.path.splitext(file_path)[1].lower()

        try:
            if ext == ".json":
                with open(file_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                # 将 JSON 转为可读文本
                text = json.dumps(data, ensure_ascii=False, indent=2)
                return {"text": text, "metadata": {"format": "json"}, "pages": 1}

            elif ext == ".csv":
                try:
                    import pandas as pd
                    df = pd.read_csv(file_path, encoding="utf-8")
                    text = df.to_string(max_rows=100)
                    return {"text": text, "metadata": {"format": "csv",
                            "rows": len(df), "cols": len(df.columns)}, "pages": 1}
                except ImportError:
                    with open(file_path, "r", encoding="utf-8") as f:
                        text = f.read()
                    return {"text": text, "metadata": {"format": "csv"}, "pages": 1}

        except Exception as e:
            return {"text": f"结构化数据解析失败: {e}", "metadata": {}, "pages": 1}
