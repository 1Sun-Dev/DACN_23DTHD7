import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  PenTool,
  Mic,
  Square,
  RotateCcw,
  Upload,
  Send,
  Loader2,
  FileText,
  ChevronLeft,
  Volume2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import submissionService from '../services/submissionService';

const countWordsRealtime = (text) => {
  if (!text || typeof text !== 'string') return 0;
  const clean = text.replace(/<[^>]*>/g, ' ').trim();
  const words = clean.match(/\S+/g);
  return words ? words.length : 0;
};

const SubmissionWorkspacePage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Tab: 'writing' hoặc 'speaking'
  const initialType = searchParams.get('type') === 'speaking' ? 'speaking' : 'writing';
  const initialExId = searchParams.get('exerciseId') || '';

  const [activeTab, setActiveTab] = useState(initialType);
  const [exercises, setExercises] = useState([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState(initialExId);
  const [loadingExercises, setLoadingExercises] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // --- State cho Writing ---
  const [writingText, setWritingText] = useState('');

  // --- State cho Speaking ---
  const [speakingMode, setSpeakingMode] = useState('record'); // 'record' hoặc 'upload'
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [uploadedAudioFile, setUploadedAudioFile] = useState(null);

  // Refs cho MediaRecorder
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);
  const streamRef = useRef(null);

  // Tải danh sách bài tập thực hành
  useEffect(() => {
    let isMounted = true;

    const loadExercises = async () => {
      setLoadingExercises(true);
      try {
        const skillParam = activeTab === 'writing' ? 'Writing' : 'Speaking';
        const res = await submissionService.getExercises({ skillType: skillParam });
        if (isMounted) {
          const items = res.data || [];
          setExercises(items);
          if (items.length > 0 && !selectedExerciseId) {
            setSelectedExerciseId(String(items[0].id));
          } else if (items.length > 0 && !items.some((i) => String(i.id) === String(selectedExerciseId))) {
            setSelectedExerciseId(String(items[0].id));
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải bài tập:', err);
          toast.error('Không thể tải danh sách bài tập');
        }
      } finally {
        if (isMounted) {
          setLoadingExercises(false);
        }
      }
    };

    loadExercises();

    return () => {
      isMounted = false;
    };
  }, [activeTab, selectedExerciseId]);

  // Dọn dẹp stream và timer khi unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  // Bài tập đang được chọn
  const selectedExercise = exercises.find((ex) => String(ex.id) === String(selectedExerciseId));

  // --- Xử lý Thu Âm Trình Duyệt (Browser Recording) ---
  const startRecording = async () => {
    try {
      audioChunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      toast.success('Đang bắt đầu thu âm giọng nói...');
    } catch (err) {
      console.error('Không thể truy cập Microphone:', err);
      toast.error('Không thể truy cập Microphone. Vui lòng cấp quyền ghi âm cho trình duyệt!');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      clearInterval(timerIntervalRef.current);
      setIsRecording(false);
      setAudioDuration(recordingSeconds);
      toast.success('Đã hoàn thành đoạn thu âm!');
    }
  };

  const resetRecording = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingSeconds(0);
    setAudioDuration(0);
  };

  // Format thời gian hiển thị MM:SS
  const formatSeconds = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // --- Xử lý Submit Writing ---
  const handleSubmitWriting = async (e) => {
    e.preventDefault();
    if (!selectedExerciseId) {
      toast.error('Vui lòng chọn bài tập');
      return;
    }
    if (!writingText.trim()) {
      toast.error('Vui lòng nhập nội dung bài viết trước khi nộp');
      return;
    }

    setSubmitting(true);
    try {
      await submissionService.submitWriting({
        exerciseId: Number(selectedExerciseId),
        writingContent: writingText.trim()
      });
      toast.success('Nộp bài viết Writing thành công! 🎉');
      navigate('/submissions');
    } catch (err) {
      toast.error(err.message || 'Lỗi khi nộp bài viết');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Xử lý Submit Speaking ---
  const handleSubmitSpeaking = async (e) => {
    e.preventDefault();
    if (!selectedExerciseId) {
      toast.error('Vui lòng chọn bài tập');
      return;
    }

    const formData = new FormData();
    formData.append('exerciseId', selectedExerciseId);

    if (speakingMode === 'record') {
      if (!audioBlob) {
        toast.error('Vui lòng bấm thu âm bài nói trước khi nộp');
        return;
      }
      formData.append('audio', audioBlob, 'speaking_recording.webm');
      formData.append('audioDurationSeconds', String(audioDuration || recordingSeconds || 0));
    } else {
      if (!uploadedAudioFile) {
        toast.error('Vui lòng chọn file âm thanh từ máy tính');
        return;
      }
      formData.append('audio', uploadedAudioFile);
      formData.append('audioDurationSeconds', '0');
    }

    setSubmitting(true);
    try {
      await submissionService.submitSpeaking(formData);
      toast.success('Nộp bài thu âm Speaking thành công! 🎙️');
      navigate('/submissions');
    } catch (err) {
      toast.error(err.message || 'Lỗi khi nộp bài Speaking');
    } finally {
      setSubmitting(false);
    }
  };

  // Tính toán số từ realtime cho Writing
  const wordCount = countWordsRealtime(writingText);
  const charCount = writingText.length;
  const charNoSpaces = writingText.replace(/\s+/g, '').length;
  const paragraphs = writingText.split(/\n+/).filter((p) => p.trim().length > 0).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              to="/submissions"
              className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition mb-2"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Danh sách bài nộp của tôi</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Khu Vực Thực Hành &amp; Nộp Bài
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Soạn thảo bài luận tiếng Anh với bộ đếm từ trực tiếp hoặc thu âm bài nói Speaking trực tiếp trên trình duyệt
            </p>
          </div>

          {/* Skill Selector Tabs */}
          <div className="flex items-center p-1 bg-slate-200/80 rounded-2xl shrink-0 self-start sm:self-center">
            <button
              onClick={() => {
                setActiveTab('writing');
                setSelectedExerciseId('');
              }}
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'writing'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Kỹ năng Viết (Writing)</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('speaking');
                setSelectedExerciseId('');
              }}
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'speaking'
                  ? 'bg-white text-purple-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Kỹ năng Nói (Speaking)</span>
            </button>
          </div>
        </div>

        {/* Khung Chọn Bài Tập & Đề Bài */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Chọn đề bài:
              </span>
              {loadingExercises && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
            </div>

            <div className="w-full sm:w-96">
              <select
                value={selectedExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    [{ex.skill_type}] {ex.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedExercise && (
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center space-x-2">
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                    selectedExercise.skill_type === 'Writing'
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : 'bg-purple-100 text-purple-800 border border-purple-200'
                  }`}
                >
                  {selectedExercise.skill_type}
                </span>
                <span className="font-bold text-slate-900 text-sm">
                  {selectedExercise.title}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line font-medium">
                {selectedExercise.description}
              </p>
            </div>
          )}
        </div>

        {/* WORKSPACE AREA: WRITING */}
        {activeTab === 'writing' && (
          <form onSubmit={handleSubmitWriting} className="space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span className="text-xs font-bold text-slate-800">
                    Khung soạn thảo bài viết luận (Essay Workspace)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setWritingText('')}
                  className="text-xs text-slate-400 hover:text-rose-600 transition cursor-pointer font-medium"
                >
                  Làm trống
                </button>
              </div>

              {/* Textarea */}
              <textarea
                rows="14"
                required
                value={writingText}
                onChange={(e) => setWritingText(e.target.value)}
                placeholder="Write your English essay here... (Focus on intro, body paragraphs, vocabulary diversity, and conclusion)"
                className="w-full p-4 bg-slate-50/70 border border-slate-200 rounded-2xl text-xs sm:text-sm text-slate-800 leading-relaxed font-serif focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition resize-y"
              />

              {/* Real-time Word Counter Stats Bar (WBS 8.3.4) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-center">
                <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-3">
                  <div className="text-xl font-black text-blue-700">{wordCount}</div>
                  <div className="text-[11px] font-semibold text-blue-900 mt-0.5">Số từ (Words)</div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <div className="text-xl font-bold text-slate-800">{charCount}</div>
                  <div className="text-[11px] font-medium text-slate-500 mt-0.5">Ký tự (Characters)</div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <div className="text-xl font-bold text-slate-800">{charNoSpaces}</div>
                  <div className="text-[11px] font-medium text-slate-500 mt-0.5">Không khoảng trắng</div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <div className="text-xl font-bold text-slate-800">{paragraphs}</div>
                  <div className="text-[11px] font-medium text-slate-500 mt-0.5">Đoạn văn (Paragraphs)</div>
                </div>
              </div>
            </div>

            {/* Submit Action */}
            <div className="flex items-center justify-end space-x-3">
              <button
                type="submit"
                disabled={submitting || wordCount === 0}
                className="inline-flex items-center space-x-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Nộp bài viết Writing ({wordCount} từ)</span>
              </button>
            </div>
          </form>
        )}

        {/* WORKSPACE AREA: SPEAKING */}
        {activeTab === 'speaking' && (
          <form onSubmit={handleSubmitSpeaking} className="space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-6">
              {/* Chế độ nạp file: Thu âm trực tiếp vs Tải file có sẵn */}
              <div className="flex items-center space-x-3 border-b border-slate-100 pb-4">
                <button
                  type="button"
                  onClick={() => setSpeakingMode('record')}
                  className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    speakingMode === 'record'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Thu âm trực tiếp trên trình duyệt</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSpeakingMode('upload')}
                  className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    speakingMode === 'upload'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tải lên file âm thanh từ máy</span>
                </button>
              </div>

              {/* CHẾ ĐỘ 1: THU ÂM TRỰC TIẾP (WBS 8.4.2, 8.4.3) */}
              {speakingMode === 'record' && (
                <div className="flex flex-col items-center justify-center py-8 space-y-6">
                  {/* Hiệu ứng đồng hồ đếm giờ thu âm */}
                  <div className="text-center space-y-2">
                    <div
                      className={`text-4xl sm:text-5xl font-mono font-black transition ${
                        isRecording ? 'text-rose-600 animate-pulse' : 'text-slate-800'
                      }`}
                    >
                      {formatSeconds(recordingSeconds)}
                    </div>
                    <div className="text-xs text-slate-400 font-medium">
                      {isRecording
                        ? 'Đang thu âm giọng nói của bạn... Hãy nói rõ ràng vào micro'
                        : audioBlob
                        ? `Đã hoàn thành bản thu (${formatSeconds(audioDuration)})`
                        : 'Bấm nút bên dưới để bắt đầu thu âm'}
                    </div>
                  </div>

                  {/* Nút bấm Ghi âm / Dừng */}
                  <div className="flex items-center space-x-4">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="inline-flex items-center space-x-2 px-6 py-3.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-2xl shadow-md transition cursor-pointer"
                      >
                        <Mic className="w-5 h-5" />
                        <span>{audioBlob ? 'Thu âm lại từ đầu' : 'Bắt đầu thu âm'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center space-x-2 px-6 py-3.5 bg-slate-900 hover:bg-black text-white font-bold text-sm rounded-2xl shadow-md transition cursor-pointer animate-pulse"
                      >
                        <Square className="w-5 h-5 fill-white" />
                        <span>Dừng thu âm &amp; Lưu</span>
                      </button>
                    )}

                    {audioBlob && !isRecording && (
                      <button
                        type="button"
                        onClick={resetRecording}
                        className="p-3 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-2xl transition cursor-pointer"
                        title="Hủy bản thu này"
                      >
                        <RotateCcw className="w-5 h-5" />
                      </button>
                    )}
                  </div>

                  {/* Trình nghe lại bản thu âm vừa thực hiện */}
                  {audioUrl && !isRecording && (
                    <div className="w-full max-w-md bg-purple-50/70 border border-purple-200 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-purple-900">
                        <div className="flex items-center space-x-1.5">
                          <Volume2 className="w-4 h-4 text-purple-600" />
                          <span>Nghe lại bản thu âm của bạn:</span>
                        </div>
                        <span>{formatSeconds(audioDuration)}</span>
                      </div>
                      <audio controls src={audioUrl} className="w-full h-8">
                        Trình duyệt không hỗ trợ phát audio.
                      </audio>
                    </div>
                  )}
                </div>
              )}

              {/* CHẾ ĐỘ 2: TẢI FILE ÂM THANH CÓ SẴN (WBS 8.4.4) */}
              {speakingMode === 'upload' && (
                <div className="py-6 space-y-4 max-w-lg mx-auto">
                  <div className="border-2 border-dashed border-slate-300 rounded-3xl p-8 text-center space-y-3 bg-slate-50/60">
                    <Upload className="w-10 h-10 text-purple-500 mx-auto" />
                    <div>
                      <span className="font-bold text-slate-800 text-sm block">
                        Chọn file âm thanh bài nói Speaking
                      </span>
                      <span className="text-xs text-slate-400 mt-1 block">
                        Chấp nhận định dạng: .webm, .mp3, .wav, .ogg (Tối đa 50MB)
                      </span>
                    </div>

                    <input
                      type="file"
                      accept="audio/*,.webm,.mp3,.wav,.ogg,.m4a"
                      onChange={(e) => setUploadedAudioFile(e.target.files[0] || null)}
                      className="text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-purple-100 file:text-purple-700 file:font-semibold hover:file:bg-purple-200 cursor-pointer"
                    />
                  </div>

                  {uploadedAudioFile && (
                    <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl flex items-center justify-between text-xs">
                      <div className="font-semibold text-purple-900 truncate max-w-[300px]">
                        {uploadedAudioFile.name}
                      </div>
                      <div className="text-purple-700">
                        {(uploadedAudioFile.size / (1024 * 1024)).toFixed(2)} MB
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Submit Action */}
            <div className="flex items-center justify-end space-x-3">
              <button
                type="submit"
                disabled={submitting || (speakingMode === 'record' ? !audioBlob : !uploadedAudioFile)}
                className="inline-flex items-center space-x-2 px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Nộp bài thu âm Speaking</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};

export default SubmissionWorkspacePage;
