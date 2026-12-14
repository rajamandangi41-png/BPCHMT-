# BPCHMT – Hostel Meal Management Website

Daily Lunch & Dinner Management System for Boys Hostel and Girls Hostel, built with React.js, Tailwind CSS, Node.js, Express.js, Supabase PostgreSQL, and Official WhatsApp Business Cloud API.

## Key Features

- **No Student Login**: Room representatives directly submit student-wise meal lists (Veg / Non-Veg) with live counts, preview modal, and confirmation receipts.
- **Boys Hostel Weekly Room Timetable** (enforced on both frontend & backend in `Asia/Kolkata` IST):
  - Monday & Tuesday: **Room 7**
  - Wednesday & Thursday: **Room 4** and **Room 5** (independent submissions)
  - Friday: **Room 2**
  - Saturday & Sunday: **Room 6**
- **Girls Hostel Separate Collection**: Boys Hostel representatives submit Girls Hostel students in the dedicated Girls Hostel section; both lists combine automatically in the final report.
- **Automated IST Deadlines**:
  - **Lunch**: Closes at **8:00 AM IST** sharp.
  - **Dinner**: Closes at **4:00 PM IST** sharp.
  - Server-side scheduler + missed-deadline catch-up (works even with no browser open) generates one combined report and delivers it once to the hotel manager via WhatsApp Business Cloud API.
- **Protected Admin Dashboard**:
  - View Boys & Girls Hostel submissions, missing rooms, timestamps, and Lunch/Dinner status.
  - Edit or delete records with mandatory **Audit Logs**.
  - Download **PDF** reports (`pdfkit`) and export **Excel** (`.xlsx`, `exceljs`).
  - Manual report generation, safe WhatsApp retry, delivery logs, scheduler monitor, and configurable manager WhatsApp number.

## Local Development

```bash
pnpm install
cp .env.example .env
pnpm dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:4000`
- When `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are not configured (`STORAGE_MODE=auto`), the backend automatically uses a local JSON database (`./data/local-db.json`) so all features can be tested immediately.

## Supabase Database Setup

1. Create a new project in [Supabase](https://supabase.com).
2. Open the SQL Editor and execute [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql).
3. Copy your Project URL and **Service Role Key** (never expose the service role key in frontend code!).
4. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `STORAGE_MODE=supabase` in your environment.
5. Run `pnpm seed:admin` once (or let the server auto-seed on first boot using `ADMIN_EMAIL` and `ADMIN_PASSWORD`).

### Database Backup Guidance

- Enable **Daily Backups / Point-in-Time Recovery (PITR)** in Supabase Project Settings → Database → Backups.
- Export monthly meal submission archives as Excel (`.xlsx`) directly from the Admin Dashboard.
- Optionally run periodic `pg_dump` backups against your Supabase connection string into secure object storage.

## WhatsApp Business Cloud API Setup

1. Create a Meta App with **WhatsApp** product enabled in [Meta for Developers](https://developers.facebook.com/).
2. Obtain your **Phone Number ID** and a permanent **System User Access Token**.
3. Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_MANAGER_PHONE` (with country code, e.g. `919876543210`).
4. If sending outside a 24-hour customer service window, set `WHATSAPP_USE_TEMPLATE=true` and configure an approved Meta template matching `WHATSAPP_TEMPLATE_NAME`.
5. Note: Meal collection and report generation continue working normally even when WhatsApp credentials are not yet configured.

## Render.com Deployment

1. Push this repository to GitHub/GitLab.
2. Create a new **Blueprint** or **Web Service** on [Render](https://render.com) using `render.yaml`:
   - Build Command: `pnpm install && pnpm build`
   - Start Command: `pnpm start`
   - Health Check Path: `/api/health`
3. Set all secret environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `WHATSAPP_*`).
4. Optional separate Background Worker: Render can also run `pnpm worker` (`server/worker.js`) as a Background Worker; database unique constraints prevent duplicate reports or duplicate WhatsApp sends.

## Testing

```bash
pnpm test
pnpm build
```
