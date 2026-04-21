import { useState } from "react";
import { Activity, CalendarDays, FileText, Search, User } from "lucide-react";
import { searchRecords } from "../api/health";

const TYPE_CONFIG = {
  outpatient: { label: "门诊", cls: "badge-info" },
  lab: { label: "检验", cls: "badge-info" },
  inpatient: { label: "住院", cls: "badge-warning" },
  imaging: { label: "影像", cls: "badge-warning" },
  medication: { label: "用药", cls: "badge-success" },
  surgery: { label: "手术", cls: "badge-danger" },
  upload: { label: "上传", cls: "badge-info" },
  other: { label: "其他", cls: "badge-info" },
};

function TimelineItem({ record }) {
  const type = record.record_type || record.metadata?.record_type || "other";
  const date = record.date || record.metadata?.date || "未知日期";
  const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.other;
  return (
    <div className="relative pl-8">
      <span className="absolute left-0 top-1.5 h-3 w-3 rounded-full bg-blue-500" />
      <div className="absolute left-[5px] top-5 h-full w-px bg-slate-200" />
      <div className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
          <span className={`badge ${cfg.cls}`}>{cfg.label}</span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3 w-3" /> {date}
          </span>
          {record.score != null && <span className="ml-auto text-blue-700">相关度 {Math.round(record.score * 100)}%</span>}
        </div>
        <p className="text-sm leading-relaxed text-slate-700">{record.content || record.text || "暂无内容"}</p>
      </div>
    </div>
  );
}

export default function PatientDetailPage() {
  const [patientId, setPatientId] = useState("P001");
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const search = async () => {
    if (!patientId.trim() || loading) return;
    setLoading(true);
    setHasSearched(true);
    try {
      const data = await searchRecords(patientId, query || patientId, 20);
      setRecords(data?.results || data?.records || []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  const stats = records.reduce((acc, item) => {
    const type = item.record_type || item.metadata?.record_type || "other";
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <User className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">患者档案</h1>
            <p className="page-subtitle">纵览患者历史记录与关键时间节点</p>
          </div>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-3">
        <section className="card fade-in delay-1">
          <div className="grid gap-3 md:grid-cols-[180px,1fr,auto]">
            <input value={patientId} onChange={(e) => setPatientId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="患者 ID，如 P001" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="关键词过滤（可选）" />
            <button onClick={search} disabled={loading} className="btn-primary">
              {loading ? <Activity className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} 查询
            </button>
          </div>
          {records.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="badge badge-info">总计 {records.length} 条记录</span>
              {Object.entries(stats).map(([key, count]) => (
                <span key={key} className="badge badge-info">
                  {(TYPE_CONFIG[key] || TYPE_CONFIG.other).label} {count}
                </span>
              ))}
            </div>
          )}
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          {loading ? (
            <div className="flex h-48 items-center justify-center text-slate-500">
              <Activity className="mr-2 h-5 w-5 animate-spin" /> 加载中...
            </div>
          ) : records.length > 0 ? (
            <div className="pt-1">{records.map((item, index) => <TimelineItem key={item.id || index} record={item} />)}</div>
          ) : hasSearched ? (
            <div className="empty-state">
              <FileText className="mb-2 h-10 w-10 text-slate-300" />
              <p className="text-sm">未找到相关档案记录。</p>
            </div>
          ) : (
            <div className="empty-state">
              <User className="mb-2 h-10 w-10 text-indigo-200" />
              <p className="text-sm">输入患者 ID 查看完整健康时间线。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
