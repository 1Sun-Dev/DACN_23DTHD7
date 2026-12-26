# Kế hoạch: Thu thập & Đồng bộ Đề thi TOEIC tự động (study4.com)

> Giai đoạn C (crawler) được thay bằng [`study4-auto-sync-api.md`](study4-auto-sync-api.md) – Study4 Worker gọi qua API.
>
> Trạng thái: **ĐÃ DUYỆT (11/12/2026)** – Giai đoạn A ✅, B ✅ (parser đủ 7 Part), D ✅ (giao diện); chưa migrate DB cloud. Tiếp theo: Giai đoạn C (crawler), rồi lưu media (Cloudinary).

## 1. Mục tiêu & phạm vi

- Lấy đề TOEIC Listening & Reading (đủ 7 Part, 200 câu) từ `https://study4.com/tests/toeic/`, mở khóa đáp án bằng cách tự nộp bài, chuẩn hóa và nạp vào ngân hàng đề.
- Hai cách đưa dữ liệu vào, **dùng chung một parser**:
  - **(a) Crawler tự động** – Playwright chạy trên máy dev / máy riêng.
  - **(b) Upload HTML** – Admin upload file `.html` trang kết quả đã lưu; chạy được cả trên Render.
- Đề nạp vào ở trạng thái **nháp**, Admin xem trước rồi mới xuất bản.
- Câu hỏi crawl **không** được đưa vào dataset train AI (robots.txt của study4 có `ai-train=no`).

**Ngoài phạm vi:** tự giải Cloudflare/captcha, quy đổi điểm thang 990, TOEIC Speaking/Writing.

## 2. Quyết định đã chốt

| Hạng mục | Lựa chọn |
|---|---|
| Crawler | Playwright (Node.js), script chạy riêng: `npm run crawl:study4` |
| Parser | `cheerio` (đã có trong backend), dùng chung cho crawler & upload |
| Schema | Thiết kế đủ 7 Part ngay từ đầu; parser/UI triển khai theo đợt |
| Chống trùng | `source_exam_id = "study4-<id>"` + `checksum_hash` SHA-256 |
| Duyệt | Đề vào dạng nháp → Admin **hoặc Teacher** xuất bản |
| Nguồn đổi nội dung | Chỉ đánh dấu `CHANGED`, Admin/Teacher tự xử lý (không tự tạo phiên bản) |
| Ngưỡng câu hợp lệ | ≥ 90% thì lưu đề (câu lỗi bị loại, ghi lý do); < 90% → FAILED |
| Đường nhập | Crawler **POST lên API import** của server (một đường nhập duy nhất), không ghi thẳng DB |
| Cron | **Bỏ** – crawler chạy trên máy dev bằng CLI; server không tự chạy đồng bộ |

## 3. Kiến trúc tổng thể

```
                ┌──────────── (a) Crawler (máy dev) ────────────┐
                │ Playwright: danh sách đề → mở đề → chọn Part  │
                │ → chọn đại đáp án → Nộp → lấy HTML kết quả    │
                │ (+ bắt response JSON nếu study4 có API)       │
                └───────────────┬───────────────────────────────┘
                                │ HTML
 (b) Admin upload .html ────────┤
                                ▼
                 study4Parser (cheerio) → ExamFeed JSON
                                ▼
                 examFeedValidator (schema + luật nghiệp vụ)
                                ▼
                 mediaService: tải audio/ảnh → lưu storage của mình   (bước sau)
                                ▼
                 examSyncService: khóa chạy, dedup, transaction
                   exams / question_groups / questions / question_options / exam_questions
                                ▼
                 exam_sync_runs (log chi tiết) → ExamSyncManager (UI)
                                ▼
                 Admin xem trước → Xuất bản (exams.is_published = 1,
                                             questions.ai_review_status = 'approved')
```

Crawler (a) không chạy trên Render (Chromium ~300MB RAM). Nó đăng nhập vào API bằng tài khoản Admin/Teacher của hệ thống (`SYNC_API_URL`, `SYNC_API_EMAIL`, `SYNC_API_PASSWORD`) rồi POST HTML lên `/api/exam-sync/upload`.

Chống chạy trùng: không dùng khóa toàn cục; `UNIQUE(source_exam_id)` + transaction đảm bảo 2 lượt nhập cùng đề thì chỉ 1 lượt lưu, lượt kia nhận `NO_UPDATE`.

## 4. Thiết kế dữ liệu (migration `database/init/09-exam-crawler.sql`)

