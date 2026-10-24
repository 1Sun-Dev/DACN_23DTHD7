const nodemailer = require('nodemailer');

/**
 * Cấu hình Transporter gửi email
 * Nếu có biến môi trường SMTP (SMTP_HOST, SMTP_USER...) thì dùng SMTP thật.
 * Nếu không có, sử dụng chế độ Dev Logger và giả lập gửi email thành công.
 */
let transporter = null;

if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

/**
 * Gửi email chung
 * @param {Object} options - { to, subject, html, text }
 */
const sendEmail = async ({ to, subject, html, text }) => {
  const from = process.env.SMTP_FROM || '"English Learn Platform" <no-reply@englishlearn.com>';

  // Nếu không có SMTP cấu hình, ghi log và giả lập thành công (cho môi trường Dev / Test)
  if (!transporter) {
    console.log(`\n📧 [DEV EMAIL MOCK]`);
    console.log(`   To: ${to}`);
    console.log(`   Subject: ${subject}`);
    console.log(`   Content: ${text || (html ? html.replace(/<[^>]*>?/gm, '').substring(0, 150) + '...' : '')}\n`);
    return {
      success: true,
      mock: true,
      messageId: `mock-${Date.now()}`
    };
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html
    });
    return {
      success: true,
      messageId: info.messageId
    };
  } catch (error) {
    console.error('❌ [Mailer Error] Không thể gửi email:', error.message);
    // Trả về false thay vì làm crash hệ thống
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Gửi email nhắc nhở học tập hàng ngày (WBS 11.7.3)
 * @param {Object} param0 - { to, username, streakDays, reminderTime }
 */
const sendStudyReminderEmail = async ({ to, username, streakDays = 0, reminderTime = '20:00' }) => {
  const subject = `🔥 [English Learn] Đã đến giờ học tiếng Anh rồi, ${username}! Duy trì chuỗi ngày học nào!`;
  
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #e2e8f0; }
        .header { background: linear-gradient(135deg, #2563eb, #1d4ed8); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .content { padding: 32px 28px; line-height: 1.6; }
        .greeting { font-size: 18px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .streak-card { background-color: #fff7ed; border: 1px solid #fed7aa; border-radius: 12px; padding: 16px; margin: 20px 0; text-align: center; }
        .streak-count { font-size: 28px; font-weight: 900; color: #ea580c; display: flex; align-items: center; justify-content: center; gap: 8px; }
        .cta-button { display: inline-block; background-color: #2563eb; color: #ffffff !important; text-decoration: none; font-weight: 700; font-size: 15px; padding: 14px 28px; border-radius: 10px; margin-top: 16px; text-align: center; }
        .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; background-color: #f8fafc; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Nhắc nhở học tập hàng ngày</h1>
          <p style="margin: 6px 0 0; opacity: 0.9; font-size: 14px;">Thời gian học đã hẹn: ${reminderTime}</p>
        </div>
        <div class="content">
          <div class="greeting">Xin chào ${username},</div>
          <p>Mỗi ngày chỉ cần dành ra <strong>15 - 20 phút</strong> ôn luyện từ vựng và giải vài câu trắc nghiệm TOEIC sẽ giúp bạn bứt phá trình độ tiếng Anh nhanh chóng!</p>
          
          <div class="streak-card">
            <div style="font-size: 13px; color: #9a3412; font-weight: 600; text-transform: uppercase;">Chuỗi ngày học liên tục (Streak)</div>
            <div class="streak-count">🔥 ${streakDays} Ngày</div>
            <div style="font-size: 12px; color: #c2410c; margin-top: 4px;">Đừng để chuỗi ngày học bị ngắt quãng hôm nay nhé!</div>
          </div>

          <p>Hôm nay bạn đã ôn tập các từ vựng Flashcard cần ghi nhớ chưa? Hãy vào lớp học ngay nào:</p>
          
          <div style="text-align: center; margin: 24px 0;">
            <a href="${clientUrl}" class="cta-button">Vào học ngay bây giờ →</a>
          </div>

          <p style="font-size: 13px; color: #64748b; margin-top: 24px;">
            Bạn nhận được email này vì đã bật tính năng "Đặt lịch nhắc nhở học tập hàng ngày" trên hệ thống English Learn Platform. Bạn có thể thay đổi giờ nhắc nhở bất kỳ lúc nào tại trang Cài đặt thông báo.
          </p>
        </div>
        <div class="footer">
          © 2026 English Learn Platform. Mọi quyền được bảo lưu.
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `Xin chào ${username}!\nĐã đến giờ học tiếng Anh theo lịch hẹn của bạn (${reminderTime}).\nChuỗi ngày học liên tục hiện tại: ${streakDays} ngày.\nHãy truy cập ${clientUrl} để tiếp tục bài học hôm nay nhé!`;

  return sendEmail({ to, subject, html, text });
};

module.exports = {
  sendEmail,
  sendStudyReminderEmail
};
