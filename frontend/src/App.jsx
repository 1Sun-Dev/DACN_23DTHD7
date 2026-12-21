import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import useAuth from './hooks/useAuth';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import CoursesPage from './pages/CoursesPage';
import CourseDetailPage from './pages/CourseDetailPage';
import ManageCoursesPage from './pages/admin/ManageCoursesPage';
import MyCoursesPage from './pages/MyCoursesPage';
import LessonLearningPage from './pages/LessonLearningPage';
import ManageLessonsPage from './pages/admin/ManageLessonsPage';
import VocabularyLookupPage from './pages/VocabularyLookupPage';
import FlashcardStudyPage from './pages/FlashcardStudyPage';
import ManageVocabPage from './pages/admin/ManageVocabPage';
import ExamsListPage from './pages/ExamsListPage';
import ExamRoomPage from './pages/ExamRoomPage';
import ExamResultPage from './pages/ExamResultPage';
import ManageExamsPage from './pages/admin/ManageExamsPage';
import SubmissionWorkspacePage from './pages/SubmissionWorkspacePage';
import SubmissionsListPage from './pages/SubmissionsListPage';
import LearnerProgressPage from './pages/LearnerProgressPage';
import GradingWorkspacePage from './pages/teacher/GradingWorkspacePage';
import NotificationsPage from './pages/NotificationsPage';
import ManageNotificationsPage from './pages/admin/ManageNotificationsPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AiQuestionManager from './pages/admin/AiQuestionManager';
import ExamSyncManager from './pages/admin/ExamSyncManager';
import ManageUsersPage from './pages/admin/ManageUsersPage';
import AdminLayout from './components/admin/AdminLayout';
import SyncedExamPreviewPage from './pages/admin/SyncedExamPreviewPage';
import ProfilePage from './pages/ProfilePage';

const HomeRoute = () => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <DashboardPage /> : <LandingPage />;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        {/* Toast Notification Container */}
        <Toaster
          position="top-right"
          reverseOrder={false}
          toastOptions={{
            duration: 4000,
            style: {
              borderRadius: '12px',
              background: '#1e293b',
              color: '#fff',
              fontSize: '14px',
            },
            success: {
              style: {
                background: '#065f46',
                color: '#ecfdf5',
              },
            },
            error: {
              style: {
                background: '#881337',
                color: '#fff1f2',
              },
            },
          }}
        />

        {/* Cấu hình Định Tuyến (Routing) */}
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Public Courses, Vocabularies & Exams Discovery Routes */}
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/courses/:id" element={<CourseDetailPage />} />
          <Route path="/vocabularies" element={<VocabularyLookupPage />} />
          <Route path="/exams" element={<ExamsListPage />} />

          {/* Protected Routes (Yêu cầu đăng nhập) */}
          {/* Trang chủ: chưa đăng nhập -> trang giới thiệu, đã đăng nhập -> Dashboard */}
          <Route path="/" element={<HomeRoute />} />

          <Route
            path="/my-courses"
            element={
              <ProtectedRoute>
                <MyCoursesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          {/* Admin Dashboard & Management Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><AdminDashboardPage /></AdminLayout>
              </ProtectedRoute>
            }
          />
          <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} />

          <Route
            path="/admin/courses"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><ManageCoursesPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/courses/:courseId/lessons"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><ManageLessonsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/courses/:courseId/lessons/:lessonId"
            element={
              <ProtectedRoute>
                <LessonLearningPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/flashcards"
            element={
              <ProtectedRoute>
                <FlashcardStudyPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/vocabularies"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><ManageVocabPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/exams/:id/room"
            element={
              <ProtectedRoute>
                <ExamRoomPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/exams/attempts/:attemptId/result"
            element={
              <ProtectedRoute>
                <ExamResultPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/exams"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><ManageExamsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <AdminLayout><ManageUsersPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/ai-questions"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><AiQuestionManager /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/exam-sync"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <AdminLayout><ExamSyncManager /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/exam-sync/exams/:id"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <AdminLayout><SyncedExamPreviewPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/submissions"
            element={
              <ProtectedRoute>
                <SubmissionsListPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/submissions/workspace"
            element={
              <ProtectedRoute>
                <SubmissionWorkspacePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/progress"
            element={
              <ProtectedRoute>
                <LearnerProgressPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/grades"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><GradingWorkspacePage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/notifications"
            element={
              <ProtectedRoute allowedRoles={['Admin', 'Teacher']}>
                <AdminLayout><ManageNotificationsPage /></AdminLayout>
              </ProtectedRoute>
            }
          />

          {/* Fallback Route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
