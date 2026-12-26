const express = require('express');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const db = require('../db/database');
const { sanitizeUrl } = require('../utils/sanitize');
const {
  parseHometownTeamIds,
  getAllTeamStatsMap,
  getTeamRankingsList,
  getAllPlayerStatsMap,
  getHomeMatchTickerData,
  getMatchDetail,
  getTeamDetail,
  getPlayerDetail,
  getPublicRefereeDetail,
  getArchiveCompetitionData,
  getPublicCalendarData,
} = require('../utils/football-stats');

const router = express.Router();

// 基于数据库版本号的轻量级只读内存缓存（后台任意写入/恢复后 dataVersion 立即递增，零脏读）
let readCacheVersion = -1;
const readCache = new Map();

function getCached(cacheKey, computeFn) {
  const ver = db.getDataVersion();
  if (ver !== readCacheVersion) {
    readCache.clear();
    readCacheVersion = ver;
  }
  if (readCache.has(cacheKey)) {
    return readCache.get(cacheKey);
  }
  const value = computeFn();
  if (readCache.size >= 120) {
    const oldestKey = readCache.keys().next().value;
    if (oldestKey !== undefined) readCache.delete(oldestKey);
  }
  readCache.set(cacheKey, value);
  return value;
}

function safeJsonParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

const INTERNAL_SETTING_KEYS = new Set([
  'auto_backup_config',
  'admin_nav_labels',
  'v400_logs_migrated_to_rinka1019',
]);

function getSiteSettingsObject() {
  const rows = db.all('SELECT key, value FROM site_settings');
  const map = {};
  for (const row of rows) {
    if (
      INTERNAL_SETTING_KEYS.has(row.key) ||
      row.key.startsWith('admin_') ||
      row.key.startsWith('internal_')
    ) {
      continue;
    }
    map[row.key] = row.value;
  }
  map.about_departments_list = safeJsonParse(map.about_departments || '[]', []);
  map.friendly_links_list = safeJsonParse(map.friendly_links || '[]', []);
  map.leadership_terms_list = safeJsonParse(map.leadership_terms || '[]', []);
  map.identity_config_obj = safeJsonParse(map.identity_config || '{}', {});
  map.header_extra_logos_list = safeJsonParse(map.header_extra_logos || '[]', []);
  return map;
}

function getPublicStats() {
  const news = Number((db.get('SELECT COUNT(*) AS cnt FROM news WHERE is_published = 1') || {}).cnt || 0);
  const notices = Number((db.get('SELECT COUNT(*) AS cnt FROM notices WHERE is_published = 1') || {}).cnt || 0);
  const resources = Number((db.get('SELECT COUNT(*) AS cnt FROM resources') || {}).cnt || 0);
  const archives = Number((db.get('SELECT COUNT(*) AS cnt FROM archives') || {}).cnt || 0);
  const teams = Number((db.get('SELECT COUNT(*) AS cnt FROM teams') || {}).cnt || 0);
  const players = Number((db.get('SELECT COUNT(*) AS cnt FROM players') || {}).cnt || 0);
  const downloads = Number((db.get('SELECT COALESCE(SUM(download_count), 0) AS total FROM resources') || {}).total || 0);
  return { news, notices, resources, archives, teams, players, downloads };
}

function formatNews(row, includeContent = false) {
  if (!row) return null;
  const item = {
    id: Number(row.id),
    title: row.title,
    category: row.category,
    summary: row.summary,
    cover_image: row.cover_image,
    is_carousel: Number(row.is_carousel) === 1,
    carousel_order: Number(row.carousel_order || 0),
    is_published: Number(row.is_published) === 1,
    views: Number(row.views || 0),
    author_name: row.author_name,
    published_at: row.published_at,
    updated_at: row.updated_at,
  };
  if (includeContent) {
    item.content_html = row.content_html;
  }
  return item;
}

function formatNotice(row, includeContent = false) {
  if (!row) return null;
  const item = {
    id: Number(row.id),
    title: row.title,
    category: row.category,
    summary: row.summary,
    is_pinned: Number(row.is_pinned) === 1,
    is_published: Number(row.is_published) === 1,
    attachments: safeJsonParse(row.attachments_json || '[]', []),
    views: Number(row.views || 0),
    author_name: row.author_name,
    published_at: row.published_at,
    updated_at: row.updated_at,
  };
  if (includeContent) {
    item.content_html = row.content_html;
  }
  return item;
}

