import axios from 'axios';
import toast from 'react-hot-toast';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Khởi tạo Axios Instance với baseURL từ biến môi trường
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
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

/**
 * Backend trên Render gói free ngủ khi không có truy cập và mất ~30-60 giây để thức dậy (hoặc đang deploy lại).
 * Lúc đó trình duyệt chỉ thấy "Network Error" / 502-504. Thay vì báo lỗi ngay: chờ /health trả lời rồi gửi lại
 * request đúng 1 lần. Nhiều request cùng lúc dùng chung 1 lần chờ.
 */
const WAKE_TIMEOUT_MS = 90000;
const WAKE_POLL_MS = 3000;
let wakePromise = null;

const isServerUnavailable = (error) =>
  !error.response || [502, 503, 504].includes(error.response.status);

const waitForServer = () => {
  if (!wakePromise) {
    const toastId = toast.loading('Máy chủ đang khởi động, vui lòng chờ trong giây lát…', { id: 'server-wake' });
    wakePromise = (async () => {
      const deadline = Date.now() + WAKE_TIMEOUT_MS;
      while (Date.now() < deadline) {
        try {
          const res = await fetch(`${BASE_URL}/health`, { cache: 'no-store' });
          if (res.ok) return true;
        } catch {
          // chưa thức, thử lại
        }
        await new Promise((r) => setTimeout(r, WAKE_POLL_MS));
      }
      return false;
    })().finally(() => {
      toast.dismiss(toastId);
      wakePromise = null;
    });
  }
  return wakePromise;
};

// Response Interceptor: Xử lý dữ liệu trả về và bắt lỗi tập trung
api.interceptors.response.use(
  (response) => {
    return response.data;
  },
  async (error) => {
    const config = error.config;
    if (config && !config._wakeRetried && isServerUnavailable(error) && error.code !== 'ERR_CANCELED') {
      config._wakeRetried = true;
      if (await waitForServer()) {
        return api(config);
      }
      return Promise.reject({
        status: undefined,
        message: 'Không kết nối được máy chủ. Kiểm tra mạng hoặc thử lại sau ít phút.',
        errors: null,
        data: null,
      });
    }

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
