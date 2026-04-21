import axios from "axios";

export const http = axios.create({ baseURL: "/", timeout: 180000 });

// ── 健康问诊（非流式）──────────────────────────────────────
// 调用: chatQuery(query, patientId)
export async function chatQuery(query, patientId = "unknown") {
  const { data } = await http.post("/v1/chat/completions", {
    messages: [{ role: "user", content: query }],
    stream: false,
    patient_id: patientId,
  });
  return data;
}

// ── 健康问诊（流式 SSE）────────────────────────────────────
// 调用: chatQueryStream(query, patientId, onChunk, onDone, onError) → abort()
export function chatQueryStream(
  query,
  patientId = "unknown",
  onChunk,
  onDone,
  onError,
) {
  const ctrl = new AbortController();

  fetch("/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [{ role: "user", content: query }],
      stream: true,
      patient_id: patientId,
    }),
    signal: ctrl.signal,
  })
    .then(async (res) => {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop(); // 保留不完整的最后一行

        for (const line of lines) {
          const text = line.trim();
          if (!text) continue;
          if (text === "data: [DONE]") {
            onDone?.(fullText);
            continue;
          }
          if (text.startsWith("data: ")) {
            try {
              const chunk = JSON.parse(text.slice(6));
              const content = chunk.choices?.[0]?.delta?.content || "";
              if (content) {
                fullText += content;
                onChunk?.(content);
              }
            } catch (_) {
              // 非 JSON 裸文本直接追加
              const raw = text.slice(6);
              if (raw) {
                fullText += raw;
                onChunk?.(raw);
              }
            }
          }
        }
      }
      // 流结束（无 [DONE] 信号时）
      onDone?.(fullText);
    })
    .catch((err) => {
      if (err.name === "AbortError") return;
      onError?.(err);
    });

  return () => ctrl.abort();
}

// ── 多模态文件上传解析 ─────────────────────────────────────
// 调用: uploadAndAnalyze(file, query, patientId)
export async function uploadAndAnalyze(file, query, patientId = "unknown") {
  const form = new FormData();
  form.append("file", file);
  form.append("query", query);
  form.append("patient_id", patientId);
  const { data } = await http.post("/v1/analyze/multimodal", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// ── 档案上传（后台异步解析）────────────────────────────────
// 调用: uploadClinicDocument(file, patientId, recordType)
export async function uploadClinicDocument(
  file,
  patientId = "unknown",
  recordType = "upload",
) {
  const form = new FormData();
  form.append("file", file);
  form.append("patient_id", patientId);
  form.append("record_type", recordType);
  const { data } = await http.post("/clinic/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// ── 上传解析状态查询 ──────────────────────────────────────
// 调用: getUploadStatus(filename)
export async function getUploadStatus(filename) {
  const { data } = await http.get(
    `/clinic/upload/status/${encodeURIComponent(filename)}`,
  );
  return data;
}

// ── 处方合规检查 ───────────────────────────────────────────
// 调用: checkPrescription(drugs, patientId, diagnosis)
export async function checkPrescription(
  drugs,
  patientId = "unknown",
  diagnosis = "",
) {
  const { data } = await http.post("/clinic/prescription/check", {
    patient_id: patientId,
    prescribed_drugs: drugs,
    diagnosis,
  });
  return data;
}

// ── 随访问卷生成 ───────────────────────────────────────────
export async function generateFollowup(payload) {
  const { data } = await http.post("/clinic/followup/generate", payload);
  return data;
}

// ── 新增档案 ──────────────────────────────────────────────
export async function addRecord(payload) {
  const { data } = await http.post("/clinic/records/add", payload);
  return data;
}

// ── 搜索档案 ──────────────────────────────────────────────
// 调用: searchRecords(patientId, query)
export async function searchRecords(patientId, query, topK = 5) {
  const { data } = await http.post("/clinic/records/search", {
    patient_id: patientId || undefined,
    query,
    top_k: topK,
  });
  return data;
}

// ── 数据看板统计 ───────────────────────────────────────────
export async function getDashboardStats() {
  const { data } = await http.get("/clinic/dashboard/stats");
  return data;
}

// ── 联邦学习：慢病风险预测 ───────────────────────────────
export async function predictFederatedRisk(payload) {
  const { data } = await http.post("/federated/risk/predict", payload, {
    headers: {
      "X-Role": "doctor",
      "X-Actor-Id": payload?.patient_id || "doctor-ui",
    },
  });
  return data;
}

// ── 联邦学习：机构节点与训练控制台 ─────────────────────────
export async function registerFederatedClient(payload) {
  const headers = {
    "X-Role": "org_admin",
    "X-Actor-Id": "doctor-console",
  };
  try {
    const { data } = await http.post("/federated/client/register", payload, {
      headers,
    });
    return data;
  } catch (err) {
    if (err?.response?.status !== 404) throw err;
    const { data } = await http.post("/federated/clients/register", payload, {
      headers,
    });
    return data;
  }
}

export async function getFederatedClients() {
  const { data } = await http.get("/federated/clients");
  return data;
}

export async function startFederatedRound(payload) {
  const { data } = await http.post("/federated/round/start", payload, {
    headers: {
      "X-Role": "org_admin",
      "X-Actor-Id": "doctor-console",
    },
  });
  return data;
}

export async function submitFederatedUpdate(payload) {
  const { data } = await http.post("/federated/client/update", payload, {
    headers: {
      "X-Role": "clinic_node",
      "X-Actor-Id": payload?.client_id || "clinic-node",
    },
  });
  return data;
}

export async function getFederatedRoundStatus() {
  const { data } = await http.get("/federated/round/status");
  return data;
}

export async function getFederatedModelInfo() {
  const { data } = await http.get("/federated/model/current");
  return data;
}

export async function getFederatedAuditLogs(limit = 20) {
  const { data } = await http.get("/federated/audit/logs", {
    params: { limit },
  });
  return data;
}

// ── 报告下载 ──────────────────────────────────────────────
export function downloadReport(filename) {
  window.open(
    `/clinic/report/download/${encodeURIComponent(filename)}`,
    "_blank",
  );
}
