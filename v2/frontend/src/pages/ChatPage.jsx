import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  FileCheck2,
  Loader2,
  Microscope,
  Pill,
  Play,
  Square,
  Stethoscope,
  UserRound,
} from "lucide-react";
import clsx from "clsx";
import { chatQuery, chatQueryStream, downloadReport } from "../api/health";

const COMPLAINT_TEMPLATES = [
  "血糖近两周波动增大，晨起空腹偏高，请评估调药方向。",
  "高血压患者近期头晕乏力，家庭血压记录显示波动明显。",
  "多病共管患者出现夜间咳嗽，请综合评估潜在风险。",
  "老年慢病患者近期食欲下降并体重减轻，请评估诱因。",
];

function extractWarnings(text) {
  const patterns = [/⚠️[^\n]*/g, /【警告】[^\n]*/g, /药物相互作用[:：]?[^\n]*/g, /注意事项[:：]?[^\n]*/g];
  const found = patterns.flatMap((pattern) => text.match(pattern) || []);
  return [...new Set(found)].slice(0, 6);
}

function extractPdfFilename(text) {
  const match = text.match(/([a-zA-Z0-9_\-]+\.pdf)/i);
  return match ? match[1] : null;
}

function pickByKeywords(text, keywords, fallback) {
  const lines = text
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const matched = lines.filter((line) => keywords.some((key) => line.includes(key)));
  return matched.length ? matched.slice(0, 5) : fallback;
}

