import { useState, useEffect } from 'react';
import api from '../services/api';
import { AuthContext } from './authContextInstance';

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('user');
    try {
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  // Đồng bộ trạng thái khi localStorage thay đổi giữa các tab
  useEffect(() => {
    const handleStorageChange = () => {
      const currentToken = localStorage.getItem('token');
      const currentUser = localStorage.getItem('user');
      setToken(currentToken || null);
      try {
        setUser(currentUser ? JSON.parse(currentUser) : null);
      } catch {
        setUser(null);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  /**
   * Đăng nhập người dùng
   * @param {string} email
   * @param {string} password
   */
  const login = async (email, password) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password });
      
      const responseData = response.data || response;
      const loggedUser = responseData.user;
      const jwtToken = responseData.token;

      if (jwtToken && loggedUser) {
        setToken(jwtToken);
        setUser(loggedUser);
        localStorage.setItem('token', jwtToken);
        localStorage.setItem('user', JSON.stringify(loggedUser));
      }

      return response;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Đăng nhập / đăng ký bằng Google
   * @param {string} credential - ID token từ Google Identity Services
   */
  const loginWithGoogle = async (credential) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/google', { credential });
      const responseData = response.data || response;
      if (responseData.token && responseData.user) {
        setToken(responseData.token);
        setUser(responseData.user);
        localStorage.setItem('token', responseData.token);
        localStorage.setItem('user', JSON.stringify(responseData.user));
      }
      return response;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Đăng ký người dùng mới
   * @param {Object} userData - { username, email, password, role }
   */
  const register = async (userData) => {
    setLoading(true);
    try {
      const response = await api.post('/auth/register', userData);
      return response;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Đăng xuất người dùng
   */
  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  /**
   * Cập nhật tức thì thông tin người dùng trong state và localStorage
   * @param {Object} updatedFields - Các trường cần cập nhật (username, full_name, avatar_url,...)
   */
  const updateUser = (updatedFields) => {
    setUser((prev) => {
      const updated = { ...prev, ...updatedFields };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  };

  const value = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    loading,
    login,
    loginWithGoogle,
    register,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
