import { useState } from 'react';

/**
 * <img> hiện `fallback` khi không có src hoặc ảnh tải lỗi (file đã mất trên server, link hỏng...)
 * thay vì để trình duyệt hiện biểu tượng ảnh vỡ + chữ alt.
 */
const ImageWithFallback = ({ src, fallback = null, alt = '', ...imgProps }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  if (!src || failedSrc === src) return fallback;
  return <img src={src} alt={alt} onError={() => setFailedSrc(src)} {...imgProps} />;
};

export default ImageWithFallback;
