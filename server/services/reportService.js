import { buildCombinedMealReport } from '../utils/reportFormatter.js';

export class ReportService {
  constructor({ repo, whatsappService, telegramService = null }) {
    this.repo = repo;
    this.whatsappService = whatsappService;
    this.telegramService = telegramService;
    this._inFlight = new Set();
  }

  /**
   * Generates a combined Boys + Girls report for (reportDate, mealType) and dispatches to WhatsApp & Telegram once.
   * Safe against concurrent calls and duplicate executions.
   */
  async generateAndDeliver({
    reportDate,
    mealType,
    generatedBy = 'scheduler',
    overwriteIfExists = false,
    sendWhatsapp = true,
  }) {
    const lockKey = `${reportDate}:${mealType}`;
    if (this._inFlight.has(lockKey)) {
      const existing = await this.repo.getMealReportByDateAndType(reportDate, mealType);
      return { report: existing, created: false, inFlight: true };
    }

    this._inFlight.add(lockKey);
    try {
      const existing = await this.repo.getMealReportByDateAndType(reportDate, mealType);
      if (existing && !overwriteIfExists) {
        return {
          report: existing,
          created: false,
          whatsapp: { status: 'already_processed', skipped: true },
          telegram: { status: 'already_processed', skipped: true },
        };
      }

      const submissions = await this.repo.listSubmissions({
        meal_date: reportDate,
        meal_type: mealType,
        limit: 500,
      });

      const reportPayload = buildCombinedMealReport({
        reportDate,
        mealType,
        submissions,
      });

      const { report, created } = await this.repo.createOrReplaceMealReport(
        {
          ...reportPayload,
          generated_by: generatedBy,
        },
        { overwriteIfExists }
      );

      let whatsappResult = null;
      let telegramResult = null;
      if (sendWhatsapp) {
        whatsappResult = await this.whatsappService.sendReport(report, { isRetry: false });
        if (this.telegramService) {
          telegramResult = await this.telegramService.sendReport(report, { isRetry: false });
        }
      }

      return { report, created, whatsapp: whatsappResult, telegram: telegramResult };
    } finally {
      this._inFlight.delete(lockKey);
    }
  }
}
