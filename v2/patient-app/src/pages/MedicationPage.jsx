import { useMemo, useState } from "react";
import { AlertTriangle, Bell, CheckCircle, Clock, Pill, Plus, X } from "lucide-react";

const INITIAL_MEDS = [
  { id: 1, name: "二甲双胍", dose: "500mg", freq: "bid", times: ["08:00", "20:00"], purpose: "控制血糖", interactions: [], taken: { "08:00": true, "20:00": false } },
  { id: 2, name: "氨氯地平", dose: "5mg", freq: "qd", times: ["08:00"], purpose: "控制血压", interactions: [], taken: { "08:00": true } },
  { id: 3, name: "阿司匹林", dose: "100mg", freq: "qd", times: ["08:00"], purpose: "抗血小板", interactions: ["与华法林合用可能增加出血风险"], taken: { "08:00": false } },
];

const FREQ_OPTIONS = [
  { value: "qd", label: "每日一次" },
  { value: "bid", label: "每日两次" },
  { value: "tid", label: "每日三次" },
  { value: "prn", label: "按需服用" },
];

const TIME_PRESETS = ["06:00", "08:00", "12:00", "18:00", "20:00", "22:00"];

export default function MedicationPage() {
  const [meds, setMeds] = useState(INITIAL_MEDS);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", dose: "", freq: "qd", times: ["08:00"], purpose: "" });

  const totalDoses = useMemo(() => meds.reduce((sum, item) => sum + item.times.length, 0), [meds]);
  const takenDoses = useMemo(() => meds.reduce((sum, item) => sum + Object.values(item.taken).filter(Boolean).length, 0), [meds]);
  const interactions = useMemo(() => meds.flatMap((item) => item.interactions), [meds]);

  const nowHour = new Date().getHours();
  const nextDose = useMemo(() => {
    const upcoming = [];
    meds.forEach((item) => {
      item.times.forEach((time) => {
        const [h] = time.split(":").map(Number);
        if (h > nowHour && !item.taken[time]) upcoming.push({ time, name: item.name, dose: item.dose });
      });
    });
    return upcoming.sort((a, b) => a.time.localeCompare(b.time))[0] || null;
  }, [meds, nowHour]);

  const toggleTaken = (id, time) => {
    setMeds((prev) => prev.map((item) => (item.id === id ? { ...item, taken: { ...item.taken, [time]: !item.taken[time] } } : item)));
  };

  const addMedication = () => {
    if (!form.name || !form.dose) return;
    setMeds((prev) => [
      ...prev,
      {
        id: Date.now(),
        ...form,
        interactions: [],
        taken: Object.fromEntries(form.times.map((time) => [time, false])),
      },
    ]);
    setForm({ name: "", dose: "", freq: "qd", times: ["08:00"], purpose: "" });
    setShowAdd(false);
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">用药提醒</h1>
            <p className="page-subtitle">按时服药、轻松打卡，让治疗更有节奏感</p>
          </div>
        </div>
        <button onClick={() => setShowAdd((v) => !v)} className="btn-primary">
          <Plus className="h-4 w-4" /> 添加药物
        </button>
      </header>

      <div className="grid gap-4">
        <section className="fade-in delay-1 grid gap-3 md:grid-cols-3">
          <div className="card text-center">
            <p className="text-2xl font-semibold text-cyan-700">{takenDoses}/{totalDoses}</p>
            <p className="text-xs text-slate-500">今日已服 / 应服</p>
          </div>
          <div className="card text-center">
            <p className="text-lg font-semibold text-slate-900">{nextDose ? nextDose.time : "已完成"}</p>
            <p className="text-xs text-slate-500">{nextDose ? `${nextDose.name} ${nextDose.dose}` : "今天服药任务已完成"}</p>
          </div>
          <div className={`card text-center ${interactions.length ? "border-rose-200 bg-rose-50" : ""}`}>
            <p className={`text-2xl font-semibold ${interactions.length ? "text-rose-700" : "text-emerald-700"}`}>{interactions.length}</p>
            <p className="text-xs text-slate-500">相互作用提醒</p>
          </div>
        </section>

        {interactions.length > 0 && (
          <section className="fade-in delay-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
            <div className="mb-1 flex items-center gap-2 text-sm font-medium text-rose-700">
              <AlertTriangle className="h-4 w-4" /> 注意事项
            </div>
            <ul className="space-y-1 text-xs text-rose-700">
              {interactions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {showAdd && (
          <section className="fade-in delay-2 card">
            <h3 className="section-title">添加新药物</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="药物名称" />
              <input value={form.dose} onChange={(e) => setForm((prev) => ({ ...prev, dose: e.target.value }))} placeholder="剂量，如 5mg" />
              <select value={form.freq} onChange={(e) => setForm((prev) => ({ ...prev, freq: e.target.value }))}>
                {FREQ_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
              <input value={form.purpose} onChange={(e) => setForm((prev) => ({ ...prev, purpose: e.target.value }))} placeholder="用途，如控制血压" />
            </div>

            <p className="field-label mt-3">提醒时间</p>
            <div className="flex flex-wrap gap-1.5">
              {TIME_PRESETS.map((time) => {
                const active = form.times.includes(time);
                return (
                  <button key={time} onClick={() => setForm((prev) => ({ ...prev, times: active ? prev.times.filter((x) => x !== time) : [...prev.times, time] }))} className={`rounded-full border px-2.5 py-1 text-xs ${active ? "border-cyan-500 bg-cyan-500 text-white" : "border-slate-300 bg-white text-slate-600"}`}>
                    {time}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2">
              <button onClick={addMedication} disabled={!form.name || !form.dose} className="btn-primary disabled:cursor-not-allowed">保存</button>
              <button onClick={() => setShowAdd(false)} className="btn-ghost">取消</button>
            </div>
          </section>
        )}

        <section className="fade-in delay-3 space-y-2">
          {meds.map((item) => (
            <div key={item.id} className="card">
              <div className="mb-2 flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Pill className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.name} · {item.dose}</p>
                    <p className="text-xs text-slate-500">{FREQ_OPTIONS.find((x) => x.value === item.freq)?.label || item.freq} · {item.purpose || "未填写用途"}</p>
                  </div>
                </div>
                <button onClick={() => setMeds((prev) => prev.filter((x) => x.id !== item.id))} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {item.times.map((time) => {
                  const done = item.taken[time];
                  return (
                    <button key={time} onClick={() => toggleTaken(item.id, time)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-300 bg-white text-slate-600"}`}>
                      {done ? <CheckCircle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />} {time} {done ? "已服" : "待服"}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
