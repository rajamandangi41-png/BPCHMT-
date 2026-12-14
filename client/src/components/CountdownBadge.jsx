import React, { useEffect, useState } from 'react';
import { Clock, Lock, CheckCircle2 } from 'lucide-react';
import { formatCountdown } from '../lib/time.js';

export default function CountdownBadge({ windowInfo }) {
  const [remaining, setRemaining] = useState(windowInfo?.remainingMs || 0);

  useEffect(() => {
    if (!windowInfo?.deadlineUtcMs) {
      setRemaining(0);
      return;
    }
    const update = () => {
      setRemaining(Math.max(0, windowInfo.deadlineUtcMs - Date.now()));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [windowInfo?.deadlineUtcMs]);

  const isOpen = remaining > 0 && windowInfo?.isOpen;

  return (
    <div
      className={`rounded-2xl border p-3.5 transition ${
        isOpen
          ? 'bg-emerald-50/80 border-emerald-200'
          : 'bg-slate-100 border-slate-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className={`w-4 h-4 shrink-0 ${isOpen ? 'text-emerald-700' : 'text-slate-500'}`} />
          <div className="min-w-0">
            <p className="font-bold text-sm text-slate-900 leading-tight">
              {windowInfo?.label}
            </p>
            <p className="text-[11px] text-slate-500">
              Deadline {windowInfo?.deadlineLabel}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
            isOpen
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-100 text-rose-800 border border-rose-200'
          }`}
        >
          {isOpen ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
          {isOpen ? 'OPEN' : 'CLOSED'}
        </span>
      </div>

      <p className="text-xl font-extrabold tabular-nums tracking-tight text-slate-900 mt-2">
        {isOpen ? formatCountdown(remaining) : 'Submissions Closed'}
      </p>
    </div>
  );
}
