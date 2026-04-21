# 健康档案助手智能体

> 基于 LangGraph 多 Agent 架构的智能健康档案管理平台，面向基层医疗机构，为医生和患者分别提供专属 AI 辅助应用。

---

# 1、项目介绍

## 1.1 整体定位

本项目是一套面向**基层医疗机构**的智能健康档案管理 SaaS 平台，覆盖三大核心业务场景：

| 场景                     | 定位       | 主要功能                                                      | 访问端口             |
| ------------------------ | ---------- | ------------------------------------------------------------- | -------------------- |
| 场景一：患者健康管家     | 患者端 App | 慢病趋势追踪、用药提醒、家庭档案、就诊前摘要生成              | 3001（实际可能递增） |
| 场景二：医生诊疗助手     | 医生端 Web | 多 Agent 问诊对话、接诊辅助、处方合规检查、档案管理、慢病随访 | 3000                 |
| 场景三：联邦学习数据确权 | 数据治理层 | 患者数据隐私保护、安全多方计算（规划中）                      | —                    |

## 三个场景共享同一套 **FastAPI 后端（端口 8012）**，通过 `patient_id` 打通患者数据，医生端与患者端数据完全对应。

## 1.2 项目结构

```
crewAIWithRag/
└── v2/                          # 主工程目录
    ├── main.py                  # FastAPI 主入口（OpenAI 兼容接口）
    ├── config.py                # 统一配置管理（从 .env 读取）
    ├── .env.example             # 环境变量模板
    ├── requirements.txt         # Python 依赖清单
    ├── agents/                  # LangGraph 各节点 Agent 实现
    │   ├── planner_agent.py     # 规划 Agent：查询分解 + 执行计划制定
    │   ├── retrieval_agent.py   # 检索 Agent：BM25 + 向量 + RRF 混合检索
    │   ├── graph_agent.py       # 图谱 Agent：GraphRAG 知识图谱检索
    │   ├── multimodal_agent.py  # 多模态 Agent：PDF/OCR/语音解析
    │   ├── report_agent.py      # 报告 Agent：健康建议报告生成 + PDF 保存
    │   ├── critic_agent.py      # 评审 Agent：LLM-as-Judge 质量评分与修订
    │   ├── safety_agent.py      # 安全 Agent：医疗合规审查 + 免责声明注入
    │   └── llm_factory.py       # LLM 工厂：统一封装三种大模型接入方式
    ├── graph/
    │   ├── health_graph.py      # LangGraph 状态机：定义节点、边、条件路由
    │   └── state.py             # 全局状态定义（节点间共享数据结构）
    ├── clinic/
    │   └── router.py            # 诊所 SaaS API 路由（/clinic/* 前缀）
    ├── tools/                   # 工具层（向量检索引擎、知识图谱引擎、PDF 工具）
    ├── data/                    # ChromaDB 向量数据库（运行时自动创建）
    ├── uploads/                 # 上传文件临时存储
    ├── output/                  # 生成的 PDF 报告存储
    ├── frontend/                # 医生端前端（React 18 + Vite 5）
    └── patient-app/             # 患者端前端（React 19 + Vite 7）
```

---

## 1.3 技术栈总览

| 层次       | 技术                               | 说明                                            |
| ---------- | ---------------------------------- | ----------------------------------------------- |
| Agent 框架 | LangGraph                          | 状态机驱动的多 Agent 编排，支持条件路由和循环   |
| LLM 接入   | LangChain + OpenAI SDK             | 统一封装，支持 GPT / 通义千问 / Ollama 本地模型 |
| 向量检索   | ChromaDB                           | 持久化向量数据库，存储患者档案的语义向量        |
| 混合检索   | BM25 + ChromaDB + RRF              | 关键词检索与语义检索融合，互补提升召回率        |
| 知识图谱   | Neo4j / 内存 KG                    | 存储疾病-症状-药物关系，支持多跳推理            |
| 多模态解析 | pdfminer / OCR                     | 解析 PDF、图片、语音等多类型文档                |
| 后端框架   | FastAPI + Uvicorn                  | 异步高性能 API，支持 SSE 流式输出               |
| 医生端前端 | React 18 + Vite 5 + Tailwind CSS 3 | 蓝色主题，8 个页面                              |
| 患者端前端 | React 19 + Vite 7 + Tailwind CSS 3 | 青色主题，5 个页面，ECharts 图表                |

