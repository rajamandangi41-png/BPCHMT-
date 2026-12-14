import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signAdminToken } from '../middleware/auth.js';
import { formatISTTimestamp, getMealWindowStatus } from '../utils/istTime.js';
import { getResponsibleRoomsForDay, normalizeRoomNumber } from '../utils/timetable.js';
import { generateReportPdfBuffer, generateSubmissionsExcelBuffer } from '../services/exportService.js';
import { normalizePhoneNumber } from '../services/whatsappService.js';

const LoginSchema = z.object({
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(1, 'Password is required.'),
});

const EditSubmissionSchema = z.object({
  room_number: z.string().trim().min(1).max(40).optional(),
  representative_name: z.string().trim().min(2).max(100).optional(),
  reason: z.string().trim().min(2, 'Please enter a reason for the audit log.').max(300),
  students: z
    .array(
      z.object({
        student_name: z.string().trim().min(1, 'Student name cannot be empty.').max(120),
        meal_preference: z.enum(['veg', 'non_veg']),
      })
    )
    .min(1, 'At least one student is required.')
    .max(300),
});

const GenerateReportSchema = z.object({
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  meal_type: z.enum(['lunch', 'dinner']),
  overwrite: z.boolean().optional().default(true),
  send_whatsapp: z.boolean().optional().default(true),
});

const SettingsUpdateSchema = z.object({
  manager_whatsapp_number: z.string().trim().max(25).optional(),
  whatsapp_phone_number_id: z.string().trim().max(60).optional(),
  whatsapp_access_token: z.string().trim().max(500).optional(),
  whatsapp_use_template: z.boolean().optional(),
  whatsapp_template_name: z.string().trim().max(100).optional(),
  whatsapp_template_lang: z.string().trim().max(16).optional(),
  scheduler_enabled: z.boolean().optional(),
  telegram_bot_token: z.string().trim().max(200).optional(),
  telegram_chat_id: z.string().trim().max(60).optional(),
  telegram_enabled: z.boolean().optional(),
});

