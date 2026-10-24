/**
 * Tiện ích phát âm thanh từ vựng tiếng Anh (WBS 5.2.4)
 * Nếu từ vựng có file audio_url thì phát audio file,
 * nếu chưa có thì tự động gọi Web Speech API (window.speechSynthesis) giọng en-US.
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

export const playPronunciation = (word, audioUrl = null) => {
  if (audioUrl) {
    const fullUrl = getFullMediaUrl(audioUrl);
    const audio = new Audio(fullUrl);
    audio.play().catch((err) => {
      console.warn('Không thể phát file âm thanh tải lên, chuyển sang Web Speech API:', err.message);
      speakWithSpeechSynthesis(word);
    });
    return;
  }

  speakWithSpeechSynthesis(word);
};

export const speakWithSpeechSynthesis = (text) => {
  if (!('speechSynthesis' in window)) {
    console.warn('Trình duyệt không hỗ trợ Web Speech API.');
    return;
  }

  // Dừng phát âm hiện tại nếu đang đọc
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 0.9; // Tốc độ hơi chậm một chút để người học dễ nghe chuẩn âm
  utterance.pitch = 1.0;

  // Cố gắng chọn giọng chuẩn tiếng Anh nếu có sẵn trong hệ điều hành
  const voices = window.speechSynthesis.getVoices();
  const englishVoice = voices.find(
    (v) => (v.lang === 'en-US' || v.lang === 'en-GB') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha'))
  ) || voices.find((v) => v.lang.startsWith('en'));

  if (englishVoice) {
    utterance.voice = englishVoice;
  }

  window.speechSynthesis.speak(utterance);
};

export { getFullMediaUrl };
