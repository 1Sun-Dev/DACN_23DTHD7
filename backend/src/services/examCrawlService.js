const { pool } = require('../config/db');
const worker = require('./study4WorkerClient');
const examCrawlModel = require('../models/examCrawlModel');
const notificationModel = require('../models/notificationModel');
const examSyncService = require('./examSyncService');
const { mirrorFeedMedia } = require('./mediaService');
const { parseStudy4Html } = require('../crawlers/study4/study4Parser');

/**
 * Đồng bộ đề study4 tự động qua Study4 Worker (docs/plans/study4-auto-sync-api.md).
 * Backend chủ động gọi worker (giống gọi Ollama): tạo job → mỗi lượt poll lấy HTML các đề đã xong
 * → parse + kiểm tra + chép media sang Cloudinary + nhập nháp → báo Admin.
 */

const MAX_PER_JOB = 3;
const FINAL_WORKER = new Set(['succeeded', 'partial', 'failed', 'blocked', 'cancelled']);
const OFFLINE_GIVE_UP_MS = 6 * 60 * 60 * 1000;
const SOURCE_ID = /^study4-\d+$/;

const httpError = (message, statusCode, extra = {}) => Object.assign(new Error(message), { statusCode, ...extra });

const OUTCOME_TO_ITEM = { DOWNLOADED: 'imported', NO_UPDATE: 'no_update', CHANGED: 'changed', FAILED: 'failed' };

const localStatusOf = (exam) => {
  if (!exam) return 'new';
  if (exam.source_checksum_changed_at) return 'changed';
  return exam.is_published ? 'published' : 'draft';
};

let polling = false;

