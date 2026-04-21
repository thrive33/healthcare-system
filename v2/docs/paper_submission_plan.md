# 论文投稿执行包（系统+应用型）

> 适用项目：`v2` 联邦学习医疗闭环（患者授权 → 节点训练 → 隐私聚合 → 医生随访应用 → 审计追踪）

---

## 1. 投稿匹配表（按优先级分层）

## A档（优先冲刺，匹配度高）

| 目标                                        | 类型 | 匹配理由                                  | 你当前状态               | 建议补强                     |
| ------------------------------------------- | ---- | ----------------------------------------- | ------------------------ | ---------------------------- |
| IEEE JBHI                                   | 期刊 | 医学信息+AI应用，重视临床场景与系统有效性 | 场景完整、系统闭环好     | 增加对照实验与统计显著性     |
| BMC Medical Informatics and Decision Making | 期刊 | 应用导向强，接受医疗信息系统实证研究      | 非常契合“系统+应用”      | 增加可重复实验流程与伦理描述 |
| Journal of Medical Systems                  | 期刊 | 医疗系统工程与部署导向                    | 前后端+后端引擎+审计齐全 | 增加系统性能与可扩展性评估   |

## B档（先发会议版打磨）

| 目标               | 类型     | 匹配理由                           | 你当前状态               | 建议补强                       |
| ------------------ | -------- | ---------------------------------- | ------------------------ | ------------------------------ |
| IEEE BIBM          | 会议     | 生物医学信息学，接受医疗AI系统论文 | 有创新点与可演示性       | 强化实验深度、消融与误差分析   |
| IEEE EMBC          | 会议     | 医疗工程应用导向                   | 工程实现完整，故事线清晰 | 增加临床指标解释与应用价值量化 |
| 医疗AI相关Workshop | 会议分会 | 适合先拿反馈再扩展期刊             | 当前非常适合             | 做短文版本与演示视频           |

## C档（国内应用型方向）

| 目标                            | 类型 | 匹配理由           | 你当前状态       | 建议补强                   |
| ------------------------------- | ---- | ------------------ | ---------------- | -------------------------- |
| 医学信息学/数字健康应用方向期刊 | 期刊 | 强调应用落地与实证 | 与项目定位一致   | 增加中文场景数据与落地讨论 |
| 智能医疗应用类会议专题          | 会议 | 容易先形成成果曝光 | 可快速产出会议版 | 做中文图表与系统演示脚本   |

---

## 2. 建议投稿路径（最稳）

1. **第1阶段（2~4周）**：先做“会议/Workshop版”
   - 目标：快速固化故事线、拿审稿反馈。
   - 文稿长度：4~8页（双栏模板）。

2. **第2阶段（4~8周）**：补实验扩展为“期刊版”
   - 目标：增加严谨性与可复现性。
   - 重点：对照组、消融、统计检验、威胁模型、伦理说明。

3. **第3阶段（并行）**：准备复现实验包
   - README、脚本、参数表、实验日志模板。
   - 让审稿人看到“可复现、可审计”。

---

## 3. 必补实验清单（按优先级）

## P0（必须有）

1. **三组对照**
   - 集中式（或伪集中）
   - 联邦无DP
   - 联邦有DP（当前方案）

2. **核心指标**
   - 预测：AUC、F1、Recall、Precision
   - 系统：单轮耗时、吞吐、节点扩展性
   - 隐私-性能：噪声系数变化 vs 性能变化

3. **消融实验**
   - 去掉裁剪（clip）
   - 去掉加噪（noise）
   - 改变 `min_updates`

## P1（强烈建议）

1. **鲁棒性分析**
   - 节点数据分布不均（Non-IID）下性能变化
   - 异常更新对聚合结果影响

2. **审计完整性指标**
   - 事件覆盖率（关键事件是否全部可追踪）
   - actor可识别率（谁操作的可追溯比例）

3. **业务价值量化**
   - 风险分层后随访建议的一致性分析
   - 高中低风险患者的建议差异统计

---

## 4. 可直接用的论文题目（中英文）

## 中文题目候选

1. 面向基层慢病管理的可审计联邦学习闭环系统设计与应用研究
2. 一种融合患者授权与隐私聚合的医疗联邦学习系统：从训练到随访决策的闭环实践
3. 基于联邦学习的慢病风险分层系统：机构协同、差分隐私与审计追踪

## 英文题目候选

1. An Auditable Federated Learning Closed-Loop System for Primary Chronic Disease Management
2. From Patient Consent to Clinical Follow-up: A Privacy-Preserving Federated Learning Framework for Primary Care
3. A System-and-Application Study of Federated Learning in Chronic Disease Risk Stratification with Differential Privacy and Auditability

---

## 5. 摘要初稿（中文）

## 版本A（系统应用型，推荐）

