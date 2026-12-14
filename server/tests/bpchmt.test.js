import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';
import { createRepository } from '../db/repository.js';
import { createApp, ensureDefaultAdmin } from '../app.js';

function makeTempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpchmt-test-'));
  return path.join(dir, 'test-db.json');
}

function makeConfig(overrides = {}) {
  return {
    rootDir: process.cwd(),
    port: 0,
    nodeEnv: 'test',
    isProd: false,
    frontendOrigin: 'http://localhost:5173',
    storageMode: 'local',
    localDataFile: makeTempDbPath(),
    supabaseUrl: '',
    supabaseServiceRoleKey: '',
    jwtSecret: 'test-jwt-secret-key-bpchmt',
    adminEmail: 'admin@bpchmt.edu',
    adminPassword: 'TestAdminPassword!23',
    adminName: 'Test Admin',
    whatsapp: {
      apiVersion: 'v21.0',
      phoneNumberId: '',
      accessToken: '',
      managerPhone: '',
      useTemplate: false,
      templateName: 'hostel_meal_report',
      templateLang: 'en',
      ...(overrides.whatsapp || {}),
    },
    enableScheduler: false,
    schedulerPollIntervalMs: 60000,
    ...overrides,
  };
}

async function startTestServer({ istIso, whatsapp = {}, fetchImpl } = {}) {
  let currentNow = new Date(istIso);
  const config = makeConfig({ whatsapp });
  const repo = createRepository(config);
  await ensureDefaultAdmin(repo, config);

  const { app, scheduler, reportService, whatsappService } = createApp({
    repo,
    config,
    nowProvider: () => currentNow,
    fetchImpl,
    enableRateLimiting: false,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const api = async (urlPath, { method = 'GET', body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return { status: res.status, data: await res.json() };
    }
    return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), headers: res.headers };
  };

  return {
    baseUrl,
    api,
    repo,
    scheduler,
    reportService,
    whatsappService,
    setNow: (newIstIso) => {
      currentNow = new Date(newIstIso);
    },
    close: () =>
      new Promise((resolve) => {
        scheduler.stop();
        server.close(resolve);
      }),
  };
}

test('1 & 2 & 3 & 4 & 8: Boys timetable, Girls collection, Veg/Non-Veg math, validation & duplicate protection', async () => {
  // Monday 2026-12-14 07:30:00 IST -> Room 7 responsible, Lunch OPEN
  const ctx = await startTestServer({ istIso: '2026-12-14T07:30:00+05:30' });
  try {
    const summary = await ctx.api('/api/dashboard/summary');
    assert.equal(summary.status, 200);
    assert.equal(summary.data.ist.dayName, 'Monday');
    assert.deepEqual(summary.data.responsibleRooms, ['Room 7']);
    assert.equal(summary.data.windows.lunch.isOpen, true);

    // Reject wrong room (Room 4 on Monday)
    const wrongRoom = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 4',
        representative_name: 'Rahul',
        meal_type: 'lunch',
        students: [{ student_name: 'Amit', meal_preference: 'veg' }],
      },
    });
    assert.equal(wrongRoom.status, 403);
    assert.equal(wrongRoom.data.code, 'ROOM_NOT_SCHEDULED');

    // Reject empty student name
    const emptyStudent = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 7',
        representative_name: 'Rahul',
        meal_type: 'lunch',
        students: [{ student_name: '   ', meal_preference: 'veg' }],
      },
    });
    assert.equal(emptyStudent.status, 400);

    // Valid Boys Hostel submission (Room 7)
    const boysSub = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: '7', // tests normalization -> Room 7
        representative_name: 'Rahul Sharma',
        meal_type: 'lunch',
        students: [
          { student_name: 'Aarav Patel', meal_preference: 'veg' },
          { student_name: 'Vikram Singh', meal_preference: 'non_veg' },
          { student_name: 'Rohan Das', meal_preference: 'veg' },
        ],
      },
    });
    assert.equal(boysSub.status, 201);
    assert.equal(boysSub.data.receipt.room_number, 'Room 7');
    assert.equal(boysSub.data.receipt.total_students, 3);
    assert.equal(boysSub.data.receipt.veg_count, 2);
    assert.equal(boysSub.data.receipt.non_veg_count, 1);

    // Duplicate Boys Hostel submission for Room 7 Lunch rejected with 409
    const dupSub = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 7',
        representative_name: 'Rahul Sharma',
        meal_type: 'lunch',
        students: [{ student_name: 'Extra', meal_preference: 'veg' }],
      },
    });
    assert.equal(dupSub.status, 409);
    assert.equal(dupSub.data.code, 'DUPLICATE_SUBMISSION');

    // Separate Girls Hostel submission by Boys Hostel representative
    const girlsSub = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'girls',
        room_number: 'Room 7',
        representative_name: 'Rahul Sharma',
        meal_type: 'lunch',
        students: [
          { student_name: 'Priya Nair', meal_preference: 'veg' },
          { student_name: 'Ananya Verma', meal_preference: 'non_veg' },
        ],
      },
    });
    assert.equal(girlsSub.status, 201);
    assert.equal(girlsSub.data.receipt.hostel, 'girls');
    assert.equal(girlsSub.data.receipt.veg_count, 1);
    assert.equal(girlsSub.data.receipt.non_veg_count, 1);

    // Verify dashboard aggregates Boys + Girls separately & combined
    const afterSummary = await ctx.api('/api/dashboard/summary');
    assert.equal(afterSummary.data.meals.lunch.totalStudents, 5);
    assert.equal(afterSummary.data.meals.lunch.vegCount, 3);
    assert.equal(afterSummary.data.meals.lunch.nonVegCount, 2);
    assert.equal(afterSummary.data.meals.lunch.boys.totalStudents, 3);
    assert.equal(afterSummary.data.meals.lunch.girls.totalStudents, 2);
  } finally {
    await ctx.close();
  }
});

