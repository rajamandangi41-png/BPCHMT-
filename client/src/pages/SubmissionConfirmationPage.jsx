import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Home, Printer, UtensilsCrossed } from 'lucide-react';
import { api } from '../lib/api.js';

export default function SubmissionConfirmationPage() {
  const { id } = useParams();
  const location = useLocation();
  const [receipt, setReceipt] = useState(location.state?.receipt || null);
  const [loading, setLoading] = useState(!location.state?.receipt);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!receipt && id) {
      api
        .getSubmissionReceipt(id)
        .then((res) => setReceipt(res.receipt))
        .catch((err) => setError(err.message || 'Receipt not found.'))
        .finally(() => setLoading(false));
    }
  }, [id, receipt]);

  if (loading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading receipt...</div>;
  }

  if (error || !receipt) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 text-center text-rose-800 text-sm">
        <p className="font-bold">Receipt Not Found</p>
        <p className="text-xs mt-1">{error}</p>
        <Link to="/" className="mt-4 inline-block px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold">
          Home Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-emerald-200 shadow-sm overflow-hidden">
      <div className="bg-gradient-to-br from-emerald-700 to-emerald-600 text-white p-5 text-center">
        <CheckCircle2 className="w-10 h-10 mx-auto mb-1.5 text-emerald-100" />
        <h1 className="text-xl font-extrabold">Submission Confirmed</h1>
        <p className="text-emerald-100 text-xs mt-1">
          Saved to database. Combined report sends automatically at deadline.
        </p>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
          <div>
            <span className="text-slate-500 block">Representative</span>
            <span className="font-bold text-slate-900">{receipt.representative_name}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Room Number</span>
            <span className="font-bold text-slate-900">{receipt.room_number}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Hostel</span>
            <span className="font-bold text-slate-900">
              {receipt.hostel === 'boys' ? 'Boys Hostel' : 'Girls Hostel'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Meal Type</span>
            <span className="font-bold text-slate-900 uppercase">{receipt.meal_type}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Total Students</span>
            <span className="font-bold text-slate-900 tabular-nums">{receipt.total_students}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Veg / Non-Veg</span>
            <span className="font-bold tabular-nums">
              <span className="text-emerald-700">{receipt.veg_count}V</span> •{' '}
              <span className="text-amber-700">{receipt.non_veg_count}NV</span>
            </span>
          </div>
          <div className="col-span-2">
            <span className="text-slate-500 block">Submission Time (IST)</span>
            <span className="font-bold text-slate-900">{receipt.submitted_at_ist || receipt.submitted_at}</span>
          </div>
        </div>

        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-2">
            Student List ({receipt.students?.length || 0})
          </h2>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl max-h-64 overflow-y-auto">
            {(receipt.students || []).map((st, idx) => (
              <div key={st.id || idx} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                <span className="text-slate-800 font-medium">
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
        </div>

        <div className="space-y-2 pt-1">
          {receipt.hostel === 'boys' && (
            <Link
              to="/girls-submission"
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-100 text-emerald-900 text-xs font-extrabold"
            >
              <UtensilsCrossed className="w-4 h-4" />
              Submit Girls Hostel List Next
            </Link>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl border border-slate-300 text-slate-700 text-xs font-bold"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-emerald-700 text-white text-xs font-bold"
            >
              <Home className="w-4 h-4" />
              Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