function formatResource(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    category: row.category,
    description: row.description,
    storage_type: row.storage_type,
    file_url: row.file_url,
    file_name: row.file_name,
    file_ext: row.file_ext,
    file_size: Number(row.file_size || 0),
    external_code: row.external_code || '',
    download_count: Number(row.download_count || 0),
    is_featured: Number(row.is_featured) === 1,
    author_name: row.author_name,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function formatArchive(row, includeContent = false) {
  if (!row) return null;
  const gallery = safeJsonParse(row.gallery_json || '[]', []);
  const item = {
    id: Number(row.id),
    academic_year: row.academic_year,
    event_type: row.event_type,
    event_status: row.event_status || '已结束',
    group_advance_count: row.group_advance_count !== null && row.group_advance_count !== undefined ? Number(row.group_advance_count) : 2,
    half_time_minutes: row.half_time_minutes !== null && row.half_time_minutes !== undefined ? Number(row.half_time_minutes) : 45,
    title: row.title,
    title_en: row.title_en || '',
    event_date: row.event_date,
    end_date: row.end_date || '',
    campus: row.campus,
    champion: row.champion,
    champion_team_id: row.champion_team_id ? Number(row.champion_team_id) : null,
    runner_up: row.runner_up,
    runner_up_team_id: row.runner_up_team_id ? Number(row.runner_up_team_id) : null,
    third_place: row.third_place,
    third_place_team_id: row.third_place_team_id ? Number(row.third_place_team_id) : null,
    golden_boot_team_id: row.golden_boot_team_id ? Number(row.golden_boot_team_id) : null,
    golden_boot_player_id: row.golden_boot_player_id ? Number(row.golden_boot_player_id) : null,
    fmvp_team_id: row.fmvp_team_id ? Number(row.fmvp_team_id) : null,
    fmvp_player_id: row.fmvp_player_id ? Number(row.fmvp_player_id) : null,
    awards_summary: row.awards_summary,
    cover_image: row.cover_image,
    gallery_count: Array.isArray(gallery) ? gallery.length : 0,
    external_media_label: row.external_media_label,
    external_media_url: row.external_media_url,
    is_featured: Number(row.is_featured) === 1,
    created_at: row.created_at,
  };
  if (includeContent) {
    item.gallery = Array.isArray(gallery) ? gallery : [];
    item.content_html = row.content_html;
  }
  return item;
}

// 全站球队与赛事中英文名称映射表（用于英文模式下全站无遗漏自动展示自定义英文名）
function getPublicEntityEnglishNames() {
  const teams = {};
  for (const r of db.all("SELECT name, name_en FROM teams WHERE name_en != ''")) {
    const zh = String(r.name || '').trim();
    const en = String(r.name_en || '').trim();
    if (zh && en) teams[zh] = en;
  }
  const archives = {};
  for (const r of db.all("SELECT title, title_en FROM archives WHERE title_en != ''")) {
    const zh = String(r.title || '').trim();
    const en = String(r.title_en || '').trim();
    if (zh && en) archives[zh] = en;
  }
  return { teams, archives };
}

// 站点基础配置与统计
router.get('/site', (_req, res) => {
  const payload = getCached('site', () => ({
    settings: getSiteSettingsObject(),
    stats: getPublicStats(),
    i18n_names: getPublicEntityEnglishNames(),
  }));
  res.json(payload);
});

// 首页聚合数据
router.get('/home', (_req, res) => {
  const payload = getCached('home', () => {
    const settings = getSiteSettingsObject();
    const stats = getPublicStats();
    const i18nNames = getPublicEntityEnglishNames();

    const carouselNews = db
      .all(
        `SELECT id, title, category, summary, cover_image, is_carousel, carousel_order, is_published, views, author_name, published_at, updated_at
         FROM news
         WHERE is_published = 1 AND is_carousel = 1
         ORDER BY carousel_order DESC, published_at DESC, id DESC
         LIMIT 8`
      )
      .map((r) => formatNews(r, false));

    const latestNews = db
      .all(
        `SELECT id, title, category, summary, cover_image, is_carousel, carousel_order, is_published, views, author_name, published_at, updated_at
         FROM news
         WHERE is_published = 1
         ORDER BY published_at DESC, id DESC
         LIMIT 6`
      )
      .map((r) => formatNews(r, false));

    const latestNotices = db
      .all(
        `SELECT id, title, category, summary, is_pinned, is_published, attachments_json, views, author_name, published_at, updated_at
         FROM notices
         WHERE is_published = 1
         ORDER BY is_pinned DESC, published_at DESC, id DESC
         LIMIT 6`
      )
      .map((r) => formatNotice(r, false));

    const featuredArchives = db
      .all(
        `SELECT id, academic_year, event_type, event_status, title, title_en, event_date, end_date, campus, champion, champion_team_id, runner_up, third_place, awards_summary, cover_image, gallery_json, external_media_label, external_media_url, is_featured, author_name, created_at, updated_at
         FROM archives
         ORDER BY CASE event_status WHEN '进行中' THEN 0 ELSE 1 END, is_featured DESC, academic_year DESC, event_date DESC, id DESC
         LIMIT 4`
      )
      .map((r) => formatArchive(r, false));

    const featuredResources = db
      .all(
        `SELECT *
         FROM resources
         ORDER BY is_featured DESC, created_at DESC, id DESC
         LIMIT 6`
      )
      .map(formatResource);

    const matchTicker = getHomeMatchTickerData();

    return {
      settings,
      stats,
      i18n_names: i18nNames,
      matchTicker,
      carouselNews,
      latestNews,
      latestNotices,
      featuredArchives,
      featuredResources,
    };
  });

  res.json(payload);
});

// 新闻动态列表
router.get('/news', (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize || '9', 10) || 9));
  const offset = (page - 1) * pageSize;

  const where = ['is_published = 1'];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ? OR content_html LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const totalRow = db.get(`SELECT COUNT(*) AS cnt FROM news ${whereSql}`, params);
  const total = Number((totalRow || {}).cnt || 0);

  const rows = db.all(
    `SELECT id, title, category, summary, cover_image, is_carousel, carousel_order, is_published, views, author_name, published_at, updated_at
     FROM news
     ${whereSql}
     ORDER BY published_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const catRows = db.all(
    `SELECT DISTINCT category FROM news WHERE is_published = 1 ORDER BY category ASC`
  );

  res.json({
    items: rows.map((r) => formatNews(r, false)),
    total,
    page,
    pageSize,
    categories: catRows.map((c) => c.category),
  });
});

// 单条新闻动态详情
router.get('/news/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的新闻 ID' });
  }
  const row = db.get('SELECT * FROM news WHERE id = ? AND is_published = 1', [id]);
  if (!row) {
    return res.status(404).json({ error: '新闻动态不存在或已下线' });
  }
  db.run('UPDATE news SET views = views + 1 WHERE id = ?', [id], { deferredPersist: true, bumpVersion: false });
  row.views = Number(row.views || 0) + 1;
  return res.json({ item: formatNews(row, true) });
});

// 通知公告列表
router.get('/notices', (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize || '10', 10) || 10));
  const offset = (page - 1) * pageSize;

  const where = ['is_published = 1'];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR summary LIKE ? OR content_html LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const totalRow = db.get(`SELECT COUNT(*) AS cnt FROM notices ${whereSql}`, params);
  const total = Number((totalRow || {}).cnt || 0);

  const rows = db.all(
    `SELECT id, title, category, summary, is_pinned, is_published, attachments_json, views, author_name, published_at, updated_at
     FROM notices
     ${whereSql}
     ORDER BY is_pinned DESC, published_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const catRows = db.all(
    `SELECT DISTINCT category FROM notices WHERE is_published = 1 ORDER BY category ASC`
  );

  res.json({
    items: rows.map((r) => formatNotice(r, false)),
    total,
    page,
    pageSize,
    categories: catRows.map((c) => c.category),
  });
});