test('1 (Wednesday): Room 4 and Room 5 can submit independently, others blocked', async () => {
  // Wednesday 2026-12-16 07:15:00 IST
  const ctx = await startTestServer({ istIso: '2026-12-16T07:15:00+05:30' });
  try {
    const timetable = await ctx.api('/api/timetable');
    assert.equal(timetable.data.today.dayName, 'Wednesday');
    assert.deepEqual(timetable.data.today.responsibleRooms, ['Room 4', 'Room 5']);

    const r4 = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 4',
        representative_name: 'Karan',
        meal_type: 'lunch',
        students: [{ student_name: 'S1', meal_preference: 'veg' }],
      },
    });
    assert.equal(r4.status, 201);

    const r5 = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 5',
        representative_name: 'Arjun',
        meal_type: 'lunch',
        students: [{ student_name: 'S2', meal_preference: 'non_veg' }],
      },
    });
    assert.equal(r5.status, 201);

    const r7Blocked = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 7',
        representative_name: 'Someone',
        meal_type: 'lunch',
        students: [{ student_name: 'S3', meal_preference: 'veg' }],
      },
    });
    assert.equal(r7Blocked.status, 403);
  } finally {
    await ctx.close();
  }
});

test('5 & 6 & 7 & 10: Lunch 8:00 AM IST & Dinner 4:00 PM IST deadlines, combined report format, WhatsApp delivery, failure & retry', async () => {
  let whatsappCalls = [];
  let failNext = true;

  const mockFetch = async (url, options) => {
    const parsedBody = JSON.parse(options.body);
    whatsappCalls.push({ url, parsedBody });
    if (failNext) {
      return {
        ok: false,
        status: 503,
        json: async () => ({ error: { message: 'Temporary Meta API outage' } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: `wamid.test.${whatsappCalls.length}` }] }),
    };
  };

  // Start on Friday 2026-12-18 07:45 IST (Room 2 responsible)
  const ctx = await startTestServer({
    istIso: '2026-12-18T07:45:00+05:30',
    whatsapp: {
      phoneNumberId: '1234567890',
      accessToken: 'secret-meta-token',
      managerPhone: '919876543210',
    },
    fetchImpl: mockFetch,
  });

  try {
    // Submit Boys & Girls for Lunch before 8:00 AM IST
    await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 2',
        representative_name: 'Dev',
        meal_type: 'lunch',
        students: [
          { student_name: 'Manish', meal_preference: 'veg' },
          { student_name: 'Suresh', meal_preference: 'non_veg' },
        ],
      },
    });
    await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'girls',
        room_number: 'Room 2',
        representative_name: 'Dev',
        meal_type: 'lunch',
        students: [{ student_name: 'Kavya', meal_preference: 'veg' }],
      },
    });

    // No WhatsApp message sent immediately after submission!
    assert.equal(whatsappCalls.length, 0);

    // Advance clock to exactly 08:00:00 IST -> Lunch closes!
    ctx.setNow('2026-12-18T08:00:00+05:30');

    // Late Lunch submission must be rejected
    const lateLunch = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'girls',
        room_number: 'Room 2',
        representative_name: 'Late',
        meal_type: 'lunch',
        students: [{ student_name: 'Late Girl', meal_preference: 'veg' }],
      },
    });
    assert.equal(lateLunch.status, 403);
    assert.equal(lateLunch.data.code, 'MEAL_WINDOW_CLOSED');

    // Scheduler runs at 08:00 IST -> generates Lunch report & attempts WhatsApp (fails first time)
    const tick1 = await ctx.scheduler.runTick();
    assert.equal(tick1.actions.length, 1);
    assert.equal(tick1.actions[0].mealType, 'lunch');
    assert.equal(tick1.actions[0].whatsappStatus, 'failed');
    assert.equal(whatsappCalls.length, 1);

    // Verify exact combined report format
    const report = await ctx.repo.getMealReportByDateAndType('2026-12-18', 'lunch');
    assert.ok(report);
    assert.match(report.report_text, /BPCHMT\nDAILY HOSTEL MEAL REPORT/);
    assert.match(report.report_text, /Date: 18-12-2026\nMeal: LUNCH/);
    assert.match(report.report_text, /1\. Manish – Veg/);
    assert.match(report.report_text, /2\. Suresh – Non-Veg/);
    assert.match(report.report_text, /1\. Kavya – Veg/);
    assert.match(report.report_text, /GRAND TOTAL MEALS: 03/);

    // Running scheduler again does NOT generate duplicate report or send again automatically
    const tick2 = await ctx.scheduler.runTick();
    assert.equal(tick2.actions.length, 0);
    assert.equal(whatsappCalls.length, 1);

    // Admin logs in and retries WhatsApp after Meta outage clears
    const loginRes = await ctx.api('/api/admin/login', {
      method: 'POST',
      body: { email: 'admin@bpchmt.edu', password: 'TestAdminPassword!23' },
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.data.token;

    failNext = false;
    const retryRes = await ctx.api(`/api/admin/reports/${report.id}/retry-whatsapp`, {
      method: 'POST',
      token,
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.data.result.status, 'sent');
    assert.equal(whatsappCalls.length, 2);

    // Duplicate retry after successful send is blocked!
    const dupRetry = await ctx.api(`/api/admin/reports/${report.id}/retry-whatsapp`, {
      method: 'POST',
      token,
    });
    assert.equal(dupRetry.status, 409);
    assert.equal(whatsappCalls.length, 2);

    // Submit Dinner before 4:00 PM IST (at 15:30 IST)
    ctx.setNow('2026-12-18T15:30:00+05:30');
    const dinnerSub = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 2',
        representative_name: 'Dev',
        meal_type: 'dinner',
        students: [{ student_name: 'Manish', meal_preference: 'non_veg' }],
      },
    });
    assert.equal(dinnerSub.status, 201);

    // Advance clock to 16:05 IST (simulates server restart catch-up after 4:00 PM deadline)
    ctx.setNow('2026-12-18T16:05:00+05:30');
    const lateDinner = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'girls',
        room_number: 'Room 2',
        representative_name: 'Dev',
        meal_type: 'dinner',
        students: [{ student_name: 'Late', meal_preference: 'veg' }],
      },
    });
    assert.equal(lateDinner.status, 403);

    const dinnerTick = await ctx.scheduler.runTick();
    assert.equal(dinnerTick.actions.length, 1);
    assert.equal(dinnerTick.actions[0].mealType, 'dinner');
    assert.equal(dinnerTick.actions[0].generatedBy, 'catchup');
    assert.equal(dinnerTick.actions[0].whatsappStatus, 'sent');
  } finally {
    await ctx.close();
  }
});

