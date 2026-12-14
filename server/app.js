import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { createRateLimiters, createRequireAdmin } from './middleware/auth.js';
import { createPublicRoutes } from './routes/publicRoutes.js';
import { createAdminRoutes } from './routes/adminRoutes.js';
import { WhatsappService } from './services/whatsappService.js';
import { TelegramService } from './services/telegramService.js';
import { ReportService } from './services/reportService.js';
import { MealScheduler } from './services/scheduler.js';

export async function ensureDefaultAdmin(repo, config) {
  const count = await repo.countAdmins();
  if (count === 0) {
    const password_hash = await bcrypt.hash(config.adminPassword, 10);
    await repo.createAdmin({
      email: config.adminEmail,
      full_name: config.adminName,
      password_hash,
      role: 'admin',
    });
    return true;
  }
  return false;
}

export function createApp({
  repo,
  config,
  nowProvider = () => new Date(),
  fetchImpl = globalThis.fetch,
  enableRateLimiting = true,
} = {}) {
  if (!config.jwtSecret) {
    throw new Error('JWT_SECRET must be set in production.');
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: config.isProd
        ? config.frontendOrigin
          ? [config.frontendOrigin]
          : true
        : true,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const whatsappService = new WhatsappService({ repo, config, fetchImpl });
  const telegramService = new TelegramService({ repo, config, fetchImpl });
  const reportService = new ReportService({ repo, whatsappService, telegramService });
  const scheduler = new MealScheduler({
    repo,
    reportService,
    nowProvider,
    pollIntervalMs: config.schedulerPollIntervalMs,
  });

  const { apiLimiter, submissionLimiter, loginLimiter } = createRateLimiters({
    enabled: enableRateLimiting,
  });
  const requireAdmin = createRequireAdmin(config.jwtSecret);

  app.use('/api', apiLimiter);
  app.use('/api', createPublicRoutes({ repo, nowProvider, submissionLimiter }));
  app.use(
    '/api/admin',
    createAdminRoutes({
      repo,
      config,
      nowProvider,
      requireAdmin,
      loginLimiter,
      reportService,
      whatsappService,
      telegramService,
      scheduler,
    })
  );

  // Serve built React frontend in production (or whenever client/dist exists)
  const distDir = path.join(config.rootDir, 'client', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message =
      status >= 500 && config.isProd
        ? 'Internal server error. Please try again.'
        : err.message || 'Unexpected error occurred.';
    res.status(status).json({
      error: message,
      code: err.code || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
    });
  });

  return { app, scheduler, reportService, whatsappService, telegramService };
}