### 4.1 Bảng mới `question_groups` – nội dung dùng chung cho nhiều câu (Part 3, 4, 6, 7)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| id | INT PK AI | |
| toeic_part | ENUM('Part1'…'Part7','General') | |
| passage_html | MEDIUMTEXT NULL | Đoạn văn Part 6/7 (giữ HTML đã lọc sạch để giữ định dạng bảng/email) |
| audio_url | VARCHAR(500) NULL | Audio chung Part 3/4 |
| image_urls | JSON NULL | Mảng ảnh (bảng biểu Part 3/4, đoạn văn dạng ảnh Part 7) |
| transcript | MEDIUMTEXT NULL | Transcript audio (nếu trang kết quả có) |
| source_ref | VARCHAR(100) NULL | Mã nhóm bên nguồn, phục vụ debug |
| created_at | TIMESTAMP | |

### 4.2 Sửa bảng `questions`

| Thay đổi | Lý do |
|---|---|
| `ADD group_id INT NULL` FK → question_groups(id) ON DELETE SET NULL | Nối câu với đoạn văn/audio chung |
| `ADD question_number SMALLINT NULL` | Số câu gốc 1–200, hiển thị đúng thứ tự TOEIC |
| `ADD transcript TEXT NULL` | Transcript riêng từng câu (Part 1/2) |
| `ADD origin ENUM('manual','ai','crawler') DEFAULT 'manual'` | Phân biệt nguồn; dùng để loại câu crawl khỏi dataset AI |
| Giữ `question_text NOT NULL` | Part 1/2 lưu chuỗi rỗng `''` – tránh làm vỡ code hiện có đang gọi `.trim()` |
| `MODIFY audio_url / image_url VARCHAR(500)` | URL storage ngoài có thể dài |

`question_options` giữ nguyên; Part 2 chỉ có 3 dòng A/B/C. Part 1/2 option_text có thể là chữ lấy từ transcript, hoặc `"(A)"` nếu nguồn không công bố.

### 4.3 Sửa bảng `exams`

| Thay đổi | Lý do |
|---|---|
| Đề đồng bộ mặc định `is_published = 0` | Nháp chờ duyệt |
| `ADD source_checksum_changed_at TIMESTAMP NULL` | Đánh dấu nguồn đã thay đổi nội dung (trạng thái CHANGED) |
| `ADD audio_url VARCHAR(500) NULL` | Study4 full test thường dùng 1 file audio dài cho cả Listening ❓ (xác nhận khi có HTML mẫu) |

### 4.4 Thay `exam_sync_logs` bằng log theo lượt chạy chi tiết hơn

Giữ bảng cũ cho tương thích, thêm cột:

| Cột mới | Ghi chú |
|---|---|
| `status` thêm `'CHANGED'`, `'PARTIAL'` | PARTIAL = có đề lưu được nhưng một số câu lỗi |
| `trigger_type ENUM('feed','upload','cli')` | Nguồn kích hoạt |
| `triggered_by INT NULL` FK users | Admin nào bấm |
| `finished_at TIMESTAMP NULL` | |
| `failed_items_count INT DEFAULT 0` | Số câu bị loại khi validate |
| `details JSON NULL` | Danh sách đề đã xử lý, câu lỗi + lý do |

### 4.5 Sửa `prepareAiDataset.js`

Thêm điều kiện `AND origin <> 'crawler'` vào truy vấn lấy câu hỏi.

## 5. Định dạng trung gian `ExamFeed` (JSON Schema: `backend/src/schemas/examFeedSchema.json`)

```json
{
  "source": "study4",
  "source_exam_id": "study4-6852",
  "source_url": "https://study4.com/tests/6852/toeic-lr-collection-1-test-1/",
  "title": "TOEIC LR Collection 1 Test 1",
  "exam_type": "mock_toeic",
  "duration_minutes": 120,
  "audio_url": null,
  "groups": [
    {
      "ref": "g-147-150",
      "toeic_part": "Part6",
      "passage_html": "<p>To: All staff ...</p>",
      "audio_url": null,
      "image_urls": [],
      "transcript": null,
      "questions": [
        {
          "question_number": 131,
          "question_text": null,
          "options": { "A": "...", "B": "...", "C": "...", "D": "..." },
          "correct_answer": "B",
          "explanation_vi": "...",
          "topic": "[Grammar] Thì",
          "transcript": null,
          "image_url": null,
          "audio_url": null
        }
      ]
    }
  ]
}
```

