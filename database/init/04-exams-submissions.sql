-- =========================================================================
-- BỔ SUNG BẢNG CHO PHÂN HỆ 7.0 (ĐỀ THI THỬ) & PHÂN HỆ 8.0 (BÀI NỘP)
-- =========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------------------
-- 1. BẢNG ĐỀ THI THỬ & KIỂM TRA TRÌNH ĐỘ (Exams) - WBS 7.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT DEFAULT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT DEFAULT NULL,
    exam_type ENUM('placement_test', 'mock_toeic', 'course_final') DEFAULT 'mock_toeic' NOT NULL,
    duration_minutes INT DEFAULT 60 NOT NULL,     -- Thời lượng làm bài (phút) (WBS 7.6.3)
    total_questions INT DEFAULT 20 NOT NULL,
    passing_score DECIMAL(5,2) DEFAULT 50.00 NOT NULL,
    is_published BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_exams_type (exam_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. BẢNG LIÊN KẾT CÂU HỎI TRONG ĐỀ THI (Exam Questions) - WBS 7.3.4
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exam_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    exam_id INT NOT NULL,
    question_id INT NOT NULL,
    order_index INT DEFAULT 1 NOT NULL,
    FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    UNIQUE KEY uk_exam_question (exam_id, question_id),
    INDEX idx_exam_q_order (exam_id, order_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 3. BẢNG LƯỢT LÀM BÀI THI CỦA HỌC VIÊN (Exam Attempts) - WBS 7.6, 7.7, 7.8
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exam_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    exam_id INT NOT NULL,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    submitted_at TIMESTAMP NULL DEFAULT NULL,
    score DECIMAL(5,2) DEFAULT 0.00 NOT NULL,
    correct_count INT DEFAULT 0 NOT NULL,
    total_questions INT DEFAULT 0 NOT NULL,
    recommended_level ENUM('A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'TOEIC', 'IELTS') DEFAULT NULL, -- Gợi ý trình độ (WBS 7.7.4)
    status ENUM('in_progress', 'submitted', 'timeout') DEFAULT 'in_progress' NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
    INDEX idx_attempts_user_exam (user_id, exam_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 4. BẢNG CHI TIẾT ĐÁP ÁN HỌC VIÊN ĐÃ CHỌN TRONG BÀI THI (Exam Attempt Answers)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exam_attempt_answers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    attempt_id INT NOT NULL,
    question_id INT NOT NULL,
    selected_answer VARCHAR(255) DEFAULT NULL,
    is_correct BOOLEAN DEFAULT FALSE NOT NULL,
    FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    UNIQUE KEY uk_attempt_question (attempt_id, question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 5. BẢNG BÀI NỘP WRITING & SPEAKING CỦA HỌC VIÊN (Submissions) - WBS 8.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    exercise_id INT NOT NULL,
    submission_type ENUM('writing', 'speaking') NOT NULL,
    writing_content LONGTEXT DEFAULT NULL,         -- Nội dung bài viết luận (WBS 8.3.3)
    word_count INT DEFAULT 0 NOT NULL,             -- Số lượng từ đếm tự động (WBS 8.3.4)
    speaking_audio_url VARCHAR(255) DEFAULT NULL,  -- File thu âm giọng nói (WBS 8.4.4)
    audio_duration_seconds INT DEFAULT 0 NOT NULL,
    status ENUM('submitted', 'graded', 'late') DEFAULT 'submitted' NOT NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
    INDEX idx_submissions_user (user_id),
    INDEX idx_submissions_exercise (exercise_id),
    INDEX idx_submissions_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;