/** Bật nút Google khi đã cấu hình VITE_GOOGLE_CLIENT_ID */
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const isGoogleSignInEnabled = Boolean(GOOGLE_CLIENT_ID);
/** Khi chạy dev mà chưa cấu hình: vẫn hiện nút mờ kèm hướng dẫn để dễ nhận ra */
export const showGoogleSignIn = isGoogleSignInEnabled || import.meta.env.DEV;
