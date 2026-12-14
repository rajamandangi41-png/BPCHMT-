import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { WEEKLY_TIMETABLE } from '../utils/timetable.js';

export class ConflictError extends Error {
  constructor(message, code = 'CONFLICT') {
    super(message);
    this.name = 'ConflictError';
    this.statusCode = 409;
    this.code = code;
  }
}

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.statusCode = 404;
    this.code = 'NOT_FOUND';
  }
}

function defaultTimetableRows() {
  const rows = [];
  for (const item of WEEKLY_TIMETABLE) {
    for (const room of item.rooms) {
      rows.push({
        id: crypto.randomUUID(),
        day_of_week: item.dayOfWeek,
        day_name: item.dayName,
        room_number: room,
        is_active: true,
        created_at: new Date().toISOString(),
      });
    }
  }
  return rows;
}

/**
 * Local JSON-file backed repository used automatically in local dev/testing
 * when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured.
 * Enforces identical unique constraints and relational semantics as Supabase PostgreSQL.
 */
export class LocalJsonRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.mode = 'local';
    this._ensureLoaded();
  }

  _ensureLoaded() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      const initial = {
        admins: [],
        room_timetable: defaultTimetableRows(),
        submissions: [],
        students: [],
        meal_reports: [],
        whatsapp_delivery_logs: [],
        audit_logs: [],
        system_settings: {},
      };
      this._writeData(initial);
    }
  }

  _readData() {
    this._ensureLoaded();
    const raw = fs.readFileSync(this.filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.room_timetable || parsed.room_timetable.length === 0) {
      parsed.room_timetable = defaultTimetableRows();
    }
    return parsed;
  }

  _writeData(data) {
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  _attachStudents(data, submission) {
    if (!submission) return null;
    const students = data.students
      .filter((st) => st.submission_id === submission.id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    return { ...submission, students };
  }

  async healthCheck() {
    this._readData();
    return { ok: true, backend: 'local-json', file: this.filePath };
  }

  // --- Admins ---
  async findAdminByEmail(email) {
    const data = this._readData();
    return data.admins.find((a) => a.email.toLowerCase() === String(email).toLowerCase()) || null;
  }

  async findAdminById(id) {
    const data = this._readData();
    return data.admins.find((a) => a.id === id) || null;
  }

  async countAdmins() {
    return this._readData().admins.length;
  }

  async createAdmin({ email, full_name, password_hash, role = 'admin' }) {
    const data = this._readData();
    const normalizedEmail = String(email).trim().toLowerCase();
    if (data.admins.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      throw new ConflictError('Admin email already exists.', 'DUPLICATE_ADMIN');
    }
    const now = new Date().toISOString();
    const admin = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      full_name,
      password_hash,
      role,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    data.admins.push(admin);
    this._writeData(data);
    return admin;
  }

  // --- Timetable ---
  async getRoomTimetable() {
    const data = this._readData();
    return data.room_timetable.filter((r) => r.is_active !== false);
  }

  // --- Submissions & Students ---
  async createSubmission({ meal_date, meal_type, hostel, room_number, representative_name, students, submitted_at }) {
    const data = this._readData();
    const duplicate = data.submissions.find(
      (s) =>
        s.meal_date === meal_date &&
        s.meal_type === meal_type &&
        s.hostel === hostel &&
        s.room_number.toLowerCase() === room_number.toLowerCase()
    );
    if (duplicate) {
      throw new ConflictError(
        `${hostel === 'boys' ? 'Boys' : 'Girls'} Hostel meal list for ${room_number} (${meal_type.toUpperCase()} on ${meal_date}) has already been submitted.`,
        'DUPLICATE_SUBMISSION'
      );
    }

    const vegCount = students.filter((s) => s.meal_preference === 'veg').length;
    const nonVegCount = students.filter((s) => s.meal_preference === 'non_veg').length;
    const now = submitted_at || new Date().toISOString();

    const submission = {
      id: crypto.randomUUID(),
      meal_date,
      meal_type,
      hostel,
      room_number,
      representative_name,
      total_students: students.length,
      veg_count: vegCount,
      non_veg_count: nonVegCount,
      status: 'submitted',
      submitted_at: now,
      updated_at: now,
    };

    const studentRows = students.map((st, idx) => ({
      id: crypto.randomUUID(),
      submission_id: submission.id,
      student_name: st.student_name,
      meal_preference: st.meal_preference,
      sort_order: idx + 1,
      created_at: now,
    }));

    data.submissions.push(submission);
    data.students.push(...studentRows);
    this._writeData(data);

    return { ...submission, students: studentRows };
  }

  async getSubmissionById(id) {
    const data = this._readData();
    const sub = data.submissions.find((s) => s.id === id);
    return this._attachStudents(data, sub);
  }

  async listSubmissions({ meal_date, meal_type, hostel, room_number, limit = 100 } = {}) {
    const data = this._readData();
    let list = data.submissions.slice();
    if (meal_date) list = list.filter((s) => s.meal_date === meal_date);
    if (meal_type) list = list.filter((s) => s.meal_type === meal_type);
    if (hostel) list = list.filter((s) => s.hostel === hostel);
    if (room_number) list = list.filter((s) => s.room_number.toLowerCase() === room_number.toLowerCase());

    list.sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
    if (limit) list = list.slice(0, limit);
    return list.map((sub) => this._attachStudents(data, sub));
  }

  async updateSubmission(id, { room_number, representative_name, students }) {
    const data = this._readData();
    const idx = data.submissions.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new NotFoundError('Submission not found.');
    }
    const existing = data.submissions[idx];
    const nextRoom = room_number || existing.room_number;

    const duplicate = data.submissions.find(
      (s) =>
        s.id !== id &&
        s.meal_date === existing.meal_date &&
        s.meal_type === existing.meal_type &&
        s.hostel === existing.hostel &&
        s.room_number.toLowerCase() === nextRoom.toLowerCase()
    );
    if (duplicate) {
      throw new ConflictError(`Another submission already exists for ${nextRoom} on this meal.`, 'DUPLICATE_SUBMISSION');
    }

    const vegCount = students.filter((s) => s.meal_preference === 'veg').length;
    const nonVegCount = students.filter((s) => s.meal_preference === 'non_veg').length;
    const now = new Date().toISOString();

    const updated = {
      ...existing,
      room_number: nextRoom,
      representative_name: representative_name || existing.representative_name,
      total_students: students.length,
      veg_count: vegCount,
      non_veg_count: nonVegCount,
      status: 'edited',
      updated_at: now,
    };

    data.submissions[idx] = updated;
    data.students = data.students.filter((st) => st.submission_id !== id);
    const newStudents = students.map((st, index) => ({
      id: crypto.randomUUID(),
      submission_id: id,
      student_name: st.student_name,
      meal_preference: st.meal_preference,
      sort_order: index + 1,
      created_at: now,
    }));
    data.students.push(...newStudents);
    this._writeData(data);

    return { ...updated, students: newStudents };
  }

  async deleteSubmission(id) {
    const data = this._readData();
    const existing = this._attachStudents(data, data.submissions.find((s) => s.id === id));
    if (!existing) throw new NotFoundError('Submission not found.');
    data.submissions = data.submissions.filter((s) => s.id !== id);
    data.students = data.students.filter((st) => st.submission_id !== id);
    this._writeData(data);
    return existing;
  }

  // --- Meal Reports ---
  async getMealReportByDateAndType(reportDate, mealType) {
    const data = this._readData();
    return data.meal_reports.find((r) => r.report_date === reportDate && r.meal_type === mealType) || null;
  }

  async getMealReportById(id) {
    const data = this._readData();
    return data.meal_reports.find((r) => r.id === id) || null;
  }

  async listMealReports({ report_date, meal_type, limit = 50 } = {}) {
    const data = this._readData();
    let list = data.meal_reports.slice();
    if (report_date) list = list.filter((r) => r.report_date === report_date);
    if (meal_type) list = list.filter((r) => r.meal_type === meal_type);
    list.sort((a, b) => {
      if (a.report_date !== b.report_date) return b.report_date.localeCompare(a.report_date);
      return new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime();
    });
    return list.slice(0, limit);
  }

  async createOrReplaceMealReport(reportPayload, { overwriteIfExists = false } = {}) {
    const data = this._readData();
    const existingIdx = data.meal_reports.findIndex(
      (r) => r.report_date === reportPayload.report_date && r.meal_type === reportPayload.meal_type
    );
    if (existingIdx !== -1) {
      if (!overwriteIfExists) {
        return { report: data.meal_reports[existingIdx], created: false };
      }
      const updated = {
        ...data.meal_reports[existingIdx],
        ...reportPayload,
        generated_at: new Date().toISOString(),
      };
      data.meal_reports[existingIdx] = updated;
      this._writeData(data);
      return { report: updated, created: false };
    }

    const created = {
      id: crypto.randomUUID(),
      ...reportPayload,
      generated_at: new Date().toISOString(),
    };
    data.meal_reports.push(created);
    this._writeData(data);
    return { report: created, created: true };
  }

  // --- WhatsApp Delivery Logs ---
  async listWhatsappLogs({ report_id, limit = 100 } = {}) {
    const data = this._readData();
    let logs = data.whatsapp_delivery_logs.slice();
    if (report_id) logs = logs.filter((l) => l.report_id === report_id);
    logs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return logs.slice(0, limit);
  }

  async hasSuccessfulWhatsappDelivery(reportId) {
    const data = this._readData();
    return data.whatsapp_delivery_logs.some((l) => l.report_id === reportId && l.status === 'sent');
  }

  async createWhatsappLog(logEntry) {
    const data = this._readData();
    if (
      logEntry.status === 'sent' &&
      data.whatsapp_delivery_logs.some((l) => l.report_id === logEntry.report_id && l.status === 'sent')
    ) {
      throw new ConflictError('Report has already been delivered to WhatsApp.', 'DUPLICATE_WHATSAPP_DELIVERY');
    }
    const existingCount = data.whatsapp_delivery_logs.filter((l) => l.report_id === logEntry.report_id).length;
    const created = {
      id: crypto.randomUUID(),
      attempt_number: logEntry.attempt_number || existingCount + 1,
      created_at: new Date().toISOString(),
      sent_at: logEntry.status === 'sent' ? new Date().toISOString() : null,
      ...logEntry,
    };
    data.whatsapp_delivery_logs.push(created);
    this._writeData(data);
    return created;
  }

  // --- Audit Logs ---
  async createAuditLog(entry) {
    const data = this._readData();
    const created = {
      id: crypto.randomUUID(),
      ...entry,
      created_at: new Date().toISOString(),
    };
    data.audit_logs.push(created);
    this._writeData(data);
    return created;
  }

  async listAuditLogs({ limit = 100 } = {}) {
    const data = this._readData();
    return data.audit_logs
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  }

  // --- System Settings ---
  async getAllSettings() {
    const data = this._readData();
    return data.system_settings || {};
  }

  async upsertSetting(key, value) {
    const data = this._readData();
    data.system_settings = data.system_settings || {};
    data.system_settings[key] = {
      key,
      value,
      updated_at: new Date().toISOString(),
    };
    this._writeData(data);
    return data.system_settings[key];
  }
}

