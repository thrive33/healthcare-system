import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CalendarClock, Loader2, Plus, Send, Shield, TrendingUp, User } from "lucide-react";
import { generateFollowup, predictFederatedRisk } from "../api/health";

const CONDITIONS = ["高血压", "2 型糖尿病", "冠心病", "慢性心衰", "慢阻肺", "慢性肾病", "高脂血症", "脑卒中后遗症"];

const MOCK_FOLLOWUPS = [
  { id: "f1", patientId: "P001", patientName: "张三", condition: "高血压", nextVisit: "2026-05-15", status: "overdue" },
  { id: "f2", patientId: "P002", patientName: "李四", condition: "2 型糖尿病", nextVisit: "2026-05-20", status: "pending" },
  { id: "f3", patientId: "P003", patientName: "王五", condition: "冠心病", nextVisit: "2026-06-10", status: "done" },
];

function StatusBadge({ status }) {
  const map = {
    pending: { label: "待随访", cls: "badge-warning" },
    done: { label: "已完成", cls: "badge-success" },
    overdue: { label: "已逾期", cls: "badge-danger" },
  };
  const item = map[status] || map.pending;
  return <span className={`badge ${item.cls}`}>{item.label}</span>;
}

export default function FollowupPage() {
  const [followups, setFollowups] = useState(MOCK_FOLLOWUPS);
  const [active, setActive] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [riskLoading, setRiskLoading] = useState(false);
  const [questionnaire, setQuestionnaire] = useState(null);
  const [riskResult, setRiskResult] = useState(null);

  const [form, setForm] = useState({
    patient_id: "",
    patient_name: "",
    condition: "高血压",
    last_visit: "",
    key_metrics: {},
  });

  const updateForm = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const predictRisk = async () => {
    if (!form.patient_id || riskLoading) return;
    setRiskLoading(true);
    try {
      const data = await predictFederatedRisk({
        patient_id: form.patient_id,
        systolic_bp: 140,
        diastolic_bp: 90,
        glucose: 7.2,
        lipid: 5.8,
        weight: 68,
        creatinine: 95,
      });
      setRiskResult(data);
    } catch (err) {
      alert(`风险预测失败: ${err.response?.data?.detail || err.message}`);
    } finally {
      setRiskLoading(false);
    }
  };

  const generate = async () => {
    if (!form.patient_id || !form.condition || loading) return;
    setLoading(true);
    setQuestionnaire(null);
    try {
      const data = await generateFollowup(form);
      setQuestionnaire(data);
      setFollowups((prev) => [
        {
          id: String(Date.now()),
          patientId: form.patient_id,
          patientName: form.patient_name || form.patient_id,
          condition: form.condition,
          nextVisit: data.suggested_next_followup || "待确认",
          status: "pending",
        },
        ...prev,
      ]);
      setShowForm(false);
    } catch (err) {
      alert(`生成失败: ${err.response?.data?.detail || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">慢病随访</h1>
            <p className="page-subtitle">随访计划管理与个性化问卷生成</p>
          </div>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="btn-primary">
          <Plus className="h-4 w-4" /> 新建随访
        </button>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 lg:grid-cols-[320px,1fr]">
        <section className="panel fade-in delay-1 min-h-0 overflow-y-auto">
          <div className="mb-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-center">
              <p className="text-lg font-semibold text-amber-700">{followups.filter((x) => x.status === "pending").length}</p>
              <p className="text-xs text-slate-500">待随访</p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-center">
              <p className="text-lg font-semibold text-rose-700">{followups.filter((x) => x.status === "overdue").length}</p>
              <p className="text-xs text-slate-500">已逾期</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-center">
              <p className="text-lg font-semibold text-emerald-700">{followups.filter((x) => x.status === "done").length}</p>
              <p className="text-xs text-slate-500">已完成</p>
            </div>
          </div>

          <div className="space-y-2">
            {followups.map((item) => (
              <button key={item.id} onClick={() => { setActive(item); setQuestionnaire(null); }} className={`w-full rounded-xl border p-3 text-left transition ${active?.id === item.id ? "border-violet-300 bg-violet-50" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{item.patientName}</p>
                  <StatusBadge status={item.status} />
                </div>
                <p className="text-xs text-slate-500">{item.patientId} · {item.condition}</p>
                <p className="mt-1 text-xs text-slate-400">下次随访：{item.nextVisit}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          {showForm ? (
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-800">生成个性化随访问卷</h3>
              <div className="grid gap-3 md:grid-cols-2">
                <input value={form.patient_id} onChange={(e) => updateForm("patient_id", e.target.value)} placeholder="患者 ID" />
                <input value={form.patient_name} onChange={(e) => updateForm("patient_name", e.target.value)} placeholder="患者姓名（可选）" />
                <select value={form.condition} onChange={(e) => updateForm("condition", e.target.value)}>
                  {CONDITIONS.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
                <input type="date" value={form.last_visit} onChange={(e) => updateForm("last_visit", e.target.value)} />
              </div>

              <div className="mt-3 flex gap-2">
                <button onClick={predictRisk} disabled={!form.patient_id || riskLoading} className="btn-ghost">
                  {riskLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <TrendingUp className="h-4 w-4" />} 联邦风险预测
                </button>
                <button onClick={generate} disabled={!form.patient_id || loading} className="btn-primary">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} 生成问卷
                </button>
              </div>

              {riskResult && (
                <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 p-3">
                  <div className="mb-1 flex items-center gap-2"><Shield className="h-4 w-4 text-violet-700" /><p className="text-sm font-medium text-violet-800">联邦模型风险结果</p></div>
                  <p className="text-xs text-slate-600">风险等级：{riskResult.risk_level || "unknown"}</p>
                  <p className="text-xs text-slate-600">风险分值：{Math.round((riskResult.score || 0) * 100)} / 100</p>
                  <p className="mt-1 text-xs text-slate-700">{riskResult.recommendation}</p>
                </div>
              )}
            </div>
          ) : questionnaire ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">随访问卷</h3>
              <div className="report-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{questionnaire.followup_questionnaire || ""}</ReactMarkdown>
              </div>
            </div>
          ) : active ? (
            <div>
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-violet-700"><User className="h-5 w-5" /></div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">{active.patientName}</p>
                  <p className="text-xs text-slate-500">{active.patientId} · {active.condition}</p>
                </div>
                <div className="ml-auto"><StatusBadge status={active.status} /></div>
              </div>
              <button onClick={() => { setForm({ patient_id: active.patientId, patient_name: active.patientName, condition: active.condition, last_visit: "", key_metrics: {} }); setShowForm(true); }} className="btn-primary">
                <Send className="h-4 w-4" /> 为该患者生成问卷
              </button>
            </div>
          ) : (
            <div className="empty-state">
              <CalendarClock className="mb-3 h-10 w-10 text-violet-200" />
              <p className="text-sm">从左侧选择患者，或点击“新建随访”。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
