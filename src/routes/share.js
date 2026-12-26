const express = require('express');
const db = require('../db/database');
const { getMatchDetail, getTeamDetail, getPlayerDetail } = require('../utils/football-stats');

const router = express.Router();

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripTags(html, maxLen = 140) {
  const plain = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLen ? `${plain.slice(0, maxLen)}…` : plain;
}

function getSiteShareDefaults() {
  const rows = db.all(
    "SELECT key, value FROM site_settings WHERE key IN ('site_name', 'site_subtitle', 'logo_url', 'hero_image_url')"
  );
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    siteName: map.site_name || '西安交通大学学生足球协会官方网站',
    subtitle: map.site_subtitle || '精勤求学 · 敦笃励志 · 绿茵筑梦 · 以球会友',
    logoUrl: map.logo_url || '/assets/logo-default.svg',
    heroUrl: map.hero_image_url || '/assets/hero-default.svg',
  };
}

function toAbsoluteUrl(req, maybeRel) {
  const origin = `${req.protocol}://${req.get('host')}`;
  const raw = String(maybeRel || '').trim();
  if (!raw) return `${origin}/assets/logo-default.svg`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

function sendSharePage(req, res, { title, description, image, hashTarget }) {
  const defaults = getSiteShareDefaults();
  const origin = `${req.protocol}://${req.get('host')}`;
  const pageTitle = title ? `${title} - ${defaults.siteName}` : defaults.siteName;
  const desc = description || defaults.subtitle;
  const imgUrl = toAbsoluteUrl(req, image || defaults.logoUrl || defaults.heroUrl);
  const shareUrl = `${origin}${req.originalUrl}`;
  const targetUrl = `/${hashTarget.startsWith('#') ? hashTarget : `#${hashTarget}`}`;

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${escapeHtml(defaults.siteName)}">
  <meta property="og:title" content="${escapeHtml(title || defaults.siteName)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:image" content="${escapeHtml(imgUrl)}">
  <meta property="og:url" content="${escapeHtml(shareUrl)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title || defaults.siteName)}">
  <meta name="twitter:description" content="${escapeHtml(desc)}">
  <meta name="twitter:image" content="${escapeHtml(imgUrl)}">
  <meta name="x-share-target" content="${escapeHtml(targetUrl)}">
  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}">
  <link rel="icon" href="${escapeHtml(defaults.logoUrl)}">
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:60px 20px;color:#1e293b;">
  <p style="font-size:16px;font-weight:700;margin:0 0 12px;">${escapeHtml(title || defaults.siteName)}</p>
  <p style="font-size:13.5px;color:#64748b;margin:0 0 20px;">正在跳转到西安交通大学学生足球协会官方网站...</p>
  <a href="${escapeHtml(targetUrl)}" style="display:inline-block;padding:8px 18px;border-radius:6px;background:#004e97;color:#fff;text-decoration:none;font-weight:600;">立即查看</a>
  <script src="/js/share-redirect.js"></script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120');
  return res.send(html);
}

router.get('/news/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && id > 0 ? db.get('SELECT * FROM news WHERE id = ? AND is_published = 1', [id]) : null;
  if (!row) {
    return sendSharePage(req, res, { title: '新闻动态', description: '', image: '', hashTarget: '#/news' });
  }
  return sendSharePage(req, res, {
    title: row.title,
    description: row.summary || stripTags(row.content_html, 120),
    image: row.cover_image,
    hashTarget: `#/news/${id}`,
  });
});

router.get('/notices/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && id > 0 ? db.get('SELECT * FROM notices WHERE id = ? AND is_published = 1', [id]) : null;
  if (!row) {
    return sendSharePage(req, res, { title: '通知公告', description: '', image: '', hashTarget: '#/notices' });
  }
  return sendSharePage(req, res, {
    title: row.title,
    description: row.summary || stripTags(row.content_html, 120),
    image: '',
    hashTarget: `#/notices/${id}`,
  });
});

router.get('/archives/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const row = Number.isInteger(id) && id > 0 ? db.get('SELECT * FROM archives WHERE id = ?', [id]) : null;
  if (!row) {
    return sendSharePage(req, res, { title: '赛事中心', description: '', image: '', hashTarget: '#/archives' });
  }
  const descParts = [
    row.academic_year,
    row.event_type,
    row.event_status,
    row.champion ? `冠军：${row.champion}` : '',
    row.awards_summary || '',
  ].filter(Boolean);
  return sendSharePage(req, res, {
    title: row.title,
    description: descParts.join(' · ') || stripTags(row.content_html, 120),
    image: row.cover_image,
    hashTarget: `#/archives/${id}`,
  });
});

router.get('/matches/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const m = Number.isInteger(id) && id > 0 ? getMatchDetail(id) : null;
  if (!m) {
    return sendSharePage(req, res, { title: '赛事赛程', description: '', image: '', hashTarget: '#/archives' });
  }
  const scoreStr =
    m.status === 'completed'
      ? `${m.home_score ?? 0}:${m.away_score ?? 0}${
          m.home_penalty_score !== null && m.away_penalty_score !== null
            ? ` (点球 ${m.home_penalty_score}:${m.away_penalty_score})`
            : ''
        }`
      : 'VS';
  const title = `${m.home_team_name} ${scoreStr} ${m.away_team_name}${m.archive_title ? ` | ${m.archive_title}` : ''}`;
  const desc = [m.academic_year, m.round_name, m.match_time, m.venue].filter(Boolean).join(' · ');
  return sendSharePage(req, res, {
    title,
    description: desc,
    image: m.home_team_logo || m.away_team_logo,
    hashTarget: `#/matches/${id}`,
  });
});

router.get('/teams/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const t = Number.isInteger(id) && id > 0 ? getTeamDetail(id) : null;
  if (!t) {
    return sendSharePage(req, res, { title: '球队中心', description: '', image: '', hashTarget: '#/teams' });
  }
  const st = t.stats || {};
  const desc = [
    t.category,
    st.played ? `历史 ${st.played} 场（${st.wins}胜${st.draws}平${st.losses}负）` : '',
    st.honors_count ? `共 ${st.honors_count} 项荣誉` : '',
    t.intro ? stripTags(t.intro, 80) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return sendSharePage(req, res, {
    title: t.name,
    description: desc,
    image: t.logo_url,
    hashTarget: `#/teams/${id}`,
  });
});

router.get('/players/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const p = Number.isInteger(id) && id > 0 ? getPlayerDetail(id) : null;
  if (!p) {
    return sendSharePage(req, res, { title: '球员中心', description: '', image: '', hashTarget: '#/players' });
  }
  const st = p.stats || {};
  const teamLabel = (p.college_team && p.college_team.name) || (p.hometown_team && p.hometown_team.name) || '';
  const desc = [
    teamLabel,
    p.career_status || '现役',
    `出场 ${st.appearances || 0} / 首发 ${st.starts || 0}`,
    `生涯 ${st.goals || 0} 球 ${st.assists || 0} 助`,
    st.honors_count ? `${st.honors_count} 项荣誉` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return sendSharePage(req, res, {
    title: `${p.name} · 球员档案`,
    description: desc,
    image: p.photo_url,
    hashTarget: `#/players/${id}`,
  });
});

module.exports = router;
