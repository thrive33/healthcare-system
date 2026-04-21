import { useState } from "react";
import { CheckCircle, Database, FileText, Loader2, Plus, Search } from "lucide-react";
import { addRecord, searchRecords } from "../api/health";

const RECORD_TYPES = [
  { value: "outpatient", label: "门诊记录" },
  { value: "lab", label: "检验报告" },
  { value: "inpatient", label: "住院记录" },
  { value: "imaging", label: "影像报告" },
  { value: "medication", label: "用药记录" },
  { value: "surgery", label: "手术记录" },
  { value: "other", label: "其他" },
];

export default function RecordsPage() {
  const [activeTab, setActiveTab] = useState("search");
  const [addForm, setAddForm] = useState({
    patient_id: "P001",
    patient_name: "",
    record_type: "outpatient",
    content: "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [searchForm, setSearchForm] = useState({ patient_id: "", query: "" });
  const [isAdding, setIsAdding] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [addResult, setAddResult] = useState(null);
  const [searchResults, setSearchResults] = useState(null);

  const records = searchResults?.results || searchResults?.records || [];

  const handleAdd = async () => {
    if (!addForm.patient_id || !addForm.content || isAdding) return;
    setIsAdding(true);
    setAddResult(null);
    try {
      const data = await addRecord(addForm);
      setAddResult({ success: true, data });
      setAddForm((prev) => ({ ...prev, content: "" }));
    } catch (err) {
      setAddResult({ success: false, error: err.message });
    } finally {
      setIsAdding(false);
    }
  };

  const handleSearch = async () => {
    if (!searchForm.query && !searchForm.patient_id) return;
    setIsSearching(true);
    try {
      const data = await searchRecords(searchForm.patient_id, searchForm.query);
      setSearchResults(data);
    } catch (err) {
      setSearchResults({ error: err.message });
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">档案管理</h1>
            <p className="page-subtitle">档案录入与语义检索一体化工作区</p>
          </div>
        </div>
      </header>

      <div className="flex h-[calc(100%-5.5rem)] flex-col gap-3">
        <div className="fade-in delay-1 flex rounded-xl border border-slate-200 bg-white p-1">
          <button onClick={() => setActiveTab("search")} className={`flex-1 rounded-lg py-2 text-sm font-medium ${activeTab === "search" ? "bg-slate-900 text-white" : "text-slate-600"}`}>
            <Search className="mr-1 inline h-4 w-4" /> 搜索档案
          </button>
          <button onClick={() => setActiveTab("add")} className={`flex-1 rounded-lg py-2 text-sm font-medium ${activeTab === "add" ? "bg-slate-900 text-white" : "text-slate-600"}`}>
            <Plus className="mr-1 inline h-4 w-4" /> 录入档案
          </button>
        </div>

        {activeTab === "search" ? (
          <section className="fade-in delay-2 card min-h-0 flex-1 overflow-y-auto">
            <div className="mb-3 grid gap-3 md:grid-cols-[180px,1fr,auto]">
              <input value={searchForm.patient_id} onChange={(e) => setSearchForm((prev) => ({ ...prev, patient_id: e.target.value }))} placeholder="患者 ID（可选）" />
              <input value={searchForm.query} onChange={(e) => setSearchForm((prev) => ({ ...prev, query: e.target.value }))} placeholder="输入症状、诊断或药物名称" onKeyDown={(e) => e.key === "Enter" && handleSearch()} />
              <button onClick={handleSearch} disabled={isSearching} className="btn-primary">
                {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} 搜索
              </button>
            </div>

            {searchResults?.error ? (
              <p className="text-sm text-rose-700">搜索失败：{searchResults.error}</p>
            ) : records.length > 0 ? (
              <div className="space-y-2">
                {records.map((record, idx) => (
                  <div key={record.id || idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                      <span className="badge badge-info">{RECORD_TYPES.find((t) => t.value === record.record_type)?.label || record.record_type || "记录"}</span>
                      <span>{record.patient_id || record.id}</span>
                      {record.date && <span>{record.date}</span>}
                      {record.score != null && <span className="ml-auto text-blue-700">相关度 {Math.round(record.score * 100)}%</span>}
                    </div>
                    <p className="text-sm text-slate-700">{record.content || record.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <FileText className="mb-2 h-10 w-10 text-slate-300" />
                <p className="text-sm">输入检索条件后可查看匹配档案。</p>
              </div>
            )}
          </section>
        ) : (
          <section className="fade-in delay-2 card min-h-0 flex-1 overflow-y-auto">
            <div className="grid gap-3 md:grid-cols-2">
              <input value={addForm.patient_id} onChange={(e) => setAddForm((prev) => ({ ...prev, patient_id: e.target.value }))} placeholder="患者 ID（必填）" />
              <input value={addForm.patient_name} onChange={(e) => setAddForm((prev) => ({ ...prev, patient_name: e.target.value }))} placeholder="患者姓名（可选）" />
              <select value={addForm.record_type} onChange={(e) => setAddForm((prev) => ({ ...prev, record_type: e.target.value }))}>
                {RECORD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input type="date" value={addForm.date} onChange={(e) => setAddForm((prev) => ({ ...prev, date: e.target.value }))} />
            </div>

            <textarea value={addForm.content} onChange={(e) => setAddForm((prev) => ({ ...prev, content: e.target.value }))} rows={10} className="mt-3 w-full resize-none" placeholder="请输入档案详细内容，如主诉、查体、诊断、治疗计划" />

            {addResult && (
              <div className={`mt-3 rounded-xl border px-3 py-2 text-sm ${addResult.success ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                {addResult.success ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle className="h-4 w-4" /> 档案已录入并完成向量化。
                  </span>
                ) : (
                  `录入失败：${addResult.error}`
                )}
              </div>
            )}

            <button onClick={handleAdd} disabled={!addForm.patient_id || !addForm.content || isAdding} className="btn-primary mt-3 w-full disabled:cursor-not-allowed">
              {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 保存档案
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
