const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');
const seedExercises = require('../src/utils/seedExercises');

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
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 9.0 (Quản lý điểm học tập & Chứng chỉ - WBS 9.2 -> 9.11)...');

  // Đảm bảo có bài tập mẫu
  await seedExercises();

  const testPort = 5008;
  const server = app.listen(testPort);

  // Chuẩn bị 2 học viên và 1 giáo viên
  const [learner1Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_grade1@example.com'");
  let learner1Id;
  if (learner1Rows.length > 0) {
    learner1Id = learner1Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_grade1', 'learner_grade1@example.com', 'dummy_hash', 'Learner')"
    );
    learner1Id = inserted.insertId;
  }

  const [learner2Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_grade2@example.com'");
  let learner2Id;
  if (learner2Rows.length > 0) {
    learner2Id = learner2Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_grade2', 'learner_grade2@example.com', 'dummy_hash', 'Learner')"
    );
    learner2Id = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_grade@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_grade', 'teacher_grade@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const jwtSecret = process.env.JWT_SECRET || 'secret';
  const tokenLearner1 = jwt.sign({ userId: learner1Id, role: 'Learner', email: 'learner_grade1@example.com' }, jwtSecret);
  const tokenLearner2 = jwt.sign({ userId: learner2Id, role: 'Learner', email: 'learner_grade2@example.com' }, jwtSecret);
  const tokenTeacher = jwt.sign({ userId: teacherId, role: 'Teacher', email: 'teacher_grade@example.com' }, jwtSecret);

  // Lấy 1 bài tập mẫu
  const [exRows] = await pool.query('SELECT id, course_id FROM exercises LIMIT 1');
  const exerciseId = exRows[0].id;
  const courseId = exRows[0].course_id || 1;

  // Đảm bảo học viên 1 ghi danh vào khóa học
  await pool.query(
    'INSERT INTO enrollments (user_id, course_id, progress_percentage) VALUES (?, ?, 85.00) ON DUPLICATE KEY UPDATE progress_percentage = 85.00',
    [learner1Id, courseId]
  );

  // Dọn dẹp dữ liệu cũ của learner1 để đảm bảo tính độc lập và idempotent giữa các lần chạy
  await pool.query('DELETE FROM certificates WHERE user_id = ?', [learner1Id]);
  await pool.query('DELETE FROM submission_grades WHERE submission_id IN (SELECT id FROM submissions WHERE user_id = ?)', [learner1Id]);
  await pool.query('DELETE FROM submissions WHERE user_id = ?', [learner1Id]);

  // Tạo 2 bài nộp mẫu cho học viên 1 để chuẩn bị chấm điểm
  const [sub1] = await pool.query(
    `INSERT INTO submissions (user_id, exercise_id, submission_type, writing_content, word_count, status)
     VALUES (?, ?, 'writing', 'Test essay for grading', 5, 'submitted')`,
    [learner1Id, exerciseId]
  );
  const submission1Id = sub1.insertId;

  const [sub2] = await pool.query(
    `INSERT INTO submissions (user_id, exercise_id, submission_type, writing_content, word_count, status)
     VALUES (?, ?, 'writing', 'Second essay for bulk grading', 6, 'submitted')`,
    [learner1Id, exerciseId]
  );
  const submission2Id = sub2.insertId;

  let createdGradeId;
  let createdGrade2Id;

  try {
    // -------------------------------------------------------------
    // Nhóm 1: Kiểm thử Xác thực & Phân quyền chấm điểm (WBS 9.4)
    // -------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Xác thực & Phân quyền ---');

    // 1.1 Không có Token (401)
    const resNoAuth = await request(server, {
      method: 'GET',
      path: '/api/grades',
      port: testPort
    });
    assert.strictEqual(resNoAuth.status, 401);
    console.log('✅ PASS: Chặn truy cập API điểm khi chưa đăng nhập (401 Unauthorized)');

    // 1.2 Học viên cố tình tự chấm điểm (403)
    const resLearnerGrade = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      {
        submission_id: submission1Id,
        grammar_score: 90,
        vocabulary_score: 85,
        fluency_coherence_score: 80
      }
    );
    assert.strictEqual(resLearnerGrade.status, 403);
    console.log('✅ PASS: Chặn học viên tự ý chấm điểm (403 Forbidden)');

    // 1.3 Điểm thành phần ngoài khoảng 0 - 100 (400)
    const resInvalidScore = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        submission_id: submission1Id,
        grammar_score: 150,
        vocabulary_score: 85,
        fluency_coherence_score: 80
      }
    );
    assert.strictEqual(resInvalidScore.status, 400);
    console.log('✅ PASS: Bắt lỗi khi điểm số thành phần ngoài dải 0-100 (400 Bad Request)');

    // -------------------------------------------------------------
    // Nhóm 2: Chấm điểm bài nộp & Tự động tính điểm tổng (WBS 9.4)
    // -------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Chấm điểm bài nộp (WBS 9.4) ---');

    // Chấm bài 1: Grammar=90, Vocab=80, Fluency=85 -> Total = (90+80+85)/3 = 85.00
    const resGrade1 = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        submission_id: submission1Id,
        grammar_score: 90,
        vocabulary_score: 80,
        fluency_coherence_score: 85,
        teacher_feedback: 'Bài viết lập luận rõ ràng, từ vựng phong phú, sử dụng tốt các từ liên kết.'
      }
    );

    assert.strictEqual(resGrade1.status, 201);
    assert.strictEqual(resGrade1.body.success, true);
    assert.strictEqual(Number(resGrade1.body.data.total_score), 85);
    assert.strictEqual(resGrade1.body.data.submission_status, 'graded');
    createdGradeId = resGrade1.body.data.id;
    console.log('✅ PASS: Giảng viên chấm điểm thành công! Total score tự động tính = 85.00 (201 Created)');

    // Chấm tiếp bài 2 để test bulk update
    const resGrade2 = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        submission_id: submission2Id,
        grammar_score: 70,
        vocabulary_score: 75,
        fluency_coherence_score: 80,
        teacher_feedback: 'Cần chú ý lỗi ngữ pháp thì quá khứ.'
      }
    );
    assert.strictEqual(resGrade2.status, 201);
    createdGrade2Id = resGrade2.body.data.id;

    // -------------------------------------------------------------
    // Nhóm 3: Xem điểm 1 bài & Xem danh sách điểm (WBS 9.2, 9.3)
    // -------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Xem điểm & Danh sách điểm ---');

    // 3.1 Xem điểm 1 bài nộp (WBS 9.2)
    const resGetGrade = await request(server, {
      method: 'GET',
      path: `/api/grades/submission/${submission1Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resGetGrade.status, 200);
    assert.strictEqual(resGetGrade.body.data.submission_id, submission1Id);
    assert.strictEqual(Number(resGetGrade.body.data.total_score), 85);
    console.log('✅ PASS: Học viên xem chi tiết điểm và nhận xét của bài nộp thành công (200 OK)');

    // 3.2 Học viên 2 cố xem điểm bài của Học viên 1 (403 Forbidden)
    const resOtherLearner = await request(server, {
      method: 'GET',
      path: `/api/grades/submission/${submission1Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner2}` }
    });
    assert.strictEqual(resOtherLearner.status, 403);
    console.log('✅ PASS: Chặn học viên khác xem điểm bài nộp không thuộc sở hữu (403 Forbidden)');

    // 3.3 Xem danh sách điểm nhiều bài nộp kèm bộ lọc (WBS 9.3)
    const resListGrades = await request(server, {
      method: 'GET',
      path: '/api/grades?submissionType=writing',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resListGrades.status, 200);
    assert.ok(resListGrades.body.data.length >= 2);
    console.log(`✅ PASS: Lấy danh sách điểm bài nộp thành công (${resListGrades.body.data.length} bản ghi)`);

    // -------------------------------------------------------------
    // Nhóm 4: Chỉnh sửa điểm đơn lẻ & Sửa hàng loạt (WBS 9.5, 9.6)
    // -------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Chỉnh sửa điểm & Sửa điểm hàng loạt ---');

    // 4.1 Sửa điểm 1 bài nộp (WBS 9.5): Nâng grammar_score lên 96 -> Total = (96+80+85)/3 = 87.00
    const resUpdateOne = await request(
      server,
      {
        method: 'PUT',
        path: `/api/grades/${createdGradeId}`,
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        grammar_score: 96,
        teacher_feedback: 'Đã phúc khảo và nâng điểm phần ngữ pháp.'
      }
    );
    assert.strictEqual(resUpdateOne.status, 200);
    assert.strictEqual(Number(resUpdateOne.body.data.total_score), 87);
    console.log('✅ PASS: Sửa điểm 1 bài nộp thành công! Total score mới = 87.00 (200 OK)');

    // 4.2 Sửa điểm hàng loạt trong Transaction (WBS 9.6)
    const resBulkUpdate = await request(
      server,
      {
        method: 'PUT',
        path: '/api/grades/bulk-update',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        grades: [
          {
            id: createdGradeId,
            grammar_score: 90,
            vocabulary_score: 90,
            fluency_coherence_score: 90,
            teacher_feedback: 'Bulk updated feedback 1'
          },
          {
            id: createdGrade2Id,
            grammar_score: 80,
            vocabulary_score: 80,
            fluency_coherence_score: 80,
            teacher_feedback: 'Bulk updated feedback 2'
          }
        ]
      }
    );
    assert.strictEqual(resBulkUpdate.status, 200);
    assert.strictEqual(resBulkUpdate.body.data.updatedCount, 2);
    console.log('✅ PASS: Sửa điểm hàng loạt cho nhiều bài nộp trong Database Transaction thành công (200 OK)');

    // -------------------------------------------------------------
    // Nhóm 5: Thống kê điểm trung bình & Tiến độ 4 kỹ năng (WBS 9.8, 9.9, 9.10)
    // -------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Điểm trung bình & Biểu đồ tiến độ ---');

    // 5.1 Tính điểm trung bình của 1 học viên (WBS 9.8)
    const resAvg = await request(server, {
      method: 'GET',
      path: `/api/grades/averages/${learner1Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resAvg.status, 200);
    assert.ok(resAvg.body.data.avgOverall > 0);
    assert.strictEqual(resAvg.body.data.totalGraded, 2);
    console.log(`✅ PASS: Tính điểm trung bình học viên thành công (Overall: ${resAvg.body.data.avgOverall} đ)`);

    // 5.2 Danh sách điểm trung bình của nhiều học viên (WBS 9.9)
    const resAllAvg = await request(server, {
      method: 'GET',
      path: '/api/grades/averages',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resAllAvg.status, 200);
    assert.ok(resAllAvg.body.data.length >= 1);
    console.log(`✅ PASS: Lấy danh sách điểm trung bình học viên thành công (${resAllAvg.body.data.length} học viên)`);

    // 5.3 Thống kê tiến độ học tập 4 kỹ năng & Streak (WBS 9.10)
    const resStats = await request(server, {
      method: 'GET',
      path: `/api/grades/progress-stats/${learner1Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resStats.status, 200);
    assert.ok(resStats.body.data.skills.Writing !== undefined);
    assert.ok(resStats.body.data.skills.Speaking !== undefined);
    assert.ok(resStats.body.data.skills.Reading !== undefined);
    assert.ok(resStats.body.data.skills.Listening !== undefined);
    console.log('✅ PASS: Tổng hợp dữ liệu thống kê 4 kỹ năng & tiến độ học tập thành công');

    // -------------------------------------------------------------
    // Nhóm 6: Cấp chứng nhận hoàn thành khóa học (WBS 9.11)
    // -------------------------------------------------------------
    console.log('\n--- 6. Kiểm thử Cấp chứng chỉ khóa học (WBS 9.11) ---');

    const resCert = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades/certificates/issue',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { courseId }
    );
    assert.ok([200, 201].includes(resCert.status));
    assert.ok(resCert.body.data.certificate_code.startsWith('CERT-'));
    assert.strictEqual(resCert.body.data.user_id, learner1Id);
    console.log(`✅ PASS: Cấp chứng nhận thành công! Mã: ${resCert.body.data.certificate_code}`);

    // Cố cấp chứng chỉ cho khóa học chưa đăng ký (400)
    const resCertUnenrolled = await request(
      server,
      {
        method: 'POST',
        path: '/api/grades/certificates/issue',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner2}`
        }
      },
      { courseId: 99999 }
    );
    assert.strictEqual(resCertUnenrolled.status, 400);
    console.log('✅ PASS: Chặn cấp chứng chỉ khi học viên chưa đăng ký khóa học (400 Bad Request)');

    // -------------------------------------------------------------
    // Nhóm 7: Xóa điểm và khôi phục trạng thái bài nộp (WBS 9.7)
    // -------------------------------------------------------------
    console.log('\n--- 7. Kiểm thử Xóa điểm & Khôi phục trạng thái bài nộp ---');

    const resDelete = await request(server, {
      method: 'DELETE',
      path: `/api/grades/${createdGrade2Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resDelete.status, 200);

    // Kiểm tra bài nộp 2 đã về status = 'submitted' chưa
    const [subCheck] = await pool.query('SELECT status, score FROM submissions WHERE id = ?', [submission2Id]);
    assert.strictEqual(subCheck[0].status, 'submitted');
    assert.strictEqual(subCheck[0].score, null);
    console.log("✅ PASS: Xóa điểm thành công và khôi phục bài nộp về trạng thái 'submitted' (200 OK)");

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 9.0 ĐỀU ĐẠT 100%!\n');
  } finally {
    server.close();
  }
};

if (require.main === module) {
  runTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Test thất bại:', err);
      process.exit(1);
    });
}

module.exports = runTests;
