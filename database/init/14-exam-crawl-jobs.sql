-- =========================================================================
-- ĐỒNG BỘ ĐỀ STUDY4 TỰ ĐỘNG QUA STUDY4 WORKER (docs/plans/study4-auto-sync-api.md)
--  - exam_crawl_jobs : mỗi lượt lấy đề (bấm tay / lịch / webhook)
--  - exam_crawl_items: từng đề trong lượt
--  - exam_sync_logs.trigger_type thêm 'crawler'
-- Chạy được nhiều lần. Trên DB đã có dữ liệu: npm run db:migrate-exam-crawler
-- =========================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS exam_crawl_jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    status ENUM('queued', 'running', 'succeeded', 'partial', 'failed', 'blocked', 'cancelled') DEFAULT 'queued' NOT NULL,
    trigger_type ENUM('manual', 'schedule', 'webhook') DEFAULT 'manual' NOT NULL,
    requested_by INT DEFAULT NULL,
    params JSON DEFAULT NULL,
    worker_job_id VARCHAR(64) DEFAULT NULL,
    total INT DEFAULT 0 NOT NULL,
    done_count INT DEFAULT 0 NOT NULL,
    failed_count INT DEFAULT 0 NOT NULL,
    error VARCHAR(500) DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    started_at TIMESTAMP NULL DEFAULT NULL,
    finished_at TIMESTAMP NULL DEFAULT NULL,
    INDEX idx_crawl_jobs_status (status),
    FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exam_crawl_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id INT NOT NULL,
    source_exam_id VARCHAR(100) NOT NULL,
    title VARCHAR(200) DEFAULT NULL,
    status ENUM('queued', 'running', 'imported', 'no_update', 'changed', 'failed', 'cancelled') DEFAULT 'queued' NOT NULL,
    stage VARCHAR(40) DEFAULT NULL,
    exam_id INT DEFAULT NULL,
    sync_log_id INT DEFAULT NULL,
    valid_questions INT DEFAULT NULL,
    total_questions INT DEFAULT NULL,
    media_mirrored INT DEFAULT NULL,
    error VARCHAR(500) DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    UNIQUE KEY uk_crawl_item (job_id, source_exam_id),
    FOREIGN KEY (job_id) REFERENCES exam_crawl_jobs(id) ON DELETE CASCADE,
    FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE exam_sync_logs
    MODIFY COLUMN trigger_type ENUM('feed', 'upload', 'cli', 'crawler') DEFAULT 'feed' NOT NULL COMMENT 'Nguồn kích hoạt';
