import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, MessageCircle, RefreshCw, Send } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function DailyReportsPage() {
  const { isAuthenticated } = useAuth();
  const [reports, setReports] = useState([]);
  const [managerPhone, setManagerPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);
  const [actionMsg, setActionMsg] = useState('');

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.getReports({ limit: 30 });
      setReports(res.reports || []);
      if (isAuthenticated) {
        const settings = await api.adminGetSettings().catch(() => null);
        if (settings?.whatsapp?.managerPhone) {
          setManagerPhone(settings.whatsapp.managerPhone);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, [isAuthenticated]);

  const handleCopy = async (report) => {
    await navigator.clipboard.writeText(report.report_text);
    setCopiedId(report.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const buildWhatsappShareUrl = (reportText) => {
    const encoded = encodeURIComponent(reportText);
    return managerPhone ? `https://wa.me/${managerPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  };

  const handleDownloadPdf = async (report) => {
    setActionMsg('');
    try {
      await api.adminDownloadPdf(report.id, `BPCHMT_${report.report_date}_${report.meal_type}.pdf`);
    } catch (err) {
      setActionMsg(err.message);
    }
  };

  const handleRetryWhatsapp = async (report) => {
    setActionMsg('');
    try {
      const res = await api.adminRetryWhatsapp(report.id);
      setActionMsg(res.message || 'WhatsApp retry processed.');
    } catch (err) {
      setActionMsg(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Daily Reports</h1>
            <p className="text-xs text-slate-500">Combined 8 AM &amp; 4 PM IST reports</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadReports}
          className="p-2.5 rounded-xl border border-emerald-200 text-emerald-800 active:bg-emerald-50"
          aria-label="Refresh"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {actionMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs font-semibold text-emerald-900">
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading reports...</div>
      ) : reports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          No daily reports generated yet.
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <div key={report.id} className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
              <div className="p-4 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700 text-white uppercase mr-1.5">
                    {report.meal_type}
                  </span>
                  <span className="font-extrabold text-sm text-slate-900">
                    {report.report_snapshot?.displayDate || report.report_date}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">{report.generated_at_ist}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Total</span>
                  <span className="text-xl font-extrabold text-emerald-800 tabular-nums">
                    {report.grand_total}
                  </span>
                </div>
              </div>

              <div className="p-3 grid grid-cols-3 gap-2 text-center border-b border-slate-100 text-[11px]">
                <div className="bg-slate-50 rounded-xl p-2">
                  <span className="text-slate-500 block">Boys</span>
                  <span className="font-extrabold text-slate-900">{report.boys_total}</span>
                </div>
                <div className="bg-slate-50 rounded-xl p-2">
                  <span className="text-slate-500 block">Girls</span>
                  <span className="font-extrabold text-slate-900">{report.girls_total}</span>
                </div>
                <div className="bg-slate-50 rounded-xl p-2">
                  <span className="text-slate-500 block">Veg / NV</span>
                  <span className="font-extrabold text-emerald-700">{report.total_veg}</span> /{' '}
                  <span className="font-extrabold text-amber-700">{report.total_non_veg}</span>
                </div>
              </div>

              <pre className="p-3.5 bg-slate-900 text-emerald-50 text-[11px] font-mono whitespace-pre-wrap overflow-x-auto max-h-64">
                {report.report_text}
              </pre>

              <div className="p-3 bg-white border-t border-slate-100 flex flex-wrap gap-2">
                <a
                  href={buildWhatsappShareUrl(report.report_text)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold active:bg-emerald-700"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send on WhatsApp
                </a>

                <button
                  type="button"
                  onClick={() => handleCopy(report)}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                >
                  {copiedId === report.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === report.id ? 'Copied' : 'Copy'}
                </button>

                {isAuthenticated && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(report)}
                      className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-emerald-800 text-white text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRetryWhatsapp(report)}
                      className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      API Retry
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
