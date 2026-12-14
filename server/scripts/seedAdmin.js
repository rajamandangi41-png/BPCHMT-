import { getConfig } from '../config/env.js';
import { createRepository } from '../db/repository.js';
import { ensureDefaultAdmin } from '../app.js';

async function run() {
  const config = getConfig();
  const repo = createRepository(config);
  const created = await ensureDefaultAdmin(repo, config);
  if (created) {
    console.log(`Admin seeded: ${config.adminEmail}`);
  } else {
    console.log('Admin account already exists; no changes made.');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