test('9 & 10: Admin protection, audit logging on edit/delete, PDF & Excel export, unconfigured WhatsApp resilience', async () => {
  // Saturday 2026-12-19 07:00 IST (Room 6 responsible) with NO WhatsApp credentials configured
  const ctx = await startTestServer({ istIso: '2026-12-19T07:00:00+05:30' });
  try {
    // Unauthenticated admin request rejected
    const unauth = await ctx.api('/api/admin/overview');
    assert.equal(unauth.status, 401);

    // Submission succeeds even when WhatsApp credentials are not configured
    const subRes = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 6',
        representative_name: 'Nikhil',
        meal_type: 'lunch',
        students: [{ student_name: 'Ritik', meal_preference: 'veg' }],
      },
    });
    assert.equal(subRes.status, 201);
    const subId = subRes.data.receipt.id;

    // Login admin
    const login = await ctx.api('/api/admin/login', {
      method: 'POST',
      body: { email: 'admin@bpchmt.edu', password: 'TestAdminPassword!23' },
    });
    const token = login.data.token;

    // Edit submission with audit reason
    const editRes = await ctx.api(`/api/admin/submissions/${subId}`, {
      method: 'PUT',
      token,
      body: {
        reason: 'Added roommate who joined late',
        students: [
          { student_name: 'Ritik', meal_preference: 'veg' },
          { student_name: 'Mohit', meal_preference: 'non_veg' },
        ],
      },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.submission.total_students, 2);
    assert.equal(editRes.data.submission.status, 'edited');

    // Generate report manually with unconfigured WhatsApp -> logs skipped_unconfigured cleanly
    const genRes = await ctx.api('/api/admin/reports/generate', {
      method: 'POST',
      token,
      body: { report_date: '2026-12-19', meal_type: 'lunch', overwrite: true, send_whatsapp: true },
    });
    assert.equal(genRes.status, 200);
    assert.equal(genRes.data.whatsapp.status, 'skipped_unconfigured');

    // Download PDF
    const pdfRes = await ctx.api(`/api/admin/reports/${genRes.data.report.id}/pdf`, { token });
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.buffer.subarray(0, 5).toString('utf8').startsWith('%PDF-'));

    // Export Excel
    const xlsxRes = await ctx.api('/api/admin/export/excel?date=2026-12-19', { token });
    assert.equal(xlsxRes.status, 200);
    assert.ok(xlsxRes.buffer.length > 500);

    // Update manager phone setting
    const settingsRes = await ctx.api('/api/admin/settings', {
      method: 'PUT',
      token,
      body: { manager_whatsapp_number: '9876543210' },
    });
    assert.equal(settingsRes.status, 200);
    assert.equal(settingsRes.data.whatsapp.managerPhone, '919876543210');

    // Audit logs recorded edits, manual report generation, and settings update
    const auditRes = await ctx.api('/api/admin/audit-logs', { token });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.data.logs.length >= 3);
  } finally {
    await ctx.close();
  }
});

