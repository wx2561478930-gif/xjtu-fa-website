const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const config = require('../config');
const db = require('../db/database');

function formatStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
}

function addDirectoryToZip(zip, absDir, zipPrefix) {
  if (!fs.existsSync(absDir)) return 0;
  let fileCount = 0;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(absDir, entry.name);
    const entryZipPath = `${zipPrefix}/${entry.name}`;
    if (entry.isDirectory()) {
      fileCount += addDirectoryToZip(zip, fullPath, entryZipPath);
    } else if (entry.isFile()) {
      zip.addLocalFile(fullPath, zipPrefix, entry.name);
      fileCount += 1;
    }
  }
  return fileCount;
}

function createBackupBuffer(exportedBy = 'superadmin') {
  config.ensureDirectories();
  db.saveToDisk();

  const zip = new AdmZip();
  zip.addLocalFile(config.DB_PATH, 'data', 'xjtu-fa.sqlite');

  const imagesCount = addDirectoryToZip(zip, config.UPLOAD_IMAGES_DIR, 'uploads/images');
  const filesCount = addDirectoryToZip(zip, config.UPLOAD_FILES_DIR, 'uploads/files');

  const stats = {
    users: Number((db.get('SELECT COUNT(*) AS cnt FROM users') || {}).cnt || 0),
    news: Number((db.get('SELECT COUNT(*) AS cnt FROM news') || {}).cnt || 0),
    notices: Number((db.get('SELECT COUNT(*) AS cnt FROM notices') || {}).cnt || 0),
    resources: Number((db.get('SELECT COUNT(*) AS cnt FROM resources') || {}).cnt || 0),
    archives: Number((db.get('SELECT COUNT(*) AS cnt FROM archives') || {}).cnt || 0),
    teams: Number((db.get('SELECT COUNT(*) AS cnt FROM teams') || {}).cnt || 0),
    players: Number((db.get('SELECT COUNT(*) AS cnt FROM players') || {}).cnt || 0),
    matches: Number((db.get('SELECT COUNT(*) AS cnt FROM matches') || {}).cnt || 0),
    uploadImages: imagesCount,
    uploadFiles: filesCount,
  };

  const manifest = {
    app: 'xjtu-fa-website',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    exportedBy,
    stats,
  };

  zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));

  return {
    buffer: zip.toBuffer(),
    filename: `xjtu-fa-backup-${formatStamp()}.zip`,
    manifest,
  };
}

function cleanDirectoryContents(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    return;
  }
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const target = path.join(dirPath, entry.name);
    fs.rmSync(target, { recursive: true, force: true });
  }
}

function isSafeRelativeZipPath(entryName) {
  const normalized = entryName.replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || normalized.includes('..') || normalized.includes('\0')) {
    return null;
  }
  return normalized;
}

function restoreFromBackupZip(zipFilePath, restoredBy = 'superadmin') {
  config.ensureDirectories();
  const zip = new AdmZip(zipFilePath);
  const entries = zip.getEntries();

  let sqliteBuffer = null;
  let manifestData = null;
  const uploadEntries = [];

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const norm = isSafeRelativeZipPath(entry.entryName);
    if (!norm) {
      throw new Error(`备份包内包含非法路径条目：${entry.entryName}`);
    }

    if (norm === 'data/xjtu-fa.sqlite') {
      sqliteBuffer = entry.getData();
    } else if (norm === 'manifest.json') {
      try {
        manifestData = JSON.parse(entry.getData().toString('utf8'));
      } catch (_) {
        throw new Error('备份包中的 manifest.json 格式损坏');
      }
    } else if (norm.startsWith('uploads/images/') || norm.startsWith('uploads/files/')) {
      // 仅允许单层或安全的子路径，不允许隐藏文件或脚本文件
      const baseName = path.basename(norm);
      if (baseName.startsWith('.')) continue;
      const ext = path.extname(baseName).toLowerCase();
      if (['.html', '.htm', '.js', '.mjs', '.cjs', '.php', '.sh', '.exe', '.bat', '.cmd'].includes(ext)) {
        continue;
      }
      uploadEntries.push({ norm, entry });
    }
  }

  if (!sqliteBuffer || sqliteBuffer.length < 100) {
    throw new Error('备份包中未找到有效的数据库文件（data/xjtu-fa.sqlite）');
  }

  // 1. 预校验数据库完整性与核心表（若损坏会直接抛错，不改动现网数据）
  const validatedStats = db.validateDatabaseBuffer(sqliteBuffer);

  // 2. 自动为恢复前的当前状态保留一份快照，防误操作
  const preRestoreName = `pre-restore-${formatStamp()}.zip`;
  const preRestorePath = path.join(config.DATA_DIR, preRestoreName);
  try {
    const snapshot = createBackupBuffer(`auto-pre-restore-by-${restoredBy}`);
    fs.writeFileSync(preRestorePath, snapshot.buffer);
  } catch (err) {
    console.warn('[Backup] 恢复前自动快照失败:', err.message);
  }

  // 3. 恢复 uploads/images 与 uploads/files
  cleanDirectoryContents(config.UPLOAD_IMAGES_DIR);
  cleanDirectoryContents(config.UPLOAD_FILES_DIR);

  let restoredFilesCount = 0;
  const resolvedUploadRoot = path.resolve(config.UPLOAD_DIR);

  for (const { norm, entry } of uploadEntries) {
    const subPath = norm.slice('uploads/'.length);
    const destPath = path.resolve(resolvedUploadRoot, subPath);
    if (!destPath.startsWith(resolvedUploadRoot + path.sep)) {
      throw new Error(`检测到越界文件路径：${norm}`);
    }
    const parentDir = path.dirname(destPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    fs.writeFileSync(destPath, entry.getData());
    restoredFilesCount += 1;
  }

  // 4. 热切换数据库实例并落盘
  db.reloadFromBuffer(sqliteBuffer);

  return {
    preRestoreFile: preRestoreName,
    restoredFilesCount,
    dbStats: validatedStats,
    manifest: manifestData,
  };
}

module.exports = {
  createBackupBuffer,
  restoreFromBackupZip,
};
