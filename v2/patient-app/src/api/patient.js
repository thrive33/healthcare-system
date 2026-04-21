import axios from "axios";

export const http = axios.create({ baseURL: "", timeout: 60000 });

// ─── 健康档案 ───────────────────────────────────────────────
/** 获取患者所有档案 */
export const getMyRecords = (patientId) =>
  http
    .get(`/records/list`, { params: { patient_id: patientId } })
    .then((r) => r.data);

/** 语义搜索档案 */
export const searchMyRecords = (patientId, query, topK = 10) =>
  http
    .post("/records/search", { patient_id: patientId, query, top_k: topK })
    .then((r) => r.data);

// ─── 就诊前摘要 ─────────────────────────────────────────────
/** 生成本次就诊摘要 */
export const generateVisitSummary = (patientId, chiefComplaint) =>
  http
    .post("/patient/visit-summary", {
      patient_id: patientId,
      chief_complaint: chiefComplaint,
    })
    .then((r) => r.data);

// ─── 慢病指标 ───────────────────────────────────────────────
/** 获取慢病指标趋势（模拟 or 真实） */
export const getMetricTrend = (patientId, metricType) =>
  http
    .get("/patient/metrics", {
      params: { patient_id: patientId, metric_type: metricType },
    })
    .then((r) => r.data);

// ─── 用药提醒 ───────────────────────────────────────────────
/** 获取当前用药列表 */
export const getMedications = (patientId) =>
  http
    .get("/patient/medications", { params: { patient_id: patientId } })
    .then((r) => r.data);

/** 保存用药提醒设置 */
export const saveMedReminders = (patientId, reminders) =>
  http
    .post("/patient/medications/reminders", {
      patient_id: patientId,
      reminders,
    })
    .then((r) => r.data);

// ─── 家庭成员 ───────────────────────────────────────────────
/** 获取家庭成员列表 */
export const getFamilyMembers = (accountId) =>
  http
    .get("/patient/family", { params: { account_id: accountId } })
    .then((r) => r.data);

/** 添加家庭成员 */
export const addFamilyMember = (accountId, member) =>
  http
    .post("/patient/family", { account_id: accountId, ...member })
    .then((r) => r.data);

// ─── 上传档案 ───────────────────────────────────────────────
/** 上传文件并解析 */
export const uploadRecord = (file, patientId, query = "解析文档内容") => {
  const form = new FormData();
  form.append("file", file);
  form.append("patient_id", patientId);
  form.append("query", query);
  return http.post("/upload/analyze", form).then((r) => r.data);
};

// ─── 通用 AI 问诊 ────────────────────────────────────────────
/** 流式 AI 问诊 */
export const chatStream = (query, patientId, onChunk, onDone, onError) => {
  const ctrl = new AbortController();
  fetch("/chat/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, patient_id: patientId }),
    signal: ctrl.signal,
  })
    .then(async (res) => {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = dec.decode(value);
        const lines = text.split("\n").filter((l) => l.startsWith("data:"));
        for (const line of lines) {
          const raw = line.slice(5).trim();
          if (raw === "[DONE]") {
            onDone?.(full);
            return;
          }
          try {
            const chunk = JSON.parse(raw);
            const delta =
              chunk.choices?.[0]?.delta?.content ||
              chunk.content ||
              chunk.text ||
              "";
            if (delta) {
              full += delta;
              onChunk?.(delta);
            }
          } catch (parseError) {
            console.debug("SSE chunk parse skipped:", parseError);
          }
        }
      }
      onDone?.(full);
    })
    .catch((e) => {
      if (e.name !== "AbortError") onError?.(e);
    });
  return () => ctrl.abort();
};

// ─── 联邦学习授权与状态 ─────────────────────────────────────
export const getConsentStatus = (patientId) =>
  http
    .get(`/federated/consent/status/${encodeURIComponent(patientId)}`)
    .then((r) => r.data);

export const grantFederatedConsent = (patientId, scope = "risk_prediction") =>
  http
    .post(
      "/federated/consent/grant",
      { patient_id: patientId, scope },
      { headers: { "X-Role": "patient", "X-Actor-Id": patientId } },
    )
    .then((r) => r.data);

export const revokeFederatedConsent = (patientId) =>
  http
    .post(
      "/federated/consent/revoke",
      { patient_id: patientId },
      { headers: { "X-Role": "patient", "X-Actor-Id": patientId } },
    )
    .then((r) => r.data);

export const getFederatedRoundStatus = () =>
  http.get("/federated/round/status").then((r) => r.data);

export const getFederatedModelInfo = () =>
  http.get("/federated/model/current").then((r) => r.data);

export const getFederatedAuditLogs = (limit = 20) =>
  http.get("/federated/audit/logs", { params: { limit } }).then((r) => r.data);
