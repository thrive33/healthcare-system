const { request } = require("./request");

function login({ patient_id, password }) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        token: `mini-token-${Date.now()}`,
        user: {
          id: patient_id,
          name: patient_id === "P001" ? "张晓明" : "患者用户",
          age: 45,
          chronicTags: ["高血压", "2型糖尿病"],
        },
      });
    }, 400);
  });
}

function register(payload) {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        success: true,
        patient_id: payload.patient_id,
        message: "注册成功，请登录",
      });
    }, 500);
  });
}

function getDashboard(patientId) {
  return Promise.all([
    request({ url: "/federated/model/current" }).catch(() => ({})),
    request({ url: "/federated/round/status" }).catch(() => ({})),
    request({
      url: `/federated/consent/status/${encodeURIComponent(patientId)}`,
    }).catch(() => ({})),
  ]).then(([model, round, consent]) => ({ model, round, consent }));
}

function searchRecords({ patient_id, query, top_k = 6 }) {
  return request({
    url: "/clinic/records/search",
    method: "POST",
    data: { patient_id, query, top_k },
  });
}

function generateVisitSummary({ patient_id, chief_complaint }) {
  return request({
    url: "/clinic/query",
    method: "POST",
    data: {
      patient_id,
      query: `请根据该患者历史档案，围绕本次主诉生成就诊前摘要：${chief_complaint}`,
    },
  });
}

function getFollowupSuggestion({
  patient_id,
  patient_name,
  condition,
  key_metrics,
}) {
  return request({
    url: "/clinic/followup/generate",
    method: "POST",
    data: {
      patient_id,
      patient_name,
      condition,
      key_metrics,
    },
  });
}

function getRiskPrediction(payload) {
  return request({
    url: "/federated/risk/predict",
    method: "POST",
    header: {
      "X-Role": "patient",
      "X-Actor-Id": payload.patient_id || "miniapp-user",
    },
    data: payload,
  });
}

function grantConsent(patient_id) {
  return request({
    url: "/federated/consent/grant",
    method: "POST",
    header: {
      "X-Role": "patient",
      "X-Actor-Id": patient_id,
    },
    data: {
      patient_id,
      scope: "risk_prediction",
    },
  });
}

function revokeConsent(patient_id) {
  return request({
    url: "/federated/consent/revoke",
    method: "POST",
    header: {
      "X-Role": "patient",
      "X-Actor-Id": patient_id,
    },
    data: {
      patient_id,
    },
  });
}

function getAuditLogs(limit = 10) {
  return request({
    url: `/federated/audit/logs?limit=${limit}`,
  });
}

module.exports = {
  login,
  register,
  getDashboard,
  searchRecords,
  generateVisitSummary,
  getFollowupSuggestion,
  getRiskPrediction,
  grantConsent,
  revokeConsent,
  getAuditLogs,
};
