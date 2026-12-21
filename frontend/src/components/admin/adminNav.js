import {
  LayoutDashboard,
  BookOpen,
  BookMarked,
  FileQuestion,
  PenTool,
  Bell,
  Bot,
  Users,
  CloudDownload
} from 'lucide-react';

/**
 * Menu trang làm việc. roles: ai được thấy mục đó (route và API cũng chặn tương ứng).
 * Giáo viên chỉ thấy phần giảng dạy; Admin thấy thêm phần hệ thống.
 */
export const ADMIN_NAV = [
  {
    title: null,
    items: [{ to: '/admin', label: 'Tổng quan', icon: LayoutDashboard, roles: ['Admin', 'Teacher'], exact: true }]
  },
  {
    title: 'Giảng dạy',
    items: [
      { to: '/admin/courses', label: 'Khóa học', icon: BookOpen, roles: ['Admin', 'Teacher'] },
      { to: '/admin/vocabularies', label: 'Từ vựng', icon: BookMarked, roles: ['Admin', 'Teacher'] },
      { to: '/admin/exams', label: 'Đề thi', icon: FileQuestion, roles: ['Admin', 'Teacher'] },
      { to: '/admin/grades', label: 'Chấm bài', icon: PenTool, roles: ['Admin', 'Teacher'] },
      { to: '/admin/ai-questions', label: 'Câu hỏi AI', icon: Bot, roles: ['Admin', 'Teacher'] },
      { to: '/admin/notifications', label: 'Thông báo', icon: Bell, roles: ['Admin', 'Teacher'] }
    ]
  },
  {
    title: 'Hệ thống',
    items: [
      { to: '/admin/users', label: 'Tài khoản', icon: Users, roles: ['Admin'] },
      { to: '/admin/exam-sync', label: 'Đồng bộ đề thi', icon: CloudDownload, roles: ['Admin'] }
    ]
  }
];

/** Menu đã lọc theo vai trò (bỏ nhóm rỗng) */
export const navForRole = (role) =>
  ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter((g) => g.items.length);

/** Tiêu đề trang hiện tại theo đường dẫn (mục khớp dài nhất) */
export const titleForPath = (pathname) => {
  const all = ADMIN_NAV.flatMap((g) => g.items);
  const match = all
    .filter((i) => (i.exact ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return match?.label || 'Trang làm việc';
};
