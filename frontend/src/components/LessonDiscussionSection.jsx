import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  MessageSquare,
  Send,
  Image as ImageIcon,
  X,
  Edit2,
  Trash2,
  CornerDownRight,
  GraduationCap,
  Shield,
  Loader2,
  Check,
  Maximize2
} from 'lucide-react';
import useAuth from '../hooks/useAuth';
import discussionService from '../services/discussionService';
import { getFullMediaUrl } from '../utils/audioUtils';

const formatDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const pad = (n) => String(n).padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const mins = pad(d.getMinutes());
  return `${hours}:${mins} - ${day}/${month}/${year}`;
};

const RoleBadge = ({ role }) => {
  if (role === 'Teacher') {
    return (
      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
        <GraduationCap className="w-3 h-3" />
        <span>Giảng viên</span>
      </span>
    );
  }
  if (role === 'Admin') {
    return (
      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/20 text-purple-400 border border-purple-500/30">
        <Shield className="w-3 h-3" />
        <span>Quản trị viên</span>
      </span>
    );
  }
  return (
    <span className="text-[11px] text-slate-400 font-medium">Học viên</span>
  );
};

const LessonDiscussionSection = ({ lessonId }) => {
  const { user } = useAuth();

  const [discussions, setDiscussions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // Form gửi bình luận mới
  const [newContent, setNewContent] = useState('');
  const [newFile, setNewFile] = useState(null);
  const [newFilePreview, setNewFilePreview] = useState(null);
  const [submittingNew, setSubmittingNew] = useState(false);
  const newFileInputRef = useRef(null);

  // Trạng thái trả lời (Reply)
  const [replyingCommentId, setReplyingCommentId] = useState(null);
  const [replyContent, setReplyContent] = useState('');
  const [replyFile, setReplyFile] = useState(null);
  const [replyFilePreview, setReplyFilePreview] = useState(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const replyFileInputRef = useRef(null);

  // Trạng thái chỉnh sửa (Edit)
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editFile, setEditFile] = useState(null);
  const [editFilePreview, setEditFilePreview] = useState(null);
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const editFileInputRef = useRef(null);

  // Lightbox xem ảnh kích thước lớn
  const [lightboxImage, setLightboxImage] = useState(null);

  // Tải danh sách thảo luận
  useEffect(() => {
    let isMounted = true;

    const fetchDiscussions = async () => {
      if (!lessonId) return;
      setLoading(true);
      try {
        const res = await discussionService.getDiscussionsByLesson(lessonId);
        if (isMounted) {
          setDiscussions(res.data || []);
          setTotalCount(res.total || 0);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi khi tải thảo luận bài học:', err);
          toast.error(err.message || 'Không thể tải thảo luận');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDiscussions();

    return () => {
      isMounted = false;
    };
  }, [lessonId]);

  // Xử lý chọn ảnh đính kèm cho bình luận mới
  const handleSelectNewImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/^image\/(jpeg|jpg|png|webp)$/)) {
      toast.error('Chỉ chấp nhận file ảnh định dạng JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Kích thước file ảnh không được vượt quá 5MB');
      return;
    }

    setNewFile(file);
    setNewFilePreview(URL.createObjectURL(file));
  };

  const handleClearNewImage = () => {
    if (newFilePreview) URL.revokeObjectURL(newFilePreview);
    setNewFile(null);
    setNewFilePreview(null);
    if (newFileInputRef.current) newFileInputRef.current.value = '';
  };

  // Gửi bình luận mới
  const handleCreateDiscussion = async (e) => {
    e.preventDefault();
    if (!newContent.trim()) {
      toast.error('Vui lòng nhập nội dung câu hỏi hoặc bình luận');
      return;
    }

    setSubmittingNew(true);
    try {
      let payload;
      if (newFile) {
        const formData = new FormData();
        formData.append('content', newContent.trim());
        formData.append('attachment', newFile);
        payload = formData;
      } else {
        payload = { content: newContent.trim() };
      }

      const res = await discussionService.createDiscussion(lessonId, payload);
      const createdItem = res.data;

      // Thêm bình luận mới vào đầu danh sách
      setDiscussions((prev) => [createdItem, ...prev]);
      setTotalCount((prev) => prev + 1);

      // Reset form
      setNewContent('');
      handleClearNewImage();
      toast.success('Đã gửi câu hỏi thảo luận thành công!');
    } catch (err) {
      console.error('Lỗi gửi thảo luận:', err);
      toast.error(err.message || 'Gửi thảo luận thất bại');
    } finally {
      setSubmittingNew(false);
    }
  };

  // Mở ô trả lời
  const handleOpenReply = (commentId) => {
    setReplyingCommentId(commentId);
    setReplyContent('');
    setReplyFile(null);
    setReplyFilePreview(null);
    setEditingCommentId(null);
  };

  const handleCancelReply = () => {
    if (replyFilePreview) URL.revokeObjectURL(replyFilePreview);
    setReplyingCommentId(null);
    setReplyContent('');
    setReplyFile(null);
    setReplyFilePreview(null);
  };

  const handleSelectReplyImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/^image\/(jpeg|jpg|png|webp)$/)) {
      toast.error('Chỉ chấp nhận file ảnh JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh tối đa 5MB');
      return;
    }

    setReplyFile(file);
    setReplyFilePreview(URL.createObjectURL(file));
  };

  // Gửi câu trả lời
  const handleSendReply = async (commentId) => {
    if (!replyContent.trim()) {
      toast.error('Vui lòng nhập nội dung câu trả lời');
      return;
    }

    setSubmittingReply(true);
    try {
      let payload;
      if (replyFile) {
        const formData = new FormData();
        formData.append('content', replyContent.trim());
        formData.append('attachment', replyFile);
        payload = formData;
      } else {
        payload = { content: replyContent.trim() };
      }

      const res = await discussionService.replyDiscussion(commentId, payload);
      const replyData = res.data;

      // Gắn reply vào root comment tương ứng trong state
      setDiscussions((prev) =>
        prev.map((item) => {
          if (item.id === commentId) {
            return {
              ...item,
              replies: [...(item.replies || []), replyData]
            };
          }
          return item;
        })
      );
      setTotalCount((prev) => prev + 1);

      handleCancelReply();
      toast.success('Đã gửi câu trả lời thành công!');
    } catch (err) {
      console.error('Lỗi gửi trả lời:', err);
      toast.error(err.message || 'Gửi trả lời thất bại');
    } finally {
      setSubmittingReply(false);
    }
  };

  // Mở ô chỉnh sửa
  const handleOpenEdit = (comment) => {
    setEditingCommentId(comment.id);
    setEditContent(comment.content || '');
    setEditFile(null);
    setEditFilePreview(null);
    setReplyingCommentId(null);
  };

  const handleCancelEdit = () => {
    if (editFilePreview) URL.revokeObjectURL(editFilePreview);
    setEditingCommentId(null);
    setEditContent('');
    setEditFile(null);
    setEditFilePreview(null);
  };

  const handleSelectEditImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/^image\/(jpeg|jpg|png|webp)$/)) {
      toast.error('Chỉ chấp nhận file ảnh JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Dung lượng ảnh tối đa 5MB');
      return;
    }

    setEditFile(file);
    setEditFilePreview(URL.createObjectURL(file));
  };

  // Lưu chỉnh sửa
  const handleSaveEdit = async (commentId, isReply = false, parentId = null) => {
    if (!editContent.trim()) {
      toast.error('Nội dung bình luận không được để trống');
      return;
    }

    setSubmittingEdit(true);
    try {
      let payload;
      if (editFile) {
        const formData = new FormData();
        formData.append('content', editContent.trim());
        formData.append('attachment', editFile);
        payload = formData;
      } else {
        payload = { content: editContent.trim() };
      }

      const res = await discussionService.updateDiscussion(commentId, payload);
      const updatedData = res.data;

      // Cập nhật lại trong state
      setDiscussions((prev) =>
        prev.map((root) => {
          if (!isReply && root.id === commentId) {
            return { ...root, ...updatedData, replies: root.replies };
          }
          if (isReply && root.id === parentId) {
            return {
              ...root,
              replies: (root.replies || []).map((rep) =>
                rep.id === commentId ? { ...rep, ...updatedData } : rep
              )
            };
          }
          return root;
        })
      );

      handleCancelEdit();
      toast.success('Đã cập nhật bình luận thành công!');
    } catch (err) {
      console.error('Lỗi sửa bình luận:', err);
      toast.error(err.message || 'Cập nhật thất bại');
    } finally {
      setSubmittingEdit(false);
    }
  };

  // Xóa bình luận
  const handleDeleteComment = async (commentId, isReply = false, parentId = null) => {
    const confirmMessage = isReply
      ? 'Bạn có chắc chắn muốn xóa câu trả lời này?'
      : 'Bạn có chắc chắn muốn xóa thảo luận này? Các câu trả lời liên quan cũng sẽ bị xóa.';

    if (!window.confirm(confirmMessage)) return;

    try {
      await discussionService.deleteDiscussion(commentId);

      if (!isReply) {
        // Xóa root comment
        const target = discussions.find((d) => d.id === commentId);
        const subCount = 1 + (target?.replies?.length || 0);
        setDiscussions((prev) => prev.filter((d) => d.id !== commentId));
        setTotalCount((prev) => Math.max(0, prev - subCount));
      } else {
        // Xóa reply bên trong root comment
        setDiscussions((prev) =>
          prev.map((root) => {
            if (root.id === parentId) {
              return {
                ...root,
                replies: (root.replies || []).filter((r) => r.id !== commentId)
              };
            }
            return root;
          })
        );
        setTotalCount((prev) => Math.max(0, prev - 1));
      }

      toast.success('Đã xóa bình luận thành công');
    } catch (err) {
      console.error('Lỗi khi xóa bình luận:', err);
      toast.error(err.message || 'Xóa bình luận thất bại');
    }
  };

  const isTeacherOrAdmin = user && ['Teacher', 'Admin'].includes(user.role);

  return (
    <div className="mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-600/20 text-blue-400 rounded-2xl border border-blue-500/30">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Hỏi đáp & Thảo luận bài học
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-blue-400 border border-slate-700">
              {totalCount} câu hỏi
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
            Thảo luận các điểm ngữ pháp, phát âm và hỏi đáp thắc mắc cùng Giảng viên và cộng đồng học viên.
          </p>
        </div>
      </div>

      {/* 1. KHUNG NHẬP CÂU HỎI / BÌNH LUẬN MỚI (WBS 10.3, 10.4) */}
      <div className="mt-6 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5">
        <form onSubmit={handleCreateDiscussion}>
          <div className="flex items-start space-x-3">
            <div className="w-9 h-9 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-sm shrink-0">
              {user?.username ? user.username.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="flex-1 space-y-3">
              <textarea
                rows="3"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Đặt câu hỏi hoặc chia sẻ thắc mắc về bài giảng này... (Ví dụ: Thầy giải thích rõ hơn cấu trúc ở phút 03:15 được không ạ?)"
                className="w-full bg-slate-900 border border-slate-700/80 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
              />

              {/* Xem trước ảnh đính kèm (WBS 10.4.2) */}
              {newFilePreview && (
                <div className="relative inline-block border border-slate-700 rounded-xl overflow-hidden bg-slate-900">
                  <img
                    src={newFilePreview}
                    alt="Preview đính kèm"
                    className="max-h-36 max-w-xs object-cover rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleClearNewImage}
                    className="absolute top-1.5 right-1.5 p-1 bg-slate-900/80 hover:bg-rose-600 text-white rounded-full transition"
                    title="Xóa ảnh"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="p-1.5 text-[11px] text-slate-400 bg-slate-950/90 truncate max-w-xs">
                    {newFile?.name}
                  </div>
                </div>
              )}

              {/* Nút tác vụ */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center space-x-2">
                  <input
                    type="file"
                    ref={newFileInputRef}
                    onChange={handleSelectNewImage}
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => newFileInputRef.current?.click()}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition cursor-pointer border border-slate-700/60"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                    <span>{newFile ? 'Đổi ảnh chụp bài tập' : 'Đính kèm ảnh/Screenshot'}</span>
                  </button>
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    (JPG, PNG, WEBP tối đa 5MB)
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submittingNew || !newContent.trim()}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md transition cursor-pointer"
                >
                  {submittingNew ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang gửi...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Gửi câu hỏi</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* 2. DANH SÁCH THẢO LUẬN PHÂN CẤP (WBS 10.2) */}
      <div className="mt-8 space-y-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
            <p className="text-sm">Đang tải thảo luận bài học...</p>
          </div>
        ) : discussions.length === 0 ? (
          <div className="text-center py-12 border border-dashed border-slate-800 rounded-2xl bg-slate-950/30">
            <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-300">Chưa có thảo luận nào</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Hãy là người đầu tiên đặt câu hỏi để Giảng viên và các học viên khác cùng giải đáp nhé!
            </p>
          </div>
        ) : (
          discussions.map((comment) => {
            const isOwner = user && user.id === comment.user_id;
            const canDelete = isOwner || isTeacherOrAdmin;
            const isEditing = editingCommentId === comment.id;
            const isReplying = replyingCommentId === comment.id;

            return (
              <div
                key={comment.id}
                className="bg-slate-950/50 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 hover:border-slate-700/80 transition"
              >
                {/* Header Bình luận gốc */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-blue-400 font-bold text-xs">
                      {comment.username ? comment.username.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-semibold text-white">
                          {comment.username}
                        </span>
                        <RoleBadge role={comment.role} />
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {formatDateTime(comment.created_at)}
                      </span>
                    </div>
                  </div>

                  {/* Nút sửa / xóa bình luận gốc */}
                  {!isEditing && (
                    <div className="flex items-center space-x-1">
                      {isOwner && (
                        <button
                          onClick={() => handleOpenEdit(comment)}
                          className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                          title="Chỉnh sửa bình luận"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => handleDeleteComment(comment.id, false)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition cursor-pointer"
                          title={isTeacherOrAdmin && !isOwner ? 'Kiểm duyệt: Xóa thảo luận' : 'Xóa thảo luận'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Nội dung bình luận gốc (hoặc form chỉnh sửa) */}
                {isEditing ? (
                  <div className="space-y-3 bg-slate-900/90 p-3.5 rounded-xl border border-slate-700">
                    <textarea
                      rows="3"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />

                    {editFilePreview && (
                      <div className="relative inline-block border border-slate-700 rounded-lg overflow-hidden">
                        <img
                          src={editFilePreview}
                          alt="Edit preview"
                          className="max-h-28 object-cover rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditFile(null);
                            setEditFilePreview(null);
                          }}
                          className="absolute top-1 right-1 p-1 bg-slate-900 text-white rounded-full"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <input
                          type="file"
                          ref={editFileInputRef}
                          onChange={handleSelectEditImage}
                          accept="image/png,image/jpeg,image/jpg,image/webp"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => editFileInputRef.current?.click()}
                          className="text-xs text-blue-400 hover:underline flex items-center space-x-1"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Thay đổi ảnh đính kèm</span>
                        </button>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={handleCancelEdit}
                          className="px-3 py-1.5 text-xs text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
                        >
                          Hủy
                        </button>
                        <button
                          onClick={() => handleSaveEdit(comment.id, false)}
                          disabled={submittingEdit || !editContent.trim()}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 transition"
                        >
                          {submittingEdit ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>Lưu</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {comment.content}
                    </p>

                    {/* Hình ảnh đính kèm (WBS 10.4) */}
                    {comment.attachment_image_url && (
                      <div className="mt-2">
                        <div
                          onClick={() => setLightboxImage(getFullMediaUrl(comment.attachment_image_url))}
                          className="relative inline-block group cursor-pointer border border-slate-700/80 rounded-xl overflow-hidden hover:border-blue-500 transition"
                        >
                          <img
                            src={getFullMediaUrl(comment.attachment_image_url)}
                            alt="Ảnh đính kèm"
                            className="max-h-52 max-w-md object-cover rounded-xl transition group-hover:scale-102"
                          />
                          <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition text-white text-xs font-medium space-x-1">
                            <Maximize2 className="w-4 h-4" />
                            <span>Phóng to</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Nút Trả lời (WBS 10.5) */}
                    <div className="pt-2 flex items-center space-x-4 border-t border-slate-900">
                      <button
                        onClick={() => handleOpenReply(comment.id)}
                        className="inline-flex items-center space-x-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 transition cursor-pointer"
                      >
                        <CornerDownRight className="w-3.5 h-3.5" />
                        <span>Trả lời</span>
                      </button>
                    </div>
                  </>
                )}

                {/* 3. KHUNG TRẢ LỜI LỒNG NHAU (NESTED REPLY FORM - WBS 10.5) */}
                {isReplying && (
                  <div className="ml-4 sm:ml-8 mt-3 bg-slate-900/90 border border-slate-700 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-blue-400 flex items-center space-x-1">
                        <CornerDownRight className="w-3 h-3" />
                        <span>Trả lời cho @{comment.username}</span>
                      </span>
                      <button
                        onClick={handleCancelReply}
                        className="p-1 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <textarea
                      rows="2"
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      placeholder="Nhập câu trả lời của bạn..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />

                    {replyFilePreview && (
                      <div className="relative inline-block border border-slate-700 rounded-lg overflow-hidden">
                        <img
                          src={replyFilePreview}
                          alt="Reply preview"
                          className="max-h-24 object-cover rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setReplyFile(null);
                            setReplyFilePreview(null);
                          }}
                          className="absolute top-1 right-1 p-1 bg-slate-900 text-white rounded-full"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <div>
                        <input
                          type="file"
                          ref={replyFileInputRef}
                          onChange={handleSelectReplyImage}
                          accept="image/png,image/jpeg,image/jpg,image/webp"
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => replyFileInputRef.current?.click()}
                          className="inline-flex items-center space-x-1 text-xs text-slate-400 hover:text-white"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                          <span>{replyFile ? 'Đổi ảnh' : 'Kèm ảnh minh họa'}</span>
                        </button>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={handleCancelReply}
                          className="px-2.5 py-1 text-xs text-slate-400 hover:text-white rounded"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendReply(comment.id)}
                          disabled={submittingReply || !replyContent.trim()}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
                        >
                          {submittingReply ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Gửi trả lời</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. DANH SÁCH CÁC CÂU TRẢ LỜI CON (REPLIES LIST - WBS 10.2) */}
                {comment.replies && comment.replies.length > 0 && (
                  <div className="ml-4 sm:ml-8 mt-4 pt-4 border-l-2 border-slate-800 pl-4 space-y-4">
                    {comment.replies.map((reply) => {
                      const isReplyOwner = user && user.id === reply.user_id;
                      const canDeleteReply = isReplyOwner || isTeacherOrAdmin;
                      const isReplyEditing = editingCommentId === reply.id;

                      return (
                        <div
                          key={reply.id}
                          className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center space-x-2.5">
                              <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-blue-400 font-bold text-xs">
                                {reply.username ? reply.username.charAt(0).toUpperCase() : 'U'}
                              </div>
                              <div>
                                <div className="flex items-center space-x-2">
                                  <span className="text-xs font-semibold text-white">
                                    {reply.username}
                                  </span>
                                  <RoleBadge role={reply.role} />
                                </div>
                                <span className="text-[10px] text-slate-500">
                                  {formatDateTime(reply.created_at)}
                                </span>
                              </div>
                            </div>

                            {!isReplyEditing && (
                              <div className="flex items-center space-x-1">
                                {isReplyOwner && (
                                  <button
                                    onClick={() => handleOpenEdit(reply)}
                                    className="p-1 text-slate-400 hover:text-blue-400 rounded transition cursor-pointer"
                                    title="Chỉnh sửa câu trả lời"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                  </button>
                                )}
                                {canDeleteReply && (
                                  <button
                                    onClick={() => handleDeleteComment(reply.id, true, comment.id)}
                                    className="p-1 text-slate-400 hover:text-rose-400 rounded transition cursor-pointer"
                                    title={isTeacherOrAdmin && !isReplyOwner ? 'Kiểm duyệt: Xóa trả lời' : 'Xóa trả lời'}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {isReplyEditing ? (
                            <div className="space-y-2 bg-slate-950 p-2.5 rounded-lg border border-slate-700">
                              <textarea
                                rows="2"
                                value={editContent}
                                onChange={(e) => setEditContent(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />

                              <div className="flex justify-end space-x-2">
                                <button
                                  onClick={handleCancelEdit}
                                  className="px-2 py-1 text-xs text-slate-400 hover:text-white rounded"
                                >
                                  Hủy
                                </button>
                                <button
                                  onClick={() => handleSaveEdit(reply.id, true, comment.id)}
                                  disabled={submittingEdit || !editContent.trim()}
                                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                                >
                                  Lưu
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                                {reply.content}
                              </p>

                              {reply.attachment_image_url && (
                                <div className="mt-1.5">
                                  <div
                                    onClick={() => setLightboxImage(getFullMediaUrl(reply.attachment_image_url))}
                                    className="relative inline-block group cursor-pointer border border-slate-700 rounded-lg overflow-hidden hover:border-blue-500 transition"
                                  >
                                    <img
                                      src={getFullMediaUrl(reply.attachment_image_url)}
                                      alt="Ảnh đính kèm"
                                      className="max-h-36 max-w-xs object-cover rounded-lg"
                                    />
                                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition text-white text-[11px] font-medium space-x-1">
                                      <Maximize2 className="w-3.5 h-3.5" />
                                      <span>Phóng to</span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 5. LIGHTBOX MODAL XEM ẢNH FULLSCREEN */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-950 border border-slate-800 rounded-2xl p-2 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute top-4 right-4 p-2 bg-slate-900/90 text-white rounded-full hover:bg-rose-600 transition z-10"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="Ảnh phóng to"
              className="max-h-[85vh] w-auto max-w-full object-contain rounded-xl mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default LessonDiscussionSection;
