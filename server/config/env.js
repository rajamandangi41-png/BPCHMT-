import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(rootDir, '.env') });

export function getConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    rootDir,
    port: Number(process.env.PORT || 4000),
    nodeEnv: process.env.NODE_ENV || 'development',
    isProd,
    frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
    storageMode: process.env.STORAGE_MODE || 'auto',
    localDataFile: path.resolve(rootDir, process.env.LOCAL_DATA_FILE || './data/local-db.json'),
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    jwtSecret: process.env.JWT_SECRET || (isProd ? '' : 'bpchmt-dev-only-secret-change-in-production'),
    adminEmail: process.env.ADMIN_EMAIL || 'admin@bpchmt.edu',
    adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
    adminName: process.env.ADMIN_NAME || 'BPCHMT Hostel Administrator',
    whatsapp: {
      apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      managerPhone: process.env.WHATSAPP_MANAGER_PHONE || '',
      useTemplate: String(process.env.WHATSAPP_USE_TEMPLATE || 'false').toLowerCase() === 'true',
      templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'hostel_meal_report',
      templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    },
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN || '',
      chatId: process.env.TELEGRAM_CHAT_ID || '',
    },
    enableScheduler: String(process.env.ENABLE_SCHEDULER || 'true').toLowerCase() !== 'false',
    schedulerPollIntervalMs: Number(process.env.SCHEDULER_POLL_INTERVAL_MS || 15000),
  };
}
