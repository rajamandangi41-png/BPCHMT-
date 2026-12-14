const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const MEAL_DEADLINES = {
  lunch: { hour: 8, minute: 0, label: '8:00 AM IST' },
  dinner: { hour: 16, minute: 0, label: '4:00 PM IST' },
};

function pad2(num) {
  return String(num).padStart(2, '0');
}

/**
 * Converts a JS Date (UTC) into Asia/Kolkata (IST) calendar & clock components.
 */
export function getISTParts(date = new Date()) {
  const istShifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth() + 1;
  const day = istShifted.getUTCDate();
  const hours = istShifted.getUTCHours();
  const minutes = istShifted.getUTCMinutes();
  const seconds = istShifted.getUTCSeconds();
  const dayOfWeek = istShifted.getUTCDay();

  const dateISO = `${year}-${pad2(month)}-${pad2(day)}`;
  const displayDate = `${pad2(day)}-${pad2(month)}-${year}`;
  const time24 = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    dayOfWeek,
    dayName: DAY_NAMES[dayOfWeek],
    dateISO,
    displayDate,
    time24,
    utcMs: date.getTime(),
  };
}

/**
 * Returns the UTC epoch milliseconds for a specific IST date + HH:MM:SS.
 */
export function istDateTimeToUtcMs(dateISO, hour, minute = 0, second = 0) {
  const [y, m, d] = dateISO.split('-').map(Number);
  const utcAsIfIST = Date.UTC(y, m - 1, d, hour, minute, second, 0);
  return utcAsIfIST - IST_OFFSET_MS;
}

/**
 * Formats YYYY-MM-DD as DD-MM-YYYY.
 */
export function formatDisplayDate(dateISO) {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return dateISO || '';
  const [y, m, d] = dateISO.split('-');
  return `${d}-${m}-${y}`;
}

/**
 * Formats an ISO timestamp in IST human-readable format.
 */
export function formatISTTimestamp(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const p = getISTParts(d);
  const hour12 = p.hours % 12 || 12;
  const ampm = p.hours >= 12 ? 'PM' : 'AM';
  return `${p.displayDate} ${pad2(hour12)}:${pad2(p.minutes)}:${pad2(p.seconds)} ${ampm} IST`;
}

/**
 * Computes exact OPEN/CLOSED status and countdowns for Lunch (08:00 IST) and Dinner (16:00 IST).
 */
export function getMealWindowStatus(now = new Date()) {
  const parts = getISTParts(now);
  const lunchDeadlineMs = istDateTimeToUtcMs(parts.dateISO, MEAL_DEADLINES.lunch.hour, MEAL_DEADLINES.lunch.minute, 0);
  const dinnerDeadlineMs = istDateTimeToUtcMs(parts.dateISO, MEAL_DEADLINES.dinner.hour, MEAL_DEADLINES.dinner.minute, 0);
  const nowMs = now.getTime();

  const lunchOpen = nowMs < lunchDeadlineMs;
  const dinnerOpen = nowMs < dinnerDeadlineMs;

  let activeMeal = 'closed';
  if (lunchOpen) {
    activeMeal = 'lunch';
  } else if (dinnerOpen) {
    activeMeal = 'dinner';
  }

  return {
    nowISO: now.toISOString(),
    ist: parts,
    activeMeal,
    windows: {
      lunch: {
        mealType: 'lunch',
        label: 'Lunch',
        deadlineLabel: MEAL_DEADLINES.lunch.label,
        deadlineUtcMs: lunchDeadlineMs,
        deadlineISO: new Date(lunchDeadlineMs).toISOString(),
        isOpen: lunchOpen,
        status: lunchOpen ? 'OPEN' : 'CLOSED',
        remainingMs: Math.max(0, lunchDeadlineMs - nowMs),
      },
      dinner: {
        mealType: 'dinner',
        label: 'Dinner',
        deadlineLabel: MEAL_DEADLINES.dinner.label,
        deadlineUtcMs: dinnerDeadlineMs,
        deadlineISO: new Date(dinnerDeadlineMs).toISOString(),
        isOpen: dinnerOpen,
        status: dinnerOpen ? 'OPEN' : 'CLOSED',
        remainingMs: Math.max(0, dinnerDeadlineMs - nowMs),
      },
    },
  };
}

/**
 * Returns whether a specific meal_date + meal_type is currently open for submission.
 * Only today's IST date is accepted, and current IST time must be strictly before deadline.
 */
export function isMealSubmissionOpen(mealDate, mealType, now = new Date()) {
  const windowInfo = getMealWindowStatus(now);
  if (mealDate !== windowInfo.ist.dateISO) {
    return { allowed: false, reason: `Submissions are only accepted for today (${windowInfo.ist.displayDate}).` };
  }
  const win = windowInfo.windows[mealType];
  if (!win) {
    return { allowed: false, reason: 'Invalid meal type.' };
  }
  if (!win.isOpen) {
    return {
      allowed: false,
      reason: `${win.label} submission window is CLOSED (deadline was ${win.deadlineLabel}). Late submissions are not accepted.`,
    };
  }
  return { allowed: true, windowInfo };
}
