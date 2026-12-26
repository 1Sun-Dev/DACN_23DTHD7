# Kế hoạch: Đồng bộ đề study4 tự động hoàn toàn qua API

> Trạng thái: **ĐÃ DUYỆT, ĐÃ LÀM GIAI ĐOẠN 1–7 (26/12/2026)** theo các lựa chọn khuyên dùng ở mục 10. Còn **Giai đoạn 0**: chạy thật với tài khoản study4 để xác nhận selector trang làm bài (`study4-worker/src/selectors.js`). Thay cho Giai đoạn C ("crawler chạy bằng CLI") trong [`exam-crawler-study4.md`](exam-crawler-study4.md).

## 1. Mục tiêu

Hiện tại muốn có đề mới, Admin phải tự làm bài trên study4, lưu 2 trang HTML rồi upload. Sau thay đổi:

- **Không thao tác tay:** hệ thống tự tìm đề TOEIC mới, tự nộp bài để mở đáp án, tự tải trang kết quả, parse, kiểm tra, nhập thành **đề nháp**, chép audio/ảnh sang Cloudinary và báo cho Admin.
- **Gọi theo API giống phần sinh câu hỏi AI:** phần cào chạy thành một dịch vụ riêng (**Study4 Worker**) có HTTP API, giống Ollama. Backend gọi nó qua `STUDY4_WORKER_URL`. Trang quản trị có ô trạng thái *Online / Offline*, nút **Kiểm tra lại** và nút **Lấy đề**.
- **Chạy theo 2 cách:** Admin bấm nút, hoặc tự chạy theo lịch (mặc định mỗi ngày, tối đa vài đề/lượt).
- **Giữ upload HTML** làm đường dự phòng khi worker tắt hoặc bị chặn.

| | Sinh câu hỏi AI (đã có) | Đồng bộ study4 (kế hoạch) |
|---|---|---|
| Dịch vụ chạy trên máy bạn | Ollama `:11434` | Study4 Worker `:11500` |
| Backend gọi | `OLLAMA_BASE_URL` | `STUDY4_WORKER_URL` + `STUDY4_WORKER_TOKEN` |
| Kiểm tra | `GET /api/tags` → Online + model đã nạp | `GET /health` → Online + đã đăng nhập study4 |
| Thực hiện | `POST /api/generate` (vài giây) | `POST /jobs` → theo dõi tiến độ (vài phút mỗi đề) |
| Kết quả | Câu hỏi chờ duyệt | Đề nháp chờ xuất bản |
| Web deploy gọi tới | Qua tunnel ngrok | Cùng tunnel đó |

## 2. Vì sao cần dịch vụ riêng, không cào thẳng trong backend

1. Render gói free có 512 MB RAM, không chạy nổi trình duyệt Chromium (~300 MB). Render còn ngủ khi không có truy cập và xóa ổ đĩa mỗi lần deploy, nên phiên đăng nhập study4 sẽ mất.
2. Study4 đứng sau Cloudflare. IP máy chủ (datacenter) dễ bị chặn hơn IP mạng nhà bạn.
3. Mở khóa đáp án phải **nộp bài bằng tài khoản study4**. Phiên đăng nhập nên nằm trên máy bạn, không đưa lên server.

Khảo sát ngày 26/12/2026:
- Trang danh sách `/tests/toeic/` tải được bằng HTTP thường (có phân trang, ID đề lấy được, Cloudflare không chặn).
- Trang đăng nhập không có captcha. Đăng nhập dùng email hoặc Facebook, form dựng bằng JavaScript.
- `robots.txt`: `Content-Signal: search=yes, ai-train=no, use=reference`.

## 3. Kiến trúc

```
 Máy bạn ─────────────────────────────────────────────┐
 │ Study4 Worker (Node + Playwright, :11500)           │
 │   GET  /health       đang chạy? đã đăng nhập?       │
 │   GET  /catalog      danh sách đề TOEIC trên study4 │
 │   POST /jobs         lấy các đề {examIds | limit}   │
 │   GET  /jobs/:id     tiến độ từng đề                │
 │   GET  /jobs/:id/exams/:examId  HTML details+result │
 │   /ollama/*          chuyển tiếp tới Ollama :11434  │
 │   lịch nội bộ → gọi webhook backend khi có đề mới   │
 └──────────────▲──────────────────────────────────────┘
                │ ngrok (1 tunnel, Bearer token)
 Render backend │
   study4WorkerClient ── health / catalog / jobs (backend chủ động gọi, giống ollamaHttp)
   examCrawlService   ── tạo job, theo dõi, lấy HTML từng đề xong
        │
        ▼  (dùng lại, không viết mới)
   study4Parser → examFeedValidator → mediaService (Cloudinary)
        → examSyncService.importExamFeeds(triggerType 'crawler') → đề nháp
        → thông báo cho Admin (bảng notifications có sẵn)
```

