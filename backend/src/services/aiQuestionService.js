const axios = require('axios');
const aiQuestionModel = require('../models/aiQuestionModel');
const { validateAiQuestion } = require('../utils/aiQuestionValidator');

const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'english-qg';

/**
 * OLLAMA_BASE_URL có thể kèm tài khoản Basic Auth, vd https://user:pass@abc.ngrok-free.app
 * (web deploy trên Render gọi Ollama ở máy cá nhân qua tunnel có mật khẩu).
 * Mật khẩu chỉ dùng để gọi Ollama, không bao giờ trả về giao diện hay ghi vào log.
 */
const parseOllamaUrl = (raw) => {
  try {
    const u = new URL(raw);
    const auth = u.username
      ? { username: decodeURIComponent(u.username), password: decodeURIComponent(u.password) }
      : undefined;
    u.username = '';
    u.password = '';
    return { baseUrl: u.toString().replace(/\/+$/, ''), auth };
  } catch {
    return { baseUrl: raw, auth: undefined };
  }
};

const { baseUrl: OLLAMA_BASE_URL, auth: OLLAMA_AUTH } = parseOllamaUrl(
  (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').trim()
);

const ollamaHttp = axios.create({
  baseURL: OLLAMA_BASE_URL,
  auth: OLLAMA_AUTH,
  headers: {
    // ngrok bản free chèn trang cảnh báo trước request; header này bỏ qua trang đó
    'ngrok-skip-browser-warning': '1',
    ...(process.env.OLLAMA_API_KEY && !OLLAMA_AUTH ? { Authorization: `Bearer ${process.env.OLLAMA_API_KEY}` } : {})
  }
});
const MAX_RETRY_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 90000;
// Tổng ngân sách thời gian cho 1 request /generate; phải nhỏ hơn timeout phía frontend (180s)
// để luôn trả về kết quả từng phần thay vì client bị timeout trong khi server vẫn đang lưu câu hỏi.
const GENERATION_BUDGET_MS = Number(process.env.AI_GENERATION_BUDGET_MS) || 170000;
const MIN_ATTEMPT_MS = 5000;

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Prompt phải giống hệt dòng "input" lúc train (make_input trong ai_training/kaggle/make_notebook.py);
 * system prompt nằm sẵn trong Modelfile. Thêm chữ vào đây làm model lệch khỏi định dạng đã học.
 */
const buildPrompt = ({ topic, cefrLevel, toeicPart }) =>
  `Dạng bài: Trắc nghiệm điền vào chỗ trống (${toeicPart}) | Chủ đề: ${topic} | Trình độ: ${cefrLevel}`;

const aiQuestionService = {
  /**
   * Kiểm tra kết nối tới Ollama cục bộ và xem model english-qg đã được nạp chưa.
   */
  async checkOllamaHealth() {
    try {
      const response = await ollamaHttp.get('/api/tags', { timeout: 10000 });
      const models = Array.isArray(response.data?.models) ? response.data.models : [];
      const modelNames = models.map((m) => m.name).filter(Boolean);
      const modelLoaded = modelNames.some(
        (name) => name === OLLAMA_MODEL || name.startsWith(`${OLLAMA_MODEL}:`)
      );

      return {
        online: true,
        baseUrl: OLLAMA_BASE_URL,
        targetModel: OLLAMA_MODEL,
        modelLoaded,
        availableModels: modelNames
      };
    } catch (err) {
      return {
        online: false,
        baseUrl: OLLAMA_BASE_URL,
        targetModel: OLLAMA_MODEL,
        modelLoaded: false,
        availableModels: [],
        error: err.response?.status === 401 ? 'Sai tài khoản/mật khẩu tunnel trong OLLAMA_BASE_URL' : err.message
      };
    }
  },

  /**
   * Gọi Ollama sinh 1 câu hỏi theo đúng prompt đã train, có tự động retry tối đa 3 lần nếu lỗi JSON/Schema/Timeout.
   */
  async generateSingleQuestion({ topic, cefrLevel = 'B1', toeicPart = 'Part5', deadline = Infinity }) {
    const prompt = buildPrompt({ topic, cefrLevel, toeicPart });
    let lastErrors = [];

    for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
      const remainingMs = deadline - Date.now();
      if (remainingMs < MIN_ATTEMPT_MS) {
        lastErrors.push('Hết ngân sách thời gian cho lượt sinh này');
        break;
      }

      try {
        const response = await ollamaHttp.post(
          '/api/generate',
          {
            model: OLLAMA_MODEL,
            prompt,
            format: 'json',
            stream: false,
            options: {
              temperature: 0.5,
              top_p: 0.9,
              repeat_penalty: 1.15
            }
          },
          { timeout: Math.min(REQUEST_TIMEOUT_MS, remainingMs) }
        );

        const rawResponse = response.data?.response;
        const validation = validateAiQuestion(rawResponse, topic);

        if (validation.valid) {
          return {
            question: validation.data,
            rawAiJson: rawResponse,
            attempts: attempt
          };
        }

        lastErrors = validation.errors || ['Đầu ra không đạt chuẩn Schema'];
        console.warn(
          `⚠️ [AI Generate] Attempt ${attempt}/${MAX_RETRY_ATTEMPTS} (${topic} - ${cefrLevel}) thất bại kiểm định: ${lastErrors.join(' | ')}`
        );
      } catch (err) {
        if (err.code === 'ECONNREFUSED') {
          console.warn(
            `⚠️ [AI Generate] Attempt ${attempt}/${MAX_RETRY_ATTEMPTS} lỗi kết nối Ollama (${OLLAMA_BASE_URL}): ${err.message}`
          );
          throw createHttpError(
            `Không thể kết nối tới Ollama (${OLLAMA_BASE_URL}): ${err.message}`,
            503
          );
        }

        const isTimeout = err.code === 'ETIMEDOUT' || err.code === 'ECONNABORTED';
        const reasonLabel = isTimeout ? 'Lỗi timeout' : 'Lỗi gọi API/Parse';
        lastErrors = [`${reasonLabel}: ${err.message}`];
        console.warn(
          `⚠️ [AI Generate] Attempt ${attempt}/${MAX_RETRY_ATTEMPTS} (${topic} - ${cefrLevel}) ${reasonLabel}: ${err.message}`
        );
      }
    }

    throw createHttpError(
      `AI sinh câu hỏi thất bại (tối đa ${MAX_RETRY_ATTEMPTS} lần thử): ${lastErrors.join(' | ')}`,
      502
    );
  },

  /**
   * Sinh tuần tự 1-5 câu hỏi và lưu vào MySQL ở trạng thái 'pending' (Human-in-the-loop).
   */
  async generateAndSaveQuestions({ topic, cefrLevel = 'B1', toeicPart = 'Part5', count = 1 }) {
    if (!topic || typeof topic !== 'string' || !topic.trim()) {
      throw createHttpError('Vui lòng cung cấp chủ đề (topic) để AI sinh câu hỏi', 400);
    }

    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 5) {
      throw createHttpError('Số lượng câu hỏi mỗi lần sinh (count) phải là số nguyên từ 1 đến 5', 400);
    }

    const startTime = Date.now();
    const deadline = startTime + GENERATION_BUDGET_MS;
    const savedQuestions = [];
    const failures = [];

    for (let i = 0; i < parsedCount; i++) {
      if (deadline - Date.now() < MIN_ATTEMPT_MS) {
        failures.push({ index: i + 1, error: 'Bỏ qua do hết ngân sách thời gian của request' });
        continue;
      }

      try {
        const { question, rawAiJson, attempts } = await this.generateSingleQuestion({
          topic: topic.trim(),
          cefrLevel,
          toeicPart,
          deadline
        });

        const saved = await aiQuestionModel.savePendingAiQuestion(question, rawAiJson);
        savedQuestions.push({
          ...saved,
          attempts
        });
      } catch (err) {
        // Nếu Ollama hoàn toàn không kết nối được ở câu đầu tiên thì báo lỗi ngay
        if (err.statusCode === 503 && savedQuestions.length === 0) {
          throw err;
        }
        failures.push({
          index: i + 1,
          error: err.message
        });
      }
    }

    return {
      requestedCount: parsedCount,
      savedCount: savedQuestions.length,
      failedCount: failures.length,
      execution_time_ms: Date.now() - startTime,
      questions: savedQuestions,
      failures
    };
  },

  /**
   * Lấy danh sách câu hỏi AI phân trang theo trạng thái duyệt.
   */
  async getAiQuestions({ status = 'pending', page = 1, limit = 20 }) {
    const allowedStatuses = new Set(['pending', 'approved', 'rejected', 'all']);
    const normalizedStatus = allowedStatuses.has(status) ? status : 'pending';
    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.max(1, Math.min(Number(limit) || 20, 100));
    const offset = (currentPage - 1) * pageLimit;

    const { items, totalCount } = await aiQuestionModel.getAiQuestionsByStatus(
      normalizedStatus,
      pageLimit,
      offset
    );

    return {
      items,
      pagination: {
        totalCount,
        currentPage,
        limit: pageLimit,
        totalPages: Math.ceil(totalCount / pageLimit) || 1
      }
    };
  },

  /**
   * Duyệt hoặc từ chối câu hỏi AI (hỗ trợ chỉnh sửa nội dung trước khi lưu).
   */
  async reviewAiQuestion(questionId, reviewPayload) {
    const parsedId = Number(questionId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw createHttpError('ID câu hỏi phải là số nguyên dương hợp lệ', 400);
    }

    const { status, question_text, explanation_vi, correct_answer, options } = reviewPayload || {};

    if (!['approved', 'rejected'].includes(status)) {
      throw createHttpError("Trạng thái duyệt (status) phải là 'approved' hoặc 'rejected'", 400);
    }

    if (correct_answer !== undefined) {
      const normalizedAns = String(correct_answer).trim().toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(normalizedAns)) {
        throw createHttpError('correct_answer phải là một trong các giá trị: A, B, C, D', 400);
      }
    }

    const updated = await aiQuestionModel.reviewAiQuestion(questionId, {
      status,
      question_text,
      explanation_vi,
      correct_answer,
      options
    });

    if (!updated) {
      throw createHttpError(`Không tìm thấy câu hỏi AI với ID = ${questionId}`, 404);
    }

    return updated;
  }
};

module.exports = aiQuestionService;
