import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function AdminDashboardPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [selectedDate, setSelectedDate] = useState('');
  const [overview, setOverview] = useState(null);
  const [whatsappLogs, setWhatsappLogs] = useState([]);
  const [telegramLogs, setTelegramLogs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('submissions');
  const [hostelFilter, setHostelFilter] = useState('all');
  const [mealFilter, setMealFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Edit Modal state
  const [editingSub, setEditingSub] = useState(null);
  const [editRoom, setEditRoom] = useState('');
  const [editRep, setEditRep] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editStudents, setEditStudents] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete reason modal (avoids window.prompt on mobile webviews)
  const [deletingSub, setDeletingSub] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');

  const loadAll = async (dateOverride = selectedDate) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [ov, wLogs, tLogs, aLogs] = await Promise.all([
        api.adminOverview(dateOverride),
        api.adminGetWhatsappLogs(),
        api.adminGetTelegramLogs(),
        api.adminGetAuditLogs(),
      ]);
      setOverview(ov);
      if (!dateOverride && ov.selectedDate) {
        setSelectedDate(ov.selectedDate);
      }
      setWhatsappLogs(wLogs.logs || []);
      setTelegramLogs(tLogs.logs || []);
      setAuditLogs(aLogs.logs || []);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAll(selectedDate);
    }
  }, [isAuthenticated, selectedDate]);

  if (authLoading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Verifying session...</div>;
  }
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleGenerateReport = async (mealType) => {
    setBannerMsg('');
    setErrorMsg('');
    try {
      const res = await api.adminGenerateReport({
        report_date: selectedDate || overview.selectedDate,
        meal_type: mealType,
        overwrite: true,
        send_whatsapp: true,
      });
      setBannerMsg(
        `${mealType.toUpperCase()} report generated (${res.report?.grand_total} meals). Telegram: ${res.telegram?.status || 'n/a'} • WhatsApp: ${res.whatsapp?.status || 'done'}.`
      );
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRetryTelegram = async (reportId) => {
    setBannerMsg('');
    setErrorMsg('');
    try {
      const res = await api.adminRetryTelegram(reportId);
      setBannerMsg(res.message || 'Telegram delivery processed.');
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRetryWhatsapp = async (reportId) => {
    setBannerMsg('');
    setErrorMsg('');
    try {
      const res = await api.adminRetryWhatsapp(reportId);
      setBannerMsg(res.message || 'WhatsApp retry processed.');
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDownloadPdf = async (report) => {
    try {
      await api.adminDownloadPdf(report.id, `BPCHMT_${report.report_date}_${report.meal_type}.pdf`);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleExportExcel = async () => {
    try {
      await api.adminDownloadExcel(
        {
          date: selectedDate || overview?.selectedDate,
          meal_type: mealFilter === 'all' ? '' : mealFilter,
          hostel: hostelFilter === 'all' ? '' : hostelFilter,
        },
        `BPCHMT_Meals_${selectedDate || 'export'}.xlsx`
      );
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRunScheduler = async () => {
    setBannerMsg('');
    setErrorMsg('');
    try {
      const res = await api.adminRunSchedulerCheck();
      setBannerMsg(`Scheduler checked at IST ${res.result?.istTime || ''}.`);
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const openEditModal = (sub) => {
    setEditingSub(sub);
    setEditRoom(sub.room_number);
    setEditRep(sub.representative_name);
    setEditReason('');
    setEditStudents((sub.students || []).map((s) => ({ student_name: s.student_name, meal_preference: s.meal_preference })));
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    setErrorMsg('');
    try {
      await api.adminEditSubmission(editingSub.id, {
        room_number: editRoom,
        representative_name: editRep,
        reason: editReason,
        students: editStudents,
      });
      setEditingSub(null);
      setBannerMsg('Submission updated and logged.');
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (e) => {
    e.preventDefault();
    if (!deletingSub || deleteReason.trim().length < 2) return;
    try {
      await api.adminDeleteSubmission(deletingSub.id, deleteReason.trim());
      setDeletingSub(null);
      setDeleteReason('');
      setBannerMsg('Submission deleted and logged.');
      await loadAll(selectedDate);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const filteredSubmissions = (overview?.submissions || []).filter((s) => {
    if (hostelFilter !== 'all' && s.hostel !== hostelFilter) return false;
    if (mealFilter !== 'all' && s.meal_type !== mealFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Mobile Header Controls */}
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Admin Dashboard</h1>
            <p className="text-xs text-slate-500">Manage lists, exports &amp; WhatsApp</p>
          </div>
          <button
            type="button"
            onClick={() => loadAll(selectedDate)}
            className="w-10 h-10 rounded-xl border border-slate-200 flex items-center justify-center active:bg-slate-50"
            aria-label="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-700' : 'text-slate-600'}`} />
          </button>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-semibold"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-extrabold active:bg-emerald-800"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
          <Link
            to="/admin/settings"
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-extrabold"
          >
            <Settings className="w-4 h-4" />
            Settings
          </Link>
        </div>
      </div>

      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          {bannerMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Lunch & Dinner Admin Cards */}
      {overview &&
        ['lunch', 'dinner'].map((mealKey) => {
          const m = overview.meals[mealKey];
          return (
            <div key={mealKey} className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 uppercase">{mealKey}</h2>
                  <p className="text-[11px] text-slate-500">
                    Scheduled: {m.responsibleRooms.join(' & ')}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    m.window?.isOpen ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {m.window?.status || 'CLOSED'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <span className="text-[11px] text-emerald-800 block font-semibold">Veg</span>
                  <span className="text-xl font-extrabold text-emerald-700 tabular-nums">{m.totalVeg}</span>
                </div>
                <div className="rounded-xl bg-amber-50 p-2.5">
                  <span className="text-[11px] text-amber-800 block font-semibold">Non-Veg</span>
                  <span className="text-xl font-extrabold text-amber-700 tabular-nums">{m.totalNonVeg}</span>
                </div>
                <div className="rounded-xl bg-slate-900 text-white p-2.5">
                  <span className="text-[11px] text-slate-300 block font-semibold">Total</span>
                  <span className="text-xl font-extrabold tabular-nums">{m.grandTotal}</span>
                </div>
              </div>

              <div className="text-xs space-y-1 bg-slate-50 rounded-xl p-3 border border-slate-100">
                <div className="flex justify-between">
                  <span className="text-slate-500">Boys ({m.boysTotal}) • Girls ({m.girlsTotal})</span>
                  <span className="font-semibold text-slate-800">
                    {m.submittedBoysRooms.join(', ') || 'No rooms'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Missing Rooms:</span>
                  <span className={`font-bold ${m.missingBoysRooms.length ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {m.missingBoysRooms.length ? m.missingBoysRooms.join(', ') : 'None'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Telegram:</span>
                  <span className="font-bold text-slate-800">
                    {m.latestTelegramLog ? m.latestTelegramLog.status.toUpperCase() : 'Not sent'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">WhatsApp API:</span>
                  <span className="font-bold text-slate-800">
                    {m.latestWhatsappLog ? m.latestWhatsappLog.status.toUpperCase() : 'Not sent'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateReport(mealKey)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-700 text-white text-xs font-bold active:bg-emerald-800"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {m.report ? 'Regenerate' : 'Generate Report'}
                </button>
                {m.report && (
                  <>
                    <a
                      href={
                        overview?.whatsappStatus?.managerPhone
                          ? `https://wa.me/${overview.whatsappStatus.managerPhone}?text=${encodeURIComponent(m.report.report_text)}`
                          : `https://wa.me/?text=${encodeURIComponent(m.report.report_text)}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    {m.latestTelegramLog?.status !== 'sent' && (
                      <button
                        type="button"
                        onClick={() => handleRetryTelegram(m.report.id)}
                        className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-bold"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Telegram
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(m.report)}
                      className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    {m.latestWhatsappLog?.status !== 'sent' && (
                      <button
                        type="button"
                        onClick={() => handleRetryWhatsapp(m.report.id)}
                        className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Retry WA
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}

      {/* Scrollable Mobile Pill Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'submissions', label: 'Submissions', icon: FileText },
          { id: 'telegram', label: 'Telegram', icon: Send },
          { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
          { id: 'scheduler', label: 'Scheduler', icon: Activity },
          { id: 'audit', label: 'Audit Logs', icon: History },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap border transition ${
              activeTab === id
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="space-y-3">
        {activeTab === 'submissions' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={hostelFilter}
                onChange={(e) => setHostelFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="all">All Hostels</option>
                <option value="boys">Boys Hostel</option>
                <option value="girls">Girls Hostel</option>
              </select>
              <select
                value={mealFilter}
                onChange={(e) => setMealFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="all">All Meals</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
              </select>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                No submissions for selected date/filters.
              </div>
            ) : (
              filteredSubmissions.map((sub) => (
                <div key={sub.id} className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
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
                        {sub.status === 'edited' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            EDITED
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Rep: {sub.representative_name} • {sub.total_students} ({sub.veg_count}V / {sub.non_veg_count}NV)
                      </p>
                      <p className="text-[11px] text-slate-400">{sub.submitted_at_ist}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(sub)}
                        className="p-2 rounded-xl border border-emerald-200 text-emerald-800 bg-emerald-50"
                        aria-label="Edit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingSub(sub);
                          setDeleteReason('');
                        }}
                        className="p-2 rounded-xl border border-rose-200 text-rose-700 bg-rose-50"
                        aria-label="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(sub.students || []).map((st, i) => (
                      <span
                        key={st.id || i}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border ${
                          st.meal_preference === 'veg'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        {i + 1}. {st.student_name} ({st.meal_preference === 'veg' ? 'V' : 'NV'})
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === 'telegram' &&
          (telegramLogs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No Telegram delivery logs yet. Configure your bot in Settings.
            </div>
          ) : (
            telegramLogs.map((log) => (
              <div key={log.id} className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      log.status === 'sent'
                        ? 'bg-emerald-100 text-emerald-800'
                        : log.status === 'failed'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {log.status.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-400">{log.created_at_ist}</span>
                </div>
                <p className="text-slate-700">
                  Chat ID: <span className="font-bold">{log.chat_id || 'Not set'}</span>
                </p>
                {(log.provider_message_id || log.error_message) && (
                  <p className="text-[11px] text-slate-500 break-words">
                    {log.provider_message_id ? `Message ID: ${log.provider_message_id}` : log.error_message}
                  </p>
                )}
                {log.status !== 'sent' && (
                  <button
                    type="button"
                    onClick={() => handleRetryTelegram(log.report_id)}
                    className="w-full py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs"
                  >
                    Retry Telegram Delivery
                  </button>
                )}
              </div>
            ))
          ))}

        {activeTab === 'whatsapp' &&
          (whatsappLogs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No WhatsApp delivery logs yet.
            </div>
          ) : (
            whatsappLogs.map((log) => (
              <div key={log.id} className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      log.status === 'sent'
                        ? 'bg-emerald-100 text-emerald-800'
                        : log.status === 'failed'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {log.status.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-400">{log.created_at_ist}</span>
                </div>
                <p className="text-slate-700">
                  To: <span className="font-bold">{log.recipient_phone || 'Not set'}</span> ({log.delivery_mode})
                </p>
                {(log.provider_message_id || log.error_message) && (
                  <p className="text-[11px] text-slate-500 break-words">
                    {log.provider_message_id || log.error_message}
                  </p>
                )}
                {log.status !== 'sent' && (
                  <button
                    type="button"
                    onClick={() => handleRetryWhatsapp(log.report_id)}
                    className="w-full py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs"
                  >
                    Retry Delivery
                  </button>
                )}
              </div>
            ))
          ))}

        {activeTab === 'scheduler' && overview && (
          <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2">
              <p className="font-extrabold text-sm text-emerald-950">
                Scheduler: {overview.schedulerStatus?.active ? 'RUNNING' : 'STOPPED'}
              </p>
              <p className="text-xs text-emerald-800">
                Last Run: {overview.schedulerStatus?.lastRunAt || 'Pending'}
              </p>
              <button
                type="button"
                onClick={handleRunScheduler}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Run Deadline Check Now
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">Recent Executions</p>
              {(overview.schedulerStatus?.recentExecutions || []).length === 0 ? (
                <p className="text-xs text-slate-500">No automated deadline executions yet.</p>
              ) : (
                overview.schedulerStatus.recentExecutions.map((ex, i) => (
                  <div key={i} className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between">
                    <span className="font-semibold">
                      {ex.date} • {String(ex.mealType || '').toUpperCase()} ({ex.generatedBy})
                    </span>
                    <span className="text-emerald-700 font-bold">{ex.whatsappStatus || ex.error}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'audit' &&
          (auditLogs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No audit events recorded yet.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="bg-white rounded-2xl border border-emerald-100 p-3.5 shadow-sm text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-900">{log.action}</span>
                  <span className="text-[11px] text-slate-400">{log.created_at_ist}</span>
                </div>
                <p className="text-slate-700">
                  {log.admin_email} — <span className="italic">{log.reason}</span>
                </p>
              </div>
            ))
          ))}
      </div>

      {/* Bottom-Sheet Edit Modal */}
      {editingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end justify-center">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white w-full max-w-md rounded-t-3xl max-h-[90dvh] flex flex-col shadow-2xl pb-safe"
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Edit Submission</h3>
              <button type="button" onClick={() => setEditingSub(null)} className="p-1.5 rounded-full bg-slate-100 text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Room</label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rep Name</label>
                  <input
                    type="text"
                    value={editRep}
                    onChange={(e) => setEditRep(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Audit Reason *</label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Reason for correction"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">Students ({editStudents.length})</span>
                  <button
                    type="button"
                    onClick={() => setEditStudents((p) => [...p, { student_name: '', meal_preference: 'veg' }])}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {editStudents.map((st, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={st.student_name}
                      onChange={(e) =>
                        setEditStudents((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, student_name: e.target.value } : row))
                        )
                      }
                      className="flex-1 min-w-0 rounded-xl border border-slate-300 px-2.5 py-2 text-base"
                      required
                    />
                    <select
                      value={st.meal_preference}
                      onChange={(e) =>
                        setEditStudents((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, meal_preference: e.target.value } : row))
                        )
                      }
                      className="rounded-xl border border-slate-300 px-2 py-2 text-xs font-bold"
                    >
                      <option value="veg">Veg</option>
                      <option value="non_veg">NV</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setEditStudents((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                      }
                      className="p-2 text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="py-3 rounded-2xl border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="py-3 rounded-2xl bg-emerald-700 text-white text-xs font-extrabold"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom-Sheet Delete Confirmation Modal */}
      {deletingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end justify-center">
          <form
            onSubmit={handleConfirmDelete}
            className="bg-white w-full max-w-md rounded-t-3xl p-5 space-y-3 shadow-2xl pb-safe"
          >
            <h3 className="text-base font-extrabold text-rose-800">Delete Submission?</h3>
            <p className="text-xs text-slate-600">
              {deletingSub.room_number} ({deletingSub.hostel} • {deletingSub.meal_type}). Enter audit reason:
            </p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Reason for deletion"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
              required
              minLength={2}
            />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingSub(null)}
                className="py-3 rounded-2xl border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="py-3 rounded-2xl bg-rose-700 text-white text-xs font-extrabold"
              >
                Delete Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
