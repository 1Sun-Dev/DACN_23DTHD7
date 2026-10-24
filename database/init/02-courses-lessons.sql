-- =========================================================================
-- BỔ SUNG BẢNG CHO PHÂN HỆ 3.0 (KHÓA HỌC) & PHÂN HỆ 4.0 (BÀI GIẢNG)
-- =========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Bảng Chủ đề / Chương học trong khóa học (Topics / Units) - WBS 3.1.2
CREATE TABLE IF NOT EXISTS course_topics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(150) NOT NULL,
    order_index INT DEFAULT 1 NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_topics_course (course_id, order_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bảng Bài giảng đa phương tiện (Lessons) - WBS 4.1.2
CREATE TABLE IF NOT EXISTS lessons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    topic_id INT DEFAULT NULL,
    title VARCHAR(150) NOT NULL,
    content_html LONGTEXT DEFAULT NULL,         -- Nội dung ngữ pháp / bài học
    video_url VARCHAR(255) DEFAULT NULL,        -- Đường dẫn file Video bài giảng
    audio_url VARCHAR(255) DEFAULT NULL,        -- Đường dẫn file Audio luyện nghe
    attachment_url VARCHAR(255) DEFAULT NULL,   -- File tài liệu PDF đính kèm (WBS 4.8)
    transcript TEXT DEFAULT NULL,               -- Phụ đề song ngữ (WBS 4.3.5)
    duration_seconds INT DEFAULT 0 NOT NULL,
    order_index INT DEFAULT 1 NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (topic_id) REFERENCES course_topics(id) ON DELETE SET NULL,
    INDEX idx_lessons_course_topic (course_id, topic_id, order_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Bảng Ghi chú cá nhân của học viên trong bài giảng (Lesson Notes) - WBS 4.9 -> 4.11
CREATE TABLE IF NOT EXISTS lesson_notes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    lesson_id INT NOT NULL,
    video_timestamp_seconds INT DEFAULT 0 NOT NULL, -- Mốc giây trong video khi tạo ghi chú
    note_content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
    INDEX idx_notes_user_lesson (user_id, lesson_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;