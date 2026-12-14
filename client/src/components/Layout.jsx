import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ClipboardList,
  FileText,
  History,
  Home,
  LogOut,
  MoreVertical,
  Settings,
  ShieldCheck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout({ children }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { isAuthenticated, admin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setSheetOpen(false);
    navigate('/');
  };

  const bottomTabs = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/boys-submission', label: 'Boys', icon: ClipboardList },
    { to: '/girls-submission', label: 'Girls', icon: UtensilsCrossed },
    { to: '/reports', label: 'Reports', icon: FileText },
    { to: isAuthenticated ? '/admin' : '/admin/login', label: 'Admin', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-dvh bg-slate-100 flex justify-center">
      {/* Dedicated Mobile App Shell */}
      <div className="w-full max-w-md min-h-dvh bg-slate-50 flex flex-col relative shadow-2xl border-x border-emerald-100/70">
        {/* Compact Sticky Mobile Top App Bar */}
        <header className="sticky top-0 z-40 bg-emerald-800 text-white shadow-sm">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <Link to="/" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-tight leading-tight truncate">
                  BPCHMT HOSTEL MEALS
                </p>
                <p className="text-[11px] text-emerald-100 leading-tight truncate">
                  Daily Lunch &amp; Dinner System
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="w-10 h-10 rounded-xl bg-white/10 active:bg-white/20 flex items-center justify-center shrink-0"
              aria-label="More Pages"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Mobile Content Area (padded above bottom nav) */}
        <main className="flex-1 px-3.5 pt-4 pb-24 space-y-4">
          {children}
        </main>

        {/* Thumb-Friendly Fixed Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-40 bg-white/95 backdrop-blur border-t border-emerald-100 pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          <div className="grid grid-cols-5 h-16">
            {bottomTabs.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                    isActive
                      ? 'text-emerald-700'
                      : 'text-slate-500 active:text-emerald-700'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`px-3 py-1 rounded-full transition ${
                        isActive ? 'bg-emerald-100 text-emerald-800' : ''
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="leading-none">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Mobile Bottom-Sheet Menu for Secondary Pages */}
        {sheetOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end justify-center"
            onClick={() => setSheetOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-t-3xl p-5 pb-safe space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <p className="font-extrabold text-slate-900 text-base">Quick Menu</p>
                  <p className="text-xs text-slate-500">BPCHMT Hostel Meal Management</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <Link
                  to="/history"
                  onClick={() => setSheetOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 active:bg-emerald-50 text-slate-800 font-semibold text-sm"
                >
                  <History className="w-4 h-4 text-emerald-700" />
                  Submission History
                </Link>
                <Link
                  to="/timetable"
                  onClick={() => setSheetOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 active:bg-emerald-50 text-slate-800 font-semibold text-sm"
                >
                  <CalendarDays className="w-4 h-4 text-emerald-700" />
                  Weekly Room Timetable
                </Link>
                <Link
                  to="/reports"
                  onClick={() => setSheetOpen(false)}
                  className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 active:bg-emerald-50 text-slate-800 font-semibold text-sm"
                >
                  <FileText className="w-4 h-4 text-emerald-700" />
                  Daily Combined Reports
                </Link>

                {isAuthenticated ? (
                  <>
                    <Link
                      to="/admin"
                      onClick={() => setSheetOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-emerald-50 text-emerald-900 font-bold text-sm"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      Admin Dashboard
                    </Link>
                    <Link
                      to="/admin/settings"
                      onClick={() => setSheetOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-50 text-slate-800 font-semibold text-sm"
                    >
                      <Settings className="w-4 h-4 text-emerald-700" />
                      WhatsApp &amp; Scheduler Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-rose-50 text-rose-700 font-bold text-sm"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out ({admin?.email})
                    </button>
                  </>
                ) : (
                  <Link
                    to="/admin/login"
                    onClick={() => setSheetOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-emerald-50 text-emerald-900 font-bold text-sm"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    Administrator Login
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
