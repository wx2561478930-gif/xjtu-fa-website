const express = require('express');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const db = require('../db/database');
const { requireAuth, requireRoles } = require('../middleware/auth');
const { uploadImage, uploadFile } = require('../middleware/upload');
const { sanitizeRichHtml, sanitizeUrl, stripHtmlToText } = require('../utils/sanitize');

const router = express.Router();
router.use(requireAuth);

// 仅高级管理员与中级管理员可维护新闻、公告、资料下载及文档上传；「赛务管理员」(match_admin) 仅限赛事管理、球队管理与球员管理
const requireGeneralContent = requireRoles('superadmin', 'admin');

function safeJsonParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function getDirSizeBytes(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirSizeBytes(full);
    } else if (entry.isFile()) {
      total += fs.statSync(full).size;
    }
  }
  return total;
}

function sanitizeAttachmentsList(list) {
  if (!Array.isArray(list)) return [];
  const cleaned = [];
  for (const item of list.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const url = sanitizeUrl(item.url);
    if (!url) continue;
    cleaned.push({
      name: String(item.name || '附件文件').trim().slice(0, 120),
      url,
      size: Math.max(0, Number(item.size || 0)),
    });
  }
  return cleaned;
}

function sanitizeGalleryList(list) {
  if (!Array.isArray(list)) return [];
  const cleaned = [];
  for (const item of list.slice(0, 24)) {
    if (!item || typeof item !== 'object') continue;
    const url = sanitizeUrl(item.url);
    if (!url) continue;
    cleaned.push({
      url,
      caption: String(item.caption || '').trim().slice(0, 140),
    });
  }
  return cleaned;
}

function tryCleanupUnreferencedUpload(fileUrl) {
  if (typeof fileUrl !== 'string' || !fileUrl.startsWith('/uploads/files/')) return;
  const stillUsed = db.get('SELECT COUNT(*) AS cnt FROM resources WHERE file_url = ?', [fileUrl]);
  if (stillUsed && Number(stillUsed.cnt) > 0) return;

  const rel = fileUrl.slice('/uploads/'.length);
  const resolvedRoot = path.resolve(config.UPLOAD_DIR);
  const absPath = path.resolve(resolvedRoot, rel);
  if (absPath.startsWith(resolvedRoot + path.sep) && fs.existsSync(absPath)) {
    try {
      fs.unlinkSync(absPath);
    } catch (_) {
      // 忽略清理异常
    }
  }
}

// 仪表盘统计
router.get('/dashboard', (req, res) => {
  const publishedNews = Number((db.get('SELECT COUNT(*) AS cnt FROM news WHERE is_published = 1') || {}).cnt || 0);
  const carouselNews = Number((db.get('SELECT COUNT(*) AS cnt FROM news WHERE is_published = 1 AND is_carousel = 1') || {}).cnt || 0);
  const draftNews = Number((db.get('SELECT COUNT(*) AS cnt FROM news WHERE is_published = 0') || {}).cnt || 0);
  const publishedNotices = Number((db.get('SELECT COUNT(*) AS cnt FROM notices WHERE is_published = 1') || {}).cnt || 0);
  const draftNotices = Number((db.get('SELECT COUNT(*) AS cnt FROM notices WHERE is_published = 0') || {}).cnt || 0);
  const totalResources = Number((db.get('SELECT COUNT(*) AS cnt FROM resources') || {}).cnt || 0);
  const totalDownloads = Number((db.get('SELECT COALESCE(SUM(download_count), 0) AS total FROM resources') || {}).total || 0);
  const totalArchives = Number((db.get('SELECT COUNT(*) AS cnt FROM archives') || {}).cnt || 0);
  const totalTeams = Number((db.get('SELECT COUNT(*) AS cnt FROM teams') || {}).cnt || 0);
  const totalPlayers = Number((db.get('SELECT COUNT(*) AS cnt FROM players') || {}).cnt || 0);
  const totalMatches = Number((db.get('SELECT COUNT(*) AS cnt FROM matches') || {}).cnt || 0);
  const activeUsers = Number((db.get('SELECT COUNT(*) AS cnt FROM users WHERE is_active = 1') || {}).cnt || 0);

  const dbSize = fs.existsSync(config.DB_PATH) ? fs.statSync(config.DB_PATH).size : 0;
  const uploadsSize =
    getDirSizeBytes(config.UPLOAD_IMAGES_DIR) + getDirSizeBytes(config.UPLOAD_FILES_DIR);

  const isMatchOnly = req.user && req.user.role === 'match_admin';
  const recentLogs = isMatchOnly
    ? db.all(
        `SELECT l.id, l.user_id,
                COALESCE(u.username, l.username) AS username,
                COALESCE(NULLIF(u.account_uid, ''), l.account_uid, '') AS account_uid,
                l.action, l.target, l.created_at
         FROM audit_logs l
         LEFT JOIN users u ON u.id = l.user_id
         WHERE l.user_id = ? OR l.action LIKE '%ARCHIVE%' OR l.action LIKE '%TEAM%' OR l.action LIKE '%PLAYER%' OR l.action LIKE '%MATCH%'
         ORDER BY l.id DESC LIMIT 10`,
        [req.user.id]
      )
    : db.all(
        `SELECT l.id, l.user_id,
                COALESCE(u.username, l.username) AS username,
                COALESCE(NULLIF(u.account_uid, ''), l.account_uid, '') AS account_uid,
                l.action, l.target, l.created_at
         FROM audit_logs l
         LEFT JOIN users u ON u.id = l.user_id
         ORDER BY l.id DESC LIMIT 10`
      );

  res.json({
    stats: {
      publishedNews,
      carouselNews,
      draftNews,
      publishedNotices,
      draftNotices,
      totalResources,
      totalDownloads,
      totalArchives,
      totalTeams,
      totalPlayers,
      totalMatches,
      activeUsers,
      dbSizeBytes: dbSize,
      uploadsSizeBytes: uploadsSize,
    },
    recentLogs,
  });
});

