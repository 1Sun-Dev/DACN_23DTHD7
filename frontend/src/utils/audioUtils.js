/**
 * Phát âm từ vựng tiếng Anh: file audio của từ (audio_url, Admin tải lên) nếu có,
 * nếu không thì dùng giọng đọc của trình duyệt (Web Speech API).
 *
 * Web Speech API trên Chrome hay "lúc đọc lúc không" vì: gọi speak() ngay sau cancel() bị bỏ qua,
 * danh sách giọng chưa nạp xong ở lần đầu, giọng Google qua mạng thỉnh thoảng không lên tiếng,
 * utterance bị thu gom bộ nhớ trước khi đọc, hàng đợi bị kẹt ở trạng thái paused.
 * Phần dưới xử lý từng trường hợp đó và tự thử lại 1 lần nếu không thấy bắt đầu đọc.
 */

const getFullMediaUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) {
    return url;
  }
  const backendBase = (
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000'
  ).replace('/api', '');
  return `${backendBase}${url}`;
};

/* ----------------------------------------------------------- File audio */

// Dùng chung 1 thẻ audio: bấm liên tục không chồng tiếng, và trình duyệt không phải tạo mới mỗi lần
let audioEl = null;
let lastCancelAt = 0;

const cancelSpeech = () => {
  const synth = window.speechSynthesis;
  if (synth && (synth.speaking || synth.pending)) {
    synth.cancel();
    lastCancelAt = Date.now();
  }
};

const stopAll = () => {
  if (audioEl) audioEl.pause();
  if ('speechSynthesis' in window) cancelSpeech();
};

const playAudioUrl = (url) =>
  new Promise((resolve, reject) => {
    if (!audioEl) audioEl = new Audio();
    audioEl.onerror = () => reject(new Error('Không tải được file âm thanh'));
    audioEl.src = url;
    audioEl.currentTime = 0;
    audioEl.play().then(resolve).catch(reject);
  });

/* --------------------------------------------- Giọng đọc của trình duyệt */

let voicesPromise = null;
const liveUtterances = new Set(); // giữ tham chiếu để Chrome không thu gom utterance giữa chừng

const loadVoices = () => {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  const ready = window.speechSynthesis.getVoices();
  if (ready.length) return Promise.resolve(ready);
  if (!voicesPromise) {
    voicesPromise = new Promise((resolve) => {
      const done = () => resolve(window.speechSynthesis.getVoices());
      window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
      setTimeout(done, 1000); // Một số trình duyệt không bắn voiceschanged
    });
    // Chỉ chờ ở lần đầu; các lần sau getVoices() ở trên tự trả về giọng nếu đã nạp muộn
  }
  return voicesPromise;
};

/** Ưu tiên giọng tiếng Anh cài trên máy (ổn định), giọng qua mạng để sau */
const pickEnglishVoice = (voices) => {
  const english = voices.filter((v) => /^en[-_]/i.test(v.lang) || v.lang === 'en');
  const score = (v) =>
    (v.localService ? 4 : 0) + (/en[-_]US/i.test(v.lang) ? 2 : /en[-_]GB/i.test(v.lang) ? 1 : 0) + (v.default ? 0.5 : 0);
  return english.sort((a, b) => score(b) - score(a))[0] || null;
};

const speakOnce = (text, voice) =>
  new Promise((resolve, reject) => {
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang || 'en-US';
    if (voice) utterance.voice = voice;
    utterance.rate = 0.9; // Chậm một chút cho người học dễ nghe
    utterance.pitch = 1.0;
    liveUtterances.add(utterance);
    utterance.onend = () => liveUtterances.delete(utterance);

    let started = false;
    const startTimer = setTimeout(() => {
      if (!started) {
        liveUtterances.delete(utterance);
        reject(new Error('not-started'));
      }
    }, 1500);
    utterance.onstart = () => {
      started = true;
      clearTimeout(startTimer);
      resolve();
    };
    utterance.onerror = (e) => {
      clearTimeout(startTimer);
      liveUtterances.delete(utterance);
      // Bị ngắt do người dùng bấm từ khác -> không coi là lỗi
      if (e.error === 'interrupted' || e.error === 'canceled') resolve();
      else reject(new Error(e.error || 'speech-error'));
    };

    if (synth.paused) synth.resume(); // Chrome đôi khi kẹt ở paused
    synth.speak(utterance);
  });

export const speakWithSpeechSynthesis = async (text) => {
  if (!('speechSynthesis' in window)) {
    console.warn('Trình duyệt không hỗ trợ Web Speech API.');
    return false;
  }
  const synth = window.speechSynthesis;
  const voice = pickEnglishVoice(await loadVoices());

  // speak() ngay sau cancel() hay bị Chrome bỏ qua -> chờ một nhịp
  cancelSpeech();
  const sinceCancel = Date.now() - lastCancelAt;
  if (sinceCancel < 100) await new Promise((r) => setTimeout(r, 100 - sinceCancel));

  try {
    await speakOnce(text, voice);
    return true;
  } catch {
    // Thử lại 1 lần với giọng mặc định (giọng qua mạng hay là thủ phạm)
    synth.cancel();
    await new Promise((r) => setTimeout(r, 100));
    try {
      await speakOnce(text, null);
      return true;
    } catch (err) {
      console.warn('Không phát được giọng đọc của trình duyệt:', err.message);
      return false;
    }
  }
};

/* ------------------------------------------------------------- Lối vào */

let playToken = 0;

/** Nạp sẵn danh sách giọng (gọi khi trang/thẻ hiện ra) để lần bấm loa đầu tiên không bị hụt */
export const prefetchPronunciation = () => {
  loadVoices();
};

/**
 * Phát âm 1 từ / cụm từ. Trả về true nếu phát được, false nếu máy không phát được
 * (không có giọng tiếng Anh, file lỗi...) để giao diện báo cho người dùng.
 * @param {string} word
 * @param {string|null} audioUrl  file audio riêng của từ (nếu có)
 */
export const playPronunciation = async (word, audioUrl = null) => {
  const token = ++playToken; // bấm từ khác giữa chừng thì bỏ lượt cũ
  stopAll();
  const text = String(word || '').trim();

  if (audioUrl) {
    try {
      await playAudioUrl(getFullMediaUrl(audioUrl));
      return true;
    } catch (err) {
      console.warn('Không phát được file âm thanh, chuyển sang giọng đọc của trình duyệt:', err.message);
    }
  }
  if (!text || token !== playToken) return false;
  return speakWithSpeechSynthesis(text);
};

/** Thông báo dùng chung khi playPronunciation trả về false */
export const PRONUNCIATION_UNAVAILABLE_MESSAGE =
  'Không phát được âm thanh. Hãy kiểm tra loa/âm lượng, hoặc trình duyệt chưa có giọng đọc tiếng Anh (nên dùng Chrome/Edge bản mới).';

export { getFullMediaUrl };
