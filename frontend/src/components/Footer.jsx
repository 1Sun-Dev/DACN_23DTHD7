import { Link } from 'react-router-dom';
import {
  BookOpen,
  Mail,
  Phone,
  MapPin,
  Heart,
  ShieldCheck,
  GraduationCap,
  Sparkles
} from 'lucide-react';

const Footer = () => {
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
                <p className="text-xs text-slate-400 mt-0.5">Sinh đề thi thử, phân tích phát âm &amp; hỗ trợ giải thích</p>
              </div>
            </div>

            <div className="flex items-center space-x-4 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
              <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-white font-bold text-sm">Chứng nhận hoàn thành</h4>
                <p className="text-xs text-slate-400 mt-0.5">Cấp chứng chỉ điện tử &amp; hỗ trợ xuất file PDF chính thức</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-12">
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
              Nền tảng học và luyện thi tiếng Anh trực tuyến toàn diện, cung cấp lộ trình học cá nhân hóa, kho từ vựng phong phú, bài thi thử chuẩn format và trợ lý AI đồng hành 24/7.
            </p>

            <div className="space-y-2.5 pt-2 text-xs text-slate-400">
              <div className="flex items-center space-x-2.5">
                <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Hotline hỗ trợ: <strong className="text-slate-200">1900 6868</strong> (08:00 - 21:00)</span>
              </div>
              <div className="flex items-center space-x-2.5">
                <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Email: <strong className="text-slate-200">support@englishlearn.vn</strong></span>
              </div>
              <div className="flex items-center space-x-2.5">
                <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Trụ sở chính: Hà Nội &amp; TP. Hồ Chí Minh, Việt Nam</span>
              </div>
            </div>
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

          {/* Cột 3: Hỗ trợ & Điều khoản */}
          <div>
            <h4 className="text-white font-bold text-xs tracking-wider uppercase mb-4">
              Hỗ trợ &amp; Điều khoản
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <span className="text-slate-400 hover:text-white transition cursor-pointer">
                  Hướng dẫn học viên
                </span>
              </li>
              <li>
                <span className="text-slate-400 hover:text-white transition cursor-pointer">
                  Quy định &amp; Điều khoản
                </span>
              </li>
              <li>
                <span className="text-slate-400 hover:text-white transition cursor-pointer">
                  Chính sách bảo mật
                </span>
              </li>
              <li>
                <span className="text-slate-400 hover:text-white transition cursor-pointer">
                  Câu hỏi thường gặp (FAQ)
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Bar: Bản quyền & Trạng thái */}
      <div className="border-t border-slate-800 bg-slate-950/70 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            © {new Date().getFullYear()} <strong className="text-slate-200">English Learn Platform</strong>. Tất cả các quyền được bảo lưu.
          </p>

          <div className="flex items-center space-x-6">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Hệ thống hoạt động ổn định</span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <span>Được xây dựng với</span>
              <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 inline" />
              <span>cho người học tiếng Anh</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