---

# 2、核心技术原理

## 2.1 LangGraph 状态机架构

### 什么是 LangGraph

LangGraph 是 LangChain 团队推出的**有状态多 Agent 编排框架**，核心思想是将 Agent 工作流建模为一个**有向图**：

- **节点（Node）**：每个 Agent 是一个节点，负责读取输入状态、执行任务、写入输出状态
- **边（Edge）**：节点之间的数据流向，分为固定边和条件边
- **状态（State）**：一个在所有节点之间流转的共享字典，每个节点只读取和写入自己关心的字段
- **条件路由（Conditional Edge）**：根据状态中的字段值，动态决定下一个执行哪个节点

与顺序/层级流程不同，LangGraph 支持**循环**（如 Critic 评分不通过 → 重新生成），更适合复杂的自我优化工作流。

### 本项目状态机执行流程

```
用户请求
    │
    ▼
[Planner] 分析查询复杂度，制定执行计划
    │
    ├──(有上传文件)──► [MultimodalParser] 解析 PDF/图片/语音
    │                        │
    └──(无文件)───────────────┤
                             ▼
                  [HybridRetrieval] BM25 + 向量 + RRF 混合检索
                             │
             ├──(需图谱)──► [GraphRetrieval] 知识图谱多跳检索
             │                     │
             └──(不需)─────────────┤
                                   ▼
                       [ReportGenerator] 基于检索结果生成报告草稿
                                   │
                                   ▼
                           [Critic] LLM-as-Judge 评分
                                   │
              ├──(分数 < 70)──► [ReportGenerator] 重新生成（最多2次）
              │
              └──(分数 ≥ 70)──► [SafetyCheck] 医疗合规审查
                                       │
                                       ▼
                              [SaveReport] 保存 PDF，返回结果
```

### 全局状态（State）关键字段

| 字段                | 类型       | 说明                                       |
| ------------------- | ---------- | ------------------------------------------ |
| `user_query`        | str        | 用户原始问题                               |
| `patient_id`        | str        | 患者 ID，用于检索该患者的专属档案          |
| `uploaded_files`    | List[str]  | 上传文件路径列表（多模态输入）             |
| `query_complexity`  | Enum       | simple / compound / multi_hop / multimodal |
| `sub_tasks`         | List[str]  | Planner 分解出的子任务列表                 |
| `need_graph_search` | bool       | 是否需要知识图谱检索                       |
| `hybrid_results`    | List[str]  | BM25 + 向量混合检索后的最终结果            |
| `graph_triples`     | List[Dict] | 知识图谱检索出的三元组（实体-关系-实体）   |
| `drug_interactions` | List[Dict] | 药物相互作用警告列表                       |
| `draft_report`      | str        | 报告草稿（Critic 评审前）                  |
| `critic_score`      | float      | Critic 评分（0-100）                       |
| `critic_feedback`   | str        | Critic 的具体修订意见                      |
| `revision_count`    | int        | 已修订次数（最多 2 次，防止无限循环）      |
| `final_report`      | str        | 通过 Critic 评审的最终报告                 |
| `pdf_path`          | str        | 生成的 PDF 文件路径                        |

---

## 2.2 七大 Agent 详解

### ① Planner Agent（规划 Agent）

**职责**：分析用户问题，评估查询复杂度，制定最优执行计划。

**技术原理**：采用 **Tree-of-Thoughts** 思路，让 LLM 对查询进行结构化分析，输出严格 JSON 格式的执行计划。