**Worker chỉ lấy HTML, backend parse.** Parser và validator vẫn chỉ có một bản trong backend; khi study4 đổi giao diện trang kết quả thì chỉ sửa một chỗ. Worker không cần quyền vào DB hay tài khoản backend: backend kéo dữ liệu từ worker (pull), giống cách gọi Ollama.

**Một tunnel cho cả hai:** worker chuyển tiếp `/ollama/*` tới Ollama, nên chỉ chạy một lệnh ngrok trỏ vào `:11500`. Khi đó đặt `OLLAMA_BASE_URL=https://<domain>/ollama`.

**Không phụ thuộc việc Render ngủ:** lịch chạy nằm trong worker (máy bạn), không nằm trên Render. Đến giờ, worker gọi `POST /api/exam-sync/webhook` (header `X-Sync-Secret`, đã có sẵn) để báo có đề mới. Request này đánh thức backend, rồi backend tự tạo job và kéo đề về.

## 4. Study4 Worker (thư mục mới `study4-worker/`)

| File | Vai trò |
|---|---|
| `src/server.js` | Express; mọi route (trừ `/health` dạng rút gọn) yêu cầu `Authorization: Bearer <STUDY4_WORKER_TOKEN>` |
| `src/browser.js` | Playwright **persistent profile** (`~/.vibeenglish/study4-profile`). Không lưu mật khẩu study4 |
| `src/catalog.js` | Đọc `/tests/toeic/?page=N` bằng HTTP + cheerio → `{id, title, url}` (không cần trình duyệt) |
| `src/crawlExam.js` | Mở đề → chọn làm đủ bài → điền đại đáp án → Nộp → mở "Đáp án chi tiết" + "Kết quả" → trả 2 HTML |
| `src/selectors.js` | Toàn bộ selector của luồng làm bài, tách riêng để dễ sửa |
| `src/jobQueue.js` | Chạy tuần tự từng đề; nghỉ `CRAWL_DELAY_MS` (mặc định 5 s); tối đa `CRAWL_MAX_PER_JOB`; lưu kết quả trong RAM + thư mục tạm, tự xóa sau 24 giờ |
| `src/scheduler.js` | Lịch `CRAWL_CRON` (mặc định 1 lần/ngày): đọc catalog, so với danh sách backend đã có, rồi gọi webhook |
| `src/ollamaProxy.js` | Chuyển tiếp `/ollama/*` → `http://localhost:11434` |
| `scripts/login.js` | `npm run login`: mở cửa sổ trình duyệt thật để **bạn tự đăng nhập** study4 một lần (email hoặc Facebook); phiên được lưu vào profile |

**Đăng nhập:** bạn tự đăng nhập trong cửa sổ trình duyệt, nên mật khẩu không nằm trong file cấu hình nào. Khi phiên hết hạn, `/health` báo `loggedIn: false` và trang quản trị nhắc chạy lại `npm run login`.

**Bị Cloudflare chặn:** worker dừng job, trả lỗi `BLOCKED` kèm lý do. Worker **không** tìm cách vượt chặn hay giải captcha.

### API của worker

| Method | Endpoint | Trả về |
|---|---|---|
| GET | `/health` | `{ online, version, loggedIn, account: "k***@gmail.com", busy, lastError }` |
| GET | `/catalog?pages=3` | `[{ sourceExamId: "study4-6852", title, url }]` |
| POST | `/jobs` | body `{ examIds: [...] }` hoặc `{ limit: 2, exclude: [...] }` → `{ jobId }` (409 nếu đang có job) |
| GET | `/jobs/:id` | `{ status, total, done, failed, items: [{ sourceExamId, status, error, startedAt, finishedAt }] }` |
| GET | `/jobs/:id/exams/:sourceExamId` | `{ detailsHtml, resultHtml }` |
| POST | `/jobs/:id/cancel` | Dừng sau đề đang chạy |

## 5. Backend

### 5.1 Dữ liệu (migration `14-exam-crawl-jobs.sql` + script Node chạy lại an toàn, giống migration 13)

`exam_crawl_jobs`

| Cột | Ghi chú |
|---|---|
| id, status | `queued / running / succeeded / partial / failed / blocked / cancelled` |
| trigger_type | `manual / schedule / webhook` |
| requested_by | FK users, NULL nếu tự động |
| params | JSON `{ examIds, limit }` |
| worker_job_id, total, done_count, failed_count | |
| error, created_at, started_at, finished_at | |

