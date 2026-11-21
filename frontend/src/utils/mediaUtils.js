/**
 * Chuyển đổi đường dẫn file tương đối sang URL đầy đủ từ Backend
 * @param {string} mediaPath - Đường dẫn tương đối (ví dụ: /uploads/avatars/...)
 * @returns {string|null} URL tuyệt đối
 */
export const getFullMediaUrl = (mediaPath) => {
  if (!mediaPath || typeof mediaPath !== 'string') return null;
  if (mediaPath.startsWith('http://') || mediaPath.startsWith('https://') || mediaPath.startsWith('data:')) {
    return mediaPath;
  }
  const backendBase =
    import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, '') ||
    import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') ||
    'http://localhost:5000';
  const cleanPath = mediaPath.startsWith('/') ? mediaPath : `/${mediaPath}`;
  return `${backendBase}${cleanPath}`;
};

export default getFullMediaUrl;
