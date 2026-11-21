-- =========================================================================
-- BỔ SUNG CỘT CHO TRANG HỒ SƠ CÁ NHÂN (PROFILE) - WBS 2.5, 2.8, 2.11
-- =========================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS add_profile_columns_safely;
DELIMITER $$

CREATE PROCEDURE add_profile_columns_safely()
BEGIN
    -- 1. Thêm full_name vào bảng users nếu chưa có
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'full_name'
    ) THEN
        ALTER TABLE users ADD COLUMN full_name VARCHAR(120) DEFAULT NULL AFTER username;
    END IF;

    -- 2. Thêm phone vào bảng users nếu chưa có
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'phone'
    ) THEN
        ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL AFTER email;
    END IF;

    -- 3. Thêm avatar_url vào bảng users nếu chưa có
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'
    ) THEN
        ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255) DEFAULT NULL AFTER phone;
    END IF;

    -- 4. Đảm bảo bảng learner_profiles có đầy đủ các cột mục tiêu & tiến độ học tập
    IF EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'learner_profiles'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'learner_profiles' AND COLUMN_NAME = 'daily_goal_minutes'
        ) THEN
            ALTER TABLE learner_profiles ADD COLUMN daily_goal_minutes INT DEFAULT 30 NOT NULL;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'learner_profiles' AND COLUMN_NAME = 'current_streak'
        ) THEN
            ALTER TABLE learner_profiles ADD COLUMN current_streak INT DEFAULT 0 NOT NULL;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'learner_profiles' AND COLUMN_NAME = 'current_level'
        ) THEN
            ALTER TABLE learner_profiles ADD COLUMN current_level ENUM('A1','A2','B1','B2','C1','C2','TOEIC','IELTS') DEFAULT 'A1' NOT NULL;
        END IF;
    END IF;
END$$

DELIMITER ;

CALL add_profile_columns_safely();
DROP PROCEDURE IF EXISTS add_profile_columns_safely;