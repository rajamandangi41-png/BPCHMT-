import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Drumstick,
  Eye,
  Info,
  Leaf,
  Lock,
  Plus,
  Send,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../lib/api.js';
import CountdownBadge from '../components/CountdownBadge.jsx';

export default function MealSubmissionPage({ hostel = 'boys' }) {
  const navigate = useNavigate();
  const isBoys = hostel === 'boys';

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mealType, setMealType] = useState('lunch');
  const [roomNumber, setRoomNumber] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [students, setStudents] = useState([{ student_name: '', meal_preference: 'veg' }]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    api
      .getDashboardSummary()
      .then((data) => {
        setSummary(data);
        const defaultMeal = data.activeMeal === 'dinner' ? 'dinner' : 'lunch';
        setMealType(defaultMeal);
        if (data.responsibleRooms?.length > 0) {
          setRoomNumber(data.responsibleRooms[0]);
        }
      })
      .catch((err) => setError(err.message || 'Unable to load schedule.'))
      .finally(() => setLoading(false));
  }, [hostel]);

  const counts = useMemo(() => {
    const valid = students.filter((s) => s.student_name.trim().length > 0);
    const veg = valid.filter((s) => s.meal_preference === 'veg').length;
    const nonVeg = valid.filter((s) => s.meal_preference === 'non_veg').length;
    return { total: valid.length, veg, nonVeg };
  }, [students]);

  const currentWindow = summary?.windows?.[mealType];
  const isWindowOpen = Boolean(currentWindow?.isOpen);
  const responsibleRooms = summary?.responsibleRooms || [];

  const updateStudent = (index, field, value) => {
    setStudents((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const addStudentRow = () => {
    setStudents((prev) => [...prev, { student_name: '', meal_preference: 'veg' }]);
  };

  const removeStudentRow = (index) => {
    setStudents((prev) => {
      if (prev.length <= 1) return [{ student_name: '', meal_preference: 'veg' }];
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleOpenPreview = (e) => {
    e.preventDefault();
    setError('');

    if (!isWindowOpen) {
      setError(`${mealType === 'lunch' ? 'Lunch' : 'Dinner'} submission window is CLOSED.`);
      return;
    }
    if (!roomNumber.trim()) {
      setError('Please enter or select the Room Number.');
      return;
    }
    if (representativeName.trim().length < 2) {
      setError('Please enter Representative Name (at least 2 characters).');
      return;
    }
    const emptyIdx = students.findIndex((s) => !s.student_name.trim());
    if (emptyIdx !== -1) {
      setError(`Student #${emptyIdx + 1} has an empty name.`);
      return;
    }

    setPreviewOpen(true);
  };

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        hostel,
        room_number: roomNumber.trim(),
        representative_name: representativeName.trim(),
        meal_type: mealType,
        students: students.map((s) => ({
          student_name: s.student_name.trim(),
          meal_preference: s.meal_preference,
        })),
      };
      const res = await api.submitMealList(payload);
      navigate(`/confirmation/${res.receipt.id}`, { state: { receipt: res.receipt } });
    } catch (err) {
      setPreviewOpen(false);
      setError(err.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading form...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Hostel Segmented Switcher */}
      <div className="grid grid-cols-2 bg-slate-200/80 p-1 rounded-2xl">
        <Link
          to="/boys-submission"
          className={`py-2.5 rounded-xl text-center text-xs font-extrabold transition ${
            isBoys ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          Boys Hostel
        </Link>
        <Link
          to="/girls-submission"
          className={`py-2.5 rounded-xl text-center text-xs font-extrabold transition ${
            !isBoys ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600'
          }`}
        >
          Girls Hostel
        </Link>
      </div>

      {/* Header & Countdown */}
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            {isBoys ? 'Boys Hostel Meal List' : 'Girls Hostel Meal List'}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            {isBoys
              ? `Today (${summary?.ist?.dayName}): Only ${responsibleRooms.join(' & ')} can submit.`
              : 'Boys Hostel rep enters Girls Hostel students separately here.'}
          </p>
        </div>

        {summary?.windows?.[mealType] && (
          <CountdownBadge windowInfo={summary.windows[mealType]} />
        )}
      </div>

      {!isBoys && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-emerald-900">
          <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <p>
            Girls Hostel lists stay separate from Boys Hostel and combine automatically in the final deadline report.
          </p>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-rose-800 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleOpenPreview} className="space-y-4">
        {/* Meal & Rep Card */}
        <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            1. Meal &amp; Representative
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            {['lunch', 'dinner'].map((type) => {
              const win = summary?.windows?.[type];
              const selected = mealType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setMealType(type)}
                  className={`p-3 rounded-2xl border text-left transition ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-sm text-slate-900 capitalize">{type}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        win?.isOpen ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {win?.status || 'CLOSED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{win?.deadlineLabel}</p>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {isBoys ? `Room Number (Today: ${responsibleRooms.join(' / ')})` : 'Rep Room Number'}
            </label>
            {responsibleRooms.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {responsibleRooms.map((rm) => (
                  <button
                    key={rm}
                    type="button"
                    onClick={() => setRoomNumber(rm)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                      roomNumber.toLowerCase() === rm.toLowerCase()
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {rm}
                  </button>
                ))}
              </div>
            )}
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g. Room 7"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Representative Name
            </label>
            <input
              type="text"
              value={representativeName}
              onChange={(e) => setRepresentativeName(e.target.value)}
              placeholder="Full name of representative"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none"
              required
            />
          </div>
        </div>

        {/* Dynamic Student Cards */}
        <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              2. Students ({students.length})
            </p>
            <button
              type="button"
              onClick={addStudentRow}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold active:bg-emerald-800"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Student
            </button>
          </div>

          <div className="space-y-3">
            {students.map((student, idx) => (
              <div
                key={idx}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-emerald-800 bg-emerald-100 w-7 h-7 rounded-lg flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={student.student_name}
                    onChange={(e) => updateStudent(idx, 'student_name', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addStudentRow();
                      }
                    }}
                    placeholder={`Student ${idx + 1} name`}
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-emerald-600 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeStudentRow(idx)}
                    className="w-10 h-10 rounded-xl text-rose-500 bg-white border border-slate-200 flex items-center justify-center shrink-0 active:bg-rose-50"
                    aria-label="Remove student"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateStudent(idx, 'meal_preference', 'veg')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition ${
                      student.meal_preference === 'veg'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    <Leaf className="w-3.5 h-3.5" />
                    Veg
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStudent(idx, 'meal_preference', 'non_veg')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 transition ${
                      student.meal_preference === 'non_veg'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    <Drumstick className="w-3.5 h-3.5" />
                    Non-Veg
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addStudentRow}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-emerald-300 text-emerald-800 font-bold text-xs active:bg-emerald-50 inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add Another Student
          </button>

          {/* Compact Mobile Live Totals */}
          <div className="grid grid-cols-3 gap-2 pt-2">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-center">
              <span className="text-[11px] font-bold text-emerald-800 block">Veg</span>
              <span className="text-xl font-extrabold text-emerald-700 tabular-nums">{counts.veg}</span>
            </div>
            <div className="rounded-xl bg-amber-50 p-2.5 text-center">
              <span className="text-[11px] font-bold text-amber-800 block">Non-Veg</span>
              <span className="text-xl font-extrabold text-amber-700 tabular-nums">{counts.nonVeg}</span>
            </div>
            <div className="rounded-xl bg-slate-900 p-2.5 text-center text-white">
              <span className="text-[11px] font-bold text-slate-300 block">Total</span>
              <span className="text-xl font-extrabold tabular-nums">{counts.total}</span>
            </div>
          </div>
        </div>

        {/* Full-Width Mobile Primary Submit Button */}
        {!isWindowOpen ? (
          <div className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-slate-200 text-slate-600 font-bold text-sm">
            <Lock className="w-4 h-4" />
            {mealType === 'lunch' ? 'Lunch' : 'Dinner'} Window CLOSED
          </div>
        ) : (
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-4 px-6 rounded-2xl bg-emerald-700 active:bg-emerald-800 text-white font-extrabold text-sm shadow-md transition"
          >
            <Eye className="w-4 h-4" />
            Preview &amp; Submit Meal List
          </button>
        )}
      </form>

      {/* Mobile Bottom-Sheet Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl max-h-[88dvh] flex flex-col shadow-2xl pb-safe">
            <div className="p-4 border-b border-slate-100 text-center">
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-3" />
              <h3 className="text-base font-extrabold text-slate-900">Confirm Submission</h3>
              <p className="text-xs text-slate-500">Verify details before saving</p>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5 bg-emerald-50 rounded-2xl p-3 border border-emerald-100">
                <div>
                  <span className="text-slate-500 block">Hostel</span>
                  <span className="font-bold text-slate-900">{isBoys ? 'Boys Hostel' : 'Girls Hostel'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Meal</span>
                  <span className="font-bold text-slate-900 uppercase">{mealType}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Room</span>
                  <span className="font-bold text-slate-900">{roomNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Representative</span>
                  <span className="font-bold text-slate-900">{representativeName}</span>
                </div>
              </div>

              <div className="flex items-center justify-between bg-slate-900 text-white rounded-xl px-4 py-2.5 font-bold">
                <span>Total: {counts.total}</span>
                <span className="text-emerald-300">Veg: {counts.veg}</span>
                <span className="text-amber-300">Non-Veg: {counts.nonVeg}</span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl max-h-52 overflow-y-auto">
                {students.map((st, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2">
                    <span className="font-medium text-slate-800">
                      {idx + 1}. {st.student_name.trim()}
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

            <div className="p-4 border-t border-slate-100 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                disabled={submitting}
                className="py-3.5 rounded-2xl border border-slate-300 text-slate-700 text-xs font-bold"
              >
                Edit List
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Saving...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
