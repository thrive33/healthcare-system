import { useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import { AlertTriangle, CheckCircle, RefreshCw, TrendingUp } from "lucide-react";

function mockDays(base, variance, days = 30) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1 - i));
    return {
      date: `${d.getMonth() + 1}/${d.getDate()}`,
      value: +(base + (Math.random() - 0.5) * variance * 2).toFixed(1),
    };
  });
}

const METRICS = {
  glucose: { label: "空腹血糖", unit: "mmol/L", normal: [3.9, 6.1], warn: [6.1, 7.0], color: "#f59e0b", data: mockDays(7.1, 1.3) },
  systolic: { label: "收缩压", unit: "mmHg", normal: [90, 130], warn: [130, 140], color: "#ef4444", data: mockDays(138, 10) },
  diastolic: { label: "舒张压", unit: "mmHg", normal: [60, 85], warn: [85, 90], color: "#f97316", data: mockDays(88, 7) },
  weight: { label: "体重", unit: "kg", normal: [50, 80], warn: [80, 90], color: "#8b5cf6", data: mockDays(71.8, 0.4) },
};

function getStatus(metric) {
  const value = metric.data[metric.data.length - 1].value;
  if (value >= metric.normal[0] && value <= metric.normal[1]) return "normal";
  if (value >= metric.warn[0] && value <= metric.warn[1]) return "warn";
  return "danger";
}

function buildOption(metric) {
  const [nMin, nMax] = metric.normal;
  return {
    tooltip: { trigger: "axis" },
    grid: { left: "3%", right: "4%", bottom: "8%", top: "14%", containLabel: true },
    xAxis: {
      type: "category",
      data: metric.data.map((d) => d.date),
      axisLabel: { color: "#64748b", fontSize: 11 },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: "#64748b", fontSize: 11 },
      splitLine: { lineStyle: { color: "#ebf1f5" } },
    },
    visualMap: {
      show: false,
      pieces: [
        { lte: nMin, color: "#ef4444" },
        { gt: nMin, lte: nMax, color: metric.color },
        { gt: nMax, color: "#ef4444" },
      ],
    },
    series: [
      {
        type: "line",
        smooth: true,
        data: metric.data.map((d) => d.value),
        symbolSize: 5,
        lineStyle: { width: 2.5 },
        areaStyle: { color: `${metric.color}2e` },
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { type: "dashed", color: "#10b981", width: 1 },
          data: [{ yAxis: nMin }, { yAxis: nMax }],
        },
      },
    ],
  };
}

export default function TrendPage() {
  const [activeKey, setActiveKey] = useState("glucose");
  const metric = METRICS[activeKey];
  const status = getStatus(metric);

  const last = metric.data[metric.data.length - 1].value;
  const prev = metric.data[metric.data.length - 2].value;
  const delta = +(last - prev).toFixed(1);

  const option = useMemo(() => buildOption(metric), [metric]);

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">健康趋势</h1>
            <p className="page-subtitle">最近 30 天的关键指标变化，帮助你安心掌握身体状态</p>
          </div>
        </div>
        <button className="btn-ghost">
          <RefreshCw className="h-4 w-4" /> 同步数据
        </button>
      </header>

      <div className="grid gap-4">
        <section className="fade-in delay-1 wellness-strip">
          <p className="text-sm text-slate-700">建议每天固定时间记录指标，趋势比单次值更能说明问题。</p>
        </section>

        <section className="fade-in delay-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(METRICS).map(([key, item]) => {
            const itemStatus = getStatus(item);
            const value = item.data[item.data.length - 1].value;
            const badge = itemStatus === "normal" ? "badge-success" : itemStatus === "warn" ? "badge-warning" : "badge-danger";
            const label = itemStatus === "normal" ? "稳定" : itemStatus === "warn" ? "偏高" : "需关注";
            return (
              <button key={key} onClick={() => setActiveKey(key)} className={`card text-left transition ${activeKey === key ? "ring-2 ring-cyan-300" : "hover:shadow-md"}`}>
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">{item.unit}</span>
                  <span className={`badge ${badge}`}>{label}</span>
                </div>
              </button>
            );
          })}
        </section>

        <section className="fade-in delay-2 card">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="section-title !mb-0">{metric.label}趋势</h3>
              <span className={`badge ${status === "normal" ? "badge-success" : status === "warn" ? "badge-warning" : "badge-danger"}`}>{status === "normal" ? "稳定" : status === "warn" ? "偏高" : "需关注"}</span>
            </div>
            <p className={`text-xs ${delta > 0 ? "text-rose-600" : "text-emerald-600"}`}>{delta > 0 ? "较昨日上升" : "较昨日下降"} {Math.abs(delta)}</p>
          </div>
          <ReactECharts option={option} style={{ height: 280 }} opts={{ renderer: "canvas" }} />
          <p className="field-hint">参考范围：{metric.normal[0]} - {metric.normal[1]} {metric.unit}</p>
        </section>

        <section className="fade-in delay-3 card">
          <h3 className="section-title">暖心提醒</h3>
          <div className="space-y-2">
            {[
              { level: "warn", text: "今天空腹血糖偏高，建议晚餐减少精制碳水，睡前散步 20 分钟。", date: "今天" },
              { level: "danger", text: "昨晚收缩压达到 152 mmHg，建议复测并与医生确认近期用药。", date: "昨天" },
              { level: "normal", text: "体重连续三天稳定，继续保持当前作息和饮食节奏。", date: "3 天前" },
            ].map((item, idx) => (
              <div key={idx} className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${item.level === "danger" ? "border-rose-200 bg-rose-50" : item.level === "warn" ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
                {item.level === "normal" ? <CheckCircle className="mt-0.5 h-4 w-4 text-emerald-600" /> : <AlertTriangle className={`mt-0.5 h-4 w-4 ${item.level === "warn" ? "text-amber-600" : "text-rose-600"}`} />}
                <div>
                  <p className="text-xs font-medium text-slate-700">{item.date}</p>
                  <p className="text-xs text-slate-600">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
