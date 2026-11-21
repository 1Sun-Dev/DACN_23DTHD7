import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Award,
  Flame,
  BookOpen,
  Sparkles,
  Download,
  Loader2,
  FileCheck,
  CheckCircle2,
  PenTool,
  Mic,
  GraduationCap,
  X
} from 'lucide-react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { jsPDF } from 'jspdf';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import gradeService from '../services/gradeService';
import useAuth from '../hooks/useAuth';

const LearnerProgressPage = () => {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [averages, setAverages] = useState(null);
  const [gradesList, setGradesList] = useState([]);

  // Certificate Modal State
  const [certModal, setCertModal] = useState(null);
  const [generatingCert, setGeneratingCert] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const [statsRes, avgRes, gradesRes] = await Promise.all([
          gradeService.getProgressStats(user.id),
          gradeService.getLearnerAverages(user.id),
          gradeService.getGrades({ userId: user.id, limit: 15 })
        ]);

        if (isMounted) {
          setStats(statsRes.data || statsRes);
          setAverages(avgRes.data || avgRes);
          setGradesList(gradesRes.data || []);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi tải dữ liệu tiến độ:', err);
          toast.error('Không thể tải dữ liệu tiến độ học tập');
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
  }, [user]);

  // Cấp hoặc xem chứng nhận hoàn thành khóa học
  const handleIssueCertificate = async (courseId) => {
    setGeneratingCert(true);
    try {
      const res = await gradeService.issueCertificate({
        courseId,
        userId: user.id
      });
      const certData = res.data || res;
      setCertModal(certData);
      toast.success(res.message || 'Cấp chứng nhận khóa học thành công! 🎓');
    } catch (err) {
      toast.error(err.message || 'Không thể cấp chứng nhận cho khóa học này');
    } finally {
      setGeneratingCert(false);
    }
  };

  // Xuất file PDF chứng nhận sử dụng jsPDF (WBS 9.11.2, 9.11.3)
  const handleExportPDF = () => {
    if (!certModal) return;

    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4' // 297mm x 210mm
      });

      // 1. Viền khung chứng chỉ kép (Double ornate border)
      doc.setDrawColor(37, 99, 235); // Blue
      doc.setLineWidth(2);
      doc.rect(10, 10, 277, 190);

      doc.setDrawColor(217, 119, 6); // Amber Gold
      doc.setLineWidth(0.8);
      doc.rect(13, 13, 271, 184);

      // 2. Tên Trung Tâm
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(30, 41, 59);
      doc.text('TRUNG TAM TIENG ANH ABC (ABC ENGLISH CENTER)', 148.5, 30, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Standardized English Language Proficiency Certification', 148.5, 36, { align: 'center' });

      // 3. Tiêu đề Chứng chỉ
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(29, 78, 216); // Royal Blue
      doc.text('CERTIFICATE OF COMPLETION', 148.5, 55, { align: 'center' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(12);
      doc.setTextColor(71, 85, 105);
      doc.text('This is to proudly certify that', 148.5, 68, { align: 'center' });

      // 4. Tên học viên
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(24);
      doc.setTextColor(15, 23, 42);
      const studentName = certModal.learner_name || user?.username || 'Learner';
      doc.text(studentName.toUpperCase(), 148.5, 82, { align: 'center' });

      // 5. Nội dung hoàn thành khóa học
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(71, 85, 105);
      doc.text('has successfully completed the comprehensive course curriculum for', 148.5, 96, {
        align: 'center'
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(2, 132, 199);
      const courseTitle = certModal.course_title || 'English Proficiency Program';
      doc.text(courseTitle, 148.5, 110, { align: 'center' });

      // 6. Điểm số & Xếp loại
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(51, 65, 85);
      const scoreStr = `Graduation Score: ${certModal.average_score || 85.0} / 100`;
      doc.text(scoreStr, 148.5, 124, { align: 'center' });

      // 7. Mã chứng nhận & Ngày cấp
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Certificate Code: ${certModal.certificate_code}`, 148.5, 136, { align: 'center' });

      const issueDate = new Date(certModal.issued_at || Date.now()).toLocaleDateString('vi-VN');
      doc.setFont('helvetica', 'normal');
      doc.text(`Issue Date: ${issueDate}`, 148.5, 142, { align: 'center' });

      // 8. Chữ ký 2 bên
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);
      doc.text('ACADEMIC DIRECTOR', 60, 170, { align: 'center' });
      doc.text('EXAMINATION BOARD', 237, 170, { align: 'center' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(148, 163, 184);
      doc.text('(Signed & Verified)', 60, 176, { align: 'center' });
      doc.text('(Official Seal)', 237, 176, { align: 'center' });

      doc.save(`Certificate_${certModal.certificate_code}.pdf`);
      toast.success('Đã tải xuống file PDF chứng nhận! 📄');
    } catch (err) {
      console.error('Lỗi xuất PDF:', err);
      toast.error('Không thể xuất file PDF chứng chỉ');
    }
  };

  // Chuẩn bị dữ liệu cho Radar Chart 4 kỹ năng
  const radarData = stats?.skills
    ? [
        { skill: 'Writing (Viết)', score: stats.skills.Writing || 0 },
        { skill: 'Speaking (Nói)', score: stats.skills.Speaking || 0 },
        { skill: 'Reading (Đọc)', score: stats.skills.Reading || 0 },
        { skill: 'Listening (Nghe)', score: stats.skills.Listening || 0 }
      ]
    : [];

  // Chuẩn bị dữ liệu cho Bar Chart lịch sử điểm
  const barData = stats?.recentGrades
    ? stats.recentGrades.map((g, idx) => ({
        name: `Bài ${idx + 1}`,
        score: Number(g.total_score),
        type: g.submission_type
      }))
    : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full space-y-8">
        {/* Banner Section */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-900 rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-2">
            <div className="inline-flex items-center space-x-2 bg-white/20 px-3 py-1 rounded-full text-xs font-medium backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Phân hệ 9.0: Bảng Điểm &amp; Chứng Nhận Hoàn Thành</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Tiến Độ Học Tập &amp; Đánh Giá Năng Lực
            </h1>
            <p className="text-blue-100 text-xs sm:text-sm leading-relaxed">
              Theo dõi sự tiến bộ 4 kỹ năng (Nghe, Nói, Đọc, Viết), xem nhận xét chi tiết của giảng viên
              và xuất chứng chỉ hoàn thành khóa học chính thức.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
            <span className="text-xs font-semibold text-slate-500">Đang tổng hợp dữ liệu tiến độ...</span>
          </div>
        ) : (
          <>
            {/* Top Stats Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Streak */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex items-center space-x-4">
                <div className="p-3.5 bg-amber-50 text-amber-600 rounded-2xl">
                  <Flame className="w-6 h-6 fill-amber-500 text-amber-500" />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Chuỗi ngày học</div>
                  <div className="text-2xl font-black text-slate-900 mt-0.5">{stats?.streak || 0} ngày</div>
                </div>
              </div>

              {/* Mastered Vocab */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex items-center space-x-4">
                <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-2xl">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Từ vựng đã thuộc</div>
                  <div className="text-2xl font-black text-slate-900 mt-0.5">{stats?.masteredVocabCount || 0} từ</div>
                </div>
              </div>

              {/* Overall Average */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex items-center space-x-4">
                <div className="p-3.5 bg-blue-50 text-blue-600 rounded-2xl">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Điểm TB toàn diện</div>
                  <div className="text-2xl font-black text-blue-600 mt-0.5">
                    {averages?.avgOverall ? `${averages.avgOverall} đ` : '—'}
                  </div>
                </div>
              </div>

              {/* Target Level */}
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex items-center space-x-4">
                <div className="p-3.5 bg-purple-50 text-purple-600 rounded-2xl">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Mục tiêu cấp độ</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">
                    {stats?.targetLevel || 'A1'}
                  </div>
                </div>
              </div>
            </div>

            {/* PHẦN 1: BIỂU ĐỒ RECHARTS (WBS 9.10.2, 9.10.3) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Radar Chart: 4 kỹ năng */}
              <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <Award className="w-4 h-4 text-blue-600" />
                    <span>Năng Lực 4 Kỹ Năng (Radar Chart)</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-400">Thang điểm 100</span>
                </div>

                <div className="h-64 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                      <PolarGrid stroke="#e2e8f0" />
                      <PolarAngleAxis dataKey="skill" tick={{ fill: '#475569', fontSize: 11, fontWeight: 'bold' }} />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#cbd5e1" />
                      <Radar
                        name="Năng lực"
                        dataKey="score"
                        stroke="#2563eb"
                        fill="#3b82f6"
                        fillOpacity={0.4}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bar Chart: Lịch sử điểm bài nộp gần đây */}
              <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <FileCheck className="w-4 h-4 text-emerald-600" />
                    <span>Lịch Sử Điểm Các Bài Thực Hành (Timeline)</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-400">Điểm chấm gần nhất</span>
                </div>

                <div className="h-64 w-full flex items-center justify-center">
                  {barData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={barData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#1e293b', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
                        />
                        <Bar dataKey="score" fill="#10b981" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="text-xs text-slate-400">Chưa có đủ dữ liệu bài nộp để vẽ biểu đồ</div>
                  )}
                </div>
              </div>
            </div>

            {/* PHẦN 2: BẢNG ĐIỂM CHI TIẾT BÀI NỘP & LỜI NHẬN XÉT (WBS 9.2) */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                    <FileCheck className="w-4 h-4 text-blue-600" />
                    <span>Bảng Điểm Chi Tiết Các Bài Nộp</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Điểm số thành phần và nhận xét góp ý sửa bài chi tiết từ Giảng viên
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  Tổng cộng: {gradesList.length} bài đã chấm
                </span>
              </div>

              {gradesList.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  Bạn chưa có bài nộp nào được giảng viên chấm điểm.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                        <th className="p-3">Bài tập &amp; Kỹ năng</th>
                        <th className="p-3 text-center">Grammar</th>
                        <th className="p-3 text-center">Vocab</th>
                        <th className="p-3 text-center">Fluency</th>
                        <th className="p-3 text-center font-bold text-blue-600">Tổng điểm</th>
                        <th className="p-3">Lời nhận xét của Giảng viên</th>
                        <th className="p-3 text-right">Ngày chấm</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gradesList.map((item) => {
                        const isWriting = item.submission_type === 'writing';
                        const formattedDate = new Date(item.graded_at).toLocaleDateString('vi-VN');

                        return (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition">
                            <td className="p-3">
                              <div className="font-bold text-slate-900">{item.exercise_title}</div>
                              <span
                                className={`inline-flex items-center space-x-1 mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  isWriting
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}
                              >
                                {isWriting ? <PenTool className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                                <span>{isWriting ? 'Writing' : 'Speaking'}</span>
                              </span>
                            </td>

                            <td className="p-3 text-center font-semibold text-slate-700">
                              {item.grammar_score} đ
                            </td>
                            <td className="p-3 text-center font-semibold text-slate-700">
                              {item.vocabulary_score} đ
                            </td>
                            <td className="p-3 text-center font-semibold text-slate-700">
                              {item.fluency_coherence_score} đ
                            </td>

                            <td className="p-3 text-center">
                              <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-black text-sm border border-blue-200">
                                {item.total_score} đ
                              </span>
                            </td>

                            <td className="p-3 max-w-sm">
                              {item.teacher_feedback ? (
                                <p className="text-slate-700 italic text-[11px] leading-relaxed bg-amber-50/60 p-2.5 rounded-xl border border-amber-200">
                                  &ldquo;{item.teacher_feedback}&rdquo;
                                </p>
                              ) : (
                                <span className="text-slate-400 italic">Không có nhận xét thêm</span>
                              )}
                            </td>

                            <td className="p-3 text-right text-slate-400 text-[11px] whitespace-nowrap">
                              {formattedDate}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* PHẦN 3: XUẤT CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC (WBS 9.11) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <GraduationCap className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Chứng Nhận Hoàn Thành Khóa Học (Certificate of Completion)
                  </h2>
                </div>
                <span className="text-xs text-slate-400">Chuẩn khung đào tạo ABC English Center</span>
              </div>

              {stats?.enrollments && stats.enrollments.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {stats.enrollments.map((en) => (
                    <div
                      key={en.course_id}
                      className="border border-slate-200 rounded-2xl p-5 space-y-4 hover:border-blue-300 transition flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md">
                            {en.level}
                          </span>
                          <span className="text-xs font-black text-blue-600">
                            {en.progress_percentage}% Hoàn thành
                          </span>
                        </div>
                        <h3 className="font-bold text-slate-900 text-base">{en.course_title}</h3>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                            style={{ width: `${en.progress_percentage}%` }}
                          />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">Chứng nhận cấp chính thức</span>
                        <button
                          onClick={() => handleIssueCertificate(en.course_id)}
                          disabled={generatingCert}
                          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                        >
                          {generatingCert ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GraduationCap className="w-3.5 h-3.5" />}
                          <span>Cấp chứng nhận &amp; Xem PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 py-6 text-center">
                  Bạn chưa đăng ký khóa học nào. Hãy đăng ký khóa học để tích lũy tiến độ và nhận chứng chỉ!
                </div>
              )}
            </div>
          </>
        )}
      </main>
      <Footer />

      {/* MODAL XEM TRƯỚC VÀ XUẤT CHỨNG CHỈ (PDF EXPORT MODAL) */}
      {certModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl space-y-6 animate-scale-up max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">Chứng Nhận Hoàn Thành Khóa Học</h3>
              </div>
              <button
                onClick={() => setCertModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Khung mô phỏng Giấy chứng nhận (Certificate Preview Template) */}
            <div className="border-4 border-double border-amber-500/80 bg-gradient-to-b from-amber-50/30 via-white to-blue-50/20 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm relative overflow-hidden">
              <div className="space-y-1">
                <div className="text-xs tracking-widest font-black text-slate-500 uppercase">
                  TRUNG TÂM TIẾNG ANH ABC
                </div>
                <div className="text-[11px] text-slate-400 italic">
                  Standardized English Language Proficiency Certification
                </div>
              </div>

              <div className="py-2">
                <h1 className="text-2xl sm:text-3xl font-serif font-black tracking-wider text-blue-900 uppercase">
                  CERTIFICATE OF COMPLETION
                </h1>
                <p className="text-xs text-slate-500 mt-1 italic">Chứng nhận danh dự cấp cho</p>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight my-2 uppercase">
                  {certModal.learner_name || user?.username}
                </div>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  Đã hoàn thành xuất sắc toàn bộ khối lượng kiến thức và các bài thực hành kỹ năng của khóa học:
                </p>
                <div className="text-lg font-extrabold text-blue-600 mt-1">
                  {certModal.course_title}
                </div>
                <div className="inline-block mt-2 px-3 py-1 bg-amber-100 text-amber-900 font-bold text-xs rounded-full border border-amber-300">
                  Điểm tốt nghiệp: {certModal.average_score} / 100 đ
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/80 grid grid-cols-2 text-xs text-slate-500">
                <div className="space-y-1">
                  <span className="font-bold block text-slate-700">Mã chứng nhận:</span>
                  <span className="font-mono text-[11px] text-blue-700 font-bold">{certModal.certificate_code}</span>
                </div>
                <div className="space-y-1">
                  <span className="font-bold block text-slate-700">Ngày cấp:</span>
                  <span>{new Date(certModal.issued_at).toLocaleDateString('vi-VN')}</span>
                </div>
              </div>
            </div>

            {/* Buttons: Xuất file PDF hoặc Đóng */}
            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setCertModal(null)}
                className="px-4 py-2.5 border border-slate-200 text-slate-600 font-bold text-xs rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="inline-flex items-center space-x-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Tải Chứng Nhận PDF (jsPDF)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LearnerProgressPage;
