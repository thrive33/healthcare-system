import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckCircle, FileText, FolderUp, Loader2, Upload, X } from "lucide-react";
import { getUploadStatus, uploadClinicDocument } from "../api/health";

const ACCEPT_TYPES = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/gif": "GIF",
  "audio/mpeg": "MP3",
  "audio/wav": "WAV",
  "audio/mp4": "M4A",
};

const formatSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function UploadPage() {
  const [files, setFiles] = useState([]);
  const [patientId, setPatientId] = useState("P001");
  const [recordType, setRecordType] = useState("upload");
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [uploadStatus, setUploadStatus] = useState(null);

  const addFiles = (fileList) => {
    const valid = Array.from(fileList).filter((f) => ACCEPT_TYPES[f.type]);
    setFiles((prev) => {
      const exist = new Set(prev.map((f) => `${f.name}-${f.size}`));
      return [...prev, ...valid.filter((f) => !exist.has(`${f.name}-${f.size}`))];
    });
  };

  const removeFile = (index) => setFiles((prev) => prev.filter((_, i) => i !== index));

  const simulateProgress = () => {
    setProgress(0);
    const steps = [10, 35, 60, 85, 95];
    let i = 0;
    const timer = setInterval(() => {
      if (i >= steps.length) {
        clearInterval(timer);
        return;
      }
      setProgress(steps[i++]);
    }, 700);
    return () => clearInterval(timer);
  };

  const upload = async () => {
    if (!files.length || loading) return;
    setLoading(true);
    setResult(null);
    setUploadStatus(null);
    const stop = simulateProgress();

    try {
      const data = await uploadClinicDocument(files[0], patientId, recordType);
      setProgress(100);
      setResult({
        report: data?.message || "文件已上传，后台正在解析与入库。",
        filename: data?.filename,
        async: true,
      });
    } catch (err) {
      setResult({ error: err.message });
    } finally {
      stop();
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!result?.async || !result?.filename) return;
    let cancelled = false;
    let attempts = 0;

    const poll = async () => {
      attempts += 1;
      try {
        const data = await getUploadStatus(result.filename);
        if (cancelled) return;
        setUploadStatus(data);

        if (data.status === "completed") {
          setResult((prev) => ({ ...prev, report: data.text_preview || "解析完成，数据已入库。" }));
          return;
        }

        if (data.status === "failed") {
          setResult((prev) => ({ ...prev, error: data.error || "解析失败" }));
          return;
        }
      } catch {
        if (attempts >= 8 && !cancelled) {
          setResult((prev) => ({ ...prev, report: "后台仍在处理中，可稍后在档案检索中查看。" }));
          return;
        }
      }

      if (!cancelled && attempts < 8) setTimeout(poll, 3000);
    };

    const timer = setTimeout(poll, 2000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [result?.async, result?.filename]);

  const reportText = result?.report || (result?.error ? `错误：${result.error}` : null);

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <FolderUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">文档上传与解析</h1>
            <p className="page-subtitle">支持 PDF、图像与音频文件自动解析入库</p>
          </div>
        </div>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 lg:grid-cols-[360px,1fr]">
        <section className="panel fade-in delay-1 flex min-h-0 flex-col gap-3">
          <div
            className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${isDragging ? "border-blue-400 bg-blue-50" : "border-slate-300 bg-white"}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => document.getElementById("upload-file-input")?.click()}
          >
            <input id="upload-file-input" type="file" multiple className="hidden" accept=".pdf,.jpg,.jpeg,.png,.gif,.mp3,.wav,.m4a" onChange={(e) => addFiles(e.target.files)} />
            <Upload className="mx-auto mb-2 h-9 w-9 text-slate-400" />
            <p className="text-sm text-slate-700">拖拽文件到此处，或点击选择</p>
            <p className="mt-1 text-xs text-slate-400">支持 {Object.values(ACCEPT_TYPES).join(" / ")}</p>
          </div>

          {files.length > 0 && (
            <div className="section-card">
              <p className="mb-2 text-xs font-medium text-slate-500">待上传文件 ({files.length})</p>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {files.map((file, idx) => (
                  <div key={`${file.name}-${file.size}`} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <FileText className="h-4 w-4 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-slate-700">{file.name}</p>
                      <p className="text-xs text-slate-400">{formatSize(file.size)}</p>
                    </div>
                    <button onClick={() => removeFile(idx)} className="text-slate-400 hover:text-rose-500">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="section-card">
            <label className="field-label">患者 ID</label>
            <input value={patientId} onChange={(e) => setPatientId(e.target.value)} className="mb-2 w-full" />
            <label className="field-label">档案类型</label>
            <input value={recordType} onChange={(e) => setRecordType(e.target.value)} className="w-full" placeholder="如 upload / lab / imaging" />
          </div>

          {loading && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
              <div className="mb-1 flex items-center justify-between text-xs text-blue-700">
                <span>解析进度</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-blue-100">
                <div className="h-2 rounded-full bg-blue-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <button onClick={upload} disabled={!files.length || loading} className="btn-primary w-full disabled:cursor-not-allowed">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} 开始上传与解析
          </button>
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800">解析结果</h3>
            {result && !result.error && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <CheckCircle className="h-3.5 w-3.5" />
                {uploadStatus?.status === "completed" ? "解析完成" : "后台处理中"}
              </span>
            )}
          </div>

          {reportText ? (
            result?.error ? (
              <p className="text-sm text-rose-700">{reportText}</p>
            ) : (
              <div className="report-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{reportText}</ReactMarkdown>
              </div>
            )
          ) : (
            <div className="empty-state">
              <FolderUp className="mb-3 h-10 w-10 text-emerald-200" />
              <p className="text-sm">上传文档后将自动提取结构化医疗信息。</p>
              <p className="mt-1 text-xs text-slate-400">解析结果可直接用于后续问诊与检索。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
