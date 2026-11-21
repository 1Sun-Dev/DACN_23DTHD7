import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  User,
  Mail,
  Phone,
  Target,
  Flame,
  Award,
  BookOpen,
  FileQuestion,
  KeyRound,
  Camera,
  CheckCircle2,
  Clock,
  ShieldCheck,
  GraduationCap,
  UserCheck,
  Eye,
  EyeOff,
  Download,
  ArrowRight,
  ExternalLink,
  Loader2,
  Calendar,
  Lock,
  Sparkles,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import useAuth from '../hooks/useAuth';
import profileService from '../services/profileService';
import getFullMediaUrl from '../utils/mediaUtils';

const LEVELS = [
  { value: 'A1', label: 'A1 - Mới bắt đầu (Beginner)' },
  { value: 'A2', label: 'A2 - Sơ cấp (Elementary)' },
  { value: 'B1', label: 'B1 - Trung cấp (Intermediate)' },
  { value: 'B2', label: 'B2 - Trung cao cấp (Upper-Intermediate)' },
  { value: 'C1', label: 'C1 - Cao cấp (Advanced)' },
  { value: 'C2', label: 'C2 - Thành thạo (Proficient)' },
  { value: 'TOEIC', label: 'TOEIC - Luyện thi chứng chỉ' },
  { value: 'IELTS', label: 'IELTS - Luyện thi học thuật' }
];

const QUICK_GOAL_PRESETS = [15, 30, 45, 60, 90];

