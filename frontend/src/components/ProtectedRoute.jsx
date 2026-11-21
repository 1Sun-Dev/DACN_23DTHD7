import { Navigate, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

/**
 * Component bảo vệ các Route yêu cầu xác thực người dùng & phân quyền Role
 */
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { isAuthenticated, token, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !token) {
    // Chuyển hướng về trang đăng nhập và lưu lại đường dẫn trước đó
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Kiểm tra vai trò nếu route yêu cầu roles cụ thể
  if (allowedRoles && allowedRoles.length > 0 && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
