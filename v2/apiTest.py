"""
v2/apiTest.py
v2 版本 API 测试脚本
覆盖：非流式、流式、多模态、诊所场景各接口
"""
import requests
import json
import logging
import os

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# ── 配置 ──────────────────────────────────────────────────────
BASE_URL = "http://localhost:8012"
STREAM_FLAG = False   # True = 流式输出


# ── 测试用例 ──────────────────────────────────────────────────

def test_basic_query():
    """测试1：基础健康档案查询（非流式）"""
    logger.info("=" * 50)
    logger.info("测试1：基础健康档案查询")

    payload = {
        "messages": [
            {"role": "user", "content": "张三九最近的头痛与之前的体检记录是否有关？"}
        ],
        "stream": False,
        "patient_id": "P001",
    }

    resp = requests.post(f"{BASE_URL}/v1/chat/completions", json=payload, timeout=120)
    logger.info(f"HTTP状态码: {resp.status_code}")

    if resp.status_code == 200:
        result = resp.json()
        content = result["choices"][0]["message"]["content"]
        logger.info(f"报告内容（前500字）:\n{content[:500]}...")
        logger.info(f"报告总长度: {len(content)} 字符")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_stream_query():
    """测试2：流式输出"""
    logger.info("=" * 50)
    logger.info("测试2：流式输出")

    payload = {
        "messages": [
            {"role": "user", "content": "分析李四的高血压用药情况，是否需要调整？"}
        ],
        "stream": True,
        "patient_id": "P002",
    }

    with requests.post(
        f"{BASE_URL}/v1/chat/completions",
        json=payload,
        stream=True,
        timeout=120
    ) as resp:
        logger.info(f"HTTP状态码: {resp.status_code}")
        print("\n--- 流式输出内容 ---")
        for line in resp.iter_lines():
            if line:
                text = line.decode("utf-8")
                if text.startswith("data: ") and text != "data: [DONE]":
                    try:
                        chunk = json.loads(text[6:])
                        content = chunk["choices"][0]["delta"].get("content", "")
                        print(content, end="", flush=True)
                    except json.JSONDecodeError:
                        pass
        print("\n--- 流式输出结束 ---")