- Câu đơn (Part 1, 2, 5) = group 1 câu không có passage/audio chung → khi lưu sẽ **không** tạo dòng `question_groups`.
- Checksum tính trên `groups` đã chuẩn hóa (bỏ khoảng trắng thừa, bỏ URL media vì URL có thể có token thay đổi).

### Luật validate (examFeedValidator)
- Part 2: đúng 3 phương án A–C; các Part khác: đúng 4 phương án A–D.
- `correct_answer` thuộc tập phương án của câu đó.
- Part 3/4/6/7 phải nằm trong group có passage hoặc audio/ảnh.
- Part 5–7 bắt buộc `question_text` hoặc passage; Part 1–2 cho phép null.
- `question_number` không trùng trong đề; cảnh báo (không chặn) nếu tổng ≠ 200.
- Câu lỗi bị loại và ghi vào `details`; **đề vẫn lưu** nếu ≥ 90% câu hợp lệ, ngược lại FAILED.

## 6. Danh sách file

### Backend – mới
| File | Vai trò |
|---|---|
| `src/crawlers/study4/study4Crawler.js` | Playwright: login (nếu cần), duyệt danh sách đề, làm bài, trả HTML |
| `src/crawlers/study4/study4Parser.js` | cheerio: HTML → ExamFeed |
| `src/crawlers/study4/selectors.js` | Tập selector/XPath tách riêng, dễ sửa khi study4 đổi giao diện |
| `src/scripts/crawlStudy4.js` | CLI: `npm run crawl:study4 -- --limit 3 --parts 5,6,7` → đăng nhập API → POST HTML |
| `src/schemas/examFeedSchema.json` | Schema mục 5 |
| `src/utils/examFeedValidator.js` | Luật mục 5 |
| `src/services/mediaService.js` | Tải audio/ảnh, upload storage (bước sau) |
| `tests/study4Parser.test.js` | Chạy parser trên HTML mẫu (fixture), không cần mạng |
| `tests/examFeedValidator.test.js` | |
| `tests/fixtures/study4/*.html` | HTML mẫu bạn cung cấp |

### Backend – sửa
| File | Thay đổi |
|---|---|
| `services/examSyncService.js` | Tách `importExamFeed(feed, ctx)` dùng chung; xử lý CHANGED; ngưỡng 90% |
| `models/examSyncModel.js` | Lưu groups, `origin='crawler'`, `ai_review_status='pending'`, `is_published=0`; hàm publish/discard; CRUD run log |
| `controllers/examSyncController.js`, `routes/examSyncRoutes.js` | API mục 7 |
| `models/examModel.js` | `findExamQuestions` trả kèm `group` (passage/audio/ảnh), sắp theo `question_number` |
| `jobs/examSyncJob.js` | **Xóa** (bỏ cron) |
| `scripts/prepareAiDataset.js` | Loại `origin='crawler'` |
| `.env.example` | `STUDY4_EMAIL`, `STUDY4_PASSWORD`, `STUDY4_STORAGE_STATE`, `SYNC_API_*`, `CRAWL_DELAY_MS`, `CLOUDINARY_URL` |

### Frontend
| File | Thay đổi |
|---|---|
| `pages/admin/ExamSyncManager.jsx` | Form upload HTML; bảng đề nháp (đánh dấu CHANGED); chi tiết câu lỗi từng lượt |
| `pages/admin/SyncedExamPreview.jsx` (mới) | Xem trước đề nháp theo Part/group → Xuất bản / Xóa |
| `pages/ExamRoomPage.jsx`, `pages/ExamResultPage.jsx` | Hiển thị passage của group (Part 6/7, layout 2 cột), ảnh, 1 trình phát audio cho cả group, câu 3 phương án |
| `services/examSyncApi.js` | API mới |

