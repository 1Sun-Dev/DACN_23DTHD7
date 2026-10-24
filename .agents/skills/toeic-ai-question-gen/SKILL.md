---
name: toeic-ai-question-gen
description: Sử dụng skill này khi xây dựng tính năng gọi AI sinh câu hỏi trắc nghiệm tiếng Anh chuẩn TOEIC (Part 5, 6, 7) hoặc chấm điểm tự động.
---

# Quy chuẩn Sinh câu hỏi TOEIC bằng AI

## Yêu cầu kỹ thuật:
1. Bắt buộc cấu hình **Structured Outputs (JSON Schema)** khi gọi LLM API.
2. Cấu trúc JSON trả về phải khớp chính xác với bảng `Questions` và `QuestionOptions`:
   - `question_text`: Nội dung câu hỏi tiếng Anh (ngữ cảnh thương mại, công sở).
   - `options`: Mảng 4 phần tử `[A, B, C, D]` có phương án nhiễu (distractors) cùng gốc từ hoặc bẫy ngữ pháp TOEIC.
   - `correct_option`: Đáp án đúng.
   - `explanation_vi`: Giải thích chi tiết ngữ pháp và dịch nghĩa bằng tiếng Việt.
3. Sử dụng Database Transaction khi lưu đồng thời câu hỏi vào bảng `Questions` và 4 đáp án vào bảng `QuestionOptions`.