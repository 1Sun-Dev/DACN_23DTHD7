const crypto = require('crypto');
const path = require('path');
const { isCloudEnabled, signedUpload } = require('../utils/fileStorage');

/**
 * Chép audio/ảnh của đề study4 (s4-media*.study4.com) sang Cloudinary, để đề không phụ thuộc link study4.
 * public_id = SHA-1 của URL gốc: cùng 1 file không tải lên 2 lần (overwrite=false).
 * Lỗi từng file không làm hỏng việc nhập đề: giữ link gốc và ghi cảnh báo.
 */
const MEDIA_HOST = /(^|\.)study4\.com$/i;
const MAX_BYTES = 50 * 1024 * 1024;
const CONCURRENCY = 4;
const AUDIO_EXT = /\.(mp3|wav|m4a|ogg|aac)$/i;

const isSourceMedia = (url) => {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && MEDIA_HOST.test(u.hostname);
  } catch {
    return false;
  }
};

/** Mọi URL media trong 1 ExamFeed (kể cả <img src> trong đoạn văn) */
const collectMediaUrls = (feed) => {
  const urls = new Set();
  const add = (u) => typeof u === 'string' && isSourceMedia(u) && urls.add(u);
  add(feed.audio_url);
  for (const g of feed.groups || []) {
    add(g.audio_url);
    (g.image_urls || []).forEach(add);
    for (const m of String(g.passage_html || '').matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) add(m[1]);
    for (const q of g.questions || []) {
      add(q.audio_url);
      add(q.image_url);
    }
  }
  return [...urls];
};

/** Áp bảng thay URL cũ -> mới lên feed (trả feed mới, không sửa feed gốc) */
const replaceMediaUrls = (feed, map) => {
  const swap = (u) => (typeof u === 'string' && map.has(u) ? map.get(u) : u);
  return {
    ...feed,
    audio_url: swap(feed.audio_url),
    groups: (feed.groups || []).map((g) => ({
      ...g,
      audio_url: swap(g.audio_url),
      image_urls: (g.image_urls || []).map(swap),
      passage_html: g.passage_html
        ? g.passage_html.replace(/(<img[^>]+src=["'])([^"']+)(["'])/gi, (all, a, src, b) => `${a}${swap(src)}${b}`)
        : g.passage_html,
      questions: (g.questions || []).map((q) => ({ ...q, audio_url: swap(q.audio_url), image_url: swap(q.image_url) }))
    }))
  };
};

const copyOne = async (url, { fetchImpl = fetch, upload = signedUpload, folder }) => {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const size = Number(res.headers.get('content-length') || 0);
  if (size > MAX_BYTES) throw new Error(`quá lớn (${Math.round(size / 1048576)} MB)`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new Error('quá lớn');

  const filename = path.basename(new URL(url).pathname) || 'media';
  const isAudio = AUDIO_EXT.test(filename) || (res.headers.get('content-type') || '').startsWith('audio/');
  const result = await upload(
    { buffer, filename },
    {
      folder,
      publicId: crypto.createHash('sha1').update(url).digest('hex'),
      resourceType: isAudio ? 'video' : 'image'
    }
  );
  return result.secure_url;
};

/**
 * @returns {Promise<{ feed: object, mirrored: number, failed: Array<{ url: string, error: string }>, skipped: boolean }>}
 */
const mirrorFeedMedia = async (feed, { fetchImpl, upload, folderRoot = process.env.CLOUDINARY_FOLDER || 'vibeenglish' } = {}) => {
  const urls = collectMediaUrls(feed);
  if (urls.length === 0 || (!upload && !isCloudEnabled())) {
    return { feed, mirrored: 0, failed: [], skipped: urls.length > 0 };
  }

  const folder = `${folderRoot.replace(/^\/+|\/+$/g, '')}/exam-media`;
  const map = new Map();
  const failed = [];
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try {
        map.set(url, await copyOne(url, { fetchImpl, upload, folder }));
      } catch (err) {
        failed.push({ url, error: err.message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  return { feed: replaceMediaUrls(feed, map), mirrored: map.size, failed, skipped: false };
};

module.exports = { collectMediaUrls, replaceMediaUrls, mirrorFeedMedia, isSourceMedia };
