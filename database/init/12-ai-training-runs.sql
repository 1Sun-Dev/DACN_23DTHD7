-- =========================================================================
-- LỊCH SỬ HUẤN LUYỆN AI (web <-> Kaggle)
-- Mỗi dòng là 1 lượt train: web tạo run + token riêng -> notebook Kaggle dùng token
-- để lấy dữ liệu (GET /api/ai-training/runs/:id/dataset) và báo kết quả về
-- (PATCH /api/ai-training/runs/:id/status). Token chỉ lưu dạng SHA-256.
-- Chạy được nhiều lần.
-- =========================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS ai_training_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    status ENUM('queued', 'running', 'succeeded', 'failed') NOT NULL DEFAULT 'queued',
    trigger_mode ENUM('kaggle', 'manual') NOT NULL DEFAULT 'kaggle',
    token_hash CHAR(64) NOT NULL,
    token_expires_at DATETIME NOT NULL,
    created_by INT NULL,
    kaggle_kernel VARCHAR(255) NULL,
    kaggle_version INT NULL,
    kaggle_url VARCHAR(500) NULL,
    dataset_count INT NULL,
    stage VARCHAR(100) NULL,
    message TEXT NULL,
    metrics JSON NULL,
    model_url VARCHAR(500) NULL,
    installed_at DATETIME NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at DATETIME NULL,
    finished_at DATETIME NULL,
    UNIQUE INDEX uk_ai_training_token (token_hash),
    INDEX idx_ai_training_status (status),
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