// 上传图片（富文本插图、封面、图集、Logo/横幅/二维码）
router.post('/upload/image', uploadImage.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择要上传的图片文件' });
  }
  const url = `/uploads/images/${req.file.filename}`;
  return res.json({
    url,
    filename: req.file.filename,
    originalName: req.file.decodedName || req.file.originalname,
    size: req.file.size,
  });
});

// 上传文档资料或公告附件
router.post('/upload/file', requireGeneralContent, uploadFile.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择要上传的文件' });
  }
  const originalName = req.file.decodedName || req.file.originalname;
  const ext = path.extname(originalName).replace('.', '').toUpperCase() || 'FILE';
  const url = `/uploads/files/${req.file.filename}`;
  return res.json({
    url,
    filename: req.file.filename,
    originalName,
    ext,
    size: req.file.size,
  });
});

// ================= 新闻动态 CRUD =================
router.use('/news', requireGeneralContent);
router.get('/news', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const where = [];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.all(
    `SELECT * FROM news ${whereSql} ORDER BY is_carousel DESC, carousel_order DESC, published_at DESC, id DESC`,
    params
  );

  const catRows = db.all('SELECT DISTINCT category FROM news ORDER BY category ASC');

  res.json({
    items: rows.map((row) => ({
      ...row,
      id: Number(row.id),
      is_carousel: Number(row.is_carousel) === 1,
      carousel_order: Number(row.carousel_order || 0),
      is_published: Number(row.is_published) === 1,
      views: Number(row.views || 0),
    })),
    categories: catRows.map((c) => c.category),
  });
});

// 批量保存首页新闻轮播拖拽顺序（按传入 ID 数组从前到后递减赋权）
router.put('/news/carousel-order', (req, res) => {
  const ids = req.body && Array.isArray(req.body.ids) ? req.body.ids : [];
  const cleanIds = ids
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isInteger(n) && n > 0);

  if (cleanIds.length === 0) {
    return res.status(400).json({ error: '缺少有效的轮播顺序列表' });
  }

  const now = db.nowIso();
  const baseWeight = cleanIds.length * 10;
  db.transaction(() => {
    cleanIds.forEach((id, idx) => {
      const weight = baseWeight - idx * 10;
      db.run(
        'UPDATE news SET carousel_order = ?, is_carousel = 1, updated_at = ? WHERE id = ?',
        [weight, now, id],
        { persist: false }
      );
    });
  });

  db.recordAudit(req.user, 'REORDER_CAROUSEL', `调整首页新闻滚动顺序（共 ${cleanIds.length} 条）`);
  return res.json({ ok: true, message: '首页新闻滚动顺序已保存' });
});

router.get('/news/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.get('SELECT * FROM news WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '新闻动态不存在' });
  return res.json({
    item: {
      ...row,
      id: Number(row.id),
      is_carousel: Number(row.is_carousel) === 1,
      carousel_order: Number(row.carousel_order || 0),
      is_published: Number(row.is_published) === 1,
      views: Number(row.views || 0),
    },
  });
});

