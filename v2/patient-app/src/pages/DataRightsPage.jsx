import { useEffect, useState } from "react";
import { Activity, Database, Lock, RefreshCw, Shield, Unlock } from "lucide-react";
import {
  getConsentStatus,
  getFederatedAuditLogs,
  getFederatedModelInfo,
  getFederatedRoundStatus,
  grantFederatedConsent,
  revokeFederatedConsent,
} from "../api/patient";
import { CURRENT_USER } from "../App";

export default function DataRightsPage() {
  const [loading, setLoading] = useState(true);
  const [consent, setConsent] = useState({ granted: false, scope: "none" });
  const [round, setRound] = useState(null);
  const [model, setModel] = useState(null);
  const [logs, setLogs] = useState([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [consentData, roundData, modelData, logsData] = await Promise.all([
        getConsentStatus(CURRENT_USER.id),
        getFederatedRoundStatus(),
        getFederatedModelInfo(),
        getFederatedAuditLogs(12),
      ]);
      setConsent(consentData || { granted: false, scope: "none" });
      setRound(roundData || null);
      setModel(modelData || null);
      setLogs(logsData?.items || []);
    } catch (err) {
      alert(`加载联邦数据失败: ${err.response?.data?.detail || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const grant = async () => {
    try {
      await grantFederatedConsent(CURRENT_USER.id, "risk_prediction");
      await loadAll();
    } catch (err) {
      alert(`授权失败: ${err.response?.data?.detail || err.message}`);
    }
  };

  const revoke = async () => {
    try {
      await revokeFederatedConsent(CURRENT_USER.id);
      await loadAll();
    } catch (err) {
      alert(`撤回失败: ${err.response?.data?.detail || err.message}`);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">数据授权</h1>
            <p className="page-subtitle">你可以清晰管理授权范围，了解每一次数据使用记录</p>
          </div>
        </div>
        <button onClick={loadAll} className="btn-ghost">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> 刷新
        </button>
      </header>

      <div className="grid gap-4">
        <section className="fade-in delay-1 wellness-strip">
          <p className="text-sm text-slate-700">授权用于模型训练时，仅上传匿名参数，不会上传原始病历文本。</p>
        </section>

        <section className="fade-in delay-1 grid gap-3 xl:grid-cols-3">
          <div className="card">
            <p className="text-xs text-slate-500">当前授权状态</p>
            <div className="mt-2 flex items-center gap-2">
              <span className={`badge ${consent.granted ? "badge-success" : "badge-warning"}`}>{consent.granted ? "已授权" : "未授权"}</span>
              <span className="text-xs text-slate-500">scope: {consent.scope || "none"}</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={grant} className="btn-primary !px-3"><Unlock className="h-4 w-4" /> 授权参与</button>
              <button onClick={revoke} className="btn-ghost"><Lock className="h-4 w-4" /> 撤回授权</button>
            </div>
          </div>

          <div className="card">
            <p className="text-xs text-slate-500">训练轮次</p>
            <p className="mt-1 text-sm text-slate-800">轮次 ID：{round?.round_id || "-"}</p>
            <p className="mt-1 text-sm text-slate-800">状态：{round?.status || "idle"}</p>
            <p className="mt-1 text-sm text-slate-800">进度：{round?.received_updates ?? 0}/{round?.min_updates ?? 0}</p>
          </div>

          <div className="card">
            <p className="text-xs text-slate-500">全局模型</p>
            <p className="mt-1 text-sm text-slate-800">维度：{model?.model_dim ?? 0}</p>
            <p className="mt-1 text-sm text-slate-800">范数：{model?.global_weight_norm ? Number(model.global_weight_norm).toFixed(4) : "0.0000"}</p>
            <p className="mt-2 text-xs text-slate-500">用于慢病风险分层与随访建议优化。</p>
          </div>
        </section>

        <section className="fade-in delay-2 card">
          <div className="mb-2 flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600" />
            <h3 className="section-title !mb-0">最近审计日志</h3>
          </div>

          {logs.length ? (
            <div className="space-y-2">
              {logs.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs text-slate-700">
                      <Activity className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="badge badge-info">{item.event}</span>
                    </div>
                    <p className="text-xs text-slate-400">{item.timestamp ? new Date(item.timestamp * 1000).toLocaleString() : "-"}</p>
                  </div>
                  <pre className="whitespace-pre-wrap break-all text-xs text-slate-600">{JSON.stringify(item.detail, null, 2)}</pre>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state !min-h-[180px]">
              <Database className="mb-2 h-8 w-8 text-indigo-200" />
              <p className="text-sm">暂无审计日志记录。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
