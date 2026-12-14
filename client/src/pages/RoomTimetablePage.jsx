import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Info } from 'lucide-react';
import { api } from '../lib/api.js';

export default function RoomTimetablePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getTimetable()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading timetable...</div>;
  }

  const todayDay = data?.today?.dayOfWeek;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Weekly Room Timetable</h1>
            <p className="text-xs text-slate-600">
              Today ({data?.today?.dayName}):{' '}
              <span className="font-extrabold text-emerald-800">
                {data?.today?.responsibleRooms?.join(' & ')}
              </span>
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {(data?.weeklyTimetable || []).map((row) => {
            const isToday = row.dayOfWeek === todayDay;
            return (
              <div
                key={row.dayOfWeek}
                className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2 ${
                  isToday ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-900">{row.dayName}</span>
                    {isToday && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                        <CheckCircle2 className="w-3 h-3" /> TODAY
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {row.rooms.length > 1 ? 'Independent submissions' : 'Single room representative'}
                  </p>
                </div>
                <span className="font-extrabold text-sm text-emerald-800 text-right">
                  {row.rooms.join(' & ')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-emerald-900">
        <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p>
          Girls Hostel has no separate room timetable. Today&apos;s scheduled Boys Hostel representatives collect Girls Hostel meal lists and submit them in the Girls Hostel tab.
        </p>
      </div>
    </div>
  );
}
