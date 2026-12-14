import { getConfig } from './config/env.js';
import { createRepository } from './db/repository.js';
import { WhatsappService } from './services/whatsappService.js';
import { TelegramService } from './services/telegramService.js';
import { ReportService } from './services/reportService.js';
import { MealScheduler } from './services/scheduler.js';

/**
 * Standalone Render Background Worker entrypoint.
 * Safely executes alongside the web service without duplicate reports or WhatsApp/Telegram messages.
 */
async function main() {
  const config = getConfig();
  const repo = createRepository(config);
  const whatsappService = new WhatsappService({ repo, config });
  const telegramService = new TelegramService({ repo, config });
  const reportService = new ReportService({ repo, whatsappService, telegramService });
  const scheduler = new MealScheduler({
    repo,
    reportService,
    pollIntervalMs: config.schedulerPollIntervalMs,
  });

  console.log(
    `[BPCHMT Worker] Starting IST Meal Deadline Worker (storage: ${repo.mode}, interval: ${config.schedulerPollIntervalMs}ms)`
  );
  scheduler.start();

  const shutdown = () => {
    console.log('[BPCHMT Worker] Shutting down...');
    scheduler.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[BPCHMT Worker] Fatal error:', err);
  process.exit(1);
});
