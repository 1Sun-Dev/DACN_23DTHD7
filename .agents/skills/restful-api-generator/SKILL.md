---
name: restful-api-generator
description: Sử dụng skill này khi tạo mới hoặc chỉnh sửa RESTful API endpoint, Controller, Service, Middleware xác thực JWT hoặc phân quyền Role.
---

# Quy chuẩn Phát triển RESTful API

## Quy trình 4 bước:
1. **Validation:** Kiểm tra dữ liệu đầu vào (`req.body`, `req.params`, `req.query`). Trả về HTTP `400 Bad Request` nếu thiếu hoặc sai định dạng.
2. **Authentication & Authorization:**
   - Gắn middleware `verifyToken` (JWT) cho các route yêu cầu đăng nhập.
   - Gắn middleware `authorizeRoles('Admin', 'Teacher', 'Learner')` đúng theo phân quyền nghiệp vụ.
3. **Business Logic & HTTP Status Codes chuẩn:**
   - `200 OK`: Lấy dữ liệu, cập nhật hoặc xóa thành công.
   - `201 Created`: Tạo mới bản ghi thành công (Đăng ký, Tạo khóa học, Nộp bài).
   - `401 Unauthorized`: Chưa đăng nhập hoặc Token hết hạn/sai chữ ký.
   - `403 Forbidden`: Đã đăng nhập nhưng không đủ quyền (ví dụ Học viên cố gọi API xóa khóa học).
   - `404 Not Found`: Không tìm thấy ID bài giảng/từ vựng/bài nộp.
4. **Chuyển lỗi:** Mọi khối `try/catch` phải gọi `next(error)` để đẩy về Express Error-Handling Middleware.