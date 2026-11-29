const cron = require('node-cron');
const examSyncService = require('../services/examSyncService');

const DEFAULT_CRON_SCHEDULE = '0 0 * * *';

/**
 * Khởi chạy Cronjob tự động kiểm tra và đồng bộ đề thi mới.
 */
const startExamSyncJob = () => {
  const configuredSchedule = process.env.EXAM_SYNC_CRON || DEFAULT_CRON_SCHEDULE;
  const schedule = cron.validate(configuredSchedule)
    ? configuredSchedule
    : DEFAULT_CRON_SCHEDULE;

  if (configuredSchedule !== schedule) {
    console.warn(
      `⚠️ [Cronjob] Biểu thức EXAM_SYNC_CRON="${configuredSchedule}" không hợp lệ, dùng mặc định "${DEFAULT_CRON_SCHEDULE}".`
    );
  }

  const task = cron.schedule(schedule, async () => {
    console.log('⏳ [Cronjob] Bắt đầu kiểm tra nguồn đề thi mới (Auto-Sync Exam)...');
    const result = await examSyncService.checkAndSyncExams();
    console.log(
      `✅ [Cronjob] Auto-Sync Exam hoàn tất: status=${result.status}, newExams=${result.newExamsCount}, time=${result.executionTimeMs}ms`
    );
  });

  console.log(`⏰ [Cronjob] Auto-Sync Exam đã sẵn sàng (Lịch chạy: "${schedule}")`);
  return task;
};

module.exports = {
  startExamSyncJob
};
