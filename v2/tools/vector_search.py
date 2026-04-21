"""
v2/tools/vector_search.py
混合检索引擎 —— BM25（稀疏）+ ChromaDB 向量（稠密）+ RRF 融合 + 重排序
"""
import logging
import math
import re
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import chromadb
import numpy as np
from openai import OpenAI
from collections import defaultdict
from config import (
    CHROMADB_DIRECTORY, CHROMADB_COLLECTION,
    EMBEDDING_API_BASE, EMBEDDING_API_KEY, EMBEDDING_MODEL,
)

logger = logging.getLogger(__name__)


# ── Embedding 客户端 ──────────────────────────────────────────

def get_embeddings(texts: list[str]) -> list[list[float]]:
    """调用 Embedding API 将文本转为向量"""
    client = OpenAI(base_url=EMBEDDING_API_BASE, api_key=EMBEDDING_API_KEY)
    try:
        data = client.embeddings.create(input=texts, model=EMBEDDING_MODEL).data
        return [x.embedding for x in data]
    except Exception as e:
        logger.error(f"[Embedding] 向量化失败: {e}")
        return [[0.0] * 1536] * len(texts)  # 降级返回零向量


# ── BM25 实现（纯 Python，无外部依赖）────────────────────────

class SimpleBM25:
    """
    轻量级 BM25 实现
    k1=1.5, b=0.75
    """
    def __init__(self, corpus: list[str], k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.corpus = corpus
        self.doc_count = len(corpus)
        self.tokenized = [self._tokenize(doc) for doc in corpus]
        self.avgdl = sum(len(t) for t in self.tokenized) / max(self.doc_count, 1)
        self.idf = self._compute_idf()

    def _tokenize(self, text: str) -> list[str]:
        """简单分词：按中文字符+英文单词分割"""
        # 中文字符逐字分割，英文按空格分割
        tokens = []
        for word in re.findall(r'[\u4e00-\u9fff]|[a-zA-Z0-9]+', text.lower()):
            tokens.append(word)
        return tokens

    def _compute_idf(self) -> dict:
        idf = {}
        for tokens in self.tokenized:
            for token in set(tokens):
                idf[token] = idf.get(token, 0) + 1
        for token in idf:
            idf[token] = math.log((self.doc_count - idf[token] + 0.5) /
                                  (idf[token] + 0.5) + 1)
        return idf

    def get_scores(self, query: str) -> list[float]:
        q_tokens = self._tokenize(query)
        scores = []
        for i, tokens in enumerate(self.tokenized):
            score = 0.0
            dl = len(tokens)
            token_freq = defaultdict(int)
            for t in tokens:
                token_freq[t] += 1
            for qt in q_tokens:
                if qt not in self.idf:
                    continue
                tf = token_freq.get(qt, 0)
                score += self.idf[qt] * (
                    tf * (self.k1 + 1) /
                    (tf + self.k1 * (1 - self.b + self.b * dl / self.avgdl))
                )
            scores.append(score)
        return scores

    def search(self, query: str, top_k: int = 5) -> list[tuple[int, float]]:
        scores = self.get_scores(query)
        ranked = sorted(enumerate(scores), key=lambda x: x[1], reverse=True)
        return [(idx, score) for idx, score in ranked[:top_k] if score > 0]


# ── RRF 融合 ──────────────────────────────────────────────────

def reciprocal_rank_fusion(
    rankings: list[list[str]],
    k: int = 60,
) -> list[str]:
    """
    Reciprocal Rank Fusion
    多路检索结果融合，k=60 是常用默认值
    """
    scores: dict[str, float] = defaultdict(float)
    for ranking in rankings:
        for rank, doc in enumerate(ranking):
            scores[doc] += 1.0 / (k + rank + 1)
    return [doc for doc, _ in sorted(scores.items(), key=lambda x: x[1], reverse=True)]


# ── 混合检索引擎 ──────────────────────────────────────────────

class HybridSearchEngine:
    """
    混合检索引擎
    初始化时从 ChromaDB 加载所有文档构建 BM25 索引
    """

    def __init__(self):
        logger.info("[HybridSearch] 初始化混合检索引擎...")
        self._init_chroma()
        self._init_bm25()

    def _init_chroma(self):
        """初始化 ChromaDB 连接"""
        try:
            client = chromadb.PersistentClient(path=CHROMADB_DIRECTORY)
            self.collection = client.get_or_create_collection(
                name=CHROMADB_COLLECTION
            )
            logger.info(f"[HybridSearch] ChromaDB 已连接，集合: {CHROMADB_COLLECTION}")
        except Exception as e:
            logger.error(f"[HybridSearch] ChromaDB 初始化失败: {e}")
            self.collection = None

    def _init_bm25(self):
        """从 ChromaDB 获取所有文档，构建 BM25 索引"""
        self.bm25_corpus = []
        self.bm25_ids = []
        if self.collection is None:
            return
        try:
            all_docs = self.collection.get()
            self.bm25_corpus = all_docs.get("documents", []) or []
            self.bm25_ids = all_docs.get("ids", []) or []
            if self.bm25_corpus:
                self.bm25 = SimpleBM25(self.bm25_corpus)
                logger.info(f"[HybridSearch] BM25 索引构建完成，文档数: {len(self.bm25_corpus)}")
            else:
                self.bm25 = None
                logger.warning("[HybridSearch] 文档库为空，BM25 未初始化")
        except Exception as e:
            logger.error(f"[HybridSearch] BM25 初始化失败: {e}")
            self.bm25 = None

    def vector_search(self, query: str, top_k: int = 5) -> list[str]:
        """ChromaDB 向量检索"""
        if self.collection is None:
            return []
        try:
            embeddings = get_embeddings([query])
            results = self.collection.query(
                query_embeddings=embeddings,
                n_results=min(top_k, max(self.collection.count(), 1))
            )
            docs = results.get("documents", [[]])[0]
            return docs
        except Exception as e:
            logger.error(f"[HybridSearch] 向量检索失败: {e}")
            return []

    def bm25_search(self, query: str, top_k: int = 5) -> list[str]:
        """BM25 关键词检索"""
        if self.bm25 is None or not self.bm25_corpus:
            return []
        try:
            ranked = self.bm25.search(query, top_k=top_k)
            return [self.bm25_corpus[idx] for idx, _ in ranked]
        except Exception as e:
            logger.error(f"[HybridSearch] BM25检索失败: {e}")
            return []

    def search(self, query: str, top_k: int = 5) -> dict:
        """
        混合检索主方法
        Returns:
            {
                "vector": [...],
                "bm25": [...],
                "hybrid": [...]  # RRF 融合后的最终结果
            }
        """
        vector_results = self.vector_search(query, top_k=top_k)
        bm25_results = self.bm25_search(query, top_k=top_k)

        # RRF 融合
        hybrid_results = reciprocal_rank_fusion(
            [r for r in [vector_results, bm25_results] if r],
            k=60
        )

        return {
            "vector": vector_results,
            "bm25": bm25_results,
            "hybrid": hybrid_results[:top_k],
        }

    def add_documents(self, texts: list[str], metadatas: list[dict] = None, ids: list[str] = None):
        """
        向知识库添加文档（同时更新 ChromaDB 和 BM25 索引）
        """
        if self.collection is None:
            raise RuntimeError("ChromaDB 未初始化")

        import uuid
        if ids is None:
            ids = [str(uuid.uuid4()) for _ in texts]
        if metadatas is None:
            metadatas = [{}] * len(texts)

        # 批量生成向量
        batch_size = 25
        all_embeddings = []
        for i in range(0, len(texts), batch_size):
            batch = texts[i:i + batch_size]
            all_embeddings.extend(get_embeddings(batch))

        self.collection.add(
            documents=texts,
            embeddings=all_embeddings,
            metadatas=metadatas,
            ids=ids,
        )

        # 更新 BM25 索引
        self.bm25_corpus.extend(texts)
        self.bm25_ids.extend(ids)
        self.bm25 = SimpleBM25(self.bm25_corpus)
        logger.info(f"[HybridSearch] 已添加 {len(texts)} 条文档，总量: {len(self.bm25_corpus)}")
