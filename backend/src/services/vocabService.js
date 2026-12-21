const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const vocabModel = require('../models/vocabModel');
const lessonModel = require('../models/lessonModel');
const access = require('./courseAccessService');

const httpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/** "  Make   Up " -> "Make Up": bỏ khoảng trắng thừa để so trùng chính xác */
const normalizeWord = (word) => String(word || '').trim().replace(/\s+/g, ' ');

const parseOptionalId = (raw) => {
  if (raw === undefined || raw === null || raw === '' || raw === 'null') return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw httpError('ID khóa học / chủ đề không hợp lệ', 400);
  return id;
};

/**
 * Kiểm tra người dùng được thêm từ vào phạm vi này:
 *  - có khóa học: phải phụ trách khóa đó (Admin luôn được)
 *  - chủ đề (nếu có) phải thuộc đúng khóa học
 */
const assertCanWriteScope = async (actor, courseId, topicId) => {
  if (courseId) await access.assertCanManageCourse(actor, courseId);
  if (topicId) {
    const topicCourseId = await lessonModel.findTopicCourseId(topicId);
    if (!courseId || topicCourseId !== courseId) {
      throw httpError('Chủ đề đã chọn không thuộc khóa học của từ vựng', 400);
    }
  }
};

const scopeLabel = (courseId) => (courseId ? 'khóa học này' : 'kho từ vựng chung');

/**
 * Xóa file vật lý lưu trữ nếu tồn tại
 */
const removeFileIfExists = (relativeUrl) => {
  if (!relativeUrl || !relativeUrl.startsWith('/uploads/')) return;
  const filePath = path.join(__dirname, '../../', relativeUrl);
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (e) {
      console.warn('Không thể xóa file:', e.message);
    }
  }
};

