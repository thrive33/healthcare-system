"""
v2/agents/graph_agent.py
GraphRAG Agent —— 基于 Neo4j 知识图谱的多跳推理检索
实现疾病-症状-药物三元组查询与关系路径推理
"""
import logging
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from langchain_core.messages import HumanMessage, SystemMessage
from graph.state import HealthGraphState
from agents.llm_factory import get_llm
from tools.graph_search import KnowledgeGraphEngine

logger = logging.getLogger(__name__)

_kg_engine: KnowledgeGraphEngine | None = None


def _get_kg() -> KnowledgeGraphEngine:
    global _kg_engine
    if _kg_engine is None:
        _kg_engine = KnowledgeGraphEngine()
    return _kg_engine


GRAPH_SYSTEM_PROMPT = """你是一个医学知识图谱查询专家。
根据用户问题和知识图谱检索到的三元组关系，进行多跳推理，找出关键的医学关联。

重点关注：
1. 患者症状与疾病的关联
2. 用药与检验指标的相互影响
3. 既往病史对当前健康状况的影响
4. 药物相互作用风险

请用简洁的医学语言描述发现的关键关联，不超过300字。
"""


def graph_retrieval_node(state: HealthGraphState) -> HealthGraphState:
    """
    知识图谱检索节点：
    1. 从查询中提取医学实体
    2. 在 Neo4j 中查询相关三元组
    3. 执行多跳路径推理
    4. LLM 综合分析图谱结果
    """
    logger.info(f"[GraphRAG] 开始知识图谱检索...")
    kg = _get_kg()
    llm = get_llm(temperature=0.1)

    query = state["user_query"]
    entities = state.get("extracted_entities", [])

    # 从查询中提取实体名称
    entity_names = [e.get("name", "") for e in entities if e.get("name")]

    # 如果没有预先提取的实体，使用全文搜索
    if not entity_names:
        entity_names = kg.extract_entities_from_text(query)

    triples = []
    paths = []
    drug_interactions = []

    for entity in entity_names[:5]:  # 最多处理5个实体
        # 查询与实体相关的三元组
        entity_triples = kg.query_entity_relations(entity, max_depth=2)
        triples.extend(entity_triples)

        # 查询关系路径
        entity_paths = kg.find_relation_paths(entity, query)
        paths.extend(entity_paths)

    # 专项检查：药物相互作用
    drug_entities = [e for e in entities if e.get("type") == "drug"]
    if len(drug_entities) >= 2:
        interactions = kg.check_drug_interactions(
            [e["name"] for e in drug_entities]
        )
        drug_interactions.extend(interactions)
    elif entity_names:
        # 从图谱中找药物实体再检查
        drug_names = kg.find_drugs_for_entities(entity_names)
        if len(drug_names) >= 2:
            interactions = kg.check_drug_interactions(drug_names)
            drug_interactions.extend(interactions)

    # 如果有图谱结果，用 LLM 进行综合推理
    graph_paths_text = []
    if triples or paths:
        triples_text = "\n".join([
            f"({t.get('source','?')}) -[{t.get('relation','?')}]-> ({t.get('target','?')})"
            for t in triples[:20]
        ])
        paths_text = "\n".join(paths[:10])

        reasoning_prompt = f"""
用户问题：{query}

知识图谱检索到的三元组关系：
{triples_text}

关系路径：
{paths_text}

药物相互作用警告：
{chr(10).join([f"- {d.get('drug1')} + {d.get('drug2')}: {d.get('warning')}" for d in drug_interactions]) if drug_interactions else "无"}

请综合分析以上信息，给出关键的医学关联发现。
"""
        try:
            response = llm.invoke([
                SystemMessage(content=GRAPH_SYSTEM_PROMPT),
                HumanMessage(content=reasoning_prompt)
            ])
            graph_paths_text = [response.content]
            logger.info(f"[GraphRAG] 图谱推理完成，发现 {len(triples)} 个三元组")
        except Exception as e:
            logger.error(f"[GraphRAG] LLM推理失败: {e}")
            graph_paths_text = [f"图谱关系：{triples_text}"]
    else:
        logger.info("[GraphRAG] 知识图谱中未找到相关实体，跳过图谱推理")

    return {
        **state,
        "current_node": "graph_retrieval",
        "graph_triples": triples,
        "graph_paths": graph_paths_text,
        "drug_interactions": drug_interactions,
    }
