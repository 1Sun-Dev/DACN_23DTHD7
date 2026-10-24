-- =========================================================================
-- BỔ SUNG BẢNG CHO PHÂN HỆ 9.0 (ĐIỂM & CHỨNG NHẬN), 10.0 (THẢO LUẬN), 11.0 (THÔNG BÁO)
-- =========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------------------
-- 1. BẢNG CHẤM ĐIỂM VÀ NHẬN XÉT BÀI NỘP (Submission Grades) - WBS 9.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS submission_grades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    submission_id INT NOT NULL UNIQUE,
    grader_id INT NOT NULL,                       -- ID của Giảng viên chấm bài
    grammar_score DECIMAL(5,2) DEFAULT 0.00 NOT NULL,
    vocabulary_score DECIMAL(5,2) DEFAULT 0.00 NOT NULL,
    fluency_coherence_score DECIMAL(5,2) DEFAULT 0.00 NOT NULL,
    total_score DECIMAL(5,2) DEFAULT 0.00 NOT NULL,
    teacher_feedback TEXT DEFAULT NULL,           -- Nhận xét sửa bài của giảng viên (WBS 9.4.4)
    graded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
    FOREIGN KEY (grader_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_grades_submission (submission_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. BẢNG CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC (Certificates) - WBS 9.11
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certificates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    certificate_code VARCHAR(50) NOT NULL UNIQUE, -- Mã chứng nhận duy nhất
    user_id INT NOT NULL,
    course_id INT NOT NULL,
    average_score DECIMAL(5,2) NOT NULL,
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    UNIQUE KEY uk_user_course_cert (user_id, course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 3. BẢNG THẢO LUẬN VÀ HỎI ĐÁP BÀI HỌC (Lesson Discussions) - WBS 10.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lesson_discussions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lesson_id INT NOT NULL,
    user_id INT NOT NULL,
    parent_id INT DEFAULT NULL,                   -- NULL nếu là bình luận gốc, có giá trị nếu là câu trả lời (WBS 10.5)
    content TEXT NOT NULL,
    attachment_image_url VARCHAR(255) DEFAULT NULL, -- Hình ảnh đính kèm trong bình luận (WBS 10.4)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES lesson_discussions(id) ON DELETE CASCADE,
    INDEX idx_discussions_lesson (lesson_id),
    INDEX idx_discussions_parent (parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 4. BẢNG THÔNG BÁO HỆ THỐNG (Notifications) - WBS 11.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sender_id INT DEFAULT NULL,
    course_id INT DEFAULT NULL,                   -- NULL nếu gửi toàn hệ thống
    title VARCHAR(150) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_notifications_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 5. BẢNG TRẠNG THÁI ĐỌC THÔNG BÁO CỦA NGƯỜI DÙNG (User Notifications)
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    notification_id INT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE NOT NULL,
    read_at TIMESTAMP NULL DEFAULT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
    UNIQUE KEY uk_user_notif (user_id, notification_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 6. BẢNG LỊCH NHẮC NHỞ HỌC TẬP HÀNG NGÀY (Study Reminders) - WBS 11.7
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS study_reminders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    reminder_time TIME NOT NULL DEFAULT '20:00:00', -- Giờ hẹn nhắc học mỗi ngày
    is_enabled BOOLEAN DEFAULT TRUE NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;