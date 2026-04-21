import React, { Suspense, lazy, useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { Activity, Bell, ClipboardList, Heart, Menu, Shield, TrendingUp, Upload, Users, X } from "lucide-react";
import clsx from "clsx";

const TrendPage = lazy(() => import("./pages/TrendPage"));
const SummaryPage = lazy(() => import("./pages/SummaryPage"));
const MedicationPage = lazy(() => import("./pages/MedicationPage"));
const RecordsPage = lazy(() => import("./pages/RecordsPage"));
const FamilyPage = lazy(() => import("./pages/FamilyPage"));
const DataRightsPage = lazy(() => import("./pages/DataRightsPage"));

const NAV_ITEMS = [
  { to: "/", icon: TrendingUp, label: "健康趋势" },
  { to: "/summary", icon: ClipboardList, label: "就诊摘要" },
  { to: "/medication", icon: Bell, label: "用药提醒" },
  { to: "/records", icon: Upload, label: "我的档案" },
  { to: "/family", icon: Users, label: "家庭健康" },
  { to: "/data-rights", icon: Shield, label: "数据授权" },
];

export const CURRENT_USER = {
  id: "P001",
  name: "张晓昕",
  age: 45,
  conditions: ["2 型糖尿病", "高血压"],
};

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <div className="app-shell flex bg-transparent">
      <a className="skip-link" href="#main-content">
        跳转到主内容
      </a>

      <aside className="hidden h-full w-64 flex-col border-r border-emerald-100/80 bg-white/92 backdrop-blur md:flex">
        <div className="border-b border-emerald-100 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-500 text-white shadow-md">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">安心健康管家</p>
              <p className="text-xs text-slate-500">患者端慢病陪伴系统</p>
            </div>
          </div>
        </div>

        <div className="px-4 py-3">
          <div className="wellness-strip">
            <p className="text-sm font-medium text-slate-800">{CURRENT_USER.name}</p>
            <p className="mt-0.5 text-xs text-slate-500">{CURRENT_USER.conditions.join(" · ")}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                  isActive ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span className="font-medium">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-emerald-100 p-3">
          <div className="surface-quiet px-3 py-2 text-xs text-slate-600">患者 ID：{CURRENT_USER.id}</div>
        </div>
      </aside>

      <div className="shell-main flex-1">
        <header className="border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">安心健康管家</p>
                <p className="text-xs text-slate-500">患者端</p>
              </div>
            </div>
            <button className="btn-ghost !px-2.5 !py-2" onClick={() => setMenuOpen(true)}>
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
              <Route path="/" element={<TrendPage />} />
              <Route path="/summary" element={<SummaryPage />} />
              <Route path="/medication" element={<MedicationPage />} />
              <Route path="/records" element={<RecordsPage />} />
              <Route path="/family" element={<FamilyPage />} />
              <Route path="/data-rights" element={<DataRightsPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} aria-label="关闭菜单" />
          <aside className="absolute left-0 top-0 h-full w-72 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">导航菜单</p>
                <p className="text-xs text-slate-500">{CURRENT_USER.name}</p>
              </div>
              <button className="btn-ghost !px-2.5 !py-2" onClick={() => setMenuOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1 px-3 py-4">
              {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    clsx(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                      isActive ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-medium">{label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}
    </div>
  );
}
