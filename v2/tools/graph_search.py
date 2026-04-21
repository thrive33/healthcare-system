"""
v2/tools/graph_search.py
知识图谱检索引擎 —— Neo4j 驱动的医学 KG 查询
实现疾病-症状-药物三元组存储与多跳路径推理

当 Neo4j 不可用时自动降级到内存版本（Mock KG），保证系统可用性
"""
import logging
import re
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config import NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD

logger = logging.getLogger(__name__)

# 常见药物相互作用数据库（内置，无需外部依赖）
DRUG_INTERACTION_DB = {
    frozenset(["华法林", "阿司匹林"]): "⚠️ 出血风险显著增加，需密切监测INR值",
    frozenset(["华法林", "布洛芬"]): "⚠️ 可能增加出血风险，需调整华法林剂量",
    frozenset(["二甲双胍", "碘对比剂"]): "⚠️ 存在乳酸酸中毒风险，检查前后需暂停二甲双胍",
    frozenset(["他汀类", "红霉素"]): "⚠️ 增加肌病风险，建议暂停他汀类药物",
    frozenset(["ACEI", "保钾利尿剂"]): "⚠️ 高钾血症风险，需监测血钾水平",
    frozenset(["氨氯地平", "辛伐他汀"]): "⚠️ 可能增加辛伐他汀暴露量，增加肌病风险",
    frozenset(["阿司匹林", "布洛芬"]): "⚠️ 竞争性抑制，可能削弱阿司匹林的心血管保护作用",
    frozenset(["地高辛", "胺碘酮"]): "⚠️ 胺碘酮可提高地高辛血药浓度，增加毒性风险",
    frozenset(["甲氨蝶呤", "阿司匹林"]): "⚠️ 阿司匹林可减少甲氨蝶呤排泄，增加毒性",
    frozenset(["西地那非", "硝酸酯类"]): "⚠️ 严重低血压风险，禁止联用",
}

# 医学实体关键词（用于从文本提取实体）
MEDICAL_ENTITY_KEYWORDS = {
    "disease": ["高血压", "糖尿病", "冠心病", "心房颤动", "慢性肾病", "脑卒中",
                "高脂血症", "骨质疏松", "甲状腺功能", "慢性阻塞性肺疾病", "哮喘",
                "胃食管反流", "慢性胃炎", "贫血", "痛风", "类风湿"],
    "symptom": ["头痛", "胸痛", "胸闷", "气短", "乏力", "心悸", "头晕",
                "恶心", "呕吐", "腹痛", "水肿", "失眠", "发热", "咳嗽"],
    "drug": ["阿司匹林", "华法林", "二甲双胍", "胰岛素", "氨氯地平", "硝苯地平",
             "美托洛尔", "比索洛尔", "辛伐他汀", "阿托伐他汀", "依那普利", "缬沙坦",
             "氢氯噻嗪", "螺内酯", "地高辛", "胺碘酮", "布洛芬", "对乙酰氨基酚"],
    "lab": ["血糖", "血压", "血脂", "肌酐", "尿酸", "血红蛋白", "白细胞",
            "谷丙转氨酶", "谷草转氨酶", "肌钙蛋白", "BNP", "INR"],
}


