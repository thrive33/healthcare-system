"""
v2/main.py
健康档案助手 v2 —— FastAPI 主入口
集成 LangGraph 多 Agent 架构 + GraphRAG + 多模态解析 + 诊所SaaS场景
"""
import os
import sys
import uuid
import time
import json
import logging
import asyncio
from contextlib import asynccontextmanager
from typing import List, Optional

import uvicorn
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import PORT, LOG_LEVEL, OUTPUT_DIR, UPLOAD_DIR

# 配置日志
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


# ── 生命周期管理 ──────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用启动/关闭时的初始化与清理"""
    logger.info("=" * 60)
    logger.info("  健康档案助手 v2 启动中...")
    logger.info("  架构: LangGraph 多Agent + GraphRAG + 多模态")
    logger.info("=" * 60)

    # 预热：提前初始化图谱，避免首次请求超时
    try:
        from graph.health_graph import get_health_graph
        get_health_graph()
        logger.info("✅ LangGraph 状态机预热完成")
    except Exception as e:
        logger.warning(f"⚠️  状态机预热失败（首次请求会稍慢）: {e}")

    try:
        from tools.vector_search import HybridSearchEngine
        HybridSearchEngine()
        logger.info("✅ 混合检索引擎初始化完成")
    except Exception as e:
        logger.warning(f"⚠️  检索引擎初始化失败: {e}")

    logger.info(f"✅ 服务就绪，监听端口: {PORT}")
    yield
    logger.info("正在关闭服务...")


# ── FastAPI 应用 ──────────────────────────────────────────────

app = FastAPI(
    title="健康档案助手 v2",
    description="基于 LangGraph 多Agent + GraphRAG + 多模态的智能健康档案分析系统",
    version="2.0.0",
    lifespan=lifespan,
)

# CORS 跨域（前端调用）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册诊所场景路由
from clinic.router import router as clinic_router
app.include_router(clinic_router)

# 注册联邦学习与隐私路由
from federated.router import router as federated_router
app.include_router(federated_router)


# ── 数据模型（OpenAI 兼容格式）────────────────────────────────

class Message(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    messages: List[Message]
    stream: Optional[bool] = False
    patient_id: Optional[str] = Field(default=None, description="患者ID（可选）")
    uploaded_files: Optional[List[str]] = Field(default=[], description="已上传文件路径列表")
    session_id: Optional[str] = None


class ChatCompletionResponseChoice(BaseModel):
    index: int
    message: Message
    finish_reason: Optional[str] = None


class ChatCompletionResponse(BaseModel):
    id: str = Field(default_factory=lambda: f"chatcmpl-{uuid.uuid4().hex}")
    object: str = "chat.completion"
    created: int = Field(default_factory=lambda: int(time.time()))
    choices: List[ChatCompletionResponseChoice]
    system_fingerprint: Optional[str] = None


# ── 核心接口 ──────────────────────────────────────────────────

@app.post("/v1/chat/completions", summary="健康档案分析（OpenAI兼容接口）")
async def chat_completions(request: ChatCompletionRequest):
    """
    主分析接口，兼容 OpenAI Chat Completions 格式
    支持流式和非流式输出

    扩展字段：
    - patient_id: 患者ID
    - uploaded_files: 上传文件路径列表（多模态）
    - session_id: 会话ID
    """
    from graph.health_graph import run_health_analysis

    user_query = request.messages[-1].content
    session_id = request.session_id or uuid.uuid4().hex

    logger.info(f"[API] 收到分析请求: query={user_query[:60]}..., "
                f"patient={request.patient_id}, files={len(request.uploaded_files or [])}")

    try:
        result = run_health_analysis(
            user_query=user_query,
            patient_id=request.patient_id or "unknown",
            uploaded_files=request.uploaded_files or [],
            session_id=session_id,
        )

        final_report = result.get("final_report", "分析失败，请重试")
        pdf_path = result.get("pdf_path")
        pdf_filename = os.path.basename(pdf_path) if pdf_path else None

        # 附加元数据到响应
        meta_info = ""
        if result.get("drug_interactions"):
            meta_info += f"\n\n---\n**⚠️ 检测到 {len(result['drug_interactions'])} 个药物相互作用风险**"
        if result.get("critic_score"):
            meta_info += f"\n**报告质量评分: {result['critic_score']:.0f}/100**"
        if pdf_filename:
            meta_info += f"\n**📄 PDF报告: /clinic/report/download/{pdf_filename}**"

        formatted_response = final_report + meta_info

        # 流式输出
        if request.stream:
            async def generate_stream():
                chunk_id = f"chatcmpl-{uuid.uuid4().hex}"
                for line in formatted_response.split("\n"):
                    chunk = {
                        "id": chunk_id,
                        "object": "chat.completion.chunk",
                        "created": int(time.time()),
                        "choices": [{
                            "index": 0,
                            "delta": {"content": line + "\n"},
                            "finish_reason": None,
                        }]
                    }
                    yield f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n"
                    await asyncio.sleep(0.05)

                final_chunk = {
                    "id": chunk_id,
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]
                }
                yield f"data: {json.dumps(final_chunk)}\n\n"
                yield "data: [DONE]\n\n"

            return StreamingResponse(generate_stream(), media_type="text/event-stream")

        # 非流式输出
        response = ChatCompletionResponse(
            choices=[ChatCompletionResponseChoice(
                index=0,
                message=Message(role="assistant", content=formatted_response),
                finish_reason="stop",
            )]
        )
        return JSONResponse(content=response.model_dump())

    except Exception as e:
        logger.error(f"[API] 处理请求失败: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/v1/analyze/multimodal", summary="多模态文档上传分析")
