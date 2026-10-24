# Project Context: Hệ thống Website học ngôn ngữ - Tiếng Anh (Website_learnenglish)

## 1. Tech Stack & Monorepo Structure
Dự án được tổ chức theo cấu trúc 2 thư mục độc lập tại gốc dự án:
- `/backend`: Node.js + Express.js (RESTful API), kết nối CSDL MySQL.
- `/frontend`: ReactJS (khởi tạo bằng Vite) + TailwindCSS.
- **Database:** MySQL (sử dụng thư viện `mysql2/promise` với Connection Pool để tối ưu hiệu năng và quản lý Transaction chặt chẽ).

## 2. Danh sách Thư viện chuẩn (Bắt buộc sử dụng)
### Backend (`/backend`):
- Core: `express`, `cors`, `dotenv`, `helmet`, `morgan`
- Database: `mysql2` (dùng Promise & Connection Pool)
- Auth & Security: `jsonwebtoken` (JWT), `bcryptjs` (mã hóa mật khẩu), `express-validator` hoặc `zod` (kiểm tra dữ liệu đầu vào)
- Upload & Email & AI: `multer` (upload file MP3/Video/Ảnh), `nodemailer` (gửi mail OTP/nhắc học), `@google/genai` hoặc `openai` (sinh câu hỏi TOEIC)
- DevDependencies: `nodemon`

### Frontend (`/frontend`):
- Core: `react`, `react-dom`, `react-router-dom`
- HTTP & State: `axios` (kèm Interceptors tự động gắn JWT Token)
- UI & Icons: `tailwindcss`, `lucide-react` (icons), `recharts` (vẽ biểu đồ tiến độ học tập mục 9.10), `react-hot-toast` (thông báo)

## 3. Coding Standards & Rules (BẮT BUỘC TUÂN THỦ)
- **Atomic Execution:** Mỗi lần chỉ thực thi đúng 1 phần tử công việc trong WBS. Tuyệt đối không gộp nhiều tính năng vào 1 lần sửa code.
- **Layered Architecture (Backend):** Tách biệt rõ ràng:
  `src/routes` -> `src/controllers` -> `src/services` -> `src/models` (chứa câu lệnh SQL) -> `src/middlewares` -> `src/config/db.js`.
- **Centralized Error Handling:** Mọi Controller phải chuyển lỗi qua `next(err)` về middleware xử lý lỗi tập trung (`errorHandler.js`), trả về đúng HTTP Status Code (`200`, `201`, `400`, `401`, `403`, `404`, `500`) và định dạng JSON thống nhất:
  `{ success: boolean, message: string, data?: any, errors?: any }`.
- **Database Safety:** Các thao tác thêm/sửa/xóa liên quan từ 2 bảng MySQL trở lên bắt buộc phải dùng `connection.beginTransaction()`, `commit()` và `rollback()`.