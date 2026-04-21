import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Loader2,
  Search,
  Sparkles,
  Stethoscope,
  User,
} from "lucide-react";
import { http } from "../api/health";

const COMMON_COMPLAINTS = [
  "头痛 3 天，伴恶心",
  "胸闷心悸，活动后加重",
  "血糖控制不佳，空腹血糖偏高",
  "血压升高并头晕目眩",
  "咳嗽两周，夜间加重",
  "腹痛伴腹泻 2 天",
  "双下肢水肿与乏力",
  "发热 3 天，体温 38.5°C",
];

async function fetchAssist(patientId, chiefComplaint) {
  const { data } = await http.post("/clinic/assist", {
    patient_id: patientId,
    chief_complaint: chiefComplaint,
    uploaded_files: [],
  });
  return data;
}

export default function AssistPage() {
  const [patientId, setPatientId] = useState("P001");
  const [complaint, setComplaint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const submit = async () => {
    if (!complaint.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await fetchAssist(patientId, complaint);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  };

  const warnings = result?.drug_interactions || [];

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">接诊辅助</h1>
            <p className="page-subtitle">相似病例检索与接诊路径建议</p>
          </div>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 xl:grid-cols-[340px,240px,1fr]">
        <section className="panel fade-in delay-1 flex min-h-0 flex-col gap-3">
          <div className="section-card">
            <label className="field-label">患者上下文</label>
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-slate-400" />
              <input
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full"
                placeholder="如 P001"
              />
            </div>
          </div>

          <div className="section-card min-h-0 flex-1">
            <label className="field-label">主诉描述</label>
            <textarea
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              rows={8}
              className="h-48 w-full resize-none"
              placeholder="请输入主诉、持续时间、伴随症状和既往病史"
            />
            <p className="field-hint">描述越完整，建议越具有临床参考价值。</p>
          </div>

          <button
            onClick={submit}
            disabled={!complaint.trim() || loading}
            className="btn-primary w-full disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}{" "}
            生成接诊建议
          </button>
        </section>

        <section className="panel fade-in delay-2 min-h-0 overflow-y-auto">
          <h3 className="section-title">快捷模板</h3>
          <div className="space-y-2">
            {COMMON_COMPLAINTS.map((item) => (
              <button
                key={item}
                onClick={() => setComplaint(item)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-600 hover:border-teal-300 hover:text-teal-700"
              >
                {item}
              </button>
            ))}
          </div>

          <div className="mt-3 section-card">
            <p className="text-xs font-semibold text-slate-700">状态提示</p>
            <p className="mt-1 text-xs text-slate-500">
              {loading
                ? "系统正在执行病例匹配与风险推理。"
                : result
                  ? "接诊建议已生成，可右侧查看。"
                  : "待输入病例信息。"}
            </p>
          </div>
        </section>

        <section className="card fade-in delay-3 min-h-0 overflow-y-auto">
          {error && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              请求失败：{error}
            </div>
          )}

          {warnings.length > 0 && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="mb-1 flex items-center gap-2 text-sm font-medium text-amber-700">
                <AlertTriangle className="h-4 w-4" />
                药物相互作用提醒
              </div>
              <ul className="space-y-1 text-xs text-amber-700">
                {warnings.map((item, index) => (
                  <li key={index}>
                    {typeof item === "string"
                      ? item
                      : `${item.drug1} + ${item.drug2}: ${item.warning || "请谨慎评估"}`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result?.mode === "quick" && (
            <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-700">
              {result?.message || "当前为快速模式结果，建议稍后重试深度分析。"}
            </div>
          )}

          {result ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                结构化接诊报告
              </h3>
              <div className="report-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {result.analysis_report || result.report || "暂无报告内容"}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <Sparkles className="mb-3 h-10 w-10 text-teal-200" />
              <p className="text-sm">录入主诉后，系统将生成结构化接诊建议。</p>
              <p className="mt-1 text-xs text-slate-400">
                包含症状分层、风险提示和下一步检查方向。
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
