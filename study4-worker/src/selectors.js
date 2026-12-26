/**
 * Mọi chỗ phụ thuộc giao diện study4 gom ở đây. Khi study4 đổi giao diện, chỉ sửa file này.
 *
 * Luồng đã xác nhận từ HTML công khai (26/12/2026):
 *  - Trang đề:      /tests/<id>/<slug>/   có form GET /tests/<id>/start/ (làm full test)
 *  - Trang kết quả: /tests/<id>/<slug>/results/<resultId>/
 *  - Đáp án chi tiết: <trang kết quả>details/
 * Các selector của TRANG LÀM BÀI (nút nộp, hộp xác nhận) cần xác nhận ở Giai đoạn 0 với tài khoản thật:
 * chạy `npm run check -- --exam <id> --headed` để xem trực tiếp.
 */
module.exports = {
  /** Có link này = chưa đăng nhập */
  loginLink: 'a[href="/login/"], a[href^="/login/?"]',

  /** Link kết quả cũ của chính tài khoản trên trang đề (dùng lại, khỏi nộp bài mới) */
  previousResultLink: (study4Id) => `a[href*="/tests/${study4Id}/"][href*="/results/"]`,

  /** Trang làm bài đã hiện câu hỏi */
  questionRadio: 'input[type="radio"]',

  /** Nút nộp bài và nút xác nhận trong hộp thoại (so theo chữ hiển thị, không phân biệt hoa thường) */
  submitButtonText: /nộp bài|submit/i,
  confirmButtonText: /nộp bài|xác nhận|đồng ý|ok|submit/i,

  /** URL kết quả sau khi nộp */
  resultUrlPattern: /\/tests\/(\d+)\/[^/]+\/results\/(\d+)\/?/,

  /** Trang chặn Cloudflare */
  blockedTitle: /just a moment|attention required/i
};
