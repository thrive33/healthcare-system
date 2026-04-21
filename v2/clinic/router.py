"""
v2/clinic/router.py
诊所 AI 大脑 —— B端SaaS API 路由
场景：基层医疗机构患者档案管理、接诊辅助、处方合规检查、随访管理
"""
import uuid
import logging
import json
import asyncio
from datetime import datetime, date
from typing import List, Optional, Dict, Any

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from graph.health_graph import run_health_analysis
from tools.vector_search import HybridSearchEngine
from tools.graph_search import KnowledgeGraphEngine
from config import UPLOAD_DIR, OUTPUT_DIR

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/clinic", tags=["诊所AI大脑"])

# 模块级单例
_search_engine: HybridSearchEngine | None = None
_kg_engine: KnowledgeGraphEngine | None = None


def get_search_engine() -> HybridSearchEngine:
    global _search_engine
    if _search_engine is None:
        _search_engine = HybridSearchEngine()
    return _search_engine


def get_kg_engine() -> KnowledgeGraphEngine:
    global _kg_engine
    if _kg_engine is None:
        _kg_engine = KnowledgeGraphEngine()
    return _kg_engine


# ── 数据模型 ─────────────────────────────────────────────────

class PatientQueryRequest(BaseModel):
    """患者档案查询请求"""
    query: str = Field(..., description="自然语言查询，如：这个患者上次用了什么药？")
    patient_id: str = Field(..., description="患者ID")
    session_id: Optional[str] = None


class MedicalAnalysisRequest(BaseModel):
    """医疗分析请求（接诊辅助）"""
    chief_complaint: str = Field(..., description="主诉症状，如：头痛3天，伴恶心")
    patient_id: str = Field(..., description="患者ID")
    uploaded_files: Optional[List[str]] = Field(default=[], description="已上传的文件路径")


class PrescriptionCheckRequest(BaseModel):
    """处方合规检查请求"""
    patient_id: str = Field(..., description="患者ID")
    prescribed_drugs: List[str] = Field(..., description="处方药物列表")
    diagnosis: Optional[str] = Field(None, description="诊断")


class FollowUpRequest(BaseModel):
    """随访管理请求"""
    patient_id: str = Field(..., description="患者ID")
    patient_name: str = Field(..., description="患者姓名")
    condition: str = Field(..., description="慢病情况，如：高血压、糖尿病")
    last_visit: Optional[str] = Field(None, description="上次随访日期 YYYY-MM-DD")
    key_metrics: Optional[Dict[str, str]] = Field(
        default={}, description="关键指标，如：{血压: '140/90', 血糖: '7.2'}"
    )


class AddHealthRecordRequest(BaseModel):
    """添加健康记录请求"""
    patient_id: str
    patient_name: str
    record_type: str = Field(..., description="记录类型：checkup/diagnosis/prescription/followup")
    content: str = Field(..., description="记录内容")
    date: Optional[str] = Field(None, description="记录日期 YYYY-MM-DD")
    metadata: Optional[Dict[str, Any]] = Field(default={})


class SearchRecordsRequest(BaseModel):
    """档案检索请求"""
    patient_id: Optional[str] = Field(default=None, description="患者ID（可选）")
    query: Optional[str] = Field(default=None, description="检索关键词（可选）")
    top_k: int = Field(default=5, description="返回条数")


# ── API 端点 ─────────────────────────────────────────────────

@router.post("/query", summary="患者档案智能检索")
async def query_patient_records(request: PatientQueryRequest):
    """
    自然语言查询患者档案
    示例：「帮我找这个患者上次用了什么药，有没有过敏史」
    """
    logger.info(f"[Clinic] 查询请求: patient={request.patient_id}, query={request.query[:50]}")

    try:
        result = run_health_analysis(
            user_query=request.query,
            patient_id=request.patient_id,
            session_id=request.session_id or uuid.uuid4().hex,
        )

        return {
            "success": True,
            "patient_id": request.patient_id,
            "report": result["final_report"],
            "drug_interactions": result.get("drug_interactions", []),
            "safety_warnings": result.get("safety_warnings", []),
            "critic_score": result.get("critic_score"),
            "session_id": result["session_id"],
        }
    except Exception as e:
        logger.error(f"[Clinic] 查询失败: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/assist", summary="接诊辅助 - 相似病例检索")
