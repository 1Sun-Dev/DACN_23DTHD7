# English Learn – Website học tiếng Anh & luyện thi TOEIC

Nền tảng học tiếng Anh trực tuyến: khóa học theo lộ trình CEFR, từ vựng & flashcard, luyện viết – nói có giáo viên chấm, đề thi thử TOEIC đủ 7 Part, sinh câu hỏi bằng AI chạy cục bộ và công cụ nhập đề TOEIC từ study4.

| Thành phần | Công nghệ | Triển khai |
|---|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7 | Vercel |
| Backend | Node.js, Express 5, JWT, Multer, Cheerio | Render |
| Cơ sở dữ liệu | MySQL 8 | Aiven (cloud), Docker (local) |
| AI sinh câu hỏi | Qwen2.5-3B fine-tune (GGUF) chạy bằng Ollama | Máy cá nhân |

---

## Mục lục
- [Tính năng](#tính-năng)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Cài đặt & chạy ở máy](#cài-đặt--chạy-ở-máy)
- [Biến môi trường](#biến-môi-trường)
- [Cơ sở dữ liệu & migration](#cơ-sở-dữ-liệu--migration)
- [Đăng nhập bằng Google](#đăng-nhập-bằng-google)
- [Nhập đề TOEIC từ study4](#nhập-đề-toeic-từ-study4)
- [Trang làm việc (Admin & Giáo viên)](#trang-làm-việc-admin--giáo-viên)
- [Quản lý tài khoản (Admin)](#quản-lý-tài-khoản-admin)
- [Phân quyền giảng dạy theo khóa học](#phân-quyền-giảng-dạy-theo-khóa-học)
- [AI sinh câu hỏi (Ollama)](#ai-sinh-câu-hỏi-ollama)
- [Kiểm thử](#kiểm-thử)
- [Triển khai](#triển-khai)
- [API chính](#api-chính)

---

## Tính năng

**Học viên**
- Trang giới thiệu cho khách; đăng ký / đăng nhập bằng email hoặc **tài khoản Google**.
- Khóa học & bài giảng (video, tài liệu), ghi danh, theo dõi tiến độ, ghi chú bài học, thảo luận dưới mỗi bài.
- Tra từ vựng (phát âm, ví dụ, hình ảnh), lưu từ và ôn bằng **flashcard**.
- **Thi thử TOEIC đủ 7 Part**:
  - Mỗi màn hình là một nhóm câu. Part 3–4 dùng một audio chung, Part 6–7 có đoạn văn bên cạnh câu hỏi, Part 2 có 3 phương án.
  - Có đồng hồ đếm ngược, gắn cờ câu cần xem lại và tự nộp khi hết giờ.
  - Điểm quy đổi **Listening 5–495 + Reading 5–495**, tổng tối đa 990.
  - Trang kết quả có điểm theo từng Part, đáp án, lời giải tiếng Việt, transcript và bản dịch.
- Kiểm tra trình độ đầu vào: xếp mức CEFR A1–C2 và gợi ý khóa học.
- Nộp bài viết (đếm từ) và bài nói (thu âm trên trình duyệt) để giáo viên chấm.
- Hồ sơ cá nhân, ảnh đại diện, mục tiêu học mỗi ngày, chuỗi ngày học, thông báo.

**Giáo viên / Quản trị viên**
- Quản lý khóa học, bài giảng, từ vựng, đề thi và ngân hàng câu hỏi.
- Chấm bài viết / nói theo tiêu chí và gửi nhận xét.
- **Hàng chờ duyệt câu hỏi AI**: AI sinh câu hỏi, giáo viên sửa / duyệt / loại trước khi đưa vào ngân hàng.
- **Thu thập & đồng bộ đề thi**:
  - Upload HTML trang đáp án study4 → tạo đề nháp đủ 7 Part.
  - Xem trước toàn bộ đề, rồi xuất bản / gỡ / xóa.
  - Phát hiện đề nguồn thay đổi (SHA-256) và lưu lịch sử từng lượt nhập.
- Gửi thông báo cho học viên; bảng điều khiển thống kê.

Phân quyền theo 3 vai trò: `Admin`, `Teacher`, `Learner`.

---

## Cấu trúc thư mục

```
.
├── backend/                 # API Express
│   ├── src/
│   │   ├── app.js, server.js
│   │   ├── config/          # Kết nối MySQL (pool)
│   │   ├── routes/ controllers/ services/ models/
│   │   ├── middlewares/     # JWT, phân quyền, upload, xử lý lỗi
│   │   ├── crawlers/study4/ # Parser HTML study4 -> ExamFeed
│   │   ├── schemas/         # JSON Schema (ExamFeed, câu hỏi AI)
│   │   ├── utils/           # Validator, sanitizer HTML, quy đổi điểm TOEIC, migrate
│   │   └── scripts/         # Script tiện ích (làm sạch fixture, tính lại điểm, ...)
│   ├── tests/               # Test (node + assert), fixtures/study4 đã làm sạch
│   └── uploads/             # File người dùng tải lên (không commit)
├── frontend/                # React + Vite
│   └── src/ pages/ components/ services/ context/ utils/
├── database/init/           # Script SQL khởi tạo & migration (01 → 11)
├── ai_training/             # Notebook / script fine-tune Qwen2.5, Modelfile cho Ollama
├── docs/plans/              # Tài liệu thiết kế (exam-crawler-study4.md)
└── docker-compose.yml       # MySQL 8 cho môi trường local
```

---

## Cài đặt & chạy ở máy

**Yêu cầu:** Node.js 20+, npm, Docker (để chạy MySQL). Ollama là tùy chọn, chỉ cần cho tính năng AI.

```bash
# 1. Lấy mã nguồn
git clone https://github.com/1Sun-Dev/DACN_23DTHD7.git
cd DACN_23DTHD7

# 2. Chạy MySQL (lần đầu tự chạy toàn bộ database/init/*.sql)
docker compose up -d

# 3. Backend
cd backend
cp .env.example .env        # sửa JWT_SECRET, ...
npm install
npm run dev                 # http://localhost:5000  (health: /api/health)

# 4. Frontend (terminal khác)
cd frontend
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

Tài khoản đăng ký trên web luôn có vai trò `Learner`. Để có tài khoản quản trị ở môi trường local, nâng quyền trực tiếp trong DB:

```bash
docker exec learnenglish_mysql mysql -uroot -p123456 website_learnenglish \
  -e "UPDATE users SET role='Admin' WHERE email='email-cua-ban@example.com'"
```

Sau đó đăng xuất rồi đăng nhập lại.

> ⚠️ Nếu `backend/.env` trỏ tới DB cloud (Aiven), mọi thao tác ở máy sẽ ghi vào **dữ liệu thật**. Khi phát triển, hãy trỏ về DB local. Có thể ghi đè tạm thời khi chạy:
> ```bash
> DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=root DB_PASSWORD=123456 DB_NAME=website_learnenglish DB_SSL=false npm run dev
> ```

---

## Biến môi trường

### `backend/.env`
| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng API (mặc định 5000) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Kết nối MySQL |
| `DB_SSL` | `true` khi dùng Aiven |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Ký token đăng nhập (mặc định 7 ngày) |
| `CLIENT_URL` | Origin frontend được phép gọi API (CORS) |
| `GOOGLE_CLIENT_ID` | OAuth Client ID cho đăng nhập Google |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Máy chủ Ollama & tên model sinh câu hỏi |
| `EXAM_SOURCE_URL` | Feed JSON cho nút "Đồng bộ từ feed JSON" (mặc định là mock nội bộ) |
| `EXAM_SYNC_INTERVAL_MINUTES` | Tự động đồng bộ feed mỗi N phút (trống = tắt, tối thiểu 5) |
| `EXAM_SYNC_WEBHOOK_SECRET` | Khóa của webhook đồng bộ đề (trống = tắt, tối thiểu 16 ký tự) |
| `CLOUDINARY_URL` | Lưu file tải lên trên Cloudinary (`cloudinary://key:secret@cloud`). **Bắt buộc trên Render**; trống = lưu vào `backend/uploads` |
| `CLOUDINARY_FOLDER` | Thư mục gốc trên Cloudinary (mặc định `vibeenglish`) |

### `frontend/.env`
| Biến | Ý nghĩa |
|---|---|
| `VITE_API_BASE_URL` | URL API, ví dụ `http://localhost:5000/api` |
| `VITE_GOOGLE_CLIENT_ID` | Cùng giá trị với `GOOGLE_CLIENT_ID`; để trống thì ẩn nút Google |

Không commit file `.env`, vì chúng đã nằm trong `.gitignore`.

---

## Cơ sở dữ liệu & migration

Các file trong `database/init/` chạy theo thứ tự tên:

| File | Nội dung |
|---|---|
| `01` – `05` | Người dùng, khóa học, bài giảng, từ vựng, bài tập, đề thi, bài nộp, điểm, thảo luận, thông báo |
| `07-profile-update.sql` | `users.full_name`, `phone`; mục tiêu học tập |
| `08-ai-and-sync.sql` | Câu hỏi AI, nhật ký đồng bộ đề |
| `09-exam-crawler.sql` | `question_groups`, cột nhóm câu / transcript / nguồn câu hỏi, log đồng bộ chi tiết |
| `10-question-group-translation.sql` | Bản dịch đoạn văn Part 6/7 |
| `11-google-login.sql` | `users.google_id` |
| `12-ai-training-runs.sql` | Lịch sử huấn luyện AI |
| `13-course-teachers.sql` | Giáo viên phụ trách khóa học (`course_teachers`), `vocabularies.created_by` |
| `14-exam-crawl-jobs.sql` | Lượt lấy đề study4 tự động (`exam_crawl_jobs`, `exam_crawl_items`) – chạy bằng `npm run db:migrate-exam-crawler` |

**Lưu ý quan trọng**
- Docker chỉ tự chạy các file này **lần đầu** tạo volume `mysql_data`. Khi kéo code mới có migration mới, bạn phải tự chạy file đó cho DB local:
  ```bash
  docker exec -i learnenglish_mysql mysql -uroot -p123456 --default-character-set=utf8mb4 \
    website_learnenglish < database/init/11-google-login.sql
  ```
- Với DB cloud, chạy **từng file migration mới**. **Không** chạy `npm run db:migrate` trên DB đã có dữ liệu, vì lệnh này chạy lại mọi file, và một số file không chạy lại an toàn được.
- Migration `13` có lệnh riêng, chạy lại nhiều lần vẫn an toàn (dùng được cho cả DB cloud):
  ```bash
  cd backend && npm run db:migrate-course-teachers
  ```
- Lỗi kiểu `Unknown column '...'` gần như luôn có nghĩa là DB đang dùng thiếu migration.

---

## Đăng nhập bằng Google

1. Vào [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services**.
2. **OAuth consent screen** → External. Ở chế độ Testing, thêm Gmail cần thử vào mục *Test users*.
3. **Credentials → Create credentials → OAuth client ID → Web application**. Ở *Authorized JavaScript origins*, thêm `http://localhost:5173`, `http://localhost` và tên miền Vercel.
4. Điền Client ID vào `GOOGLE_CLIENT_ID` (backend) và `VITE_GOOGLE_CLIENT_ID` (frontend), rồi khởi động lại cả hai. Không cần Client Secret.

Cách hoạt động:
- Trình duyệt nhận ID token từ Google Identity Services và gửi lên `POST /api/auth/google`.
- Backend xác minh token bằng `google-auth-library`, rồi:
  - đăng nhập nếu tài khoản Google đã có trong hệ thống;
  - **liên kết** nếu email trùng tài khoản đã đăng ký trước đó (email phải đã được Google xác minh);
  - tạo tài khoản `Learner` mới nếu chưa có.

---

## Nhập đề TOEIC từ study4

Dùng cho mục đích học tập (xem `docs/plans/exam-crawler-study4.md`).

1. Làm một đề trên study4 rồi nộp bài. Mở trang **"Đáp án chi tiết"** và lưu bằng Ctrl+S. Có thể lưu thêm trang **"Kết quả thi"** để lấy bảng đáp án và nhãn dạng câu.
2. Đăng nhập tài khoản Admin, vào **trang làm việc** → **Đồng bộ đề thi** (`/admin/exam-sync`) và upload file.
3. Hệ thống phân tích đủ 7 Part và tạo **đề nháp**. Mọi câu đều được kiểm tra; đề phải có ít nhất 90% câu hợp lệ mới được nhập.
4. Bấm **Xem trước** để kiểm tra đề, rồi **Xuất bản** cho học viên làm.

File HTML lưu khi đang đăng nhập có chứa email và token của bạn. Nếu muốn dùng làm fixture cho test, hãy làm sạch trước khi commit:

```bash
cd backend
node src/scripts/scrubStudy4Fixture.js "<đáp-án-chi-tiết>.html" "<kết-quả-thi>.html" --out tests/fixtures/study4
```

`.gitignore` chỉ cho phép commit các file đã làm sạch tên `study4-*.html`.

### Tự động lấy đề study4 (Study4 Worker)

Không cần lưu HTML bằng tay: **Study4 Worker** (thư mục [`study4-worker/`](study4-worker/README.md)) chạy trên máy bạn giống Ollama, tự mở đề, nộp bài để mở đáp án rồi trả trang kết quả cho backend. Backend parse, kiểm tra, chép audio/ảnh sang Cloudinary, nhập **đề nháp** và gửi thông báo cho Admin.

- Trang làm việc → **Đồng bộ đề thi** → khối *Tự động lấy đề từ study4*: trạng thái Worker Online/Offline, danh sách đề trên study4 kèm trạng thái trong hệ thống, nút *Lấy 1 / 2 đề mới*, *Lấy đề đã chọn*, theo dõi tiến độ, hủy.
- **Tự chạy hằng ngày**: lịch nằm trong worker (`CRAWL_DAILY_AT`, mặc định 03:00, tối đa `CRAWL_DAILY_LIMIT` đề). Đến giờ worker gọi webhook backend (`{ "event": "crawl.request" }`), request này đánh thức Render nếu đang ngủ, backend tự chọn đề mới và tạo lượt.
- Đề luôn vào dạng nháp; Admin xem trước rồi xuất bản. Đề crawl không đưa vào dataset train AI.
- Một tunnel ngrok cho cả worker và Ollama: `ngrok http 11500 ...`, đặt `STUDY4_WORKER_URL`, `STUDY4_WORKER_TOKEN`, `OLLAMA_BASE_URL=https://vibeai:<token>@<domain>/ollama` trên Render. Chi tiết trong [`study4-worker/README.md`](study4-worker/README.md).
- Upload HTML ở cuối trang vẫn giữ làm **dự phòng** khi worker tắt hoặc bị chặn.

### Đồng bộ tự động và bằng dòng lệnh

Ngoài nút trên trang, đề còn được đồng bộ theo 3 cách. Mỗi lượt đều ghi một dòng nhật ký (kết quả, số đề mới, số câu lỗi, thông báo lỗi, thời gian chạy). Đề trùng **mã đề gốc** (`source_exam_id`) và cùng **checksum** thì bỏ qua; trùng mã đề nhưng khác checksum thì được đánh dấu "Nguồn thay đổi" để Admin xử lý.

- **Theo lịch:** đặt `EXAM_SYNC_INTERVAL_MINUTES` (tối thiểu 5). Server tự đọc `EXAM_SOURCE_URL` theo chu kỳ. Render gói Free ngủ khi không có truy cập, nên lịch chỉ chạy lúc server thức.
- **Webhook khi nguồn cập nhật:** đặt `EXAM_SYNC_WEBHOOK_SECRET` (tối thiểu 16 ký tự), rồi để nguồn đề gọi `POST /api/exam-sync/webhook` kèm header `X-Sync-Secret`.
- **Dòng lệnh** (dùng DB trong `backend/.env`):

```bash
cd backend
npm run exam:sync                                          # đọc feed EXAM_SOURCE_URL
npm run exam:sync -- path/to/feed.json                     # nhập file ExamFeed JSON
npm run exam:sync -- --study4 details.html [result.html]   # nhập HTML study4
```

## Trang làm việc (Admin & Giáo viên)

Menu ảnh đại diện → **Vào trang làm việc** (`/admin`): sidebar bên trái chứa mọi chức năng quản lý, trang Tổng quan có 4 thẻ số liệu thật và danh sách việc cần xử lý. Giáo viên chỉ thấy phần giảng dạy (khóa học, từ vựng, đề thi, chấm bài, câu hỏi AI, thông báo); Tài khoản và Đồng bộ đề thi chỉ dành cho Admin (cả route và API).

## Quản lý tài khoản (Admin)

Trang làm việc → **Tài khoản** (`/admin/users`): tìm kiếm, lọc theo vai trò và trạng thái, xem chi tiết, đổi vai trò, khóa / mở khóa.

- Khóa hoặc đổi vai trò có hiệu lực ngay: mỗi request đều đọc lại trạng thái tài khoản từ DB (cache 15 giây trên mỗi server, xóa ngay khi Admin thao tác). Người bị khóa bị đăng xuất ở request kế tiếp.
- Admin không tự khóa hay tự đổi vai trò của chính mình, và hệ thống không cho khóa / hạ quyền Admin đang hoạt động cuối cùng.
- Không có chức năng xóa tài khoản: xóa sẽ kéo theo toàn bộ dữ liệu học tập, nên dùng khóa thay thế.
- Danh sách ghi "Đang học N khóa" / "Phụ trách N khóa". Ô chi tiết liệt kê khóa học viên đang theo học (kèm tiến độ) và khóa giáo viên đang phụ trách (người tạo hay được phân công, số bài giảng, số học viên).

## Phân quyền giảng dạy theo khóa học

| | Admin | Giáo viên |
|---|---|---|
| Xem mọi khóa học, bài giảng, từ vựng | ✔ | ✔ (chỉ xem) |
| Sửa / xóa khóa học, bài giảng của khóa | Mọi khóa | Khóa **mình tạo** hoặc **được Admin phân công** |
| Thêm / sửa / xóa từ vựng của khóa | Mọi khóa | Khóa mình phụ trách |
| Từ vựng kho chung (không thuộc khóa) | Mọi từ | Chỉ từ **chính mình thêm** |
| Phân công / bỏ phân công giáo viên | ✔ (trang Khóa học → nút phân công) | ✖ |

- Giáo viên tạo khóa học thì tự động phụ trách khóa đó. Khóa học có từ trước khi có tính năng này chưa có ai phụ trách: chỉ Admin sửa được cho tới khi phân công.
- Từ vựng có từ trước (không rõ người thêm) trong kho chung: chỉ Admin sửa / xóa.
- Luật được kiểm tra ở API (`403`), giao diện chỉ ẩn nút cho gọn.

**Chống trùng từ vựng:** trong cùng một phạm vi (cùng khóa học, hoặc kho chung) mỗi từ chỉ có một bản, so không phân biệt hoa/thường và khoảng trắng thừa. Import Excel bỏ qua từ đã có và từ lặp trong file, rồi báo lại danh sách; thêm hoặc đổi tên thành từ đã có trả `409`. Hai người import cùng lúc vào cùng phạm vi được xếp hàng bằng `GET_LOCK` của MySQL, nên không sinh bản trùng. Cùng một từ vẫn được có ở các khóa khác nhau.

---

## AI sinh câu hỏi (Ollama)

Model `english-qg` là Qwen2.5-3B fine-tune, xuất ra file GGUF. Notebook huấn luyện nằm trong `ai_training/`. File model (~1.9 GB) **không có trong repo**: đặt file `qwen2.5-3b-english-qg.Q4_K_M.gguf` vào `ai_training/models/`, rồi chạy:

```bash
cd ai_training
ollama create english-qg -f Modelfile
```

Giáo viên vào `/admin/ai-questions` để sinh câu hỏi. Câu hỏi sinh ra ở trạng thái **chờ duyệt** và chỉ được dùng trong đề sau khi được duyệt.

### Dùng AI trên web đã deploy (Render → Ollama ở máy bạn)

> Nếu đã chạy **Study4 Worker**, dùng luôn tunnel của worker (đường `/ollama`), không cần tunnel riêng cho Ollama – xem mục "Tự động lấy đề study4". Cách dưới đây dành cho khi chỉ chạy Ollama.

Backend trên Render không gọi được `localhost:11434` của máy bạn, và Render free (512 MB RAM) không chạy nổi model 3B. Cách làm: mở tunnel **có mật khẩu** từ máy chạy Ollama, rồi trỏ Render vào đó. AI chỉ dùng được khi máy bạn đang bật Ollama và tunnel.

1. Cài [ngrok](https://ngrok.com/download), đăng ký tài khoản free, chạy `ngrok config add-authtoken <token>` (token ở dashboard ngrok). Ở mục **Domains**, lấy 1 domain tĩnh miễn phí (vd `ten-cua-ban.ngrok-free.app`) để địa chỉ không đổi mỗi lần chạy.
2. Mỗi lần muốn dùng AI trên web, chạy (giữ cửa sổ mở):
   ```bash
   ngrok http 11434 --url https://ten-cua-ban.ngrok-free.app \
     --host-header="localhost:11434" --basic-auth "vibeai:<mật khẩu ≥ 8 ký tự>"
   ```
   `--host-header` bắt buộc (Ollama từ chối Host lạ), `--basic-auth` để người ngoài không dùng được Ollama của bạn.
3. Render → backend → **Environment**: `OLLAMA_BASE_URL=https://vibeai:<mật khẩu>@ten-cua-ban.ngrok-free.app` (mật khẩu có ký tự đặc biệt như `@ : / #` thì mã hóa URL, vd `@` → `%40`). Lưu, Render deploy lại.
4. Trang **Câu hỏi AI** → **Kiểm tra lại**: hiện trạng thái online và model đã nạp. Mật khẩu không bao giờ hiện trên giao diện hay log.

### Huấn luyện lại model trên Kaggle (web ↔ AI)

Admin vào `/admin/ai-questions` → **Huấn luyện AI (Kaggle)**:

1. **Train lại trên Kaggle**: backend tạo một lượt train cùng token riêng (hết hạn sau 24 giờ), điền token vào notebook `backend/kaggle/train_english_qg.ipynb` rồi đẩy notebook lên Kaggle bằng Kaggle API.
2. Notebook gọi `GET /api/ai-training/runs/:id/dataset` để lấy các câu Part 5 **đã duyệt** trong DB. Chủ đề lấy từ tag study4; trình độ CEFR được ước lượng nếu đang trống. Notebook đọc thêm bộ Kaggle `tientd95/toeic-test`: teacher Qwen2.5-7B làm lại bài để loại câu sai đáp án, rồi viết lời giải tiếng Việt.
3. Notebook train QLoRA, đánh giá, xuất GGUF và đẩy lên Hugging Face (private). Trong suốt quá trình, notebook báo tiến độ và kết quả qua `PATCH /api/ai-training/runs/:id/status`.
4. Trên máy chạy Ollama, cài model mới:
   ```bash
   cd backend && npm run ai:install-model        # hoặc: npm run ai:install-model -- <run_id>
   ```

Thiết lập: điền các biến `KAGGLE_*`, `AI_TRAINING_PUBLIC_API_URL` và `HF_REPO_ID` trong `backend/.env` (xem `.env.example`). Trên Kaggle, thêm secret `HF_TOKEN` (quyền write) cho notebook. Nếu backend chưa có Kaggle API, dùng **Tạo lượt thủ công** để lấy cấu hình, dán vào notebook rồi bấm chạy. Muốn sửa notebook thì sửa `ai_training/kaggle/make_notebook.py`, rồi chạy `python ai_training/kaggle/make_notebook.py` để sinh lại file.

---

## Kiểm thử

Test viết bằng `node` + `assert`, chạy với backend thật và MySQL. **Chỉ chạy trên DB local.** Các bộ test đồng bộ đề và Google sẽ tự từ chối chạy nếu `DB_HOST` không phải local.

```bash
cd backend
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=root DB_PASSWORD=123456 DB_NAME=website_learnenglish DB_SSL=false

npm test                      # auth, course, lesson, vocab, exam, submission, grade, discussion, notification
npm run test:profile
npm run test:exam-sync        # nhập / xuất bản đề, upload study4
npm run test:google-auth      # đăng nhập Google (token giả, không gọi Google)
DB_NAME=course_access_test npm run test:course-access   # phân quyền khóa học + chống trùng từ vựng (tự tạo lại DB này)

# Không cần DB
npm run test:admin-users      # phân quyền, khóa / mở khóa (dữ liệu giả)
npm run test:file-storage     # lưu file: đĩa / Cloudinary (giả lập, không gọi mạng)
DB_NAME=exam_crawler_test npm run test:exam-crawler     # lấy đề study4 qua worker giả (tự tạo lại DB này)
# Study4 Worker: cd study4-worker && npm test
npm run test:exam-sync-auto   # lịch, webhook, CLI đồng bộ đề (dữ liệu giả)
npm run test:exam-feed
npm run test:study4-parser
npm run test:toeic-score
npm run test:ai
```

Frontend:
```bash
cd frontend
npm run lint
npm run build
```

---

## Triển khai

| Phần | Nền tảng | Ghi chú |
|---|---|---|
| Frontend | Vercel | Thư mục `frontend/`; `vercel.json` chuyển mọi đường dẫn về `index.html`; đặt `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` |
| Backend | Render | Thư mục `backend/`, lệnh `npm start`; đặt đủ biến của `backend/.env`, `DB_SSL=true`, `CLIENT_URL` = tên miền Vercel |
| Database | Aiven MySQL | Chạy từng migration mới (xem mục trên) trước khi deploy code dùng tới nó |

Ollama chạy trên máy cá nhân, nên tính năng sinh câu hỏi AI chỉ dùng được khi backend gọi tới được máy chủ Ollama.

### Lưu file tải lên (Cloudinary)

Render gói free **xóa sạch ổ đĩa mỗi lần deploy hoặc khởi động lại**, nên file lưu trong `backend/uploads` sẽ mất (ảnh khóa học báo 404). Trên Render phải đặt `CLOUDINARY_URL`:

1. Tạo tài khoản miễn phí tại cloudinary.com → **Dashboard** → copy **API environment variable** (`cloudinary://...`).
2. Render → service backend → **Environment** → thêm `CLOUDINARY_URL` = giá trị trên → lưu (Render tự deploy lại).
3. Kiểm tra cấu hình ở máy (đặt `CLOUDINARY_URL` trong `backend/.env`, file này không lên git): `cd backend && npm run cloudinary:check`. Lệnh tải 1 ảnh thử rồi xóa, và in nguyên văn lỗi của Cloudinary nếu bị từ chối.
4. Nếu bài giảng có tài liệu PDF: Cloudinary → **Settings → Security** → bật **Allow delivery of PDF and ZIP files** (tài khoản mới mặc định chặn tải PDF).

Từ đó mọi file mới (ảnh khóa học, avatar, video/audio/tài liệu bài giảng, ảnh/audio từ vựng, bài nói, ảnh thảo luận) được đẩy lên Cloudinary và DB lưu URL `https://res.cloudinary.com/...`; sửa/xóa sẽ xóa luôn file cũ trên Cloudinary. File đã mất trước đó cần tải lên lại. Chạy local không đặt biến này thì vẫn lưu vào `backend/uploads` như cũ.

---

## API chính

Tiền tố `/api`. Các route cần đăng nhập dùng header `Authorization: Bearer <token>`.

| Nhóm | Endpoint tiêu biểu |
|---|---|
| Xác thực | `POST /auth/register`, `POST /auth/login`, `POST /auth/google` |
| Hồ sơ | `GET/PUT /profile`, đổi mật khẩu, upload ảnh đại diện |
| Khóa học & bài giảng | `/courses` (`?mine=true`: khóa mình phụ trách), `/lessons`, ghi danh, tiến độ, ghi chú, thảo luận |
| Phân công giáo viên | `POST /courses/:id/teachers` `{ teacherId }`, `DELETE /courses/:id/teachers/:teacherId` – Admin |
| Từ vựng | `/vocabularies` (`?mine=true`: từ mình được sửa), import Excel bỏ qua từ trùng, trạng thái thuộc từ cho flashcard |
| Đề thi | `GET /exams`, `POST /exams/:id/start`, `POST /exams/attempts/:id/submit`, `GET /exams/attempts/:id/review` |
| Bài nộp & chấm điểm | `/submissions`, `/grades` |
| Câu hỏi AI | `/ai-questions` (sinh, duyệt, loại) – Admin/Teacher |
| Trang làm việc | `GET /admin/dashboard` (4 thẻ số liệu + việc cần xử lý, theo vai trò) – Admin/Teacher |
| Quản lý tài khoản | `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/status` – Admin |
| Lấy đề study4 tự động | `GET /exam-sync/crawler/health`, `GET /exam-sync/crawler/catalog`, `POST /exam-sync/crawler/jobs` `{ limit }` hoặc `{ examIds }`, `GET /exam-sync/crawler/jobs/:id`, `POST /exam-sync/crawler/jobs/:id/cancel` – Admin |
| Đồng bộ đề thi | `POST /exam-sync/upload`, `POST /exam-sync/import`, `GET /exam-sync/exams`, `GET /exam-sync/schedule`, `POST /exam-sync/exams/:id/publish`, … – Admin; `POST /exam-sync/webhook` – khóa bí mật |
| Thông báo | `/notifications` |

Chi tiết thiết kế phần nhập đề: [`docs/plans/exam-crawler-study4.md`](docs/plans/exam-crawler-study4.md).
