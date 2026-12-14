import express from 'express';
import { z } from 'zod';
import {
  formatISTTimestamp,
  getMealWindowStatus,
  isMealSubmissionOpen,
} from '../utils/istTime.js';
import {
  getResponsibleRoomsForDay,
  validateRoomForSubmission,
  WEEKLY_TIMETABLE,
} from '../utils/timetable.js';

const StudentEntrySchema = z.object({
  student_name: z
    .string()
    .trim()
    .min(1, 'Student name cannot be empty.')
    .max(120, 'Student name must be 120 characters or fewer.'),
  meal_preference: z.enum(['veg', 'non_veg'], {
    errorMap: () => ({ message: 'Meal preference must be Veg or Non-Veg.' }),
  }),
});

export const SubmissionPayloadSchema = z.object({
  hostel: z.enum(['boys', 'girls']),
  room_number: z.string().trim().min(1, 'Room number is required.').max(40),
  representative_name: z
    .string()
    .trim()
    .min(2, 'Representative name must be at least 2 characters.')
    .max(100),
  meal_type: z.enum(['lunch', 'dinner']),
  students: z
    .array(StudentEntrySchema)
    .min(1, 'Please add at least one student to the meal list.')
    .max(300, 'Maximum 300 students allowed per submission.'),
});

function computeMealStats(submissions, responsibleRooms) {
  const boysSubs = submissions.filter((s) => s.hostel === 'boys');
  const girlsSubs = submissions.filter((s) => s.hostel === 'girls');

  const sumBy = (list, key) => list.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

  const boysVeg = sumBy(boysSubs, 'veg_count');
  const boysNonVeg = sumBy(boysSubs, 'non_veg_count');
  const boysTotal = sumBy(boysSubs, 'total_students');

  const girlsVeg = sumBy(girlsSubs, 'veg_count');
  const girlsNonVeg = sumBy(girlsSubs, 'non_veg_count');
  const girlsTotal = sumBy(girlsSubs, 'total_students');

  const submittedBoysRooms = boysSubs.map((s) => s.room_number);
  const missingBoysRooms = responsibleRooms.filter(
    (room) => !submittedBoysRooms.some((sr) => sr.toLowerCase() === room.toLowerCase())
  );

  return {
    totalStudents: boysTotal + girlsTotal,
    vegCount: boysVeg + girlsVeg,
    nonVegCount: boysNonVeg + girlsNonVeg,
    boys: {
      submissionsCount: boysSubs.length,
      totalStudents: boysTotal,
      vegCount: boysVeg,
      nonVegCount: boysNonVeg,
      submittedRooms: submittedBoysRooms,
      missingRooms: missingBoysRooms,
      allResponsibleRoomsSubmitted: missingBoysRooms.length === 0 && responsibleRooms.length > 0,
    },
    girls: {
      submissionsCount: girlsSubs.length,
      totalStudents: girlsTotal,
      vegCount: girlsVeg,
      nonVegCount: girlsNonVeg,
      submitted: girlsSubs.length > 0,
    },
  };
}

