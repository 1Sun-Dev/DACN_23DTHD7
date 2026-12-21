import axios from 'axios';

// Khởi tạo Axios Instance với baseURL từ biến môi trường
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Tự động đính kèm JWT Token vào Header Authorization của mọi request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Xử lý dữ liệu trả về và bắt lỗi tập trung
api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    // Xử lý khi Token hết hạn / chưa xác thực (401) hoặc tài khoản vừa bị Admin khóa
    if (
      error.response &&
      (error.response.status === 401 || error.response.data?.code === 'ACCOUNT_LOCKED')
    ) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('storage'));
    }

    const customError = {
      status: error.response?.status,
      message: error.response?.data?.message || error.message || 'Lỗi kết nối máy chủ',
      errors: error.response?.data?.errors || null,
      data: error.response?.data,
    };

    return Promise.reject(customError);
  }
);

export default api;
export { api };
