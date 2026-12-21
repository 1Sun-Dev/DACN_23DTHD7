const courseTeacherModel = require('../models/courseTeacherModel');

/**
 * Luật phân quyền nội dung giảng dạy (khóa học, bài giảng, từ vựng):
 *  - Admin: sửa mọi thứ.
 *  - Teacher: chỉ sửa khóa học mình tạo hoặc được Admin phân công,
 *    cùng bài giảng / từ vựng thuộc các khóa đó.
 *  - Từ vựng không thuộc khóa nào (kho chung): Teacher chỉ sửa từ do chính mình thêm.
 */

const forbidden = (message) => {
  const err = new Error(message);
  err.statusCode = 403;
  return err;
};

/** Lấy { id, role } từ req.user (token có thể mang userId hoặc id) */
const actorOf = (user) => (user ? { id: Number(user.userId || user.id), role: user.role } : null);

const isAdmin = (actor) => actor?.role === 'Admin';

const canManageCourse = async (actor, courseId) => {
  if (!actor) return false;
  if (isAdmin(actor)) return true;
  if (actor.role !== 'Teacher' || !courseId) return false;
  return courseTeacherModel.isTeacherOfCourse(actor.id, courseId);
};

const assertCanManageCourse = async (actor, courseId) => {
  if (!(await canManageCourse(actor, courseId))) {
    throw forbidden('Bạn không phụ trách khóa học này nên không thể chỉnh sửa. Liên hệ Admin để được phân công.');
  }
};

/** Toàn bộ courseIds phải thuộc quyền của actor, nếu không thì báo lỗi kèm danh sách */
const assertCanManageCourses = async (actor, courseIds) => {
  if (isAdmin(actor)) return;
  const ids = [...new Set(courseIds.map(Number))];
  const allowed = actor?.role === 'Teacher' ? await courseTeacherModel.filterTeacherCourses(actor.id, ids) : [];
  const denied = ids.filter((id) => !allowed.includes(id));
  if (denied.length > 0) {
    throw forbidden(`Bạn không phụ trách khóa học #${denied.join(', #')} nên không thể thao tác.`);
  }
};

/** null = không giới hạn (Admin); mảng = các khóa Teacher được sửa */
const manageableCourseIds = async (actor) => {
  if (isAdmin(actor)) return null;
  if (actor?.role !== 'Teacher') return [];
  return courseTeacherModel.listCourseIdsOfTeacher(actor.id);
};

/** Quyền trên 1 từ vựng (row có course_id, created_by) khi đã biết danh sách khóa được sửa */
const canManageVocabRow = (actor, vocab, manageable) => {
  if (isAdmin(actor)) return true;
  if (actor?.role !== 'Teacher' || !vocab) return false;
  if (vocab.course_id) return (manageable || []).includes(Number(vocab.course_id));
  return vocab.created_by != null && Number(vocab.created_by) === actor.id;
};

const assertCanManageVocab = async (actor, vocab) => {
  if (isAdmin(actor)) return;
  const manageable = vocab.course_id ? await manageableCourseIds(actor) : [];
  if (!canManageVocabRow(actor, vocab, manageable)) {
    throw forbidden(
      vocab.course_id
        ? `Từ "${vocab.word}" thuộc khóa học bạn không phụ trách nên không thể sửa hoặc xóa.`
        : `Từ "${vocab.word}" trong kho chung do người khác thêm nên bạn không thể sửa hoặc xóa.`
    );
  }
};

module.exports = {
  actorOf,
  isAdmin,
  canManageCourse,
  assertCanManageCourse,
  assertCanManageCourses,
  manageableCourseIds,
  canManageVocabRow,
  assertCanManageVocab
};