**复杂度分级**：

| 复杂度       | 触发条件       | 执行路径                           |
| ------------ | -------------- | ---------------------------------- |
| `simple`     | 单一问题       | 直接向量检索 → 生成报告            |
| `compound`   | 多条件综合分析 | 多子任务并行检索 → 生成报告        |
| `multi_hop`  | 需要多步推理   | 向量检索 + 知识图谱检索 → 生成报告 |
| `multimodal` | 含上传文件     | 多模态解析 → 检索 → 生成报告       |

**输出示例**：

```json
{
  "complexity": "multi_hop",
  "sub_tasks": [
    "检索患者用药记录",
    "检索肝功能指标",
    "推理药物-肝脏副作用关联"
  ],
  "execution_plan": ["hybrid_retrieval", "graph_retrieval", "report_generator"],
  "need_graph_search": true,
  "reasoning": "患者同时服用多种药物，需要图谱推理检测潜在相互作用"
}
```

---

### ② Retrieval Agent（混合检索 Agent）

**职责**：从向量数据库中检索与问题相关的患者档案内容。

**技术原理**：**BM25 + 向量检索 + RRF（倒数排名融合）** 三路合一的混合检索策略：

```
用户问题
    ├──► BM25 关键词检索（精确匹配，对专有名词友好）
    │
    ├──► ChromaDB 向量检索（语义相似度，对同义词友好）
    │
    └──► RRF 融合排序 ──► Top-K 最终结果
```

**为什么要混合检索？**

- 纯向量检索：对医学专有名词（如药品名、检验代号）召回率低
- 纯 BM25：无法理解语义，"血压偏高"和"高血压"被视为不相关
- 混合 + RRF：互补提升，两个来源均排名靠前的文档获得显著加分

---

### ③ Graph Agent（知识图谱 Agent）

**职责**：通过知识图谱进行多跳推理，发现实体间的隐式关联。

**图谱结构**：

```
(疾病) ──[有症状]──► (症状表现)
(药物) ──[副作用]──► (器官损伤)
(药物A) ──[相互作用]──► (药物B)
(患者) ──[患有]──► (疾病) ──[禁用]──► (药物)
```

**典型应用**：处方检查时，输入患者当前多种用药，图谱自动发现"二甲双胍 + 造影剂 → 肾毒性风险"这类多跳关联。

未配置 Neo4j 时自动降级为**内存 KG**（预置常见药物相互作用数据）。

---

### ④ Multimodal Agent（多模态解析 Agent）

**职责**：解析用户上传的非结构化文档，提取文本内容和医学实体。

| 格式 | 解析工具       | 说明                                 |
| ---- | -------------- | ------------------------------------ |
| PDF  | pdfminer.six   | 提取文本；pdfplumber（可选）解析表格 |
| 图片 | pytesseract    | OCR 识别文字（需安装 Tesseract-OCR） |
| 语音 | openai-whisper | 本地语音转文字（可选，需 GPU）       |

---

### ⑤ Report Agent（报告生成 Agent）

**职责**：将所有检索结果整合，生成完整健康建议报告，并保存为 PDF。

- **首次生成**：基于混合检索 + 图谱结果，填充 Prompt 模板，调用 LLM 生成草稿
- **修订模式**：接收 Critic 的 Feedback，对草稿进行针对性改进
- **PDF 输出**：使用 `fpdf` 库内嵌 SimHei 中文字体，存入 `v2/output/` 目录

---

### ⑥ Critic Agent（质量评审 Agent）

**职责**：对报告草稿进行专业评分，实现 **LLM-as-Judge + Reflexion** 自我优化循环。

**核心思想**：一个 LLM 实例扮演"医院质控委员会"，对另一个 LLM 生成的报告打分，"自我对弈"有效发现逻辑漏洞和信息遗漏。

**评分维度（满分 100 分）**：

