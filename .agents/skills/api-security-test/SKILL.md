---
name: api-security-test
description: Sử dụng skill này khi người dùng yêu cầu kiểm thử (test) một chức năng, kiểm thử CSDL hoặc kiểm tra lỗi API vừa code xong.
---

# Quy trình Kiểm thử tự động trong Antigravity

## Các bước thực hiện:
1. Tự động viết kịch bản kiểm thử (Unit/Integration Test hoặc script test API) bao phủ 3 trường hợp:
   - ✅ **Happy Path:** Dữ liệu hợp lệ, trả về đúng mã 200/201.
   - ❌ **Validation/Auth Error:** Thiếu trường bắt buộc (400), không có JWT Token (401), sai quyền (403).
   - ⚠️ **Edge Case:** ID không tồn tại (404), trùng lặp email/dữ liệu (409), file upload quá dung lượng.
2. Chạy test trực tiếp trên Terminal của Antigravity.
3. Nếu test đỏ (Fail), tự động đọc log lỗi, sửa code và chạy lại cho đến khi xanh 100% (Pass).S