test('11: Admin UI WhatsApp Cloud API settings storage, token redaction, and test message', async () => {
  const waCalls = [];
  const mockFetch = async (url, options) => {
    waCalls.push({ url, body: JSON.parse(options.body), auth: options.headers.Authorization });
    return {
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: 'wamid.settings.test.1' }] }),
    };
  };

  const ctx = await startTestServer({ istIso: '2026-12-20T07:50:00+05:30', fetchImpl: mockFetch });
  try {
    const login = await ctx.api('/api/admin/login', {
      method: 'POST',
      body: { email: 'admin@bpchmt.edu', password: 'TestAdminPassword!23' },
    });
    const token = login.data.token;

    // Save WhatsApp Cloud API settings via Admin UI endpoint (token must never be echoed back or logged)
    const saveRes = await ctx.api('/api/admin/settings', {
      method: 'PUT',
      token,
      body: {
        manager_whatsapp_number: '9876543210',
        whatsapp_phone_number_id: '1621833654347868',
        whatsapp_access_token: 'EAA_SECRET_UI_TOKEN',
      },
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.data.whatsapp.hasPhoneNumberId, true);
    assert.equal(saveRes.data.whatsapp.hasAccessToken, true);
    assert.equal(saveRes.data.whatsapp.isConfigured, true);
    assert.equal(saveRes.data.whatsapp.accessToken, undefined);

    const auditCheck = await ctx.api('/api/admin/audit-logs', { token });
    assert.ok(!JSON.stringify(auditCheck.data).includes('EAA_SECRET_UI_TOKEN'));

    // Trigger test WhatsApp message using stored DB credentials
    const testRes = await ctx.api('/api/admin/whatsapp/test', {
      method: 'POST',
      token,
      body: {},
    });
    assert.equal(testRes.status, 200);
    assert.equal(waCalls.length, 1);
    assert.equal(waCalls[0].auth, 'Bearer EAA_SECRET_UI_TOKEN');
    assert.equal(waCalls[0].body.to, '919876543210');
  } finally {
    await ctx.close();
  }
});

