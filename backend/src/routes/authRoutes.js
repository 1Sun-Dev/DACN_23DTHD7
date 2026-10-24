const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Đăng ký tài khoản mới (WBS 2.2)
router.post('/auth/register', authController.register);
router.post('/register', authController.register);

// Đăng nhập hệ thống (WBS 2.3)
router.post('/auth/login', authController.login);
router.post('/login', authController.login);

module.exports = router;
