import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, UserPlus, X } from 'lucide-react';
import courseService from '../../services/courseService';
import adminUserApi from '../../services/adminUserApi';

const displayName = (t) => t.full_name || t.username || t.email;

/**
 * Admin phân công / bỏ phân công giáo viên phụ trách 1 khóa học.
 * onChanged(teachers) được gọi sau mỗi thay đổi để trang cha cập nhật danh sách.
 */
const AssignTeachersModal = ({ course, onClose, onChanged }) => {
  const [teachers, setTeachers] = useState(course.teachers || []);
  const [allTeachers, setAllTeachers] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let mounted = true;
    adminUserApi
      .getUsers({ role: 'Teacher', status: 'active', limit: 100 })
      .then((res) => mounted && setAllTeachers(res.data?.users || []))
      .catch((err) => toast.error(err.message || 'Không tải được danh sách giáo viên'))
      .finally(() => mounted && setLoadingList(false));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const available = useMemo(
    () => allTeachers.filter((t) => !teachers.some((x) => x.id === t.id)),
    [allTeachers, teachers]
  );

  const update = (next) => {
    setTeachers(next);
    onChanged(next);
  };

  const handleAssign = async () => {
    if (!selected) return;
    setBusyId('add');
    try {
      const res = await courseService.assignTeacher(course.id, Number(selected));
      update(res.teachers || []);
      setSelected('');
      toast.success('Đã phân công giáo viên');
    } catch (err) {
      toast.error(err.message || 'Phân công thất bại');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (teacher) => {
    if (!window.confirm(`Bỏ phân công ${displayName(teacher)} khỏi khóa "${course.title}"? Giáo viên này sẽ không sửa được khóa học nữa.`)) {
      return;
    }
    setBusyId(teacher.id);
    try {
      const res = await courseService.unassignTeacher(course.id, teacher.id);
      update(res.teachers || []);
      toast.success('Đã bỏ phân công');
    } catch (err) {
      toast.error(err.message || 'Bỏ phân công thất bại');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full max-h-[calc(100dvh-2rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">Giáo viên phụ trách</h3>
            <p className="text-xs text-slate-500 truncate">{course.title}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto overscroll-contain">
          {teachers.length === 0 ? (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Chưa có giáo viên phụ trách. Hiện chỉ Admin sửa được khóa học này.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {teachers.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-800 truncate">{displayName(t)}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {t.email} · {t.assignment === 'owner' ? 'Người tạo khóa' : 'Được phân công'}
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemove(t)}
                    disabled={busyId !== null}
                    className="shrink-0 text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === t.id ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Bỏ'}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 uppercase">Thêm giáo viên</label>
            <div className="flex gap-2">
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                disabled={loadingList || available.length === 0}
                className="flex-1 min-w-0 px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50"
              >
                <option value="">
                  {loadingList ? 'Đang tải…' : available.length === 0 ? 'Không còn giáo viên nào để thêm' : 'Chọn giáo viên'}
                </option>
                {available.map((t) => (
                  <option key={t.id} value={t.id}>
                    {displayName(t)} ({t.email})
                  </option>
                ))}
              </select>
              <button
                onClick={handleAssign}
                disabled={!selected || busyId !== null}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {busyId === 'add' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>Phân công</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssignTeachersModal;