| 维度       | 权重  | 评审要点                               |
| ---------- | ----- | -------------------------------------- |
| 医学准确性 | 30 分 | 结论是否符合医学常识，是否有据可依     |
| 完整性     | 25 分 | 是否涵盖所有关键健康问题，有无遗漏     |
| 实用性     | 25 分 | 建议是否具体可操作，对医生有无参考价值 |
| 表达清晰度 | 20 分 | 语言是否专业清晰，结构是否合理         |

**路由逻辑**：

- ≥ 85 分 → 直接进入安全审查（优秀）
- 70-84 分 → 携带 Feedback 修订（最多 2 次）
- < 70 分 → 触发重新生成（最多 2 次）
- 超出最大修订次数 → 强制进入安全审查（防止死循环）

---

### ⑦ Safety Agent（安全审查 Agent）

**职责**：对最终报告进行医疗合规审查，过滤危险内容，注入免责声明。

**两层审查机制**：

1. **硬规则扫描（正则，毫秒级）**：检测"自行停药"、"不用看医生"、具体药物剂量等危险表述，自动插入警告
2. **LLM 语义审查**：检测隐含的明确诊断、可能误导患者延误就医的内容、患者隐私泄露风险，输出风险等级 low/medium/high

**强制免责声明**：无论审查结果如何，最终报告均附加标准免责声明（"本报告由 AI 辅助生成，仅供医生参考，不构成医学诊断"）。

---

## 2.3 混合检索（Hybrid RAG）详解

### 离线建库流程

```
患者档案文档（PDF/TXT）
    ↓
文本切分（Chunk，含重叠以保留上下文）
    ↓
Embedding 向量化（通义千问 text-embedding-v1 或 nomic-embed-text）
    ↓
存入 ChromaDB（向量 + 原始文本 + 元数据：patient_id、日期、档案类型等）
```

### 在线检索与融合

```
用户问题
    ↓
同时发起：BM25 关键词检索 + ChromaDB 向量检索
    ↓
RRF 融合排序（在多个列表中均排名靠前的文档获得加分）
    ↓
（可选）BGE-Reranker 精排
    ↓
Top-K 结果填入 Prompt → LLM 生成回复
```

**医疗场景价值**："肌酐"、"Cr"、"肾功能指标"可能指同一概念，BM25 精确匹配前者，向量检索理解后者，混合检索覆盖更全面。

---

## 2.4 前端功能详解

### 医生端（`v2/frontend/`）

技术栈：**React 18 + Vite 5 + Tailwind CSS 3**（蓝色主题），端口 **3000**

| 页面         | 路由              | 核心功能                                                      |
| ------------ | ----------------- | ------------------------------------------------------------- |
| 健康问诊     | `/`               | SSE 流式接收 LangGraph 多 Agent 分析结果，实时打字机效果展示  |
| 接诊辅助     | `/assist`         | 输入患者主诉，搜索相似历史病例，展示诊断路径和禁忌提示        |
| 处方检查     | `/prescription`   | 输入药品清单，图谱检测药物相互作用，输出合规建议              |
| 患者档案详情 | `/patient-detail` | 按 patient_id 搜索，时间轴展示完整健康历史                    |
| 档案管理     | `/records`        | 档案列表浏览 + 自然语言语义搜索                               |
| 文档上传     | `/upload`         | 多模态文件上传，后端解析后立即返回 AI 分析摘要                |
| 慢病随访     | `/followup`       | 随访任务状态管理（待随访/已完成/逾期），AI 生成个性化随访问卷 |
| 运营看板     | `/dashboard`      | 就诊量统计、常见病种分布、月度趋势可视化                      |

### 患者端（`v2/patient-app/`）

技术栈：**React 19 + Vite 7 + Tailwind CSS 3 + ECharts**（青色主题），端口 **3001**