## 7. API

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/exam-sync/import` | Body = ExamFeed JSON → validate + import (Giai đoạn A, dùng để test & cho nguồn đã có JSON) |
| POST | `/api/exam-sync/upload` | multipart `details` (bắt buộc: trang "Đáp án chi tiết") + `result` (tùy chọn: trang "Kết quả thi"), .html ≤ 15MB mỗi file → parse + import |
| POST | `/api/exam-sync/trigger` | Giữ: tải feed JSON từ URL (mock), đồng bộ, trả kết quả ngay |
| GET | `/api/exam-sync/logs` | Thêm `details`, `trigger_type`, người kích hoạt |
| GET | `/api/exam-sync/exams?status=draft\|published\|changed\|all` | Danh sách đề đồng bộ kèm số câu theo Part |
| GET | `/api/exam-sync/exams/:id` | Xem trước đề (câu hỏi, đáp án, nhóm/đoạn văn) |
| POST | `/api/exam-sync/exams/:id/publish` | Xuất bản (transaction: exam + duyệt câu) |
| POST | `/api/exam-sync/exams/:id/unpublish` | Gỡ xuất bản |
| POST | `/api/exam-sync/exams/:id/dismiss-change` | Bỏ đánh dấu CHANGED (giữ bản hiện tại) |
| DELETE | `/api/exam-sync/exams/:id` | Xóa đề nháp (đề đã xuất bản → 409) |

Tất cả: `verifyToken` + `authorizeRoles('Admin', 'Teacher')`.

## 8. Các giai đoạn triển khai

### Giai đoạn A – Nền tảng backend (không phụ thuộc study4)
1. Migration 09 + chạy trên DB local.
2. `examFeedSchema.json` + `examFeedValidator` + test.
3. Refactor `examSyncService.importExamFeed` (groups, nháp, origin, CHANGED, ngưỡng 90%, log chi tiết).
4. API import / drafts / publish / delete; bỏ cron.
5. Cập nhật mock feed `remoteExamsFeed.json` sang định dạng mới (có Part 6 group) để test end-to-end.
6. Sửa `prepareAiDataset.js`.

**Xong khi:** import mock feed tạo đề nháp đúng cấu trúc; publish/xóa chạy; test validator pass.

### Giai đoạn B – Parser study4 ✅ (15/12/2026)
Khảo sát file mẫu đề 6852 cho thấy dữ liệu đủ cho cả 7 Part, nên parser làm **một lượt cho đủ 7 Part** thay vì chia đợt. Media (audio/ảnh) tạm dùng URL gốc `s4-media1.study4.com`; tải về Cloudinary để ở bước sau.

| Trang study4 | Vai trò | Dữ liệu lấy được |
|---|---|---|
| **Đáp án chi tiết** (`/results/<id>/details/`) – bắt buộc | Nguồn chính | Đề, phương án, audio, ảnh, đoạn văn Part 6/7 (HTML), đáp án, lời giải tiếng Việt, transcript Part 1–4, bản dịch Part 6/7 |
| **Kết quả thi** (`/results/<id>/`) – tùy chọn | Bổ sung | Bảng đáp án chuẩn (ưu tiên khi có), nhãn dạng câu → cột `topic` |

Quy tắc đã chốt khi viết parser:
- Đáp án: bảng đáp án trang kết quả → `Đáp án đúng:X` (chỉ có ở câu người làm sai) → radio `.correct` (câu người làm đúng). Lệch nhau thì ghi cảnh báo.
- Part xác định theo nhãn tab, dự phòng theo khoảng số câu chuẩn TOEIC (1–6, 7–31, …, 147–200).
- Lời giải HTML → chữ có xuống dòng (cột `explanation_vi`).
- Part 1/2 để phương án trống như đề thật; transcript chỉ hiện ở trang xem lại.
- Bản dịch đoạn văn Part 6/7 lưu ở cột mới `question_groups.translation_vi` (migration 10), ẩn khi đang làm bài.

File:
- `src/crawlers/study4/selectors.js`, `src/crawlers/study4/study4Parser.js`
- `src/scripts/scrubStudy4Fixture.js` – làm sạch HTML lưu khi đang đăng nhập (bỏ email, token, header) → `tests/fixtures/study4/study4-<id>-{details,result}.html`; file gốc bị `.gitignore`
- `database/init/10-question-group-translation.sql`
- API `POST /api/exam-sync/upload` (multer bộ nhớ, ≤ 15MB/file)
- Test: `npm run test:study4-parser` (15), `npm run test:exam-sync` (17, cần DB local)

Kết quả trên đề 6852: 200/200 câu hợp lệ, 42 nhóm, 0 cảnh báo; parse file gốc và file đã làm sạch cho kết quả giống hệt.

### Giai đoạn C – Crawler Playwright
1. Mở danh sách `/tests/toeic/`, lấy ID đề, lọc ID đã có.
2. Đăng nhập bằng `STUDY4_EMAIL/PASSWORD` hoặc dùng `storageState` đã lưu.
3. Vào đề → chọn Part → Luyện tập → chọn đáp án A cho mọi câu → Nộp → chờ trang kết quả.
4. Khảo sát response mạng: nếu có API JSON đáp án → ưu tiên dùng.
5. Giới hạn tốc độ (`CRAWL_DELAY_MS`, mặc định 3s), tối đa N đề/lượt, chặn tải font/analytics.
6. Đăng nhập API hệ thống → POST HTML lên `/api/exam-sync/upload`.
7. Gặp trang chặn của Cloudflare → dừng, ghi FAILED với lý do rõ (không né chặn).

**Xong khi:** `npm run crawl:study4 -- --limit 1` tạo được 1 đề nháp.

### Giai đoạn D – Frontend ✅ (15/12/2026)
1. `pages/admin/ExamSyncManager.jsx`: form upload 2 file HTML (kết quả nhập: số câu hợp lệ, câu bị loại kèm lý do, cảnh báo parser), danh sách đề đồng bộ (lọc Nháp / Đã xuất bản / Nguồn thay đổi; Xem trước, Xuất bản, Gỡ, Giữ bản này, Xóa), lịch sử lượt nhập.
2. `pages/admin/SyncedExamPreviewPage.jsx` (`/admin/exam-sync/exams/:id`): xem đủ đề theo Part kèm đáp án, lời giải, transcript, bản dịch; xuất bản / xóa.
3. `ExamRoomPage`: làm theo khối (nhóm câu chung 1 màn hình; Part 3/4 một audio chung; Part 6/7 đoạn văn bên trái, câu hỏi bên phải); Part 1/2 chỉ hiện chữ cái, Part 2 có 3 phương án; bảng số câu chia theo Part.
4. `ExamResultPage`: điểm theo từng Part, lọc theo Part và đúng/sai, transcript / bản dịch / lời giải dạng thu gọn.
5. Dùng chung: `utils/examDisplay.js`, `components/exam/{ExamMedia,ReviewBlock,PartTabs}.jsx`; backend `findAttemptReview` trả thêm nhóm câu, transcript, question_number.

Sửa kèm (lỗi có từ trước): phòng thi và trang kết quả đọc sai tên trường của backend (`option_key` → `option_label`, `selected_option` → `selected_answer`, `answers` → `questions`, `durationMinutes`, `examTitle`), và gửi bài dạng `{question_id, selected_option}` trong khi backend nhận `{questionId, selectedAnswer}`, nên mọi câu bị chấm sai.

Kiểm tra trên trình duyệt (DB local, đề thử 18 câu đủ 7 Part): nhập → xem trước → xuất bản → học viên làm bài → chấm đúng → xem lại.

Thứ tự cập nhật: **A ✅ → B ✅ → D ✅ → C → lưu media (Cloudinary)**. Chế độ upload có trước crawler, nên luôn demo được kể cả khi crawler bị Cloudflare chặn.

## 9. Kiểm thử
- Unit: validator, parser trên fixture HTML (không gọi mạng).
- Tích hợp: import mock feed / fixture vào DB test → kiểm số dòng 5 bảng, rollback khi lỗi giữa chừng.
- Chống trùng: import cùng feed 2 lần → lần 2 `NO_UPDATE`; sửa 1 câu → `CHANGED`.
- Đồng thời: gửi cùng feed 2 request song song → chỉ 1 đề được tạo.
- Thủ công: làm đề đã xuất bản trên ExamRoom.

## 10. ❓ Cần bạn cung cấp / quyết định

### Dữ liệu cần cung cấp
1. ~~HTML mẫu~~ ✅ đã có (đề 6852: trang làm bài, kết quả, đáp án chi tiết).
2. ~~Transcript / giải thích~~ ✅ có ở trang "Đáp án chi tiết". Làm bài khi đang đăng nhập; chưa kiểm tra chế độ khách.
3. **Tài khoản study4** (nếu cần đăng nhập) – tự bạn điền vào `backend/.env`, không gửi qua chat.
4. **(Bước lưu media)** Nơi lưu media: đề xuất **Cloudinary** (free 25GB, hỗ trợ audio). Bạn tạo tài khoản và điền `CLOUDINARY_URL` vào `.env`.

### Quyết định (đã chốt 11/12/2026)
- Teacher được đồng bộ và xuất bản: **Có**.
- Nguồn đổi nội dung: **đánh dấu CHANGED cho Admin/Teacher xử lý**.
- Ngưỡng câu hợp lệ: **90%**.
- Crawler: **POST lên API**.
- Cron: **bỏ**.
