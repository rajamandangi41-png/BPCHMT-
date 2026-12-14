import { createClient } from '@supabase/supabase-js';
import { getConfig } from '../config/env.js';

const TABLES = [
  'admins',
  'room_timetable',
  'submissions',
  'students',
  'meal_reports',
  'whatsapp_delivery_logs',
  'audit_logs',
  'system_settings',
];

async function verify() {
  const config = getConfig();
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
  }

  const client = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Checking Supabase project: ${config.supabaseUrl}`);
  let failed = false;

  for (const table of TABLES) {
    const { data, error, status } = await client.from(table).select('*').limit(1);
    if (error || status >= 400) {
      console.error(`✖ ${table}: ${error?.message || `HTTP ${status}`}`);
      failed = true;
    } else {
      console.log(`✔ ${table} (accessible, sample rows: ${data?.length ?? 0})`);
    }
  }

  if (failed) {
    console.error('\nRun supabase/migrations/001_initial_schema.sql in Supabase SQL Editor first.');
    process.exit(1);
  }

  console.log('\nAll 8 Supabase tables verified!');
}

verify().catch((err) => {
  console.error(err);
  process.exit(1);
});
