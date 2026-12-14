import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Database, MessageSquare, Save, Send, Settings } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SettingsPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);

  const [managerPhone, setManagerPhone] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [hasAccessToken, setHasAccessToken] = useState(false);
  const [useTemplate, setUseTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('hostel_meal_report');
  const [templateLang, setTemplateLang] = useState('en');
  const [schedulerEnabled, setSchedulerEnabled] = useState(true);

  const [meta, setMeta] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testingWa, setTestingWa] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .adminGetSettings()
      .then((res) => {
        setManagerPhone(res.whatsapp?.managerPhone || '');
        setPhoneNumberId(res.whatsapp?.phoneNumberId || '');
        setHasAccessToken(Boolean(res.whatsapp?.hasAccessToken));
        setUseTemplate(Boolean(res.whatsapp?.useTemplate));
        setTemplateName(res.whatsapp?.templateName || 'hostel_meal_report');
        setTemplateLang(res.whatsapp?.templateLang || 'en');
        setSchedulerEnabled(Boolean(res.schedulerEnabled));
        setMeta(res);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  if (authLoading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Checking permissions...</div>;
  }
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      const payload = {
        manager_whatsapp_number: managerPhone,
        whatsapp_phone_number_id: phoneNumberId,
        whatsapp_use_template: useTemplate,
        whatsapp_template_name: templateName,
        whatsapp_template_lang: templateLang,
        scheduler_enabled: schedulerEnabled,
      };
      if (accessToken.trim()) {
        payload.whatsapp_access_token = accessToken.trim();
      }
      const res = await api.adminUpdateSettings(payload);
      setManagerPhone(res.whatsapp?.managerPhone || '');
      setPhoneNumberId(res.whatsapp?.phoneNumberId || '');
      setHasAccessToken(Boolean(res.whatsapp?.hasAccessToken));
      setAccessToken('');
      setSavedMsg('WhatsApp & scheduler settings saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTestWhatsapp = async () => {
    setError('');
    setSavedMsg('');
    setTestingWa(true);
    try {
      const res = await api.adminTestWhatsapp({
        phone_number_id: phoneNumberId.trim(),
        access_token: accessToken.trim(),
        manager_phone: managerPhone.trim(),
      });
      setSavedMsg(res.message || 'Test WhatsApp message sent!');
    } catch (err) {
      setError(err.message);
    } finally {
      setTestingWa(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-emerald-700 font-semibold text-sm">Loading settings...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">WhatsApp &amp; System Settings</h1>
              <p className="text-xs text-slate-500">Manager number &amp; WhatsApp Cloud API</p>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              phoneNumberId && hasAccessToken && managerPhone
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {phoneNumberId && hasAccessToken && managerPhone ? 'API READY' : 'SETUP'}
          </span>
        </div>

        {savedMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Hotel Manager WhatsApp Number (with 91)
            </label>
            <input
              type="tel"
              value={managerPhone}
              onChange={(e) => setManagerPhone(e.target.value)}
              placeholder="919876543210"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Used for both 1-tap &quot;Send on WhatsApp&quot; and automatic Cloud API delivery.
            </p>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-xs text-slate-800">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
              Official WhatsApp Business Cloud API
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Meta Phone Number ID
              </label>
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 1621833654347868"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                WhatsApp Access Token {hasAccessToken && <span className="text-emerald-700">(Saved on server)</span>}
              </label>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={hasAccessToken ? 'Leave blank to keep saved token' : 'Paste Meta EAA... token'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
              />
            </div>

            <button
              type="button"
              onClick={handleTestWhatsapp}
              disabled={testingWa}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-extrabold"
            >
              <Send className="w-3.5 h-3.5" />
              {testingWa ? 'Sending Test...' : 'Send Test WhatsApp Message'}
            </button>
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200">
            <div>
              <p className="text-xs font-bold text-slate-800">Use Approved Message Template</p>
              <p className="text-[11px] text-slate-500">Required outside 24h Meta care window</p>
            </div>
            <input
              type="checkbox"
              checked={useTemplate}
              onChange={(e) => setUseTemplate(e.target.checked)}
              className="w-5 h-5 accent-emerald-700 shrink-0"
            />
          </label>

          {useTemplate && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Template Name</label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lang Code</label>
                <input
                  type="text"
                  value={templateLang}
                  onChange={(e) => setTemplateLang(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
                />
              </div>
            </div>
          )}

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200">
            <div>
              <p className="text-xs font-bold text-slate-800">Automated IST Scheduler</p>
              <p className="text-[11px] text-slate-500">Auto-dispatch at 8:00 AM &amp; 4:00 PM IST</p>
            </div>
            <input
              type="checkbox"
              checked={schedulerEnabled}
              onChange={(e) => setSchedulerEnabled(e.target.checked)}
              className="w-5 h-5 accent-emerald-700 shrink-0"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-700 text-white text-sm font-extrabold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-1.5 text-xs">
        <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
          <Database className="w-4 h-4 text-emerald-700" />
          Storage &amp; Backups
        </div>
        <p className="text-slate-600">
          Backend: <span className="font-bold uppercase text-emerald-800">{meta?.storageMode}</span>. Enable Supabase PITR / daily backups in production and export Excel archives regularly.
        </p>
      </div>
    </div>
  );
}
