const express = require('express');
const router = express.Router();
const aiQuestionController = require('../controllers/aiQuestionController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// Bảo vệ toàn bộ endpoint AI Questions cho Admin & Teacher
router.use(verifyToken, authorizeRoles('Admin', 'Teacher'));

// 1. Kiểm tra trạng thái Ollama & model english-qg
router.get('/health', aiQuestionController.checkHealth);

// 2. Sinh câu hỏi mới bằng AI và lưu vào DB ở trạng thái pending
router.post('/generate', aiQuestionController.generateQuestions);

// 3. Lấy danh sách câu hỏi AI theo trạng thái (?status=pending&page=1&limit=20)
router.get('/', aiQuestionController.getAiQuestions);

// 4. Duyệt (approved) hoặc từ chối (rejected) câu hỏi AI kèm chỉnh sửa (nếu có)
router.patch('/:id/review', aiQuestionController.reviewAiQuestion);

module.exports = router;
