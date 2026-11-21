const fs = require('fs');
const path = require('path');
const submissionModel = require('../models/submissionModel');

/**
 * Hàm tính số lượng từ (Word Count) tự động và chuẩn hóa (WBS 8.3.4)
 * @param {string} text
 * @returns {number}
 */
const countWords = (text) => {
  if (!text || typeof text !== 'string') return 0;
  // Bỏ thẻ HTML nếu có và tách theo khoảng trắng
  const cleanText = text.replace(/<[^>]*>/g, ' ').trim();
  const words = cleanText.match(/\S+/g);
  return words ? words.length : 0;
};

/**
 * Xóa file trên đĩa an toàn (không ném lỗi nếu file không tồn tại)
 */
const safeDeleteFile = (relativeUrl) => {
  if (!relativeUrl) return;
  try {
    const filePath = path.join(__dirname, '../..', relativeUrl);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn('Không thể xóa file cũ:', err.message);
  }
};

const submissionService = {
  /**
   * Lấy danh sách bài nộp có bộ lọc và phân quyền (WBS 8.2, 8.7)
   */
  async getSubmissions(query, user) {
    const { page = 1, limit = 10, exerciseId, submissionType, status, keyword, userId } = query;
    return await submissionModel.findSubmissions({
      userId: user.role === 'Learner' ? user.userId : (userId || null),
      role: user.role,
      exerciseId: exerciseId ? Number(exerciseId) : null,
      submissionType: submissionType || null,
      status: status || null,
      keyword: keyword || null,
      page: Number(page),
      limit: Number(limit)
    });
  },

  /**
   * Xem chi tiết 1 bài nộp (WBS 8.2)
   */
  async getSubmissionDetails(id, user) {
    const submission = await submissionModel.findSubmissionById(id);
    if (!submission) {
      const error = new Error('Không tìm thấy bài nộp');
      error.statusCode = 404;
      throw error;
    }

    // Kiểm tra phân quyền: Học viên chỉ được xem bài của chính mình
    if (!['Admin', 'Teacher'].includes(user.role) && submission.user_id !== user.userId) {
      const error = new Error('Bạn không có quyền xem bài nộp này');
      error.statusCode = 403;
      throw error;
    }

    return submission;
  },

  /**
   * Nộp bài viết Writing kèm tự động tính word_count (WBS 8.3.3, 8.3.4)
   */
  async submitWriting({ userId, exerciseId, writingContent }) {
    if (!exerciseId) {
      const error = new Error('Vui lòng chọn bài tập thực hành Writing');
      error.statusCode = 400;
      throw error;
    }

    if (!writingContent || !writingContent.trim()) {
      const error = new Error('Nội dung bài viết không được để trống');
      error.statusCode = 400;
      throw error;
    }

    // Kiểm tra bài tập tồn tại
    const exercise = await submissionModel.findExerciseById(exerciseId);
    if (!exercise) {
      const error = new Error('Bài tập không tồn tại trong hệ thống');
      error.statusCode = 404;
      throw error;
    }

    const wordCount = countWords(writingContent);

    const submissionId = await submissionModel.createSubmission({
      userId,
      exerciseId: Number(exerciseId),
      submissionType: 'writing',
      writingContent: writingContent.trim(),
      wordCount,
      speakingAudioUrl: null,
      audioDurationSeconds: 0
    });

    return await submissionModel.findSubmissionById(submissionId);
  },

  /**
   * Nộp bài thu âm Speaking kèm ghi nhận thời lượng audio (WBS 8.4.3, 8.4.4)
   */
  async submitSpeaking({ userId, exerciseId, file, audioDurationSeconds = 0 }) {
    if (!exerciseId) {
      const error = new Error('Vui lòng chọn bài tập thực hành Speaking');
      error.statusCode = 400;
      throw error;
    }

    if (!file) {
      const error = new Error('Vui lòng tải lên hoặc thu âm file bài nói Speaking');
      error.statusCode = 400;
      throw error;
    }

    // Kiểm tra bài tập tồn tại
    const exercise = await submissionModel.findExerciseById(exerciseId);
    if (!exercise) {
      // Dọn file vừa upload nếu exercise không tồn tại
      safeDeleteFile(`/uploads/speaking-submissions/${file.filename}`);
      const error = new Error('Bài tập không tồn tại trong hệ thống');
      error.statusCode = 404;
      throw error;
    }

    const speakingAudioUrl = `/uploads/speaking-submissions/${file.filename}`;
    const duration = Math.max(0, parseInt(audioDurationSeconds, 10) || 0);

    const submissionId = await submissionModel.createSubmission({
      userId,
      exerciseId: Number(exerciseId),
      submissionType: 'speaking',
      writingContent: null,
      wordCount: 0,
      speakingAudioUrl,
      audioDurationSeconds: duration
    });

    return await submissionModel.findSubmissionById(submissionId);
  },

  /**
   * Chỉnh sửa 1 bài nộp (chỉ khi status = 'submitted', chưa được chấm) (WBS 8.5)
   */
  async updateSubmission(id, user, data, file = null) {
    const submission = await submissionModel.findSubmissionById(id);
    if (!submission) {
      if (file) safeDeleteFile(`/uploads/speaking-submissions/${file.filename}`);
      const error = new Error('Không tìm thấy bài nộp');
      error.statusCode = 404;
      throw error;
    }

    // Học viên chỉ được sửa bài của mình
    if (!['Admin', 'Teacher'].includes(user.role) && submission.user_id !== user.userId) {
      if (file) safeDeleteFile(`/uploads/speaking-submissions/${file.filename}`);
      const error = new Error('Bạn không có quyền chỉnh sửa bài nộp này');
      error.statusCode = 403;
      throw error;
    }

    // Kiểm tra trạng thái: Không cho phép sửa nếu đã chấm điểm
    if (submission.status === 'graded') {
      if (file) safeDeleteFile(`/uploads/speaking-submissions/${file.filename}`);
      const error = new Error('Bài nộp đã được chấm điểm, không thể chỉnh sửa lại nội dung');
      error.statusCode = 400;
      throw error;
    }

    const updatePayload = {};

    if (submission.submission_type === 'writing') {
      if (data.writingContent !== undefined) {
        if (!data.writingContent.trim()) {
          const error = new Error('Nội dung bài viết không được để trống');
          error.statusCode = 400;
          throw error;
        }
        updatePayload.writingContent = data.writingContent.trim();
        updatePayload.wordCount = countWords(data.writingContent);
      }
    } else if (submission.submission_type === 'speaking') {
      if (file) {
        // Xóa file âm thanh cũ
        safeDeleteFile(submission.speaking_audio_url);
        updatePayload.speakingAudioUrl = `/uploads/speaking-submissions/${file.filename}`;
      }
      if (data.audioDurationSeconds !== undefined) {
        updatePayload.audioDurationSeconds = Math.max(0, parseInt(data.audioDurationSeconds, 10) || 0);
      }
    }

    await submissionModel.updateSubmission(id, updatePayload);
    return await submissionModel.findSubmissionById(id);
  },

  /**
   * Xóa một bài nộp và file âm thanh liên quan (WBS 8.6)
   */
  async deleteSubmission(id, user) {
    const submission = await submissionModel.findSubmissionById(id);
    if (!submission) {
      const error = new Error('Không tìm thấy bài nộp');
      error.statusCode = 404;
      throw error;
    }

    // Học viên chỉ được xóa bài của mình
    if (!['Admin', 'Teacher'].includes(user.role) && submission.user_id !== user.userId) {
      const error = new Error('Bạn không có quyền xóa bài nộp này');
      error.statusCode = 403;
      throw error;
    }

    // Nếu học viên xóa bài đã chấm -> chặn
    if (submission.status === 'graded' && user.role === 'Learner') {
      const error = new Error('Bài nộp đã được giảng viên chấm điểm, không thể xóa');
      error.statusCode = 400;
      throw error;
    }

    // Xóa file âm thanh nếu có
    if (submission.speaking_audio_url) {
      safeDeleteFile(submission.speaking_audio_url);
    }

    await submissionModel.deleteSubmission(id);
    return { id: Number(id), message: 'Đã xóa bài nộp thành công' };
  },

  /**
   * Giảng viên chấm điểm bài nộp (WBS 8.7)
   */
  async gradeSubmission(id, user, { score, feedback }) {
    if (!['Admin', 'Teacher'].includes(user.role)) {
      const error = new Error('Chỉ Giảng viên hoặc Quản trị viên mới có quyền chấm điểm');
      error.statusCode = 403;
      throw error;
    }

    const submission = await submissionModel.findSubmissionById(id);
    if (!submission) {
      const error = new Error('Không tìm thấy bài nộp');
      error.statusCode = 404;
      throw error;
    }

    const numScore = parseFloat(score);
    if (isNaN(numScore) || numScore < 0 || numScore > 100) {
      const error = new Error('Điểm số phải là số từ 0 đến 100');
      error.statusCode = 400;
      throw error;
    }

    await submissionModel.updateSubmission(id, {
      status: 'graded'
    });

    const gradeModel = require('../models/gradeModel');
    await gradeModel.createOrUpdateGrade({
      submissionId: Number(id),
      graderId: Number(user.userId || user.id),
      grammarScore: numScore,
      vocabularyScore: numScore,
      fluencyCoherenceScore: numScore,
      totalScore: numScore,
      teacherFeedback: feedback ? feedback.trim() : ''
    });

    return await submissionModel.findSubmissionById(id);
  },

  /**
   * Lấy danh sách bài tập theo kỹ năng để hiển thị trên giao diện làm bài
   */
  async getExercises({ skillType = null, limit = 50 }) {
    return await submissionModel.findExercises({ skillType, limit });
  }
};

module.exports = submissionService;
