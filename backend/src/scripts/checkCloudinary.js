/**
 * Kiểm tra cấu hình Cloudinary: tải 1 ảnh 1x1 lên rồi xóa ngay.
 *   npm run cloudinary:check            (đọc CLOUDINARY_URL trong backend/.env)
 * In ra lỗi thật của Cloudinary nếu bị từ chối. Không in API secret.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const os = require('os');
const path = require('path');
const storage = require('../utils/fileStorage');

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

(async () => {
  if (!storage.isCloudEnabled()) {
    console.error('❌ Chưa có CLOUDINARY_URL (hoặc CLOUDINARY_CLOUD_NAME + API_KEY + API_SECRET) trong môi trường.');
    process.exit(1);
  }
  const raw = (process.env.CLOUDINARY_URL || '').trim();
  if (raw) {
    try {
      const u = new URL(raw.replace(/^CLOUDINARY_URL=/, ''));
      const masked = `${u.protocol}//${u.username}:${'*'.repeat(6)}@${u.hostname}`;
      console.log(`ℹ️  Đang dùng ${masked}`);
      if (u.protocol !== 'cloudinary:' || !u.username || !u.password || !u.hostname) throw new Error('sai định dạng');
    } catch {
      console.error('❌ CLOUDINARY_URL sai định dạng. Đúng: cloudinary://<api_key>:<api_secret>@<cloud_name> (không có dấu < >, không có khoảng trắng)');
      process.exit(1);
    }
  }

  const tmp = path.join(os.tmpdir(), `cloudinary-check-${Date.now()}.png`);
  fs.writeFileSync(tmp, PNG_1PX);
  try {
    const result = await storage.signedUpload(tmp, {
      folder: `${(process.env.CLOUDINARY_FOLDER || 'vibeenglish')}/healthcheck`,
      publicId: `check-${Date.now()}`,
      resourceType: 'image'
    });
    console.log(`✅ Upload được: ${result.secure_url}`);
    await storage.removeStoredFile(result.secure_url);
    console.log('✅ Đã xóa ảnh thử. Cloudinary hoạt động bình thường.');
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exitCode = 1;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
})();
