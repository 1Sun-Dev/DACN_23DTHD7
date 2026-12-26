const { pool } = require('../config/db');

const ACTIVE = ['queued', 'running'];

const parseJson = (v) => {
  if (v == null || typeof v === 'object') return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

const examCrawlModel = {
  async createJob({ triggerType, requestedBy, params, items }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [res] = await conn.query(
        'INSERT INTO exam_crawl_jobs (trigger_type, requested_by, params, total) VALUES (?, ?, ?, ?)',
        [triggerType, requestedBy || null, JSON.stringify(params || {}), items.length]
      );
      const jobId = res.insertId;
      await conn.query('INSERT INTO exam_crawl_items (job_id, source_exam_id, title) VALUES ?', [
        items.map((i) => [jobId, i.sourceExamId, i.title ? String(i.title).slice(0, 200) : null])
      ]);
      await conn.commit();
      return jobId;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async updateJob(id, fields) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return;
    await pool.query(`UPDATE exam_crawl_jobs SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [
      ...keys.map((k) => fields[k]),
      id
    ]);
  },

  async updateItem(jobId, sourceExamId, fields) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return;
    await pool.query(
      `UPDATE exam_crawl_items SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE job_id = ? AND source_exam_id = ?`,
      [...keys.map((k) => fields[k]), jobId, sourceExamId]
    );
  },

  async cancelOpenItems(jobId) {
    await pool.query(
      "UPDATE exam_crawl_items SET status = 'cancelled', stage = NULL WHERE job_id = ? AND status IN ('queued', 'running')",
      [jobId]
    );
  },

  async findActiveJob() {
    const [rows] = await pool.query(
      `SELECT * FROM exam_crawl_jobs WHERE status IN (?) ORDER BY id DESC LIMIT 1`,
      [ACTIVE]
    );
    return rows[0] ? { ...rows[0], params: parseJson(rows[0].params) } : null;
  },

  async findItems(jobId) {
    const [rows] = await pool.query(
      `SELECT ci.*, e.title AS exam_title, e.is_published
         FROM exam_crawl_items ci
         LEFT JOIN exams e ON e.id = ci.exam_id
        WHERE ci.job_id = ?
        ORDER BY ci.id`,
      [jobId]
    );
    return rows;
  },

  async findJob(id) {
    const [rows] = await pool.query(
      `SELECT j.*, COALESCE(u.full_name, u.username) AS requested_by_name
         FROM exam_crawl_jobs j LEFT JOIN users u ON u.id = j.requested_by
        WHERE j.id = ?`,
      [id]
    );
    if (!rows[0]) return null;
    return { ...rows[0], params: parseJson(rows[0].params), items: await this.findItems(id) };
  },

  async listJobs(limit = 20) {
    const [rows] = await pool.query(
      `SELECT j.*, COALESCE(u.full_name, u.username) AS requested_by_name
         FROM exam_crawl_jobs j LEFT JOIN users u ON u.id = j.requested_by
        ORDER BY j.id DESC LIMIT ?`,
      [Math.min(Number(limit) || 20, 100)]
    );
    return rows.map((r) => ({ ...r, params: parseJson(r.params) }));
  },

  /** Đề đã có trong hệ thống theo source_exam_id */
  async findExamsBySourceIds(sourceIds) {
    if (!sourceIds.length) return [];
    const [rows] = await pool.query(
      `SELECT id, source_exam_id, title, is_published, source_checksum_changed_at
         FROM exams WHERE source_exam_id IN (?)`,
      [sourceIds]
    );
    return rows;
  },

  async listActiveAdminIds() {
    const [rows] = await pool.query("SELECT id FROM users WHERE role = 'Admin' AND is_active = 1");
    return rows.map((r) => r.id);
  }
};

module.exports = examCrawlModel;