`exam_crawl_items`: `job_id, source_exam_id, title, status, exam_id (FK exams), sync_log_id, valid_questions, total_questions, error`.

`exam_sync_logs.trigger_type` thêm giá trị `'crawler'`.

### 5.2 File

| File | Thay đổi |
|---|---|
| `services/study4WorkerClient.js` (mới) | axios tới `STUDY4_WORKER_URL`, Bearer token, header bỏ trang cảnh báo của ngrok, timeout, thông báo lỗi rõ (401 sai token, không kết nối, BLOCKED) |
| `services/examCrawlService.js` (mới) | `getStatus`, `getCatalog` (kèm trạng thái so với DB: *chưa có / nháp / đã xuất bản / nguồn đổi*), `startJob`, `pollActiveJob`, `cancelJob`; chỉ 1 job chạy cùng lúc (khóa DB `GET_LOCK`) |
| `services/mediaService.js` (mới) | Tải audio/ảnh `s4-media*.study4.com` → Cloudinary (dùng `utils/fileStorage`); không tải lại media đã có (public_id = SHA-1 của URL gốc) |
| `services/examSyncService.js` | Thêm `ctx.mirrorMedia` khi nhập; nhận `triggerType: 'crawler'` |
| `jobs/examSyncScheduler.js` | Mỗi phút, nếu có job đang chạy thì `pollActiveJob`. Lỡ Render ngủ giữa chừng thì lúc thức dậy vẫn theo dõi tiếp |
| `controllers/examSyncController.js` | `webhook` có thêm loại sự kiện `crawl.request` → tạo job `trigger_type='webhook'` |
| `routes/examSyncRoutes.js` | Các route mục 5.3 |
| `services/notificationService.js` | Báo Admin: "Đã nhập đề nháp: …", "Worker bị chặn / phiên study4 hết hạn" |

Luồng một job: `startJob` → worker `POST /jobs` → mỗi phút `GET /jobs/:id` → đề nào xong thì `GET …/exams/:id` → `importFromStudy4Html` (parse + validate + nhập) → chép media sang Cloudinary → cập nhật `exam_crawl_items` → khi worker báo xong thì chốt job và gửi thông báo.

### 5.3 API backend (chỉ Admin, giống các route đồng bộ đề hiện tại)

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/exam-sync/crawler/health` | Trạng thái worker (giống `/ai-questions/health`) |
| GET | `/api/exam-sync/crawler/catalog` | Đề trên study4 + trạng thái trong hệ thống |
| POST | `/api/exam-sync/crawler/jobs` | `{ examIds }` hoặc `{ limit }` |
| GET | `/api/exam-sync/crawler/jobs` | Lịch sử job |
| GET | `/api/exam-sync/crawler/jobs/:id` | Tiến độ + kết quả từng đề |
| POST | `/api/exam-sync/crawler/jobs/:id/cancel` | Hủy |

### 5.4 Biến môi trường

Backend (Render):
- `STUDY4_WORKER_URL`: dạng `https://<domain>.ngrok-free.dev`.
- `STUDY4_WORKER_TOKEN`: chuỗi ngẫu nhiên ≥ 32 ký tự, giống hệt bên worker.
- `STUDY4_AUTO_PUBLISH`: mặc định `false`.

Worker (máy bạn, file `.env` không lên git):
- `STUDY4_WORKER_TOKEN`
- `BACKEND_WEBHOOK_URL`, `EXAM_SYNC_WEBHOOK_SECRET`
- `CRAWL_CRON`, `CRAWL_MAX_PER_JOB`, `CRAWL_DELAY_MS`
- `OLLAMA_URL` (mặc định `http://localhost:11434`)

## 6. Frontend (`ExamSyncManager.jsx`, khối mới "Tự động từ study4")

- Ô trạng thái **Worker Online / Offline**, tài khoản study4 đang đăng nhập (đã che), nút **Kiểm tra lại**. Giống đầu trang Câu hỏi AI.
- Bảng **đề trên study4**: tên đề, trạng thái trong hệ thống (Chưa có / Nháp / Đã xuất bản / Nguồn đổi), ô chọn; nút **Lấy đề đã chọn** và **Lấy N đề mới**.
- **Tiến độ job** cập nhật mỗi vài giây: đề đang làm, số câu hợp lệ, lỗi; nút Hủy; link "Xem trước" sang đề nháp vừa nhập.
- Lịch sử job; dòng nhắc lịch tự chạy kế tiếp.
- Form upload HTML cũ chuyển xuống mục "Dự phòng".

## 7. Các giai đoạn