def test_multi_hop_query():
    """测试3：多跳推理查询（触发 GraphRAG）"""
    logger.info("=" * 50)
    logger.info("测试3：多跳推理查询（触发GraphRAG）")

    payload = {
        "messages": [
            {"role": "user",
             "content": "王五同时服用华法林和阿司匹林，结合其近3个月的INR检测结果，评估出血风险"}
        ],
        "stream": False,
        "patient_id": "P003",
    }

    resp = requests.post(f"{BASE_URL}/v1/chat/completions", json=payload, timeout=180)
    if resp.status_code == 200:
        result = resp.json()
        content = result["choices"][0]["message"]["content"]
        logger.info(f"多跳推理报告（前800字）:\n{content[:800]}")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_prescription_check():
    """测试4：处方合规检查（诊所场景）"""
    logger.info("=" * 50)
    logger.info("测试4：处方合规检查")

    payload = {
        "patient_id": "P003",
        "prescribed_drugs": ["华法林", "阿司匹林", "布洛芬"],
        "diagnosis": "心房颤动伴急性头痛"
    }

    resp = requests.post(f"{BASE_URL}/clinic/prescription/check", json=payload, timeout=60)
    if resp.status_code == 200:
        result = resp.json()
        logger.info(f"风险等级: {result.get('risk_level')}")
        logger.info(f"推荐意见: {result.get('recommendation')}")
        interactions = result.get("drug_interactions", [])
        if interactions:
            logger.warning(f"药物相互作用 ({len(interactions)} 个):")
            for i in interactions:
                logger.warning(f"  {i['drug1']} + {i['drug2']}: {i['warning']}")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_followup_generation():
    """测试5：随访问卷生成（诊所场景）"""
    logger.info("=" * 50)
    logger.info("测试5：个性化随访问卷生成")

    payload = {
        "patient_id": "P001",
        "patient_name": "张三九",
        "condition": "高血压、2型糖尿病",
        "last_visit": "2026-02-01",
        "key_metrics": {
            "血压": "145/92 mmHg",
            "空腹血糖": "8.1 mmol/L",
            "糖化血红蛋白": "7.8%",
        }
    }

    resp = requests.post(f"{BASE_URL}/clinic/followup/generate", json=payload, timeout=60)
    if resp.status_code == 200:
        result = resp.json()
        logger.info(f"随访问卷:\n{result.get('followup_questionnaire', '')[:600]}")
        logger.info(f"建议下次随访: {result.get('suggested_next_followup')}")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_add_record():
    """测试6：添加健康记录"""
    logger.info("=" * 50)
    logger.info("测试6：添加健康记录到知识库")

    payload = {
        "patient_id": "P001",
        "patient_name": "张三九",
        "record_type": "checkup",
        "content": (
            "2026-02-15 体检报告\n"
            "血压：145/92 mmHg（偏高）\n"
            "空腹血糖：8.1 mmol/L（偏高）\n"
            "总胆固醇：5.8 mmol/L（正常偏高）\n"
            "肌酐：98 μmol/L（正常）\n"
            "主诉：近期头痛频繁，睡眠质量差\n"
            "用药：氨氯地平5mg/日，二甲双胍500mg/次每日两次"
        ),
        "date": "2026-02-15",
    }

    resp = requests.post(f"{BASE_URL}/clinic/records/add", json=payload, timeout=30)
    if resp.status_code == 200:
        result = resp.json()
        logger.info(f"添加成功: {result.get('message')}")
        logger.info(f"文档ID: {result.get('doc_id')}")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_dashboard():
    """测试7：数据看板"""
    logger.info("=" * 50)
    logger.info("测试7：诊所数据看板")

    resp = requests.get(f"{BASE_URL}/clinic/dashboard/stats", timeout=10)
    if resp.status_code == 200:
        result = resp.json()
        stats = result.get("stats", {})
        logger.info(f"总记录数: {stats.get('total_records', 0)}")
        logger.info(f"患者总数: {stats.get('total_patients', 0)}")
        logger.info(f"记录类型分布: {stats.get('record_type_distribution', {})}")
    else:
        logger.error(f"请求失败: {resp.text[:200]}")


def test_health_check():
    """测试0：健康检查"""
    logger.info("=" * 50)
    logger.info("测试0：服务健康检查")

    resp = requests.get(f"{BASE_URL}/health", timeout=5)
    if resp.status_code == 200:
        result = resp.json()
        logger.info(f"服务状态: {result.get('status')}")
        logger.info(f"版本: {result.get('version')}")
        features = result.get("features", [])
        logger.info("已启用功能:")
        for f in features:
            logger.info(f"  ✅ {f}")
    else:
        logger.error(f"服务不可用: {resp.text}")


# ── 主入口 ────────────────────────────────────────────────────

if __name__ == "__main__":
    logger.info("开始 v2 API 测试...")
    logger.info(f"目标地址: {BASE_URL}")

    # 先检查服务是否正常
    try:
        test_health_check()
    except requests.exceptions.ConnectionError:
        logger.error(f"无法连接到服务 {BASE_URL}，请先启动：python v2/main.py")
        exit(1)

    # 依次运行测试（从简单到复杂）
    # 第一步：先添加一些测试数据
    test_add_record()

    # 核心功能测试
    test_basic_query()

    # 诊所场景测试
    test_prescription_check()
    test_followup_generation()
    test_dashboard()

    # 高级功能（需要更长时间）
    # test_multi_hop_query()
    # test_stream_query()

    logger.info("=" * 50)
    logger.info("所有测试完成！")
    logger.info(f"API文档: {BASE_URL}/docs")