const examCrawlService = {
  /** Trạng thái worker cho trang quản trị (giống /ai-questions/health) */
  async getStatus({ refresh = false } = {}) {
    const activeJob = await examCrawlModel.findActiveJob().catch(() => null);
    const base = {
      configured: worker.isConfigured(),
      workerHost: worker.baseUrl() ? new URL(worker.baseUrl()).host : null,
      activeJobId: activeJob?.id || null
    };
    if (!base.configured) return { ...base, online: false, error: 'Chưa cấu hình STUDY4_WORKER_URL / STUDY4_WORKER_TOKEN' };
    try {
      const h = await worker.health(refresh);
      return { ...base, online: true, ...h, workerActiveJobId: h.activeJobId };
    } catch (err) {
      return { ...base, online: false, error: err.message, errorCode: err.workerCode };
    }
  },

  /** Đề trên study4 + trạng thái trong hệ thống */
  async getCatalog({ refresh = false } = {}) {
    const data = await worker.catalog(refresh);
    const items = data?.items || [];
    const existing = await examCrawlModel.findExamsBySourceIds(items.map((i) => i.sourceExamId));
    const bySource = new Map(existing.map((e) => [e.source_exam_id, e]));
    return {
      fetchedAt: data?.fetchedAt || null,
      items: items.map((i) => {
        const exam = bySource.get(i.sourceExamId);
        return { ...i, localStatus: localStatusOf(exam), examId: exam?.id || null };
      })
    };
  },

  /**
   * Tạo lượt lấy đề.
   * @param {{ examIds?: string[], limit?: number, triggerType?: 'manual'|'schedule'|'webhook', userId?: number|null }} opts
   */
  async startJob({ examIds, limit, triggerType = 'manual', userId = null } = {}) {
    if (!worker.isConfigured()) throw httpError('Chưa cấu hình STUDY4_WORKER_URL / STUDY4_WORKER_TOKEN', 503);

    const conn = await pool.getConnection();
    try {
      const [[{ ok }]] = await conn.query("SELECT GET_LOCK('exam_crawl_start', 5) AS ok");
      if (ok !== 1) throw httpError('Đang có người khác tạo lượt lấy đề, thử lại sau ít giây', 409);
      try {
        const active = await examCrawlModel.findActiveJob();
        if (active) throw httpError(`Đang có lượt lấy đề #${active.id}, hãy chờ lượt đó xong`, 409, { jobId: active.id });

        let picked;
        if (Array.isArray(examIds) && examIds.length > 0) {
          const ids = [...new Set(examIds.map(String))].filter((id) => SOURCE_ID.test(id)).slice(0, MAX_PER_JOB);
          if (ids.length === 0) throw httpError('Mã đề phải có dạng study4-<số>', 400);
          // Tên đề lấy từ catalog nếu có (không bắt buộc)
          const catalog = await this.getCatalog().catch(() => ({ items: [] }));
          picked = ids.map((id) => ({ sourceExamId: id, title: catalog.items.find((c) => c.sourceExamId === id)?.title || null }));
        } else {
          const n = Math.min(Math.max(Number(limit) || 1, 1), MAX_PER_JOB);
          const catalog = await this.getCatalog();
          picked = catalog.items
            .filter((i) => i.localStatus === 'new')
            .slice(0, n)
            .map((i) => ({ sourceExamId: i.sourceExamId, title: i.title }));
          if (picked.length === 0) return { job: null, message: 'Không có đề mới trên study4' };
        }

        const jobId = await examCrawlModel.createJob({
          triggerType,
          requestedBy: userId,
          params: examIds?.length ? { examIds: picked.map((p) => p.sourceExamId) } : { limit: picked.length },
          items: picked
        });

        try {
          const wjob = await worker.createJob(picked);
          await examCrawlModel.updateJob(jobId, { worker_job_id: wjob.id, status: 'running', started_at: new Date() });
        } catch (err) {
          await examCrawlModel.updateJob(jobId, { status: 'failed', error: err.message.slice(0, 500), finished_at: new Date() });
          await examCrawlModel.cancelOpenItems(jobId);
          throw httpError(`Worker không nhận lượt lấy đề: ${err.message}`, err.statusCode || 502, { jobId });
        }
        return { job: await examCrawlModel.findJob(jobId), message: `Đang lấy ${picked.length} đề` };
      } finally {
        await conn.query("SELECT RELEASE_LOCK('exam_crawl_start')").catch(() => {});
      }
    } finally {
      conn.release();
    }
  },

  /** Nhập 1 đề worker đã lấy xong */
  async importItem(job, sourceExamId) {
    await examCrawlModel.updateItem(job.id, sourceExamId, { status: 'running', stage: 'import' });
    try {
      const html = await worker.getExamHtml(job.worker_job_id, sourceExamId);
      const { feed: parsed, warnings } = parseStudy4Html({ detailsHtml: html.detailsHtml, resultHtml: html.resultHtml });

      // Chỉ chép media khi đề chưa có trong hệ thống (tránh tải lên thừa)
      const [existing] = await examCrawlModel.findExamsBySourceIds([parsed.source_exam_id]);
      let feed = parsed;
      let media = { mirrored: 0, failed: [] };
      if (!existing) {
        media = await mirrorFeedMedia(parsed);
        feed = media.feed;
      }

      const result = await examSyncService.importExamFeeds([feed], {
        triggerType: 'crawler',
        triggeredBy: job.requested_by || null,
        sourceName: 'study4.com'
      });
      const r = result.results[0] || {};
      const problems = [
        ...(r.errors || []),
        ...(media.failed.length ? [`${media.failed.length} file media giữ link gốc (${media.failed[0].error})`] : []),
        ...(warnings?.length ? [`${warnings.length} cảnh báo parser`] : [])
      ];
      await examCrawlModel.updateItem(job.id, sourceExamId, {
        status: OUTCOME_TO_ITEM[r.outcome] || 'failed',
        stage: null,
        exam_id: r.examId || existing?.id || null,
        sync_log_id: result.logId || null,
        valid_questions: r.stats?.validQuestions ?? null,
        total_questions: r.stats?.totalQuestions ?? null,
        media_mirrored: media.mirrored,
        error: problems.length ? problems.join('; ').slice(0, 500) : null,
        ...(feed.title && { title: String(feed.title).slice(0, 200) })
      });
    } catch (err) {
      await examCrawlModel.updateItem(job.id, sourceExamId, {
        status: 'failed',
        stage: null,
        error: `Lỗi nhập đề: ${err.message}`.slice(0, 500)
      });
    }
  },

  /**
   * Theo dõi lượt đang chạy (scheduler gọi định kỳ). Render ngủ giữa chừng thì lúc thức dậy chạy tiếp.
   */
  async pollActiveJob() {
    if (polling) return { skipped: true };
    polling = true;
    try {
      const job = await examCrawlModel.findActiveJob();
      if (!job) return { idle: true };
      if (!job.worker_job_id) {
        await examCrawlModel.updateJob(job.id, { status: 'failed', error: 'Lượt chưa được worker nhận', finished_at: new Date() });
        return { failed: true };
      }

      let wjob;
      try {
        wjob = await worker.getJob(job.worker_job_id);
      } catch (err) {
        const age = Date.now() - new Date(job.started_at || job.created_at).getTime();
        if (/Không tìm thấy job/i.test(err.message)) {
          await this.finalize(job, null, 'Worker đã khởi động lại nên mất lượt này. Hãy tạo lượt mới.');
        } else if (age > OFFLINE_GIVE_UP_MS) {
          await this.finalize(job, null, `Mất kết nối worker quá lâu: ${err.message}`);
        }
        return { error: err.message };
      }

      const items = await examCrawlModel.findItems(job.id);
      const byId = new Map(items.map((i) => [i.source_exam_id, i]));
      for (const wi of wjob.items || []) {
        const item = byId.get(wi.sourceExamId);
        if (!item || !['queued', 'running'].includes(item.status)) continue;
        if (wi.status === 'done' && wi.ready) {
          await this.importItem(job, wi.sourceExamId);
        } else if (wi.status === 'running') {
          if (item.status !== 'running' || item.stage !== wi.stage) {
            await examCrawlModel.updateItem(job.id, wi.sourceExamId, { status: 'running', stage: wi.stage || null });
          }
        } else if (wi.status === 'failed' || wi.status === 'cancelled') {
          await examCrawlModel.updateItem(job.id, wi.sourceExamId, {
            status: wi.status,
            stage: null,
            error: wi.error ? String(wi.error).slice(0, 500) : wi.status === 'cancelled' ? 'Đã hủy' : null
          });
        }
      }

      if (FINAL_WORKER.has(wjob.status)) await this.finalize(job, wjob);
      return { status: wjob.status };
    } finally {
      polling = false;
    }
  },

  /** Chốt lượt, đếm kết quả, báo Admin */
  async finalize(job, wjob, error = null) {
    const items = await examCrawlModel.findItems(job.id);
    for (const it of items.filter((i) => ['queued', 'running'].includes(i.status))) {
      await examCrawlModel.updateItem(job.id, it.source_exam_id, { status: 'cancelled', stage: null });
      it.status = 'cancelled';
    }
    const ok = items.filter((i) => ['imported', 'no_update', 'changed'].includes(i.status));
    const failed = items.filter((i) => i.status === 'failed');
    let status;
    if (error) status = 'failed';
    else if (wjob?.status === 'blocked') status = 'blocked';
    else if (wjob?.status === 'cancelled') status = 'cancelled';
    else if (failed.length === 0 && ok.length > 0) status = 'succeeded';
    else if (ok.length > 0) status = 'partial';
    else status = 'failed';

    await examCrawlModel.updateJob(job.id, {
      status,
      done_count: ok.length,
      failed_count: failed.length,
      error: (error || wjob?.error || null)?.slice(0, 500) || null,
      finished_at: new Date()
    });
    await this.notifyAdmins(job.id, status, items, error || wjob?.error).catch((e) =>
      console.warn('[ExamCrawl] Không gửi được thông báo:', e.message)
    );
  },

  async notifyAdmins(jobId, status, items, error) {
    const imported = items.filter((i) => i.status === 'imported');
    if (status === 'succeeded' && imported.length === 0) return; // không có gì mới, không làm phiền
    const recipients = await examCrawlModel.listActiveAdminIds();
    if (recipients.length === 0) return;

    const title =
      status === 'blocked'
        ? 'Đồng bộ study4: bị chặn'
        : imported.length > 0
          ? `Đồng bộ study4: ${imported.length} đề nháp mới`
          : `Đồng bộ study4: lượt #${jobId} không nhập được đề`;
    const lines = [
      ...imported.map((i) => `• ${i.title || i.source_exam_id}: ${i.valid_questions ?? '?'}/${i.total_questions ?? '?'} câu hợp lệ, chờ xuất bản`),
      ...items.filter((i) => i.status === 'failed').map((i) => `• ${i.title || i.source_exam_id}: lỗi (${i.error || 'không rõ'})`),
      ...(error ? [`Lý do: ${error}`] : []),
      'Xem ở Trang làm việc → Đồng bộ đề thi.'
    ];
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await notificationModel.createNotificationWithRecipients(conn, {
        sender_id: null,
        course_id: null,
        title: title.slice(0, 150),
        content: lines.join('\n'),
        recipientUserIds: recipients
      });
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async cancelJob(id) {
    const job = await examCrawlModel.findJob(id);
    if (!job) throw httpError('Không tìm thấy lượt lấy đề', 404);
    if (!['queued', 'running'].includes(job.status)) return job;
    try {
      if (job.worker_job_id) await worker.cancelJob(job.worker_job_id);
      // Worker dừng sau đề đang chạy; lượt poll tiếp theo sẽ chốt
    } catch {
      await this.finalize(job, { status: 'cancelled' });
    }
    return examCrawlModel.findJob(id);
  },

  listJobs: (limit) => examCrawlModel.listJobs(limit),

  async getJob(id) {
    const job = await examCrawlModel.findJob(id);
    if (!job) throw httpError('Không tìm thấy lượt lấy đề', 404);
    return job;
  }
};

module.exports = examCrawlService;