async def analyze_multimodal(
    file: UploadFile = File(...),
    query: str = Form(...),
    patient_id: str = Form(default="unknown"),
):
    """
    上传文件并直接分析（PDF/图片/语音 + 问题）
    一站式接口：上传 → 解析 → 检索 → 生成报告
    """
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    # 保存上传文件
    ext = os.path.splitext(file.filename)[1].lower()
    saved_path = os.path.join(UPLOAD_DIR, f"{patient_id}_{uuid.uuid4().hex[:8]}{ext}")

    with open(saved_path, "wb") as f:
        content = await file.read()
        f.write(content)

    logger.info(f"[API] 多模态分析: file={file.filename}, query={query[:50]}")

    from graph.health_graph import run_health_analysis
    result = run_health_analysis(
        user_query=query,
        patient_id=patient_id,
        uploaded_files=[saved_path],
    )

    return {
        "success": True,
        "uploaded_file": saved_path,
        "report": result["final_report"],
        "pdf_path": result.get("pdf_path"),
        "drug_interactions": result.get("drug_interactions", []),
        "safety_warnings": result.get("safety_warnings", []),
        "extracted_entities": result.get("execution_plan", []),
    }


@app.get("/health", summary="健康检查")
async def health_check():
    return {
        "status": "ok",
        "version": "2.0.0",
        "timestamp": datetime.now().isoformat() if (datetime := __import__("datetime").datetime) else "",
        "features": [
            "LangGraph多Agent架构",
            "GraphRAG知识图谱检索",
            "BM25+向量混合检索",
            "多模态文档解析（PDF/OCR/语音）",
            "Critic自我评审优化",
            "Safety医疗安全审查",
            "诊所SaaS场景",
        ]
    }


@app.get("/", summary="API 文档入口")
async def root():
    return {
        "message": "健康档案助手 v2 API",
        "docs": "/docs",
        "redoc": "/redoc",
        "version": "2.0.0",
    }


# ── 启动 ──────────────────────────────────────────────────────

if __name__ == "__main__":
    logger.info(f"在端口 {PORT} 上启动服务器...")
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=PORT,
        reload=False,
        log_level=LOG_LEVEL.lower(),
    )
