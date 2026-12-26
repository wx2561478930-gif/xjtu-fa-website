const fs = require('fs');
const path = require('path');
const config = require('../config');
const db = require('../db/database');

const UPLOAD_URL_REGEX = /\/uploads\/(?:images|files)\/[^\s"'<>\\)#?]+/g;

function extractUploadUrlsFromText(text, outSet) {
  if (!text || typeof text !== 'string') return;
  const matches = text.match(UPLOAD_URL_REGEX);
  if (!matches) return;
  for (const m of matches) {
    outSet.add(m);
    try {
      outSet.add(decodeURIComponent(m));
    } catch (_) {
      // 忽略异常编码
    }
  }
}

function collectReferencedUploadUrls() {
  const refs = new Set();
  const tableColumns = [
    ['site_settings', ['value']],
    ['news', ['cover_image', 'content_html']],
    ['notices', ['content_html', 'attachments_json']],
    ['resources', ['file_url']],
    ['archives', ['cover_image', 'gallery_json', 'content_html']],
    ['teams', ['logo_url', 'intro']],
    ['players', ['photo_url', 'bio']],
    ['archive_officials', ['photo_url']],
    ['referees', ['photo_url']],
  ];

  for (const [table, cols] of tableColumns) {
    try {
      const rows = db.all(`SELECT ${cols.join(', ')} FROM ${table}`);
      for (const row of rows) {
        for (const col of cols) {
          extractUploadUrlsFromText(row[col], refs);
        }
      }
    } catch (_) {
      // 容错：某些旧表或未建表情况忽略
    }
  }
  return refs;
}

function listFilesInUploadFolder(absDir, folderName) {
  const results = [];
  if (!fs.existsSync(absDir)) return results;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const fullPath = path.join(absDir, entry.name);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (_) {
      continue;
    }
    const url = `/uploads/${folderName}/${entry.name}`;
    results.push({
      url,
      filename: entry.name,
      folder: folderName,
      absPath: fullPath,
      size: Number(stat.size || 0),
      mtime: stat.mtime.toISOString(),
    });
  }
  return results;
}

function scanUploadStorage() {
  config.ensureDirectories();
  const refs = collectReferencedUploadUrls();
  const allFiles = [
    ...listFilesInUploadFolder(config.UPLOAD_IMAGES_DIR, 'images'),
    ...listFilesInUploadFolder(config.UPLOAD_FILES_DIR, 'files'),
  ];

  let totalBytes = 0;
  let usedFiles = 0;
  let usedBytes = 0;
  let orphanBytes = 0;
  const orphanFiles = [];

  for (const f of allFiles) {
    totalBytes += f.size;
    if (refs.has(f.url)) {
      usedFiles += 1;
      usedBytes += f.size;
    } else {
      orphanBytes += f.size;
      orphanFiles.push({
        url: f.url,
        filename: f.filename,
        folder: f.folder,
        size: f.size,
        mtime: f.mtime,
      });
    }
  }

  orphanFiles.sort((a, b) => b.size - a.size || b.mtime.localeCompare(a.mtime));

  return {
    totalFiles: allFiles.length,
    totalBytes,
    usedFiles,
    usedBytes,
    orphanCount: orphanFiles.length,
    orphanBytes,
    orphanFiles,
  };
}

function cleanupOrphanMedia(targetUrls = null, cleanAll = false) {
  const scan = scanUploadStorage();
  const orphanMap = new Map(scan.orphanFiles.map((f) => [f.url, f]));
  const toDelete = [];

  if (cleanAll) {
    for (const f of scan.orphanFiles) toDelete.push(f);
  } else if (Array.isArray(targetUrls)) {
    const uniq = new Set(targetUrls.map((u) => String(u || '').trim()).filter(Boolean));
    for (const u of uniq) {
      if (orphanMap.has(u)) toDelete.push(orphanMap.get(u));
    }
  }

  const resolvedRoot = path.resolve(config.UPLOAD_DIR);
  let deleted = 0;
  let freedBytes = 0;
  const deletedUrls = [];

  for (const f of toDelete) {
    const rel = f.url.slice('/uploads/'.length);
    const absPath = path.resolve(resolvedRoot, rel);
    if (!absPath.startsWith(resolvedRoot + path.sep)) continue;
    try {
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
        deleted += 1;
        freedBytes += f.size;
        deletedUrls.push(f.url);
      }
    } catch (_) {
      // 忽略单文件删除异常
    }
  }

  return {
    deleted,
    freedBytes,
    deletedUrls,
  };
}

module.exports = {
  collectReferencedUploadUrls,
  scanUploadStorage,
  cleanupOrphanMedia,
};
