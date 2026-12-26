/**
 * Nơi lưu file người dùng tải lên (ảnh khóa học, avatar, video/audio/tài liệu bài giảng, ảnh/audio từ vựng,
 * bài nói, ảnh thảo luận).
 *
 *  - Có cấu hình Cloudinary (CLOUDINARY_URL hoặc CLOUDINARY_CLOUD_NAME + API_KEY + API_SECRET):
 *    multer ghi tạm ra đĩa -> đẩy lên Cloudinary -> xóa file tạm, URL lưu DB là https://res.cloudinary.com/...
 *    (Render gói free xóa sạch đĩa mỗi lần deploy, nên production bắt buộc dùng cách này).
 *  - Không cấu hình: giữ file trong backend/uploads như trước, URL dạng /uploads/<thư mục>/<tên file>.
 */
const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;

const UPLOAD_ROOT = path.join(__dirname, '../../uploads');
const CLOUD_HOST = 'res.cloudinary.com';

let configured = false;

const isCloudEnabled = () =>
  Boolean(
    process.env.CLOUDINARY_URL ||
      (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
  );

const ensureConfigured = () => {
  if (configured) return;
  if (process.env.CLOUDINARY_URL) {
    // cloudinary://<api_key>:<api_secret>@<cloud_name>
    const u = new URL(process.env.CLOUDINARY_URL.trim().replace(/^CLOUDINARY_URL=/, ''));
    cloudinary.config({
      cloud_name: u.hostname,
      api_key: decodeURIComponent(u.username),
      api_secret: decodeURIComponent(u.password),
      secure: true
    });
  } else {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true
    });
  }
  configured = true;
};

const rootFolder = () => (process.env.CLOUDINARY_FOLDER || 'vibeenglish').replace(/^\/+|\/+$/g, '');

/** Thư mục con theo nơi multer đã lưu: thumbnails, avatars, media, documents, ... */
const folderOf = (file) => path.basename(file.destination || 'misc');

/** Cloudinary chia 3 loại: image, video (gồm cả audio), raw (pdf, docx, ...) */
const resourceTypeOf = (file) => {
  const mime = file.mimetype || '';
  const ext = path.extname(file.originalname || file.filename || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/') || mime.startsWith('video/')) return 'video';
  if (['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.webm', '.mp4', '.mov', '.mkv', '.avi'].includes(ext)) return 'video';
  return 'raw';
};

/** URL lưu vào DB cho 1 file multer (sau khi đã qua persistUploads) */
const storedFileUrl = (file) => {
  if (!file) return null;
  if (file.url) return file.url;
  return `/uploads/${folderOf(file)}/${file.filename}`;
};

const removeLocal = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // bỏ qua
    }
  }
};

/** https://res.cloudinary.com/<cloud>/<type>/upload/[...]/v123/<public_id>.<ext> -> { resourceType, publicId } */
const parseCloudUrl = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname !== CLOUD_HOST) return null;
    const parts = u.pathname.split('/').filter(Boolean); // [cloud, type, 'upload', ..., 'v123', ...publicId]
    const resourceType = parts[1];
    const uploadIdx = parts.indexOf('upload');
    if (uploadIdx < 0) return null;
    let rest = parts.slice(uploadIdx + 1);
    const versionIdx = rest.findIndex((p) => /^v\d+$/.test(p));
    if (versionIdx >= 0) rest = rest.slice(versionIdx + 1);
    let publicId = decodeURIComponent(rest.join('/'));
    if (resourceType !== 'raw') publicId = publicId.replace(/\.[^/.]+$/, ''); // raw giữ đuôi trong public_id
    return { resourceType, publicId };
  } catch {
    return null;
  }
};

/**
 * Xóa file theo URL đã lưu trong DB (Cloudinary hoặc /uploads/... trên đĩa). Không ném lỗi.
 */