随着基层医疗机构慢病管理需求的持续增长，跨机构协同建模与患者隐私保护之间的矛盾日益突出。针对“数据难共享、模型难协同、过程难追溯”的问题，本文提出并实现了一种面向基层慢病管理的可审计联邦学习闭环系统。该系统以患者知情授权为入口，以机构节点协同训练为核心，以隐私保护聚合为保障，并将全局模型回流至医生随访场景实现风险分层与干预建议生成。在方法层面，系统采用“本地更新上传—L2裁剪—高斯噪声注入—加权聚合”的轻量差分隐私流程，同时构建覆盖授权、轮次启动、更新接收、模型聚合与预测调用的审计日志机制，实现关键操作的角色可追溯。基于慢病风险评估任务的实验结果表明，该系统在保持可用预测性能的同时，能够提供可解释、可监管的联邦训练过程，并在医疗业务流程中实现从训练到应用的闭环落地。本文工作验证了联邦学习在基层医疗数字化场景中的工程可行性与应用价值。

## 版本B（偏方法+验证）

本文面向基层慢病管理场景，研究联邦学习在医疗数据隐私约束下的系统化落地问题。我们设计了一种融合患者授权、机构协同训练、差分隐私聚合与审计追踪的联邦学习框架，并将其集成于医生随访决策流程中。该框架通过对客户端更新进行L2范数裁剪并在聚合阶段注入高斯噪声，在不传输原始病历数据的前提下提升多机构协同建模的安全性与可监管性。实验与系统运行结果显示，所提方案能够在不同训练配置下稳定完成轮次聚合，输出可用于慢病风险分层的全局模型，并通过日志机制提供完整的操作可追踪证据。研究表明，联邦学习可在医疗场景中实现“隐私保护—协同训练—临床应用”的统一闭环，为基层数字健康系统建设提供了可复用路径。

---

## 6. Abstract Draft (English)

## Version A (recommended)

With the rapid growth of chronic disease management needs in primary care, cross-institutional model collaboration is increasingly constrained by strict privacy requirements. To address the challenges of data isolation, limited collaborative training, and weak process traceability, this paper presents an auditable federated learning closed-loop system for primary chronic disease management. The system starts from patient-informed consent, organizes institutional node-level collaborative training, performs privacy-preserving aggregation, and feeds the global model back to physician follow-up workflows for risk stratification and intervention suggestion. Methodologically, we implement a lightweight privacy-preserving pipeline with local model updates, L2 clipping, Gaussian noise injection, and weighted aggregation. In addition, we build an audit mechanism covering consent events, round initiation, update reception, aggregation completion, and risk inference calls, enabling role-level traceability of critical operations. Experimental results on chronic risk assessment show that the proposed system maintains practical predictive utility while providing an interpretable and governable federated training process. This work demonstrates the engineering feasibility and practical value of federated learning in primary digital health scenarios.

## Version B (method-focused)

This study investigates the system-level deployment of federated learning in privacy-constrained primary healthcare settings. We propose a unified framework that integrates patient consent management, institution-level collaborative training, differential privacy-aware aggregation, and audit traceability, and deploy it into a chronic disease follow-up decision workflow. The framework applies L2 clipping to client updates and injects Gaussian noise during aggregation, improving privacy protection without transferring raw medical records. Experimental and operational evaluations indicate that the framework can stably complete federated rounds under different configurations, produce usable global models for chronic risk stratification, and provide full operation traceability through structured audit logs. The results suggest that federated learning can effectively bridge privacy preservation, cross-institution collaboration, and clinical workflow integration in primary care.

---

## 7. 关键词建议

## 中文关键词

联邦学习；慢病管理；基层医疗；差分隐私；数据授权；审计追踪；数字健康

## English Keywords

Federated Learning; Chronic Disease Management; Primary Care; Differential Privacy; Patient Consent; Auditability; Digital Health

---

## 8. 审稿人最看重的“加分项”

1. **清晰的威胁模型**：你防什么、没防什么，要明确边界。
2. **可复现实验**：固定随机种子、参数表、实验脚本说明。
3. **统计显著性**：给平均值±方差，并做显著性检验。
4. **临床意义解释**：不仅给分数，还解释对随访管理的实际帮助。
5. **局限性诚实披露**：如模拟上报、非真实多机部署等。

---

## 9. 4周冲刺计划（可执行）

### 第1周

- 定题目、定贡献、完成引言和系统设计初稿。
- 搭建实验记录模板（csv/markdown均可）。

### 第2周

- 跑对照与消融实验。
- 输出核心图表（性能、时延、隐私-性能曲线）。

### 第3周

- 完成结果分析、讨论与局限。
- 写中英文摘要、关键词、结论。

### 第4周

- 按目标期刊/会议模板排版。
- 自查（图表编号、引用、伦理声明、复现说明）并提交。

---

## 10. 你现在就可以做的下一步

1. 从第5节中选择一个中英文标题。
2. 从第5/6节中选一个摘要版本作为初稿。
3. 按第3节补齐 `P0` 实验，再决定先投会议还是期刊。

如果你需要，我下一步可以继续给你生成：

- `paper_outline.md`（逐章小节+每节要写什么）
- `experiment_template.md`（实验记录模板+图表清单）
- `cover_letter_draft.md`（投稿附信草稿）
