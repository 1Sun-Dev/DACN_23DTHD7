-- =========================================================================
-- BỔ SUNG BẢNG CHO PHÂN HỆ 5.0 (TỪ VỰNG FLASHCARD) & PHÂN HỆ 6.0 (BÀI TẬP)
-- =========================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------------------
-- 1. BẢNG TỪ VỰNG TIẾNG ANH (Vocabularies) - WBS 5.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vocabularies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT DEFAULT NULL,
    topic_id INT DEFAULT NULL,
    word VARCHAR(100) NOT NULL,                 -- Từ tiếng Anh
    part_of_speech VARCHAR(30) DEFAULT NULL,    -- Loại từ (n, v, adj, adv...)
    ipa VARCHAR(100) DEFAULT NULL,              -- Phiên âm chuẩn IPA (vd: /əˈbɪl.ə.ti/)
    meaning_vi VARCHAR(255) NOT NULL,           -- Nghĩa tiếng Việt
    example_en TEXT DEFAULT NULL,               -- Câu ví dụ tiếng Anh
    example_vi TEXT DEFAULT NULL,               -- Dịch nghĩa câu ví dụ
    audio_url VARCHAR(255) DEFAULT NULL,        -- File âm thanh phát âm
    image_url VARCHAR(255) DEFAULT NULL,        -- Hình ảnh minh họa từ vựng
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    FOREIGN KEY (topic_id) REFERENCES course_topics(id) ON DELETE SET NULL,
    INDEX idx_vocab_topic (topic_id),
    INDEX idx_vocab_word (word)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 2. BẢNG TRẠNG THÁI GHI NHỚ TỪ VỰNG CỦA HỌC VIÊN (User Vocab Status) - WBS 5.9
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_vocab_status (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    vocabulary_id INT NOT NULL,
    status ENUM('mastered', 'need_review') DEFAULT 'need_review' NOT NULL, -- Đã thuộc / Cần ôn tập
    last_reviewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (vocabulary_id) REFERENCES vocabularies(id) ON DELETE CASCADE,
    UNIQUE KEY uk_user_vocab (user_id, vocabulary_id),
    INDEX idx_user_vocab_filter (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 3. BẢNG BÀI TẬP KỸ NĂNG (Exercises) - WBS 6.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exercises (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lesson_id INT DEFAULT NULL,
    course_id INT DEFAULT NULL,
    title VARCHAR(150) NOT NULL,
    description TEXT DEFAULT NULL,
    skill_type ENUM('Reading', 'Listening', 'Grammar', 'Vocabulary', 'Dictation', 'Writing', 'Speaking') DEFAULT 'Grammar' NOT NULL,
    allowed_file_types VARCHAR(100) DEFAULT NULL, -- Định dạng file cho phép nộp (WBS 6.3.4: pdf,docx,mp3,wav)
    audio_url VARCHAR(255) DEFAULT NULL,          -- File nghe cho bài tập Listening/Dictation (WBS 6.3.5)
    dictation_transcript TEXT DEFAULT NULL,       -- Đáp án gốc cho bài tập nghe chép chính tả (WBS 6.8)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_exercises_lesson (lesson_id),
    INDEX idx_exercises_skill (skill_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 4. BẢNG NGÂN HÀNG CÂU HỎI (Questions) - WBS 6.1.2 & 6.4
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    exercise_id INT DEFAULT NULL,
    question_text TEXT NOT NULL,                  -- Nội dung câu hỏi / Đoạn văn
    question_type ENUM('multiple_choice', 'fill_in_blank', 'dictation') DEFAULT 'multiple_choice' NOT NULL,
    toeic_part ENUM('Part1', 'Part2', 'Part3', 'Part4', 'Part5', 'Part6', 'Part7', 'General') DEFAULT 'General' NOT NULL,
    audio_url VARCHAR(255) DEFAULT NULL,
    image_url VARCHAR(255) DEFAULT NULL,
    correct_answer VARCHAR(255) NOT NULL,         -- Đáp án đúng ('A', 'B', 'C', 'D' hoặc từ cần điền)
    explanation_vi TEXT DEFAULT NULL,             -- Giải thích ngữ pháp chi tiết bằng tiếng Việt
    is_ai_generated BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
    INDEX idx_questions_exercise (exercise_id),
    INDEX idx_questions_toeic (toeic_part)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------
-- 5. BẢNG CÁC LỰA CHỌN ĐÁP ÁN TRẮC NGHIỆM (Question Options) - WBS 6.1.2
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS question_options (
    id INT AUTO_INCREMENT PRIMARY KEY,
    question_id INT NOT NULL,
    option_label CHAR(1) NOT NULL,                -- 'A', 'B', 'C', 'D'
    option_text TEXT NOT NULL,                    -- Nội dung phương án lựa chọn
    is_correct BOOLEAN DEFAULT FALSE NOT NULL,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    INDEX idx_options_question (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;