const ADMIN_TOKEN_KEY = 'bpchmt_admin_token';

export function getStoredToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.data = data;
    throw err;
  }
  return data;
}

export async function downloadAuthorizedFile(path, filename) {
  const token = getStoredToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Download failed.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  getDashboardSummary: () => request('/api/dashboard/summary'),
  getTimetable: () => request('/api/timetable'),
  submitMealList: (payload) => request('/api/submissions', { method: 'POST', body: payload }),
  getSubmissionReceipt: (id) => request(`/api/submissions/${id}`),
  getHistory: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/api/history${qs ? `?${qs}` : ''}`);
  },
  getReports: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/api/reports${qs ? `?${qs}` : ''}`);
  },

  adminLogin: (email, password) =>
    request('/api/admin/login', { method: 'POST', body: { email, password } }),
  adminMe: () => request('/api/admin/me', { auth: true }),
  adminOverview: (date) =>
    request(`/api/admin/overview${date ? `?date=${encodeURIComponent(date)}` : ''}`, { auth: true }),
  adminEditSubmission: (id, payload) =>
    request(`/api/admin/submissions/${id}`, { method: 'PUT', body: payload, auth: true }),
  adminDeleteSubmission: (id, reason) =>
    request(`/api/admin/submissions/${id}`, { method: 'DELETE', body: { reason }, auth: true }),
  adminGenerateReport: (payload) =>
    request('/api/admin/reports/generate', { method: 'POST', body: payload, auth: true }),
  adminRetryWhatsapp: (reportId) =>
    request(`/api/admin/reports/${reportId}/retry-whatsapp`, { method: 'POST', auth: true }),
  adminRetryTelegram: (reportId) =>
    request(`/api/admin/reports/${reportId}/retry-telegram`, { method: 'POST', auth: true }),
  adminGetWhatsappLogs: () => request('/api/admin/whatsapp-logs', { auth: true }),
  adminGetTelegramLogs: () => request('/api/admin/telegram-logs', { auth: true }),
  adminTestWhatsapp: (payload) =>
    request('/api/admin/whatsapp/test', { method: 'POST', body: payload, auth: true }),
  adminDetectTelegramChat: (bot_token) =>
    request('/api/admin/telegram/detect-chat', { method: 'POST', body: { bot_token }, auth: true }),
  adminTestTelegram: (payload) =>
    request('/api/admin/telegram/test', { method: 'POST', body: payload, auth: true }),
  adminGetAuditLogs: () => request('/api/admin/audit-logs', { auth: true }),
  adminGetSettings: () => request('/api/admin/settings', { auth: true }),
  adminUpdateSettings: (payload) =>
    request('/api/admin/settings', { method: 'PUT', body: payload, auth: true }),
  adminRunSchedulerCheck: () =>
    request('/api/admin/scheduler/run-check', { method: 'POST', auth: true }),
  adminDownloadPdf: (reportId, filename) =>
    downloadAuthorizedFile(`/api/admin/reports/${reportId}/pdf`, filename),
  adminDownloadExcel: (params = {}, filename = 'BPCHMT_Meal_Records.xlsx') => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return downloadAuthorizedFile(`/api/admin/export/excel${qs ? `?${qs}` : ''}`, filename);
  },
};
