import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  Layers,
  ClipboardCheck,
  Gauge,
  PenLine,
  Mic,
  MessagesSquare,
  LineChart,
  ArrowRight,
  Menu,
  X,
  CheckCircle2,
  Headphones,
  FileText,
  Sparkles,
  Clock,
  Target
} from 'lucide-react';

/**
 * Trang giới thiệu (hiện ở "/" khi chưa đăng nhập).
 * Chỉ mô tả các tính năng hệ thống thực sự có; không dùng số liệu người dùng giả.
 */

const NAV_LINKS = [
  { href: '#tinh-nang', label: 'Tính năng' },
  { href: '#cach-hoc', label: 'Cách học' },
  { href: '#toeic', label: 'Thi thử TOEIC' },
  { href: '#hoi-dap', label: 'Hỏi đáp' }
];

const FEATURES = [
  {
    icon: GraduationCap,
    color: 'from-blue-500 to-indigo-500',
    title: 'Khóa học theo lộ trình',
    desc: 'Bài giảng video, tài liệu và bài tập sắp theo trình độ A1–C2. Học đến đâu, hệ thống ghi nhận tiến độ đến đó.',
    cta: 'Xem khóa học',
    to: '/courses'
  },
  {
    icon: Layers,
    color: 'from-emerald-500 to-teal-500',
    title: 'Từ vựng & Flashcard',
    desc: 'Tra từ kèm phát âm, ví dụ và hình ảnh. Lưu từ mới rồi ôn bằng flashcard theo trạng thái đã thuộc / chưa thuộc.',
    cta: 'Tra từ vựng',
    to: '/vocabularies'
  },
  {
    icon: ClipboardCheck,
    color: 'from-violet-500 to-fuchsia-500',
    title: 'Thi thử TOEIC đủ 7 Part',
    desc: 'Đề Listening & Reading có audio, hình ảnh, đoạn văn. Chấm ngay khi nộp, quy đổi điểm Listening/Reading.',
    cta: 'Xem đề thi',
    to: '/exams'
  },
  {
    icon: Gauge,
    color: 'from-amber-500 to-orange-500',
    title: 'Kiểm tra trình độ đầu vào',
    desc: 'Làm bài kiểm tra để biết mình đang ở mức CEFR nào và nhận gợi ý khóa học phù hợp.',
    cta: 'Làm bài kiểm tra',
    to: '/exams'
  },
  {
    icon: PenLine,
    color: 'from-rose-500 to-pink-500',
    title: 'Luyện viết có giáo viên chấm',
    desc: 'Nộp bài viết, đếm từ tự động. Giáo viên chấm theo tiêu chí ngữ pháp, từ vựng, mạch lạc và để lại nhận xét.',
    cta: 'Bắt đầu luyện viết',
    to: '/register'
  },
  {
    icon: Mic,
    color: 'from-cyan-500 to-sky-500',
    title: 'Luyện nói bằng ghi âm',
    desc: 'Thu âm câu trả lời ngay trên trình duyệt và gửi cho giáo viên nhận xét phát âm, độ trôi chảy.',
    cta: 'Bắt đầu luyện nói',
    to: '/register'
  },
  {
    icon: MessagesSquare,
    color: 'from-lime-500 to-green-500',
    title: 'Thảo luận trong bài học',
    desc: 'Đặt câu hỏi ngay dưới mỗi bài học, trao đổi với giáo viên và các bạn học cùng khóa.',
    cta: 'Tham gia',
    to: '/register'
  },
  {
    icon: LineChart,
    color: 'from-indigo-500 to-purple-500',
    title: 'Theo dõi tiến độ',
    desc: 'Biểu đồ điểm thi, chuỗi ngày học, mục tiêu phút học mỗi ngày và lịch sử bài làm ở một chỗ.',
    cta: 'Đặt mục tiêu',
    to: '/register'
  }
];