| # | Việc | Xong khi |
|---|---|---|
| 0 | **Khảo sát cùng bạn:** chạy Playwright có cửa sổ với tài khoản study4 của bạn; ghi lại các bước bắt đầu làm bài / nộp / URL kết quả; xác định có nộp được khi bỏ trống đáp án không và mất bao lâu mỗi đề | Có `selectors.js` và mô tả luồng |
| 1 | Worker: `/health`, `npm run login`, `/catalog`, lấy 1 đề → 2 HTML | Parser hiện có đọc ra đủ 200/200 câu từ HTML worker lấy về |
| 2 | Worker: hàng đợi job, `/jobs`, hủy, phát hiện bị chặn, proxy Ollama | Lấy 2 đề liên tiếp có giãn cách |
| 3 | Backend: migration 14, client, `examCrawlService`, route, theo dõi tiến độ bằng scheduler, thông báo | Test với **worker giả** đạt; nhập được đề nháp |
| 4 | Frontend khối "Tự động từ study4" | Bấm "Lấy 1 đề mới" trên web → thấy tiến độ → đề nháp |
| 5 | Media sang Cloudinary | Đề nhập xong không còn link `study4.com` |
| 6 | Tự động hoàn toàn: lịch trong worker → webhook; tùy chọn tự xuất bản | Để qua đêm, sáng có đề mới + thông báo |
| 7 | README, `.env.example`, hướng dẫn chạy worker + ngrok | |

## 8. Kiểm thử

- **Worker:** unit test catalog và luồng làm bài chạy trên HTML mẫu (không gọi mạng); test hàng đợi (tuần tự, giãn cách, hủy, BLOCKED).
- **Backend:** worker giả (server Express trong test) trả HTML fixture đề 6852 → kiểm tra job, items, đề nháp, chống trùng (lấy lại cùng đề → `NO_UPDATE`), Render ngủ giữa chừng (dừng poll rồi chạy lại vẫn hoàn tất), sai token → báo lỗi rõ. Chạy trên DB tạm cục bộ như `test:course-access`.
- **Media:** Cloudinary giả lập như `test:file-storage`.
- **Thủ công:** lấy thật 1 đề với worker thật, trên local rồi trên web deploy qua tunnel.

## 9. Rủi ro và giới hạn

| Rủi ro | Cách xử lý |
|---|---|
| **Bản quyền / điều khoản study4.** Nội dung đề thuộc study4 (và có thể ETS); robots.txt ghi `use=reference`, `ai-train=no` | Dùng cho đồ án / học tập, số lượng nhỏ; đề crawl chỉ học viên đã đăng nhập mới xem; ghi nguồn "study4.com" trên đề; giữ quy tắc không đưa vào dataset train AI (đã có). **Bạn nên đọc điều khoản study4 trước khi bật chạy tự động** |
| Cloudflare chặn | Dừng job với trạng thái BLOCKED và thông báo; không né chặn; vẫn còn đường upload HTML |
| Study4 đổi giao diện | Selector gom ở một file; `/health` có chế độ tự kiểm tra trên 1 đề mẫu; parser có test fixture |
| Tài khoản study4 bị khóa vì nộp bài hàng loạt; lịch sử làm bài bị "rác" | Dùng **tài khoản study4 riêng** cho worker; giãn cách ≥ 5 s; tối đa vài đề/ngày |
| Máy bạn tắt thì không có đề mới | Trang quản trị báo Offline; không mất dữ liệu, lần bật sau chạy tiếp |
| Lộ token worker | Chỉ đặt trong Render và `.env` của worker; mọi route trừ `/health` rút gọn đều yêu cầu token; ngrok vẫn công khai địa chỉ nên token là bắt buộc |

## 10. Cần bạn quyết định

1. **Nơi chạy worker:** máy bạn (khuyên dùng, giống Ollama) hay một VPS riêng (chạy 24/7 nhưng tốn phí).
2. **Tự xuất bản** đề đạt 100% câu hợp lệ? Khuyên **không**: để nháp rồi báo cho Admin duyệt.
3. **Lịch tự chạy:** khuyên mỗi ngày 1 lần, tối đa 2 đề mới/lượt.
4. **Dùng chung tunnel với Ollama** (khuyên dùng, chỉ một lệnh ngrok) hay tách riêng.
5. **Chép audio/ảnh sang Cloudinary** (khuyên dùng: không phụ thuộc link study4) hay giữ link gốc. Dung lượng ước tính khoảng 100–150 MB audio mỗi đề; gói free Cloudinary 25 GB.
6. **Tài khoản study4 riêng** cho worker: bạn tự tạo và tự đăng nhập ở giai đoạn 1, không gửi qua chat.