| 页面       | 路由          | 核心功能                                                                                                                  |
| ---------- | ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 慢病趋势   | `/`           | ECharts 折线图展示近 30 天血糖、收缩压、舒张压、体重；`visualMap` 颜色编码正常/警戒/危险区间；`markLine` 标注参考范围边界 |
| 就诊前摘要 | `/summary`    | 输入主诉，AI 汇总近期指标 + 用药 + 历史诊断，生成就诊摘要；支持一键复制                                                   |
| 用药提醒   | `/medication` | 每日用药管理 + 服药打卡；红色警告显示药物相互作用                                                                         |
| 家庭档案   | `/family`     | 家庭成员健康档案；风险评级（低/中/高）；个性化健康建议                                                                    |
| 我的档案   | `/records`    | 三标签：全部档案列表 / 语义搜索 / 文件上传                                                                                |

---

## 2.5 后端 API 设计

### 主接口（OpenAI 兼容格式）

```http
POST /v1/chat/completions
Content-Type: application/json

{
  "messages": [{"role": "user", "content": "分析张三最近的血糖情况"}],
  "stream": false,
  "patient_id": "P001",
  "uploaded_files": [],
  "session_id": "optional-session-id"
}
```

### 诊所 SaaS 路由（`/clinic/*`）

| 方法 | 路径                                 | 说明                          |
| ---- | ------------------------------------ | ----------------------------- |
| POST | `/clinic/chat/stream`                | 诊所对话 SSE 流式接口         |
| POST | `/clinic/upload/analyze`             | 文档上传 + 智能解析           |
| POST | `/clinic/records/search`             | 患者档案语义检索              |
| GET  | `/clinic/records/list`               | 患者档案列表                  |
| POST | `/clinic/prescription/check`         | 处方合规性检查                |
| POST | `/clinic/assist`                     | 接诊辅助（相似病例/诊断路径） |
| POST | `/clinic/followup`                   | 慢病随访问卷生成              |
| GET  | `/clinic/dashboard/stats`            | 运营数据看板                  |
| GET  | `/clinic/report/download/{filename}` | PDF 报告下载                  |
| GET  | `/health`                            | 服务健康检查                  |

---

## 2.6 大模型接入方式

通过 `llm_factory.py` 统一封装，修改 `.env` 中的 `MODEL_TYPE` 即可无缝切换：

| 模式       | MODEL_TYPE | 适用场景                             |
| ---------- | ---------- | ------------------------------------ |
| GPT 系列   | `openai`   | 效果最佳，需代理访问                 |
| 国产大模型 | `oneapi`   | 通义千问等，无需代理，成本低         |
| 本地大模型 | `ollama`   | 数据完全不出本地，适合高隐私要求场景 |

---

# 3、前期准备工作

## 3.1 开发环境要求

- **Python**：3.10+（推荐 3.11）
- **Node.js**：20.19+ 或 22.12+（低版本会有 Vite 警告，但仍可运行）
- **IDE**：PyCharm（后端）+ VS Code（前端）

可参考以下视频安装开发环境：
【大模型应用开发基础】集成开发环境搭建 Anaconda+PyCharm

- https://www.bilibili.com/video/BV1q9HxeEEtT/?vd_source=30acb5331e4f5739ebbad50f7cc6b949
- https://youtu.be/myVgyitFzrA

## 3.2 大模型使用方案

### 方案一：GPT（OpenAI）

设置 `MODEL_TYPE=openai`，配置 `OPENAI_API_KEY`，使用代理方式访问。

参考视频：

- https://www.bilibili.com/video/BV1maHxeYEB1/?vd_source=30acb5331e4f5739ebbad50f7cc6b949

### 方案二：国产大模型（推荐，通过 OneAPI）

OneAPI 是 OpenAI 接口统一管理分发系统，支持通义千问、文心一言、讯飞星火、ChatGLM 等，对外暴露统一的 OpenAI 格式接口。