router.post('/news', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '协会要闻').trim() || '协会要闻';
  const coverImage = sanitizeUrl(body.cover_image || '');
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const summary = String(body.summary || '').trim() || stripHtmlToText(contentHtml, 120);
  const isCarousel = body.is_carousel ? 1 : 0;
  const carouselOrder = parseInt(body.carousel_order || '0', 10) || 0;
  const isPublished = body.is_published === false ? 0 : 1;
  const authorName = String(body.author_name || '').trim().slice(0, 60) || req.user.username || '西交大足协';
  const now = db.nowIso();
  const publishedAt = body.published_at ? String(body.published_at) : now;

  if (!title) return res.status(400).json({ error: '新闻标题不能为空' });
  if (!stripHtmlToText(contentHtml, 10) && !contentHtml.includes('<img')) {
    return res.status(400).json({ error: '新闻正文内容不能为空' });
  }

  const result = db.run(
    `INSERT INTO news (title, category, summary, cover_image, content_html, is_carousel, carousel_order, is_published, views, author_id, author_name, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      summary.slice(0, 300),
      coverImage,
      contentHtml,
      isCarousel,
      carouselOrder,
      isPublished,
      req.user.id,
      authorName,
      publishedAt,
      now,
      now,
    ]
  );

  db.recordAudit(req.user, 'CREATE_NEWS', `发布新闻《${title.slice(0, 60)}》`);
  return res.status(201).json({ id: result.lastInsertRowid, message: '新闻动态发布成功' });
});

router.put('/news/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT * FROM news WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '新闻动态不存在' });

  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '协会要闻').trim() || '协会要闻';
  const coverImage = sanitizeUrl(body.cover_image || '');
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const summary = String(body.summary || '').trim() || stripHtmlToText(contentHtml, 120);
  const isCarousel = body.is_carousel ? 1 : 0;
  const carouselOrder = parseInt(body.carousel_order || '0', 10) || 0;
  const isPublished = body.is_published === false ? 0 : 1;
  const authorName = String(body.author_name || '').trim().slice(0, 60) || existing.author_name || req.user.username || '西交大足协';
  const publishedAt = body.published_at ? String(body.published_at) : existing.published_at;
  const now = db.nowIso();

  if (!title) return res.status(400).json({ error: '新闻标题不能为空' });
  if (!stripHtmlToText(contentHtml, 10) && !contentHtml.includes('<img')) {
    return res.status(400).json({ error: '新闻正文内容不能为空' });
  }

  db.run(
    `UPDATE news
     SET title = ?, category = ?, summary = ?, cover_image = ?, content_html = ?, is_carousel = ?, carousel_order = ?, is_published = ?, author_name = ?, published_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      summary.slice(0, 300),
      coverImage,
      contentHtml,
      isCarousel,
      carouselOrder,
      isPublished,
      authorName,
      publishedAt,
      now,
      id,
    ]
  );

  db.recordAudit(req.user, 'UPDATE_NEWS', `更新新闻《${title.slice(0, 60)}》`);
  return res.json({ ok: true, message: '新闻动态更新成功' });
});

// 列表一键开关「首页大展板滚动」
router.patch('/news/:id/carousel', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, title, is_carousel FROM news WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '新闻动态不存在' });

  const nextVal = req.body && req.body.is_carousel !== undefined
    ? (req.body.is_carousel ? 1 : 0)
    : (Number(existing.is_carousel) === 1 ? 0 : 1);

  db.run('UPDATE news SET is_carousel = ?, updated_at = ? WHERE id = ?', [nextVal, db.nowIso(), id]);
  db.recordAudit(req.user, 'TOGGLE_NEWS_CAROUSEL', `${nextVal ? '加入' : '移出'}首页轮播《${existing.title}》`);
  return res.json({ ok: true, is_carousel: nextVal === 1, message: nextVal ? '已加入首页顶部新闻滚动栏' : '已移出首页顶部新闻滚动栏' });
});

router.delete('/news/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, title FROM news WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '新闻动态不存在' });

  db.run('DELETE FROM news WHERE id = ?', [id]);
  db.recordAudit(req.user, 'DELETE_NEWS', `删除新闻《${existing.title}》`);
  return res.json({ ok: true, message: '新闻动态已删除' });
});

// ================= 通知公告 CRUD =================
router.use('/notices', requireGeneralContent);
router.get('/notices', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const where = [];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.all(
    `SELECT * FROM notices ${whereSql} ORDER BY is_pinned DESC, published_at DESC, id DESC`,
    params
  );

  const catRows = db.all('SELECT DISTINCT category FROM notices ORDER BY category ASC');

  res.json({
    items: rows.map((row) => ({
      ...row,
      id: Number(row.id),
      is_pinned: Number(row.is_pinned) === 1,
      is_published: Number(row.is_published) === 1,
      views: Number(row.views || 0),
      attachments: safeJsonParse(row.attachments_json || '[]', []),
    })),
    categories: catRows.map((c) => c.category),
  });
});

router.get('/notices/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.get('SELECT * FROM notices WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '公告不存在' });
  return res.json({
    item: {
      ...row,
      id: Number(row.id),
      is_pinned: Number(row.is_pinned) === 1,
      is_published: Number(row.is_published) === 1,
      views: Number(row.views || 0),
      attachments: safeJsonParse(row.attachments_json || '[]', []),
    },
  });
});

