import { useEffect, useMemo, useState } from "react";
import { Activity, Building2, Database, PlayCircle, RefreshCw, Shield, Upload } from "lucide-react";
import {
  getFederatedAuditLogs,
  getFederatedClients,
  getFederatedModelInfo,
  getFederatedRoundStatus,
  registerFederatedClient,
  startFederatedRound,
  submitFederatedUpdate,
} from "../api/health";

export default function FederatedConsolePage() {
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState([]);
  const [round, setRound] = useState(null);
  const [model, setModel] = useState(null);
  const [logs, setLogs] = useState([]);

  const [registerForm, setRegisterForm] = useState({ client_id: "", org_name: "", role: "clinic_node" });
  const [roundForm, setRoundForm] = useState({ selected_clients: [], min_updates: 2, noise_multiplier: 0.8, clip_norm: 1.0 });

  const selected = useMemo(() => new Set(roundForm.selected_clients), [roundForm.selected_clients]);

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [clientData, roundData, modelData, logData] = await Promise.all([
        getFederatedClients(),
        getFederatedRoundStatus(),
        getFederatedModelInfo(),
        getFederatedAuditLogs(20),
      ]);
      setClients(clientData?.items || []);
      setRound(roundData || null);
      setModel(modelData || null);
      setLogs(logData?.items || []);
    } catch (err) {
      alert(`加载联邦数据失败: ${err.response?.data?.detail || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  useEffect(() => {
    if (!clients.length) return;
    setRoundForm((prev) => (prev.selected_clients.length ? prev : { ...prev, selected_clients: clients.slice(0, 2).map((c) => c.client_id) }));
  }, [clients]);

  const toggleSelect = (id) => {
    setRoundForm((prev) => {
      const set = new Set(prev.selected_clients);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...prev, selected_clients: Array.from(set) };
    });
  };

  const registerClient = async () => {
    if (!registerForm.client_id || !registerForm.org_name) return;
    try {
      await registerFederatedClient(registerForm);
      setRegisterForm({ client_id: "", org_name: "", role: "clinic_node" });
      await refreshAll();
    } catch (err) {
      alert(`注册失败: ${err.response?.data?.detail || err.message}`);
    }
  };

  const startRound = async () => {
    if (!roundForm.selected_clients.length) {
      alert("请至少选择一个联邦节点");
      return;
    }
    try {
      await startFederatedRound({
        ...roundForm,
        min_updates: Number(roundForm.min_updates),
        noise_multiplier: Number(roundForm.noise_multiplier),
        clip_norm: Number(roundForm.clip_norm),
      });
      await refreshAll();
    } catch (err) {
      alert(`启动轮次失败: ${err.response?.data?.detail || err.message}`);
    }
  };

  const mockSubmit = async (clientId) => {
    try {
      const base = Math.random() * 0.4 + 0.1;
      const delta = Array.from({ length: 6 }, (_, i) => Number((base + i * 0.02).toFixed(4)));
      await submitFederatedUpdate({ client_id: clientId, num_samples: 120, delta });
      await refreshAll();
    } catch (err) {
      alert(`模拟上报失败: ${err.response?.data?.detail || err.message}`);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">联邦控制台</h1>
            <p className="page-subtitle">机构节点管理、训练轮次控制与审计日志追踪</p>
          </div>
        </div>
        <button onClick={refreshAll} className="btn-ghost">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> 刷新
        </button>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 overflow-hidden">
        <section className="fade-in delay-1 grid gap-3 xl:grid-cols-3">
          <div className="surface-quiet p-3">
            <p className="text-xs text-slate-500">已注册节点</p>
            <p className="text-2xl font-semibold text-slate-900">{clients.length}</p>
          </div>
          <div className="surface-quiet p-3">
            <p className="text-xs text-slate-500">当前训练轮次</p>
            <p className="text-sm text-slate-800">{round?.round_id || "-"}</p>
            <p className="text-xs text-slate-500">状态：{round?.status || "idle"}</p>
          </div>
          <div className="surface-quiet p-3">
            <p className="text-xs text-slate-500">全局模型范数</p>
            <p className="text-sm text-slate-800">{model?.global_weight_norm ? Number(model.global_weight_norm).toFixed(4) : "0.0000"}</p>
            <p className="text-xs text-slate-500">维度：{model?.model_dim ?? 0}</p>
          </div>
        </section>

        <section className="fade-in delay-2 grid min-h-0 gap-4 xl:grid-cols-2">
          <div className="card min-h-0 overflow-y-auto">
            <div className="mb-3 flex items-center gap-2"><Building2 className="h-4 w-4 text-blue-700" /><h3 className="text-sm font-semibold text-slate-800">机构节点</h3></div>
            <div className="grid gap-2 md:grid-cols-3">
              <input value={registerForm.client_id} onChange={(e) => setRegisterForm((prev) => ({ ...prev, client_id: e.target.value }))} placeholder="client_id" />
              <input value={registerForm.org_name} onChange={(e) => setRegisterForm((prev) => ({ ...prev, org_name: e.target.value }))} placeholder="机构名称" />
              <button onClick={registerClient} className="btn-primary">注册节点</button>
            </div>
            <div className="mt-3 space-y-2">
              {clients.length ? clients.map((item) => (
                <div key={item.client_id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{item.org_name}</p>
                      <p className="text-xs text-slate-500">{item.client_id} · {item.role}</p>
                    </div>
                    <button onClick={() => mockSubmit(item.client_id)} className="btn-ghost !py-1.5 !text-xs"><Upload className="h-3.5 w-3.5" /> 模拟上报</button>
                  </div>
                </div>
              )) : <p className="text-sm text-slate-500">暂无节点</p>}
            </div>
          </div>

          <div className="card min-h-0 overflow-y-auto">
            <div className="mb-3 flex items-center gap-2"><PlayCircle className="h-4 w-4 text-blue-700" /><h3 className="text-sm font-semibold text-slate-800">训练轮次</h3></div>
            <p className="mb-2 text-xs text-slate-500">选择参与节点</p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {clients.map((item) => (
                <button
                  key={item.client_id}
                  onClick={() => toggleSelect(item.client_id)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${selected.has(item.client_id) ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-300 bg-white text-slate-600"}`}
                >
                  {item.client_id}
                </button>
              ))}
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <input type="number" min={1} value={roundForm.min_updates} onChange={(e) => setRoundForm((prev) => ({ ...prev, min_updates: e.target.value }))} placeholder="最小更新数" />
              <input type="number" step="0.1" min={0} value={roundForm.noise_multiplier} onChange={(e) => setRoundForm((prev) => ({ ...prev, noise_multiplier: e.target.value }))} placeholder="噪声系数" />
              <input type="number" step="0.1" min={0.1} value={roundForm.clip_norm} onChange={(e) => setRoundForm((prev) => ({ ...prev, clip_norm: e.target.value }))} placeholder="裁剪阈值" />
            </div>
            <button onClick={startRound} className="btn-primary mt-3 w-full">启动训练轮次</button>
          </div>
        </section>

        <section className="fade-in delay-3 card min-h-0 overflow-y-auto">
          <div className="mb-2 flex items-center gap-2"><Database className="h-4 w-4 text-blue-700" /><h3 className="text-sm font-semibold text-slate-800">审计日志</h3></div>
          {logs.length ? (
            <div className="space-y-2">
              {logs.map((log) => (
                <div key={log.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-700"><Activity className="h-3.5 w-3.5" /> {log.event}</span>
                    <span className="text-slate-400">{log.timestamp ? new Date(log.timestamp * 1000).toLocaleString() : "-"}</span>
                  </div>
                  <p className="text-xs text-slate-500">actor: {log.actor?.role || "-"} / {log.actor?.id || "-"}</p>
                  <pre className="mt-1 whitespace-pre-wrap break-all text-xs text-slate-600">{JSON.stringify(log.detail, null, 2)}</pre>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">暂无日志</p>
          )}
        </section>
      </div>
    </div>
  );
}