- 创建渠道：填入大模型类型（如通义千问）和真实 APIKey
- 创建令牌：生成 OneAPI 的 APIKey，代码中使用此 Key
- 设置 `MODEL_TYPE=oneapi`

参考视频：
【GraphRAG+阿里通义千问大模型】知识图谱构建+检索全流程实操

- https://www.bilibili.com/video/BV1yzHxeZEG5/?vd_source=30acb5331e4f5739ebbad50f7cc6b949
- https://youtu.be/w9CRDbafhPI

### 方案三：本地开源大模型（Ollama）

Ollama 是轻量级本地大模型运行框架，数据完全不出本地，适合医疗数据隐私要求高的场景。

安装 Ollama 后拉取所需模型：

```bash
ollama pull qwen2:latest          # 7B 中文模型（推荐）
ollama pull llama3.1:latest       # 8B 英文模型
ollama pull nomic-embed-text      # Embedding 模型（必须）
```

可选模型版本：

- qwen2：0.5b / 1.5b / 7b / 72b
- llama3.1：8b / 70b / 405b
- gemma2：2b / 9b / 27b

设置 `MODEL_TYPE=ollama`，`OLLAMA_API_BASE=http://localhost:11434/v1`

参考视频：
【GraphRAG+Ollama】本地开源大模型实操对比评测

- https://www.bilibili.com/video/BV1mpH9eVES1/?vd_source=30acb5331e4f5739ebbad50f7cc6b949
- https://youtu.be/thNMan45lWA

## 3.3 可选组件

| 组件           | 用途                         | 是否必须                      |
| -------------- | ---------------------------- | ----------------------------- |
| Neo4j          | 知识图谱数据库，支持图谱检索 | 否（不配置自动降级为内存 KG） |
| Tesseract-OCR  | 图片 OCR 识别                | 否                            |
| openai-whisper | 语音识别（需 GPU）           | 否                            |

---

# 4、项目初始化

## 4.1 下载源码

```
GitHub: https://github.com/NanGePlus/CrewAITest
Gitee:  https://gitee.com/NanGePlus/CrewAITest
```

汉字字体包（PDF 生成所需，SimHei 字体）：
https://pan.baidu.com/s/1fhg2ac2UUjdEXbWjJT2kuQ?pwd=1234 提取码: 1234

下载后将字体文件放入 `v2/assets/` 目录（无该目录则新建）。

## 4.2 构建项目

使用 PyCharm 构建项目，为项目配置虚拟 Python 环境，项目名称：**CrewAITest**

将下载的文件夹中的文件拷贝到新建的项目目录中。

## 4.3 安装 Python 依赖

```bash
cd crewAIWithRag/v2
pip install -r requirements.txt
```

## 4.4 安装前端依赖

```bash
# 医生端
cd crewAIWithRag/v2/frontend
npm install

# 患者端
cd crewAIWithRag/v2/patient-app
npm install
```

---

# 5、启动与测试

## 5.1 配置环境变量

```bash
cd crewAIWithRag/v2

# Windows
copy .env.example .env

# macOS/Linux
cp .env.example .env
```

编辑 `.env`，填写以下关键配置（其余保持默认即可）：

```dotenv
# 大模型类型：openai | oneapi | ollama（三选一）
MODEL_TYPE=oneapi

# 以通义千问为例
ONEAPI_API_BASE=https://dashscope.aliyuncs.com/compatible-mode/v1
ONEAPI_API_KEY=your-real-api-key-here
ONEAPI_CHAT_MODEL=qwen-max

# Embedding 模型（用于向量化患者档案）
EMBEDDING_TYPE=oneapi
EMBEDDING_API_KEY=your-real-api-key-here
EMBEDDING_MODEL=text-embedding-v1

# Neo4j（可选，不填则自动使用内存 KG）
# NEO4J_URI=bolt://localhost:7687
# NEO4J_PASSWORD=your-password

PORT=8012
```

## 5.2 启动后端服务

```bash
cd crewAIWithRag/v2
python main.py
```

