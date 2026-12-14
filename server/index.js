import { getConfig } from './config/env.js';
import { createRepository } from './db/repository.js';
import { createApp, ensureDefaultAdmin } from './app.js';

async function main() {
  const config = getConfig();
  const repo = createRepository(config);

  const seeded = await ensureDefaultAdmin(repo, config);
  if (seeded) {
    console.log(`[BPCHMT] Seeded default administrator account (${config.adminEmail}).`);
  }

  const { app, scheduler } = createApp({ repo, config });

  if (config.enableScheduler) {
    scheduler.start();
    console.log(
      `[BPCHMT] IST Meal Deadline Scheduler started (Lunch 08:00 IST, Dinner 16:00 IST, interval ${config.schedulerPollIntervalMs}ms).`
    );
  }

  const server = app.listen(config.port, () => {
    console.log(
      `[BPCHMT] Server running on http://localhost:${config.port} (storage: ${repo.mode}, env: ${config.nodeEnv})`
    );
  });

  const shutdown = () => {
    scheduler.stop();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[BPCHMT] Fatal startup error:', err);
  process.exit(1);
});
