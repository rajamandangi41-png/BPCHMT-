import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, History, Search } from 'lucide-react';
import { api } from '../lib/api.js';

export default function SubmissionHistoryPage() {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState('');
  const [mealType, setMealType] = useState('');
  const [hostel, setHostel] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await api.getHistory({ date, meal_type: mealType, hostel, limit: 100 });
      setSubmissions(res.submissions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [date, mealType, hostel]);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Submission History</h1>
            <p className="text-xs text-slate-500">Submitted Boys &amp; Girls lists</p>
          </div>
        </div>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
        />

        <div className="grid grid-cols-2 gap-2">
          <select
            value={mealType}
            onChange={(e) => setMealType(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
          >
            <option value="">All Meals</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
          </select>
          <select
            value={hostel}
            onChange={(e) => setHostel(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
          >
            <option value="">All Hostels</option>
            <option value="boys">Boys Hostel</option>
            <option value="girls">Girls Hostel</option>
          </select>
        </div>

        {(date || mealType || hostel) && (
          <button
            type="button"
            onClick={() => {
              setDate('');
              setMealType('');
              setHostel('');
            }}
            className="w-full py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700"
          >
            Clear Filters
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading history...</div>
      ) : submissions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          <Search className="w-7 h-7 mx-auto mb-2 text-slate-300" />
          No submissions match the filters.
        </div>
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => {
            const isExpanded = expandedId === sub.id;
            return (
              <div key={sub.id} className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          {sub.hostel === 'boys' ? 'Boys' : 'Girls'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 uppercase">
                          {sub.meal_type}
                        </span>
                        <span className="font-extrabold text-sm text-slate-900">{sub.room_number}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Rep: {sub.representative_name} • {sub.submitted_at_ist}
                      </p>
                    </div>
                    <span className="font-extrabold text-sm text-emerald-800 tabular-nums shrink-0">
                      {sub.total_students}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                    <span className="font-bold">
                      <span className="text-emerald-700">{sub.veg_count} Veg</span> •{' '}
                      <span className="text-amber-700">{sub.non_veg_count} Non-Veg</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/confirmation/${sub.id}`}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-xs font-bold text-emerald-800"
                      >
                        Receipt
                      </Link>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : sub.id)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50 p-3 space-y-1.5">
                    {(sub.students || []).map((st, idx) => (
                      <div
                        key={st.id || idx}
                        className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      >
                        <span className="font-medium text-slate-800">
                          {idx + 1}. {st.student_name}
                        </span>
                        <span
                          className={`font-bold px-2 py-0.5 rounded-full ${
                            st.meal_preference === 'veg'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {st.meal_preference === 'veg' ? 'Veg' : 'Non-Veg'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