const vocabService = {
  /**
   * Lấy danh sách từ vựng kèm lọc & phân trang (WBS 5.2, 5.10)
   */
  async getVocabularies(query, userId = null, actor = null) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    const courseId = query.courseId ? Number(query.courseId) : undefined;
    const topicId = query.topicId ? Number(query.topicId) : undefined;
    const keyword = query.keyword ? String(query.keyword).trim() : undefined;
    const status = query.status ? String(query.status).trim() : undefined;

    const isStaff = actor && ['Admin', 'Teacher'].includes(actor.role);
    const result = await vocabModel.findVocabularies({
      courseId,
      topicId,
      keyword,
      status,
      userId,
      manageableBy: isStaff && actor.role === 'Teacher' && query.mine === 'true' ? actor.id : null,
      page,
      limit
    });

    if (isStaff) {
      const manageable = await access.manageableCourseIds(actor);
      result.items = result.items.map((v) => ({
        ...v,
        can_manage: access.canManageVocabRow(actor, v, manageable)
      }));
    }
    return result;
  },

  /**
   * Lấy chi tiết 1 từ vựng theo ID
   */
  async getVocabById(id, userId = null) {
    const vocab = await vocabModel.findVocabById(id, userId);
    if (!vocab) {
      const err = new Error('Không tìm thấy từ vựng');
      err.statusCode = 404;
      throw err;
    }
    return vocab;
  },

  /**
   * Thêm mới 1 từ vựng (WBS 5.3)
   */
  async createVocab(vocabData, files = {}, actor = null) {
    const word = normalizeWord(vocabData.word);
    const meaningVi = vocabData.meaningVi;

    if (!word) throw httpError('Từ tiếng Anh không được để trống', 400);
    if (!meaningVi || !meaningVi.trim()) throw httpError('Nghĩa tiếng Việt không được để trống', 400);

    const courseId = parseOptionalId(vocabData.courseId);
    const topicId = parseOptionalId(vocabData.topicId);
    await assertCanWriteScope(actor, courseId, topicId);

    let imageUrl = vocabData.imageUrl || null;
    let audioUrl = vocabData.audioUrl || null;

    if (files.image && files.image[0]) {
      imageUrl = `/uploads/vocab-images/${files.image[0].filename}`;
    }

    if (files.audio && files.audio[0]) {
      audioUrl = `/uploads/vocab-audio/${files.audio[0].filename}`;
    }

    const { firstInsertId, skipped } = await vocabModel.insertUniqueInScope(courseId, [
      {
        courseId,
        topicId,
        word,
        partOfSpeech: vocabData.partOfSpeech ? vocabData.partOfSpeech.trim() : null,
        ipa: vocabData.ipa ? vocabData.ipa.trim() : null,
        meaningVi: meaningVi.trim(),
        exampleEn: vocabData.exampleEn ? vocabData.exampleEn.trim() : null,
        exampleVi: vocabData.exampleVi ? vocabData.exampleVi.trim() : null,
        audioUrl,
        imageUrl,
        createdBy: actor?.id || null
      }
    ]);

    if (skipped.length > 0) {
      const err = httpError(`Từ "${word}" đã có trong ${scopeLabel(courseId)} (ID #${skipped[0].existingId})`, 409);
      err.existingId = skipped[0].existingId;
      throw err;
    }

    return await vocabModel.findVocabById(firstInsertId);
  },

  /**
   * Import từ vựng hàng loạt từ file Excel/CSV trong Transaction (WBS 5.4)
   */
  async importExcel(filePath, options = {}, actor = null) {
    let courseId;
    let topicId;
    try {
      courseId = parseOptionalId(options.courseId);
      topicId = parseOptionalId(options.topicId);
      await assertCanWriteScope(actor, courseId, topicId);
    } catch (err) {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      throw err;
    }

    if (!filePath || !fs.existsSync(filePath)) {
      const err = new Error('Không tìm thấy file Excel tải lên');
      err.statusCode = 400;
      throw err;
    }

    let workbook;
    try {
      workbook = XLSX.readFile(filePath);
    } catch (parseError) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      const err = new Error(`Lỗi đọc file Excel: ${parseError.message}`);
      err.statusCode = 400;
      throw err;
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      const err = new Error('File Excel rỗng, không có trang tính nào');
      err.statusCode = 400;
      throw err;
    }

    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

    // Xóa file tạm sau khi đã đọc dữ liệu vào bộ nhớ
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (e) {
      console.warn('Không thể xóa file tạm excel:', e.message);
    }

    if (!rawRows || rawRows.length === 0) {
      const err = new Error('File Excel không có dữ liệu hàng nào');
      err.statusCode = 400;
      throw err;
    }

    // Chuẩn hóa và ánh xạ các cột từ vựng, bỏ dòng trùng ngay trong file
    const vocabList = [];
    const seenInFile = new Set();
    const duplicatesInFile = [];
    for (const row of rawRows) {
      // Tìm các trường dựa trên nhiều biến thể tên cột (Tiếng Anh / Tiếng Việt)
      const word =
        row.word ||
        row.Word ||
        row['Từ vựng'] ||
        row['Từ tiếng Anh'] ||
        row['từ'] ||
        '';

      const partOfSpeech =
        row.part_of_speech ||
        row.partOfSpeech ||
        row.pos ||
        row['Loại từ'] ||
        row['Từ loại'] ||
        '';

      const ipa =
        row.ipa ||
        row.IPA ||
        row['Phiên âm'] ||
        row['Phát âm'] ||
        '';

      const meaningVi =
        row.meaning_vi ||
        row.meaningVi ||
        row.meaning ||
        row['Nghĩa tiếng Việt'] ||
        row['Nghĩa'] ||
        row['Ý nghĩa'] ||
        '';

      const exampleEn =
        row.example_en ||
        row.exampleEn ||
        row.example ||
        row['Ví dụ'] ||
        row['Ví dụ tiếng Anh'] ||
        '';

      const exampleVi =
        row.example_vi ||
        row.exampleVi ||
        row['Dịch ví dụ'] ||
        row['Nghĩa ví dụ'] ||
        '';

      const audioUrl = row.audio_url || row.audioUrl || row['Audio'] || null;
      const imageUrl = row.image_url || row.imageUrl || row['Image'] || null;

      const normalizedWord = normalizeWord(word);
      if (normalizedWord && meaningVi.toString().trim()) {
        const key = normalizedWord.toLowerCase();
        if (seenInFile.has(key)) {
          duplicatesInFile.push(normalizedWord);
          continue;
        }
        seenInFile.add(key);
        vocabList.push({
          courseId,
          topicId,
          createdBy: actor?.id || null,
          word: normalizedWord,
          partOfSpeech: partOfSpeech ? partOfSpeech.toString().trim() : null,
          ipa: ipa ? ipa.toString().trim() : null,
          meaningVi: meaningVi.toString().trim(),
          exampleEn: exampleEn ? exampleEn.toString().trim() : null,
          exampleVi: exampleVi ? exampleVi.toString().trim() : null,
          audioUrl: audioUrl ? audioUrl.toString().trim() : null,
          imageUrl: imageUrl ? imageUrl.toString().trim() : null
        });
      }
    }

    if (vocabList.length === 0) {
      const err = new Error(
        'Không tìm thấy dòng từ vựng hợp lệ nào trong file. Yêu cầu tối thiểu cột: word (Từ vựng) và meaning_vi (Nghĩa tiếng Việt).'
      );
      err.statusCode = 400;
      throw err;
    }

    const { insertedCount, skipped } = await vocabModel.insertUniqueInScope(courseId, vocabList);
    const skippedWords = new Set(skipped.map((x) => x.word.toLowerCase()));

    return {
      importedCount: insertedCount,
      skippedExistingCount: skipped.length,
      skippedExisting: skipped.slice(0, 50).map((x) => x.word),
      duplicatesInFileCount: duplicatesInFile.length,
      duplicatesInFile: duplicatesInFile.slice(0, 50),
      scope: scopeLabel(courseId),
      totalRowsProcessed: rawRows.length,
      sample: vocabList.filter((v) => !skippedWords.has(v.word.toLowerCase())).slice(0, 5)
    };
  },

  /**
   * Cập nhật 1 từ vựng (WBS 5.5)
   */
  async updateVocab(id, vocabData, files = {}, actor = null) {
    const existing = await vocabModel.findVocabById(id);
    if (!existing) {
      const err = new Error('Không tìm thấy từ vựng để cập nhật');
      err.statusCode = 404;
      throw err;
    }
    await access.assertCanManageVocab(actor, existing);

    // Chuyển sang khóa/chủ đề khác: phải có quyền ở nơi mới
    const nextCourseId =
      vocabData.courseId !== undefined && vocabData.courseId !== '' ? parseOptionalId(vocabData.courseId) : existing.course_id;
    const nextTopicId =
      vocabData.topicId !== undefined && vocabData.topicId !== '' ? parseOptionalId(vocabData.topicId) : existing.topic_id;
    if (nextCourseId !== existing.course_id || nextTopicId !== existing.topic_id) {
      await assertCanWriteScope(actor, nextCourseId, nextTopicId);
    }

    // Đổi chữ hoặc đổi khóa: không được trùng với từ khác cùng phạm vi
    const nextWord = vocabData.word !== undefined ? normalizeWord(vocabData.word) : existing.word;
    if (!nextWord) throw httpError('Từ tiếng Anh không được để trống', 400);
    const duplicate = await vocabModel.findDuplicateInScope(nextCourseId, nextWord, existing.id);
    if (duplicate) {
      throw httpError(`Từ "${nextWord}" đã có trong ${scopeLabel(nextCourseId)} (ID #${duplicate.id})`, 409);
    }

    let imageUrl = vocabData.imageUrl;
    let audioUrl = vocabData.audioUrl;

    if (files.image && files.image[0]) {
      // Xóa ảnh cũ nếu có
      removeFileIfExists(existing.image_url);
      imageUrl = `/uploads/vocab-images/${files.image[0].filename}`;
    }

    if (files.audio && files.audio[0]) {
      // Xóa audio cũ nếu có
      removeFileIfExists(existing.audio_url);
      audioUrl = `/uploads/vocab-audio/${files.audio[0].filename}`;
    }

    await vocabModel.updateVocab(id, {
      courseId: vocabData.courseId !== undefined ? nextCourseId : undefined,
      topicId: vocabData.topicId !== undefined ? nextTopicId : undefined,
      word: vocabData.word !== undefined ? nextWord : undefined,
      partOfSpeech: vocabData.partOfSpeech !== undefined ? vocabData.partOfSpeech.trim() : undefined,
      ipa: vocabData.ipa !== undefined ? vocabData.ipa.trim() : undefined,
      meaningVi: vocabData.meaningVi !== undefined ? vocabData.meaningVi.trim() : undefined,
      exampleEn: vocabData.exampleEn !== undefined ? vocabData.exampleEn.trim() : undefined,
      exampleVi: vocabData.exampleVi !== undefined ? vocabData.exampleVi.trim() : undefined,
      audioUrl,
      imageUrl
    });

    return await vocabModel.findVocabById(id);
  },

  /**
   * Xóa 1 từ vựng (WBS 5.6)
   */
  async deleteVocab(id, actor = null) {
    const existing = await vocabModel.findVocabById(id);
    if (!existing) {
      const err = new Error('Không tìm thấy từ vựng để xóa');
      err.statusCode = 404;
      throw err;
    }
    await access.assertCanManageVocab(actor, existing);

    removeFileIfExists(existing.image_url);
    removeFileIfExists(existing.audio_url);

    await vocabModel.deleteVocab(id);
    return true;
  },

  /**
   * Xóa nhiều từ vựng (WBS 5.7)
   */
  async bulkDeleteVocab(ids, actor = null) {
    if (!Array.isArray(ids) || ids.length === 0) {
      const err = new Error('Danh sách ID từ vựng cần xóa không hợp lệ hoặc đang rỗng');
      err.statusCode = 400;
      throw err;
    }

    const numericIds = ids.map((id) => Number(id)).filter((id) => !isNaN(id) && id > 0);
    if (numericIds.length === 0) {
      const err = new Error('Danh sách ID từ vựng không hợp lệ');
      err.statusCode = 400;
      throw err;
    }

    if (!access.isAdmin(actor)) {
      const rows = await vocabModel.findOwnershipByIds(numericIds);
      const manageable = await access.manageableCourseIds(actor);
      const denied = rows.filter((v) => !access.canManageVocabRow(actor, v, manageable));
      if (denied.length > 0) {
        const sample = denied.slice(0, 5).map((v) => `"${v.word}"`).join(', ');
        throw httpError(
          `Không thể xóa ${denied.length} từ không thuộc quyền của bạn: ${sample}${denied.length > 5 ? '…' : ''}`,
          403
        );
      }
    }

    const deletedCount = await vocabModel.bulkDeleteVocab(numericIds);
    return deletedCount;
  },

  /**
   * Đánh dấu trạng thái từ vựng của học viên (WBS 5.9)
   */
  async markUserVocabStatus(userId, vocabularyId, status) {
    if (!status || !['mastered', 'need_review'].includes(status)) {
      const err = new Error("Trạng thái từ vựng không hợp lệ. Chỉ chấp nhận: 'mastered' hoặc 'need_review'");
      err.statusCode = 400;
      throw err;
    }

    const existing = await vocabModel.findVocabById(vocabularyId);
    if (!existing) {
      const err = new Error('Không tìm thấy từ vựng để đánh dấu trạng thái');
      err.statusCode = 404;
      throw err;
    }

    await vocabModel.upsertUserVocabStatus(userId, vocabularyId, status);

    return {
      vocabularyId: Number(vocabularyId),
      status,
      updatedAt: new Date().toISOString()
    };
  }
};

module.exports = vocabService;