const ProfilePage = () => {
  const { user: authUser, updateUser } = useAuth();

  const [activeTab, setActiveTab] = useState('info'); // 'info' | 'courses' | 'exams' | 'certs' | 'password'
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState(null);

  // Form State: Thông tin cá nhân & Mục tiêu
  const [formInfo, setFormInfo] = useState({
    full_name: '',
    phone: '',
    current_level: 'A1',
    daily_goal_minutes: 30
  });
  const [savingInfo, setSavingInfo] = useState(false);

  // Form State: Đổi mật khẩu
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [changingPass, setChangingPass] = useState(false);

  // Avatar Upload State
  const fileInputRef = useRef(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Load Profile Data
  const loadProfile = async () => {
    try {
      setLoading(true);
      const res = await profileService.getProfile();
      // res có thể là { success: true, data: { ... } } hoặc đã được unwrap thành { user, learnerProfile, ... }
      const data = res?.data?.user ? res.data : res?.user ? res : res?.data || res;
      setProfileData(data);

      if (data) {
        setFormInfo({
          full_name: data.user?.full_name || '',
          phone: data.user?.phone || '',
          current_level: data.learnerProfile?.current_level || 'A1',
          daily_goal_minutes: data.learnerProfile?.daily_goal_minutes || 30
        });
      }
    } catch (err) {
      console.error('Lỗi tải thông tin hồ sơ:', err);
      toast.error(err.message || 'Không thể tải thông tin hồ sơ cá nhân');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  // Xử lý Upload Avatar
  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      toast.error('Vui lòng chọn ảnh định dạng JPG, PNG hoặc WEBP');
      return;
    }

    // Validate file size (3MB)
    if (file.size > 3 * 1024 * 1024) {
      toast.error('Dung lượng ảnh tối đa là 3MB');
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);

    setUploadingAvatar(true);
    try {
      const res = await profileService.uploadAvatar(formData);
      const resData = res.data || res;
      const newAvatarUrl = resData.avatar_url;

      // Cập nhật State nội bộ
      setProfileData((prev) => ({
        ...prev,
        user: {
          ...prev.user,
          avatar_url: newAvatarUrl
        }
      }));

      // Cập nhật AuthContext và localStorage ngay lập tức
      updateUser({ avatar_url: newAvatarUrl });

      toast.success('Cập nhật ảnh đại diện thành công! 🎉');
    } catch (err) {
      toast.error(err.message || 'Không thể tải lên ảnh đại diện');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Xử lý Lưu thông tin cá nhân & mục tiêu
  const handleSaveInfo = async (e) => {
    e.preventDefault();

    if (formInfo.phone && !/^[0-9+\s\-()]{8,15}$/.test(formInfo.phone.trim())) {
      toast.error('Số điện thoại không hợp lệ (từ 8 đến 15 chữ số)');
      return;
    }

    if (formInfo.daily_goal_minutes < 5 || formInfo.daily_goal_minutes > 300) {
      toast.error('Mục tiêu học mỗi ngày phải từ 5 đến 300 phút');
      return;
    }

    setSavingInfo(true);
    try {
      const res = await profileService.updateProfile({
        full_name: formInfo.full_name,
        phone: formInfo.phone,
        daily_goal_minutes: Number(formInfo.daily_goal_minutes),
        current_level: formInfo.current_level
      });

      const updatedData = res.data || res;
      setProfileData(updatedData);

      // Cập nhật tên vào AuthContext để Navbar phản ánh ngay
      updateUser({
        full_name: formInfo.full_name
      });

      toast.success('Lưu thông tin hồ sơ & mục tiêu học tập thành công! ✅');
    } catch (err) {
      toast.error(err.message || 'Lỗi khi lưu thông tin');
    } finally {
      setSavingInfo(false);
    }
  };

  // Xử lý Đổi mật khẩu
  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (!passwordForm.currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại');
      return;
    }

    if (!passwordForm.newPassword || passwordForm.newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }

    setChangingPass(true);
    try {
      const res = await profileService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });

      toast.success(res.message || 'Đổi mật khẩu thành công! 🔐');
      setPasswordForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
    } catch (err) {
      toast.error(err.message || 'Không thể đổi mật khẩu');
    } finally {
      setChangingPass(false);
    }
  };

  // Xuất file PDF chứng nhận bằng jsPDF
  const handleExportPDF = (cert) => {
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4' // 297mm x 210mm
      });

      // Viền khung chứng nhận kép màu xanh và vàng kim
      doc.setDrawColor(37, 99, 235); // Blue
      doc.setLineWidth(2);
      doc.rect(10, 10, 277, 190);

      doc.setDrawColor(217, 119, 6); // Amber Gold
      doc.setLineWidth(0.8);
      doc.rect(13, 13, 271, 184);

      // Tên Đơn vị cấp chứng nhận
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(30, 41, 59);
      doc.text('TRUNG TAM TIENG ANH ENGLISH LEARN PLATFORM', 148.5, 30, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Standardized English Language Proficiency Certification', 148.5, 36, { align: 'center' });

      // Tiêu đề chứng nhận
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(29, 78, 216);
      doc.text('CERTIFICATE OF COMPLETION', 148.5, 55, { align: 'center' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(12);
      doc.setTextColor(71, 85, 105);
      doc.text('This is to proudly certify that', 148.5, 68, { align: 'center' });

      // Tên học viên
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(24);
      doc.setTextColor(15, 23, 42);
      const studentName =
        profileData?.user?.full_name ||
        profileData?.user?.username ||
        authUser?.full_name ||
        authUser?.username ||
        'Learner';
      doc.text(studentName.toUpperCase(), 148.5, 82, { align: 'center' });

      // Khóa học hoàn thành
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(71, 85, 105);
      doc.text('has successfully fulfilled the comprehensive requirements and curriculum for', 148.5, 96, {
        align: 'center'
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(2, 132, 199);
      doc.text(cert.course_title || 'English Language Program', 148.5, 110, { align: 'center' });

      // Điểm số tốt nghiệp
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(51, 65, 85);
      const scoreStr = `Graduation Score: ${cert.average_score || 85.0} / 100`;
      doc.text(scoreStr, 148.5, 124, { align: 'center' });

      // Mã chứng nhận và Ngày cấp
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Certificate Code: ${cert.certificate_code}`, 40, 155);

      const issueDate = cert.issued_at
        ? new Date(cert.issued_at).toLocaleDateString('vi-VN')
        : new Date().toLocaleDateString('vi-VN');
      doc.text(`Issue Date: ${issueDate}`, 257, 155, { align: 'right' });

      // Chữ ký đại diện
      doc.setDrawColor(148, 163, 184);
      doc.line(40, 172, 95, 172);
      doc.line(202, 172, 257, 172);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text('Academic Director', 67.5, 178, { align: 'center' });
      doc.text('Platform Instructor', 229.5, 178, { align: 'center' });

      doc.save(`Certificate_${cert.certificate_code}.pdf`);
      toast.success('Đã tải xuống file chứng nhận PDF thành công! 📜');
    } catch (err) {
      console.error('Lỗi xuất PDF:', err);
      toast.error('Không thể tạo file PDF chứng nhận');
    }
  };

  const user = profileData?.user || authUser || {};
  const learner = profileData?.learnerProfile || {
    daily_goal_minutes: 30,
    current_streak: 0,
    current_level: 'A1'
  };
  const enrolledCourses = Array.isArray(profileData?.enrolledCourses) ? profileData.enrolledCourses : [];
  const examAttempts = Array.isArray(profileData?.examAttempts) ? profileData.examAttempts : [];
  const certificates = Array.isArray(profileData?.certificates) ? profileData.certificates : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            <p className="text-slate-500 font-medium text-sm">Đang tải thông tin hồ sơ của bạn...</p>
          </div>
        ) : !profileData && !authUser ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-xs space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Không thể kết nối đến máy chủ</h3>
            <p className="text-sm text-slate-500">
              Vui lòng kiểm tra lại kết nối mạng hoặc đảm bảo Backend API đang hoạt động bình thường.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={loadProfile}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
              >
                Thử tải lại
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* ============================================================ */}
            {/* KHỐI HEADER PROFILE HIỆN ĐẠI (Avatar, Badges, Streak, Level) */}
            {/* ============================================================ */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs relative overflow-hidden">
              {/* Background Accent Gradients */}
              <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-blue-100/60 via-indigo-50/40 to-transparent rounded-full blur-3xl -z-0 pointer-events-none" />

              <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6">
                {/* Khối Ảnh Đại Diện Avatar có nút Camera */}
                <div className="relative group shrink-0">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full ring-4 ring-white shadow-md overflow-hidden bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center text-3xl font-extrabold select-none">
                    {user?.avatar_url ? (
                      <img
                        src={getFullMediaUrl(user.avatar_url)}
                        alt={user.full_name || user.username}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <span>
                        {user?.full_name
                          ? user.full_name.charAt(0).toUpperCase()
                          : user?.username
                          ? user.username.charAt(0).toUpperCase()
                          : 'U'}
                      </span>
                    )}

                    {uploadingAvatar && (
                      <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white backdrop-blur-xs">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span className="text-[10px] mt-1 font-medium">Đang tải...</span>
                      </div>
                    )}
                  </div>

                  {/* Nút Đổi ảnh đại diện */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute bottom-1 right-1 p-2 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-md transition-all duration-200 transform group-hover:scale-110 cursor-pointer disabled:opacity-50"
                    title="Thay đổi ảnh đại diện (Tối đa 3MB)"
                  >
                    <Camera className="w-4 h-4" />
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </div>

                {/* Thông tin Chi tiết & Huy hiệu */}
                <div className="flex-1 text-center md:text-left space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                        {user?.full_name || user?.username}
                      </h1>
                      <p className="text-sm text-slate-500 font-medium flex items-center justify-center md:justify-start gap-1.5 mt-0.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span>{user?.email}</span>
                        {user?.phone && (
                          <>
                            <span className="text-slate-300">•</span>
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>{user?.phone}</span>
                          </>
                        )}
                      </p>
                    </div>

                    {/* Badge Vai trò */}
                    <div className="flex items-center justify-center md:justify-end gap-2">
                      {user?.role === 'Admin' && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 text-xs font-semibold rounded-full border border-rose-200">
                          <ShieldCheck className="w-4 h-4" />
                          Quản trị viên
                        </span>
                      )}
                      {user?.role === 'Teacher' && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full border border-blue-200">
                          <GraduationCap className="w-4 h-4" />
                          Giáo viên giảng dạy
                        </span>
                      )}
                      {(user?.role === 'Learner' || user?.role === 'Student') && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-full border border-emerald-200">
                          <UserCheck className="w-4 h-4" />
                          Học viên chính thức
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Thanh Thống Kê Nhanh (Streak, Trình độ, Mục tiêu ngày, Ngày tham gia) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    {/* Streak */}
                    <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="p-2 bg-gradient-to-tr from-amber-500 to-orange-500 text-white rounded-xl shadow-xs">
                        <Flame className="w-5 h-5 animate-pulse" />
                      </div>
                      <div>
                        <div className="text-lg font-black text-amber-900 leading-none">
                          {learner.current_streak} <span className="text-xs font-normal">ngày</span>
                        </div>
                        <div className="text-[11px] text-amber-700 font-medium">Chuỗi ngày học</div>
                      </div>
                    </div>

                    {/* Trình độ hiện tại */}
                    <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="p-2 bg-gradient-to-tr from-indigo-500 to-blue-600 text-white rounded-xl shadow-xs">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-black text-indigo-900 leading-none">
                          {learner.current_level}
                        </div>
                        <div className="text-[11px] text-indigo-700 font-medium">Trình độ hiện tại</div>
                      </div>
                    </div>

                    {/* Mục tiêu học mỗi ngày */}
                    <div className="bg-blue-50/80 border border-blue-200/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="p-2 bg-gradient-to-tr from-blue-500 to-cyan-500 text-white rounded-xl shadow-xs">
                        <Target className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-black text-blue-900 leading-none">
                          {learner.daily_goal_minutes} <span className="text-xs font-normal">phút/ngày</span>
                        </div>
                        <div className="text-[11px] text-blue-700 font-medium">Mục tiêu hàng ngày</div>
                      </div>
                    </div>

                    {/* Khóa học đã ghi danh */}
                    <div className="bg-purple-50/80 border border-purple-200/80 rounded-2xl p-3 flex items-center space-x-3">
                      <div className="p-2 bg-gradient-to-tr from-purple-500 to-pink-500 text-white rounded-xl shadow-xs">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-black text-purple-900 leading-none">
                          {enrolledCourses.length} <span className="text-xs font-normal">khóa</span>
                        </div>
                        <div className="text-[11px] text-purple-700 font-medium">Đang theo học</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ============================================================ */}
            {/* THANH ĐIỀU HƯỚNG 5 TABS HIỆN ĐẠI */}
            {/* ============================================================ */}
            <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-xs flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('info')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition cursor-pointer ${
                  activeTab === 'info'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Thông tin &amp; Mục tiêu</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('courses')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition cursor-pointer ${
                  activeTab === 'courses'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Khóa học ({enrolledCourses.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('exams')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition cursor-pointer ${
                  activeTab === 'exams'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <FileQuestion className="w-4 h-4" />
                <span>Lịch sử thi thử ({examAttempts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('certs')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition cursor-pointer ${
                  activeTab === 'certs'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Award className="w-4 h-4" />
                <span>Chứng nhận ({certificates.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('password')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 transition cursor-pointer ${
                  activeTab === 'password'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>Đổi mật khẩu</span>
              </button>
            </div>

            {/* ============================================================ */}
            {/* NỘI DUNG TỪNG TAB */}
            {/* ============================================================ */}

            {/* TAB 1: THÔNG TIN CÁ NHÂN & MỤC TIÊU HỌC TẬP */}
            {activeTab === 'info' && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
                <div className="max-w-2xl">
                  <div className="mb-6">
                    <h2 className="text-xl font-bold text-slate-900">Thông tin cá nhân &amp; Mục tiêu học tập</h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Cập nhật thông tin liên hệ và lộ trình học tập để hệ thống đề xuất bài học phù hợp nhất.
                    </p>
                  </div>

                  <form onSubmit={handleSaveInfo} className="space-y-5">
                    {/* Email (Disabled / Readonly) */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Địa chỉ Email (Định danh tài khoản)
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          value={user?.email || ''}
                          disabled
                          className="w-full pl-10 pr-10 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 text-sm cursor-not-allowed select-none font-medium"
                        />
                        <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400" title="Email không thể thay đổi">
                          <Lock className="w-4 h-4" />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        Email được dùng làm định danh bảo mật và đăng nhập hệ thống, không thể chỉnh sửa.
                      </p>
                    </div>

                    {/* Họ và tên */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Họ và tên hiển thị
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <User className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          placeholder="Ví dụ: Nguyễn Văn An"
                          value={formInfo.full_name}
                          onChange={(e) => setFormInfo({ ...formInfo, full_name: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        />
                      </div>
                    </div>

                    {/* Số điện thoại */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Số điện thoại
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Phone className="w-4 h-4" />
                        </div>
                        <input
                          type="tel"
                          placeholder="Ví dụ: 0912345678"
                          value={formInfo.phone}
                          onChange={(e) => setFormInfo({ ...formInfo, phone: e.target.value })}
                          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        />
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-5 space-y-5">
                      {/* Trình độ hiện tại */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                          Trình độ tiếng Anh hiện tại
                        </label>
                        <select
                          value={formInfo.current_level}
                          onChange={(e) => setFormInfo({ ...formInfo, current_level: e.target.value })}
                          className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition cursor-pointer"
                        >
                          {LEVELS.map((lvl) => (
                            <option key={lvl.value} value={lvl.value}>
                              {lvl.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Mục tiêu học mỗi ngày */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                            Mục tiêu thời gian học mỗi ngày
                          </label>
                          <span className="text-sm font-extrabold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-100">
                            {formInfo.daily_goal_minutes} phút/ngày
                          </span>
                        </div>

                        {/* Slider điều chỉnh */}
                        <input
                          type="range"
                          min="5"
                          max="180"
                          step="5"
                          value={formInfo.daily_goal_minutes}
                          onChange={(e) =>
                            setFormInfo({ ...formInfo, daily_goal_minutes: Number(e.target.value) })
                          }
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                        />

                        {/* Gợi ý mốc nhanh */}
                        <div className="flex items-center gap-2 mt-2.5">
                          <span className="text-xs text-slate-400">Chọn nhanh:</span>
                          {QUICK_GOAL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setFormInfo({ ...formInfo, daily_goal_minutes: preset })}
                              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition cursor-pointer ${
                                formInfo.daily_goal_minutes === preset
                                  ? 'bg-blue-600 text-white font-bold'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {preset}p
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Nút Submit */}
                    <div className="pt-4">
                      <button
                        type="submit"
                        disabled={savingInfo}
                        className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                      >
                        {savingInfo ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang lưu thay đổi...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Lưu thay đổi</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 2: KHÓA HỌC ĐANG HỌC */}
            {activeTab === 'courses' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Khóa học đang theo học</h2>
                    <p className="text-sm text-slate-500">
                      Theo dõi tiến độ học tập và tiếp tục các bài giảng còn dang dở.
                    </p>
                  </div>
                  <Link
                    to="/courses"
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
                  >
                    <span>Khám phá thêm</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                {enrolledCourses.length === 0 ? (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-xs space-y-4">
                    <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto">
                      <BookOpen className="w-8 h-8" />
                    </div>
                    <div className="max-w-md mx-auto">
                      <h3 className="text-lg font-bold text-slate-800">Chưa đăng ký khóa học nào</h3>
                      <p className="text-sm text-slate-500 mt-1">
                        Hãy chọn khóa học phù hợp với trình độ của bạn để bắt đầu hành trình chinh phục tiếng Anh ngay hôm nay!
                      </p>
                    </div>
                    <Link
                      to="/courses"
                      className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-xs"
                    >
                      <span>Xem danh mục khóa học</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {enrolledCourses.map((item) => {
                      const progress = Math.min(100, Math.max(0, Number(item.progress_percentage) || 0));
                      const thumbUrl = getFullMediaUrl(item.thumbnail_url);

                      return (
                        <div
                          key={item.enrollment_id || item.course_id}
                          className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col hover:border-blue-300 hover:shadow-md transition duration-200"
                        >
                          {/* Ảnh bìa */}
                          <div className="h-44 bg-slate-100 relative overflow-hidden">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={item.title}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-tr from-slate-100 to-blue-50 text-slate-400">
                                <BookOpen className="w-12 h-12" />
                              </div>
                            )}

                            {/* Badge Trình độ */}
                            <span className="absolute top-3 left-3 px-2.5 py-1 bg-white/90 backdrop-blur-md text-blue-700 font-bold text-xs rounded-lg shadow-xs">
                              {item.level || 'A1'}
                            </span>
                          </div>

                          {/* Nội dung card */}
                          <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                            <div>
                              <h3 className="font-bold text-slate-900 text-base line-clamp-1 hover:text-blue-600 transition">
                                {item.title}
                              </h3>
                              <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                                {item.description || 'Khóa học cung cấp kiến thức toàn diện từ ngữ pháp, từ vựng đến các bài kiểm tra thực hành.'}
                              </p>
                            </div>

                            <div className="space-y-3 pt-2 border-t border-slate-100">
                              {/* Thanh tiến độ */}
                              <div>
                                <div className="flex items-center justify-between text-xs font-semibold mb-1">
                                  <span className="text-slate-500">Tiến độ hoàn thành</span>
                                  <span className="text-blue-600 font-bold">{progress.toFixed(0)}%</span>
                                </div>
                                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-300"
                                    style={{ width: `${progress}%` }}
                                  />
                                </div>
                              </div>

                              {/* Nút Học tiếp */}
                              <Link
                                to={`/courses/${item.course_id}`}
                                className="w-full py-2 px-4 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 transition duration-150"
                              >
                                <span>Tiếp tục học</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: LỊCH SỬ THI THỬ */}
            {activeTab === 'exams' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Lịch sử làm bài thi thử</h2>
                    <p className="text-sm text-slate-500">
                      Xem lại kết quả các bài kiểm tra năng lực và thi thử TOEIC đã thực hiện.
                    </p>
                  </div>
                  <Link
                    to="/exams"
                    className="text-sm font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
                  >
                    <span>Làm đề thi mới</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                {examAttempts.length === 0 ? (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-xs space-y-4">
                    <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mx-auto">
                      <FileQuestion className="w-8 h-8" />
                    </div>
                    <div className="max-w-md mx-auto">
                      <h3 className="text-lg font-bold text-slate-800">Chưa có lịch sử làm bài thi</h3>
                      <p className="text-sm text-slate-500 mt-1">
                        Hãy thử sức với các bài thi thử TOEIC hoặc bài kiểm tra trình độ để đánh giá năng lực hiện tại của bạn.
                      </p>
                    </div>
                    <Link
                      to="/exams"
                      className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-xs"
                    >
                      <span>Khám phá đề thi</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
                          <tr>
                            <th className="px-6 py-3.5">Tên Đề thi</th>
                            <th className="px-6 py-3.5">Thời gian nộp bài</th>
                            <th className="px-6 py-3.5 text-center">Số câu đúng</th>
                            <th className="px-6 py-3.5 text-center">Điểm số</th>
                            <th className="px-6 py-3.5 text-center">Trình độ gợi ý</th>
                            <th className="px-6 py-3.5 text-right">Hành động</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {examAttempts.map((att) => {
                            const dateStr = att.submitted_at
                              ? new Date(att.submitted_at).toLocaleString('vi-VN')
                              : att.started_at
                              ? new Date(att.started_at).toLocaleString('vi-VN')
                              : 'Vừa xong';

                            return (
                              <tr key={att.id} className="hover:bg-slate-50/70 transition">
                                <td className="px-6 py-4">
                                  <div className="font-bold text-slate-900">{att.exam_title || `Đề thi #${att.exam_id}`}</div>
                                  <div className="text-xs text-slate-400 capitalize">
                                    {att.exam_type ? att.exam_type.replace('_', ' ') : 'Kiểm tra'}
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-xs text-slate-500 whitespace-nowrap">
                                  {dateStr}
                                </td>
                                <td className="px-6 py-4 text-center font-semibold text-slate-700">
                                  <span className="text-blue-600 font-bold">{att.correct_count}</span> / {att.total_questions}
                                </td>
                                <td className="px-6 py-4 text-center">
                                  <span className="inline-block px-2.5 py-1 bg-emerald-50 text-emerald-700 font-extrabold rounded-lg text-sm border border-emerald-100">
                                    {Number(att.score).toFixed(1)}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-center">
                                  {att.recommended_level ? (
                                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 font-bold text-xs rounded-full border border-indigo-100">
                                      {att.recommended_level}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-xs">—</span>
                                  )}
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <Link
                                    to={`/exams/attempts/${att.id}/result`}
                                    className="inline-flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 rounded-lg text-xs font-semibold transition"
                                  >
                                    <span>Xem lại bài</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </Link>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: CHỨNG NHẬN ĐÃ ĐẠT */}
            {activeTab === 'certs' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Chứng nhận hoàn thành khóa học</h2>
                  <p className="text-sm text-slate-500">
                    Danh sách các chứng chỉ chuẩn mực đã được cấp khi bạn hoàn thành xuất sắc các khóa học.
                  </p>
                </div>

                {certificates.length === 0 ? (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-xs space-y-4">
                    <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                      <Award className="w-8 h-8" />
                    </div>
                    <div className="max-w-md mx-auto">
                      <h3 className="text-lg font-bold text-slate-800">Chưa có chứng nhận nào</h3>
                      <p className="text-sm text-slate-500 mt-1">
                        Hãy hoàn thành 100% nội dung các bài học và đạt điểm tốt nghiệp từ 80 trở lên để nhận chứng nhận danh giá!
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('courses')}
                      className="inline-flex items-center space-x-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-xs cursor-pointer"
                    >
                      <span>Vào học ngay</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {certificates.map((cert) => {
                      const issueDate = cert.issued_at
                        ? new Date(cert.issued_at).toLocaleDateString('vi-VN')
                        : 'Mới cấp';

                      return (
                        <div
                          key={cert.id}
                          className="bg-white rounded-3xl p-6 border-2 border-amber-200/80 shadow-xs hover:shadow-md transition duration-200 relative overflow-hidden flex flex-col justify-between"
                        >
                          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-100/50 rounded-full blur-2xl -z-0 pointer-events-none" />

                          <div className="relative z-10 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center space-x-3">
                                <div className="p-3 bg-gradient-to-tr from-amber-500 to-yellow-500 text-white rounded-2xl shadow-sm">
                                  <Award className="w-7 h-7" />
                                </div>
                                <div>
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                                    Chứng nhận hoàn thành
                                  </span>
                                  <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                                    {cert.course_title || 'Khóa học tiếng Anh'}
                                  </h3>
                                </div>
                              </div>
                            </div>

                            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2 text-xs">
                              <div className="flex justify-between">
                                <span className="text-slate-500">Mã chứng nhận:</span>
                                <span className="font-mono font-bold text-blue-600">{cert.certificate_code}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Điểm tốt nghiệp:</span>
                                <span className="font-bold text-emerald-600">{cert.average_score} / 100</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Ngày cấp:</span>
                                <span className="font-medium text-slate-700">{issueDate}</span>
                              </div>
                            </div>
                          </div>

                          {/* Nút Tải PDF */}
                          <div className="pt-4 relative z-10">
                            <button
                              type="button"
                              onClick={() => handleExportPDF(cert)}
                              className="w-full py-2.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                              <span>Tải chứng nhận PDF (Bản in A4)</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: ĐỔI MẬT KHẨU */}
            {activeTab === 'password' && (
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
                <div className="max-w-md">
                  <div className="mb-6">
                    <h2 className="text-xl font-bold text-slate-900">Đổi mật khẩu tài khoản</h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Vui lòng nhập mật khẩu hiện tại và tạo mật khẩu mới an toàn gồm tối thiểu 6 ký tự.
                    </p>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4">
                    {/* Mật khẩu hiện tại */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Mật khẩu hiện tại
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          type={showCurrentPass ? 'text' : 'password'}
                          required
                          placeholder="Nhập mật khẩu đang dùng"
                          value={passwordForm.currentPassword}
                          onChange={(e) =>
                            setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                          }
                          className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPass(!showCurrentPass)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Mật khẩu mới */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Mật khẩu mới (Tối thiểu 6 ký tự)
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          placeholder="Nhập mật khẩu mới"
                          value={passwordForm.newPassword}
                          onChange={(e) =>
                            setPasswordForm({ ...passwordForm, newPassword: e.target.value })
                          }
                          className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass(!showNewPass)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Xác nhận mật khẩu mới */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Xác nhận lại mật khẩu mới
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <input
                          type={showConfirmPass ? 'text' : 'password'}
                          required
                          placeholder="Nhập lại mật khẩu mới"
                          value={passwordForm.confirmPassword}
                          onChange={(e) =>
                            setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                          }
                          className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPass(!showConfirmPass)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-3">
                      <button
                        type="submit"
                        disabled={changingPass}
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm shadow-xs transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                      >
                        {changingPass ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang cập nhật mật khẩu...</span>
                          </>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>Cập nhật mật khẩu mới</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default ProfilePage;