async def medical_assist(request: MedicalAnalysisRequest):
    """
    接诊辅助：根据主诉自动检索相似历史病例，提供参考诊断路径
    """
    logger.info(f"[Clinic] 接诊辅助: patient={request.patient_id}, 主诉={request.chief_complaint[:50]}")

    query = f"患者主诉：{request.chief_complaint}。请检索相似历史病例和诊断路径。"

    def build_quick_report() -> str:
        """超时或异常时的本地快速降级报告（不依赖大模型）"""
        try:
            engine = get_search_engine()
            bm25_docs = engine.bm25_search(request.chief_complaint, top_k=3)
        except Exception:
            bm25_docs = []

        lines = [
            "## 接诊辅助（快速模式）",
            f"- 患者ID：{request.patient_id}",
            f"- 主诉：{request.chief_complaint}",
            "",
            "### 初步接诊建议",
            "1. 优先完善现病史：起病时间、诱因、持续时间、加重/缓解因素。",
            "2. 补充危险信号：意识改变、持续高热、胸痛胸闷、呼吸困难、持续呕吐等。",
            "3. 建议先做生命体征与基础检查（血压、心率、体温、血氧、必要时血常规/心电图）。",
            "",
            "### 相似历史片段（BM25快速检索）",
        ]

        if bm25_docs:
            for idx, doc in enumerate(bm25_docs, start=1):
                snippet = (doc or "").replace("\n", " ").strip()
                if len(snippet) > 140:
                    snippet = snippet[:140] + "..."
                lines.append(f"{idx}. {snippet}")
        else:
            lines.append("1. 暂无可用历史片段，建议先补录患者档案后再生成深度分析。")

        lines.extend([
            "",
            "### 下一步",
            "- 完善主诉和既往史后可再次点击生成，获取深度结构化报告。",
            "- 如症状进行性加重，请优先线下评估与急诊分诊。",
        ])
        return "\n".join(lines)

    try:
        result = await asyncio.wait_for(
            asyncio.to_thread(
                run_health_analysis,
                user_query=query,
                patient_id=request.patient_id,
                uploaded_files=request.uploaded_files,
            ),
            timeout=120,
        )
        return {
            "success": True,
            "chief_complaint": request.chief_complaint,
            "analysis_report": result.get("final_report", ""),
            "pdf_path": result.get("pdf_path"),
            "drug_interactions": result.get("drug_interactions", []),
            "mode": "deep",
            "timed_out": False,
        }
    except asyncio.TimeoutError:
        logger.warning(
            f"[Clinic] 接诊辅助深度模式超时，自动降级快速模式: patient={request.patient_id}"
        )
        return {
            "success": True,
            "chief_complaint": request.chief_complaint,
            "analysis_report": build_quick_report(),
            "pdf_path": None,
            "drug_interactions": [],
            "mode": "quick",
            "timed_out": True,
            "message": "深度分析耗时较长，已返回快速接诊建议。",
        }
    except Exception as e:
        logger.error(f"[Clinic] 接诊辅助失败，降级快速模式: {e}")
        return {
            "success": True,
            "chief_complaint": request.chief_complaint,
            "analysis_report": build_quick_report(),
            "pdf_path": None,
            "drug_interactions": [],
            "mode": "quick",
            "timed_out": False,
            "message": "深度分析异常，已返回快速接诊建议。",
        }