const STEPS = [
  { icon: Target, title: 'Kiểm tra trình độ', desc: 'Làm bài kiểm tra đầu vào để biết điểm xuất phát theo khung CEFR.' },
  { icon: BookOpen, title: 'Chọn khóa học', desc: 'Học theo lộ trình gợi ý, mỗi bài có video, tài liệu và bài tập.' },
  { icon: Headphones, title: 'Luyện kỹ năng mỗi ngày', desc: 'Ôn từ vựng bằng flashcard, luyện viết và nói, nhận nhận xét từ giáo viên.' },
  { icon: ClipboardCheck, title: 'Thi thử & đo tiến bộ', desc: 'Làm đề TOEIC đủ 7 Part, xem lời giải từng câu và theo dõi điểm qua thời gian.' }
];

const FAQS = [
  {
    q: 'Học trên English Learn có mất phí không?',
    a: 'Bạn tạo tài khoản miễn phí bằng email hoặc tài khoản Google để học, tra từ vựng và làm đề thi thử.'
  },
  {
    q: 'Đề thi thử TOEIC có giống đề thật không?',
    a: 'Đề có đủ 7 Part theo định dạng TOEIC Listening & Reading: Part 1 có hình, Part 2 có 3 phương án, Part 3–4 nghe hội thoại theo nhóm câu, Part 6–7 đọc đoạn văn. Sau khi nộp bạn xem được đáp án, lời giải tiếng Việt, transcript và bản dịch.'
  },
  {
    q: 'Điểm TOEIC được tính thế nào?',
    a: 'Mỗi phần Listening và Reading được quy đổi theo tỉ lệ câu đúng sang thang 5–495, tổng tối đa 990. Đây là điểm ước lượng để luyện tập, không thay thế điểm thi chính thức.'
  },
  {
    q: 'Tôi đăng nhập bằng Google có được không?',
    a: 'Được. Chọn “Đăng nhập với Google” ở trang đăng nhập hoặc đăng ký. Nếu email Google trùng với tài khoản bạn đã đăng ký trước đó, hai tài khoản sẽ được liên kết.'
  }
];

