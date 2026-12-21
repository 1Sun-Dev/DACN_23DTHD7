const express = require('express');
const router = express.Router();
const adminDashboardService = require('../services/adminDashboardService');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// GET /api/admin/dashboard – số liệu trang làm việc (Admin + Giáo viên, nội dung theo vai trò)
router.get('/', verifyToken, authorizeRoles('Admin', 'Teacher'), async (req, res, next) => {
  try {
    res.json({ success: true, data: await adminDashboardService.getDashboard(req.user.role) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
