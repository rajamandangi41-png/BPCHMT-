import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { CheckCircle2, Database, MessageSquare, Save, Send, Settings, Sparkles } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function SettingsPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);

  // Telegram state
  const [telegramToken, setTelegramToken] = useState('');
  const [hasTelegramToken, setHasTelegramToken] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramEnabled, setTelegramEnabled] = useState(true);
  const [detectingChat, setDetectingChat] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);

  // WhatsApp & Scheduler state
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
        setHasTelegramToken(Boolean(res.telegram?.hasBotToken));
        setTelegramChatId(res.telegram?.chatId || '');
        setTelegramEnabled(res.telegram?.enabled !== false);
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
        telegram_chat_id: telegramChatId,
        telegram_enabled: telegramEnabled,
      };
      if (accessToken.trim()) {
        payload.whatsapp_access_token = accessToken.trim();
      }
      if (telegramToken.trim()) {
        payload.telegram_bot_token = telegramToken.trim();
      }
      const res = await api.adminUpdateSettings(payload);
      setManagerPhone(res.whatsapp?.managerPhone || '');
      setPhoneNumberId(res.whatsapp?.phoneNumberId || '');
      setHasAccessToken(Boolean(res.whatsapp?.hasAccessToken));
      setHasTelegramToken(Boolean(res.telegram?.hasBotToken));
      setTelegramChatId(res.telegram?.chatId || '');
      setAccessToken('');
      setTelegramToken('');
      setSavedMsg('Configuration saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDetectChatId = async () => {
    setError('');
    setSavedMsg('');
    setDetectingChat(true);
    try {
      const res = await api.adminDetectTelegramChat(telegramToken.trim());
      setTelegramChatId(res.chatId);
      setSavedMsg(`Detected ${res.title} (Chat ID: ${res.chatId}). Tap Save Configuration below.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetectingChat(false);
    }
  };

  const handleTestTelegram = async () => {
    setError('');
    setSavedMsg('');
    setTestingTelegram(true);
    try {
      const res = await api.adminTestTelegram({
        bot_token: telegramToken.trim(),
        chat_id: telegramChatId.trim(),
      });
      setSavedMsg(res.message || 'Test message delivered to Telegram!');
    } catch (err) {
      setError(err.message);
    } finally {
      setTestingTelegram(false);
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
      <form onSubmit={handleSave} className="space-y-4">
        <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">System Settings</h1>
              <p className="text-xs text-slate-500">Telegram, WhatsApp &amp; IST scheduler</p>
            </div>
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
        </div>

        {/* Free Automatic Telegram Bot Card */}
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-extrabold text-slate-900">Telegram Auto-Reports (Free)</h2>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                hasTelegramToken && telegramChatId
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {hasTelegramToken && telegramChatId ? 'READY' : 'SETUP'}
            </span>
          </div>

          <div className="bg-emerald-50/80 border border-emerald-100 rounded-xl p-3 text-[11px] text-emerald-950 space-y-1">
            <p className="font-bold">2-Minute Setup:</p>
            <p>1. Open Telegram → search <b>@BotFather</b> → send <b>/newbot</b> → copy the token.</p>
            <p>2. Open your new bot (or add it to your hostel group) and send <b>Hi</b>.</p>
            <p>3. Paste the token below, tap <b>Auto-Detect</b>, then <b>Save Configuration</b>.</p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Telegram Bot Token {hasTelegramToken && <span className="text-emerald-700">(Saved on server)</span>}
            </label>
            <input
              type="password"
              value={telegramToken}
              onChange={(e) => setTelegramToken(e.target.value)}
              placeholder={hasTelegramToken ? 'Leave blank to keep saved token' : '123456789:ABCdef...'}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Telegram Chat ID (Manager or Group)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="e.g. 987654321 or -100..."
                className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
              <button
                type="button"
                onClick={handleDetectChatId}
                disabled={detectingChat}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {detectingChat ? '...' : 'Auto-Detect'}
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200">
            <span className="text-xs font-bold text-slate-800">Enable Telegram Delivery</span>
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => setTelegramEnabled(e.target.checked)}
              className="w-5 h-5 accent-emerald-700"
            />
          </label>

          <button
            type="button"
            onClick={handleTestTelegram}
            disabled={testingTelegram}
            className="w-full py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-extrabold"
          >
            {testingTelegram ? 'Sending Test...' : 'Send Test Telegram Message'}
          </button>
        </div>

        {/* WhatsApp Cloud API Card */}
        <div className="bg-white rounded-2xl border border-emerald-100 p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900">
              <MessageSquare className="w-4 h-4 text-emerald-700" />
              WhatsApp Settings (Optional Cloud API)
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                phoneNumberId && hasAccessToken && managerPhone
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {phoneNumberId && hasAccessToken && managerPhone ? 'API READY' : '1-TAP ONLY'}
            </span>
          </div>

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
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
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
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>

          <button
            type="button"
            onClick={handleTestWhatsapp}
            disabled={testingWa}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 text-xs font-bold"
          >
            <Send className="w-3.5 h-3.5" />
            {testingWa ? 'Sending Test...' : 'Send Test WhatsApp Message'}
          </button>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200">
            <div>
              <p className="text-xs font-bold text-slate-800">Use Approved WhatsApp Template</p>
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
        </div>
      </form>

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
