import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Plus,
  Trash2,
  Edit2,
  Search,
  BookOpen,
  Volume2,
  FileSpreadsheet,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  CheckCircle2
} from 'lucide-react';
import Navbar from '../../components/Navbar';
import vocabService from '../../services/vocabService';
import courseService from '../../services/courseService';
import useAuth from '../../hooks/useAuth';
import {
  playPronunciation,
  prefetchPronunciation,
  getFullMediaUrl,
  PRONUNCIATION_UNAVAILABLE_MESSAGE
} from '../../utils/audioUtils';

/** Phát âm, báo lỗi nếu máy không phát được (thay vì im lặng) */
const speak = async (word, audioUrl) => {
  if (!(await playPronunciation(word, audioUrl))) toast.error(PRONUNCIATION_UNAVAILABLE_MESSAGE, { id: 'pronunciation' });
};

const PART_OF_SPEECH_OPTIONS = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'preposition',
  'conjunction',
  'pronoun',
  'phrase',
  'idiom'
];

const ManageVocabPage = () => {

  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const [onlyMine, setOnlyMine] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [vocabularies, setVocabularies] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  // Bộ lọc
  const [keyword, setKeyword] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Bulk Delete
  const [selectedIds, setSelectedIds] = useState([]);

  // Modal Thêm / Sửa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVocab, setEditingVocab] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    word: '',
    partOfSpeech: 'noun',
    ipa: '',
    meaningVi: '',
    courseId: '',
    exampleEn: '',
    exampleVi: ''
  });
  const [imageFile, setImageFile] = useState(null);
  const [audioFile, setAudioFile] = useState(null);

  // Modal Import Excel
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [importCourseId, setImportCourseId] = useState('');
  const [importing, setImporting] = useState(false);

  // Tải danh sách khóa học
  useEffect(() => {
    const fetchCourses = async () => {
      try {
        const res = await courseService.getCourses({ limit: 100, includeUnpublished: true });
        setCourses(res.items || res.data || []);
      } catch (err) {
        console.warn('Lỗi tải khóa học:', err.message);
      }
    };
    fetchCourses();
  }, []);

  // Tải danh sách từ vựng
  useEffect(() => {
    let isMounted = true;

    const loadVocabularies = async () => {
      setLoading(true);
      try {
        const res = await vocabService.getVocabularies({
          page,
          limit: 15,
          keyword: keyword.trim() || undefined,
          courseId: selectedCourseId || undefined,
          mine: onlyMine ? 'true' : undefined
        });
        if (isMounted) {
          setVocabularies(res.items || []);
          setTotalPages(res.totalPages || 1);
          setTotalCount(res.totalCount || 0);
          setSelectedIds([]);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải từ vựng:', err);
          toast.error(err.message || 'Không thể tải danh sách từ vựng');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadVocabularies();

    return () => {
      isMounted = false;
    };
  }, [page, keyword, selectedCourseId, onlyMine, refreshTrigger]);

  // Chỉ gán / import vào khóa mình phụ trách (Admin: mọi khóa)
  const writableCourses = courses.filter((c) => c.can_manage !== false);
  const manageableVocabs = vocabularies.filter((v) => v.can_manage !== false);

  // Chọn/bỏ chọn checkbox
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(manageableVocabs.map((v) => v.id));
    } else {
      setSelectedIds([]);
    }
  };

  // Mở modal thêm mới
  const handleOpenCreateModal = () => {
    setEditingVocab(null);
    setFormData({
      word: '',
      partOfSpeech: 'noun',
      ipa: '',
      meaningVi: '',
      courseId: selectedCourseId || '',
      exampleEn: '',
      exampleVi: ''
    });
    setImageFile(null);
    setAudioFile(null);
    setIsModalOpen(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = (vocab) => {
    setEditingVocab(vocab);
    setFormData({
      word: vocab.word || '',
      partOfSpeech: vocab.part_of_speech || 'noun',
      ipa: vocab.ipa || '',
      meaningVi: vocab.meaning_vi || '',
      courseId: vocab.course_id || '',
      exampleEn: vocab.example_en || '',
      exampleVi: vocab.example_vi || ''
    });
    setImageFile(null);
    setAudioFile(null);
    setIsModalOpen(true);
  };

  // Lưu form Thêm / Sửa
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!formData.word.trim() || !formData.meaningVi.trim()) {
      toast.error('Vui lòng nhập Từ tiếng Anh và Nghĩa tiếng Việt');
      return;
    }

    setSubmitting(true);
    const data = new FormData();
    data.append('word', formData.word.trim());
    data.append('partOfSpeech', formData.partOfSpeech);
    data.append('ipa', formData.ipa.trim());
    data.append('meaningVi', formData.meaningVi.trim());
    if (formData.courseId) data.append('courseId', formData.courseId);
    if (formData.exampleEn) data.append('exampleEn', formData.exampleEn.trim());
    if (formData.exampleVi) data.append('exampleVi', formData.exampleVi.trim());

    if (imageFile) data.append('image', imageFile);
    if (audioFile) data.append('audio', audioFile);

    try {
      if (editingVocab) {
        await vocabService.updateVocab(editingVocab.id, data);
        toast.success('Cập nhật từ vựng thành công');
      } else {
        await vocabService.createVocab(data);
        toast.success('Thêm mới từ vựng thành công');
      }
      setIsModalOpen(false);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Lưu từ vựng thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  // Xóa 1 từ vựng
  const handleDeleteSingle = async (id, word) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa từ "${word}" khỏi hệ thống?`)) return;

    try {
      await vocabService.deleteVocab(id);
      toast.success('Xóa từ vựng thành công');
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Xóa từ vựng thất bại');
    }
  };

  // Xóa nhiều từ vựng (Bulk Delete)
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Bạn có chắc muốn xóa ${selectedIds.length} từ vựng đã chọn?`)) return;

    try {
      const res = await vocabService.bulkDeleteVocab(selectedIds);
      toast.success(`Đã xóa thành công ${res.deletedCount || selectedIds.length} từ vựng`);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err) {
      toast.error(err.message || 'Xóa nhiều từ vựng thất bại');
    }
  };

  const closeImportModal = () => {
    setIsImportModalOpen(false);
    setImportResult(null);
  };

  // Xử lý Import Excel
  const handleImportExcel = async (e) => {
    e.preventDefault();
    if (!excelFile) {
      toast.error('Vui lòng chọn file Excel để import');
      return;
    }

    setImporting(true);
    const data = new FormData();
    data.append('file', excelFile);
    if (importCourseId) data.append('courseId', importCourseId);

    try {
      const res = await vocabService.importExcel(data);
      const skipped = (res.skippedExistingCount || 0) + (res.duplicatesInFileCount || 0);
      setExcelFile(null);
      setRefreshTrigger((prev) => prev + 1);
      if (skipped === 0) {
        toast.success(`Đã thêm ${res.importedCount} từ mới`);
        setIsImportModalOpen(false);
      } else {
        // Có từ trùng: giữ modal mở để giáo viên xem từ nào bị bỏ qua
        setImportResult(res);
      }
    } catch (err) {
      toast.error(err.message || 'Import file thất bại');
    } finally {
      setImporting(false);
    }
  };

  // Tải file Excel mẫu (.csv)
  const handleDownloadSampleExcel = () => {
    const csvContent =
      'word,part_of_speech,ipa,meaning_vi,example_en,example_vi\n' +
      'perseverance,noun,/ˌpɜː.sɪˈvɪə.rəns/,sự kiên trì bền bỉ,"Through perseverance, he won.","Nhờ sự kiên trì, anh ấy đã chiến thắng."\n' +
      'resilience,noun,/rɪˈzɪl.jəns/,khả năng hồi phục nhanh chóng,"She showed great resilience.","Cô ấy đã thể hiện khả năng phục hồi tuyệt vời."\n' +
      'eloquent,adjective,/ˈel.ə.kwənt/,hùng biện lưu loát,"An eloquent speech.","Một bài phát biểu đầy hùng biện."';

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'mau_import_tu_vung.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Quản Trị Từ Vựng & Flashcard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Quản lý kho từ điển, import file Excel hàng loạt và phát âm chuẩn IPA
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedIds.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa {selectedIds.length} từ đã chọn</span>
              </button>
            )}

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Import Excel</span>
            </button>

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center space-x-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm từ vựng</span>
            </button>
          </div>
        </div>

        {/* Khung tìm kiếm & lọc */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo từ tiếng Anh hoặc nghĩa tiếng Việt..."
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            />
          </div>

          <div className="w-full sm:w-64">
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setPage(1);
              }}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition"
            >
              <option value="">Tất cả chủ đề</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          {!isAdmin && (
            <label className="w-full sm:w-auto inline-flex items-center gap-2 text-xs font-semibold text-slate-600 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => {
                  setOnlyMine(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Chỉ từ tôi được sửa
            </label>
          )}
        </div>

        {/* Bảng Dữ Liệu Từ Vựng */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <span className="text-xs text-slate-500 font-medium">Đang tải danh sách từ vựng...</span>
            </div>
          ) : vocabularies.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-700">Chưa có từ vựng nào</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Bấm vào nút "Thêm từ vựng" hoặc "Import Excel" để bổ sung danh sách từ cho học viên.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                    <th className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === manageableVocabs.length && manageableVocabs.length > 0}
                        disabled={manageableVocabs.length === 0}
                        onChange={handleSelectAll}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>
                    <th className="p-3">Từ vựng (Word)</th>
                    <th className="p-3">Loại từ</th>
                    <th className="p-3">Phiên âm IPA</th>
                    <th className="p-3">Nghĩa Tiếng Việt</th>
                    <th className="p-3">Ảnh & Audio</th>
                    <th className="p-3">Chủ đề</th>
                    <th className="p-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vocabularies.map((v) => {
                    const isSelected = selectedIds.includes(v.id);
                    const thumb = getFullMediaUrl(v.image_url);
                    const canManage = v.can_manage !== false;

                    return (
                      <tr
                        key={v.id}
                        className={`hover:bg-slate-50/80 transition ${isSelected ? 'bg-blue-50/50' : ''}`}
                      >
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!canManage}
                            onChange={() => handleToggleSelect(v.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900 text-sm flex items-center space-x-1.5">
                            <span>{v.word}</span>
                            <button
                              onMouseEnter={() => prefetchPronunciation(v.word, v.audio_url)}
                        onClick={() => speak(v.word, v.audio_url)}
                              title="Nghe phát âm"
                              className="p-1 text-blue-600 hover:bg-blue-50 rounded-md transition cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 font-medium text-slate-600 border border-slate-200 italic">
                            {v.part_of_speech || '—'}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-blue-600">
                          {v.ipa || '—'}
                        </td>
                        <td className="p-3 font-semibold text-slate-800">
                          {v.meaning_vi}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center space-x-2">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                className="w-8 h-8 rounded-lg object-cover border border-slate-200"
                              />
                            ) : (
                              <span className="text-slate-300 italic text-[11px]">Không ảnh</span>
                            )}
                            {v.audio_url ? (
                              <span className="text-emerald-600 text-[10px] bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200 font-bold">
                                MP3
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px] bg-slate-100 px-1.5 py-0.5 rounded-md">
                                TTS
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-slate-500 max-w-[140px]">
                          <div className="truncate">{v.course_title || 'Từ vựng chung'}</div>
                          {v.created_by_name && (
                            <div className="truncate text-[11px] text-slate-400" title={`Thêm bởi ${v.created_by_name}`}>
                              Thêm bởi {v.created_by === user?.id ? 'bạn' : v.created_by_name}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right space-x-1 whitespace-nowrap">
                          {canManage ? (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(v)}
                                title="Sửa từ vựng"
                                className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSingle(v.id, v.word)}
                                title="Xóa từ vựng"
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <span
                              title={
                                v.course_id
                                  ? 'Từ thuộc khóa học bạn không phụ trách'
                                  : 'Từ trong kho chung do người khác thêm'
                              }
                              className="inline-flex p-1.5 text-slate-300"
                            >
                              <Lock className="w-4 h-4" />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>
                Tổng cộng <strong>{totalCount}</strong> từ vựng &bull; Trang {page}/{totalPages}
              </span>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* MODAL THÊM / SỬA TỪ VỰNG */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-xl space-y-5 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingVocab ? 'Chỉnh Sửa Từ Vựng' : 'Thêm Mới Từ Vựng'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Word */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Từ tiếng Anh <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ví dụ: perseverance"
                    value={formData.word}
                    onChange={(e) => setFormData({ ...formData, word: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                {/* Part of speech */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Loại từ</label>
                  <select
                    value={formData.partOfSpeech}
                    onChange={(e) => setFormData({ ...formData, partOfSpeech: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    {PART_OF_SPEECH_OPTIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* IPA */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phiên âm IPA</label>
                  <input
                    type="text"
                    placeholder="ví dụ: /ˌpɜː.sɪˈvɪə.rəns/"
                    value={formData.ipa}
                    onChange={(e) => setFormData({ ...formData, ipa: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-mono"
                  />
                </div>

                {/* Course/Topic */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gán vào khóa học</label>
                  <select
                    value={formData.courseId}
                    onChange={(e) => setFormData({ ...formData, courseId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  >
                    <option value="">-- Từ vựng chung --</option>
                    {writableCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Meaning Vi */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nghĩa tiếng Việt <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: sự kiên trì, bền chí không nản lòng"
                  value={formData.meaningVi}
                  onChange={(e) => setFormData({ ...formData, meaningVi: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden font-medium"
                />
              </div>

              {/* Examples */}
              <div className="space-y-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Câu ví dụ tiếng Anh
                  </label>
                  <input
                    type="text"
                    placeholder="She persevered through all obstacles."
                    value={formData.exampleEn}
                    onChange={(e) => setFormData({ ...formData, exampleEn: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden italic"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Dịch nghĩa câu ví dụ
                  </label>
                  <input
                    type="text"
                    placeholder="Cô ấy đã kiên trì vượt qua mọi chướng ngại."
                    value={formData.exampleVi}
                    onChange={(e) => setFormData({ ...formData, exampleVi: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Files Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ảnh minh họa (JPG, PNG, WEBP)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files[0])}
                    className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Audio phát âm (MP3, WAV, M4A)
                  </label>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setAudioFile(e.target.files[0])}
                    className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold hover:file:bg-emerald-100 cursor-pointer"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer flex items-center space-x-1.5"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingVocab ? 'Lưu thay đổi' : 'Thêm từ vựng'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPORT EXCEL */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl space-y-5 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-bold text-slate-900">Import Từ Vựng Từ File Excel</h3>
              </div>
              <button
                onClick={closeImportModal}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {importResult ? (
              <ImportResultPanel result={importResult} onClose={closeImportModal} />
            ) : (
            <form onSubmit={handleImportExcel} className="space-y-4 text-xs">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-800">Cấu trúc các cột chuẩn:</span>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className="inline-flex items-center space-x-1 text-emerald-700 font-bold hover:underline cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải file mẫu (.csv)</span>
                  </button>
                </div>
                <p className="text-slate-600">
                  File Excel cần chứa các cột: <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300 font-bold">word</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">part_of_speech</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">ipa</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300 font-bold">meaning_vi</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">example_en</code>, <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-300">example_vi</code>.
                </p>
              </div>

              {/* Chọn khóa học gán */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Gán vào khóa học / chủ đề (Tùy chọn)
                </label>
                <p className="text-slate-400 mb-1">
                  Từ đã có trong khóa học (hoặc kho chung) đã chọn sẽ tự bỏ qua, không tạo bản trùng.
                </p>
                <select
                  value={importCourseId}
                  onChange={(e) => setImportCourseId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                >
                  <option value="">-- Từ vựng chung --</option>
                  {writableCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* File input */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Chọn file (.xlsx, .xls, .csv) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="file"
                  required
                  accept=".xlsx, .xls, .csv"
                  onChange={(e) => setExcelFile(e.target.files[0])}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold hover:file:bg-emerald-100 cursor-pointer border border-dashed border-slate-300 rounded-2xl p-3"
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeImportModal}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 font-semibold hover:bg-slate-50 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer flex items-center space-x-1.5"
                >
                  {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{importing ? 'Đang import dữ liệu...' : 'Bắt đầu Import'}</span>
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/** Kết quả import khi có từ bị bỏ qua vì trùng */
const ImportResultPanel = ({ result, onClose }) => {
  const groups = [
    [`Đã có sẵn trong ${result.scope}`, result.skippedExistingCount, result.skippedExisting],
    ['Lặp lại trong chính file', result.duplicatesInFileCount, result.duplicatesInFile],
  ].filter(([, count]) => count > 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <span className="font-semibold">
          {result.importedCount > 0 ? `Đã thêm ${result.importedCount} từ mới.` : 'Không có từ mới nào được thêm.'}
        </span>
      </div>

      {groups.map(([label, count, words]) => (
        <div key={label} className="space-y-1.5">
          <div className="font-bold text-slate-700">
            {label}: {count} từ (đã bỏ qua)
          </div>
          <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto overscroll-contain">
            {words.map((w) => (
              <span key={w} className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                {w}
              </span>
            ))}
            {count > words.length && <span className="text-slate-400">… và {count - words.length} từ khác</span>}
          </div>
        </div>
      ))}

      <div className="flex justify-end pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl cursor-pointer"
        >
          Đóng
        </button>
      </div>
    </div>
  );
};

export default ManageVocabPage;
