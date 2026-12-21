const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');
const seedQuestionsAndExams = require('../src/utils/seedExams');

const request = (server, options, body = null, headers = {}) => {
  return new Promise((resolve, reject) => {
    const reqHeaders = { ...headers, ...options.headers };
    const req = http.request({ ...options, headers: reqHeaders }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, body: json, headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, rawBody: data });
        }
      });
    });

    req.on('error', reject);

    if (body) {
      if (typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
};

const runTests = async () => {
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 7.0 (Quản lý đề thi thử & Kiểm tra trình độ - WBS 7.2 -> 7.8)...');

  // Đảm bảo có câu hỏi mẫu và đề thi mẫu
  await seedQuestionsAndExams();

  const testPort = 5006;
  const server = app.listen(testPort);

  // Chuẩn bị 2 học viên và 1 giáo viên
  const [learnerRows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_exam@example.com'");
  let learnerId;
  if (learnerRows.length > 0) {
    learnerId = learnerRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_exam', 'learner_exam@example.com', 'dummy_hash', 'Learner')"
    );
    learnerId = inserted.insertId;
  }

  const [otherRows] = await pool.execute("SELECT id FROM users WHERE email = 'other_learner_exam@example.com'");
  let otherUserId;
  if (otherRows.length > 0) {
    otherUserId = otherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('other_learner_exam', 'other_learner_exam@example.com', 'dummy_hash', 'Learner')"
    );
    otherUserId = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_exam@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_exam', 'teacher_exam@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const secret = process.env.JWT_SECRET || 'fallback_secret';
  const teacherToken = jwt.sign({ userId: teacherId, email: 'teacher_exam@example.com', role: 'Teacher' }, secret, { expiresIn: '1h' });
  const learnerToken = jwt.sign({ userId: learnerId, email: 'learner_exam@example.com', role: 'Learner' }, secret, { expiresIn: '1h' });
  const otherLearnerToken = jwt.sign({ userId: otherUserId, email: 'other_learner_exam@example.com', role: 'Learner' }, secret, { expiresIn: '1h' });

  let createdExamId = null;
  let testAttemptId = null;

  try {
    // ------------------------------------------------------------------------
    // 1. Phân quyền & Validation khi tạo đề thi (POST /api/exams)
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Phân quyền & Validation Đề thi ---');

    // Chặn khi chưa đăng nhập
    const unauthRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { title: 'Test No Auth' });
    assert.strictEqual(unauthRes.status, 401);
    console.log('✅ PASS: Chặn tạo đề thi khi chưa đăng nhập (401 Unauthorized)');

    // Chặn khi là học viên
    const learnerCreateRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { title: 'Test Learner Role' });
    assert.strictEqual(learnerCreateRes.status, 403);
    console.log('✅ PASS: Chặn quyền Học viên tạo đề thi (403 Forbidden)');

    // Bắt lỗi thiếu tiêu đề
    const missingTitleRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, { title: '' });
    assert.strictEqual(missingTitleRes.status, 400);
    console.log('✅ PASS: Bắt lỗi thiếu tiêu đề đề thi (400 Bad Request)');

    // ------------------------------------------------------------------------
    // 2. Thêm mới đề thi kèm rút trích câu hỏi ngẫu nhiên (WBS 7.3)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Tạo, Xem danh sách & Chi tiết Đề thi ---');

    const createExamRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, {
      title: 'Đề Thi Thử TOEIC Part 5 - Full Test',
      description: 'Kiểm tra ngữ pháp và từ vựng nhanh 10 câu',
      examType: 'mock_toeic',
      durationMinutes: 30,
      passingScore: 500,
      randomCount: 5 // Rút trích 5 câu ngẫu nhiên
    });

    assert.strictEqual(createExamRes.status, 201);
    assert.strictEqual(createExamRes.body.success, true);
    createdExamId = createExamRes.body.data.id;
    assert.strictEqual(createExamRes.body.data.total_questions, 5);
    console.log(`✅ PASS: Tạo đề thi mới thành công (ID: #${createdExamId}, 5 câu hỏi ngẫu nhiên)`);

    // Lấy danh sách đề thi (GET /api/exams)
    const listRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams?examType=mock_toeic',
      method: 'GET'
    });
    assert.strictEqual(listRes.status, 200);
    assert(listRes.body.data.length > 0);
    console.log('✅ PASS: Lấy danh sách đề thi kèm lọc exam_type thành công (200 OK)');

    // Lấy chi tiết đề thi (GET /api/exams/:id)
    // Với học viên: phải ẩn correct_answer và explanation_vi
    const learnerDetailRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/${createdExamId}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${learnerToken}` }
    });
    assert.strictEqual(learnerDetailRes.status, 200);
    assert(learnerDetailRes.body.data.questions.length > 0);
    const firstQ = learnerDetailRes.body.data.questions[0];
    assert.strictEqual(firstQ.correct_answer, undefined, 'Học viên không được thấy đáp án đúng trước khi thi');
    assert.strictEqual(firstQ.explanation_vi, undefined, 'Học viên không được thấy giải thích trước khi thi');
    console.log('✅ PASS: Bảo mật chống lộ đề: Ẩn đáp án đúng và giải thích đối với học viên');

    // Cập nhật đề thi (PUT /api/exams/:id)
    const updateRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/${createdExamId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, {
      title: 'Đề Thi Thử TOEIC Part 5 - Cập nhật mới',
      durationMinutes: 45
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.data.title, 'Đề Thi Thử TOEIC Part 5 - Cập nhật mới');
    console.log('✅ PASS: Cập nhật thông tin đề thi thành công (200 OK)');

    // ------------------------------------------------------------------------
    // 3. Quy trình Thi trực tuyến: Bắt đầu, Nộp bài và Tự động chấm điểm (WBS 7.6, 7.7)
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Bắt đầu thi, Nộp bài & Tự động chấm điểm ---');

    // Bắt đầu làm đề thi #1 (Placement Test)
    const [examRows] = await pool.query("SELECT id FROM exams WHERE exam_type = 'placement_test' LIMIT 1");
    const placementExamId = examRows[0].id;

    const startRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/${placementExamId}/start`,
      method: 'POST',
      headers: { Authorization: `Bearer ${learnerToken}` }
    });
    assert.strictEqual(startRes.status, 201);
    assert.strictEqual(startRes.body.success, true);
    testAttemptId = startRes.body.data.attemptId;
    const questionsToAnswer = startRes.body.data.questions;
    assert(questionsToAnswer.length > 0);
    console.log(`✅ PASS: Bắt đầu lượt thi thành công (Attempt ID: #${testAttemptId}, ${questionsToAnswer.length} câu)`);

    // Chuẩn bị nộp bài với một số câu đúng và câu sai
    // Lấy đáp án đúng từ CSDL để chuẩn bị bài nộp test
    const [correctAnswersRows] = await pool.query(
      `SELECT q.id, q.correct_answer 
       FROM exam_questions eq JOIN questions q ON eq.question_id = q.id 
       WHERE eq.exam_id = ?`,
      [placementExamId]
    );

    const answersPayload = correctAnswersRows.map((q, idx) => ({
      questionId: q.id,
      // Làm đúng 80% số câu để test phân loại level C1
      selectedAnswer: idx < Math.ceil(correctAnswersRows.length * 0.8) ? q.correct_answer : 'X'
    }));

    const submitRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/attempts/${testAttemptId}/submit`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { answers: answersPayload });

    assert.strictEqual(submitRes.status, 200);
    assert.strictEqual(submitRes.body.success, true);
    assert.strictEqual(submitRes.body.data.status, 'submitted');
    assert(submitRes.body.data.score > 0);
    assert(submitRes.body.data.recommendedLevel !== null, 'Phải có gợi ý trình độ CEFR cho Placement Test');
    console.log(
      `✅ PASS: Nộp bài thành công! Điểm: ${submitRes.body.data.score}/100, Đúng: ${submitRes.body.data.correctCount}/${submitRes.body.data.totalQuestions}, Xếp loại: ${submitRes.body.data.recommendedLevel}`
    );

    // Chặn nộp lại lần 2
    const resubmitRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/attempts/${testAttemptId}/submit`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { answers: answersPayload });
    assert.strictEqual(resubmitRes.status, 400);
    console.log('✅ PASS: Chặn nộp lại bài thi đã hoàn thành (400 Bad Request)');

    // ------------------------------------------------------------------------
    // 4. Lịch sử làm bài thi & Xem lại chi tiết đáp án (WBS 7.8)
    // ------------------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Lịch sử & Xem lại kết quả bài thi ---');

    // Lấy lịch sử (GET /api/exams/my-history)
    const historyRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/exams/my-history',
      method: 'GET',
      headers: { Authorization: `Bearer ${learnerToken}` }
    });
    assert.strictEqual(historyRes.status, 200);
    assert(Array.isArray(historyRes.body.data));
    assert(historyRes.body.data.length > 0);
    console.log(`✅ PASS: Lấy lịch sử thi thành công (${historyRes.body.data.length} lượt thi)`);

    // Xem lại chi tiết bài thi (GET /api/exams/attempts/:attemptId/review)
    const reviewRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/attempts/${testAttemptId}/review`,
      method: 'GET',
      headers: { Authorization: `Bearer ${learnerToken}` }
    });
    assert.strictEqual(reviewRes.status, 200);
    assert(reviewRes.body.data.questions.length > 0);
    const reviewFirstQ = reviewRes.body.data.questions[0];
    assert(reviewFirstQ.correct_answer !== undefined, 'Sau khi nộp bài phải hiển thị đáp án đúng');
    assert(reviewFirstQ.explanation_vi !== undefined, 'Sau khi nộp bài phải hiển thị giải thích ngữ pháp');
    console.log('✅ PASS: Xem lại chi tiết bài thi đầy đủ đáp án đúng và giải thích ngữ pháp tiếng Việt');

    // Chặn học viên khác xem bài thi không thuộc sở hữu
    const forbiddenReviewRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/attempts/${testAttemptId}/review`,
      method: 'GET',
      headers: { Authorization: `Bearer ${otherLearnerToken}` }
    });
    assert.strictEqual(forbiddenReviewRes.status, 403);
    console.log('✅ PASS: Chặn học viên khác xem kết quả bài thi không thuộc sở hữu (403 Forbidden)');

    // ------------------------------------------------------------------------
    // 5. Xóa đề thi (WBS 7.5)
    // ------------------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Xóa đề thi ---');

    const deleteRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/${createdExamId}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` }
    });
    assert.strictEqual(deleteRes.status, 200);
    console.log(`✅ PASS: Xóa đề thi ID #${createdExamId} thành công (200 OK)`);

    const notFoundRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/exams/${createdExamId}`,
      method: 'GET'
    });
    assert.strictEqual(notFoundRes.status, 404);
    console.log('✅ PASS: Trả về 404 Not Found khi đề thi đã bị xóa');

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 7.0 ĐỀU ĐẠT 100%!');
  } catch (err) {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  } finally {
    server.close();
    process.exit(0);
  }
};

runTests();
