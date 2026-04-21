import { useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle, Loader2, Plus, Shield, X } from "lucide-react";
import { checkPrescription } from "../api/health";

const RISK_CONFIG = {
  low: { label: "低风险", badge: "badge-success", tone: "text-emerald-700" },
  medium: { label: "中风险", badge: "badge-warning", tone: "text-amber-700" },
  high: { label: "高风险", badge: "badge-danger", tone: "text-rose-700" },
};

const COMMON_DRUGS = ["阿司匹林", "二甲双胍", "华法林", "辛伐他汀", "氨氯地平", "美托洛尔", "厄贝沙坦", "氯吡格雷", "奥美拉唑", "阿托伐他汀"];

export default function PrescriptionPage() {
  const [drugs, setDrugs] = useState([]);
  const [drugInput, setDrugInput] = useState("");
  const [patientId, setPatientId] = useState("P001");
  const [diagnosis, setDiagnosis] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const addDrug = (value) => {
    const next = (value ?? drugInput).trim();
    if (!next || drugs.includes(next)) return;
    setDrugs((prev) => [...prev, next]);
    setDrugInput("");
  };

  const check = async () => {
    if (!drugs.length || loading) return;
    setLoading(true);
    setResult(null);
    try {
      const data = await checkPrescription(drugs, patientId, diagnosis);
      setResult(data);
    } catch (err) {
      setResult({ error: err.message, risk_level: "high" });
    } finally {
      setLoading(false);
    }
  };

  const riskLevel = result?.risk_level || (result?.error ? "high" : null);
  const risk = riskLevel ? RISK_CONFIG[riskLevel] || RISK_CONFIG.medium : null;
  const interactions = result?.interactions || result?.drug_interactions || [];

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">处方审核</h1>
            <p className="page-subtitle">药物相互作用、禁忌风险与给药建议评估</p>
          </div>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 lg:grid-cols-[360px,1fr]">
        <section className="panel fade-in delay-1 flex min-h-0 flex-col gap-3">
          <div className="section-card">
            <p className="mb-2 text-xs font-medium text-slate-500">用药清单 ({drugs.length})</p>
            <div className="mb-2 flex gap-2">
              <input
                value={drugInput}
                onChange={(e) => setDrugInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addDrug();
                  }
                }}
                className="flex-1"
                placeholder="输入药物名称，按 Enter 添加"
              />
              <button onClick={() => addDrug()} disabled={!drugInput.trim()} className="btn-primary !px-3 disabled:cursor-not-allowed">
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {drugs.length > 0 && (
              <div className="mb-2 flex min-h-[44px] flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                {drugs.map((item, index) => (
                  <span key={item} className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs text-blue-700">
                    {item}
                    <button onClick={() => setDrugs((prev) => prev.filter((_, i) => i !== index))}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {COMMON_DRUGS.filter((item) => !drugs.includes(item))
                .slice(0, 8)
                .map((item) => (
                  <button key={item} onClick={() => addDrug(item)} className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100">
                    + {item}
                  </button>
                ))}
            </div>
          </div>

          <div className="section-card">
            <label className="field-label">患者 ID</label>
            <input value={patientId} onChange={(e) => setPatientId(e.target.value)} className="mb-2 w-full" />
            <label className="field-label">诊断信息（可选）</label>
            <textarea value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full resize-none" rows={4} placeholder="如：2 型糖尿病、高血压" />
          </div>

          <button onClick={check} disabled={!drugs.length || loading} className="btn-primary w-full disabled:cursor-not-allowed">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />} 开始处方审查
          </button>
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          {risk ? (
            <>
              <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-2">
                  {riskLevel === "high" ? (
                    <AlertCircle className="h-5 w-5 text-rose-600" />
                  ) : riskLevel === "medium" ? (
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                  ) : (
                    <CheckCircle className="h-5 w-5 text-emerald-600" />
                  )}
                  <p className={`text-lg font-semibold ${risk.tone}`}>{risk.label}</p>
                  <span className={`badge ${risk.badge}`}>{riskLevel}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {riskLevel === "low"
                    ? "未发现显著冲突，可按常规随访。"
                    : riskLevel === "medium"
                      ? "存在潜在相互作用，建议重点监测关键指标。"
                      : "检测到高风险冲突，请立即复核处方方案。"}
                </p>
              </div>

              {interactions.length > 0 && (
                <div className="mb-3">
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">药物相互作用</h3>
                  <div className="space-y-2">
                    {interactions.map((item, index) => (
                      <div key={index} className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                        {typeof item === "string" ? item : `${item.drug1} + ${item.drug2}: ${item.warning || item.description || "请谨慎评估"}`}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(result?.analysis || result?.recommendations || result?.recommendation) && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">分析与建议</h3>
                  <p className="text-sm leading-relaxed text-slate-700">{result?.analysis || ""}</p>
                  <p className="mt-2 text-sm leading-relaxed text-emerald-700">{result?.recommendations || result?.recommendation || ""}</p>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <Shield className="mb-3 h-10 w-10 text-orange-200" />
              <p className="text-sm">添加药物后即可进行处方安全审查。</p>
              <p className="mt-1 text-xs text-slate-400">系统将返回风险级别、相互作用和调整建议。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
