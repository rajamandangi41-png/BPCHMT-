/**
 * Official WhatsApp Business Cloud API Integration Module.
 * Never exposes access tokens to frontend or database logs.
 */
export function normalizePhoneNumber(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  // Default Indian 10-digit mobile numbers to 91 country code if omitted
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export class WhatsappService {
  constructor({ repo, config, fetchImpl = globalThis.fetch }) {
    this.repo = repo;
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  async getEffectiveConfig() {
    const settings = await this.repo.getAllSettings();
    const managerPhoneSetting = settings.manager_whatsapp_number?.value?.phone;
    const useTemplateSetting = settings.whatsapp_use_template?.value?.enabled;
    const templateNameSetting = settings.whatsapp_template_name?.value?.name;
    const templateLangSetting = settings.whatsapp_template_lang?.value?.lang;

    const managerPhone = normalizePhoneNumber(
      managerPhoneSetting !== undefined ? managerPhoneSetting : this.config.whatsapp.managerPhone
    );
    const useTemplate =
      useTemplateSetting !== undefined ? Boolean(useTemplateSetting) : Boolean(this.config.whatsapp.useTemplate);
    const templateName =
      templateNameSetting !== undefined ? String(templateNameSetting) : this.config.whatsapp.templateName;
    const templateLang =
      templateLangSetting !== undefined ? String(templateLangSetting) : this.config.whatsapp.templateLang;

    const phoneNumberIdSetting = settings.whatsapp_phone_number_id?.value?.id;
    const accessTokenSetting = settings.whatsapp_access_token?.value?.token;

    const phoneNumberId = String(phoneNumberIdSetting || this.config.whatsapp.phoneNumberId || '').trim();
    const accessToken = String(accessTokenSetting || this.config.whatsapp.accessToken || '').trim();
    const apiVersion = this.config.whatsapp.apiVersion || 'v21.0';

    const isConfigured = Boolean(phoneNumberId && accessToken && managerPhone);

    return {
      apiVersion,
      phoneNumberId,
      hasAccessToken: Boolean(accessToken),
      accessToken,
      managerPhone,
      useTemplate,
      templateName,
      templateLang,
      isConfigured,
    };
  }

  async getPublicStatus() {
    const eff = await this.getEffectiveConfig();
    return {
      isConfigured: eff.isConfigured,
      hasPhoneNumberId: Boolean(eff.phoneNumberId),
      phoneNumberId: eff.phoneNumberId,
      hasAccessToken: eff.hasAccessToken,
      managerPhone: eff.managerPhone,
      useTemplate: eff.useTemplate,
      templateName: eff.templateName,
      templateLang: eff.templateLang,
      apiVersion: eff.apiVersion,
    };
  }

  async sendTestMessage({ phoneNumberId: overrideId, accessToken: overrideToken, managerPhone: overridePhone } = {}) {
    const eff = await this.getEffectiveConfig();
    const phoneNumberId = String(overrideId || eff.phoneNumberId || '').trim();
    const accessToken = String(overrideToken || eff.accessToken || '').trim();
    const managerPhone = normalizePhoneNumber(overridePhone || eff.managerPhone);

    if (!phoneNumberId || !accessToken || !managerPhone) {
      throw new Error('Phone Number ID, Access Token, and Manager WhatsApp Number are all required.');
    }

    const endpoint = `https://graph.facebook.com/${eff.apiVersion}/${phoneNumberId}/messages`;
    const body = eff.useTemplate
      ? {
          messaging_product: 'whatsapp',
          to: managerPhone,
          type: 'template',
          template: { name: 'hello_world', language: { code: 'en_US' } },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: managerPhone,
          type: 'text',
          text: {
            preview_url: false,
            body: 'BPCHMT Hostel Meal Management connected! Daily Lunch (8:00 AM IST) and Dinner (4:00 PM IST) reports will arrive here.',
          },
        };

    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });

    const responseJson = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errMsg = responseJson?.error?.message || `WhatsApp Cloud API returned HTTP ${response.status}`;
      throw new Error(errMsg);
    }

    return {
      ok: true,
      messageId: responseJson?.messages?.[0]?.id || null,
    };
  }

  _buildMessagePayload(report, eff) {
    if (eff.useTemplate) {
      return {
        mode: 'template',
        body: {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: eff.managerPhone,
          type: 'template',
          template: {
            name: eff.templateName,
            language: { code: eff.templateLang || 'en' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: report.report_snapshot?.displayDate || report.report_date },
                  { type: 'text', text: String(report.meal_type || '').toUpperCase() },
                  { type: 'text', text: String(report.boys_total) },
                  { type: 'text', text: String(report.girls_total) },
                  { type: 'text', text: String(report.grand_total) },
                ],
              },
            ],
          },
        },
      };
    }

    return {
      mode: 'text',
      body: {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: eff.managerPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: report.report_text,
        },
      },
    };
  }

  async sendReport(report, { isRetry = false } = {}) {
    const alreadySent = await this.repo.hasSuccessfulWhatsappDelivery(report.id);
    if (alreadySent) {
      return {
        status: 'already_sent',
        skipped: true,
        message: 'Report was already successfully delivered to WhatsApp. Duplicate send prevented.',
      };
    }

    const eff = await this.getEffectiveConfig();

    if (!eff.isConfigured) {
      const missing = [];
      if (!eff.phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
      if (!eff.hasAccessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
      if (!eff.managerPhone) missing.push('WHATSAPP_MANAGER_PHONE');

      const log = await this.repo.createWhatsappLog({
        report_id: report.id,
        recipient_phone: eff.managerPhone || null,
        delivery_mode: 'unconfigured',
        status: 'skipped_unconfigured',
        error_message: `WhatsApp Business Cloud API not fully configured (missing: ${missing.join(', ')}).`,
        request_payload: { isRetry, missing },
        response_payload: null,
      });

      return { status: 'skipped_unconfigured', log };
    }

    const { mode, body } = this._buildMessagePayload(report, eff);
    const endpoint = `https://graph.facebook.com/${eff.apiVersion}/${eff.phoneNumberId}/messages`;

    try {
      const response = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${eff.accessToken}`,
        },
        body: JSON.stringify(body),
      });

      const responseJson = await response.json().catch(() => ({}));

      if (!response.ok) {
        const errMsg =
          responseJson?.error?.message || `WhatsApp Cloud API returned HTTP ${response.status}`;
        const log = await this.repo.createWhatsappLog({
          report_id: report.id,
          recipient_phone: eff.managerPhone,
          delivery_mode: mode,
          status: 'failed',
          error_message: errMsg,
          request_payload: body,
          response_payload: responseJson,
        });
        return { status: 'failed', error: errMsg, log };
      }

      const providerMessageId = responseJson?.messages?.[0]?.id || null;
      const log = await this.repo.createWhatsappLog({
        report_id: report.id,
        recipient_phone: eff.managerPhone,
        delivery_mode: mode,
        status: 'sent',
        provider_message_id: providerMessageId,
        error_message: null,
        request_payload: body,
        response_payload: responseJson,
      });

      return { status: 'sent', providerMessageId, log };
    } catch (err) {
      const log = await this.repo.createWhatsappLog({
        report_id: report.id,
        recipient_phone: eff.managerPhone,
        delivery_mode: mode,
        status: 'failed',
        error_message: err.message || 'Network error calling WhatsApp Cloud API',
        request_payload: body,
        response_payload: null,
      });
      return { status: 'failed', error: err.message, log };
    }
  }
}
