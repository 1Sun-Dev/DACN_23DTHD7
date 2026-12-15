-- =========================================================================
-- BẢN DỊCH TIẾNG VIỆT CHO ĐOẠN VĂN DÙNG CHUNG (Part 6/7)
-- Kế hoạch: docs/plans/exam-crawler-study4.md (Giai đoạn B)
-- =========================================================================

SET NAMES utf8mb4;

ALTER TABLE question_groups
    ADD COLUMN translation_vi MEDIUMTEXT NULL COMMENT 'Bản dịch tiếng Việt của đoạn văn (chỉ hiện khi xem lại kết quả)'
    AFTER transcript;
