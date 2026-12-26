const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_FILE_EXTS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip', '.rar', '.7z', '.txt', '.md', '.csv',
  '.jpg', '.jpeg', '.png', '.webp',
]);

function decodeOriginalFilename(rawName) {
  if (!rawName || typeof rawName !== 'string') return 'unnamed';
  try {
    // Multer / busboy 默认以 latin1 解析头部文件名，中文名需要恢复为 UTF-8
    const converted = Buffer.from(rawName, 'latin1').toString('utf8');
    // 若转换后出现非法替换符且原字符已含中文，保留原值
    if (converted.includes('\uFFFD') && /[\u4e00-\u9fa5]/.test(rawName)) {
      return rawName;
    }
    return converted;
  } catch (_) {
    return rawName;
  }
}

function makeUniqueFilename(originalName) {
  const ext = path.extname(originalName || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  const stamp = Date.now().toString(36);
  const rand = crypto.randomBytes(6).toString('hex');
  return `${stamp}-${rand}${ext}`;
}

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    config.ensureDirectories();
    cb(null, config.UPLOAD_IMAGES_DIR);
  },
  filename: (_req, file, cb) => {
    const decoded = decodeOriginalFilename(file.originalname);
    file.decodedName = decoded;
    cb(null, makeUniqueFilename(decoded));
  },
});

const fileStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    config.ensureDirectories();
    cb(null, config.UPLOAD_FILES_DIR);
  },
  filename: (_req, file, cb) => {
    const decoded = decodeOriginalFilename(file.originalname);
    file.decodedName = decoded;
    cb(null, makeUniqueFilename(decoded));
  },
});

const backupStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    config.ensureDirectories();
    cb(null, config.UPLOAD_TMP_DIR);
  },
  filename: (_req, _file, cb) => {
    cb(null, `restore-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.zip`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: config.MAX_IMAGE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      return cb(new Error('仅支持上传 JPG、PNG、WebP 或 GIF 格式的图片'));
    }
    return cb(null, true);
  },
});

const uploadFile = multer({
  storage: fileStorage,
  limits: { fileSize: config.MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_FILE_EXTS.has(ext)) {
      return cb(new Error('不支持该文件类型，请上传 PDF、Office 文档、压缩包或常见图片'));
    }
    return cb(null, true);
  },
});

const uploadBackup = multer({
  storage: backupStorage,
  limits: { fileSize: config.MAX_BACKUP_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.zip') {
      return cb(new Error('请上传由本系统导出的 .zip 整站备份压缩包'));
    }
    return cb(null, true);
  },
});

const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.xlsx', '.csv', '.txt'].includes(ext)) {
      return cb(new Error('仅支持上传 .xlsx 或 .csv 格式的球员导入表格'));
    }
    return cb(null, true);
  },
});

module.exports = {
  uploadImage,
  uploadFile,
  uploadBackup,
  uploadSpreadsheet,
  decodeOriginalFilename,
};
