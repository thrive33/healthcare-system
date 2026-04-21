import { useState } from "react";
import { FileText, Loader2, Search, Upload } from "lucide-react";
import { searchMyRecords, uploadRecord } from "../api/patient";
import { CURRENT_USER } from "../App";

const RECORDS = [
  { id: "r1", record_type: "lab", date: "2026-03-01", content: "空腹血糖 8.3 mmol/L，糖化血红蛋白 8.1%，总胆固醇 5.8 mmol/L。" },
  { id: "r2", record_type: "outpatient", date: "2026-02-15", content: "慢病复诊，建议继续监测血压和血糖，强化用药依从性。" },
  { id: "r3", record_type: "imaging", date: "2026-01-10", content: "腹部超声未见明显器质性异常。" },
  { id: "r4", record_type: "medication", date: "2026-02-15", content: "处方：二甲双胍、氨氯地平、阿司匹林。" },
];

const TYPE_MAP = {
  outpatient: { label: "门诊", cls: "badge-info" },
  lab: { label: "检验", cls: "badge-info" },
  inpatient: { label: "住院", cls: "badge-danger" },
  imaging: { label: "影像", cls: "badge-warning" },
  medication: { label: "用药", cls: "badge-success" },
  other: { label: "其他", cls: "badge-info" },
};

export default function RecordsPage() {
  const [tab, setTab] = useState("list");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null);
  const [file, setFile] = useState(null);
  const [uploadQuery, setUploadQuery] = useState("解析文档并提取关键健康指标");
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);

  const display = results?.results || results?.records || RECORDS;

  const search = async () => {
    if (!query.trim() || searching) return;
    setSearching(true);
    try {
      const data = await searchMyRecords(CURRENT_USER.id, query.trim());
      setResults(data);
    } catch {
      setResults({ results: RECORDS.filter((item) => item.content.includes(query.trim())) });
    } finally {
      setSearching(false);
    }
  };

  const upload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    setUploadResult(null);
    try {
      const data = await uploadRecord(file, CURRENT_USER.id, uploadQuery);
      setUploadResult({ success: true, text: data?.message || "文件已上传并进入解析队列。" });
    } catch (err) {
      setUploadResult({ success: false, text: err.message });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">我的档案</h1>
            <p className="page-subtitle">统一查看、检索和上传你的健康记录</p>
          </div>
        </div>
      </header>

      <div className="flex h-[calc(100%-5.5rem)] flex-col gap-3">
        <section className="fade-in delay-1 flex rounded-xl border border-slate-200 bg-white p-1">
          <button onClick={() => setTab("list")} className={`flex-1 rounded-lg py-2 text-sm font-medium ${tab === "list" ? "bg-slate-900 text-white" : "text-slate-600"}`}>全部档案</button>
          <button onClick={() => setTab("search")} className={`flex-1 rounded-lg py-2 text-sm font-medium ${tab === "search" ? "bg-slate-900 text-white" : "text-slate-600"}`}>语义搜索</button>
          <button onClick={() => setTab("upload")} className={`flex-1 rounded-lg py-2 text-sm font-medium ${tab === "upload" ? "bg-slate-900 text-white" : "text-slate-600"}`}>上传文档</button>
        </section>

        {tab === "list" && (
          <section className="fade-in delay-2 card min-h-0 flex-1 overflow-y-auto">
            <p className="mb-2 text-xs text-slate-500">共 {RECORDS.length} 条记录</p>
            <div className="space-y-2">
              {RECORDS.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className={`badge ${(TYPE_MAP[item.record_type] || TYPE_MAP.other).cls}`}>{(TYPE_MAP[item.record_type] || TYPE_MAP.other).label}</span>
                    <span>{item.date}</span>
                  </div>
                  <p className="text-sm text-slate-700">{item.content}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "search" && (
          <section className="fade-in delay-2 card min-h-0 flex-1 overflow-y-auto">
            <div className="mb-3 flex gap-2">
              <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} className="flex-1" placeholder="例如：最近血糖偏高的记录" />
              <button onClick={search} disabled={!query.trim() || searching} className="btn-primary disabled:cursor-not-allowed">
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} 搜索
              </button>
            </div>

            {results ? (
              <div className="space-y-2">
                {display.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                      <span className={`badge ${(TYPE_MAP[item.record_type] || TYPE_MAP.other).cls}`}>{(TYPE_MAP[item.record_type] || TYPE_MAP.other).label}</span>
                      <span>{item.date}</span>
                    </div>
                    <p className="text-sm text-slate-700">{item.content}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <Search className="mb-3 h-10 w-10 text-cyan-200" />
                <p className="text-sm">输入一句自然语言即可查找相关档案。</p>
              </div>
            )}
          </section>
        )}

        {tab === "upload" && (
          <section className="fade-in delay-2 card">
            <div className="rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-cyan-400">
              <input id="patient-upload" type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <button className="btn-ghost" onClick={() => document.getElementById("patient-upload")?.click()}>
                <Upload className="h-4 w-4" /> 选择文件
              </button>
              <p className="mt-2 text-xs text-slate-500">支持 PDF / JPG / PNG</p>
              {file && <p className="mt-1 text-sm text-cyan-700">{file.name}</p>}
            </div>

            <div className="mt-3">
              <label className="field-label">解析指令（可选）</label>
              <input value={uploadQuery} onChange={(e) => setUploadQuery(e.target.value)} />
            </div>

            <button onClick={upload} disabled={!file || uploading} className="btn-primary mt-3 w-full disabled:cursor-not-allowed">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} 上传并解析
            </button>

            {uploadResult && (
              <div className={`mt-3 rounded-xl border px-3 py-2 text-sm ${uploadResult.success ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                {uploadResult.text}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