@router.post("/prescription/check", summary="处方合规检查")
async def check_prescription(request: PrescriptionCheckRequest):
    """
    处方合规检查：自动检测处方与患者既往病史、过敏记录的潜在冲突
    同时检查药物相互作用
    """
    logger.info(f"[Clinic] 处方检查: patient={request.patient_id}, 药物={request.prescribed_drugs}")

    kg = get_kg_engine()

    # 检查药物相互作用
    drug_interactions = kg.check_drug_interactions(request.prescribed_drugs)

    # 查询患者档案中的过敏史和禁忌
    query = (
        f"患者 {request.patient_id} 的过敏史、用药禁忌和既往病史。"
        f"本次处方药物：{', '.join(request.prescribed_drugs)}。"
        f"诊断：{request.diagnosis or '未提供'}。"
        f"请检查是否存在用药冲突。"
    )

    try:
        result = run_health_analysis(
            user_query=query,
            patient_id=request.patient_id,
        )

        # 综合判断
        has_risk = len(drug_interactions) > 0
        risk_level = "high" if has_risk else "low"

        return {
            "success": True,
            "patient_id": request.patient_id,
            "prescribed_drugs": request.prescribed_drugs,
            "risk_level": risk_level,
            "drug_interactions": drug_interactions,
            "allergy_check_report": result["final_report"],
            "safety_warnings": result.get("safety_warnings", []),
            "recommendation": "⚠️ 存在药物相互作用风险，请医生审查" if has_risk else "✅ 暂未发现明显用药风险",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/followup/generate", summary="生成个性化随访问卷")
async def generate_followup(request: FollowUpRequest):
    """
    慢病随访管理：智能随访提醒 + 自动生成个性化随访问卷
    """
    from agents.llm_factory import get_llm
    from langchain_core.messages import HumanMessage, SystemMessage

    logger.info(f"[Clinic] 生成随访问卷: patient={request.patient_id}, 病情={request.condition}")

    llm = get_llm(temperature=0.5)

    metrics_text = "\n".join([f"- {k}: {v}" for k, v in request.key_metrics.items()]) \
        if request.key_metrics else "暂无最新指标"

    prompt = f"""
患者信息：
- 姓名：{request.patient_name}
- 患者ID：{request.patient_id}
- 慢病情况：{request.condition}
- 上次随访：{request.last_visit or '未知'}
- 最近关键指标：
{metrics_text}

请生成一份个性化的随访问卷，包含：
1. 症状变化询问（5-8个问题）
2. 用药依从性检查（3-4个问题）
3. 生活方式评估（3-4个问题）
4. 指标变化记录模板
5. 下次随访建议时间和重点

输出格式：结构清晰、问题简洁，患者易于理解和回答。
"""

    try:
        response = llm.invoke([
            SystemMessage(content="你是一位专业的慢病管理随访专家，擅长设计个性化随访问卷。"),
            HumanMessage(content=prompt)
        ])

        # 计算建议随访日期（基于慢病类型）
        from datetime import timedelta
        today = date.today()
        if "糖尿病" in request.condition or "高血压" in request.condition:
            next_followup = (today + timedelta(days=30)).isoformat()
        else:
            next_followup = (today + timedelta(days=90)).isoformat()

        return {
            "success": True,
            "patient_id": request.patient_id,
            "patient_name": request.patient_name,
            "condition": request.condition,
            "followup_questionnaire": response.content,
            "suggested_next_followup": next_followup,
            "generated_at": datetime.now().isoformat(),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/records/add", summary="添加健康记录到知识库")
async def add_health_record(request: AddHealthRecordRequest):
    """
    向知识库添加新的健康记录（支持体检报告、诊断记录、处方、随访记录等）
    """
    engine = get_search_engine()
    kg = get_kg_engine()

    record_date = request.date or date.today().isoformat()

    # 构建结构化文档
    doc_text = (
        f"患者ID: {request.patient_id} | 患者姓名: {request.patient_name} | "
        f"记录类型: {request.record_type} | 日期: {record_date}\n"
        f"{request.content}"
    )

    metadata = {
        "patient_id": request.patient_id,
        "patient_name": request.patient_name,
        "record_type": request.record_type,
        "date": record_date,
        **request.metadata,
    }

    doc_id = f"{request.patient_id}_{request.record_type}_{record_date}_{uuid.uuid4().hex[:8]}"

    try:
        # 添加到向量数据库
        engine.add_documents(
            texts=[doc_text],
            metadatas=[metadata],
            ids=[doc_id],
        )
        logger.info(f"[Clinic] 健康记录已添加: {doc_id}")
        return {
            "success": True,
            "doc_id": doc_id,
            "message": f"健康记录已成功添加到知识库",
        }
    except Exception as e:
        logger.error(f"[Clinic] 添加记录失败: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/records/search", summary="档案向量检索")
async def search_health_records(request: SearchRecordsRequest):
    """
    检索患者档案（支持语义检索 + 患者ID过滤）
    - 如果提供 query，则做向量检索
    - 如果未提供 query 但提供 patient_id，则按患者过滤最近记录
    """
    engine = get_search_engine()
    if engine.collection is None:
        raise HTTPException(status_code=500, detail="向量库未初始化")

    top_k = max(1, min(request.top_k or 5, 20))
    where = {"patient_id": request.patient_id} if request.patient_id else None

    def parse_record_text(text: str) -> Dict[str, Any]:
        try:
            header, body = text.split("\n", 1)
        except ValueError:
            header, body = text, ""
        meta = {"content": body or text}
        for part in header.split("|"):
            if "患者ID" in part:
                meta["patient_id"] = part.split(":", 1)[-1].strip()
            if "患者姓名" in part:
                meta["patient_name"] = part.split(":", 1)[-1].strip()
            if "记录类型" in part:
                meta["record_type"] = part.split(":", 1)[-1].strip()
            if "日期" in part:
                meta["date"] = part.split(":", 1)[-1].strip()
        return meta

    def fallback_search() -> List[Dict[str, Any]]:
        corpus = getattr(engine, "bm25_corpus", []) or []
        items = []
        query = (request.query or "").strip()
        for text in corpus:
            if request.patient_id and f"患者ID: {request.patient_id}" not in text:
                continue
            if query and query not in text:
                continue
            items.append(parse_record_text(text))
            if len(items) >= top_k:
                break
        return items

    try:
        if engine.collection.count() == 0:
            return {"success": True, "results": [], "total": 0}

        if request.query:
            from tools.vector_search import get_embeddings

            embeddings = get_embeddings([request.query])
            results = engine.collection.query(
                query_embeddings=embeddings,
                n_results=min(top_k, max(engine.collection.count(), 1)),
                where=where,
                include=["documents", "metadatas", "distances", "ids"],
            )

            docs = results.get("documents", [[]])[0]
            metas = results.get("metadatas", [[]])[0]
            ids = results.get("ids", [[]])[0]
            distances = results.get("distances", [[]])[0]

            items = []
            for i in range(len(docs)):
                score = None
                if i < len(distances) and distances[i] is not None:
                    score = float(1.0 / (1.0 + distances[i]))
                items.append(
                    {
                        "id": ids[i] if i < len(ids) else None,
                        "content": docs[i],
                        **(metas[i] or {}),
                        "score": score,
                    }
                )
        elif request.patient_id:
            results = engine.collection.get(
                where=where,
                limit=top_k,
                include=["documents", "metadatas", "ids"],
            )
            docs = results.get("documents", [])
            metas = results.get("metadatas", [])
            ids = results.get("ids", [])
            items = [
                {
                    "id": ids[i] if i < len(ids) else None,
                    "content": docs[i],
                    **(metas[i] or {}),
                }
                for i in range(len(docs))
            ]
        else:
            items = []

        return {"success": True, "results": items, "total": len(items)}
    except Exception as e:
        logger.error(f"[Clinic] 搜索失败: {e}")
        items = fallback_search()
        return {"success": True, "results": items, "total": len(items), "fallback": True}


@router.post("/upload", summary="上传医疗文档（PDF/图片/语音）")
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    patient_id: str = Form(...),
    record_type: str = Form(default="upload"),
):
    """
    上传医疗文档并自动解析入库
    支持：PDF病历、检验报告图片、语音描述
    """
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    # 保存上传文件
    file_ext = os.path.splitext(file.filename)[1].lower()
    saved_filename = f"{patient_id}_{uuid.uuid4().hex[:8]}{file_ext}"
    saved_path = os.path.join(UPLOAD_DIR, saved_filename)

    with open(saved_path, "wb") as f:
        content = await file.read()
        f.write(content)

    logger.info(f"[Clinic] 文件已上传: {saved_path}")

    status_path = os.path.join(UPLOAD_DIR, f"{saved_filename}.status.json")
    try:
        with open(status_path, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "status": "processing",
                    "patient_id": patient_id,
                    "record_type": record_type,
                    "file_path": saved_path,
                    "filename": saved_filename,
                    "updated_at": datetime.now().isoformat(),
                },
                f,
                ensure_ascii=False,
                indent=2,
            )
    except Exception as e:
        logger.warning(f"[Clinic] 写入解析状态失败: {e}")

    # 后台异步解析并入库
    async def parse_and_index():
        try:
            from tools.multimodal_parser import MultimodalParser
            from langchain_core.messages import HumanMessage, SystemMessage
            from agents.llm_factory import get_llm
            import json

            parser = MultimodalParser()

            if file_ext == ".pdf":
                result = parser.parse_pdf(saved_path)
            elif file_ext in [".jpg", ".jpeg", ".png", ".bmp"]:
                result = parser.parse_image_ocr(saved_path)
            elif file_ext in [".mp3", ".wav", ".m4a"]:
                result = parser.parse_audio(saved_path)
            else:
                return

            text_content = result.get("text", "")
            if text_content and len(text_content.strip()) > 20:
                engine = get_search_engine()
                engine.add_documents(
                    texts=[f"患者ID: {patient_id} | 文件: {file.filename}\n{text_content}"],
                    metadatas=[{"patient_id": patient_id, "file_path": saved_path,
                                "record_type": record_type}],
                )
                logger.info(f"[Clinic] 文件已解析并入库: {file.filename}")

            try:
                preview = text_content[:800] if text_content else ""
                with open(status_path, "w", encoding="utf-8") as f:
                    json.dump(
                        {
                            "status": "completed",
                            "patient_id": patient_id,
                            "record_type": record_type,
                            "file_path": saved_path,
                            "filename": saved_filename,
                            "text_preview": preview,
                            "updated_at": datetime.now().isoformat(),
                        },
                        f,
                        ensure_ascii=False,
                        indent=2,
                    )
            except Exception as e:
                logger.warning(f"[Clinic] 写入解析完成状态失败: {e}")
        except Exception as e:
            logger.error(f"[Clinic] 后台解析失败: {e}")
            try:
                with open(status_path, "w", encoding="utf-8") as f:
                    json.dump(
                        {
                            "status": "failed",
                            "patient_id": patient_id,
                            "record_type": record_type,
                            "file_path": saved_path,
                            "filename": saved_filename,
                            "error": str(e),
                            "updated_at": datetime.now().isoformat(),
                        },
                        f,
                        ensure_ascii=False,
                        indent=2,
                    )
            except Exception as err:
                logger.warning(f"[Clinic] 写入解析失败状态失败: {err}")

    background_tasks.add_task(parse_and_index)

    return {
        "success": True,
        "file_path": saved_path,
        "filename": saved_filename,
        "message": "文件已上传，正在后台解析入库，稍后可查询",
    }


