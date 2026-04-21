import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import {
  Activity,
  BarChart2,
  CalendarClock,
  Database,
  Menu,
  MessageSquare,
  Shield,
  ShieldCheck,
  Stethoscope,
  Upload,
  User,
  X,
} from "lucide-react";
import clsx from "clsx";

const ChatPage = lazy(() => import("./pages/ChatPage"));
const AssistPage = lazy(() => import("./pages/AssistPage"));
const UploadPage = lazy(() => import("./pages/UploadPage"));
const PrescriptionPage = lazy(() => import("./pages/PrescriptionPage"));
const PatientDetailPage = lazy(() => import("./pages/PatientDetailPage"));
const RecordsPage = lazy(() => import("./pages/RecordsPage"));
const FollowupPage = lazy(() => import("./pages/FollowupPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const FederatedConsolePage = lazy(() => import("./pages/FederatedConsolePage"));

const NAV_GROUPS = [
  {
    group: "诊疗工作台",
    items: [
      { to: "/", icon: MessageSquare, label: "智能问诊" },
      { to: "/assist", icon: Stethoscope, label: "接诊辅助" },
      { to: "/prescription", icon: ShieldCheck, label: "处方审核" },
    ],
  },
  {
    group: "患者与档案",
    items: [
      { to: "/patient", icon: User, label: "患者档案" },
      { to: "/records", icon: Database, label: "档案管理" },
      { to: "/upload", icon: Upload, label: "文档上传" },
    ],
  },
  {
    group: "运营与联邦",
    items: [
      { to: "/followup", icon: CalendarClock, label: "慢病随访" },
      { to: "/dashboard", icon: BarChart2, label: "数据看板" },
      { to: "/federated", icon: Shield, label: "联邦控制台" },
    ],
  },
];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  return (
    <div className="app-shell flex bg-transparent">
      <a className="skip-link" href="#main-content">
        跳转到主内容
      </a>

      <DesktopSidebar />

      <div className="shell-main flex-1">
        <header className="border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">基层智慧医疗工作台</p>
                <p className="text-xs text-slate-500">医生端 · 决策辅助系统</p>
              </div>
            </div>
            <button className="btn-ghost !px-2.5 !py-2" onClick={() => setMenuOpen(true)} aria-label="打开菜单">
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main id="main-content" className="h-full overflow-hidden">
          <Suspense
            fallback={
              <div className="page-wrap">
                <div className="card flex h-40 items-center justify-center text-sm text-slate-500">页面加载中...</div>
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<ChatPage />} />
              <Route path="/assist" element={<AssistPage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/prescription" element={<PrescriptionPage />} />
              <Route path="/patient" element={<PatientDetailPage />} />
              <Route path="/records" element={<RecordsPage />} />
              <Route path="/followup" element={<FollowupPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/federated" element={<FederatedConsolePage />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} aria-label="关闭菜单遮罩" />
          <aside className="absolute left-0 top-0 h-full w-72 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">基层智慧医疗工作台</p>
                <p className="text-xs text-slate-500">导航菜单</p>
              </div>
              <button className="btn-ghost !px-2.5 !py-2" onClick={() => setMenuOpen(false)} aria-label="关闭菜单">
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarNav onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}
    </div>
  );
}

function DesktopSidebar() {
  return (
    <aside className="hidden h-full w-64 flex-col border-r border-slate-200/90 bg-white/92 backdrop-blur md:flex">
      <div className="border-b border-slate-200/90 px-5 py-5">
        <div className="fade-in flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-cyan-600 text-white shadow-md">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">基层智慧医疗工作台</p>
            <p className="text-xs text-slate-500">医生端 · 决策辅助系统</p>
          </div>
        </div>
      </div>
      <SidebarNav />
      <div className="border-t border-slate-200/90 p-3">
        <ServiceStatus />
      </div>
    </aside>
  );
}

function SidebarNav({ onNavigate }) {
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map(({ group, items }, groupIndex) => (
        <div key={group} className={clsx("fade-in", groupIndex === 0 ? "delay-1" : groupIndex === 1 ? "delay-2" : "delay-3")}>
          <p className="mb-1 px-3 text-xs font-medium uppercase tracking-wide text-slate-400">{group}</p>
          <div className="space-y-1">
            {items.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onNavigate}
                className={({ isActive }) =>
                  clsx(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                    isActive ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="font-medium">{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

function ServiceStatus() {
  const [online, setOnline] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch("/health");
        if (!cancelled) setOnline(res.ok);
      } catch {
        if (!cancelled) setOnline(false);
      }
    };
    check();
    const timer = setInterval(check, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const indicator = useMemo(() => {
    if (online === null) return "bg-slate-300";
    if (online) return "bg-emerald-500 animate-pulse";
    return "bg-rose-500";
  }, [online]);

  return (
    <div className="surface-quiet flex items-center gap-2 px-3 py-2">
      <span className={clsx("h-2.5 w-2.5 rounded-full", indicator)} />
      <span className="text-xs text-slate-600">
        {online === null ? "服务状态检测中..." : online ? "AI 服务运行正常" : "后端服务未连接"}
      </span>
    </div>
  );
}
