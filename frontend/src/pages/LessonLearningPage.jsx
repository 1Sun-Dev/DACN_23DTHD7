import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Download,
  Clock,
  Edit2,
  Trash2,
  Check,
  X,
  Plus,
  FileText,
  Volume2,
  Video as VideoIcon,
  Loader2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import lessonService from '../services/lessonService';
import LessonDiscussionSection from '../components/LessonDiscussionSection';

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];

const LessonLearningPage = () => {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState(null);
  const [courseLessons, setCourseLessons] = useState([]);
  const [loading, setLoading] = useState(true);

  // Player State
  const videoRef = useRef(null);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [currentSeconds, setCurrentSeconds] = useState(0);

  // Left Column Tab: 'content' | 'transcript'
  const [activeLeftTab, setActiveLeftTab] = useState('content');

  // Right Column Tab: 'notes' | 'lessons'
  const [activeRightTab, setActiveRightTab] = useState('notes');

  // Notes State
  const [notes, setNotes] = useState([]);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [noteTimestamp, setNoteTimestamp] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingContent, setEditingContent] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Load Lesson Details, Course Lessons, and Notes
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const [lessonData, allLessons] = await Promise.all([
          lessonService.getLessonById(lessonId),
          lessonService.getLessonsByCourse(courseId)
        ]);

        if (isMounted) {
          setLesson(lessonData);
          setCourseLessons(allLessons || []);
        }

        // Tải ghi chú của học viên
        const notesData = await lessonService.getLessonNotes(lessonId);
        if (isMounted) {
          setNotes(notesData || []);
        }
      } catch (err) {
        console.error('Fetch lesson error:', err);
        if (isMounted) {
          toast.error(err.message || 'Không thể tải nội dung bài giảng');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [courseId, lessonId]);

  // Cập nhật mốc giây hiện tại khi video phát
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const time = Math.floor(videoRef.current.currentTime);
      setCurrentSeconds(time);
    }
  };

  // Điều chỉnh tốc độ phát (WBS 4.3.4)
  const handleChangeSpeed = (speed) => {
    setPlaybackRate(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  // Tua video tới mốc giây chỉ định
  const handleSeekToTime = (seconds) => {
    if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      videoRef.current.play();
    }
  };

  // Format giây thành mm:ss
  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Bắt đầu tạo ghi chú tại mốc thời gian hiện tại
  const handleStartNewNote = () => {
    setNoteTimestamp(currentSeconds);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  // Lưu ghi chú mới (WBS 4.9)
  const handleSaveNewNote = async (e) => {
    e.preventDefault();
    if (!newNoteContent.trim()) {
      toast.error('Vui lòng nhập nội dung ghi chú');
      return;
    }

    setAddingNote(true);
    try {
      const created = await lessonService.createLessonNote(lessonId, {
        videoTimestampSeconds: noteTimestamp,
        noteContent: newNoteContent.trim()
      });

      setNotes((prev) => [...prev, created].sort((a, b) => a.video_timestamp_seconds - b.video_timestamp_seconds));
      setNewNoteContent('');
      toast.success('Đã lưu ghi chú vào sổ tay!');
    } catch (err) {
      console.error('Save note error:', err);
      toast.error(err.message || 'Không thể lưu ghi chú');
    } finally {
      setAddingNote(false);
    }
  };

  // Bật chế độ sửa ghi chú (WBS 4.10)
  const handleStartEdit = (note) => {
    setEditingNoteId(note.id);
    setEditingContent(note.note_content);
  };

  // Lưu cập nhật ghi chú (WBS 4.10)
  const handleSaveEdit = async (noteId) => {
    if (!editingContent.trim()) {
      toast.error('Nội dung ghi chú không được để trống');
      return;
    }

    try {
      await lessonService.updateLessonNote(noteId, editingContent.trim());
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, note_content: editingContent.trim() } : n))
      );
      setEditingNoteId(null);
      toast.success('Đã cập nhật ghi chú');
    } catch (err) {
      console.error('Update note error:', err);
      toast.error(err.message || 'Không thể cập nhật ghi chú');
    }
  };

  // Xóa ghi chú (WBS 4.11)
  const handleDeleteNote = async (noteId) => {
    try {
      await lessonService.deleteLessonNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      toast.success('Đã xóa ghi chú');
    } catch (err) {
      console.error('Delete note error:', err);
      toast.error(err.message || 'Không thể xóa ghi chú');
    }
  };

  const getMediaUrl = (url) => {
    if (!url) return null;
    if (url.startsWith('http')) return url;
    const backendBase = import.meta.env.VITE_API_BASE_URL?.replace('/api', '') || 'http://localhost:5000';
    return `${backendBase}${url}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col text-white">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          <span className="text-sm text-slate-400">Đang tải bài giảng đa phương tiện...</span>
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col text-white">
        <Navbar />
        <div className="max-w-md mx-auto py-20 px-4 text-center space-y-4">
          <h2 className="text-xl font-bold">Không tìm thấy bài giảng</h2>
          <p className="text-sm text-slate-400">Bài giảng này có thể đã bị xóa hoặc chưa được công khai.</p>
          <Link
            to={`/courses/${courseId}`}
            className="inline-flex items-center space-x-1 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại khóa học</span>
          </Link>
        </div>
      </div>
    );
  }

  const videoSrc = getMediaUrl(lesson.video_url);
  const audioSrc = getMediaUrl(lesson.audio_url);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col">
      <Navbar />

      {/* Top Header Breadcrumb Bar */}
      <div className="bg-slate-800/80 border-b border-slate-700/60 px-4 sm:px-6 py-3 flex items-center justify-between text-xs sm:text-sm">
        <div className="flex items-center space-x-2 truncate">
          <Link
            to={`/courses/${courseId}`}
            className="text-slate-400 hover:text-white flex items-center space-x-1 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Khóa học:</span>
          </Link>
          <span className="font-semibold text-white truncate max-w-[200px] sm:max-w-md">
            {lesson.course_title || 'Chi tiết khóa học'}
          </span>
          <span className="text-slate-500">&bull;</span>
          <span className="text-blue-400 truncate">{lesson.title}</span>
        </div>

        {lesson.attachment_url && (
          <a
            href={lessonService.getAttachmentDownloadUrl(lesson.id)}
            target="_blank"
            rel="noreferrer"
            download
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600/30 hover:bg-blue-600 text-blue-200 hover:text-white border border-blue-500/40 rounded-lg text-xs font-medium transition cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tài liệu (PDF/DOC)</span>
          </a>
        )}
      </div>

      {/* Main 2-Column Learning Layout */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ================================================================= */}
        {/* CỘT TRÁI (Nội dung đa phương tiện, Player & Tài liệu) (2/3 width) */}
        {/* ================================================================= */}
        <div className="lg:col-span-2 space-y-6">
          {/* Media Player Container */}
          <div className="bg-black rounded-3xl overflow-hidden shadow-2xl border border-slate-800 relative">
            {videoSrc ? (
              <video
                ref={videoRef}
                src={videoSrc}
                controls
                onTimeUpdate={handleTimeUpdate}
                className="w-full aspect-video max-h-[460px] object-contain bg-black"
              />
            ) : audioSrc ? (
              <div className="p-8 aspect-video flex flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-center space-y-4">
                <div className="p-4 bg-blue-600/20 text-blue-400 rounded-full border border-blue-500/30 animate-pulse">
                  <Volume2 className="w-12 h-12" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-white">{lesson.title}</h3>
                  <p className="text-xs text-slate-400 mt-1">Bài giảng Audio luyện nghe tiếng Anh</p>
                </div>
                <audio
                  ref={videoRef}
                  src={audioSrc}
                  controls
                  onTimeUpdate={handleTimeUpdate}
                  className="w-full max-w-md pt-2"
                />
              </div>
            ) : (
              <div className="p-12 aspect-video flex flex-col items-center justify-center bg-slate-950 text-center space-y-3">
                <VideoIcon className="w-12 h-12 text-slate-700" />
                <p className="text-sm text-slate-500">Bài giảng này hiện tại sử dụng tài liệu học dạng bài đọc.</p>
              </div>
            )}

            {/* Playback Speed Controller Bar (WBS 4.3.4) */}
            {(videoSrc || audioSrc) && (
              <div className="bg-slate-950/90 px-4 py-2.5 border-t border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2 text-slate-400 font-mono">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  <span>{formatTime(currentSeconds)}</span>
                  <span>/</span>
                  <span>{formatTime(lesson.duration_seconds || 0)}</span>
                </div>

                <div className="flex items-center space-x-1.5">
                  <span className="text-slate-400 text-[11px] mr-1 font-medium">Tốc độ phát:</span>
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      onClick={() => handleChangeSpeed(rate)}
                      className={`px-2.5 py-1 rounded-md font-semibold text-xs transition cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Left Column Content Tabs (Ngữ pháp & Transcript) */}
          <div className="bg-slate-800/60 rounded-3xl border border-slate-700/60 p-6 space-y-4">
            <div className="flex items-center space-x-4 border-b border-slate-700 pb-3">
              <button
                onClick={() => setActiveLeftTab('content')}
                className={`pb-1 text-sm font-semibold transition cursor-pointer border-b-2 ${
                  activeLeftTab === 'content'
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Nội dung bài học &amp; Ngữ pháp
              </button>

              <button
                onClick={() => setActiveLeftTab('transcript')}
                className={`pb-1 text-sm font-semibold transition cursor-pointer border-b-2 ${
                  activeLeftTab === 'transcript'
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Phụ đề song ngữ (Transcript)
              </button>
            </div>

            {/* Tab 1: Nội dung bài học */}
            {activeLeftTab === 'content' && (
              <div className="prose prose-invert max-w-none text-slate-300 text-sm leading-relaxed space-y-4">
                {lesson.content_html ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: lesson.content_html }}
                    className="space-y-3"
                  />
                ) : (
                  <p className="text-slate-500 italic">Nội dung văn bản chi tiết đang được chuẩn bị.</p>
                )}
              </div>
            )}

            {/* Tab 2: Phụ đề song ngữ (WBS 4.3.5) */}
            {activeLeftTab === 'transcript' && (
              <div className="space-y-3 text-sm text-slate-300">
                {lesson.transcript ? (
                  <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-700/50 space-y-2.5 font-mono text-xs leading-relaxed max-h-96 overflow-y-auto">
                    {lesson.transcript.split('\n').map((line, idx) => {
                      const trimmed = line.trim();
                      if (!trimmed) return null;

                      // Regex trích xuất mốc [mm:ss]
                      const match = trimmed.match(/^\[(\d{2}):(\d{2})\]/);
                      let targetSec = null;
                      if (match) {
                        targetSec = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
                      }

                      return (
                        <div
                          key={idx}
                          className="flex items-start space-x-2.5 hover:bg-slate-800/50 p-1.5 rounded-lg transition"
                        >
                          {targetSec !== null ? (
                            <button
                              onClick={() => handleSeekToTime(targetSec)}
                              className="text-blue-400 font-bold hover:underline shrink-0 cursor-pointer"
                              title="Tua tới mốc này"
                            >
                              [{formatTime(targetSec)}]
                            </button>
                          ) : (
                            <span className="text-slate-500 shrink-0">&bull;</span>
                          )}
                          <span className="text-slate-200">
                            {trimmed.replace(/^\[\d{2}:\d{2}\]/, '').trim()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-slate-500 italic">Bài giảng chưa tích hợp phụ đề song ngữ.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* CỘT PHẢI (Sổ tay ghi chú & Mục lục bài học) (1/3 width)           */}
        {/* ================================================================= */}
        <div className="space-y-6">
          <div className="bg-slate-800/60 rounded-3xl border border-slate-700/60 p-5 space-y-5">
            {/* Tab selector */}
            <div className="grid grid-cols-2 p-1 bg-slate-900 rounded-2xl text-xs font-semibold">
              <button
                onClick={() => setActiveRightTab('notes')}
                className={`py-2 rounded-xl transition cursor-pointer ${
                  activeRightTab === 'notes'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Ghi chú ({notes.length})
              </button>
              <button
                onClick={() => setActiveRightTab('lessons')}
                className={`py-2 rounded-xl transition cursor-pointer ${
                  activeRightTab === 'lessons'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Bài học ({courseLessons.length})
              </button>
            </div>

            {/* TAB 1: SỔ TAY GHI CHÚ (WBS 4.9 -> 4.11) */}
            {activeRightTab === 'notes' && (
              <div className="space-y-4">
                {/* Form Tạo Ghi Chú Mới */}
                <form onSubmit={handleSaveNewNote} className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300">Tạo ghi chú mới</span>
                    <button
                      type="button"
                      onClick={handleStartNewNote}
                      className="inline-flex items-center space-x-1 text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Tại {formatTime(currentSeconds)}</span>
                    </button>
                  </div>

                  <textarea
                    rows="3"
                    value={newNoteContent}
                    onChange={(e) => setNewNoteContent(e.target.value)}
                    placeholder={`Ghi chép kiến thức tại mốc ${formatTime(noteTimestamp)}...`}
                    className="w-full p-3 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  ></textarea>

                  <button
                    type="submit"
                    disabled={addingNote || !newNoteContent.trim()}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center justify-center space-x-1 transition cursor-pointer"
                  >
                    {addingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>Lưu ghi chú</span>
                  </button>
                </form>

                {/* Danh Sách Ghi Chú Đã Lưu */}
                <div className="pt-2 border-t border-slate-700/60 space-y-3 max-h-[400px] overflow-y-auto pr-1">
                  {notes.length === 0 ? (
                    <div className="text-center py-6 text-slate-500 text-xs">
                      Chưa có ghi chú nào cho bài giảng này. Hãy bắt đầu ghi chép kiến thức quan trọng!
                    </div>
                  ) : (
                    notes.map((note) => (
                      <div
                        key={note.id}
                        className="bg-slate-900/80 border border-slate-700/60 rounded-2xl p-3.5 space-y-2 hover:border-slate-600 transition"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            onClick={() => handleSeekToTime(note.video_timestamp_seconds)}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 rounded-md text-xs font-mono font-bold transition cursor-pointer"
                            title="Bấm để phát video tại mốc này"
                          >
                            <Clock className="w-3 h-3" />
                            <span>{formatTime(note.video_timestamp_seconds)}</span>
                          </button>

                          <div className="flex items-center space-x-1 text-slate-400">
                            {editingNoteId !== note.id && (
                              <>
                                <button
                                  onClick={() => handleStartEdit(note)}
                                  className="p-1 hover:text-blue-400 rounded-md transition cursor-pointer"
                                  title="Chỉnh sửa"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteNote(note.id)}
                                  className="p-1 hover:text-rose-400 rounded-md transition cursor-pointer"
                                  title="Xóa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {editingNoteId === note.id ? (
                          <div className="space-y-2">
                            <textarea
                              rows="2"
                              value={editingContent}
                              onChange={(e) => setEditingContent(e.target.value)}
                              className="w-full p-2 bg-slate-950 border border-slate-600 rounded-lg text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            <div className="flex justify-end space-x-1.5">
                              <button
                                onClick={() => setEditingNoteId(null)}
                                className="p-1 text-slate-400 hover:text-white rounded"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleSaveEdit(note.id)}
                                className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                            {note.note_content}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: DANH SÁCH BÀI HỌC KHÁC TRONG KHÓA HỌC */}
            {activeRightTab === 'lessons' && (
              <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                {courseLessons.map((l, index) => {
                  const isActive = String(l.id) === String(lessonId);

                  return (
                    <button
                      key={l.id}
                      onClick={() => navigate(`/courses/${courseId}/lessons/${l.id}`)}
                      className={`w-full text-left p-3 rounded-2xl flex items-center justify-between text-xs transition cursor-pointer border ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                          : 'bg-slate-900/60 text-slate-300 border-slate-800 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 truncate">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center font-bold text-[10px] shrink-0 ${
                            isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="font-medium truncate">{l.title}</span>
                      </div>

                      <div className="flex items-center space-x-1.5 text-[11px] opacity-75 shrink-0 ml-2">
                        {l.video_url ? (
                          <VideoIcon className="w-3.5 h-3.5" />
                        ) : (
                          <FileText className="w-3.5 h-3.5" />
                        )}
                        <span>{formatTime(l.duration_seconds || 0)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* PHÂN HỆ 10.0: HỎI ĐÁP & THẢO LUẬN BÀI HỌC (WBS 10.2 -> 10.7) */}
        <LessonDiscussionSection lessonId={lessonId} />
      </div>
    </div>
  );
};

export default LessonLearningPage;