const removeStoredFile = async (url) => {
  if (!url || typeof url !== 'string') return;
  if (url.startsWith('/uploads/')) {
    removeLocal(path.join(UPLOAD_ROOT, url.replace(/^\/uploads\//, '')));
    return;
  }
  const parsed = parseCloudUrl(url);
  if (!parsed || !isCloudEnabled()) return;
  ensureConfigured();
  try {
    await cloudinary.uploader.destroy(parsed.publicId, { resource_type: parsed.resourceType, invalidate: true });
  } catch (err) {
    console.warn('[fileStorage] Không xóa được file trên Cloudinary:', err.message);
  }
};

/**
 * Upload có ký tới Cloudinary bằng fetch (không qua SDK uploader: SDK giấu nội dung lỗi khi gặp 403,
 * chỉ báo "unexpected status code"). Trả về JSON của Cloudinary, lỗi thì ném kèm thông báo thật.
 */
const signedUpload = async (source, { folder, publicId, resourceType }) => {
  ensureConfigured();
  const { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret } = cloudinary.config();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('CLOUDINARY_URL thiếu cloud name, API key hoặc API secret');
  }

  const params = { folder, public_id: publicId, overwrite: 'false', timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  Object.entries(params).forEach(([k, v]) => form.append(k, String(v)));
  form.append('api_key', apiKey);
  form.append('signature', cloudinary.utils.api_sign_request(params, apiSecret));
  // source: đường dẫn file trên đĩa, hoặc { buffer, filename } (media tải về trong bộ nhớ)
  if (typeof source === 'string') {
    form.append('file', new Blob([await fs.promises.readFile(source)]), path.basename(source));
  } else {
    form.append('file', new Blob([source.buffer]), source.filename || 'file');
  }

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!res.ok || !body || body.error) {
    const reason = body?.error?.message || text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    const err = new Error(`Cloudinary từ chối (HTTP ${res.status}): ${reason || 'không có nội dung'}`);
    err.httpStatus = res.status;
    throw err;
  }
  return body;
};

/** Đẩy 1 file multer lên Cloudinary, gắn file.url, xóa file tạm */
const uploadToCloud = async (file) => {
  const resourceType = resourceTypeOf(file);
  const base = path.parse(file.filename).name;
  const result = await signedUpload(file.path, {
    folder: `${rootFolder()}/${folderOf(file)}`,
    // raw (pdf, docx...) phải giữ đuôi trong public_id để tải về đúng định dạng
    publicId: resourceType === 'raw' ? `${base}${path.extname(file.filename)}` : base,
    resourceType
  });
  file.url = result.secure_url;
  file.storedInCloud = true;
  removeLocal(file.path);
};

const filesOf = (req) => [
  ...new Set([
    ...(req.file ? [req.file] : []),
    ...(Array.isArray(req.files) ? req.files : Object.values(req.files || {}).flat())
  ])
];

/**
 * Middleware chạy sau multer: có Cloudinary thì đẩy toàn bộ file lên và đổi sang URL Cloudinary.
 */
const persistUploads = async (req, res, next) => {
  const files = filesOf(req);
  if (files.length === 0 || !isCloudEnabled()) return next();
  try {
    await Promise.all(files.map(uploadToCloud));
    return next();
  } catch (err) {
    // Lỗi giữa chừng: dọn cả file tạm lẫn file đã lên mây
    await Promise.all(files.map((f) => (f.url ? removeStoredFile(f.url) : removeLocal(f.path))));
    console.error('[fileStorage] Upload Cloudinary lỗi:', err.message);
    const error = new Error(`Không lưu được file lên kho lưu trữ. ${err.message || 'Lỗi không xác định'}`);
    error.statusCode = 502;
    return next(error);
  }
};

/** Dọn file của 1 request bị từ chối / lỗi (dùng trong catch của controller) */
const discardRequestUploads = (req) =>
  Promise.all(filesOf(req).map((f) => (f.url ? removeStoredFile(f.url) : removeLocal(f.path)))).catch(() => {});

/** Bọc multer: .single() / .fields() trả về [multer, persistUploads] để dùng thẳng trong route */
const withPersist = (multerInstance) => ({
  single: (name) => [multerInstance.single(name), persistUploads],
  fields: (fields) => [multerInstance.fields(fields), persistUploads],
  array: (name, max) => [multerInstance.array(name, max), persistUploads]
});

module.exports = {
  signedUpload,
  isCloudEnabled,
  storedFileUrl,
  removeStoredFile,
  persistUploads,
  discardRequestUploads,
  withPersist,
  parseCloudUrl,
  resourceTypeOf
};
