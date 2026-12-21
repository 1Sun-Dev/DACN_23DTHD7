const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const XLSX = require('xlsx');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');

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
      if (Buffer.isBuffer(body) || typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
};

const createMultipartPayload = (fields = {}, files = {}) => {
  const boundary = '----NodeFormBoundary' + Math.random().toString(36).substring(2);
  const chunks = [];

  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`)
    );
  }

  for (const [key, file] of Object.entries(files)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
      )
    );
    chunks.push(file.content);
    chunks.push(Buffer.from('\r\n'));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(chunks);

  return {
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      'Content-Length': body.length
    },
    body
  };
};

// Mỗi lần chạy dùng từ riêng (hậu tố RUN): không đụng từ thật đã có, không bị chặn trùng
const RUN = Date.now().toString(36);
const W = {
  perseverance: `perseverance_t${RUN}`,
  resilience: `resilience_t${RUN}`,
  eloquent: `eloquent_t${RUN}`,
  bulk1: `bulk_word_1_t${RUN}`,
  bulk2: `bulk_word_2_t${RUN}`
};

const runTests = async () => {

  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 5.0 (Quản lý từ vựng Flashcard - WBS 5.2 -> 5.10)...');

  const testPort = 5005;
  const server = app.listen(testPort);

  // Chuẩn bị User Learner và Teacher
  const [learnerRows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_vocab@example.com'");
  let learnerId;
  if (learnerRows.length > 0) {
    learnerId = learnerRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_vocab', 'learner_vocab@example.com', 'dummy_hash', 'Learner')"
    );
    learnerId = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_vocab@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_vocab', 'teacher_vocab@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const secret = process.env.JWT_SECRET || 'fallback_secret';
  const teacherToken = jwt.sign({ userId: teacherId, email: 'teacher_vocab@example.com', role: 'Teacher' }, secret, { expiresIn: '1h' });
  const learnerToken = jwt.sign({ userId: learnerId, email: 'learner_vocab@example.com', role: 'Learner' }, secret, { expiresIn: '1h' });

  let testVocabId = null;

  try {
    // -------------------------------------------------------------
    // 1. Phân quyền & Validation
    // -------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Phân quyền & Validation Từ vựng ---');

    // Chặn khi chưa đăng nhập
    const unauthRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { word: 'test', meaningVi: 'thử nghiệm' });
    assert.strictEqual(unauthRes.status, 401, 'Chưa đăng nhập phải trả về 401');
    console.log('✅ PASS: Chặn tạo từ vựng khi chưa đăng nhập (401 Unauthorized)');

    // Chặn khi là học viên
    const learnerCreateRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { word: 'test', meaningVi: 'thử nghiệm' });
    assert.strictEqual(learnerCreateRes.status, 403, 'Học viên không có quyền tạo từ vựng');
    console.log('✅ PASS: Chặn quyền Học viên tạo từ vựng (403 Forbidden)');

    // Bắt lỗi thiếu word
    const missingWordRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, { word: '', meaningVi: 'thử nghiệm' });
    assert.strictEqual(missingWordRes.status, 400, 'Thiếu word phải trả về 400');
    console.log('✅ PASS: Bắt lỗi thiếu từ tiếng Anh (400 Bad Request)');

    // Bắt lỗi thiếu meaningVi
    const missingMeaningRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, { word: 'serendipity', meaningVi: '' });
    assert.strictEqual(missingMeaningRes.status, 400, 'Thiếu meaningVi phải trả về 400');
    console.log('✅ PASS: Bắt lỗi thiếu nghĩa tiếng Việt (400 Bad Request)');

    // -------------------------------------------------------------
    // 2. Thêm mới, Chi tiết, Cập nhật Từ vựng (WBS 5.3, 5.5)
    // -------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử CRUD Từ vựng ---');

    const createRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, {
      word: W.perseverance,
      partOfSpeech: 'noun',
      ipa: '/ˌpɜː.sɪˈvɪə.rəns/',
      meaningVi: 'sự kiên trì, bền chí',
      exampleEn: 'Through hard work and perseverance, she succeeded.',
      exampleVi: 'Nhờ chăm chỉ và kiên trì, cô ấy đã thành công.'
    });
    assert.strictEqual(createRes.status, 201, 'Tạo từ vựng thành công');
    assert.strictEqual(createRes.body.success, true);
    assert.strictEqual(createRes.body.data.word, W.perseverance);
    testVocabId = createRes.body.data.id;
    console.log(`✅ PASS: Tạo từ vựng thành công (ID: ${testVocabId}) trả về 201 Created`);

    // Lấy chi tiết
    const detailRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}`,
      method: 'GET'
    });
    assert.strictEqual(detailRes.status, 200);
    assert.strictEqual(detailRes.body.data.word, W.perseverance);
    console.log('✅ PASS: Lấy chi tiết từ vựng theo ID thành công (200 OK)');

    // Tìm kiếm theo keyword
    const searchRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies?keyword=perseve',
      method: 'GET'
    });
    assert.strictEqual(searchRes.status, 200);
    assert(searchRes.body.data.items.length > 0);
    console.log('✅ PASS: Tra cứu từ vựng theo từ khóa thành công (200 OK)');

    // Cập nhật từ vựng
    const updateRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, {
      meaningVi: 'sự kiên trì bền bỉ không bỏ cuộc'
    });
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.data.meaning_vi, 'sự kiên trì bền bỉ không bỏ cuộc');
    console.log('✅ PASS: Cập nhật thông tin từ vựng thành công (200 OK)');

    // -------------------------------------------------------------
    // 3. Đánh dấu trạng thái ghi nhớ Flashcard của Học viên (WBS 5.9)
    // -------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Đánh dấu trạng thái Flashcard của Học viên ---');

    // Đánh dấu 'mastered'
    const markMasteredRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}/mark-status`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { status: 'mastered' });
    assert.strictEqual(markMasteredRes.status, 200);
    assert.strictEqual(markMasteredRes.body.data.status, 'mastered');
    console.log('✅ PASS: Đánh dấu trạng thái "mastered" thành công (200 OK)');

    // Kiểm tra danh sách với filter status=mastered
    const listMasteredRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies?status=mastered',
      method: 'GET',
      headers: { Authorization: `Bearer ${learnerToken}` }
    });
    assert.strictEqual(listMasteredRes.status, 200);
    const foundMastered = listMasteredRes.body.data.items.find((v) => v.id === testVocabId);
    assert(foundMastered !== undefined);
    assert.strictEqual(foundMastered.user_status, 'mastered');
    console.log('✅ PASS: Lọc danh sách từ đã thuộc (mastered) chính xác');

    // Chuyển sang 'need_review'
    const markReviewRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}/mark-status`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { status: 'need_review' });
    assert.strictEqual(markReviewRes.status, 200);
    assert.strictEqual(markReviewRes.body.data.status, 'need_review');
    console.log('✅ PASS: Đổi trạng thái sang "need_review" thành công (200 OK)');

    // Bắt lỗi status không hợp lệ
    const invalidStatusRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}/mark-status`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${learnerToken}`
      }
    }, { status: 'unknown_status' });
    assert.strictEqual(invalidStatusRes.status, 400);
    console.log('✅ PASS: Bắt lỗi trạng thái ghi nhớ không hợp lệ (400 Bad Request)');

    // -------------------------------------------------------------
    // 4. Import Từ vựng từ file Excel (WBS 5.4)
    // -------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Import Excel trong Database Transaction ---');

    // Tạo file Excel ảo trong bộ nhớ và ghi ra file tạm
    const tempDir = path.join(__dirname, '../uploads/temp');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    const wb = XLSX.utils.book_new();
    const wsData = [
      {
        word: W.resilience,
        part_of_speech: 'noun',
        ipa: '/rɪˈzɪl.jəns/',
        meaning_vi: 'sự kiên cường, khả năng phục hồi',
        example_en: 'Courage and resilience are essential.',
        example_vi: 'Lòng can đảm và sự kiên cường là rất cần thiết.'
      },
      {
        word: W.eloquent,
        part_of_speech: 'adjective',
        ipa: '/ˈel.ə.kwənt/',
        meaning_vi: 'hùng biện, có tài ăn nói',
        example_en: 'She made an eloquent speech.',
        example_vi: 'Cô ấy đã có một bài phát biểu đầy hùng biện.'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, 'Vocabularies');
    const excelBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const multipart = createMultipartPayload(
      {},
      {
        file: {
          filename: 'test-vocab-import.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          content: excelBuffer
        }
      }
    );

    const importRes = await request(
      server,
      {
        hostname: 'localhost',
        port: testPort,
        path: '/api/vocabularies/import-excel',
        method: 'POST',
        headers: {
          ...multipart.headers,
          Authorization: `Bearer ${teacherToken}`
        }
      },
      multipart.body
    );

    assert.strictEqual(importRes.status, 200, 'Import Excel phải trả về 200');
    assert.strictEqual(importRes.body.success, true);
    assert.strictEqual(importRes.body.data.importedCount, 2);
    console.log('✅ PASS: Import từ vựng từ Excel thành công trong Transaction (200 OK)');

    // Bắt lỗi không gửi file khi import
    const emptyImportRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies/import-excel',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, {});
    assert.strictEqual(emptyImportRes.status, 400);
    console.log('✅ PASS: Bắt lỗi thiếu file khi import Excel (400 Bad Request)');

    // -------------------------------------------------------------
    // 5. Xóa 1 từ vựng & Xóa nhiều từ vựng (Bulk Delete) (WBS 5.6, 5.7)
    // -------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Xóa 1 từ vựng & Xóa nhiều từ vựng ---');

    // Xóa 1 từ vựng
    const deleteRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teacherToken}` }
    });
    assert.strictEqual(deleteRes.status, 200);
    console.log('✅ PASS: Xóa 1 từ vựng thành công (200 OK)');

    // Lấy lại từ vừa xóa -> 404
    const notFoundRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/vocabularies/${testVocabId}`,
      method: 'GET'
    });
    assert.strictEqual(notFoundRes.status, 404);
    console.log('✅ PASS: Trả về 404 Not Found khi từ vựng đã bị xóa');

    // Xóa nhiều từ vựng (Bulk Delete)
    // Tạo 2 từ (do chính giáo viên này thêm vào kho chung) để test bulk delete
    const [ins1] = await pool.query(
      "INSERT INTO vocabularies (word, meaning_vi, created_by) VALUES (?, 'nghĩa 1', ?)",
      [W.bulk1, teacherId]
    );
    const [ins2] = await pool.query(
      "INSERT INTO vocabularies (word, meaning_vi, created_by) VALUES (?, 'nghĩa 2', ?)",
      [W.bulk2, teacherId]
    );

    const bulkDeleteRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies/bulk-delete',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, { ids: [ins1.insertId, ins2.insertId] });

    assert.strictEqual(bulkDeleteRes.status, 200);
    assert.strictEqual(bulkDeleteRes.body.data.deletedCount, 2);
    console.log('✅ PASS: Xóa nhiều từ vựng bằng Transaction thành công (200 OK)');

    // Bắt lỗi bulk delete mảng rỗng
    const emptyBulkRes = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/vocabularies/bulk-delete',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`
      }
    }, { ids: [] });
    assert.strictEqual(emptyBulkRes.status, 400);
    console.log('✅ PASS: Bắt lỗi danh sách ID rỗng khi bulk-delete (400 Bad Request)');

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 5.0 ĐỀU ĐẠT 100%!');
  } catch (err) {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  } finally {
    // Dọn từ do test tạo trong kho chung, lần chạy sau không bị báo trùng
    await pool
      .query('DELETE FROM vocabularies WHERE course_id IS NULL AND word IN (?)', [Object.values(W)])
      .catch(() => {});
    server.close();
    process.exit(0);
  }
};

runTests();