router.post('/notices', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '常规通知').trim() || '常规通知';
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const summary = String(body.summary || '').trim() || stripHtmlToText(contentHtml, 120);
  const isPinned = body.is_pinned ? 1 : 0;
  const isPublished = body.is_published === false ? 0 : 1;
  const attachments = sanitizeAttachmentsList(body.attachments);
  const authorName = String(body.author_name || '').trim().slice(0, 60) || req.user.username || '西交大足协';
  const now = db.nowIso();
  const publishedAt = body.published_at ? String(body.published_at) : now;

  if (!title) return res.status(400).json({ error: '公告标题不能为空' });
  if (!stripHtmlToText(contentHtml, 10) && !contentHtml.includes('<img')) {
    return res.status(400).json({ error: '公告正文内容不能为空' });
  }

  const result = db.run(
    `INSERT INTO notices (title, category, summary, content_html, is_pinned, is_published, attachments_json, views, author_id, author_name, published_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      summary.slice(0, 300),
      contentHtml,
      isPinned,
      isPublished,
      JSON.stringify(attachments),
      req.user.id,
      authorName,
      publishedAt,
      now,
      now,
    ]
  );

  db.recordAudit(req.user, 'CREATE_NOTICE', `发布公告《${title.slice(0, 60)}》`);
  return res.status(201).json({ id: result.lastInsertRowid, message: '公告创建成功' });
});

router.put('/notices/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT * FROM notices WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '公告不存在' });

  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '常规通知').trim() || '常规通知';
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const summary = String(body.summary || '').trim() || stripHtmlToText(contentHtml, 120);
  const isPinned = body.is_pinned ? 1 : 0;
  const isPublished = body.is_published === false ? 0 : 1;
  const attachments = sanitizeAttachmentsList(body.attachments);
  const authorName = String(body.author_name || '').trim().slice(0, 60) || existing.author_name || req.user.username || '西交大足协';
  const publishedAt = body.published_at ? String(body.published_at) : existing.published_at;
  const now = db.nowIso();

  if (!title) return res.status(400).json({ error: '公告标题不能为空' });
  if (!stripHtmlToText(contentHtml, 10) && !contentHtml.includes('<img')) {
    return res.status(400).json({ error: '公告正文内容不能为空' });
  }

  db.run(
    `UPDATE notices
     SET title = ?, category = ?, summary = ?, content_html = ?, is_pinned = ?, is_published = ?, attachments_json = ?, author_name = ?, published_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      summary.slice(0, 300),
      contentHtml,
      isPinned,
      isPublished,
      JSON.stringify(attachments),
      authorName,
      publishedAt,
      now,
      id,
    ]
  );

  db.recordAudit(req.user, 'UPDATE_NOTICE', `更新公告《${title.slice(0, 60)}》`);
  return res.json({ ok: true, message: '公告更新成功' });
});

router.delete('/notices/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, title FROM notices WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '公告不存在' });

  db.run('DELETE FROM notices WHERE id = ?', [id]);
  db.recordAudit(req.user, 'DELETE_NOTICE', `删除公告《${existing.title}》`);
  return res.json({ ok: true, message: '公告已删除' });
});

// ================= 资料下载 CRUD =================
router.use('/resources', requireGeneralContent);
router.get('/resources', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const where = [];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR description LIKE ? OR file_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.all(
    `SELECT * FROM resources ${whereSql} ORDER BY is_featured DESC, created_at DESC, id DESC`,
    params
  );

  const catRows = db.all('SELECT DISTINCT category FROM resources ORDER BY category ASC');

  res.json({
    items: rows.map((row) => ({
      ...row,
      id: Number(row.id),
      file_size: Number(row.file_size || 0),
      download_count: Number(row.download_count || 0),
      is_featured: Number(row.is_featured) === 1,
    })),
    categories: catRows.map((c) => c.category),
  });
});