test('12: Free Telegram Bot automated delivery, auto-detect chat, retry, and duplicate protection', async () => {
  const tgCalls = [];
  const mockFetch = async (url, options) => {
    if (url.includes('/getUpdates')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          result: [{ message: { chat: { id: 987654321, first_name: 'Hotel Manager', type: 'private' } } }],
        }),
      };
    }
    if (url.includes('api.telegram.org')) {
      const body = JSON.parse(options.body);
      tgCalls.push({ url, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: 501 + tgCalls.length } }),
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  // Sunday 2026-12-20 07:50 IST (Room 6 responsible)
  const ctx = await startTestServer({ istIso: '2026-12-20T07:50:00+05:30', fetchImpl: mockFetch });
  try {
    const login = await ctx.api('/api/admin/login', {
      method: 'POST',
      body: { email: 'admin@bpchmt.edu', password: 'TestAdminPassword!23' },
    });
    const token = login.data.token;

    const detectRes = await ctx.api('/api/admin/telegram/detect-chat', {
      method: 'POST',
      token,
      body: { bot_token: '12345:MOCK_TG_TOKEN' },
    });
    assert.equal(detectRes.status, 200);
    assert.equal(detectRes.data.chatId, '987654321');

    const saveRes = await ctx.api('/api/admin/settings', {
      method: 'PUT',
      token,
      body: {
        telegram_bot_token: '12345:MOCK_TG_TOKEN',
        telegram_chat_id: detectRes.data.chatId,
        telegram_enabled: true,
      },
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.data.telegram.hasBotToken, true);
    assert.equal(saveRes.data.telegram.isConfigured, true);
    assert.equal(saveRes.data.telegram.botToken, undefined);

    const auditCheck = await ctx.api('/api/admin/audit-logs', { token });
    assert.ok(!JSON.stringify(auditCheck.data).includes('MOCK_TG_TOKEN'));

    const subRes = await ctx.api('/api/submissions', {
      method: 'POST',
      body: {
        hostel: 'boys',
        room_number: 'Room 6',
        representative_name: 'Sagar',
        meal_type: 'lunch',
        students: [{ student_name: 'Deepak', meal_preference: 'veg' }],
      },
    });
    assert.equal(subRes.status, 201);
    assert.equal(tgCalls.length, 0);

    ctx.setNow('2026-12-20T08:00:00+05:30');
    const tick = await ctx.scheduler.runTick();
    assert.equal(tick.actions.length, 1);
    assert.equal(tick.actions[0].telegramStatus, 'sent');
    assert.equal(tgCalls.length, 1);
    assert.match(tgCalls[0].body.text, /BPCHMT\nDAILY HOSTEL MEAL REPORT/);
    assert.match(tgCalls[0].body.text, /1\. Deepak – Veg/);

    const dupRetry = await ctx.api(`/api/admin/reports/${tick.actions[0].reportId}/retry-telegram`, {
      method: 'POST',
      token,
    });
    assert.equal(dupRetry.status, 409);
    assert.equal(tgCalls.length, 1);
  } finally {
    await ctx.close();
  }
});