function buildStructuredResult(text, warnings) {
  if (!text) {
    return {
      summary: "",
      riskTags: [],
      medicationWarnings: warnings,
      suggestions: [],
      followup: [],
      evidence: [],
    };
  }

  const cleanText = text.replace(/[#>*`]/g, "").trim();
  const summary = cleanText.slice(0, 150) || "暂无摘要";

  const riskTags = [
    ...new Set(
      pickByKeywords(text, ["高风险", "中风险", "低风险", "风险", "预警"], ["待人工复核"])
        .map((item) => item.replace(/^[\-\d.\s]+/, ""))
        .slice(0, 3),
    ),
  ];

  const suggestions = pickByKeywords(text, ["建议", "处置", "方案", "治疗"], ["请结合临床经验进行最终决策。"]);
  const followup = pickByKeywords(text, ["随访", "复诊", "复查", "观察"], ["建议 1-2 周内安排复评并更新关键指标。"]);
  const evidence = pickByKeywords(text, ["依据", "来源", "指南", "证据", "文献"], ["结论来自模型推理与患者历史档案。"]);

  return {
    summary,
    riskTags,
    medicationWarnings: warnings,
    suggestions,
    followup,
    evidence,
  };
}

function StatusStep({ title, desc, done, active }) {
  return (
    <div className="flex items-start gap-2">
      <div className={clsx("mt-0.5 h-2.5 w-2.5 rounded-full", done ? "bg-emerald-500" : active ? "bg-blue-500 animate-pulse" : "bg-slate-300")} />
      <div>
        <p className={clsx("text-xs font-medium", done || active ? "text-slate-800" : "text-slate-500")}>{title}</p>
        <p className="text-xs text-slate-400">{desc}</p>
      </div>
    </div>
  );
}

function CollapsibleBlock({ title, icon: Icon, items, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button className="flex w-full items-center justify-between px-3 py-2.5 text-left" onClick={() => setOpen((v) => !v)}>
        <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
          <Icon className="h-4 w-4 text-blue-600" />
          {title}
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>
      {open && (
        <div className="space-y-1 border-t border-slate-100 px-3 py-3">
          {items.map((item, idx) => (
            <p key={`${item}-${idx}`} className="text-xs leading-relaxed text-slate-600">
              {item}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  const [query, setQuery] = useState("");
  const [patientId, setPatientId] = useState("P001");
  const [useStream, setUseStream] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [output, setOutput] = useState("");
  const [reportFile, setReportFile] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [history, setHistory] = useState([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const abortRef = useRef(null);
  const outputRef = useRef(null);

  useEffect(() => {
    if (!outputRef.current) return;
    outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [output]);

  const structured = useMemo(() => buildStructuredResult(output, warnings), [output, warnings]);

  const submit = async () => {
    if (!query.trim() || isLoading) return;

    const currentQuery = query.trim();
    setOutput("");
    setWarnings([]);
    setReportFile(null);
    setIsLoading(true);

    if (useStream) {
      let acc = "";
      const abort = chatQueryStream(
        currentQuery,
        patientId,
        (chunk) => {
          acc += chunk;
          setOutput(acc);
        },
        (fullText) => {
          const extractedWarnings = extractWarnings(fullText);
          setWarnings(extractedWarnings);
          const pdf = extractPdfFilename(fullText);
          if (pdf) setReportFile(pdf);
          setHistory((prev) => [{ query: currentQuery, patientId }, ...prev].slice(0, 8));
          setLastUpdatedAt(new Date());
          setIsLoading(false);
          abortRef.current = null;
        },
        (err) => {
          if (err.message !== "AbortError") {
            setOutput((prev) => `${prev}\n\n[连接中断，请重试]`);
          }
          setIsLoading(false);
          abortRef.current = null;
        },
      );
      abortRef.current = abort;
      return;
    }

    try {
      const data = await chatQuery(currentQuery, patientId);
      const text = data?.choices?.[0]?.message?.content || JSON.stringify(data, null, 2);
      setOutput(text);
      setWarnings(extractWarnings(text));
      const pdf = extractPdfFilename(text);
      if (pdf) setReportFile(pdf);
      setHistory((prev) => [{ query: currentQuery, patientId }, ...prev].slice(0, 8));
      setLastUpdatedAt(new Date());
    } catch (err) {
      setOutput(`请求失败: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const stop = () => {
    abortRef.current?.();
    abortRef.current = null;
    setIsLoading(false);
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">智能诊疗辅助工作台</h1>
            <p className="page-subtitle">病例结构化录入 · 临床风险识别 · 决策建议生成</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`badge ${isLoading ? "badge-warning" : output ? "badge-success" : "badge-info"}`}>{isLoading ? "分析中" : output ? "已完成" : "待输入"}</span>
          <span className="hidden text-xs text-slate-500 sm:inline">{lastUpdatedAt ? `最近更新 ${lastUpdatedAt.toLocaleTimeString("zh-CN")}` : "暂无分析记录"}</span>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 xl:grid-cols-[340px,260px,1fr]">
        <section className="panel fade-in delay-1 flex min-h-0 flex-col gap-3">
          <div className="section-card">
            <label className="field-label inline-flex items-center gap-1">
              <UserRound className="h-3.5 w-3.5" /> 病例上下文
            </label>
            <input value={patientId} onChange={(e) => setPatientId(e.target.value)} placeholder="请输入患者 ID（如 P001）" className="w-full" />
            {history.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...new Set(history.map((item) => item.patientId))].slice(0, 5).map((id) => (
                  <button key={id} onClick={() => setPatientId(id)} className="rounded-full border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs text-slate-600 hover:border-blue-300 hover:text-blue-700">
                    {id}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="section-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-700">流式输出</p>
                <p className="text-xs text-slate-400">边分析边展示，适合快速判读过程</p>
              </div>
              <button onClick={() => setUseStream((v) => !v)} className={clsx("relative h-6 w-11 rounded-full transition-colors", useStream ? "bg-blue-500" : "bg-slate-300")} aria-label="切换流式输出">
                <span className={clsx("absolute top-1 h-4 w-4 rounded-full bg-white transition-transform", useStream ? "translate-x-6" : "translate-x-1")} />
              </button>
            </div>
          </div>

          <div className="section-card min-h-0 flex-1">
            <label className="field-label">症状与问题录入</label>
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && submit()}
              className="min-h-[180px] w-full resize-none"
              placeholder="请结构化输入主诉、病史、用药、检查指标和当前疑问"
            />
            <p className="field-hint">快捷键：Ctrl / Command + Enter 提交分析</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {COMPLAINT_TEMPLATES.map((item) => (
                <button key={item} onClick={() => setQuery(item)} className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:border-blue-300 hover:text-blue-700">
                  模板
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <button onClick={stop} className="btn-danger w-full">
              <Square className="h-4 w-4" /> 停止分析
            </button>
          ) : (
            <button onClick={submit} disabled={!query.trim()} className="btn-primary w-full disabled:cursor-not-allowed">
              <Play className="h-4 w-4" /> 开始分析
            </button>
          )}
        </section>

        <section className="panel fade-in delay-2 min-h-0 overflow-y-auto">
          <h3 className="section-title">分析流程状态</h3>
          <div className="section-card space-y-2">
            <StatusStep title="病例上下文校验" desc="患者信息与输入结构完整性检查" done={!!query.trim()} active={isLoading} />
            <StatusStep title="临床知识检索" desc="病史、指南、药品与并发风险匹配" done={!!output && !isLoading} active={isLoading} />
            <StatusStep title="风险与交互评估" desc="识别异常指标和药物相互作用" done={warnings.length > 0 || (!!output && !isLoading)} active={isLoading} />
            <StatusStep title="结构化结论生成" desc="输出摘要、建议与随访计划" done={!!output && !isLoading} active={isLoading} />
          </div>

          <div className="mt-3 section-card">
            <h4 className="mb-2 text-xs font-semibold text-slate-700">关键提醒</h4>
            {warnings.length > 0 ? (
              <div className="space-y-1">
                {warnings.slice(0, 4).map((item, idx) => (
                  <p key={`${item}-${idx}`} className="text-xs text-amber-700">
                    {item}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">当前未检测到显著风险提示。</p>
            )}
          </div>

          <div className="mt-3 section-card">
            <h4 className="mb-2 text-xs font-semibold text-slate-700">最近查询</h4>
            {history.length > 0 ? (
              <div className="max-h-32 space-y-1 overflow-y-auto">
                {history.map((item, index) => (
                  <button
                    key={`${item.query}-${index}`}
                    onClick={() => {
                      setPatientId(item.patientId);
                      setQuery(item.query);
                    }}
                    className="w-full truncate rounded-lg px-2 py-1 text-left text-xs text-slate-600 hover:bg-slate-100"
                    title={item.query}
                  >
                    [{item.patientId}] {item.query}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">暂无历史查询。</p>
            )}
          </div>
        </section>

        <section className="card fade-in delay-3 flex min-h-0 flex-col">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">结构化诊疗结论</h3>
              <p className="text-xs text-slate-500">用于门诊决策辅助，建议结合临床判断最终确认</p>
            </div>
            {reportFile && (
              <button onClick={() => downloadReport(reportFile)} className="btn-ghost !py-1.5 !text-xs">
                <Download className="h-3.5 w-3.5" /> 下载报告
              </button>
            )}
          </div>

          <div ref={outputRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {!output && !isLoading && (
              <div className="empty-state">
                <ClipboardList className="mb-3 h-10 w-10 text-blue-200" />
                <p className="text-sm">完成病例录入后，系统将输出结构化医疗分析结论。</p>
                <p className="mt-1 text-xs text-slate-400">包含健康概况、风险提示、诊疗建议、随访计划和证据来源。</p>
              </div>
            )}

            {isLoading && (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((item) => (
                  <div key={item} className="animate-pulse rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 h-3 w-40 rounded bg-slate-200" />
                    <div className="h-2.5 w-full rounded bg-slate-200" />
                    <div className="mt-1 h-2.5 w-5/6 rounded bg-slate-200" />
                  </div>
                ))}
                <p className="inline-flex items-center gap-1 text-xs text-blue-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  正在执行临床知识检索与风险评估...
                </p>
              </div>
            )}

            {output && (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-1 text-xs font-semibold text-slate-700">健康概况摘要</p>
                  <p className="text-xs leading-relaxed text-slate-600">{structured.summary}</p>
                </div>

                <div className="section-card">
                  <p className="mb-2 text-xs font-semibold text-slate-700">风险提示标签</p>
                  <div className="flex flex-wrap gap-1.5">
                    {structured.riskTags.map((tag, idx) => (
                      <span key={`${tag}-${idx}`} className="badge badge-warning">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <CollapsibleBlock title="药物相互作用预警" icon={Pill} items={structured.medicationWarnings.length ? structured.medicationWarnings : ["当前输出未检测到药物相互作用提示。"]} />
                <CollapsibleBlock title="诊疗建议卡片" icon={Stethoscope} items={structured.suggestions} />
                <CollapsibleBlock title="推荐随访计划" icon={FileCheck2} items={structured.followup} />
                <CollapsibleBlock title="引用依据 / 数据来源" icon={Microscope} items={structured.evidence} defaultOpen={false} />

                <details className="rounded-xl border border-slate-200 bg-white">
                  <summary className="cursor-pointer px-3 py-2.5 text-xs font-medium text-slate-700">查看完整原始分析报告</summary>
                  <div className="border-t border-slate-100 px-3 py-3">
                    <div className="report-content">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
                    </div>
                  </div>
                </details>
              </>
            )}
          </div>

          {warnings.length > 0 && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              <span className="inline-flex items-center gap-1 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" />
                检测到 {warnings.length} 条安全提醒，建议重点复核药物相关结论。
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