router.post('/resources', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '章程制度').trim() || '章程制度';
  const description = String(body.description || '').trim();
  const storageType = body.storage_type === 'external' ? 'external' : 'local';
  const fileUrl = sanitizeUrl(body.file_url || '');
  const fileName = String(body.file_name || '').trim();
  const fileExt = String(body.file_ext || (storageType === 'external' ? 'LINK' : 'FILE'))
    .trim()
    .toUpperCase()
    .slice(0, 12);
  const fileSize = storageType === 'local' ? Math.max(0, Number(body.file_size || 0)) : 0;
  const externalCode = storageType === 'external' ? String(body.external_code || '').trim().slice(0, 32) : '';
  const isFeatured = body.is_featured ? 1 : 0;
  const authorName = String(body.author_name || '').trim().slice(0, 60) || '西安交通大学学生足球协会';
  const now = db.nowIso();

  if (!title) return res.status(400).json({ error: '资料名称不能为空' });
  if (!fileUrl) {
    return res.status(400).json({
      error: storageType === 'external' ? '请填写合法的 http:// 或 https:// 外链地址' : '请先上传资料文件',
    });
  }
  if (storageType === 'external' && !/^https?:\/\//i.test(fileUrl)) {
    return res.status(400).json({ error: '外链地址必须以 http:// 或 https:// 开头' });
  }

  const result = db.run(
    `INSERT INTO resources (title, category, description, storage_type, file_url, file_name, file_ext, file_size, external_code, download_count, is_featured, author_id, author_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      description.slice(0, 500),
      storageType,
      fileUrl,
      fileName.slice(0, 160),
      fileExt,
      fileSize,
      externalCode,
      isFeatured,
      req.user.id,
      authorName,
      now,
      now,
    ]
  );

  db.recordAudit(req.user, 'CREATE_RESOURCE', `新增资料《${title.slice(0, 60)}》`);
  return res.status(201).json({ id: result.lastInsertRowid, message: '资料发布成功' });
});

router.put('/resources/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT * FROM resources WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '资料不存在' });

  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '章程制度').trim() || '章程制度';
  const description = String(body.description || '').trim();
  const storageType = body.storage_type === 'external' ? 'external' : 'local';
  const fileUrl = sanitizeUrl(body.file_url || '');
  const fileName = String(body.file_name || '').trim();
  const fileExt = String(body.file_ext || (storageType === 'external' ? 'LINK' : 'FILE'))
    .trim()
    .toUpperCase()
    .slice(0, 12);
  const fileSize = storageType === 'local' ? Math.max(0, Number(body.file_size || 0)) : 0;
  const externalCode = storageType === 'external' ? String(body.external_code || '').trim().slice(0, 32) : '';
  const isFeatured = body.is_featured ? 1 : 0;
  const authorName =
    String(body.author_name !== undefined ? body.author_name : existing.author_name || '').trim().slice(0, 60) ||
    existing.author_name ||
    '西安交通大学学生足球协会';
  const now = db.nowIso();

  if (!title) return res.status(400).json({ error: '资料名称不能为空' });
  if (!fileUrl) return res.status(400).json({ error: '请提供有效的文件或外链地址' });
  if (storageType === 'external' && !/^https?:\/\//i.test(fileUrl)) {
    return res.status(400).json({ error: '外链地址必须以 http:// 或 https:// 开头' });
  }

  const oldUrl = existing.file_url;

  db.run(
    `UPDATE resources
     SET title = ?, category = ?, description = ?, storage_type = ?, file_url = ?, file_name = ?, file_ext = ?, file_size = ?, external_code = ?, is_featured = ?, author_name = ?, updated_at = ?
     WHERE id = ?`,
    [
      title.slice(0, 160),
      category.slice(0, 30),
      description.slice(0, 500),
      storageType,
      fileUrl,
      fileName.slice(0, 160),
      fileExt,
      fileSize,
      externalCode,
      isFeatured,
      authorName,
      now,
      id,
    ]
  );

  if (oldUrl !== fileUrl) {
    tryCleanupUnreferencedUpload(oldUrl);
  }

  db.recordAudit(req.user, 'UPDATE_RESOURCE', `更新资料《${title.slice(0, 60)}》`);
  return res.json({ ok: true, message: '资料更新成功' });
});

router.delete('/resources/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, title, file_url FROM resources WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '资料不存在' });

  db.run('DELETE FROM resources WHERE id = ?', [id]);
  tryCleanupUnreferencedUpload(existing.file_url);
  db.recordAudit(req.user, 'DELETE_RESOURCE', `删除资料《${existing.title}》`);
  return res.json({ ok: true, message: '资料已删除' });
});

// ================= 赛事 CRUD =================
const VALID_ARCHIVE_STATUS = new Set(['进行中', '已结束']);

router.get('/archives', (req, res) => {
  const q = String(req.query.q || '').trim();
  const year = String(req.query.year || '').trim();
  const eventType = String(req.query.event_type || '').trim();
  const eventStatus = String(req.query.status || '').trim();
  const where = [];
  const params = [];

  if (year && year !== '全部') {
    where.push('academic_year = ?');
    params.push(year);
  }
  if (eventType && eventType !== '全部') {
    where.push('event_type = ?');
    params.push(eventType);
  }
  if (eventStatus && eventStatus !== '全部' && VALID_ARCHIVE_STATUS.has(eventStatus)) {
    where.push('event_status = ?');
    params.push(eventStatus);
  }
  if (q) {
    where.push('(title LIKE ? OR title_en LIKE ? OR champion LIKE ? OR awards_summary LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.all(
    `SELECT a.*,
            (SELECT COUNT(*) FROM archive_teams at WHERE at.archive_id = a.id) AS teams_count,
            (SELECT COUNT(*) FROM matches m WHERE m.archive_id = a.id) AS matches_count
     FROM archives a ${whereSql} ORDER BY CASE a.event_status WHEN '进行中' THEN 0 ELSE 1 END, a.academic_year DESC, a.event_date DESC, a.id DESC`,
    params
  );

  const yearRows = db.all('SELECT DISTINCT academic_year FROM archives ORDER BY academic_year DESC');
  const typeRows = db.all('SELECT DISTINCT event_type FROM archives ORDER BY event_type ASC');

  res.json({
    items: rows.map((row) => {
      const { author_name, author_id, updated_at, ...cleanRow } = row;
      return {
        ...cleanRow,
        id: Number(row.id),
        title_en: row.title_en || '',
        event_status: row.event_status || '已结束',
        group_advance_count: row.group_advance_count !== null && row.group_advance_count !== undefined ? Number(row.group_advance_count) : 2,
        yellow_suspend_threshold: row.yellow_suspend_threshold !== null && row.yellow_suspend_threshold !== undefined ? Number(row.yellow_suspend_threshold) : 2,
        half_time_minutes: row.half_time_minutes !== null && row.half_time_minutes !== undefined ? Number(row.half_time_minutes) : 45,
        knockout_config: safeJsonParse(row.knockout_config_json || '{}', {}),
        end_date: row.end_date || '',
        champion_team_id: row.champion_team_id ? Number(row.champion_team_id) : null,
        runner_up_team_id: row.runner_up_team_id ? Number(row.runner_up_team_id) : null,
        third_place_team_id: row.third_place_team_id ? Number(row.third_place_team_id) : null,
        golden_boot_team_id: row.golden_boot_team_id ? Number(row.golden_boot_team_id) : null,
        golden_boot_player_id: row.golden_boot_player_id ? Number(row.golden_boot_player_id) : null,
        fmvp_team_id: row.fmvp_team_id ? Number(row.fmvp_team_id) : null,
        fmvp_player_id: row.fmvp_player_id ? Number(row.fmvp_player_id) : null,
        teams_count: Number(row.teams_count || 0),
        matches_count: Number(row.matches_count || 0),
        is_featured: Number(row.is_featured) === 1,
        gallery: safeJsonParse(row.gallery_json || '[]', []),
      };
    }),
    years: yearRows.map((y) => y.academic_year),
    eventTypes: typeRows.map((t) => t.event_type),
  });
});

router.get('/archives/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = db.get('SELECT * FROM archives WHERE id = ?', [id]);
  if (!row) return res.status(404).json({ error: '赛事不存在' });
  const { author_name, author_id, updated_at, ...cleanRow } = row;
  return res.json({
    item: {
      ...cleanRow,
      id: Number(row.id),
      title_en: row.title_en || '',
      event_status: row.event_status || '已结束',
      group_advance_count: row.group_advance_count !== null && row.group_advance_count !== undefined ? Number(row.group_advance_count) : 2,
      half_time_minutes: row.half_time_minutes !== null && row.half_time_minutes !== undefined ? Number(row.half_time_minutes) : 45,
      knockout_config: safeJsonParse(row.knockout_config_json || '{}', {}),
      end_date: row.end_date || '',
      champion_team_id: row.champion_team_id ? Number(row.champion_team_id) : null,
      runner_up_team_id: row.runner_up_team_id ? Number(row.runner_up_team_id) : null,
      third_place_team_id: row.third_place_team_id ? Number(row.third_place_team_id) : null,
      golden_boot_team_id: row.golden_boot_team_id ? Number(row.golden_boot_team_id) : null,
      golden_boot_player_id: row.golden_boot_player_id ? Number(row.golden_boot_player_id) : null,
      fmvp_team_id: row.fmvp_team_id ? Number(row.fmvp_team_id) : null,
      fmvp_player_id: row.fmvp_player_id ? Number(row.fmvp_player_id) : null,
      is_featured: Number(row.is_featured) === 1,
      gallery: safeJsonParse(row.gallery_json || '[]', []),
    },
  });
});

function resolveArchiveTeamAwards(body) {
  const toId = (v) => {
    const n = parseInt(v, 10);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const getTeamName = (tid) => {
    if (!tid) return '';
    const r = db.get('SELECT name FROM teams WHERE id = ?', [tid]);
    return r ? r.name : '';
  };
  const getPlayerName = (pid) => {
    if (!pid) return '';
    const r = db.get('SELECT name FROM players WHERE id = ?', [pid]);
    return r ? r.name : '';
  };

  const championTeamId = toId(body.champion_team_id);
  const runnerUpTeamId = toId(body.runner_up_team_id);
  const thirdPlaceTeamId = toId(body.third_place_team_id);
  const champion = championTeamId ? getTeamName(championTeamId) : '';
  const runnerUp = runnerUpTeamId ? getTeamName(runnerUpTeamId) : '';
  const thirdPlace = thirdPlaceTeamId ? getTeamName(thirdPlaceTeamId) : '';

  const goldenBootTeamId = toId(body.golden_boot_team_id);
  const goldenBootPlayerId = toId(body.golden_boot_player_id);
  const fmvpTeamId = toId(body.fmvp_team_id);
  const fmvpPlayerId = toId(body.fmvp_player_id);

  const awardParts = [];
  if (goldenBootPlayerId) {
    const pn = getPlayerName(goldenBootPlayerId);
    const tn = getTeamName(goldenBootTeamId);
    if (pn) awardParts.push(`金靴奖：${pn}${tn ? `（${tn}）` : ''}`);
  }
  if (fmvpPlayerId) {
    const pn = getPlayerName(fmvpPlayerId);
    const tn = getTeamName(fmvpTeamId);
    if (pn) awardParts.push(`FMVP：${pn}${tn ? `（${tn}）` : ''}`);
  }

  return {
    championTeamId,
    runnerUpTeamId,
    thirdPlaceTeamId,
    champion,
    runnerUp,
    thirdPlace,
    goldenBootTeamId,
    goldenBootPlayerId,
    fmvpTeamId,
    fmvpPlayerId,
    awardsSummary: awardParts.join(' | '),
  };
}

router.post('/archives', (req, res) => {
  const body = req.body || {};
  const academicYear = String(body.academic_year || '').trim();
  const eventType = String(body.event_type || '新生杯').trim() || '新生杯';
  const eventStatus = VALID_ARCHIVE_STATUS.has(body.event_status) ? body.event_status : '进行中';
  const groupAdvanceCount = Math.min(16, Math.max(0, parseInt(body.group_advance_count !== undefined ? body.group_advance_count : '2', 10) || 0));
  const yellowSuspendThreshold = Math.min(10, Math.max(0, parseInt(body.yellow_suspend_threshold !== undefined ? body.yellow_suspend_threshold : '2', 10) || 0));
  const halfTimeMinutes = Math.min(90, Math.max(5, parseInt(body.half_time_minutes !== undefined ? body.half_time_minutes : '45', 10) || 45));
  const title = String(body.title || '').trim();
  const titleEn = String(body.title_en || '').trim().slice(0, 180);
  const eventDate = String(body.event_date || '').trim() || new Date().toISOString().slice(0, 10);
  const endDate = String(body.end_date || '').trim();
  const campus = String(body.campus || '兴庆 / 创新港校区').trim();
  const resolved = resolveArchiveTeamAwards(body);
  const coverImage = sanitizeUrl(body.cover_image || '');
  const gallery = sanitizeGalleryList(body.gallery);
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const externalMediaLabel = String(body.external_media_label || '').trim();
  const externalMediaUrl = sanitizeUrl(body.external_media_url || '');
  const isFeatured = body.is_featured ? 1 : 0;
  const now = db.nowIso();

  if (!academicYear) return res.status(400).json({ error: '请选择学年（如 2025-2026学年）' });
  if (!title) return res.status(400).json({ error: '赛事名称不能为空' });

  const result = db.run(
    `INSERT INTO archives (
      academic_year, event_type, event_status, group_advance_count, yellow_suspend_threshold, half_time_minutes, title, title_en, event_date, end_date, campus,
      champion, champion_team_id, runner_up, runner_up_team_id, third_place, third_place_team_id,
      golden_boot_team_id, golden_boot_player_id, fmvp_team_id, fmvp_player_id, awards_summary,
      cover_image, gallery_json, content_html,
      external_media_label, external_media_url,
      is_featured, author_id, author_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      academicYear.slice(0, 30),
      eventType.slice(0, 30),
      eventStatus,
      groupAdvanceCount,
      yellowSuspendThreshold,
      halfTimeMinutes,
      title.slice(0, 160),
      titleEn,
      eventDate.slice(0, 40),
      endDate.slice(0, 40),
      campus.slice(0, 80),
      resolved.champion.slice(0, 120),
      resolved.championTeamId,
      resolved.runnerUp.slice(0, 120),
      resolved.runnerUpTeamId,
      resolved.thirdPlace.slice(0, 120),
      resolved.thirdPlaceTeamId,
      resolved.goldenBootTeamId,
      resolved.goldenBootPlayerId,
      resolved.fmvpTeamId,
      resolved.fmvpPlayerId,
      resolved.awardsSummary.slice(0, 400),
      coverImage,
      JSON.stringify(gallery),
      contentHtml,
      externalMediaLabel.slice(0, 120),
      externalMediaUrl,
      isFeatured,
      null,
      '',
      now,
      '',
    ]
  );

  db.recordAudit(req.user, 'CREATE_ARCHIVE', `新增赛事《${title.slice(0, 60)}》（${eventStatus}）`);
  return res.status(201).json({ id: result.lastInsertRowid, message: '赛事创建成功' });
});

