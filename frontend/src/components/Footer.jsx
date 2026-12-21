import { useContext } from 'react';
import { Link } from 'react-router-dom';
import AdminLayoutContext from '../context/adminLayoutContext';
import {
  BookOpen,
  ShieldCheck,
  GraduationCap,
  Sparkles
} from 'lucide-react';

const Footer = () => {
  // Trang làm việc (sidebar) không dùng footer của trang học
  if (useContext(AdminLayoutContext)) return null;
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-auto">
      {/* Top Banner: Lợi thế nền tảng */}
      <div className="border-b border-slate-800/80 bg-slate-950/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-center space-x-4 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
              <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white font-bold text-sm">Lộ trình chuẩn quốc tế</h4>
                <p className="text-xs text-slate-400 mt-0.5">Khung tham chiếu CEFR A1 - C2 &amp; luyện thi TOEIC/IELTS</p>
              </div>
            </div>

            <div className="flex items-center space-x-4 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
              <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white font-bold text-sm">Trợ lý AI thông minh</h4>
                <p className="text-xs text-slate-400 mt-0.5">Sinh câu hỏi luyện tập kèm giải thích tiếng Việt</p>
              </div>
            </div>

            <div className="flex items-center space-x-4 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
              <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white font-bold text-sm">Chứng nhận hoàn thành</h4>
                <p className="text-xs text-slate-400 mt-0.5">Nhận chứng nhận khi hoàn thành khóa học</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand Info (2 cột trên desktop) */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="inline-flex items-center space-x-2.5 group">
              <div className="p-2.5 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-xl shadow-xs group-hover:scale-105 transition-transform duration-200">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="font-extrabold text-white text-xl tracking-tight">English Learn</span>
                <span className="ml-2 text-[10px] bg-blue-500/20 text-blue-300 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider border border-blue-500/30">
                  Platform
                </span>
              </div>
            </Link>

            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              Nền tảng học và luyện thi tiếng Anh trực tuyến toàn diện, cung cấp lộ trình học cá nhân hóa, kho từ vựng phong phú, đề thi thử TOEIC và câu hỏi luyện tập do AI sinh kèm giải thích tiếng Việt.
            </p>
          </div>

          {/* Cột 1: Khám phá & Học tập */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-4">
              Khám phá &amp; Học tập
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/courses" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Khóa học tiếng Anh</span>
                </Link>
              </li>
              <li>
                <Link to="/vocabularies" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Tra cứu từ vựng</span>
                </Link>
              </li>
              <li>
                <Link to="/flashcards" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Luyện Flashcard 3D</span>
                </Link>
              </li>
              <li>
                <Link to="/exams" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Đề thi thử TOEIC</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 2: Không gian cá nhân */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-4">
              Không gian cá nhân
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/profile" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Hồ sơ &amp; Mục tiêu</span>
                </Link>
              </li>
              <li>
                <Link to="/my-courses" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Khóa học của tôi</span>
                </Link>
              </li>
              <li>
                <Link to="/submissions" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Bài nộp &amp; Kết quả</span>
                </Link>
              </li>
              <li>
                <Link to="/progress" className="hover:text-white transition flex items-center gap-1.5 group">
                  <span className="group-hover:translate-x-0.5 transition-transform">Tiến độ &amp; Điểm số</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Bản quyền */}
      <div className="border-t border-slate-800 bg-slate-950/70 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-center text-xs text-slate-400 text-center">
          <p>
            © {new Date().getFullYear()} <strong className="text-slate-200">English Learn Platform</strong>. Tất cả các quyền được bảo lưu.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
