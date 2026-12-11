-- =========================================================================
-- THU THẬP & ĐỒNG BỘ ĐỀ THI TOEIC (CRAWLER STUDY4) – HỖ TRỢ ĐỦ 7 PART
-- Kế hoạch: docs/plans/exam-crawler-study4.md (mục 4)
-- =========================================================================

SET NAMES utf8mb4;

-- -------------------------------------------------------------------------
-- 1. BẢNG NHÓM CÂU HỎI (đoạn văn / audio / ảnh dùng chung – Part 3, 4, 6, 7)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS question_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    toeic_part ENUM('Part1', 'Part2', 'Part3', 'Part4', 'Part5', 'Part6', 'Part7', 'General') DEFAULT 'General' NOT NULL,
    passage_html MEDIUMTEXT DEFAULT NULL COMMENT 'Đoạn văn Part 6/7 (HTML đã lọc an toàn)',
    audio_url VARCHAR(500) DEFAULT NULL COMMENT 'Audio dùng chung cho nhóm (Part 3/4)',
    image_urls JSON DEFAULT NULL COMMENT 'Mảng URL ảnh (bảng biểu, đoạn văn dạng ảnh)',
    transcript MEDIUMTEXT DEFAULT NULL COMMENT 'Transcript audio của nhóm',
    source_ref VARCHAR(100) DEFAULT NULL COMMENT 'Mã nhóm bên nguồn (debug)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    INDEX idx_question_groups_part (toeic_part)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. MỞ RỘNG BẢNG QUESTIONS
-- -------------------------------------------------------------------------
ALTER TABLE questions
    ADD COLUMN group_id INT NULL COMMENT 'Nhóm câu hỏi dùng chung đoạn văn/audio',
    ADD COLUMN question_number SMALLINT NULL COMMENT 'Số câu gốc trong đề TOEIC (1-200)',
    ADD COLUMN transcript TEXT NULL COMMENT 'Transcript riêng của câu (Part 1/2)',
    ADD COLUMN origin ENUM('manual', 'ai', 'crawler') DEFAULT 'manual' NOT NULL COMMENT 'Nguồn tạo câu hỏi',
    MODIFY COLUMN audio_url VARCHAR(500) DEFAULT NULL,
    MODIFY COLUMN image_url VARCHAR(500) DEFAULT NULL,
    ADD CONSTRAINT fk_questions_group FOREIGN KEY (group_id) REFERENCES question_groups(id) ON DELETE SET NULL,
    ADD INDEX idx_questions_origin (origin);

-- Gán nguồn cho dữ liệu cũ
UPDATE questions SET origin = 'ai' WHERE is_ai_generated = 1;

UPDATE questions q
JOIN exam_questions eq ON eq.question_id = q.id
JOIN exams e ON e.id = eq.exam_id
SET q.origin = 'crawler'
WHERE e.is_auto_synced = 1 AND q.is_ai_generated = 0;

-- -------------------------------------------------------------------------
-- 3. MỞ RỘNG BẢNG EXAMS (đánh dấu nguồn thay đổi nội dung – CHANGED)
-- -------------------------------------------------------------------------
ALTER TABLE exams
    ADD COLUMN audio_url VARCHAR(500) NULL COMMENT 'Audio Listening dùng chung cả đề (nếu nguồn dùng 1 file)',
    ADD COLUMN source_checksum_changed_at TIMESTAMP NULL DEFAULT NULL COMMENT 'Thời điểm phát hiện nguồn đổi nội dung',
    ADD COLUMN source_remote_checksum VARCHAR(64) NULL COMMENT 'Checksum mới của nguồn khi phát hiện thay đổi';

-- -------------------------------------------------------------------------
-- 4. MỞ RỘNG BẢNG EXAM_SYNC_LOGS (log chi tiết theo lượt)
-- -------------------------------------------------------------------------
ALTER TABLE exam_sync_logs
    MODIFY COLUMN status ENUM('NO_UPDATE', 'DOWNLOADED', 'PARTIAL', 'CHANGED', 'FAILED') NOT NULL,
    ADD COLUMN trigger_type ENUM('feed', 'upload', 'cli') DEFAULT 'feed' NOT NULL COMMENT 'Nguồn kích hoạt',
    ADD COLUMN triggered_by INT NULL COMMENT 'Người kích hoạt',
    ADD COLUMN failed_items_count INT DEFAULT 0 NOT NULL COMMENT 'Số câu/đề bị loại khi kiểm định',
    ADD COLUMN details JSON NULL COMMENT 'Kết quả từng đề + lý do câu bị loại',
    ADD CONSTRAINT fk_exam_sync_logs_user FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL;
