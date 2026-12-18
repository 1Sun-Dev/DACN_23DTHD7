const fs = require('fs');
const path = require('path');
const axios = require('axios');

/**
 * Gọi Kaggle API giống Kaggle CLI chính thức (kagglesdk):
 *   POST https://api.kaggle.com/v1/kernels.KernelsApiService/SaveKernel            -> chạy notebook
 *   POST https://api.kaggle.com/v1/kernels.KernelsApiService/GetKernelSessionStatus -> trạng thái
 * (đường cũ www.kaggle.com/api/v1/kernels/push bỏ qua machineShape -> notebook chạy không có GPU)
 * Xác thực: KAGGLE_API_TOKEN (Bearer) hoặc KAGGLE_USERNAME + KAGGLE_KEY (Basic, file kaggle.json).
 */
const KAGGLE_API = process.env.KAGGLE_API_BASE || 'https://api.kaggle.com/v1';
const KERNELS_SERVICE = `${KAGGLE_API}/kernels.KernelsApiService`;
const NOTEBOOK_PATH = path.resolve(__dirname, '../../kaggle/train_english_qg.ipynb');

const getConfig = () => {
  const username = process.env.KAGGLE_USERNAME || '';
  const slug = process.env.KAGGLE_KERNEL_SLUG || (username ? `${username}/vibeenglish-english-qg` : '');
  return {
    username,
    key: process.env.KAGGLE_KEY || '',
    token: process.env.KAGGLE_API_TOKEN || '',
    slug,
    machineShape: process.env.KAGGLE_MACHINE_SHAPE || 'NvidiaTeslaT4',
    datasetSources: (process.env.KAGGLE_DATASET_SOURCES || 'tientd95/toeic-test')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  };
};

const isConfigured = () => {
  const c = getConfig();
  return Boolean(c.slug && (c.token || (c.username && c.key)));
};

const authOptions = () => {
  const c = getConfig();
  if (c.token) return { headers: { Authorization: `Bearer ${c.token}` } };
  return { auth: { username: c.username, password: c.key } };
};

/**
 * Đọc notebook mẫu và điền cấu hình của lượt train (các chuỗi __API_BASE__, __RUN_ID__, ...).
 * @param {Record<string,string>} values
 */
const buildNotebookText = (values) => {
  let text = fs.readFileSync(NOTEBOOK_PATH, 'utf-8');
  for (const [key, value] of Object.entries(values)) {
    // Giá trị nằm trong chuỗi JSON của file .ipynb -> phải escape theo JSON
    const escaped = JSON.stringify(String(value)).slice(1, -1);
    text = text.split(`__${key}__`).join(escaped);
  }
  // Giống Kaggle CLI: server cần source của mỗi cell là 1 chuỗi (không phải mảng) và không có output
  const nb = JSON.parse(text);
  for (const cell of nb.cells || []) {
    if (Array.isArray(cell.source)) cell.source = cell.source.join('');
    if (cell.cell_type === 'code') cell.outputs = [];
  }
  return JSON.stringify(nb);
};

/** 'KERNEL_WORKER_STATUS_RUNNING' | 'RUNNING' | 'running' -> 'running'; 'CANCEL_ACKNOWLEDGED' -> 'cancelacknowledged' */
const normalizeStatus = (status) =>
  String(status || '')
    .toLowerCase()
    .replace(/^kernel_?worker_?status_?/, '')
    .replace(/_/g, '');

const toKaggleError = (err, action) => {
  const detail = err.response?.data?.message || err.response?.data?.error || err.message;
  const e = new Error(`Kaggle API lỗi khi ${action}: ${detail}`);
  e.statusCode = 502;
  return e;
};

const kaggleService = {
  isConfigured,
  getConfig,
  buildNotebookText,
  normalizeStatus,

  /**
   * Đẩy notebook lên Kaggle -> Kaggle tạo phiên bản mới và chạy toàn bộ (giống "Save & Run All").
   */
  async pushAndRun(notebookText) {
    const c = getConfig();
    const title = c.slug.split('/')[1];
    try {
      const { data } = await axios.post(
        `${KERNELS_SERVICE}/SaveKernel`,
        {
          slug: c.slug,
          newTitle: title,
          text: notebookText,
          language: 'python',
          kernelType: 'notebook',
          isPrivate: true,
          enableGpu: true,
          enableTpu: false,
          enableInternet: true,
          machineShape: c.machineShape,
          datasetDataSources: c.datasetSources,
          competitionDataSources: [],
          kernelDataSources: [],
          modelDataSources: [],
          categoryIds: []
        },
        { ...authOptions(), timeout: 60000 }
      );
      if (data?.error) {
        const e = new Error(`Kaggle từ chối notebook: ${data.error}`);
        e.statusCode = 502;
        throw e;
      }
      return {
        kernel: c.slug,
        version: data?.versionNumber ?? null,
        url: data?.url || `https://www.kaggle.com/code/${c.slug}`
      };
    } catch (err) {
      if (err.statusCode) throw err;
      throw toKaggleError(err, 'chạy notebook');
    }
  },

  /**
   * Trạng thái phiên bản mới nhất: queued | running | complete | error | cancelAcknowledged ...
   */
  async getStatus() {
    const c = getConfig();
    const [userName, kernelSlug] = c.slug.split('/');
    try {
      const { data } = await axios.post(
        `${KERNELS_SERVICE}/GetKernelSessionStatus`,
        { userName, kernelSlug },
        { ...authOptions(), timeout: 20000 }
      );
      return { status: normalizeStatus(data?.status), failureMessage: data?.failureMessage || null };
    } catch (err) {
      throw toKaggleError(err, 'đọc trạng thái notebook');
    }
  }
};

module.exports = kaggleService;