// 单条通知公告详情
router.get('/notices/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的公告 ID' });
  }
  const row = db.get('SELECT * FROM notices WHERE id = ? AND is_published = 1', [id]);
  if (!row) {
    return res.status(404).json({ error: '公告不存在或已下线' });
  }
  db.run('UPDATE notices SET views = views + 1 WHERE id = ?', [id], { deferredPersist: true, bumpVersion: false });
  row.views = Number(row.views || 0) + 1;
  return res.json({ item: formatNotice(row, true) });
});

// 资料下载列表
router.get('/resources', (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize || '12', 10) || 12));
  const offset = (page - 1) * pageSize;

  const where = [];
  const params = [];

  if (category && category !== '全部') {
    where.push('category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(title LIKE ? OR description LIKE ? OR file_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db.get(`SELECT COUNT(*) AS cnt FROM resources ${whereSql}`, params);
  const total = Number((totalRow || {}).cnt || 0);

  const rows = db.all(
    `SELECT * FROM resources ${whereSql} ORDER BY is_featured DESC, created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const catRows = db.all('SELECT DISTINCT category FROM resources ORDER BY category ASC');

  res.json({
    items: rows.map(formatResource),
    total,
    page,
    pageSize,
    categories: catRows.map((c) => c.category),
  });
});

// 资料统一下载入口（自动统计次数 + 还原友好中文文件名）
router.get('/resources/:id/download', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的资料 ID' });
  }
  const row = db.get('SELECT * FROM resources WHERE id = ?', [id]);
  if (!row) {
    return res.status(404).json({ error: '资料不存在' });
  }

  db.run('UPDATE resources SET download_count = download_count + 1 WHERE id = ?', [id], { deferredPersist: true, bumpVersion: false });

  if (row.storage_type === 'external') {
    const safeExternal = sanitizeUrl(row.file_url);
    if (!safeExternal || !/^https?:\/\//i.test(safeExternal)) {
      return res.status(400).json({ error: '该外链地址无效，请联系管理员更新' });
    }
    return res.redirect(302, safeExternal);
  }

  // 本地文件安全校验
  const urlPath = String(row.file_url || '');
  if (!urlPath.startsWith('/uploads/')) {
    return res.status(400).json({ error: '文件路径配置异常' });
  }
  const relPath = urlPath.slice('/uploads/'.length);
  const resolvedRoot = path.resolve(config.UPLOAD_DIR);
  const absPath = path.resolve(resolvedRoot, relPath);
  if (!absPath.startsWith(resolvedRoot + path.sep) || !fs.existsSync(absPath)) {
    return res.status(404).json({ error: '文件已被移除或不存在，请联系协会管理员' });
  }

  const fallbackExt = path.extname(absPath);
  let downloadName = (row.file_name || row.title || 'download').replace(/[\\/:*?"<>|]/g, '_');
  if (fallbackExt && !downloadName.toLowerCase().endsWith(fallbackExt.toLowerCase())) {
    downloadName += fallbackExt;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(absPath, downloadName);
});

// 记录存档列表
router.get('/archives', (req, res) => {
  const year = String(req.query.year || '').trim();
  const eventType = String(req.query.event_type || '').trim();
  const q = String(req.query.q || '').trim();
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize || '10', 10) || 10));
  const offset = (page - 1) * pageSize;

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
  if (q) {
    where.push(
      '(title LIKE ? OR title_en LIKE ? OR champion LIKE ? OR runner_up LIKE ? OR third_place LIKE ? OR awards_summary LIKE ? OR content_html LIKE ?)'
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db.get(`SELECT COUNT(*) AS cnt FROM archives ${whereSql}`, params);
  const total = Number((totalRow || {}).cnt || 0);

  const rows = db.all(
    `SELECT id, academic_year, event_type, event_status, title, title_en, event_date, end_date, campus, champion, champion_team_id, runner_up, third_place, awards_summary, cover_image, gallery_json, external_media_label, external_media_url, is_featured, author_name, created_at, updated_at
     FROM archives
     ${whereSql}
     ORDER BY CASE event_status WHEN '进行中' THEN 0 ELSE 1 END, academic_year DESC, event_date DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const yearRows = db.all('SELECT DISTINCT academic_year FROM archives ORDER BY academic_year DESC');
  const typeRows = db.all('SELECT DISTINCT event_type FROM archives ORDER BY event_type ASC');

  res.json({
    items: rows.map((r) => formatArchive(r, false)),
    total,
    page,
    pageSize,
    years: yearRows.map((y) => y.academic_year),
    eventTypes: typeRows.map((t) => t.event_type),
  });
});

// 单条记录存档详情（含参赛球队、注册名单、赛程赛果、赛中事件与射手/助攻榜）
router.get('/archives/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的存档 ID' });
  }
  const item = getCached(`archive:${id}`, () => {
    const row = db.get('SELECT * FROM archives WHERE id = ?', [id]);
    if (!row) return null;
    const formatted = formatArchive(row, true);
    formatted.competition = getArchiveCompetitionData(id);
    return formatted;
  });
  if (!item) {
    return res.status(404).json({ error: '记录存档不存在' });
  }
  return res.json({ item });
});