export function createAdminRoutes({
  repo,
  config,
  nowProvider,
  requireAdmin,
  loginLimiter,
  reportService,
  whatsappService,
  telegramService,
  scheduler,
}) {
  const router = express.Router();

  router.post('/login', loginLimiter, async (req, res, next) => {
    try {
      const parsed = LoginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      }
      const { email, password } = parsed.data;
      const admin = await repo.findAdminByEmail(email);
      if (!admin || !admin.is_active) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const valid = await bcrypt.compare(password, admin.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const token = signAdminToken(admin, config.jwtSecret);
      return res.json({
        token,
        admin: {
          id: admin.id,
          email: admin.email,
          fullName: admin.full_name,
          role: admin.role,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Protected routes below
  router.use(requireAdmin);

  router.get('/me', (req, res) => {
    res.json({ admin: req.admin });
  });

  router.get('/overview', async (req, res, next) => {
    try {
      const now = nowProvider();
      const windowStatus = getMealWindowStatus(now);
      const selectedDate = req.query.date || windowStatus.ist.dateISO;
      const timetableRows = await repo.getRoomTimetable();

      const targetDateObj = new Date(`${selectedDate}T12:00:00+05:30`);
      const targetDayOfWeek = Number.isNaN(targetDateObj.getTime())
        ? windowStatus.ist.dayOfWeek
        : getMealWindowStatus(targetDateObj).ist.dayOfWeek;
      const responsibleRooms = getResponsibleRoomsForDay(targetDayOfWeek, timetableRows);

      const submissions = await repo.listSubmissions({ meal_date: selectedDate, limit: 500 });
      const reports = await repo.listMealReports({ report_date: selectedDate, limit: 10 });
      const whatsappLogs = await repo.listWhatsappLogs({ limit: 40 });
      const whatsappStatus = await whatsappService.getPublicStatus();
      const telegramLogs = telegramService ? await telegramService.listLogs({ limit: 40 }) : [];
      const telegramStatus = telegramService ? await telegramService.getPublicStatus() : null;

      const buildMealOverview = (mealType) => {
        const subs = submissions.filter((s) => s.meal_type === mealType);
        const boysSubs = subs.filter((s) => s.hostel === 'boys');
        const girlsSubs = subs.filter((s) => s.hostel === 'girls');
        const submittedBoysRooms = boysSubs.map((s) => s.room_number);
        const missingRooms = responsibleRooms.filter(
          (room) => !submittedBoysRooms.some((sr) => sr.toLowerCase() === room.toLowerCase())
        );

        const boysVeg = boysSubs.reduce((a, b) => a + b.veg_count, 0);
        const boysNonVeg = boysSubs.reduce((a, b) => a + b.non_veg_count, 0);
        const girlsVeg = girlsSubs.reduce((a, b) => a + b.veg_count, 0);
        const girlsNonVeg = girlsSubs.reduce((a, b) => a + b.non_veg_count, 0);

        const report = reports.find((r) => r.meal_type === mealType) || null;
        const latestWhatsappLog = report
          ? whatsappLogs.find((l) => l.report_id === report.id) || null
          : null;
        const latestTelegramLog = report
          ? telegramLogs.find((l) => l.report_id === report.id) || null
          : null;

        return {
          mealType,
          window: selectedDate === windowStatus.ist.dateISO ? windowStatus.windows[mealType] : { status: 'CLOSED', isOpen: false },
          responsibleRooms,
          submittedBoysRooms,
          missingBoysRooms: missingRooms,
          girlsSubmitted: girlsSubs.length > 0,
          boysVeg,
          boysNonVeg,
          boysTotal: boysVeg + boysNonVeg,
          girlsVeg,
          girlsNonVeg,
          girlsTotal: girlsVeg + girlsNonVeg,
          totalVeg: boysVeg + girlsVeg,
          totalNonVeg: boysNonVeg + girlsNonVeg,
          grandTotal: boysVeg + boysNonVeg + girlsVeg + girlsNonVeg,
          report: report ? { ...report, generated_at_ist: formatISTTimestamp(report.generated_at) } : null,
          latestWhatsappLog,
          latestTelegramLog,
        };
      };

      res.json({
        selectedDate,
        ist: windowStatus.ist,
        responsibleRooms,
        meals: {
          lunch: buildMealOverview('lunch'),
          dinner: buildMealOverview('dinner'),
        },
        submissions: submissions.map((s) => ({
          ...s,
          submitted_at_ist: formatISTTimestamp(s.submitted_at),
        })),
        whatsappStatus,
        telegramStatus,
        schedulerStatus: scheduler.getStatus(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/submissions', async (req, res, next) => {
    try {
      const { date, meal_type, hostel, limit } = req.query;
      const submissions = await repo.listSubmissions({
        meal_date: date || undefined,
        meal_type: meal_type || undefined,
        hostel: hostel || undefined,
        limit: Math.min(Number(limit || 200), 500),
      });
      res.json({
        submissions: submissions.map((s) => ({
          ...s,
          submitted_at_ist: formatISTTimestamp(s.submitted_at),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/submissions/:id', async (req, res, next) => {
    try {
      const parsed = EditSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
      }
      const existing = await repo.getSubmissionById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: 'Submission not found.' });
      }

      const normalizedRoom = parsed.data.room_number
        ? normalizeRoomNumber(parsed.data.room_number)
        : existing.room_number;

      const updated = await repo.updateSubmission(req.params.id, {
        room_number: normalizedRoom,
        representative_name: parsed.data.representative_name || existing.representative_name,
        students: parsed.data.students,
      });

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'UPDATE_SUBMISSION',
        entity_type: 'submission',
        entity_id: updated.id,
        before_data: existing,
        after_data: updated,
        reason: parsed.data.reason,
      });

      return res.json({
        message: 'Submission updated and recorded in audit history.',
        submission: {
          ...updated,
          submitted_at_ist: formatISTTimestamp(updated.submitted_at),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/submissions/:id', async (req, res, next) => {
    try {
      const reason = String(req.body?.reason || req.query?.reason || 'Removed by administrator').trim();
      const deleted = await repo.deleteSubmission(req.params.id);

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'DELETE_SUBMISSION',
        entity_type: 'submission',
        entity_id: deleted.id,
        before_data: deleted,
        after_data: null,
        reason,
      });

      res.json({ message: 'Submission deleted and logged in audit history.' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reports/generate', async (req, res, next) => {
    try {
      const parsed = GenerateReportSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report request.' });
      }
      const { report_date, meal_type, overwrite, send_whatsapp } = parsed.data;
      const result = await reportService.generateAndDeliver({
        reportDate: report_date,
        mealType: meal_type,
        generatedBy: 'admin',
        overwriteIfExists: overwrite,
        sendWhatsapp: send_whatsapp,
      });

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'GENERATE_REPORT',
        entity_type: 'meal_report',
        entity_id: result.report?.id,
        before_data: null,
        after_data: {
          report_date,
          meal_type,
          grand_total: result.report?.grand_total,
          whatsapp_status: result.whatsapp?.status,
          telegram_status: result.telegram?.status,
        },
        reason: 'Manual report generation by admin',
      });

      return res.json({
        message: 'Combined meal report generated.',
        report: {
          ...result.report,
          generated_at_ist: formatISTTimestamp(result.report?.generated_at),
        },
        whatsapp: result.whatsapp,
        telegram: result.telegram,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/reports/:id/retry-whatsapp', async (req, res, next) => {
    try {
      const report = await repo.getMealReportById(req.params.id);
      if (!report) {
        return res.status(404).json({ error: 'Meal report not found.' });
      }
      const result = await whatsappService.sendReport(report, { isRetry: true });

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'RETRY_WHATSAPP_DELIVERY',
        entity_type: 'meal_report',
        entity_id: report.id,
        before_data: null,
        after_data: { status: result.status, error: result.error || null },
        reason: 'Manual WhatsApp delivery retry by admin',
      });

      if (result.status === 'already_sent') {
        return res.status(409).json({ error: result.message, result });
      }

      return res.json({
        message:
          result.status === 'sent'
            ? 'Report delivered to hotel manager WhatsApp.'
            : result.status === 'skipped_unconfigured'
            ? 'WhatsApp Cloud API credentials or manager phone are not configured.'
            : `WhatsApp delivery failed: ${result.error}`,
        result,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/reports/:id/retry-telegram', async (req, res, next) => {
    try {
      if (!telegramService) {
        return res.status(503).json({ error: 'Telegram service is not enabled.' });
      }
      const report = await repo.getMealReportById(req.params.id);
      if (!report) {
        return res.status(404).json({ error: 'Meal report not found.' });
      }
      const result = await telegramService.sendReport(report, { isRetry: true });

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'RETRY_TELEGRAM_DELIVERY',
        entity_type: 'meal_report',
        entity_id: report.id,
        before_data: null,
        after_data: { status: result.status, error: result.error || null },
        reason: 'Manual Telegram delivery triggered by admin',
      });

      if (result.status === 'already_sent') {
        return res.status(409).json({ error: result.message, result });
      }

      return res.json({
        message:
          result.status === 'sent'
            ? 'Report delivered to Telegram.'
            : result.status === 'skipped_unconfigured'
            ? 'Telegram Bot Token or Chat ID is not configured yet.'
            : `Telegram delivery failed: ${result.error}`,
        result,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/reports/:id/pdf', async (req, res, next) => {
    try {
      const report = await repo.getMealReportById(req.params.id);
      if (!report) {
        return res.status(404).json({ error: 'Meal report not found.' });
      }
      const pdfBuffer = await generateReportPdfBuffer(report);
      const filename = `BPCHMT_${report.report_date}_${report.meal_type}_report.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(pdfBuffer);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/export/excel', async (req, res, next) => {
    try {
      const { date, meal_type, hostel } = req.query;
      const submissions = await repo.listSubmissions({
        meal_date: date || undefined,
        meal_type: meal_type || undefined,
        hostel: hostel || undefined,
        limit: 1000,
      });
      const excelBuffer = await generateSubmissionsExcelBuffer({
        submissions,
        title: `BPCHMT ${date || 'All Dates'} ${meal_type ? meal_type.toUpperCase() : ''}`.trim(),
      });
      const filename = `BPCHMT_Meal_Records_${date || 'all'}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(excelBuffer);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/whatsapp-logs', async (req, res, next) => {
    try {
      const logs = await repo.listWhatsappLogs({
        report_id: req.query.report_id || undefined,
        limit: Math.min(Number(req.query.limit || 100), 300),
      });
      res.json({
        logs: logs.map((l) => ({
          ...l,
          created_at_ist: formatISTTimestamp(l.created_at),
          sent_at_ist: l.sent_at ? formatISTTimestamp(l.sent_at) : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/whatsapp/test', async (req, res) => {
    try {
      const result = await whatsappService.sendTestMessage({
        phoneNumberId: req.body?.phone_number_id,
        accessToken: req.body?.access_token,
        managerPhone: req.body?.manager_phone,
      });
      res.json({ message: 'Test WhatsApp message sent!', ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/telegram-logs', async (req, res, next) => {
    try {
      const logs = telegramService
        ? await telegramService.listLogs({
            report_id: req.query.report_id || undefined,
            limit: Math.min(Number(req.query.limit || 50), 100),
          })
        : [];
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  router.post('/telegram/detect-chat', async (req, res) => {
    try {
      const token = String(req.body?.bot_token || '').trim();
      const detected = await telegramService.detectLatestChatId(token);
      res.json(detected);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/telegram/test', async (req, res) => {
    try {
      const botToken = String(req.body?.bot_token || '').trim();
      const chatId = String(req.body?.chat_id || '').trim();
      const result = await telegramService.sendTestMessage({ botToken, chatId });
      res.json({ message: 'Test message delivered to Telegram!', ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/audit-logs', async (req, res, next) => {
    try {
      const logs = await repo.listAuditLogs({
        limit: Math.min(Number(req.query.limit || 100), 300),
      });
      res.json({
        logs: logs.map((l) => ({
          ...l,
          created_at_ist: formatISTTimestamp(l.created_at),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', async (_req, res, next) => {
    try {
      const whatsappStatus = await whatsappService.getPublicStatus();
      const telegramStatus = telegramService ? await telegramService.getPublicStatus() : null;
      const allSettings = await repo.getAllSettings();
      const schedulerEnabled =
        allSettings.scheduler_enabled?.value?.enabled !== undefined
          ? Boolean(allSettings.scheduler_enabled.value.enabled)
          : true;

      res.json({
        whatsapp: whatsappStatus,
        telegram: telegramStatus,
        schedulerEnabled,
        schedulerStatus: scheduler.getStatus(),
        storageMode: repo.mode,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings', async (req, res, next) => {
    try {
      const parsed = SettingsUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      }
      const data = parsed.data;

      if (data.manager_whatsapp_number !== undefined) {
        const normalized = normalizePhoneNumber(data.manager_whatsapp_number);
        await repo.upsertSetting('manager_whatsapp_number', { phone: normalized });
      }
      if (data.whatsapp_phone_number_id !== undefined) {
        await repo.upsertSetting('whatsapp_phone_number_id', { id: data.whatsapp_phone_number_id });
      }
      if (data.whatsapp_access_token !== undefined && data.whatsapp_access_token !== '') {
        await repo.upsertSetting('whatsapp_access_token', { token: data.whatsapp_access_token });
      }
      if (data.whatsapp_use_template !== undefined) {
        await repo.upsertSetting('whatsapp_use_template', { enabled: data.whatsapp_use_template });
      }
      if (data.whatsapp_template_name !== undefined) {
        await repo.upsertSetting('whatsapp_template_name', { name: data.whatsapp_template_name });
      }
      if (data.whatsapp_template_lang !== undefined) {
        await repo.upsertSetting('whatsapp_template_lang', { lang: data.whatsapp_template_lang });
      }
      if (data.scheduler_enabled !== undefined) {
        await repo.upsertSetting('scheduler_enabled', { enabled: data.scheduler_enabled });
      }
      if (data.telegram_bot_token !== undefined && data.telegram_bot_token !== '') {
        await repo.upsertSetting('telegram_bot_token', { token: data.telegram_bot_token });
      }
      if (data.telegram_chat_id !== undefined) {
        await repo.upsertSetting('telegram_chat_id', { chatId: data.telegram_chat_id });
      }
      if (data.telegram_enabled !== undefined) {
        await repo.upsertSetting('telegram_enabled', { enabled: data.telegram_enabled });
      }

      const sanitizedAuditData = {
        ...data,
        whatsapp_access_token: data.whatsapp_access_token ? '***updated***' : undefined,
        telegram_bot_token: data.telegram_bot_token ? '***updated***' : undefined,
      };

      await repo.createAuditLog({
        admin_id: req.admin.id,
        admin_email: req.admin.email,
        action: 'UPDATE_SETTINGS',
        entity_type: 'system_settings',
        entity_id: null,
        before_data: null,
        after_data: sanitizedAuditData,
        reason: 'Updated system, Telegram & WhatsApp configuration',
      });

      const whatsappStatus = await whatsappService.getPublicStatus();
      const telegramStatus = telegramService ? await telegramService.getPublicStatus() : null;
      const allSettings = await repo.getAllSettings();
      const schedulerEnabled =
        allSettings.scheduler_enabled?.value?.enabled !== undefined
          ? Boolean(allSettings.scheduler_enabled.value.enabled)
          : true;

      return res.json({
        message: 'Settings saved successfully.',
        whatsapp: whatsappStatus,
        telegram: telegramStatus,
        schedulerEnabled,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/scheduler', (_req, res) => {
    res.json({ scheduler: scheduler.getStatus() });
  });

  router.post('/scheduler/run-check', async (_req, res, next) => {
    try {
      const result = await scheduler.runTick();
      res.json({ message: 'Scheduler check executed.', result, scheduler: scheduler.getStatus() });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
