/**
 * Mọi chỗ phụ thuộc giao diện study4 gom ở đây. Khi study4 đổi giao diện, chỉ sửa file này.
 *
 * Luồng đã xác nhận từ HTML công khai (26/12/2026):
 *  - Trang đề:      /tests/<id>/<slug>/   có form GET /tests/<id>/start/ (làm full test)
 *  - Trang kết quả: /tests/<id>/<slug>/results/<resultId>/
 *  - Đáp án chi tiết: <trang kết quả>details/
 *  - Làm bài: /tests/<id>/practice/?part=..&part=.. (luyện tập đủ phần -> audio theo từng nhóm câu)
 * Đã chạy thật với tài khoản study4 ngày 26/12/2026 (đề 6852: 200/200 câu hợp lệ).
 * Soát lại khi study4 đổi giao diện: `npm run check -- --exam <id> --headed`.
 */
module.exports = {
  /** Có link này = chưa đăng nhập */
  loginLink: 'a[href="/login/"], a[href^="/login/?"]',

  /** Link kết quả cũ của chính tài khoản trên trang đề (dùng lại, khỏi nộp bài mới) */
  previousResultLink: (study4Id) => `a[href*="/tests/${study4Id}/"][href*="/results/"]`,

  /** Ô chọn phần thi trong form "Luyện tập" (value = id phần thi). Làm luyện tập đủ 7 phần thì trang đáp án
   *  có audio riêng cho từng nhóm câu; làm "full test" chỉ có 1 file audio dài cho cả Listening. */
  practicePartInputs: (study4Id) => `form[action="/tests/${study4Id}/practice/"] input[name="part"]`,

  /** Thẻ audio trên trang đáp án chi tiết */
  audioTag: /<audio[\s>]/g,

  /** Hộp thoại "Bạn có bài làm chưa nộp" (bài dở từ lần trước) -> chọn làm bài mới */
  openDialog: 'dialog[open]',
  startFreshButtonText: /làm bài mới/i,

  /** Trang làm bài đã hiện câu hỏi */
  questionRadio: 'input[type="radio"]',

  /** Nút NỘP BÀI trên trang làm bài (xác nhận 26/12/2026: <button id="submit-test">NỘP BÀI</button>) */
  submitButton: '#submit-test',
  submitButtonText: /nộp bài|submit/i,
  /** Hộp "Bạn có chắc muốn nộp bài?" với 2 nút Hủy / Nộp bài */
  confirmModal: '.modal.show, dialog[open], [role="dialog"]',
  confirmButtonText: /^\s*(nộp bài|xác nhận|đồng ý|submit)\s*$/i,

  /** URL kết quả sau khi nộp */
  resultUrlPattern: /\/tests\/(\d+)\/(?:[^/]+\/)?results\/(\d+)\/?/,

  /** Trang chặn Cloudflare */
  blockedTitle: /just a moment|attention required/i
};
