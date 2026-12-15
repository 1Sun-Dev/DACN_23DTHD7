import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID as CLIENT_ID } from '../utils/googleSignIn';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

let gisPromise = null;
/** Nạp script Google Identity Services một lần cho cả ứng dụng */
const loadGis = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisPromise = null;
        reject(new Error('Không tải được Google Sign-In'));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
};

/**
 * Nút "Đăng nhập với Google" (Google Identity Services).
 * Khi người dùng chọn tài khoản, gọi onCredential(idToken) để gửi lên backend /api/auth/google.
 * @param {{ onCredential: (credential: string) => void, text?: 'signin_with'|'signup_with'|'continue_with', disabled?: boolean }} props
 */
const GoogleSignInButton = ({ onCredential, text = 'signin_with', disabled = false }) => {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let cancelled = false;

    loadGis()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response) => {
            if (response?.credential) callbackRef.current?.(response.credential);
          },
          ux_mode: 'popup',
          context: text === 'signup_with' ? 'signup' : 'signin'
        });
        containerRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          logo_alignment: 'center',
          width: Math.min(containerRef.current.offsetWidth || 320, 400),
          locale: 'vi'
        });
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!CLIENT_ID) {
    if (!import.meta.env.DEV) return null;
    return (
      <div className="space-y-1.5">
        <button
          type="button"
          disabled
          className="w-full h-11 rounded-full border border-slate-300 bg-white text-sm font-medium text-slate-500 opacity-60 cursor-not-allowed"
        >
          G · Đăng nhập bằng Google
        </button>
        <p className="text-center text-[11px] text-amber-700">
          Chưa cấu hình: thêm VITE_GOOGLE_CLIENT_ID vào frontend/.env và GOOGLE_CLIENT_ID vào backend/.env, rồi chạy lại.
        </p>
      </div>
    );
  }

  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
      <div ref={containerRef} className="flex justify-center min-h-[44px]" />
      {loadError && <p className="mt-2 text-center text-xs text-rose-600">{loadError}</p>}
    </div>
  );
};

export default GoogleSignInButton;
