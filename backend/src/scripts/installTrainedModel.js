/**
 * Cài model vừa train trên Kaggle vào Ollama ở máy này.
 *
 *   npm run ai:install-model            -> lượt train thành công mới nhất
 *   npm run ai:install-model -- 12      -> lượt train #12
 *
 * Cần: DB (đọc từ backend/.env), Ollama đang chạy, HF_TOKEN trong .env nếu repo Hugging Face private.
 * Các bước: tải GGUF + Modelfile từ link model_url -> ai_training/models/ -> ollama create -> đánh dấu installed_at.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const axios = require('axios');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const aiTrainingModel = require('../models/aiTrainingModel');
const { pool } = require('../config/db');

const AI_DIR = path.resolve(__dirname, '../../../ai_training');
const MODELS_DIR = path.join(AI_DIR, 'models');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'english-qg';

const download = async (url, dest) => {
  const headers = process.env.HF_TOKEN ? { Authorization: `Bearer ${process.env.HF_TOKEN}` } : {};
  const res = await axios.get(url, { headers, responseType: 'stream', timeout: 0, maxRedirects: 5 });
  const total = Number(res.headers['content-length']) || 0;
  let done = 0;
  let lastPrint = 0;
  const tmp = `${dest}.part`;
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmp);
    res.data.on('data', (chunk) => {
      done += chunk.length;
      if (total && Date.now() - lastPrint > 2000) {
        lastPrint = Date.now();
        process.stdout.write(`\r   ${(done / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB`);
      }
    });
    res.data.pipe(out);
    out.on('finish', resolve);
    out.on('error', reject);
    res.data.on('error', reject);
  });
  fs.renameSync(tmp, dest);
  if (total) process.stdout.write('\n');
};

const main = async () => {
  const runId = process.argv[2] ? Number(process.argv[2]) : null;
  const run = runId ? await aiTrainingModel.findRunById(runId) : await aiTrainingModel.findLatestSucceededRun();
  if (!run) throw new Error(runId ? `Không tìm thấy lượt train #${runId}` : 'Chưa có lượt train thành công nào có model_url');
  if (run.status !== 'succeeded') throw new Error(`Lượt train #${run.id} chưa thành công (${run.status})`);
  if (!run.model_url) {
    throw new Error(`Lượt train #${run.id} không có model_url – tải file .gguf ở tab Output của Kaggle (${run.kaggle_url || 'notebook'}) vào ai_training/models/ rồi chạy: cd ai_training && ollama create ${OLLAMA_MODEL} -f Modelfile`);
  }

  console.log(`📦 Lượt train #${run.id} – ${run.model_url}`);
  fs.mkdirSync(MODELS_DIR, { recursive: true });
  const ggufName = decodeURIComponent(run.model_url.split('/').pop());
  const ggufPath = path.join(MODELS_DIR, ggufName);
  const modelfileUrl = run.model_url.replace(/[^/]+$/, 'Modelfile');

  console.log('⬇️  Tải Modelfile...');
  await download(modelfileUrl, path.join(AI_DIR, 'Modelfile'));
  console.log(`⬇️  Tải ${ggufName}...`);
  await download(run.model_url, ggufPath);

  console.log(`🛠️  ollama create ${OLLAMA_MODEL} -f Modelfile`);
  const result = spawnSync('ollama', ['create', OLLAMA_MODEL, '-f', 'Modelfile'], { cwd: AI_DIR, stdio: 'inherit' });
  if (result.error) throw new Error(`Không chạy được ollama: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`ollama create thất bại (mã ${result.status})`);

  await aiTrainingModel.updateRun(run.id, { installed_at: new Date() });
  console.log(`✅ Đã cài model '${OLLAMA_MODEL}' từ lượt train #${run.id}. Kiểm tra ở trang Admin → AI Questions.`);
};

main()
  .catch((err) => {
    console.error(`❌ ${err.response ? `HTTP ${err.response.status} khi tải file (repo private? kiểm tra HF_TOKEN)` : err.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
