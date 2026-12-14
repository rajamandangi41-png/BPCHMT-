-- BPCHMT – Hostel Meal Management System
-- Supabase PostgreSQL Initial Schema Migration

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admins Table
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Boys Hostel Weekly Room Timetable
CREATE TABLE IF NOT EXISTS public.room_timetable (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  day_name TEXT NOT NULL,
  room_number TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_room_timetable_day_room UNIQUE (day_of_week, room_number)
);

-- Seed Exact Weekly Timetable (0 = Sunday .. 6 = Saturday)
INSERT INTO public.room_timetable (day_of_week, day_name, room_number)
VALUES
  (1, 'Monday', 'Room 7'),
  (2, 'Tuesday', 'Room 7'),
  (3, 'Wednesday', 'Room 4'),
  (3, 'Wednesday', 'Room 5'),
  (4, 'Thursday', 'Room 4'),
  (4, 'Thursday', 'Room 5'),
  (5, 'Friday', 'Room 2'),
  (6, 'Saturday', 'Room 6'),
  (0, 'Sunday', 'Room 6')
ON CONFLICT (day_of_week, room_number) DO NOTHING;

-- 3. Meal Submissions Table
CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_date DATE NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('lunch', 'dinner')),
  hostel TEXT NOT NULL CHECK (hostel IN ('boys', 'girls')),
  room_number TEXT NOT NULL,
  representative_name TEXT NOT NULL,
  total_students INTEGER NOT NULL CHECK (total_students > 0),
  veg_count INTEGER NOT NULL CHECK (veg_count >= 0),
  non_veg_count INTEGER NOT NULL CHECK (non_veg_count >= 0),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'edited')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_counts_match CHECK (veg_count + non_veg_count = total_students),
  CONSTRAINT uq_submission_per_room_meal UNIQUE (meal_date, meal_type, hostel, room_number)
);

-- 4. Student-Wise Meal Entries
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  meal_preference TEXT NOT NULL CHECK (meal_preference IN ('veg', 'non_veg')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Generated Combined Meal Reports
CREATE TABLE IF NOT EXISTS public.meal_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_date DATE NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('lunch', 'dinner')),
  boys_veg_count INTEGER NOT NULL DEFAULT 0,
  boys_non_veg_count INTEGER NOT NULL DEFAULT 0,
  boys_total INTEGER NOT NULL DEFAULT 0,
  girls_veg_count INTEGER NOT NULL DEFAULT 0,
  girls_non_veg_count INTEGER NOT NULL DEFAULT 0,
  girls_total INTEGER NOT NULL DEFAULT 0,
  total_veg INTEGER NOT NULL DEFAULT 0,
  total_non_veg INTEGER NOT NULL DEFAULT 0,
  grand_total INTEGER NOT NULL DEFAULT 0,
  report_text TEXT NOT NULL,
  report_snapshot JSONB NOT NULL,
  generated_by TEXT NOT NULL CHECK (generated_by IN ('scheduler', 'admin', 'catchup')),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_meal_report_per_date_meal UNIQUE (report_date, meal_type)
);

-- 6. WhatsApp Cloud API Delivery Logs
CREATE TABLE IF NOT EXISTS public.whatsapp_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.meal_reports(id) ON DELETE CASCADE,
  recipient_phone TEXT,
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('text', 'template', 'unconfigured')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed', 'skipped_unconfigured')),
  provider_message_id TEXT,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  error_message TEXT,
  request_payload JSONB,
  response_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);

-- Prevent duplicate successful WhatsApp delivery for the same report
CREATE UNIQUE INDEX IF NOT EXISTS uq_whatsapp_sent_per_report
  ON public.whatsapp_delivery_logs (report_id)
  WHERE status = 'sent';

-- 7. Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  admin_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  before_data JSONB,
  after_data JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. System Settings (Hotel manager WhatsApp number & scheduler config)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast querying
CREATE INDEX IF NOT EXISTS idx_submissions_date_meal ON public.submissions (meal_date DESC, meal_type);
CREATE INDEX IF NOT EXISTS idx_submissions_hostel ON public.submissions (hostel, meal_date DESC);
CREATE INDEX IF NOT EXISTS idx_students_submission ON public.students (submission_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_meal_reports_date_meal ON public.meal_reports (report_date DESC, meal_type);
CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_report ON public.whatsapp_delivery_logs (report_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);

-- Enable Row Level Security (RLS) on all tables
-- Backend uses SUPABASE_SERVICE_ROLE_KEY (server-only) which safely enforces auth/rules.
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_timetable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_delivery_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Public read-only access only to active room_timetable if needed by anon clients
DROP POLICY IF EXISTS "Allow public read of room_timetable" ON public.room_timetable;
CREATE POLICY "Allow public read of room_timetable"
  ON public.room_timetable
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);
