import { useCallback, useEffect, useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import { Activity, BarChart2, FileText, RefreshCw, TrendingUp, Users } from "lucide-react";
import { getDashboardStats } from "../api/health";

function KpiItem({ icon: Icon, label, value, hint, tone = "blue" }) {
  const toneMap = {
    blue: "text-blue-700 bg-blue-50 border-blue-200",
    teal: "text-teal-700 bg-teal-50 border-teal-200",
    amber: "text-amber-700 bg-amber-50 border-amber-200",
    violet: "text-violet-700 bg-violet-50 border-violet-200",
  };

  return (
    <div className="surface-quiet p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{value ?? "--"}</p>
          <p className="mt-1 text-xs text-slate-500">{hint}</p>
        </div>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${toneMap[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDashboardStats();
      setStats(data);
      setLastUpdate(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const timer = setInterval(fetchStats, 30000);
    return () => clearInterval(timer);
  }, [fetchStats]);

  const typeDist = stats?.record_type_distribution || {
    门诊记录: 12,
    检验报告: 8,
    住院记录: 5,
    影像报告: 6,
    用药记录: 9,
  };

  const patientDist = stats?.patient_distribution || {
    P001: 15,
    P002: 12,
    P003: 8,
    P004: 6,
    其他: 9,
  };

  const trendData =
    stats?.daily_trend ||
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - 6 + i);
      return { date: `${d.getMonth() + 1}/${d.getDate()}`, count: Math.floor(Math.random() * 10) + 1 };
    });

  const barOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      grid: { left: "3%", right: "4%", bottom: "3%", top: "8%", containLabel: true },
      xAxis: { type: "category", data: Object.keys(typeDist), axisLabel: { color: "#5b6b85", fontSize: 11 } },
      yAxis: { type: "value", axisLabel: { color: "#5b6b85" }, splitLine: { lineStyle: { color: "#eef3fb" } } },
      series: [{ type: "bar", data: Object.values(typeDist), itemStyle: { color: "#2563eb", borderRadius: [4, 4, 0, 0] } }],
    }),
    [typeDist],
  );

  const pieOption = useMemo(
    () => ({
      tooltip: { trigger: "item" },
      legend: { orient: "vertical", right: "2%", top: "center", textStyle: { color: "#5b6b85", fontSize: 12 } },
      series: [
        {
          type: "pie",
          radius: ["42%", "72%"],
          center: ["36%", "50%"],
          data: Object.entries(patientDist).map(([name, value]) => ({ name, value })),
          label: { show: false },
          color: ["#2563eb", "#0891b2", "#10b981", "#f59e0b", "#e11d48", "#8b5cf6"],
        },
      ],
    }),
    [patientDist],
  );

  const lineOption = useMemo(
    () => ({
      tooltip: { trigger: "axis" },
      grid: { left: "3%", right: "4%", bottom: "3%", top: "14%", containLabel: true },
      xAxis: { type: "category", data: trendData.map((item) => item.date), axisLabel: { color: "#5b6b85", fontSize: 11 } },
      yAxis: { type: "value", axisLabel: { color: "#5b6b85" }, splitLine: { lineStyle: { color: "#eef3fb" } } },
      series: [
        {
          type: "line",
          smooth: true,
          data: trendData.map((item) => item.count),
          lineStyle: { color: "#0d9488", width: 2.5 },
          itemStyle: { color: "#0d9488" },
          areaStyle: { color: "rgba(13,148,136,0.18)" },
        },
      ],
    }),
    [trendData],
  );

  return (
    <div className="page-wrap">
      <header className="page-header fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <BarChart2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="page-title">数据看板</h1>
            <p className="page-subtitle">实时监控档案规模、分布和趋势</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <p className="hidden text-xs text-slate-500 sm:block">{lastUpdate ? `上次更新 ${lastUpdate.toLocaleTimeString("zh-CN")}` : "等待数据"}</p>
          <button onClick={fetchStats} disabled={loading} className="btn-ghost">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> 刷新
          </button>
        </div>
      </header>

      <div className="grid gap-4">
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">获取数据失败：{error}（当前展示回退数据）</div>}

        <section className="fade-in delay-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiItem icon={FileText} label="总档案数" value={stats?.total_records} hint="历史累计" tone="blue" />
          <KpiItem icon={Users} label="患者总数" value={stats?.total_patients} hint="独立患者" tone="teal" />
          <KpiItem icon={Activity} label="今日新增" value={stats?.today_records ?? 0} hint="最近 24 小时" tone="amber" />
          <KpiItem icon={TrendingUp} label="分析次数" value={stats?.total_queries ?? "--"} hint="AI 调用累计" tone="violet" />
        </section>

        <section className="fade-in delay-2 grid gap-4 xl:grid-cols-2">
          <div className="card">
            <h3 className="mb-2 text-sm font-semibold text-slate-800">档案类型分布</h3>
            <ReactECharts option={barOption} style={{ height: 250 }} opts={{ renderer: "canvas" }} />
          </div>
          <div className="card">
            <h3 className="mb-2 text-sm font-semibold text-slate-800">患者档案占比</h3>
            <ReactECharts option={pieOption} style={{ height: 250 }} opts={{ renderer: "canvas" }} />
          </div>
        </section>

        <section className="fade-in delay-3 card">
          <h3 className="mb-2 text-sm font-semibold text-slate-800">近 7 天档案新增趋势</h3>
          <ReactECharts option={lineOption} style={{ height: 220 }} opts={{ renderer: "canvas" }} />
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {[
              { label: "LangGraph 引擎", status: "在线", badge: "badge-success" },
              { label: "ChromaDB 向量库", status: stats?.chromadb_status || "在线", badge: stats?.chromadb_status === "empty" ? "badge-warning" : "badge-success" },
              { label: "知识图谱", status: stats?.neo4j_status || "模拟模式", badge: stats?.neo4j_status === "connected" ? "badge-success" : "badge-warning" },
            ].map((item) => (
              <div key={item.label} className="surface-quiet flex items-center justify-between px-3 py-2">
                <span className="text-xs text-slate-600">{item.label}</span>
                <span className={`badge ${item.badge}`}>{item.status}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
