import { getISTParts, MEAL_DEADLINES } from '../utils/istTime.js';

/**
 * Server-side IST scheduler.
 * Does not rely on any browser being open.
 * Safely handles server restarts & missed deadlines via idempotent DB checks.
 */
export class MealScheduler {
  constructor({ repo, reportService, nowProvider = () => new Date(), pollIntervalMs = 15000 }) {
    this.repo = repo;
    this.reportService = reportService;
    this.nowProvider = nowProvider;
    this.pollIntervalMs = pollIntervalMs;
    this.timer = null;
    this.running = false;
    this.lastRunAt = null;
    this.lastResult = null;
    this.lastError = null;
    this.recentExecutions = [];
  }

  _recordExecution(entry) {
    this.recentExecutions.unshift({ ...entry, timestamp: new Date().toISOString() });
    if (this.recentExecutions.length > 20) {
      this.recentExecutions.length = 20;
    }
  }

  async runTick() {
    if (this.running) return { skipped: true, reason: 'already_running' };
    this.running = true;
    try {
      const now = this.nowProvider();
      const ist = getISTParts(now);
      const settings = await this.repo.getAllSettings();
      const schedulerEnabled = settings.scheduler_enabled?.value?.enabled;
      if (schedulerEnabled === false) {
        this.lastRunAt = new Date().toISOString();
        this.lastResult = { paused: true, istDate: ist.dateISO, istTime: ist.time24 };
        return this.lastResult;
      }

      const actions = [];

      // Check Lunch (deadline 08:00 IST)
      if (ist.hours >= MEAL_DEADLINES.lunch.hour) {
        const existingLunch = await this.repo.getMealReportByDateAndType(ist.dateISO, 'lunch');
        if (!existingLunch) {
          const isCatchup = ist.hours > MEAL_DEADLINES.lunch.hour || ist.minutes >= 2;
          const res = await this.reportService.generateAndDeliver({
            reportDate: ist.dateISO,
            mealType: 'lunch',
            generatedBy: isCatchup ? 'catchup' : 'scheduler',
            overwriteIfExists: false,
            sendWhatsapp: true,
          });
          actions.push({
            mealType: 'lunch',
            date: ist.dateISO,
            generatedBy: isCatchup ? 'catchup' : 'scheduler',
            reportId: res.report?.id,
            whatsappStatus: res.whatsapp?.status,
            telegramStatus: res.telegram?.status,
          });
          this._recordExecution(actions[actions.length - 1]);
        }
      }

      // Check Dinner (deadline 16:00 IST)
      if (ist.hours >= MEAL_DEADLINES.dinner.hour) {
        const existingDinner = await this.repo.getMealReportByDateAndType(ist.dateISO, 'dinner');
        if (!existingDinner) {
          const isCatchup = ist.hours > MEAL_DEADLINES.dinner.hour || ist.minutes >= 2;
          const res = await this.reportService.generateAndDeliver({
            reportDate: ist.dateISO,
            mealType: 'dinner',
            generatedBy: isCatchup ? 'catchup' : 'scheduler',
            overwriteIfExists: false,
            sendWhatsapp: true,
          });
          actions.push({
            mealType: 'dinner',
            date: ist.dateISO,
            generatedBy: isCatchup ? 'catchup' : 'scheduler',
            reportId: res.report?.id,
            whatsappStatus: res.whatsapp?.status,
            telegramStatus: res.telegram?.status,
          });
          this._recordExecution(actions[actions.length - 1]);
        }
      }

      this.lastRunAt = new Date().toISOString();
      this.lastError = null;
      this.lastResult = { istDate: ist.dateISO, istTime: ist.time24, actions };
      return this.lastResult;
    } catch (err) {
      this.lastError = err.message || 'Scheduler tick failed';
      this._recordExecution({ error: this.lastError });
      return { error: this.lastError };
    } finally {
      this.running = false;
    }
  }

  start() {
    if (this.timer) return;
    // Run immediately on startup to catch up any missed deadlines after server restart
    this.runTick().catch(() => {});
    this.timer = setInterval(() => {
      this.runTick().catch(() => {});
    }, this.pollIntervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getStatus() {
    return {
      active: Boolean(this.timer),
      pollIntervalMs: this.pollIntervalMs,
      lastRunAt: this.lastRunAt,
      lastResult: this.lastResult,
      lastError: this.lastError,
      recentExecutions: this.recentExecutions,
    };
  }
}
