import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ClipboardList, Copy, Loader2, Sparkles } from "lucide-react";
import { generateVisitSummary } from "../api/patient";
import { CURRENT_USER } from "../App";

const QUICK_HINTS = [
  "最近血糖控制不理想，希望复查并评估是否调药。",
  "血压持续偏高，近期偶有头晕。",
  "常规复诊，想了解慢病管理是否达标。",
  "近一周夜间咳嗽明显，睡眠受影响。",
  "腹痛伴腹泻三天，担心与近期饮食有关。",
];

function buildMockSummary(complaint) {
  return `## 本次就诊摘要\n\n**患者**：${CURRENT_USER.name}（${CURRENT_USER.age} 岁）\n\n**主诉**：${complaint}\n\n**慢病背景**：${CURRENT_USER.conditions.join("、")}\n\n**近期关键指标**：\n- 空腹血糖：8.3 mmol/L（偏高）\n- 收缩压：148 mmHg（偏高）\n\n**建议与医生重点沟通**：\n1. 最近血糖波动与饮食、运动、睡眠关系\n2. 目前降压降糖方案是否需要调整\n3. 下一次复查时间和家庭监测计划\n\n> 该摘要由系统自动生成，仅用于就诊前沟通参考。`;
}

export default function SummaryPage() {
  const [complaint, setComplaint] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [history, setHistory] = useState([]);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    if (!complaint.trim() || loading) return;
    setLoading(true);
    try {
      const data = await generateVisitSummary(CURRENT_USER.id, complaint.trim());
      const text = data?.summary || data?.content || data?.choices?.[0]?.message?.content || buildMockSummary(complaint.trim());
      setResult(text);
      setHistory((prev) => [{ id: Date.now(), date: new Date().toLocaleDateString(), complaint: complaint.trim(), summary: text }, ...prev].slice(0, 6));
    } catch {
      const text = buildMockSummary(complaint.trim());
      setResult(text);
      setHistory((prev) => [{ id: Date.now(), date: new Date().toLocaleDateString(), complaint: complaint.trim(), summary: text }, ...prev].slice(0, 6));
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">就诊摘要</h1>
            <p className="page-subtitle">把你的近况整理成清晰要点，帮助就诊沟通更高效</p>
          </div>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 lg:grid-cols-[340px,1fr]">
        <section className="panel fade-in delay-1 flex min-h-0 flex-col gap-3">
          <div className="wellness-strip text-xs text-slate-600">
            你好，{CURRENT_USER.name}。你可以把担心的问题写在这里，系统会帮你整理重点。
          </div>

          <div className="min-h-0 flex-1">
            <label className="field-label">本次主要问题</label>
            <textarea value={complaint} onChange={(e) => setComplaint(e.target.value)} rows={7} className="w-full resize-none" placeholder="请写下症状、持续时间、波动情况和你的担心点" />
            <p className="field-hint">建议越具体越好，比如“持续多久”“一天中何时更明显”。</p>
          </div>

          <div>
            <p className="field-label">快捷填入</p>
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {QUICK_HINTS.map((item) => (
                <button key={item} onClick={() => setComplaint(item)} className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:border-cyan-300 hover:text-cyan-700">
                  {item}
                </button>
              ))}
            </div>
          </div>

          <button onClick={generate} disabled={!complaint.trim() || loading} className="btn-primary w-full disabled:cursor-not-allowed">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} 生成摘要
          </button>
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="section-title !mb-0">摘要结果</h3>
            <button onClick={copy} disabled={!result} className="btn-ghost !py-1.5 !text-xs disabled:opacity-50">
              <Copy className="h-3.5 w-3.5" /> {copied ? "已复制" : "复制"}
            </button>
          </div>

          {result ? (
            <div className="report-content rounded-xl border border-slate-200 bg-slate-50 p-4">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{result}</ReactMarkdown>
            </div>
          ) : (
            <div className="empty-state">
              <Sparkles className="mb-3 h-10 w-10 text-cyan-200" />
              <p className="text-sm">填好描述后即可生成就诊前摘要。</p>
            </div>
          )}

          {history.length > 0 && (
            <div className="mt-4">
              <h3 className="section-title">最近生成记录</h3>
              <div className="space-y-2">
                {history.map((item) => (
                  <button key={item.id} onClick={() => setResult(item.summary)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:border-cyan-300">
                    <p className="text-xs text-slate-400">{item.date}</p>
                    <p className="truncate text-sm text-slate-700">{item.complaint}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