@router.get("/upload/status/{filename}", summary="查询上传解析状态")
async def get_upload_status(filename: str):
    status_path = os.path.join(UPLOAD_DIR, f"{filename}.status.json")
    if not os.path.exists(status_path):
        raise HTTPException(status_code=404, detail="解析状态不存在")
    try:
        with open(status_path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/report/download/{filename}", summary="下载PDF报告")
async def download_report(filename: str):
    """下载生成的 PDF 报告"""
    file_path = os.path.join(OUTPUT_DIR, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="报告文件不存在")
    return FileResponse(
        path=file_path,
        media_type="application/pdf",
        filename=filename,
    )


@router.get("/dashboard/stats", summary="诊所经营数据看板")
async def get_dashboard_stats():
    """
    获取诊所经营数据统计（查询次数、患者数量等基础统计）
    """
    engine = get_search_engine()

    try:
        collection = engine.collection
        total_records = collection.count() if collection else 0

        # 从元数据统计患者数量和记录类型分布
        all_meta = collection.get(include=["metadatas"]) if collection else {"metadatas": []}
        metadatas = all_meta.get("metadatas", []) or []

        patient_ids = set()
        type_counter: Dict[str, int] = {}

        for meta in metadatas:
            if meta:
                if pid := meta.get("patient_id"):
                    patient_ids.add(pid)
                rt = meta.get("record_type", "unknown")
                type_counter[rt] = type_counter.get(rt, 0) + 1

        return {
            "success": True,
            "stats": {
                "total_records": total_records,
                "total_patients": len(patient_ids),
                "record_type_distribution": type_counter,
                "last_updated": datetime.now().isoformat(),
            }
        }
    except Exception as e:
        return {"success": False, "error": str(e), "stats": {}}
