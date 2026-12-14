import crypto from 'crypto';
import { formatISTTimestamp } from '../utils/istTime.js';

const TELEGRAM_LOGS_KEY = 'telegram_delivery_logs';

/**
 * Official Telegram Bot API Integration Module.
 * Free automated delivery at 8:00 AM & 4:00 PM IST without Meta review delays.
 * Never exposes bot tokens to the frontend.
 */
export class TelegramService {
  constructor({ repo, config, fetchImpl = globalThis.fetch }) {
    this.repo = repo;
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async getEffectiveConfig() {
    const settings = await this.repo.getAllSettings();
    const tokenSetting = settings.telegram_bot_token?.value?.token;
    const chatIdSetting = settings.telegram_chat_id?.value?.chatId;
    const enabledSetting = settings.telegram_enabled?.value?.enabled;

    const botToken = String(tokenSetting || this.config.telegram?.botToken || '').trim();
    const chatId = String(
      chatIdSetting !== undefined ? chatIdSetting : this.config.telegram?.chatId || ''
    ).trim();
    const enabled = enabledSetting !== undefined ? Boolean(enabledSetting) : true;

    const isConfigured = Boolean(enabled && botToken && chatId);

    return {
      enabled,
      botToken,
      hasBotToken: Boolean(botToken),
      chatId,
      isConfigured,
    };
  }

  async getPublicStatus() {
    const eff = await this.getEffectiveConfig();
    return {
      enabled: eff.enabled,
      hasBotToken: eff.hasBotToken,
      chatId: eff.chatId,
      isConfigured: eff.isConfigured,
    };
  }

  async listLogs({ report_id, limit = 50 } = {}) {
    const settings = await this.repo.getAllSettings();
    const rawLogs = Array.isArray(settings[TELEGRAM_LOGS_KEY]?.value?.logs)
      ? settings[TELEGRAM_LOGS_KEY].value.logs
      : [];

    let list = rawLogs;
    if (report_id) {
      list = list.filter((l) => l.report_id === report_id);
    }
    return list.slice(0, limit).map((l) => ({
      ...l,
      created_at_ist: formatISTTimestamp(l.created_at),
      sent_at_ist: l.sent_at ? formatISTTimestamp(l.sent_at) : null,
    }));
  }

  async hasSuccessfulDelivery(reportId) {
    const logs = await this.listLogs({ report_id: reportId, limit: 50 });
    return logs.some((l) => l.status === 'sent');
  }

  async _appendLog(entry) {
    const settings = await this.repo.getAllSettings();
    const existing = Array.isArray(settings[TELEGRAM_LOGS_KEY]?.value?.logs)
      ? settings[TELEGRAM_LOGS_KEY].value.logs
      : [];

    const now = new Date().toISOString();
    const created = {
      id: crypto.randomUUID(),
      created_at: now,
      sent_at: entry.status === 'sent' ? now : null,
      ...entry,
    };

    const nextLogs = [created, ...existing].slice(0, 100);
    await this.repo.upsertSetting(TELEGRAM_LOGS_KEY, { logs: nextLogs });
    return created;
  }

  /**
   * Calls Telegram getUpdates to auto-detect the most recent user/group chat_id
   * that sent a message to the bot.
   */
  async detectLatestChatId(overrideBotToken = '') {
    const eff = await this.getEffectiveConfig();
    const token = String(overrideBotToken || eff.botToken || '').trim();
    if (!token) {
      throw new Error('Please paste your Telegram Bot Token first.');
    }

    const res = await this.fetchImpl(`https://api.telegram.org/bot${token}/getUpdates?limit=10`, {
      method: 'GET',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.description || 'Invalid Telegram Bot Token or Telegram API error.');
    }

    const updates = Array.isArray(data.result) ? data.result : [];
    for (let i = updates.length - 1; i >= 0; i -= 1) {
      const chat =
        updates[i]?.message?.chat ||
        updates[i]?.my_chat_member?.chat ||
        updates[i]?.channel_post?.chat;
      if (chat?.id !== undefined) {
        return {
          chatId: String(chat.id),
          title: chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || 'Telegram Chat',
          type: chat.type || 'private',
        };
      }
    }

    throw new Error(
      'No messages found yet. Open your bot in Telegram, tap Start (or send "Hi"), then tap Auto-Detect again.'
    );
  }

  async sendTestMessage({ botToken: overrideToken, chatId: overrideChatId } = {}) {
    const eff = await this.getEffectiveConfig();
    const token = String(overrideToken || eff.botToken || '').trim();
    const chatId = String(overrideChatId || eff.chatId || '').trim();

    if (!token || !chatId) {
      throw new Error('Both Bot Token and Chat ID are required to send a test message.');
    }

    const res = await this.fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: '✅ BPCHMT Hostel Meal Management connected!\nDaily Lunch (8:00 AM IST) and Dinner (4:00 PM IST) reports will arrive here automatically.',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram API returned HTTP ${res.status}`);
    }
    return { ok: true, messageId: data.result?.message_id || null };
  }

  async sendReport(report, { isRetry = false } = {}) {
    const alreadySent = await this.hasSuccessfulDelivery(report.id);
    if (alreadySent) {
      return {
        status: 'already_sent',
        skipped: true,
        message: 'Report was already delivered to Telegram. Duplicate send prevented.',
      };
    }

    const eff = await this.getEffectiveConfig();
    if (!eff.enabled) {
      return { status: 'disabled', skipped: true };
    }

    if (!eff.isConfigured) {
      const missing = [];
      if (!eff.hasBotToken) missing.push('TELEGRAM_BOT_TOKEN');
      if (!eff.chatId) missing.push('TELEGRAM_CHAT_ID');

      const log = await this._appendLog({
        report_id: report.id,
        chat_id: eff.chatId || null,
        status: 'skipped_unconfigured',
        error_message: `Telegram Bot not configured (missing: ${missing.join(', ')}).`,
        is_retry: isRetry,
      });
      return { status: 'skipped_unconfigured', log };
    }

    try {
      const res = await this.fetchImpl(`https://api.telegram.org/bot${eff.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: eff.chatId,
          text: report.report_text,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        const errMsg = data.description || `Telegram API returned HTTP ${res.status}`;
        const log = await this._appendLog({
          report_id: report.id,
          chat_id: eff.chatId,
          status: 'failed',
          error_message: errMsg,
          is_retry: isRetry,
        });
        return { status: 'failed', error: errMsg, log };
      }

      const providerMessageId = data.result?.message_id ? String(data.result.message_id) : null;
      const log = await this._appendLog({
        report_id: report.id,
        chat_id: eff.chatId,
        status: 'sent',
        provider_message_id: providerMessageId,
        error_message: null,
        is_retry: isRetry,
      });

      return { status: 'sent', providerMessageId, log };
    } catch (err) {
      const log = await this._appendLog({
        report_id: report.id,
        chat_id: eff.chatId,
        status: 'failed',
        error_message: err.message || 'Network error calling Telegram Bot API',
        is_retry: isRetry,
      });
      return { status: 'failed', error: err.message, log };
    }
  }
}
