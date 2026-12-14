import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Drumstick,
  Leaf,
  RefreshCw,
  ShieldCheck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatISTClockNow } from '../lib/time.js';
import CountdownBadge from '../components/CountdownBadge.jsx';

export default function HomeDashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [istClock, setIstClock] = useState('');

  const loadSummary = async () => {
    try {
      setError('');
      const data = await api.getDashboardSummary();
      setSummary(data);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
    const poll = setInterval(loadSummary, 30000);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    const tick = () => setIstClock(formatISTClockNow());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-emerald-700 font-semibold text-sm gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading meal dashboard...
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 text-rose-800 text-sm">
        <p className="font-bold">Failed to load dashboard</p>
        <p className="mt-1 text-xs">{error}</p>
        <button
          type="button"
          onClick={loadSummary}
          className="mt-3 px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold"
        >
          Retry
        </button>
      </div>
    );
  }

  const { ist, responsibleRooms, activeMeal, windows, todayTotals, meals } = summary;
  const vegPercent =
    todayTotals.totalStudents > 0
      ? Math.round((todayTotals.vegCount / todayTotals.totalStudents) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Mobile Hero Card */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-emerald-600 text-white p-4 shadow-md space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">
            <Calendar className="w-3.5 h-3.5" />
            {ist.dayName}, {ist.displayDate}
          </span>
          <span className="text-[11px] font-bold tabular-nums text-emerald-100">
            {istClock} IST
          </span>
        </div>

        <div className="bg-white/10 border border-white/20 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-emerald-100 font-bold">
              Today&apos;s Responsible Room
            </p>
            <p className="text-xl font-extrabold mt-0.5">
              {responsibleRooms.join(' & ')}
            </p>
            <p className="text-[11px] text-emerald-100 mt-0.5">
              Collects Boys &amp; Girls meal lists
            </p>
          </div>
          <Link
            to="/timetable"
            className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold shrink-0 active:bg-white/25"
          >
            Timetable
          </Link>
        </div>

        {/* Big Mobile Touch CTAs */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to="/boys-submission"
            className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-white text-emerald-950 font-bold shadow-sm active:scale-[0.98] transition"
          >
            <div className="flex items-center justify-between">
              <ClipboardList className="w-5 h-5 text-emerald-700" />
              <ArrowRight className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-xs leading-tight">Submit Boys Hostel</span>
          </Link>

          <Link
            to="/girls-submission"
            className="flex flex-col justify-between gap-2 p-3.5 rounded-2xl bg-emerald-900/70 border border-white/25 text-white font-bold active:scale-[0.98] transition"
          >
            <div className="flex items-center justify-between">
              <UtensilsCrossed className="w-5 h-5 text-emerald-200" />
              <ArrowRight className="w-4 h-4 text-emerald-200" />
            </div>
            <span className="text-xs leading-tight">Submit Girls Hostel</span>
          </Link>
        </div>
      </section>

      {/* Meal Deadlines & Live Countdowns */}
      <section className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-700" />
            Meal Submission Deadlines
          </h2>
          <button
            type="button"
            onClick={loadSummary}
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 px-2 py-1 rounded-lg active:bg-emerald-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        <p className="text-xs text-slate-500 -mt-1">
          {activeMeal === 'lunch'
            ? 'Lunch window is OPEN until 8:00 AM IST.'
            : activeMeal === 'dinner'
            ? 'Dinner window is OPEN until 4:00 PM IST.'
            : 'Both Lunch and Dinner windows are CLOSED for today.'}
        </p>

        <div className="space-y-2.5">
          <CountdownBadge windowInfo={windows.lunch} />
          <CountdownBadge windowInfo={windows.dinner} />
        </div>
      </section>

      {/* 2x2 Mobile Statistics Grid */}
      <section className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-emerald-100 p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Students</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {todayTotals.totalStudents}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            L: {meals.lunch.totalStudents} • D: {meals.dinner.totalStudents}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Veg Meals</span>
            <Leaf className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {todayTotals.vegCount}
          </p>
          <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${vegPercent}%` }} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Non-Veg</span>
            <Drumstick className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
            {todayTotals.nonVegCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {todayTotals.totalStudents > 0 ? `${100 - vegPercent}% of total` : 'No entries'}
          </p>
        </div>

        <Link
          to="/admin"
          className="bg-emerald-50 rounded-2xl border border-emerald-200 p-3.5 shadow-sm flex flex-col justify-between active:bg-emerald-100"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-emerald-900">Admin</span>
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-sm font-extrabold text-emerald-900 mt-1">Open Admin Dashboard →</p>
        </Link>
      </section>

      {/* Lunch & Dinner Status Cards */}
      {['lunch', 'dinner'].map((mealKey) => {
        const m = meals[mealKey];
        const label = mealKey === 'lunch' ? 'Lunch (8:00 AM IST)' : 'Dinner (4:00 PM IST)';
        return (
          <section key={mealKey} className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">{label}</h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  m.reportGenerated
                    ? 'bg-emerald-100 text-emerald-800'
                    : m.window.isOpen
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {m.reportGenerated ? 'REPORT READY' : m.window.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] font-bold text-slate-500">Boys Hostel</p>
                <p className="text-xl font-extrabold text-slate-900 tabular-nums">{m.boys.totalStudents}</p>
                <p className="text-[11px] text-slate-600">
                  Veg {m.boys.vegCount} • NV {m.boys.nonVegCount}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] font-bold text-slate-500">Girls Hostel</p>
                <p className="text-xl font-extrabold text-slate-900 tabular-nums">{m.girls.totalStudents}</p>
                <p className="text-[11px] text-slate-600">
                  Veg {m.girls.vegCount} • NV {m.girls.nonVegCount}
                </p>
              </div>
            </div>

            <div className="text-xs space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Boys Rooms</span>
                {m.boys.missingRooms.length === 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Submitted
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                    <AlertCircle className="w-3.5 h-3.5" /> Pending: {m.boys.missingRooms.join(', ')}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Girls Hostel</span>
                <span className={`font-bold ${m.girls.submitted ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {m.girls.submitted ? `Submitted (${m.girls.submissionsCount})` : 'Pending'}
                </span>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
