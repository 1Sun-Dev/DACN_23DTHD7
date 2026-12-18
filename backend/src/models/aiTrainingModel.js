const { pool } = require('../config/db');

const RUN_COLUMNS = `id, status, trigger_mode, created_by, kaggle_kernel, kaggle_version, kaggle_url,
  dataset_count, stage, message, metrics, model_url, installed_at, created_at, started_at, finished_at,
  token_expires_at`;

const parseRun = (row) => {
  if (!row) return null;
  let metrics = row.metrics;
  if (typeof metrics === 'string') {
    try {
      metrics = JSON.parse(metrics);
    } catch {
      metrics = null;
    }
  }
  return { ...row, metrics };
};

const aiTrainingModel = {
  /**
   * Lấy toàn bộ câu Part 5 đã duyệt (người soạn + AI đã duyệt) kèm 4 phương án.
   */
  async getApprovedPart5Questions() {
    const [questions] = await pool.query(
      `SELECT id, question_text, correct_answer, explanation_vi, topic, cefr_level, is_ai_generated
       FROM questions
       WHERE toeic_part = 'Part5' AND ai_review_status = 'approved'
       ORDER BY id ASC`
    );
    if (questions.length === 0) return [];

    const [options] = await pool.query(
      `SELECT question_id, option_label, option_text
       FROM question_options
       WHERE question_id IN (?)
       ORDER BY question_id ASC, option_label ASC`,
      [questions.map((q) => q.id)]
    );
    const byQuestion = new Map();
    for (const opt of options) {
      if (!byQuestion.has(opt.question_id)) byQuestion.set(opt.question_id, []);
      byQuestion.get(opt.question_id).push(opt);
    }
    return questions.map((q) => ({ ...q, options: byQuestion.get(q.id) || [] }));
  },

  async createRun({ triggerMode, tokenHash, tokenExpiresAt, createdBy }) {
    const [result] = await pool.query(
      `INSERT INTO ai_training_runs (status, trigger_mode, token_hash, token_expires_at, created_by, stage)
       VALUES ('queued', ?, ?, ?, ?, 'queued')`,
      [triggerMode, tokenHash, tokenExpiresAt, createdBy || null]
    );
    return result.insertId;
  },

  async findRunById(id) {
    const [rows] = await pool.query(`SELECT ${RUN_COLUMNS} FROM ai_training_runs WHERE id = ?`, [id]);
    return parseRun(rows[0]);
  },

  /** Dùng cho xác thực notebook: trả về run kèm token_hash. */
  async findRunWithToken(id) {
    const [rows] = await pool.query(
      `SELECT ${RUN_COLUMNS}, token_hash FROM ai_training_runs WHERE id = ?`,
      [id]
    );
    return parseRun(rows[0]);
  },

  async listRuns({ limit = 20 } = {}) {
    const [rows] = await pool.query(
      `SELECT ${RUN_COLUMNS} FROM ai_training_runs ORDER BY id DESC LIMIT ?`,
      [Number(limit)]
    );
    return rows.map(parseRun);
  },

  async findActiveRun() {
    const [rows] = await pool.query(
      `SELECT ${RUN_COLUMNS} FROM ai_training_runs
       WHERE status IN ('queued', 'running') AND token_expires_at > NOW()
       ORDER BY id DESC LIMIT 1`
    );
    return parseRun(rows[0]);
  },

  async findLatestSucceededRun() {
    const [rows] = await pool.query(
      `SELECT ${RUN_COLUMNS} FROM ai_training_runs
       WHERE status = 'succeeded' AND model_url IS NOT NULL
       ORDER BY id DESC LIMIT 1`
    );
    return parseRun(rows[0]);
  },

  /**
   * Cập nhật các cột được phép (bỏ qua giá trị undefined).
   */
  async updateRun(id, fields) {
    const allowed = [
      'status', 'stage', 'message', 'metrics', 'model_url', 'dataset_count', 'kaggle_kernel',
      'kaggle_version', 'kaggle_url', 'installed_at', 'started_at', 'finished_at'
    ];
    const sets = [];
    const values = [];
    for (const key of allowed) {
      if (fields[key] === undefined) continue;
      sets.push(`${key} = ?`);
      values.push(key === 'metrics' && fields[key] !== null ? JSON.stringify(fields[key]) : fields[key]);
    }
    if (sets.length === 0) return;
    values.push(id);
    await pool.query(`UPDATE ai_training_runs SET ${sets.join(', ')} WHERE id = ?`, values);
  }
};

module.exports = aiTrainingModel;