class MockKnowledgeGraph:
    """
    内存版知识图谱（Neo4j 不可用时的降级方案）
    预置部分常见医学关系
    """
    def __init__(self):
        # 格式: (source, relation, target)
        self.triples = [
            ("高血压", "常用药物", "氨氯地平"),
            ("高血压", "常用药物", "缬沙坦"),
            ("高血压", "常用药物", "美托洛尔"),
            ("高血压", "常见并发症", "冠心病"),
            ("高血压", "常见并发症", "脑卒中"),
            ("高血压", "常见并发症", "慢性肾病"),
            ("糖尿病", "常用药物", "二甲双胍"),
            ("糖尿病", "常用药物", "胰岛素"),
            ("糖尿病", "常见并发症", "糖尿病肾病"),
            ("糖尿病", "常见并发症", "糖尿病视网膜病变"),
            ("糖尿病", "相关指标", "空腹血糖"),
            ("糖尿病", "相关指标", "糖化血红蛋白"),
            ("冠心病", "常用药物", "阿司匹林"),
            ("冠心病", "常用药物", "他汀类"),
            ("冠心病", "常见症状", "胸痛"),
            ("冠心病", "常见症状", "心绞痛"),
            ("心房颤动", "常用药物", "华法林"),
            ("心房颤动", "常用药物", "胺碘酮"),
            ("心房颤动", "风险因素", "高血压"),
            ("头痛", "可能疾病", "高血压"),
            ("头痛", "可能疾病", "偏头痛"),
            ("头痛", "可能疾病", "脑血管病"),
        ]
        logger.info("[MockKG] 内存知识图谱已初始化，三元组数量: " + str(len(self.triples)))


