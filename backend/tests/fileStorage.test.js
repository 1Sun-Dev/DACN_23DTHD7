/**
 * Lưu file tải lên: đĩa (không cấu hình) và Cloudinary (giả lập uploader, không gọi mạng).
 *   npm run test:file-storage
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cloudinary = require('cloudinary').v2;

['CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].forEach((k) => delete process.env[k]);
const storage = require('../src/utils/fileStorage');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-test-'));
const fakeFile = (name, mimetype, folder = 'thumbnails') => {
  const dest = path.join(tmpDir, folder);
  fs.mkdirSync(dest, { recursive: true });
  const p = path.join(dest, name);
  fs.writeFileSync(p, 'x');
  return { fieldname: 'f', originalname: name, filename: name, mimetype, destination: dest, path: p };
};
const runMw = (req) =>
  new Promise((resolve) => storage.persistUploads(req, {}, (err) => resolve(err || null)));

const uploads = [];
const destroyed = [];
let failUpload = false;
global.fetch = async (url, { body }) => {
  if (failUpload) {
    return new Response('<html><body>403 Forbidden</body></html>', { status: 403 });
  }
  const resourceType = url.split('/').slice(-2)[0];
  const folder = body.get('folder');
  const publicId = body.get('public_id');
  assert.ok(body.get('signature') && body.get('api_key') === 'key', 'yêu cầu phải có chữ ký');
  uploads.push({ resource_type: resourceType, folder, public_id: publicId });
  const ext = resourceType === 'raw' ? '' : path.extname(body.get('file').name);
  return Response.json({ secure_url: `https://res.cloudinary.com/demo/${resourceType}/upload/v1/${folder}/${publicId}${ext}` });
};
cloudinary.uploader.destroy = async (publicId, opts) => {
  destroyed.push([publicId, opts.resource_type]);
  return { result: 'ok' };
};

const tests = [
  ['không cấu hình Cloudinary: giữ file trên đĩa, URL /uploads/<thư mục>/<tên>', async () => {
    const file = fakeFile('course-1.png', 'image/png');
    assert.strictEqual(await runMw({ file }), null);
    assert.strictEqual(storage.storedFileUrl(file), '/uploads/thumbnails/course-1.png');
    assert.ok(fs.existsSync(file.path));
    assert.strictEqual(uploads.length, 0);
  }],
  ['phân loại resource_type', async () => {
    assert.strictEqual(storage.resourceTypeOf({ mimetype: 'image/webp', originalname: 'a.webp' }), 'image');
    assert.strictEqual(storage.resourceTypeOf({ mimetype: 'audio/mpeg', originalname: 'a.mp3' }), 'video');
    assert.strictEqual(storage.resourceTypeOf({ mimetype: 'application/octet-stream', originalname: 'speaking.webm' }), 'video');
    assert.strictEqual(storage.resourceTypeOf({ mimetype: 'application/pdf', originalname: 'doc.pdf' }), 'raw');
  }],
  ['tách public_id từ URL Cloudinary', async () => {
    assert.deepStrictEqual(
      storage.parseCloudUrl('https://res.cloudinary.com/demo/image/upload/v17/vibeenglish/thumbnails/course-1.png'),
      { resourceType: 'image', publicId: 'vibeenglish/thumbnails/course-1' }
    );
    assert.deepStrictEqual(
      storage.parseCloudUrl('https://res.cloudinary.com/demo/raw/upload/v17/vibeenglish/documents/attachment-1.pdf'),
      { resourceType: 'raw', publicId: 'vibeenglish/documents/attachment-1.pdf' }
    );
    assert.strictEqual(storage.parseCloudUrl('https://lh3.googleusercontent.com/a/photo.jpg'), null);
  }],
  ['có Cloudinary: đẩy mọi file lên, gắn URL, xóa file tạm', async () => {
    process.env.CLOUDINARY_URL = 'cloudinary://key:secret@demo';
    const video = fakeFile('video-1.mp4', 'video/mp4', 'media');
    const doc = fakeFile('attachment-1.pdf', 'application/pdf', 'documents');
    assert.strictEqual(await runMw({ files: { video: [video], attachment: [doc] } }), null);
    assert.match(storage.storedFileUrl(video), /^https:\/\/res\.cloudinary\.com\/demo\/video\/upload\/v1\/vibeenglish\/media\/video-1\.mp4$/);
    assert.match(storage.storedFileUrl(doc), /\/raw\/upload\/v1\/vibeenglish\/documents\/attachment-1\.pdf$/);
    assert.ok(!fs.existsSync(video.path) && !fs.existsSync(doc.path));
  }],
  ['upload lỗi -> 502 và dọn sạch', async () => {
    failUpload = true;
    const file = fakeFile('avatar-9.png', 'image/png', 'avatars');
    const err = await runMw({ file });
    failUpload = false;
    assert.strictEqual(err.statusCode, 502);
    assert.match(err.message, /HTTP 403\): 403 Forbidden/); // nội dung lỗi thật của Cloudinary được giữ lại
    assert.ok(!fs.existsSync(file.path));
  }],
  ['xóa file theo URL: Cloudinary gọi destroy, ảnh ngoài thì bỏ qua', async () => {
    await storage.removeStoredFile('https://res.cloudinary.com/demo/video/upload/v1/vibeenglish/media/audio-2.mp3');
    await storage.removeStoredFile('https://lh3.googleusercontent.com/a/photo.jpg');
    assert.deepStrictEqual(destroyed, [['vibeenglish/media/audio-2', 'video']]);
  }]
];

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`✅ ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ ${name}\n   ${err.stack}`);
    }
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  process.exit(failed ? 1 : 0);
})();