/**
 * Supabase PostgreSQL repository using the server-side service role key.
 */
export class SupabaseRepository {
  constructor(supabaseUrl, serviceRoleKey) {
    this.mode = 'supabase';
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  _handleError(error, duplicateMessage = 'Duplicate record exists.') {
    if (!error) return;
    if (error.code === '23505') {
      throw new ConflictError(duplicateMessage, 'DUPLICATE_ERROR');
    }
    throw new Error(error.message || 'Database error');
  }

  async healthCheck() {
    const { error } = await this.client.from('room_timetable').select('id').limit(1);
    if (error) throw new Error(error.message);
    return { ok: true, backend: 'supabase-postgresql' };
  }

  async findAdminByEmail(email) {
    const { data, error } = await this.client
      .from('admins')
      .select('*')
      .ilike('email', String(email).trim())
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  async findAdminById(id) {
    const { data, error } = await this.client.from('admins').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  async countAdmins() {
    const { data, error, status } = await this.client.from('admins').select('id').limit(1);
    if (error) throw new Error(error.message);
    if (status >= 400) throw new Error(`Supabase error (${status}) checking admins table.`);
    return data ? data.length : 0;
  }

  async createAdmin({ email, full_name, password_hash, role = 'admin' }) {
    const { data, error } = await this.client
      .from('admins')
      .insert({ email: String(email).trim().toLowerCase(), full_name, password_hash, role })
      .select()
      .single();
    if (error) this._handleError(error, 'Admin email already exists.');
    return data;
  }

  async getRoomTimetable() {
    const { data, error } = await this.client
      .from('room_timetable')
      .select('*')
      .eq('is_active', true)
      .order('day_of_week', { ascending: true });
    if (error) throw new Error(error.message);
    return data && data.length > 0 ? data : defaultTimetableRows();
  }

  async createSubmission({ meal_date, meal_type, hostel, room_number, representative_name, students, submitted_at }) {
    const vegCount = students.filter((s) => s.meal_preference === 'veg').length;
    const nonVegCount = students.filter((s) => s.meal_preference === 'non_veg').length;

    const { data: submission, error: subError } = await this.client
      .from('submissions')
      .insert({
        meal_date,
        meal_type,
        hostel,
        room_number,
        representative_name,
        total_students: students.length,
        veg_count: vegCount,
        non_veg_count: nonVegCount,
        status: 'submitted',
        submitted_at: submitted_at || new Date().toISOString(),
      })
      .select()
      .single();

    if (subError) {
      this._handleError(
        subError,
        `${hostel === 'boys' ? 'Boys' : 'Girls'} Hostel meal list for ${room_number} (${meal_type.toUpperCase()} on ${meal_date}) has already been submitted.`
      );
    }

    const studentPayload = students.map((st, idx) => ({
      submission_id: submission.id,
      student_name: st.student_name,
      meal_preference: st.meal_preference,
      sort_order: idx + 1,
    }));

    const { data: studentRows, error: stError } = await this.client
      .from('students')
      .insert(studentPayload)
      .select();

    if (stError) {
      await this.client.from('submissions').delete().eq('id', submission.id);
      throw new Error(stError.message);
    }

    return {
      ...submission,
      students: (studentRows || []).sort((a, b) => a.sort_order - b.sort_order),
    };
  }

  async getSubmissionById(id) {
    const { data, error } = await this.client
      .from('submissions')
      .select('*, students(*)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      ...data,
      students: (data.students || []).sort((a, b) => a.sort_order - b.sort_order),
    };
  }

  async listSubmissions({ meal_date, meal_type, hostel, room_number, limit = 100 } = {}) {
    let query = this.client
      .from('submissions')
      .select('*, students(*)')
      .order('submitted_at', { ascending: false })
      .limit(limit);

    if (meal_date) query = query.eq('meal_date', meal_date);
    if (meal_type) query = query.eq('meal_type', meal_type);
    if (hostel) query = query.eq('hostel', hostel);
    if (room_number) query = query.ilike('room_number', room_number);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map((sub) => ({
      ...sub,
      students: (sub.students || []).sort((a, b) => a.sort_order - b.sort_order),
    }));
  }

  async updateSubmission(id, { room_number, representative_name, students }) {
    const existing = await this.getSubmissionById(id);
    if (!existing) throw new NotFoundError('Submission not found.');

    const vegCount = students.filter((s) => s.meal_preference === 'veg').length;
    const nonVegCount = students.filter((s) => s.meal_preference === 'non_veg').length;

    const { data: updated, error: updErr } = await this.client
      .from('submissions')
      .update({
        room_number: room_number || existing.room_number,
        representative_name: representative_name || existing.representative_name,
        total_students: students.length,
        veg_count: vegCount,
        non_veg_count: nonVegCount,
        status: 'edited',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updErr) this._handleError(updErr, 'Another submission already exists for this room and meal.');

    const { error: delErr } = await this.client.from('students').delete().eq('submission_id', id);
    if (delErr) throw new Error(delErr.message);

    const { data: newStudents, error: insErr } = await this.client
      .from('students')
      .insert(
        students.map((st, idx) => ({
          submission_id: id,
          student_name: st.student_name,
          meal_preference: st.meal_preference,
          sort_order: idx + 1,
        }))
      )
      .select();

    if (insErr) throw new Error(insErr.message);

    return {
      ...updated,
      students: (newStudents || []).sort((a, b) => a.sort_order - b.sort_order),
    };
  }

  async deleteSubmission(id) {
    const existing = await this.getSubmissionById(id);
    if (!existing) throw new NotFoundError('Submission not found.');
    const { error } = await this.client.from('submissions').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return existing;
  }

  async getMealReportByDateAndType(reportDate, mealType) {
    const { data, error } = await this.client
      .from('meal_reports')
      .select('*')
      .eq('report_date', reportDate)
      .eq('meal_type', mealType)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  async getMealReportById(id) {
    const { data, error } = await this.client.from('meal_reports').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  }

  async listMealReports({ report_date, meal_type, limit = 50 } = {}) {
    let query = this.client
      .from('meal_reports')
      .select('*')
      .order('report_date', { ascending: false })
      .order('generated_at', { ascending: false })
      .limit(limit);
    if (report_date) query = query.eq('report_date', report_date);
    if (meal_type) query = query.eq('meal_type', meal_type);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async createOrReplaceMealReport(reportPayload, { overwriteIfExists = false } = {}) {
    const existing = await this.getMealReportByDateAndType(reportPayload.report_date, reportPayload.meal_type);
    if (existing) {
      if (!overwriteIfExists) {
        return { report: existing, created: false };
      }
      const { data: updated, error } = await this.client
        .from('meal_reports')
        .update({ ...reportPayload, generated_at: new Date().toISOString() })
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { report: updated, created: false };
    }

    const { data: created, error } = await this.client
      .from('meal_reports')
      .insert(reportPayload)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        const raced = await this.getMealReportByDateAndType(reportPayload.report_date, reportPayload.meal_type);
        return { report: raced, created: false };
      }
      throw new Error(error.message);
    }
    return { report: created, created: true };
  }

  async listWhatsappLogs({ report_id, limit = 100 } = {}) {
    let query = this.client
      .from('whatsapp_delivery_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (report_id) query = query.eq('report_id', report_id);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async hasSuccessfulWhatsappDelivery(reportId) {
    const { data, error } = await this.client
      .from('whatsapp_delivery_logs')
      .select('id')
      .eq('report_id', reportId)
      .eq('status', 'sent')
      .limit(1);
    if (error) throw new Error(error.message);
    return Boolean(data && data.length > 0);
  }

  async createWhatsappLog(logEntry) {
    const existing = await this.listWhatsappLogs({ report_id: logEntry.report_id, limit: 100 });
    const payload = {
      attempt_number: logEntry.attempt_number || existing.length + 1,
      sent_at: logEntry.status === 'sent' ? new Date().toISOString() : null,
      ...logEntry,
    };
    const { data, error } = await this.client
      .from('whatsapp_delivery_logs')
      .insert(payload)
      .select()
      .single();
    if (error) this._handleError(error, 'Report has already been delivered to WhatsApp.');
    return data;
  }

  async createAuditLog(entry) {
    const { data, error } = await this.client.from('audit_logs').insert(entry).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async listAuditLogs({ limit = 100 } = {}) {
    const { data, error } = await this.client
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async getAllSettings() {
    const { data, error } = await this.client.from('system_settings').select('*');
    if (error) throw new Error(error.message);
    const out = {};
    for (const row of data || []) {
      out[row.key] = row;
    }
    return out;
  }

  async upsertSetting(key, value) {
    const { data, error } = await this.client
      .from('system_settings')
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }
}

export function createRepository(config) {
  const hasSupabase =
    Boolean(config.supabaseUrl) &&
    !config.supabaseUrl.includes('your-project-ref') &&
    Boolean(config.supabaseServiceRoleKey) &&
    !config.supabaseServiceRoleKey.includes('your-supabase-service-role-key');

  if (config.storageMode === 'supabase') {
    if (!hasSupabase) {
      throw new Error('STORAGE_MODE=supabase requires valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    }
    return new SupabaseRepository(config.supabaseUrl, config.supabaseServiceRoleKey);
  }

  if (config.storageMode === 'auto' && hasSupabase) {
    return new SupabaseRepository(config.supabaseUrl, config.supabaseServiceRoleKey);
  }

  return new LocalJsonRepository(config.localDataFile);
}
