---
name: db-schema-migration
description: Sử dụng skill này khi người dùng yêu cầu thiết kế bảng CSDL, viết SQL migration, tạo Model/Entity hoặc đánh Index cho hệ thống học tiếng Anh.
---

# Quy chuẩn Thiết kế CSDL & Migration

## Checklist thực thi:
1. Kiểm tra khóa chính (Primary Key), khóa ngoại (Foreign Key) và ràng buộc `ON DELETE` hợp lý.
2. Bắt buộc thêm các trường audit: `created_at`, `updated_at`, và `is_deleted` (nếu cần xóa mềm cho Khóa học/Bài giảng).
3. Đánh **Database Index** cho các cột thường xuyên tìm kiếm/lọc:
   - Bảng `Users`: Index cột `email`.
   - Bảng `Vocabularies`: Index cột `topic_id`, `word`.
   - Bảng `Courses`: Index cột `level_id`.
   - Bảng `Submissions` & `Grades`: Index cột `user_id`, `exercise_id`.
4. Xuất ra sơ đồ các trường dữ liệu trong Artifact trước khi tạo file migration.