// 跨赛事比赛日历（支持月份、场地、状态筛选）
router.get('/calendar', (req, res) => {
  const month = String(req.query.month || '').trim();
  const venue = String(req.query.venue || '').trim();
  const status = String(req.query.status || '').trim();
  const key = `calendar:${month || 'all'}:${venue || 'all'}:${status || 'all'}`;
  const data = getCached(key, () => getPublicCalendarData({ month, venue, status }));
  return res.json(data);
});

// 单场比赛导出 RFC 5545 标准日历文件（.ics），支持一键导入手机日历
function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsUtcStamp(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    dateObj.getUTCFullYear() +
    pad(dateObj.getUTCMonth() + 1) +
    pad(dateObj.getUTCDate()) +
    'T' +
    pad(dateObj.getUTCHours()) +
    pad(dateObj.getUTCMinutes()) +
    pad(dateObj.getUTCSeconds()) +
    'Z'
  );
}

router.get('/matches/:id/calendar.ics', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的比赛 ID' });
  }
  const m = getMatchDetail(id);
  if (!m) return res.status(404).json({ error: '比赛不存在' });

  const rawTime = String(m.match_time || '').trim();
  const dMatch = rawTime.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  const tMatch = rawTime.match(/(\d{1,2}):(\d{2})/);
  let startUtc;
  if (dMatch) {
    const year = parseInt(dMatch[1], 10);
    const month = parseInt(dMatch[2], 10) - 1;
    const day = parseInt(dMatch[3], 10);
    const hour = tMatch ? parseInt(tMatch[1], 10) : 12;
    const minute = tMatch ? parseInt(tMatch[2], 10) : 30;
    // 按中国标准时间 UTC+8 转为 UTC 时间戳，跨平台日历导入无时区漂移
    startUtc = new Date(Date.UTC(year, month, day, hour - 8, minute, 0));
  } else {
    startUtc = new Date();
  }
  const endUtc = new Date(startUtc.getTime() + 2 * 60 * 60 * 1000);
  const nowUtc = new Date();

  const origin = `${req.protocol}://${req.get('host')}`;
  const summary = `${m.archive_title ? `【${m.archive_title}】` : ''}${m.home_team_name} vs ${m.away_team_name}`;
  const descLines = [
    m.archive_title ? `赛事：${m.academic_year ? `${m.academic_year} ` : ''}${m.archive_title}` : '',
    m.round_name ? `轮次：${m.stage ? `${m.stage} · ` : ''}${m.round_name}` : '',
    m.match_no ? `场序号：${m.match_no}` : '',
    m.venue ? `场地：${m.venue}` : '',
    `比赛详情：${origin}/share/matches/${m.id}`,
  ].filter(Boolean);

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//XJTUFA//Match Calendar//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:xjtufa-match-${m.id}@xjtufa.org`,
    `DTSTAMP:${formatIcsUtcStamp(nowUtc)}`,
    `DTSTART:${formatIcsUtcStamp(startUtc)}`,
    `DTEND:${formatIcsUtcStamp(endUtc)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(m.venue || '西安交通大学足球场')}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    `URL:${origin}/share/matches/${m.id}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="xjtufa-match-${m.id}.ics"`);
  res.setHeader('Cache-Control', 'no-cache');
  return res.send(icsLines.join('\r\n') + '\r\n');
});

// 单场比赛详情（含双方信息、比分、赛事阶段、赛况时间轴、首发阵容与历史交锋）
router.get('/matches/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的比赛 ID' });
  }
  const detail = getCached(`match:${id}`, () => getMatchDetail(id));
  if (!detail) return res.status(404).json({ error: '比赛不存在' });
  return res.json({ item: detail });
});

// 注册球队列表（分「书院足球队」和「老乡杯足球队」两大类）
router.get('/teams', (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();

  const buildResult = () => {
    const where = [];
    const params = [];

    if (category && category !== '全部') {
      where.push('category = ?');
      params.push(category);
    }
    if (q) {
      where.push('(name LIKE ? OR name_en LIKE ? OR captain_name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db.all(
      `SELECT id, name, name_en, category, logo_url, founded_year, sort_order
       FROM teams ${whereSql}
       ORDER BY sort_order ASC, id ASC`,
      params
    );

    const statsMap = getAllTeamStatsMap();
    const rankings = getTeamRankingsList('书院足球队');
    return {
      items: rows.map((r) => {
        const id = Number(r.id);
        const st = statsMap.get(id);
        return {
          id,
          name: r.name,
          name_en: r.name_en || '',
          category: r.category,
          logo_url: r.logo_url || '',
          founded_year: r.founded_year || '',
          honors_count: st ? st.honors_count : 0,
          players_count: st ? st.players_count : 0,
          ranking_points: st ? st.ranking_points : 0,
          overall_rank: st ? st.overall_rank : 0,
          category_rank: st ? st.category_rank : 0,
        };
      }),
      rankings,
    };
  };

  return res.json(q ? buildResult() : getCached(`teams:${category || 'all'}`, buildResult));
});

// 单支球队详情（荣誉数量、近期比赛、球队数据与球员）
router.get('/teams/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的球队 ID' });
  }
  const detail = getCached(`team:${id}`, () => getTeamDetail(id));
  if (!detail) return res.status(404).json({ error: '球队不存在' });
  return res.json({ item: detail });
});

// 球员列表（按姓名汉语拼音首字母排序，默认隐藏退役球员，include_retired=1 时展示；生涯进球榜始终包含退役球员）
const pinyinCollator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', { sensitivity: 'base' });

router.get('/players', (req, res) => {
  const category = String(req.query.category || '').trim();
  const teamId = parseInt(req.query.team_id || '0', 10) || 0;
  const q = String(req.query.q || '').trim();
  const includeRetired = req.query.include_retired === '1' || req.query.include_retired === 'true';

  const buildResult = () => {
    const where = [];
    const params = [];

    if (!includeRetired) {
      where.push("(career_status IS NULL OR career_status != '退役')");
    }
    if (q) {
      where.push('name LIKE ?');
      params.push(`%${q}%`);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    let rows = db.all(`SELECT * FROM players ${whereSql}`, params);

    if (teamId > 0) {
      rows = rows.filter(
        (r) => Number(r.college_team_id) === teamId || parseHometownTeamIds(r).includes(teamId)
      );
    } else if (category === '书院足球队') {
      rows = rows.filter((r) => Boolean(r.college_team_id));
    } else if (category === '老乡杯足球队') {
      rows = rows.filter((r) => parseHometownTeamIds(r).length > 0);
    }

    // 按姓名汉语拼音首字母升序排列
    rows.sort((a, b) => pinyinCollator.compare(String(a.name || ''), String(b.name || '')) || Number(a.id) - Number(b.id));

    const teamRows = db.all('SELECT id, name, category, logo_url FROM teams ORDER BY category ASC, sort_order ASC, id ASC');
    const teamMap = new Map(teamRows.map((t) => [Number(t.id), t]));
    const statsMap = getAllPlayerStatsMap();

    const formatPlayerRow = (r) => {
      const id = Number(r.id);
      const st = statsMap.get(id) || {
        goals: Number(r.base_goals || 0),
        assists: Number(r.base_assists || 0),
        honors_count: Number(r.base_honors || 0),
        yellow_cards: 0,
        red_cards: 0,
        penalty_goals: 0,
        penalty_misses: 0,
      };
      const ct = r.college_team_id ? teamMap.get(Number(r.college_team_id)) : null;
      const htIds = parseHometownTeamIds(r);
      const hometownTeams = htIds
        .map((tid) => teamMap.get(tid))
        .filter(Boolean)
        .map((t) => ({ id: Number(t.id), name: t.name, logo_url: t.logo_url || '' }));
      return {
        id,
        name: r.name,
        photo_url: r.photo_url || '',
        jersey_number: r.jersey_number || '',
        career_status: r.career_status || '现役',
        is_special_athlete: Number(r.is_special_athlete) === 1,
        college_team: ct ? { id: Number(ct.id), name: ct.name, logo_url: ct.logo_url || '' } : null,
        hometown_team: hometownTeams[0] || null,
        hometown_teams: hometownTeams,
        goals: st.goals,
        assists: st.assists,
        appearances: st.appearances || 0,
        starts: st.starts || 0,
        honors_count: st.honors_count,
        yellow_cards: st.yellow_cards,
        red_cards: st.red_cards,
      };
    };

    const items = rows.map(formatPlayerRow);

    // 全站生涯进球榜（不受左侧筛选与是否隐藏退役球员影响，始终包含现役与退役球员的历史总进球）
    const allPlayersRows = db.all('SELECT * FROM players');
    const careerTopScorers = allPlayersRows
      .map(formatPlayerRow)
      .filter((p) => p.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.id - b.id)
      .slice(0, 20)
      .map((p) => ({
        id: p.id,
        name: p.name,
        photo_url: p.photo_url,
        career_status: p.career_status || '现役',
        is_special_athlete: Boolean(p.is_special_athlete),
        goals: p.goals,
        assists: p.assists,
        team_name:
          (p.college_team && p.college_team.name) ||
          (p.hometown_teams && p.hometown_teams.length ? p.hometown_teams.map((t) => t.name).join(' / ') : ''),
      }));

    return {
      items,
      teams: teamRows.map((t) => ({ id: Number(t.id), name: t.name, category: t.category })),
      career_top_scorers: careerTopScorers,
    };
  };

  return res.json(
    q ? buildResult() : getCached(`players:${category || 'all'}:${teamId}:${includeRetired ? '1' : '0'}`, buildResult)
  );
});

// 单个球员详情
router.get('/players/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的球员 ID' });
  }
  const detail = getCached(`player:${id}`, () => getPlayerDetail(id));
  if (!detail) return res.status(404).json({ error: '球员不存在' });
  return res.json({ item: detail });
});

// 裁判员公开列表（一级页面仅展示姓名、级别和状态，不暴露隐私字段）
router.get('/referees', (req, res) => {
  const status = String(req.query.status || '').trim();
  const level = String(req.query.level || '').trim();
  const q = String(req.query.q || '').trim();

  const buildResult = () => {
    const where = [];
    const params = [];
    if (status && status !== '全部') {
      where.push('status = ?');
      params.push(status);
    }
    if (level && level !== '全部') {
      where.push('level = ?');
      params.push(level);
    }
    if (q) {
      where.push('(name LIKE ? OR level LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db.all(
      `SELECT id, name, level, status, photo_url
       FROM referees
       ${whereSql}
       ORDER BY
         CASE status WHEN '在任' THEN 0 ELSE 1 END,
         CASE level
           WHEN '国家级裁判' THEN 1
           WHEN '国家一级裁判' THEN 2
           WHEN '国家二级裁判' THEN 3
           WHEN '国家三级裁判' THEN 4
           WHEN '校级裁判' THEN 5
           WHEN '实习裁判' THEN 6
           ELSE 9
         END,
         id ASC`,
      params
    );
    const levelRows = db.all(
      `SELECT DISTINCT level FROM referees WHERE level != ''
       ORDER BY
         CASE level
           WHEN '国家级裁判' THEN 1
           WHEN '国家一级裁判' THEN 2
           WHEN '国家二级裁判' THEN 3
           WHEN '国家三级裁判' THEN 4
           WHEN '校级裁判' THEN 5
           WHEN '实习裁判' THEN 6
           ELSE 9
         END, level ASC`
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        name: r.name || '',
        level: r.level || '校级裁判',
        status: r.status || '在任',
        photo_url: r.photo_url || '',
      })),
      levels: levelRows.map((l) => l.level),
    };
  };

  return res.json(q ? buildResult() : getCached(`referees:${status || 'all'}:${level || 'all'}`, buildResult));
});

// 单个裁判员公开详情（含照片、级别、状态与历史执裁场次）
router.get('/referees/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的裁判员 ID' });
  }
  const detail = getCached(`referee:${id}`, () => getPublicRefereeDetail(id));
  if (!detail) return res.status(404).json({ error: '裁判员不存在' });
  return res.json({ item: detail });
});

// 全站跨板块搜索
router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return res.json({ q: '', news: [], notices: [], resources: [], archives: [], teams: [], players: [], referees: [] });
  }
  const like = `%${q}%`;

  const news = db
    .all(
      `SELECT id, title, category, summary, cover_image, is_carousel, carousel_order, is_published, views, author_name, published_at, updated_at
       FROM news
       WHERE is_published = 1 AND (title LIKE ? OR summary LIKE ? OR content_html LIKE ?)
       ORDER BY published_at DESC
       LIMIT 10`,
      [like, like, like]
    )
    .map((r) => formatNews(r, false));

  const notices = db
    .all(
      `SELECT id, title, category, summary, is_pinned, is_published, attachments_json, views, author_name, published_at, updated_at
       FROM notices
       WHERE is_published = 1 AND (title LIKE ? OR summary LIKE ? OR content_html LIKE ?)
       ORDER BY is_pinned DESC, published_at DESC
       LIMIT 10`,
      [like, like, like]
    )
    .map((r) => formatNotice(r, false));

  const resources = db
    .all(
      `SELECT * FROM resources
       WHERE title LIKE ? OR description LIKE ? OR file_name LIKE ?
       ORDER BY created_at DESC
       LIMIT 10`,
      [like, like, like]
    )
    .map(formatResource);

  const archives = db
    .all(
      `SELECT id, academic_year, event_type, title, title_en, event_date, end_date, campus, champion, champion_team_id, runner_up, third_place, awards_summary, cover_image, gallery_json, external_media_label, external_media_url, is_featured, author_name, created_at, updated_at
       FROM archives
       WHERE title LIKE ? OR title_en LIKE ? OR academic_year LIKE ? OR champion LIKE ? OR awards_summary LIKE ? OR content_html LIKE ?
       ORDER BY academic_year DESC, event_date DESC
       LIMIT 10`,
      [like, like, like, like, like, like]
    )
    .map((r) => formatArchive(r, false));

  const teams = db
    .all(
      `SELECT id, name, name_en, category, logo_url FROM teams
       WHERE name LIKE ? OR name_en LIKE ? OR captain_name LIKE ? OR intro LIKE ?
       ORDER BY sort_order ASC, id ASC LIMIT 10`,
      [like, like, like, like]
    )
    .map((t) => ({ id: Number(t.id), name: t.name, name_en: t.name_en || '', category: t.category, logo_url: t.logo_url || '' }));

  const playerStats = getAllPlayerStatsMap();
  const teamLookupMap = new Map(db.all('SELECT id, name, logo_url FROM teams').map((t) => [Number(t.id), t]));
  const players = db
    .all(
      `SELECT id, name, photo_url, jersey_number, career_status, is_special_athlete, college_team_id, hometown_team_id, hometown_team_ids_json
       FROM players
       WHERE name LIKE ?
       ORDER BY id DESC LIMIT 12`,
      [like]
    )
    .map((p) => {
      const st = playerStats.get(Number(p.id)) || { goals: 0, assists: 0, honors_count: 0 };
      const ct = p.college_team_id ? teamLookupMap.get(Number(p.college_team_id)) : null;
      const hts = parseHometownTeamIds(p)
        .map((tid) => teamLookupMap.get(tid))
        .filter(Boolean)
        .map((t) => ({ id: Number(t.id), name: t.name, logo_url: t.logo_url || '' }));
      return {
        id: Number(p.id),
        name: p.name,
        photo_url: p.photo_url || '',
        jersey_number: p.jersey_number || '',
        career_status: p.career_status || '现役',
        is_special_athlete: Number(p.is_special_athlete) === 1,
        college_team: ct ? { id: Number(ct.id), name: ct.name, logo_url: ct.logo_url || '' } : null,
        hometown_team: hts[0] || null,
        hometown_teams: hts,
        goals: st.goals,
        assists: st.assists,
        appearances: st.appearances || 0,
        starts: st.starts || 0,
        honors_count: st.honors_count,
      };
    });

  const referees = db
    .all(
      `SELECT id, name, level, status, photo_url FROM referees
       WHERE name LIKE ? OR level LIKE ?
       ORDER BY CASE status WHEN '在任' THEN 0 ELSE 1 END, id ASC
       LIMIT 12`,
      [like, like]
    )
    .map((r) => ({
      id: Number(r.id),
      name: r.name || '',
      level: r.level || '校级裁判',
      status: r.status || '在任',
      photo_url: r.photo_url || '',
    }));

  return res.json({ q, news, notices, resources, archives, teams, players, referees });
});

module.exports = router;
