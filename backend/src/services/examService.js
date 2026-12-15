const examModel = require('../models/examModel');
const { computeToeicScore } = require('../utils/toeicScore');

const examService = {
  /**
   * Lấy danh sách đề thi kèm lọc 
   */
  async getExams(query = {}, user = null) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const examType = query.examType || query.exam_type || undefined;
    const keyword = query.keyword ? String(query.keyword).trim() : undefined;

    // Nếu không phải giáo viên hoặc admin, chỉ hiển thị các đề đã xuất bản
    const isTeacherOrAdmin = user && ['Admin', 'Teacher'].includes(user.role);
    const isPublished = isTeacherOrAdmin ? undefined : true;

    return await examModel.findExams({
      examType,
      keyword,
      isPublished,
      page,
      limit
    });
  },

  /**
   * Lấy chi tiết đề thi kèm danh sách câu hỏi 
   * Ẩn đáp án đúng nếu học viên đang xem để làm bài
   */
  async getExamById(id, user = null) {
    const exam = await examModel.findExamById(id);
    if (!exam) {
      const err = new Error('Không tìm thấy đề thi');
      err.statusCode = 404;
      throw err;
    }

    const isTeacherOrAdmin = user && ['Admin', 'Teacher'].includes(user.role);
    const hideAnswers = !isTeacherOrAdmin;

    const questions = await examModel.findExamQuestions(id, hideAnswers);

    return {
      ...exam,
      questions
    };
  },

  /**
   * Tạo 1 đề thi mới (WBS 7.3)
   * Hỗ trợ truyền mảng questionIds hoặc tự động rút trích theo ma trận đề
   */
  async createExam(examData) {
    const { title, examType, matrix, randomCount } = examData;

    if (!title || !title.trim()) {
      const err = new Error('Tiêu đề đề thi không được để trống');
      err.statusCode = 400;
      throw err;
    }

    let finalQuestionIds = Array.isArray(examData.questionIds)
      ? examData.questionIds.map((id) => Number(id)).filter((id) => !isNaN(id) && id > 0)
      : [];

    // Nếu có ma trận cấu trúc TOEIC Part (WBS 7.3.4), rút trích ngẫu nhiên từ DB
    if (matrix && typeof matrix === 'object') {
      for (const [part, count] of Object.entries(matrix)) {
        if (Number(count) > 0) {
          const partQuestionIds = await examModel.getRandomQuestions({
            toeicPart: part,
            count: Number(count),
            excludeIds: finalQuestionIds
          });
          finalQuestionIds.push(...partQuestionIds);
        }
      }
    } else if (Number(randomCount) > 0 && finalQuestionIds.length === 0) {
      // Rút trích ngẫu nhiên N câu bất kỳ
      const randomIds = await examModel.getRandomQuestions({
        count: Number(randomCount)
      });
      finalQuestionIds.push(...randomIds);
    }

    const examId = await examModel.createExam(
      {
        courseId: examData.courseId ? Number(examData.courseId) : null,
        title: title.trim(),
        description: examData.description || null,
        examType: examType || 'mock_toeic',
        durationMinutes: Number(examData.durationMinutes) || 60,
        passingScore: Number(examData.passingScore) || 50.0,
        isPublished: examData.isPublished !== undefined ? Boolean(examData.isPublished) : true
      },
      finalQuestionIds
    );

    return await examModel.findExamById(examId);
  },

  /**
   * Cập nhật thông tin đề thi (WBS 7.4)
   */
  async updateExam(id, examData) {
    const existing = await examModel.findExamById(id);
    if (!existing) {
      const err = new Error('Không tìm thấy đề thi để cập nhật');
      err.statusCode = 404;
      throw err;
    }

    let questionIds = null;
    if (Array.isArray(examData.questionIds)) {
      questionIds = examData.questionIds.map((qId) => Number(qId)).filter((qId) => !isNaN(qId) && qId > 0);
    }

    await examModel.updateExam(
      id,
      {
        courseId: examData.courseId !== undefined ? (examData.courseId ? Number(examData.courseId) : null) : undefined,
        title: examData.title !== undefined ? examData.title.trim() : undefined,
        description: examData.description !== undefined ? examData.description : undefined,
        examType: examData.examType || examData.exam_type,
        durationMinutes: examData.durationMinutes || examData.duration_minutes,
        passingScore: examData.passingScore || examData.passing_score,
        isPublished: examData.isPublished !== undefined ? Boolean(examData.isPublished) : undefined
      },
      questionIds
    );

    return await examModel.findExamById(id);
  },

  /**
   * Xóa 1 đề thi (WBS 7.5)
   */
  async deleteExam(id) {
    const existing = await examModel.findExamById(id);
    if (!existing) {
      const err = new Error('Không tìm thấy đề thi để xóa');
      err.statusCode = 404;
      throw err;
    }

    await examModel.deleteExam(id);
    return true;
  },

  /**
   * Bắt đầu một lượt làm bài thi mới (WBS 7.6)
   */
  async startExamAttempt(examId, userId) {
    const exam = await examModel.findExamById(examId);
    if (!exam) {
      const err = new Error('Không tìm thấy đề thi để bắt đầu làm bài');
      err.statusCode = 404;
      throw err;
    }

    if (!exam.is_published) {
      const err = new Error('Đề thi này hiện chưa được mở để làm bài');
      err.statusCode = 403;
      throw err;
    }

    const questions = await examModel.findExamQuestions(examId, true); // Ẩn đáp án đúng
    if (questions.length === 0) {
      const err = new Error('Đề thi này chưa có câu hỏi nào');
      err.statusCode = 400;
      throw err;
    }

    const attempt = await examModel.createAttempt(userId, examId);

    return {
      attemptId: attempt.attemptId,
      startedAt: attempt.startedAt,
      durationMinutes: exam.duration_minutes,
      examTitle: exam.title,
      examType: exam.exam_type,
      totalQuestions: questions.length,
      questions
    };
  },

  /**
   * Thu bài và Tự động chấm điểm bài thi (WBS 7.6.4 & 7.7)
   */
  async submitExamAttempt(attemptId, userId, answers = []) {
    const attempt = await examModel.findAttemptById(attemptId);
    if (!attempt) {
      const err = new Error('Không tìm thấy lượt làm bài thi');
      err.statusCode = 404;
      throw err;
    }

    if (attempt.user_id !== userId) {
      const err = new Error('Bạn không có quyền nộp bài thi này');
      err.statusCode = 403;
      throw err;
    }

    if (attempt.status === 'submitted' || attempt.status === 'timeout') {
      const err = new Error('Lượt thi này đã được nộp và chấm điểm trước đó');
      err.statusCode = 400;
      throw err;
    }

    // 1. Kiểm tra thời gian làm bài hợp lệ (WBS 7.6.3, 7.6.4)
    // Dùng elapsed_seconds tính trực tiếp từ TIMESTAMPDIFF của CSDL để đảm bảo chuẩn xác tuyệt đối múi giờ
    const elapsedMinutes = (attempt.elapsed_seconds || 0) / 60;
    // Cho phép 2 phút độ trễ mạng (grace period)
    const isTimeout = elapsedMinutes > attempt.duration_minutes + 2;
    const status = isTimeout ? 'timeout' : 'submitted';

    // 2. Lấy danh sách câu hỏi kèm đáp án đúng gốc để đối chiếu chấm điểm
    const examQuestions = await examModel.findExamQuestions(attempt.exam_id, false);
    const totalQuestions = examQuestions.length;

    // Chuẩn bị map câu trả lời của học viên: { questionId: selectedAnswer }
    const userAnswersMap = new Map();
    if (Array.isArray(answers)) {
      for (const ans of answers) {
        if (ans && ans.questionId) {
          userAnswersMap.set(Number(ans.questionId), String(ans.selectedAnswer || '').trim().toUpperCase());
        }
      }
    }

    let correctCount = 0;
    const gradedAnswers = [];

    for (const q of examQuestions) {
      const selected = userAnswersMap.get(q.id) || null;
      const correct = String(q.correct_answer || '').trim().toUpperCase();
      const isCorrect = Boolean(selected && selected === correct);

      if (isCorrect) {
        correctCount += 1;
      }

      gradedAnswers.push({
        questionId: q.id,
        selectedAnswer: selected,
        isCorrect,
        toeic_part: q.toeic_part
      });
    }

    // 3. Tính toán điểm số theo loại đề thi
    let score = 0;
    let toeicScore = null;
    if (totalQuestions > 0) {
      if (attempt.exam_type === 'mock_toeic') {
        // Thang TOEIC: Listening 5–495 + Reading 5–495 (utils/toeicScore.js)
        toeicScore = computeToeicScore(gradedAnswers);
        score = toeicScore.score;
      } else {
        // Thang điểm 100
        score = Math.round((correctCount / totalQuestions) * 100 * 10) / 10;
      }
    }

    // 4. Phân loại trình độ CEFR nếu là bài kiểm tra đầu vào (Placement Test - WBS 7.7.4)
    let recommendedLevel = null;
    let recommendedCourses = [];

    if (attempt.exam_type === 'placement_test') {
      const percentage = totalQuestions > 0 ? (correctCount / totalQuestions) * 100 : 0;
      if (percentage < 30) {
        recommendedLevel = 'A1';
      } else if (percentage <= 45) {
        recommendedLevel = 'A2';
      } else if (percentage <= 60) {
        recommendedLevel = 'B1';
      } else if (percentage <= 75) {
        recommendedLevel = 'B2';
      } else if (percentage <= 85) {
        recommendedLevel = 'C1';
      } else {
        recommendedLevel = 'C2';
      }

      recommendedCourses = await examModel.findRecommendedCourses(recommendedLevel);
    }

    // 5. Lưu vào CSDL trong Database Transaction
    await examModel.saveAttemptSubmission(attemptId, {
      score,
      correctCount,
      totalQuestions,
      recommendedLevel,
      status,
      answers: gradedAnswers
    });

    return {
      attemptId: Number(attemptId),
      score,
      maxScore: toeicScore ? toeicScore.maxScore : 100,
      listening: toeicScore?.listening || null,
      reading: toeicScore?.reading || null,
      correctCount,
      totalQuestions,
      recommendedLevel,
      recommendedCourses,
      status,
      submittedAt: new Date().toISOString()
    };
  },

  /**
   * Lấy lịch sử làm bài thi của học viên (WBS 7.8)
   */
  async getUserHistory(userId) {
    return await examModel.findUserAttempts(userId);
  },

  /**
   * Xem lại chi tiết đáp án đúng / sai và giải thích ngữ pháp sau khi đã nộp bài (WBS 7.8)
   */
  async getAttemptReview(attemptId, userId, userRole) {
    const attempt = await examModel.findAttemptById(attemptId);
    if (!attempt) {
      const err = new Error('Không tìm thấy lượt làm bài thi');
      err.statusCode = 404;
      throw err;
    }

    const isPrivileged = ['Admin', 'Teacher'].includes(userRole);
    if (!isPrivileged && attempt.user_id !== userId) {
      const err = new Error('Bạn không có quyền xem kết quả bài thi này');
      err.statusCode = 403;
      throw err;
    }

    if (attempt.status === 'in_progress') {
      const err = new Error('Bài thi đang diễn ra, chưa thể xem lại đáp án');
      err.statusCode = 400;
      throw err;
    }

    const reviewData = await examModel.findAttemptReview(attemptId);

    let recommendedCourses = [];
    if (reviewData.attempt.recommended_level) {
      recommendedCourses = await examModel.findRecommendedCourses(reviewData.attempt.recommended_level);
    }

    // Chi tiết thang điểm để hiển thị (TOEIC: Listening/Reading 5–495; loại khác: thang 100)
    let scoreDetail = { scale: '100', score: Number(reviewData.attempt.score), maxScore: 100 };
    if (reviewData.attempt.exam_type === 'mock_toeic') {
      const toeic = computeToeicScore(
        reviewData.questions.map((q) => ({ toeic_part: q.toeic_part, isCorrect: q.is_correct }))
      );
      scoreDetail = { scale: 'toeic', ...toeic };
    }

    return {
      ...reviewData,
      scoreDetail,
      recommendedCourses
    };
  },

  /**
   * Tìm kiếm câu hỏi trong ngân hàng câu hỏi
   */
  async getQuestions(query = {}) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
    return await examModel.findQuestions({
      toeicPart: query.toeicPart || query.toeic_part,
      keyword: query.keyword,
      page,
      limit
    });
  },

  /**
   * Thêm câu hỏi mới vào ngân hàng câu hỏi
   */
  async createQuestion(questionData) {
    const { questionText, correctAnswer, options } = questionData;

    if (!questionText || !questionText.trim()) {
      const err = new Error('Nội dung câu hỏi không được để trống');
      err.statusCode = 400;
      throw err;
    }

    if (!correctAnswer || !correctAnswer.trim()) {
      const err = new Error('Đáp án đúng không được để trống');
      err.statusCode = 400;
      throw err;
    }

    return await examModel.createQuestion(questionData, options || []);
  }
};

module.exports = examService;
