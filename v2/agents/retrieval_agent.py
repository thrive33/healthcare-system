"""
v2/agents/retrieval_agent.py
混合检索 Agent —— BM25 + 向量检索 + BGE 重排序，RRF 融合
"""
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from graph.state import HealthGraphState
from tools.vector_search import HybridSearchEngine

logger = logging.getLogger(__name__)

# 模块级单例，避免重复初始化
_search_engine: HybridSearchEngine | None = None


def _get_engine() -> HybridSearchEngine:
    global _search_engine
    if _search_engine is None:
        _search_engine = HybridSearchEngine()
    return _search_engine


def retrieval_node(state: HealthGraphState) -> HealthGraphState:
    """
    混合检索节点：
    1. 向量检索（ChromaDB）
    2. BM25 关键词检索
    3. RRF 融合排序
    4. BGE-Reranker 重排序（可选）
    """
    logger.info(f"[Retrieval] 开始混合检索: {state['user_query'][:50]}...")

    engine = _get_engine()

    # 针对每个子任务分别检索后合并
    all_vector = []
    all_bm25 = []
    all_hybrid = []

    queries = state.get("sub_tasks") or [state["user_query"]]

    # 如果有解析出的文档内容，也加入检索上下文
    doc_context = ""
    if state.get("parsed_documents"):
        doc_texts = [d.get("content", "") for d in state["parsed_documents"]]
        doc_context = "\n".join(doc_texts[:3])  # 最多取前3篇

    for query in queries:
        enriched_query = query
        if doc_context:
            enriched_query = f"{query}\n参考文档内容：{doc_context[:500]}"

        results = engine.search(enriched_query, top_k=5)
        all_vector.extend(results.get("vector", []))
        all_bm25.extend(results.get("bm25", []))
        all_hybrid.extend(results.get("hybrid", []))

    # 去重
    def dedup(lst):
        seen = set()
        out = []
        for item in lst:
            if item not in seen:
                seen.add(item)
                out.append(item)
        return out

    logger.info(f"[Retrieval] 混合检索完成，共获取 {len(all_hybrid)} 条结果")

    return {
        **state,
        "current_node": "hybrid_retrieval",
        "vector_results": dedup(all_vector),
        "bm25_results": dedup(all_bm25),
        "hybrid_results": dedup(all_hybrid),
    }
