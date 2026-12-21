import { createContext } from 'react';

/** true khi trang đang nằm trong khung làm việc (sidebar) – Navbar/Footer của trang học tự ẩn */
const AdminLayoutContext = createContext(false);

export default AdminLayoutContext;