router.put('/archives/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, event_status, group_advance_count, yellow_suspend_threshold, half_time_minutes FROM archives WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '赛事不存在' });

  const body = req.body || {};
  const academicYear = String(body.academic_year || '').trim();
  const eventType = String(body.event_type || '新生杯').trim() || '新生杯';
  const eventStatus = VALID_ARCHIVE_STATUS.has(body.event_status) ? body.event_status : (existing.event_status || '已结束');
  const groupAdvanceCount =
    body.group_advance_count !== undefined
      ? Math.min(16, Math.max(0, parseInt(body.group_advance_count, 10) || 0))
      : Number(existing.group_advance_count ?? 2);
  const yellowSuspendThreshold =
    body.yellow_suspend_threshold !== undefined
      ? Math.min(10, Math.max(0, parseInt(body.yellow_suspend_threshold, 10) || 0))
      : Number(existing.yellow_suspend_threshold ?? 2);
  const halfTimeMinutes =
    body.half_time_minutes !== undefined
      ? Math.min(90, Math.max(5, parseInt(body.half_time_minutes, 10) || 45))
      : Number(existing.half_time_minutes ?? 45);
  const title = String(body.title || '').trim();
  const titleEn = String(body.title_en || '').trim().slice(0, 180);
  const eventDate = String(body.event_date || '').trim() || new Date().toISOString().slice(0, 10);
  const endDate = String(body.end_date || '').trim();
  const campus = String(body.campus || '兴庆 / 创新港校区').trim();
  const resolved = resolveArchiveTeamAwards(body);
  const coverImage = sanitizeUrl(body.cover_image || '');
  const gallery = sanitizeGalleryList(body.gallery);
  const contentHtml = sanitizeRichHtml(body.content_html || '');
  const externalMediaLabel = String(body.external_media_label || '').trim();
  const externalMediaUrl = sanitizeUrl(body.external_media_url || '');
  const isFeatured = body.is_featured ? 1 : 0;
  const now = db.nowIso();

  if (!academicYear) return res.status(400).json({ error: '请选择学年（如 2025-2026学年）' });
  if (!title) return res.status(400).json({ error: '赛事名称不能为空' });

  db.run(
    `UPDATE archives
     SET academic_year = ?, event_type = ?, event_status = ?, group_advance_count = ?, yellow_suspend_threshold = ?, half_time_minutes = ?, title = ?, title_en = ?, event_date = ?, end_date = ?, campus = ?,
         champion = ?, champion_team_id = ?, runner_up = ?, runner_up_team_id = ?, third_place = ?, third_place_team_id = ?,
         golden_boot_team_id = ?, golden_boot_player_id = ?, fmvp_team_id = ?, fmvp_player_id = ?, awards_summary = ?,
         cover_image = ?, gallery_json = ?, content_html = ?,
         external_media_label = ?, external_media_url = ?,
         is_featured = ?, author_id = NULL, author_name = '', updated_at = ''
     WHERE id = ?`,
    [
      academicYear.slice(0, 30),
      eventType.slice(0, 30),
      eventStatus,
      groupAdvanceCount,
      yellowSuspendThreshold,
      halfTimeMinutes,
      title.slice(0, 160),
      titleEn,
      eventDate.slice(0, 40),
      endDate.slice(0, 40),
      campus.slice(0, 80),
      resolved.champion.slice(0, 120),
      resolved.championTeamId,
      resolved.runnerUp.slice(0, 120),
      resolved.runnerUpTeamId,
      resolved.thirdPlace.slice(0, 120),
      resolved.thirdPlaceTeamId,
      resolved.goldenBootTeamId,
      resolved.goldenBootPlayerId,
      resolved.fmvpTeamId,
      resolved.fmvpPlayerId,
      resolved.awardsSummary.slice(0, 400),
      coverImage,
      JSON.stringify(gallery),
      contentHtml,
      externalMediaLabel.slice(0, 120),
      externalMediaUrl,
      isFeatured,
      id,
    ]
  );

  db.recordAudit(req.user, 'UPDATE_ARCHIVE', `更新赛事《${title.slice(0, 60)}》（${eventStatus}）`);
  return res.json({ ok: true, message: '赛事更新成功' });
});

router.delete('/archives/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT id, title FROM archives WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '赛事不存在' });

  db.transaction(() => {
    const matchRows = db.all('SELECT id FROM matches WHERE archive_id = ?', [id]);
    for (const m of matchRows) {
      db.run('DELETE FROM match_events WHERE match_id = ?', [m.id], { persist: false });
      db.run('DELETE FROM match_lineups WHERE match_id = ?', [m.id], { persist: false });
    }
    db.run('DELETE FROM matches WHERE archive_id = ?', [id], { persist: false });
    db.run('DELETE FROM archive_officials WHERE archive_id = ?', [id], { persist: false });
    db.run('DELETE FROM archive_rosters WHERE archive_id = ?', [id], { persist: false });
    db.run('DELETE FROM archive_teams WHERE archive_id = ?', [id], { persist: false });
    db.run('DELETE FROM archives WHERE id = ?', [id], { persist: false });
  });
  db.recordAudit(req.user, 'DELETE_ARCHIVE', `删除赛事《${existing.title}》`);
  return res.json({ ok: true, message: '赛事已删除' });
});

module.exports = router;
