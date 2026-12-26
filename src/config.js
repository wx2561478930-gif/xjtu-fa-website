const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

require('dotenv').config();

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(ROOT_DIR, 'uploads');

const UPLOAD_IMAGES_DIR = path.join(UPLOAD_DIR, 'images');
const UPLOAD_FILES_DIR = path.join(UPLOAD_DIR, 'files');
const UPLOAD_TMP_DIR = path.join(UPLOAD_DIR, 'tmp');
const DB_PATH = path.join(DATA_DIR, 'xjtu-fa.sqlite');

function ensureDirectories() {
  for (const dir of [DATA_DIR, UPLOAD_DIR, UPLOAD_IMAGES_DIR, UPLOAD_FILES_DIR, UPLOAD_TMP_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function getOrCreateSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  ensureDirectories();
  const secretFile = path.join(DATA_DIR, '.session_secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 16) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

// 优先读取 Altare/Pterodactyl 注入的 SERVER_PORT，其次读取标准 PORT，本地默认 3000
const PORT = parseInt(process.env.SERVER_PORT || process.env.PORT || '3000', 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  UPLOAD_DIR,
  UPLOAD_IMAGES_DIR,
  UPLOAD_FILES_DIR,
  UPLOAD_TMP_DIR,
  DB_PATH,
  PORT,
  HOST,
  ensureDirectories,
  getSessionSecret: getOrCreateSessionSecret,
  INIT_ADMIN_USERNAME: (process.env.INIT_ADMIN_USERNAME || 'admin').trim(),
  INIT_ADMIN_PASSWORD: process.env.INIT_ADMIN_PASSWORD || 'XjtuFA@2026',
  INIT_ADMIN_NAME: (process.env.INIT_ADMIN_NAME || '西安交通大学学生足球协会').trim(),
  SEED_DEMO_DATA: String(process.env.SEED_DEMO_DATA ?? 'true').toLowerCase() !== 'false',
  MAX_FILE_SIZE: (parseInt(process.env.MAX_FILE_SIZE_MB || '25', 10) || 25) * 1024 * 1024,
  MAX_IMAGE_SIZE: (parseInt(process.env.MAX_IMAGE_SIZE_MB || '8', 10) || 8) * 1024 * 1024,
  MAX_BACKUP_SIZE: (parseInt(process.env.MAX_BACKUP_SIZE_MB || '200', 10) || 200) * 1024 * 1024,
  SESSION_COOKIE_NAME: 'xjtufa_session',
  SESSION_TTL_MS: 7 * 24 * 60 * 60 * 1000, // 7 天登录有效期
};