export function createPublicRoutes({ repo, nowProvider, submissionLimiter }) {
  const router = express.Router();

  router.get('/health', async (_req, res, next) => {
    try {
      const dbHealth = await repo.healthCheck();
      const now = nowProvider();
      const windowStatus = getMealWindowStatus(now);
      res.json({
        status: 'ok',
        service: 'bpchmt-hostel-meal-management',
        timezone: 'Asia/Kolkata',
        istDate: windowStatus.ist.displayDate,
        istTime: windowStatus.ist.time24,
        database: dbHealth,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/timetable', async (_req, res, next) => {
    try {
      const now = nowProvider();
      const windowStatus = getMealWindowStatus(now);
      const timetableRows = await repo.getRoomTimetable();
      const todayRooms = getResponsibleRoomsForDay(windowStatus.ist.dayOfWeek, timetableRows);

      res.json({
        today: {
          dayOfWeek: windowStatus.ist.dayOfWeek,
          dayName: windowStatus.ist.dayName,
          dateISO: windowStatus.ist.dateISO,
          displayDate: windowStatus.ist.displayDate,
          responsibleRooms: todayRooms,
        },
        weeklyTimetable: WEEKLY_TIMETABLE,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/dashboard/summary', async (_req, res, next) => {
    try {
      const now = nowProvider();
      const windowStatus = getMealWindowStatus(now);
      const timetableRows = await repo.getRoomTimetable();
      const responsibleRooms = getResponsibleRoomsForDay(windowStatus.ist.dayOfWeek, timetableRows);

      const todaySubmissions = await repo.listSubmissions({
        meal_date: windowStatus.ist.dateISO,
        limit: 500,
      });

      const lunchSubs = todaySubmissions.filter((s) => s.meal_type === 'lunch');
      const dinnerSubs = todaySubmissions.filter((s) => s.meal_type === 'dinner');

      const lunchReport = await repo.getMealReportByDateAndType(windowStatus.ist.dateISO, 'lunch');
      const dinnerReport = await repo.getMealReportByDateAndType(windowStatus.ist.dateISO, 'dinner');

      const lunchStats = computeMealStats(lunchSubs, responsibleRooms);
      const dinnerStats = computeMealStats(dinnerSubs, responsibleRooms);

      const focusMeal = windowStatus.activeMeal === 'dinner' ? 'dinner' : 'lunch';
      const todayTotals = {
        totalStudents: lunchStats.totalStudents + dinnerStats.totalStudents,
        vegCount: lunchStats.vegCount + dinnerStats.vegCount,
        nonVegCount: lunchStats.nonVegCount + dinnerStats.nonVegCount,
      };

      res.json({
        ...windowStatus,
        responsibleRooms,
        focusMeal,
        todayTotals,
        meals: {
          lunch: {
            ...lunchStats,
            window: windowStatus.windows.lunch,
            reportGenerated: Boolean(lunchReport),
            reportId: lunchReport?.id || null,
          },
          dinner: {
            ...dinnerStats,
            window: windowStatus.windows.dinner,
            reportGenerated: Boolean(dinnerReport),
            reportId: dinnerReport?.id || null,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/submissions', submissionLimiter, async (req, res, next) => {
    try {
      const parsed = SubmissionPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        return res.status(400).json({
          error: firstIssue?.message || 'Invalid submission data.',
          details: parsed.error.issues,
        });
      }

      const now = nowProvider();
      const windowStatus = getMealWindowStatus(now);
      const { hostel, room_number, representative_name, meal_type, students } = parsed.data;

      // 1. Validate meal deadline on server using IST time
      const windowCheck = isMealSubmissionOpen(windowStatus.ist.dateISO, meal_type, now);
      if (!windowCheck.allowed) {
        return res.status(403).json({
          code: 'MEAL_WINDOW_CLOSED',
          error: windowCheck.reason,
        });
      }

      // 2. Validate Boys Hostel weekly room timetable on server
      const timetableRows = await repo.getRoomTimetable();
      const roomCheck = validateRoomForSubmission({
        hostel,
        roomNumber: room_number,
        dayOfWeek: windowStatus.ist.dayOfWeek,
        dayName: windowStatus.ist.dayName,
        timetableRows,
      });

      if (!roomCheck.valid) {
        return res.status(403).json({
          code: 'ROOM_NOT_SCHEDULED',
          error: roomCheck.reason,
          responsibleRooms: roomCheck.responsibleRooms,
        });
      }

      // 3. Persist submission + student entries (unique constraint prevents duplicates)
      const created = await repo.createSubmission({
        meal_date: windowStatus.ist.dateISO,
        meal_type,
        hostel,
        room_number: roomCheck.normalizedRoom,
        representative_name,
        students,
        submitted_at: now.toISOString(),
      });

      return res.status(201).json({
        message: 'Meal list submitted successfully. It will be included in the automated combined report at the deadline.',
        receipt: {
          ...created,
          submitted_at_ist: formatISTTimestamp(created.submitted_at),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/submissions/:id', async (req, res, next) => {
    try {
      const sub = await repo.getSubmissionById(req.params.id);
      if (!sub) {
        return res.status(404).json({ error: 'Submission receipt not found.' });
      }
      return res.json({
        receipt: {
          ...sub,
          submitted_at_ist: formatISTTimestamp(sub.submitted_at),
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/history', async (req, res, next) => {
    try {
      const { date, meal_type, hostel, limit } = req.query;
      const list = await repo.listSubmissions({
        meal_date: date || undefined,
        meal_type: meal_type || undefined,
        hostel: hostel || undefined,
        limit: Math.min(Number(limit || 100), 300),
      });
      res.json({
        submissions: list.map((s) => ({
          ...s,
          submitted_at_ist: formatISTTimestamp(s.submitted_at),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports', async (req, res, next) => {
    try {
      const { date, meal_type, limit } = req.query;
      const reports = await repo.listMealReports({
        report_date: date || undefined,
        meal_type: meal_type || undefined,
        limit: Math.min(Number(limit || 30), 100),
      });
      res.json({
        reports: reports.map((r) => ({
          ...r,
          generated_at_ist: formatISTTimestamp(r.generated_at),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