启动成功标志：

```
========================================================
  健康档案助手 v2 启动中...
  架构: LangGraph 多Agent + GraphRAG + 多模态
========================================================
✅ LangGraph 状态机预热完成
✅ 混合检索引擎初始化完成
✅ 服务就绪，监听端口: 8012
```

启动后访问：

- API 交互文档：http://localhost:8012/docs
- 健康检查：http://localhost:8012/health

## 5.3 启动医生端前端

```bash
cd crewAIWithRag/v2/frontend
npm run dev
```

访问：**http://localhost:3000**

## 5.4 启动患者端前端

```bash
cd crewAIWithRag/v2/patient-app
npm run dev
```

访问：**http://localhost:3001**（端口占用时自动递增为 3002/3003/3004）

## 5.5 测试后端接口

```bash
cd crewAIWithRag/v2
python apiTest.py
```

在运行前确认 `apiTest.py` 中以下参数与实际一致：

```python
stream_flag = False          # True 开启流式输出
url = "http://localhost:8012/v1/chat/completions"
patient_id = "P001"          # 测试患者 ID
```

---

# 6、常见问题

**Q：前端启动报 `PostCSS config` 错误（`module is not defined in ES module scope`）？**

A：`postcss.config.js` 语法问题。项目 `package.json` 包含 `"type": "module"`（ESM 项目），配置文件必须使用 `export default` 而非 `module.exports`：

```js
// ❌ 错误写法（CJS）
module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };

// ✅ 正确写法（ESM）
export default { plugins: { tailwindcss: {}, autoprefixer: {} } };
```

**Q：Node.js 版本警告 `Vite requires Node.js version 20.19+`？**

A：Vite 7 要求 Node.js 20.19+ 或 22.12+。低版本会显示警告，但应用仍可正常运行。建议升级到最新 LTS 版本。

**Q：后端日志显示"图谱检索初始化失败"，是否影响使用？**

A：不影响。未配置 Neo4j 是正常现象，系统自动降级为内存 KG（预置了常见药物相互作用数据）。如需完整图谱功能，安装 Neo4j 并填写 `.env` 中的 `NEO4J_*` 配置项。

**Q：生成的 PDF 报告中文显示乱码？**

A：PDF 生成需要中文字体文件。将 `simhei.ttf` 放入 `v2/assets/` 目录，并在 `.env` 中设置：

```dotenv
FONT_PATH=./assets/simhei.ttf
```

---

# 7、联邦学习与隐私保护（MVP）

项目已实现可运行的联邦学习最小闭环，代码位于 `v2/federated/`：

- `engine.py`：联邦训练引擎（授权管理、轮次管理、参数聚合、审计日志）
- `privacy.py`：隐私工具（L2 裁剪 + 高斯噪声）
- `router.py`：FastAPI 路由（`/federated/*`）
- `simulate_round.py`：单机仿真脚本（3 客户端联邦训练演示）

当前版本已从纯内存升级为**状态持久化模式**：

- 联邦状态会落盘到 `FEDERATED_STATE_PATH`（默认 `./data/federated_state.json`）
- 服务重启后会自动恢复授权状态、已注册机构节点、最近轮次和审计日志

## 7.1 隐私机制

MVP 已包含两项关键隐私保护：

1. **客户端更新裁剪（Clipping）**：限制每个客户端更新向量的 L2 范数，降低异常更新影响。
2. **差分隐私噪声（DP Noise）**：聚合更新后添加高斯噪声，降低单客户端可识别性。

> 当前为工程可演示版本，后续可进一步升级为安全聚合协议、TEE、同态加密等更强方案。

## 7.2 新增接口清单

