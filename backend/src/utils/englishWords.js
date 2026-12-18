/**
 * Kiểm tra từ tiếng Anh có thật, để loại đáp án do AI tự bịa (vd: "experiencedly").
 *
 * Từ điển = an-array-of-english-words (~275k từ, có đủ dạng chia) ∪ SCOWL size ≤ 70
 * (wordlist-english, Anh–Mỹ). Đo trên ~3.800 từ viết thường trong đáp án đã có ở DB:
 * chỉ "roastery" bị báo nhầm. Nạp lười ở lần gọi đầu (~0,3s, ~25MB RAM).
 */
const SCOWL_SIZES = ['10', '20', '35', '40', '50', '55', '60', '70'];
const SCOWL_VARIANTS = ['english', 'american', 'british'];
// Tiền tố hay đứng trước gạch nối: "pre-event", "multi-year", "co-worker"...
const HYPHEN_PREFIXES = new Set([
  'pre', 'post', 'multi', 'co', 'non', 're', 'self', 'anti', 'sub', 'inter',
  'over', 'under', 'off', 'on', 'up', 'out', 'well', 'long', 'short', 'full', 'part'
]);

let dictionary = null;

const loadDictionary = () => {
  if (dictionary) return dictionary;
  const words = new Set(require('an-array-of-english-words'));
  for (const variant of SCOWL_VARIANTS) {
    for (const size of SCOWL_SIZES) {
      try {
        for (const w of require(`wordlist-english/${variant}-words-${size}.json`)) words.add(w);
      } catch {
        // Không phải mọi tổ hợp biến thể/size đều có file.
      }
    }
  }
  dictionary = words;
  return dictionary;
};

const isKnownWord = (word) => {
  const dict = loadDictionary();
  const w = word.toLowerCase().replace(/’/g, "'").replace(/'s$/, '');
  if (dict.has(w)) return true;
  if (w.includes("'")) return true; // don't, they're... – từ rút gọn, không kiểm tra
  if (w.includes('-')) return w.split('-').every((p) => p && (dict.has(p) || HYPHEN_PREFIXES.has(p)));
  return false;
};

/**
 * Trả về các từ không có trong từ điển. Chỉ xét từ viết thường thuần a–z: từ viết hoa
 * (tên riêng, viết tắt), từ có số hoặc dấu (café) được bỏ qua để tránh báo nhầm.
 * @param {string} text
 * @returns {string[]}
 */
const findUnknownWords = (text) => {
  const unknown = [];
  for (const raw of String(text || '').split(/[\s/]+/)) {
    const token = raw.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    if (!token || !/^[a-z][a-z'’-]*$/.test(token)) continue;
    if (!isKnownWord(token)) unknown.push(token);
  }
  return unknown;
};

module.exports = { findUnknownWords, isKnownWord };