class KnowledgeGraphEngine:
    """知识图谱查询引擎，支持 Neo4j 和 Mock 两种模式"""

    def __init__(self):
        self.neo4j_available = False
        self.driver = None
        self.mock_kg = MockKnowledgeGraph()
        self._init_neo4j()

    def _init_neo4j(self):
        """尝试连接 Neo4j，失败则降级到 Mock"""
        if not NEO4J_PASSWORD:
            logger.info("[KG] Neo4j 密码未配置，使用内存知识图谱")
            return
        try:
            from neo4j import GraphDatabase
            self.driver = GraphDatabase.driver(
                NEO4J_URI,
                auth=(NEO4J_USER, NEO4J_PASSWORD)
            )
            # 验证连接
            with self.driver.session() as session:
                session.run("RETURN 1")
            self.neo4j_available = True
            logger.info(f"[KG] Neo4j 连接成功: {NEO4J_URI}")
        except Exception as e:
            logger.warning(f"[KG] Neo4j 连接失败，降级到内存KG: {e}")
            self.driver = None

    def extract_entities_from_text(self, text: str) -> list[str]:
        """从文本中提取医学实体名称"""
        found = []
        for entity_type, keywords in MEDICAL_ENTITY_KEYWORDS.items():
            for kw in keywords:
                if kw in text:
                    found.append(kw)
        return list(set(found))

    def query_entity_relations(self, entity: str, max_depth: int = 2) -> list[dict]:
        """查询实体的所有关系三元组"""
        if self.neo4j_available and self.driver:
            return self._neo4j_query_relations(entity, max_depth)
        return self._mock_query_relations(entity)

    def _mock_query_relations(self, entity: str) -> list[dict]:
        """从内存 KG 查询关系"""
        results = []
        for src, rel, tgt in self.mock_kg.triples:
            if entity in (src, tgt):
                results.append({"source": src, "relation": rel, "target": tgt})
        return results

    def _neo4j_query_relations(self, entity: str, max_depth: int) -> list[dict]:
        """从 Neo4j 查询关系路径"""
        try:
            with self.driver.session() as session:
                cypher = f"""
                MATCH path = (n {{name: $entity}})-[*1..{max_depth}]-(m)
                RETURN relationships(path) as rels, nodes(path) as nodes
                LIMIT 20
                """
                result = session.run(cypher, entity=entity)
                triples = []
                for record in result:
                    rels = record["rels"]
                    nodes = record["nodes"]
                    for i, rel in enumerate(rels):
                        triples.append({
                            "source": nodes[i].get("name", ""),
                            "relation": rel.type,
                            "target": nodes[i + 1].get("name", ""),
                        })
                return triples
        except Exception as e:
            logger.error(f"[KG] Neo4j 查询失败，降级到Mock: {e}")
            return self._mock_query_relations(entity)

    def find_relation_paths(self, entity: str, context: str) -> list[str]:
        """找出与查询上下文相关的关系路径，转为自然语言描述"""
        triples = self.query_entity_relations(entity, max_depth=2)
        paths = []
        for t in triples[:10]:
            path_str = f"{t['source']} → [{t['relation']}] → {t['target']}"
            paths.append(path_str)
        return paths

    def find_drugs_for_entities(self, entities: list[str]) -> list[str]:
        """从实体列表中找出药物实体"""
        drugs = []
        drug_keywords = MEDICAL_ENTITY_KEYWORDS.get("drug", [])
        for entity in entities:
            if entity in drug_keywords:
                drugs.append(entity)
            else:
                # 从 KG 中查找与该实体关联的药物
                triples = self.query_entity_relations(entity)
                for t in triples:
                    if t.get("relation") in ["常用药物", "治疗药物"]:
                        drugs.append(t.get("target", ""))
        return list(set(filter(None, drugs)))

    def check_drug_interactions(self, drug_names: list[str]) -> list[dict]:
        """检查药物相互作用"""
        warnings = []
        drug_set = set(drug_names)

        # 遍历内置相互作用数据库
        for drug_pair, warning in DRUG_INTERACTION_DB.items():
            if drug_pair.issubset(drug_set):
                drugs = list(drug_pair)
                warnings.append({
                    "drug1": drugs[0],
                    "drug2": drugs[1],
                    "warning": warning,
                })

        # 如果 Neo4j 可用，也查询图谱中的相互作用关系
        if self.neo4j_available and self.driver:
            try:
                with self.driver.session() as session:
                    for i, d1 in enumerate(drug_names):
                        for d2 in drug_names[i+1:]:
                            cypher = """
                            MATCH (d1:Drug {name: $d1})-[r:INTERACTS_WITH]-(d2:Drug {name: $d2})
                            RETURN r.description as desc
                            """
                            result = session.run(cypher, d1=d1, d2=d2)
                            for record in result:
                                warnings.append({
                                    "drug1": d1,
                                    "drug2": d2,
                                    "warning": record.get("desc", "存在相互作用"),
                                })
            except Exception as e:
                logger.debug(f"[KG] Neo4j药物相互作用查询失败: {e}")

        if warnings:
            logger.warning(f"[KG] 检测到 {len(warnings)} 个药物相互作用风险")
        return warnings

    def add_triple(self, source: str, relation: str, target: str,
                   source_type: str = "Entity", target_type: str = "Entity"):
        """向知识图谱添加三元组"""
        # 更新内存 KG
        self.mock_kg.triples.append((source, relation, target))

        # 如果 Neo4j 可用，同步写入
        if self.neo4j_available and self.driver:
            try:
                with self.driver.session() as session:
                    cypher = f"""
                    MERGE (s:{source_type} {{name: $source}})
                    MERGE (t:{target_type} {{name: $target}})
                    MERGE (s)-[r:`{relation}`]->(t)
                    RETURN r
                    """
                    session.run(cypher, source=source, target=target)
            except Exception as e:
                logger.error(f"[KG] 写入Neo4j失败: {e}")

    def batch_add_from_entities(self, entities: list[dict]):
        """从提取的医学实体批量构建知识图谱"""
        diseases = [e for e in entities if e.get("type") == "disease"]
        drugs = [e for e in entities if e.get("type") == "drug"]
        symptoms = [e for e in entities if e.get("type") == "symptom"]

        # 疾病-药物关系
        for disease in diseases:
            for drug in drugs:
                self.add_triple(
                    disease["name"], "对应用药", drug["name"],
                    "Disease", "Drug"
                )
        # 疾病-症状关系
        for disease in diseases:
            for symptom in symptoms:
                self.add_triple(
                    disease["name"], "相关症状", symptom["name"],
                    "Disease", "Symptom"
                )

    def close(self):
        if self.driver:
            self.driver.close()
