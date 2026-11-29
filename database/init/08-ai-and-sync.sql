-- =========================================================================
-- TUẦN 1: MỞ RỘNG CSDL CHO AUTO-SYNC EXAM & AI QUESTION GENERATION (HUMAN-IN-THE-LOOP)
-- =========================================================================

SET NAMES utf8mb4;

-- -------------------------------------------------------------------------
-- 1. CẬP NHẬT BẢNG EXAMS (Hỗ trợ đồng bộ đề thi tự động & chống trùng lặp)
-- -------------------------------------------------------------------------
ALTER TABLE exams
    ADD COLUMN source_exam_id VARCHAR(100) NULL COMMENT 'ID định danh đề thi từ nguồn ngoài';

ALTER TABLE exams
    ADD COLUMN checksum_hash VARCHAR(64) NULL COMMENT 'SHA-256 checksum kiểm tra thay đổi nội dung đề thi';

ALTER TABLE exams
    ADD COLUMN source_url VARCHAR(500) NULL COMMENT 'URL nguồn tải đề thi';

ALTER TABLE exams
    ADD COLUMN is_auto_synced BOOLEAN DEFAULT FALSE NOT NULL COMMENT 'Đánh dấu đề thi được đồng bộ tự động';

ALTER TABLE exams
    ADD UNIQUE INDEX uk_exams_source_id (source_exam_id);

-- -------------------------------------------------------------------------
-- 2. CẬP NHẬT BẢNG QUESTIONS (Hỗ trợ phân loại CEFR, Topic & quy trình duyệt AI)
-- -------------------------------------------------------------------------
ALTER TABLE questions
    ADD COLUMN cefr_level ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2') DEFAULT NULL COMMENT 'Trình độ CEFR của câu hỏi';

ALTER TABLE questions
    ADD COLUMN topic VARCHAR(150) DEFAULT NULL COMMENT 'Chủ đề ngữ pháp / từ vựng';

ALTER TABLE questions
    ADD COLUMN ai_review_status ENUM('approved', 'pending', 'rejected') DEFAULT 'approved' NOT NULL COMMENT 'Trạng thái duyệt câu hỏi AI (Human-in-the-loop)';

ALTER TABLE questions
    ADD COLUMN raw_ai_json JSON NULL COMMENT 'Dữ liệu JSON gốc trả về từ LLM';

ALTER TABLE questions
    ADD INDEX idx_questions_ai_status (is_ai_generated, ai_review_status);

-- -------------------------------------------------------------------------
-- 3. TẠO BẢNG EXAM_SYNC_LOGS (Lưu lịch sử kiểm tra & tải đề thi tự động)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exam_sync_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_name VARCHAR(100) NOT NULL,
    checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status ENUM('NO_UPDATE', 'DOWNLOADED', 'FAILED') NOT NULL,
    new_exams_count INT DEFAULT 0 NOT NULL,
    latest_remote_id VARCHAR(100) DEFAULT NULL,
    error_message TEXT DEFAULT NULL,
    execution_time_ms INT DEFAULT 0 NOT NULL,
    INDEX idx_exam_sync_logs_checked_at (checked_at),
    INDEX idx_exam_sync_logs_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
