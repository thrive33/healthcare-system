"""
v2/tools/save_pdf.py
PDF 报告生成工具 —— 支持中文、自动处理字体路径、优雅降级
"""
import logging
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config import OUTPUT_DIR, FONT_PATH

logger = logging.getLogger(__name__)


def _find_font() -> str | None:
    """
    自动搜索可用的中文字体文件
    搜索顺序：配置路径 → 项目目录 → 系统常见路径
    """
    candidates = [
        FONT_PATH,
        os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets", "simhei.ttf"),
        os.path.join(os.path.dirname(os.path.dirname(__file__)), "simhei.ttf"),
        # Windows 系统字体
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simsun.ttc",
        # macOS
        "/System/Library/Fonts/STHeiti Light.ttc",
        "/Library/Fonts/Arial Unicode.ttf",
        # Linux
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/arphic/uming.ttc",
    ]

    for path in candidates:
        if path and os.path.exists(path):
            logger.info(f"[PDF] 使用字体: {path}")
            return path

    logger.warning("[PDF] 未找到中文字体，将使用 ASCII 降级输出")
    return None


def save_report_to_pdf(text: str, filename: str = "health_report.pdf") -> str:
    """
    将报告文本保存为 PDF 文件

    Args:
        text: 报告文本内容（支持 Markdown 标题格式）
        filename: 输出文件名

    Returns:
        PDF 文件的绝对路径
    """
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    output_path = os.path.join(OUTPUT_DIR, filename)

    font_path = _find_font()

    try:
        from fpdf import FPDF

        pdf = FPDF()
        pdf.set_auto_page_break(auto=True, margin=15)
        pdf.add_page()

        if font_path and font_path.endswith(".ttf"):
            # 使用中文 TTF 字体
            font_name = "CJK"
            pdf.add_font(font_name, "", font_path, uni=True)
        elif font_path and font_path.endswith((".ttc", ".otf")):
            # TTC/OTF 字体（部分系统字体）
            try:
                font_name = "CJK"
                pdf.add_font(font_name, "", font_path, uni=True)
            except Exception:
                font_name = None
        else:
            font_name = None

        # 逐行处理文本，识别 Markdown 标题并调整字号
        lines = text.split("\n")
        for line in lines:
            stripped = line.strip()
            if not stripped:
                pdf.ln(3)
                continue

            if font_name:
                if stripped.startswith("# "):
                    pdf.set_font(font_name, size=18)
                    pdf.multi_cell(0, 12, stripped[2:])
                    pdf.ln(2)
                elif stripped.startswith("## "):
                    pdf.set_font(font_name, size=15)
                    pdf.multi_cell(0, 10, stripped[3:])
                    pdf.ln(2)
                elif stripped.startswith("### "):
                    pdf.set_font(font_name, size=13)
                    pdf.multi_cell(0, 9, stripped[4:])
                    pdf.ln(1)
                elif stripped.startswith("**") and stripped.endswith("**"):
                    pdf.set_font(font_name, size=12)
                    pdf.multi_cell(0, 8, stripped.strip("*"))
                else:
                    pdf.set_font(font_name, size=11)
                    pdf.multi_cell(0, 7, stripped)
            else:
                # ASCII 降级：过滤非 ASCII 字符
                ascii_line = stripped.encode("ascii", errors="replace").decode("ascii")
                pdf.set_font("Helvetica", size=11)
                pdf.multi_cell(0, 7, ascii_line)

        pdf.output(output_path)
        logger.info(f"[PDF] 报告已保存: {output_path}")
        return output_path

    except ImportError:
        logger.error("[PDF] fpdf 未安装，降级为 TXT 文件")
        txt_path = output_path.replace(".pdf", ".txt")
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(text)
        return txt_path

    except Exception as e:
        logger.error(f"[PDF] PDF生成失败: {e}，降级为TXT")
        txt_path = output_path.replace(".pdf", ".txt")
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(text)
        return txt_path