| 方法 | 路径                                     | 说明                   |
| ---- | ---------------------------------------- | ---------------------- |
| POST | `/federated/consent/grant`               | 患者授权参与联邦学习   |
| POST | `/federated/consent/revoke`              | 患者撤回授权           |
| GET  | `/federated/consent/status/{patient_id}` | 查询患者授权状态       |
| POST | `/federated/round/start`                 | 启动联邦训练轮次       |
| POST | `/federated/client/register`             | 注册联邦机构节点       |
| POST | `/federated/client/update`               | 客户端提交本地训练更新 |
| POST | `/federated/risk/predict`                | 联邦模型慢病风险预测   |
| GET  | `/federated/clients`                     | 查询已注册机构节点     |
| GET  | `/federated/round/status`                | 查询当前轮次状态       |
| GET  | `/federated/model/current`               | 查询当前全局模型参数   |
| GET  | `/federated/audit/logs`                  | 查询审计日志           |

## 7.3 一键仿真演示

在 `v2` 目录执行：

```bash
python federated/simulate_round.py
```

脚本会自动完成：

- 3 个患者授权
- 启动 1 轮联邦训练
- 3 个客户端提交本地更新
- 达到 `min_updates` 后触发聚合
- 输出轮次状态、全局模型参数、审计日志

## 7.4 手动 API 调用示例

### 1）启动联邦轮次

```bash
curl -X POST "http://localhost:8012/federated/round/start" \
    -H "Content-Type: application/json" \
    -d '{
        "selected_clients": ["clinic_a", "clinic_b", "clinic_c"],
        "min_updates": 2,
        "noise_multiplier": 0.8,
        "clip_norm": 1.0
    }'
```

### 1.5）注册机构节点

```bash
curl -X POST "http://localhost:8012/federated/client/register" \
    -H "Content-Type: application/json" \
    -H "X-Role: org_admin" \
    -H "X-Actor-Id: org-admin-01" \
    -d '{
        "client_id": "clinic_a",
        "org_name": "A社区卫生服务中心",
        "role": "clinic_node"
    }'
```

### 2）提交客户端更新

```bash
curl -X POST "http://localhost:8012/federated/client/update" \
    -H "Content-Type: application/json" \
    -H "X-Role: clinic_node" \
    -H "X-Actor-Id: clinic_a" \
    -d '{
        "client_id": "clinic_a",
        "num_samples": 120,
        "delta": [0.2, 0.1, 0.05, 0.12, 0.08, 0.03]
    }'
```

### 3）查看当前模型

```bash
curl "http://localhost:8012/federated/model/current"
```

### 4）慢病风险预测

```bash
curl -X POST "http://localhost:8012/federated/risk/predict" \
    -H "Content-Type: application/json" \
    -H "X-Role: doctor" \
    -H "X-Actor-Id: DR001" \
    -d '{
        "patient_id": "P001",
        "systolic_bp": 140,
        "diastolic_bp": 90,
        "glucose": 7.2,
        "lipid": 5.8,
        "weight": 70,
        "creatinine": 100
    }'
```

### 5）查询已注册机构节点

```bash
curl "http://localhost:8012/federated/clients"
```

## 7.5 前端联动（已接入）

- 医生端 `v2/frontend/src/pages/FollowupPage.jsx`：新增“联邦风险预测”按钮与风险卡片（分值、风险等级、主要因子、随访建议）。
- 患者端 `v2/patient-app/src/pages/DataRightsPage.jsx`：新增“数据授权与隐私”页面（授权/撤回、轮次状态、模型信息、审计日志）。
- 患者端导航已新增“数据授权”入口（`/data-rights`）。
- 前后端已默认携带 `X-Role` 和 `X-Actor-Id` 请求头，审计日志可追踪操作者身份。

## 7.6 后续建议（下一步）

建议按以下顺序继续推进：

1. 增加联邦轮次可视化看板（参与机构数、DP 参数、模型版本曲线）。
2. 将患者“授权范围（scope）”细分为 `risk_prediction` / `followup_recommendation` / `research`。
3. 接入真实本地训练器（当前 `simulate_round.py` 为单机仿真）。
