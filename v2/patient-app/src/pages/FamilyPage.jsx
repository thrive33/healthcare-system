import { useState } from "react";
import { Heart, Plus, Users } from "lucide-react";

const INITIAL_MEMBERS = [
  { id: "P001", name: "张晓昕", relation: "本人", age: 45, gender: "男", conditions: ["2 型糖尿病", "高血压"], riskLevel: "medium" },
  { id: "P002", name: "李丽", relation: "配偶", age: 42, gender: "女", conditions: ["高脂血症"], riskLevel: "low" },
  { id: "P003", name: "张明远", relation: "父亲", age: 72, gender: "男", conditions: ["冠心病", "高血压", "2 型糖尿病"], riskLevel: "high" },
];

const RISK_MAP = {
  low: { label: "稳定", cls: "badge-success" },
  medium: { label: "需关注", cls: "badge-warning" },
  high: { label: "高风险", cls: "badge-danger" },
};

const RELATIONS = ["配偶", "父亲", "母亲", "子女", "兄弟姐妹", "祖父母", "其他"];

const TIMELINE = {
  P001: [
    { date: "2026-03-01", type: "检验", content: "空腹血糖 8.3 mmol/L，建议加强饮食管理。" },
    { date: "2026-02-15", type: "门诊", content: "慢病复诊，调整降糖药方案。" },
  ],
  P002: [{ date: "2026-01-20", type: "检验", content: "总胆固醇偏高，建议 1 个月后复查。" }],
  P003: [
    { date: "2026-02-28", type: "门诊", content: "冠心病复查，心功能稳定。" },
    { date: "2026-02-10", type: "检验", content: "肌酐和电解质基本正常。" },
  ],
};

export default function FamilyPage() {
  const [members, setMembers] = useState(INITIAL_MEMBERS);
  const [selectedId, setSelectedId] = useState("P001");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", relation: "配偶", age: "", gender: "女", conditions: "", patient_id: "" });

  const current = members.find((item) => item.id === selectedId);

  const addMember = () => {
    if (!form.name || !form.age) return;
    setMembers((prev) => [
      ...prev,
      {
        id: form.patient_id || `P${Date.now()}`,
        name: form.name,
        relation: form.relation,
        age: Number(form.age),
        gender: form.gender,
        conditions: form.conditions ? form.conditions.split("，") : [],
        riskLevel: "low",
      },
    ]);
    setForm({ name: "", relation: "配偶", age: "", gender: "女", conditions: "", patient_id: "" });
    setShowAdd(false);
  };

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">家庭健康</h1>
            <p className="page-subtitle">一个账户管理全家慢病健康，照护更轻松</p>
          </div>
        </div>
        <button onClick={() => setShowAdd((v) => !v)} className="btn-primary">
          <Plus className="h-4 w-4" /> 添加成员
        </button>
      </header>

      <div className="grid h-[calc(100%-5.5rem)] gap-4 lg:grid-cols-[280px,1fr]">
        <section className="panel fade-in delay-1 min-h-0 overflow-y-auto">
          <div className="space-y-2">
            {members.map((item) => (
              <button key={item.id} onClick={() => setSelectedId(item.id)} className={`w-full rounded-xl border px-3 py-2 text-left transition ${selectedId === item.id ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">{item.name}</p>
                  <span className={`badge ${RISK_MAP[item.riskLevel].cls}`}>{RISK_MAP[item.riskLevel].label}</span>
                </div>
                <p className="text-xs text-slate-500">{item.relation} · {item.gender} · {item.age} 岁</p>
              </button>
            ))}
          </div>
        </section>

        <section className="card fade-in delay-2 min-h-0 overflow-y-auto">
          {showAdd && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <h3 className="section-title">新增家庭成员</h3>
              <div className="grid gap-2 md:grid-cols-2">
                <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="姓名" />
                <input value={form.age} onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))} placeholder="年龄" type="number" />
                <select value={form.relation} onChange={(e) => setForm((p) => ({ ...p, relation: e.target.value }))}>
                  {RELATIONS.map((item) => <option key={item}>{item}</option>)}
                </select>
                <select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))}>
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
                <input className="md:col-span-2" value={form.conditions} onChange={(e) => setForm((p) => ({ ...p, conditions: e.target.value }))} placeholder="既往慢病（中文逗号分隔）" />
                <input value={form.patient_id} onChange={(e) => setForm((p) => ({ ...p, patient_id: e.target.value }))} placeholder="患者 ID（可选）" />
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={addMember} disabled={!form.name || !form.age} className="btn-primary disabled:cursor-not-allowed">保存</button>
                <button onClick={() => setShowAdd(false)} className="btn-ghost">取消</button>
              </div>
            </div>
          )}

          {current ? (
            <>
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">{current.name[0]}</div>
                <div>
                  <p className="text-lg font-semibold text-slate-900">{current.name}</p>
                  <p className="text-xs text-slate-500">{current.relation} · {current.gender} · {current.age} 岁 · {current.id}</p>
                </div>
                <span className={`ml-auto badge ${RISK_MAP[current.riskLevel].cls}`}>{RISK_MAP[current.riskLevel].label}</span>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {current.conditions.length ? current.conditions.map((item) => <span key={item} className="badge badge-warning">{item}</span>) : <span className="badge badge-success">暂无慢病标签</span>}
              </div>

              <h3 className="section-title">健康事件时间线</h3>
              <div className="space-y-2">
                {(TIMELINE[current.id] || []).map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                      <span>{item.date}</span>
                      <span className="badge badge-info">{item.type}</span>
                    </div>
                    <p className="text-sm text-slate-700">{item.content}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-cyan-200 bg-cyan-50 p-3">
                <div className="mb-1 flex items-center gap-2 text-sm font-medium text-cyan-800">
                  <Heart className="h-4 w-4" /> 照护建议
                </div>
                <p className="text-xs text-cyan-700">
                  {current.riskLevel === "high"
                    ? "建议每月复诊，并把关键指标同步给家庭照护人。"
                    : current.riskLevel === "medium"
                      ? "建议每周记录血压/血糖，按时服药并提醒复查。"
                      : "当前状态较稳定，继续保持规律作息与复查。"}
                </p>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <Users className="mb-3 h-10 w-10 text-emerald-200" />
              <p className="text-sm">请选择家庭成员查看详情。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
