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

// ================= 定时自动本地快照备份 =================
const AUTO_BACKUP_DIR = path.join(config.DATA_DIR, 'auto-backups');
const AUTO_BACKUP_NAME_RE = /^xjtufa-auto-\d{8}-\d{6}\.zip$/;
let autoBackupTimer = null;

function ensureAutoBackupDir() {
  config.ensureDirectories();
  if (!fs.existsSync(AUTO_BACKUP_DIR)) {
    fs.mkdirSync(AUTO_BACKUP_DIR, { recursive: true });
  }
}

function getAutoBackupConfig() {
  const rows = db.all(
    "SELECT key, value FROM site_settings WHERE key IN ('auto_backup_enabled', 'auto_backup_interval_days', 'auto_backup_keep_count', 'auto_backup_last_run')"
  );
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    enabled: map.auto_backup_enabled === 'true',
    interval_days: Math.min(90, Math.max(1, parseInt(map.auto_backup_interval_days || '7', 10) || 7)),
    keep_count: Math.min(20, Math.max(1, parseInt(map.auto_backup_keep_count || '5', 10) || 5)),
    last_run: map.auto_backup_last_run || '',
  };
}

function saveAutoBackupConfig({ enabled, interval_days, keep_count }) {
  const cfg = {
    enabled: Boolean(enabled),
    interval_days: Math.min(90, Math.max(1, parseInt(interval_days || '7', 10) || 7)),
    keep_count: Math.min(20, Math.max(1, parseInt(keep_count || '5', 10) || 5)),
  };
  const now = db.nowIso();
  db.transaction(() => {
    const pairs = [
      ['auto_backup_enabled', cfg.enabled ? 'true' : 'false'],
      ['auto_backup_interval_days', String(cfg.interval_days)],
      ['auto_backup_keep_count', String(cfg.keep_count)],
    ];
    for (const [k, v] of pairs) {
      db.run(
        `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [k, v, now],
        { persist: false }
      );
    }
  });
  return getAutoBackupConfig();
}

function listAutoBackups() {
  ensureAutoBackupDir();
  const entries = fs.readdirSync(AUTO_BACKUP_DIR, { withFileTypes: true });
  const list = [];
  for (const entry of entries) {
    if (!entry.isFile() || !AUTO_BACKUP_NAME_RE.test(entry.name)) continue;
    const fullPath = path.join(AUTO_BACKUP_DIR, entry.name);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (_) {
      continue;
    }
    list.push({
      filename: entry.name,
      size: Number(stat.size || 0),
      created_at: stat.mtime.toISOString(),
    });
  }
  list.sort((a, b) => b.filename.localeCompare(a.filename));
  return list;
}

function pruneAutoBackups(keepCount) {
  const limit = Math.min(20, Math.max(1, Number(keepCount || 5)));
  const list = listAutoBackups();
  if (list.length <= limit) return 0;
  let removed = 0;
  for (const item of list.slice(limit)) {
    try {
      fs.unlinkSync(path.join(AUTO_BACKUP_DIR, item.filename));
      removed += 1;
    } catch (_) {
      // 忽略清理失败
    }
  }
  return removed;
}

function runAutoBackup(triggeredBy = 'scheduler') {
  ensureAutoBackupDir();
  const cfg = getAutoBackupConfig();
  const filename = `xjtufa-auto-${formatStamp()}.zip`;
  const targetPath = path.join(AUTO_BACKUP_DIR, filename);
  const { buffer, manifest } = createBackupBuffer(triggeredBy);
  fs.writeFileSync(targetPath, buffer);
  const now = db.nowIso();
  db.run(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ('auto_backup_last_run', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [now, now]
  );
  pruneAutoBackups(cfg.keep_count);
  return {
    filename,
    size: buffer.length,
    created_at: now,
    manifest,
  };
}

function getAutoBackupFilePath(filename) {
  const clean = String(filename || '').trim();
  if (!AUTO_BACKUP_NAME_RE.test(clean)) return null;
  ensureAutoBackupDir();
  const resolvedRoot = path.resolve(AUTO_BACKUP_DIR);
  const fullPath = path.resolve(resolvedRoot, clean);
  if (!fullPath.startsWith(resolvedRoot + path.sep) || !fs.existsSync(fullPath)) return null;
  return fullPath;
}

function deleteAutoBackup(filename) {
  const fullPath = getAutoBackupFilePath(filename);
  if (!fullPath) return false;
  fs.unlinkSync(fullPath);
  return true;
}

function checkAndRunScheduledBackup() {
  try {
    const cfg = getAutoBackupConfig();
    if (!cfg.enabled) return;
    const intervalMs = cfg.interval_days * 24 * 60 * 60 * 1000;
    const lastMs = cfg.last_run ? Date.parse(cfg.last_run) : 0;
    if (!lastMs || Number.isNaN(lastMs) || Date.now() - lastMs >= intervalMs) {
      const info = runAutoBackup('auto-scheduler');
      console.log(`[AutoBackup] 已生成定时备份快照: ${info.filename} (${info.size} bytes)`);
    }
  } catch (err) {
    console.error('[AutoBackup] 定时备份执行失败:', err.message);
  }
}

function startAutoBackupScheduler() {
  if (autoBackupTimer) return;
  const bootTimer = setTimeout(() => {
    checkAndRunScheduledBackup();
  }, 60 * 1000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();

  autoBackupTimer = setInterval(() => {
    checkAndRunScheduledBackup();
  }, 60 * 60 * 1000);
  if (typeof autoBackupTimer.unref === 'function') autoBackupTimer.unref();
}

module.exports = {
  createBackupBuffer,
  restoreFromBackupZip,
  getAutoBackupConfig,
  saveAutoBackupConfig,
  listAutoBackups,
  runAutoBackup,
  getAutoBackupFilePath,
  deleteAutoBackup,
  startAutoBackupScheduler,
};
