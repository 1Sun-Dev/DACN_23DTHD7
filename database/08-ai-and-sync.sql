SET NAMES utf8mb4;

-- =========================================================================
-- 1. MỞ RỘNG BẢNG `exams` ĐỂ PHỤC VỤ CHECK UPDATE & CHỐNG TẢI TRÙNG LẶP
-- =========================================================================
ALTER TABLE exams
ADD COLUMN source_exam_id VARCHAR(100) NULL COMMENT 'Mã định danh đề thi từ trang nguồn (VD: ets-2026-test-1)',
ADD COLUMN checksum_hash VARCHAR(64) NULL COMMENT 'Mã băm SHA-256 nội dung đề để phát hiện cập nhật mới',
ADD COLUMN source_url VARCHAR(500) NULL COMMENT 'URL gốc nơi tải đề',
ADD COLUMN is_auto_synced BOOLEAN DEFAULT FALSE NOT NULL COMMENT 'Đánh dấu đề được hệ thống tự động tải về',
ADD UNIQUE INDEX uk_exams_source_id (source_exam_id);

-- =========================================================================
-- 2. MỞ RỘNG BẢNG `questions` ĐỂ HỖ TRỢ DUYỆT CÂU HỎI AI (HUMAN-IN-THE-LOOP)
-- =========================================================================
ALTER TABLE questions
ADD COLUMN cefr_level ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2') DEFAULT NULL COMMENT 'Trình độ câu hỏi',
ADD COLUMN topic VARCHAR(150) DEFAULT NULL COMMENT 'Chủ đề ngữ pháp/từ vựng',
ADD COLUMN ai_review_status ENUM('approved', 'pending', 'rejected') DEFAULT 'approved' NOT NULL COMMENT 'Câu hỏi cũ mặc định approved; câu hỏi AI sinh ra mặc định pending chờ duyệt',
ADD COLUMN raw_ai_json JSON NULL COMMENT 'Lưu nguyên bản JSON do Qwen-2.5 sinh ra để đối chiếu',
ADD INDEX idx_questions_ai_status (is_ai_generated, ai_review_status);

-- =========================================================================
-- 3. TẠO BẢNG LƯU LỊCH SỬ KIỂM TRA & TẢI ĐỀ TỰ ĐỘNG (`exam_sync_logs`)
-- =========================================================================
CREATE TABLE IF NOT EXISTS exam_sync_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_name VARCHAR(100) NOT NULL COMMENT 'Tên nguồn dữ liệu đề thi',
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL COMMENT 'Thời điểm Cronjob kiểm tra',
    status ENUM('NO_UPDATE', 'DOWNLOADED', 'FAILED') NOT NULL COMMENT 'Kết quả kiểm tra',
    new_exams_count INT DEFAULT 0 NOT NULL COMMENT 'Số đề mới tải thành công',
    latest_remote_id VARCHAR(100) NULL COMMENT 'Mã đề mới nhất phát hiện ở nguồn',
    error_message TEXT NULL COMMENT 'Thông báo lỗi chi tiết nếu FAILED',
    execution_time_ms INT DEFAULT 0 NOT NULL COMMENT 'Thời gian chạy tiến trình (ms)',
    INDEX idx_sync_logs_checked_at (checked_at),
    INDEX idx_sync_logs_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;