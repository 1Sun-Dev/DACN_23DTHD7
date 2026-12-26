# Study4 Worker

Dịch vụ nhỏ chạy **trên máy cá nhân**, giống Ollama: tự lấy đề TOEIC từ study4.com (Playwright) và cung cấp HTTP API cho backend vibeEnglish trên Render. Kèm chuyển tiếp `/ollama/*` → Ollama, nên chỉ cần **1 tunnel ngrok** cho cả lấy đề lẫn sinh câu hỏi AI.

Thiết kế: [`docs/plans/study4-auto-sync-api.md`](../docs/plans/study4-auto-sync-api.md).

## Cài đặt (1 lần)

```bash
cd study4-worker
npm install
npx playwright install chromium
cp .env.example .env        # rồi điền STUDY4_WORKER_TOKEN (≥ 32 ký tự)
npm run login               # mở trình duyệt: BẠN tự đăng nhập study4, xong thì đóng cửa sổ
npm run check               # đọc danh sách đề + xác nhận đã đăng nhập
```

Nên dùng **tài khoản study4 riêng** cho worker: mỗi đề chưa từng làm sẽ được nộp bài 1 lần để mở đáp án. Đề tài khoản đã làm thì worker dùng lại kết quả cũ, không nộp lại.

## Chạy

```bash
npm start                                   # worker ở http://localhost:11500
ngrok http 11500 --url https://<domain>.ngrok-free.dev
```

Không cần `--basic-auth` của ngrok: worker tự kiểm tra token ở mọi request (`Authorization: Bearer <token>` hoặc Basic với mật khẩu = token).

Trên Render (backend → Environment):

| Biến | Giá trị |
|---|---|
| `STUDY4_WORKER_URL` | `https://<domain>.ngrok-free.dev` |
| `STUDY4_WORKER_TOKEN` | giống `.env` của worker |
| `OLLAMA_BASE_URL` | `https://vibeai:<token>@<domain>.ngrok-free.dev/ollama` |
| `EXAM_SYNC_WEBHOOK_SECRET` | giống `.env` của worker (để lịch tự chạy) |

## API (đều cần token)

| Method | Endpoint | |
|---|---|---|
| GET | `/health?refresh=1` | Online, đã đăng nhập study4 chưa, lịch, job đang chạy |
| GET | `/catalog?pages=3&refresh=1` | Danh sách đề TOEIC trên study4 |
| POST | `/jobs` | `{ exams: [{ sourceExamId: "study4-6852" }] }` → `{ id }` (409 nếu đang bận) |
| GET | `/jobs/:id` | Tiến độ từng đề |
| GET | `/jobs/:id/exams/:sourceExamId` | `{ detailsHtml, resultHtml }` – backend parse |
| POST | `/jobs/:id/cancel` | Dừng sau đề đang lấy |
| * | `/ollama/*` | Chuyển tiếp tới Ollama |

## Gỡ lỗi

- `npm run check -- --exam 6852 --headed`: lấy thử 1 đề và **xem trình duyệt chạy**, lưu HTML vào `data/`.
- Giao diện trang làm bài study4 đổi → sửa `src/selectors.js`.
- Bị Cloudflare chặn → job dừng với trạng thái `blocked`; worker không tìm cách vượt chặn.
- Phiên hết hạn → trang quản trị báo "chưa đăng nhập study4" → chạy lại `npm run login`.

## Test

```bash
npm test      # không gọi study4: catalog từ HTML mẫu, hàng đợi, token, proxy Ollama, lịch
```
