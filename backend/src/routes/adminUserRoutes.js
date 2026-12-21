const express = require('express');
const router = express.Router();
const adminUserController = require('../controllers/adminUserController');
const { verifyToken, authorizeRoles } = require('../middlewares/authMiddleware');

// Quản trị tài khoản – chỉ Admin
router.use(verifyToken, authorizeRoles('Admin'));

router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) {
    return res.status(400).json({ success: false, message: 'ID tài khoản không hợp lệ' });
  }
  return next();
});

router.get('/', adminUserController.listUsers);
router.get('/:id', adminUserController.getUser);
router.patch('/:id/role', adminUserController.changeRole);
router.patch('/:id/status', adminUserController.setStatus);

module.exports = router;
