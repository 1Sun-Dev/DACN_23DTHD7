-- =========================================================================
-- PHÂN QUYỀN GIẢNG DẠY THEO KHÓA HỌC
--  - course_teachers: giáo viên phụ trách khóa học
--      role 'owner'    = giáo viên tự tạo khóa học
--      role 'assigned' = Admin phân công
--  - vocabularies.created_by: người thêm từ (để biết ai được sửa từ trong kho chung)
-- Giáo viên chỉ sửa được khóa học / bài giảng / từ vựng của khóa mình phụ trách.
-- Chạy được nhiều lần. Trên DB đã có dữ liệu: npm run db:migrate-course-teachers
-- =========================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS course_teachers (
    course_id INT NOT NULL,
    teacher_id INT NOT NULL,
    role ENUM('owner', 'assigned') DEFAULT 'assigned' NOT NULL,
    assigned_by INT DEFAULT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (course_id, teacher_id),
    INDEX idx_course_teachers_teacher (teacher_id),
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS add_vocab_created_by_safely;
DELIMITER $$

CREATE PROCEDURE add_vocab_created_by_safely()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vocabularies' AND COLUMN_NAME = 'created_by'
    ) THEN
        ALTER TABLE vocabularies
            ADD COLUMN created_by INT NULL DEFAULT NULL AFTER image_url,
            ADD INDEX idx_vocab_course_word (course_id, word),
            ADD CONSTRAINT fk_vocab_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
END$$

DELIMITER ;

CALL add_vocab_created_by_safely();
DROP PROCEDURE IF EXISTS add_vocab_created_by_safely;
