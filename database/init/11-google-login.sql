-- =========================================================================
-- ĐĂNG NHẬP / ĐĂNG KÝ BẰNG TÀI KHOẢN GOOGLE
-- users.google_id = "sub" trong ID token của Google (định danh cố định của tài khoản Google).
-- Chạy được nhiều lần (kiểm tra cột trước khi thêm).
-- =========================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS add_google_login_safely;
DELIMITER $$

CREATE PROCEDURE add_google_login_safely()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'google_id'
    ) THEN
        ALTER TABLE users
            ADD COLUMN google_id VARCHAR(64) NULL DEFAULT NULL COMMENT 'Google account id (sub)' AFTER email,
            ADD UNIQUE INDEX uk_users_google_id (google_id);
    END IF;
END$$

DELIMITER ;

CALL add_google_login_safely();
DROP PROCEDURE IF EXISTS add_google_login_safely;