/** Thẻ minh họa một câu hỏi Part 5 trong phần hero */
const HeroPreview = () => (
  <div className="relative">
    <div className="absolute -inset-6 bg-gradient-to-tr from-blue-600/30 via-indigo-500/20 to-fuchsia-500/20 blur-3xl rounded-full" aria-hidden />
    <div className="relative bg-slate-900/80 border border-white/10 rounded-3xl p-6 shadow-2xl backdrop-blur space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-200 font-semibold">Part 5 · Câu 112</span>
        <span className="flex items-center gap-1 text-slate-400 font-mono">
          <Clock className="w-3.5 h-3.5" /> 74:12
        </span>
      </div>
      <p className="text-slate-100 font-medium leading-relaxed">
        The marketing team will ------- the new campaign results at Friday’s meeting.
      </p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        {[
          ['A', 'present', true],
          ['B', 'presenting', false],
          ['C', 'presentation', false],
          ['D', 'presented', false]
        ].map(([k, t, ok]) => (
          <div
            key={k}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${
              ok ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100' : 'border-white/10 bg-white/5 text-slate-300'
            }`}
          >
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${ok ? 'bg-emerald-500 text-white' : 'bg-white/10'}`}>
              {k}
            </span>
            {t}
          </div>
        ))}
      </div>
      <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-100 leading-relaxed">
        <span className="font-bold">Giải thích:</span> sau trợ động từ “will” cần động từ nguyên mẫu → <b>present</b>.
      </div>
      <div className="grid grid-cols-3 gap-2 pt-1">
        {[
          ['Listening', '385'],
          ['Reading', '340'],
          ['Tổng', '725']
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="text-[11px] text-slate-400">{label}</div>
            <div className="text-lg font-extrabold text-white">{val}</div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const LandingPage = () => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-slate-950/80 backdrop-blur border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="p-1.5 bg-blue-600 rounded-xl">
              <BookOpen className="w-5 h-5 text-white" />
            </span>
            <span className="font-extrabold text-lg tracking-tight">English Learn</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-sm text-slate-300">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="px-3 py-2 rounded-lg hover:text-white hover:bg-white/5 transition">
                {l.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <Link to="/login" className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-200 hover:bg-white/5 transition">
              Đăng nhập
            </Link>
            <Link to="/register" className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition">
              Bắt đầu miễn phí
            </Link>
          </div>

          <button
            type="button"
            className="md:hidden p-2 rounded-lg hover:bg-white/5 cursor-pointer"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Mở menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-white/5 px-4 py-3 space-y-1 bg-slate-950">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="block px-3 py-2 rounded-lg text-slate-300 hover:bg-white/5">
                {l.label}
              </a>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link to="/login" className="text-center px-4 py-2.5 rounded-xl text-sm font-semibold border border-white/10">
                Đăng nhập
              </Link>
              <Link to="/register" className="text-center px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white">
                Đăng ký
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.18),transparent_60%)]" aria-hidden />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28 grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-blue-200">
                <Sparkles className="w-3.5 h-3.5" /> Học tiếng Anh & luyện thi TOEIC trực tuyến
              </span>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
                Học đúng trình độ,{' '}
                <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
                  thi thử đúng chuẩn
                </span>
              </h1>
              <p className="text-lg text-slate-300 leading-relaxed max-w-xl">
                Khóa học theo lộ trình A1–C2, từ vựng và flashcard, luyện viết – nói có giáo viên chấm, cùng đề thi thử TOEIC đủ 7 Part
                có lời giải tiếng Việt cho từng câu.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg shadow-blue-600/30 transition"
                >
                  Bắt đầu miễn phí <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/exams"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl border border-white/15 hover:bg-white/5 font-semibold transition"
                >
                  Xem đề thi thử
                </Link>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
                {['Đăng ký bằng email hoặc Google', 'Lời giải tiếng Việt', 'Học trên máy tính & điện thoại'].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <HeroPreview />
          </div>
        </section>

        {/* Tính năng */}
        <section id="tinh-nang" className="scroll-mt-20 py-20 border-t border-white/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center space-y-3 mb-12">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Một nơi cho đủ các kỹ năng</h2>
              <p className="text-slate-400">Từ học bài, ôn từ, luyện viết – nói đến thi thử, mọi thứ đều nằm trong một tài khoản.</p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="group flex flex-col rounded-3xl bg-slate-900/70 border border-white/5 p-6 hover:border-white/15 hover:-translate-y-0.5 transition"
                >
                  <span className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center shadow-lg mb-4`}>
                    <f.icon className="w-5 h-5 text-white" />
                  </span>
                  <h3 className="font-bold text-white mb-2">{f.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed flex-1">{f.desc}</p>
                  <Link to={f.to} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-300 group-hover:text-blue-200">
                    {f.cta} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Cách học */}
        <section id="cach-hoc" className="scroll-mt-20 py-20 bg-slate-900/40 border-y border-white/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center space-y-3 mb-12">
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Học theo 4 bước</h2>
              <p className="text-slate-400">Biết mình ở đâu, học đúng thứ cần học, và đo được tiến bộ.</p>
            </div>
            <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-3xl bg-slate-950/60 border border-white/5 p-6">
                  <span className="absolute top-5 right-6 text-5xl font-black text-white/5">{i + 1}</span>
                  <s.icon className="w-7 h-7 text-blue-300 mb-4" />
                  <h3 className="font-bold text-white mb-2">{s.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{s.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Thi thử TOEIC */}
        <section id="toeic" className="scroll-mt-20 py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 items-center">
            <div className="order-2 lg:order-1 rounded-3xl bg-slate-900/70 border border-white/10 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Kết quả theo Part</span>
                <span className="text-xs text-slate-400">Đề thi thử TOEIC</span>
              </div>
              {[
                ['Part 1 · Mô tả hình ảnh', 5, 6],
                ['Part 2 · Hỏi & Đáp', 19, 25],
                ['Part 3 · Hội thoại', 28, 39],
                ['Part 4 · Bài nói', 21, 30],
                ['Part 5 · Điền vào câu', 24, 30],
                ['Part 6 · Điền đoạn văn', 11, 16],
                ['Part 7 · Đọc hiểu', 37, 54]
              ].map(([label, ok, total]) => (
                <div key={label} className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>{label}</span>
                    <span className="font-semibold">
                      {ok}/{total}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-400" style={{ width: `${(ok / total) * 100}%` }} />
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-slate-500">Hình minh họa giao diện trang kết quả.</p>
            </div>
            <div className="order-1 lg:order-2 space-y-5">
              <span className="text-sm font-semibold text-violet-300">Thi thử TOEIC Listening & Reading</span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Làm đề như thi thật, xem lại như có gia sư</h2>
              <ul className="space-y-3 text-slate-300">
                {[
                  [Headphones, 'Part 3–4 nghe theo nhóm câu với một audio chung; Part 1 có hình, Part 2 có 3 phương án.'],
                  [FileText, 'Part 6–7 hiện đoạn văn bên cạnh câu hỏi, không phải cuộn qua lại.'],
                  [Clock, 'Đồng hồ đếm ngược, gắn cờ câu cần xem lại, tự nộp khi hết giờ.'],
                  [CheckCircle2, 'Xem lại đáp án, lời giải tiếng Việt, transcript và bản dịch; điểm Listening/Reading quy đổi 990.']
                ].map(([Icon, text]) => (
                  <li key={text} className="flex gap-3">
                    <Icon className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/exams"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-slate-900 font-bold hover:bg-slate-200 transition"
              >
                Xem danh sách đề <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Hỏi đáp */}
        <section id="hoi-dap" className="scroll-mt-20 py-20 bg-slate-900/40 border-y border-white/5">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-center mb-10">Câu hỏi thường gặp</h2>
            <div className="space-y-3">
              {FAQS.map((f) => (
                <details key={f.q} className="group rounded-2xl bg-slate-950/60 border border-white/5 open:border-white/15">
                  <summary className="cursor-pointer list-none flex items-center justify-between gap-4 px-5 py-4 font-semibold">
                    {f.q}
                    <span className="text-slate-500 transition group-open:rotate-45 text-xl leading-none">+</span>
                  </summary>
                  <p className="px-5 pb-5 text-sm text-slate-400 leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 p-10 sm:p-14 text-center">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-2xl" aria-hidden />
              <h2 className="relative text-3xl sm:text-4xl font-extrabold tracking-tight">Bắt đầu học ngay hôm nay</h2>
              <p className="relative mt-3 text-blue-100 max-w-xl mx-auto">
                Tạo tài khoản trong chưa đầy một phút bằng email hoặc tài khoản Google.
              </p>
              <div className="relative mt-8 flex flex-col sm:flex-row gap-3 justify-center">
                <Link to="/register" className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-indigo-700 font-bold hover:bg-blue-50 transition">
                  Tạo tài khoản miễn phí <ArrowRight className="w-4 h-4" />
                </Link>
                <Link to="/login" className="inline-flex items-center justify-center px-6 py-3.5 rounded-2xl border border-white/30 font-semibold hover:bg-white/10 transition">
                  Tôi đã có tài khoản
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/5 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-400" />
            <span>English Learn – Nền tảng học tiếng Anh & luyện thi TOEIC</span>
          </div>
          <nav className="flex gap-5">
            <Link to="/courses" className="hover:text-slate-300">Khóa học</Link>
            <Link to="/vocabularies" className="hover:text-slate-300">Từ vựng</Link>
            <Link to="/exams" className="hover:text-slate-300">Đề thi</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
