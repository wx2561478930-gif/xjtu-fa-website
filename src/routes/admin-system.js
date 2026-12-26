const express = require('express');
const fs = require('fs');
const db = require('../db/database');
const {
  DEFAULT_ADMIN_NAV_LABELS,
  DEFAULT_LEADERSHIP_TERMS,
  DEFAULT_IDENTITY_CONFIG,
} = require('../db/seed');
const { requireAuth, requireSuperAdmin } = require('../middleware/auth');
const { uploadBackup } = require('../middleware/upload');
const { hashPassword } = require('../utils/password');
const { sanitizeRichHtml, sanitizeUrl } = require('../utils/sanitize');
const {
  createBackupBuffer,
  restoreFromBackupZip,
  getAutoBackupConfig,
  saveAutoBackupConfig,
  listAutoBackups,
  runAutoBackup,
  getAutoBackupFilePath,
  deleteAutoBackup,
} = require('../utils/backup');
const { scanUploadStorage, cleanupOrphanMedia } = require('../utils/media-cleanup');

const router = express.Router();
router.use(requireAuth, requireSuperAdmin);

const RICH_SETTING_KEYS = new Set([
  'about_intro',
  'about_history',
  'about_leadership',
  'about_identity',
]);
const URL_SETTING_KEYS = new Set([
  'logo_url',
  'name_image_url',
  'header_bg_image',
  'hero_image_url',
  'recruit_link_url',
  'qr_wechat_url',
  'qr_group_url',
  'social_bilibili_url',
  'social_douyin_url',
  'social_github_url',
]);
const PLAIN_SETTING_KEYS = new Set([
  'site_name',
  'site_en_name',
  'site_subtitle',
  'header_bg_color',
  'header_bg_dark',
  'header_bg_dark_key',
  'footer_name_invert',
  'hero_title',
  'hero_desc',
  'recruit_title',
  'recruit_desc',
  'recruit_link_label',
  'qr_wechat_label',
  'qr_group_label',
  'contact_address',
  'contact_email',
  'contact_extra',
  'footer_copyright',
]);

// ================= 站点与协会设置 =================
router.get('/settings', (_req, res) => {
  const rows = db.all('SELECT key, value FROM site_settings');
  const map = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  try {
    map.about_departments_list = JSON.parse(map.about_departments || '[]');
  } catch (_) {
    map.about_departments_list = [];
  }
  try {
    map.friendly_links_list = JSON.parse(map.friendly_links || '[]');
  } catch (_) {
    map.friendly_links_list = [];
  }
  try {
    map.header_extra_logos_list = JSON.parse(map.header_extra_logos || '[]');
  } catch (_) {
    map.header_extra_logos_list = [];
  }
  res.json({ settings: map });
});

router.put('/settings', (req, res) => {
  const body = req.body || {};
  const now = db.nowIso();

  db.transaction(() => {
    for (const [key, rawVal] of Object.entries(body)) {
      if (key === 'about_departments_list' && Array.isArray(rawVal)) {
        const cleanedDepts = rawVal
          .slice(0, 16)
          .filter((d) => d && typeof d === 'object' && String(d.name || '').trim())
          .map((d) => ({
            name: String(d.name || '').trim().slice(0, 40),
            duty: String(d.duty || '').trim().slice(0, 120),
            desc: String(d.desc || '').trim().slice(0, 400),
          }));
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('about_departments', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [JSON.stringify(cleanedDepts), now],
          { persist: false }
        );
        continue;
      }

      if (key === 'header_extra_logos_list' && Array.isArray(rawVal)) {
        const cleanedBadges = rawVal
          .slice(0, 12)
          .filter((item) => item && typeof item === 'object' && String(item.image_url || '').trim())
          .map((item) => ({
            image_url: sanitizeUrl(String(item.image_url || '').trim()),
            title: String(item.title || '').trim().slice(0, 80),
            link_url: item.link_url ? sanitizeUrl(String(item.link_url).trim()) : '',
          }))
          .filter((item) => Boolean(item.image_url));
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('header_extra_logos', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [JSON.stringify(cleanedBadges), now],
          { persist: false }
        );
        continue;
      }

      if (key === 'friendly_links_list' && Array.isArray(rawVal)) {
        const cleanedLinks = rawVal
          .slice(0, 20)
          .filter((item) => item && typeof item === 'object' && String(item.name || '').trim())
          .map((item) => ({
            name: String(item.name || '').trim().slice(0, 60),
            url: sanitizeUrl(String(item.url || '').trim()),
          }))
          .filter((item) => Boolean(item.url));
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('friendly_links', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [JSON.stringify(cleanedLinks), now],
          { persist: false }
        );
        continue;
      }

      if (RICH_SETTING_KEYS.has(key)) {
        const cleanHtml = sanitizeRichHtml(String(rawVal || ''));
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [key, cleanHtml, now],
          { persist: false }
        );
      } else if (URL_SETTING_KEYS.has(key)) {
        const valStr = String(rawVal || '').trim();
        const safe = valStr ? sanitizeUrl(valStr) : '';
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [key, safe, now],
          { persist: false }
        );
      } else if (PLAIN_SETTING_KEYS.has(key)) {
        const cleanText = String(rawVal || '').trim().slice(0, 500);
        db.run(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [key, cleanText, now],
          { persist: false }
        );
      }
    }
  });

  db.recordAudit(req.user, 'UPDATE_SETTINGS', '更新协会介绍与站点配置');
  return res.json({ ok: true, message: '协会与站点设置已保存' });
});

// ================= 管理员账号与权限管理 =================
const VALID_USER_ROLES = new Set(['superadmin', 'admin', 'match_admin']);
const USER_ROLE_LABELS = {
  superadmin: '高级管理员',
  admin: '中级管理员',
  match_admin: '赛务管理员',
};

router.get('/users', (_req, res) => {
  const rows = db.all(
    `SELECT id, username, COALESCE(account_uid, '') AS account_uid, COALESCE(owner_name, '') AS owner_name, department, role, must_change_password, is_active, created_at, last_login_at
     FROM users
     ORDER BY CASE role WHEN 'superadmin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, id ASC`
  );
  res.json({
    items: rows.map((u) => ({
      ...u,
      id: Number(u.id),
      account_uid: String(u.account_uid || '').trim(),
      owner_name: String(u.owner_name || '').trim(),
      must_change_password: Number(u.must_change_password) === 1,
      is_active: Number(u.is_active) === 1,
    })),
  });
});

router.post('/users', (req, res) => {
  const body = req.body || {};
  const username = String(body.username || '').trim();
  const ownerName = String(body.owner_name || '').trim().slice(0, 40);
  const department = String(body.department || '').trim();
  const role = VALID_USER_ROLES.has(body.role) ? body.role : 'admin';
  const password = String(body.password || '');

  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    return res.status(400).json({ error: '用户名需为 3~32 位字母、数字、下划线或点号' });
  }
  if (password.length < 6 || password.length > 64) {
    return res.status(400).json({ error: '初始密码长度需在 6~64 位之间' });
  }

  const dup = db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
  if (dup) {
    return res.status(409).json({ error: '该用户名已存在（不区分大小写），请换一个' });
  }

  const now = db.nowIso();
  // 新增账号时不设置唯一 ID（account_uid 为 NULL），由该账号首次登录后台时自行绑定且永久不可更改
  const result = db.run(
    `INSERT INTO users (username, account_uid, owner_name, display_name, department, role, password_hash, must_change_password, is_active, created_at)
     VALUES (?, NULL, ?, '', ?, ?, ?, 1, 1, ?)`,
    [
      username,
      ownerName,
      department.slice(0, 40),
      role,
      hashPassword(password),
      now,
    ]
  );

  db.recordAudit(req.user, 'CREATE_USER', `新增账号 ${username}${ownerName ? `（所有人：${ownerName}）` : ''}（权限：${USER_ROLE_LABELS[role] || role}）`);
  return res.status(201).json({ id: result.lastInsertRowid, message: '管理员账号创建成功' });
});

router.put('/users/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '账号不存在' });

  const body = req.body || {};
  const nextUsername =
    body.username !== undefined ? String(body.username).trim() : String(existing.username);
  const ownerName = String(body.owner_name !== undefined ? body.owner_name : (existing.owner_name || '')).trim().slice(0, 40);
  const department = String(body.department !== undefined ? body.department : existing.department).trim();
  const role = VALID_USER_ROLES.has(body.role) ? body.role : existing.role;
  const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : Number(existing.is_active);
  const newPassword = body.password ? String(body.password) : '';

  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(nextUsername)) {
    return res.status(400).json({ error: '用户名需为 3~32 位字母、数字、下划线或点号' });
  }
  if (nextUsername.toLowerCase() !== String(existing.username).toLowerCase()) {
    const dup = db.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?', [nextUsername, id]);
    if (dup) {
      return res.status(409).json({ error: '该用户名已被其他账号使用（不区分大小写），请换一个' });
    }
  }

  // 防止锁死后台：禁止将自己停用或降权
  if (id === req.user.id && (isActive === 0 || role !== 'superadmin')) {
    return res.status(400).json({ error: '为防止后台锁死，不能停用或降权当前登录的高级管理员账号' });
  }

  // 检查至少保留 1 个活跃高级管理员
  if (existing.role === 'superadmin' && (role !== 'superadmin' || isActive === 0)) {
    const activeSuperAdmins = Number(
      (db.get("SELECT COUNT(*) AS cnt FROM users WHERE role = 'superadmin' AND is_active = 1 AND id != ?", [id]) || {}).cnt || 0
    );
    if (activeSuperAdmins < 1) {
      return res.status(400).json({ error: '系统至少需要保留一位启用的高级管理员' });
    }
  }

  // account_uid 永久不可修改，更改用户名不影响 account_uid 及日志归属（audit_logs 通过 user_id 关联）
  if (newPassword) {
    if (newPassword.length < 6 || newPassword.length > 64) {
      return res.status(400).json({ error: '重置密码长度需在 6~64 位之间' });
    }
    db.run(
      `UPDATE users SET username = ?, owner_name = ?, department = ?, role = ?, is_active = ?, password_hash = ?, must_change_password = 1 WHERE id = ?`,
      [nextUsername, ownerName, department.slice(0, 40), role, isActive, hashPassword(newPassword), id]
    );
  } else {
    db.run(
      `UPDATE users SET username = ?, owner_name = ?, department = ?, role = ?, is_active = ? WHERE id = ?`,
      [nextUsername, ownerName, department.slice(0, 40), role, isActive, id]
    );
  }

  const renameNote = nextUsername !== existing.username ? `，用户名：${existing.username} → ${nextUsername}` : '';
  const actorUser = id === req.user.id ? { ...req.user, username: nextUsername, owner_name: ownerName } : req.user;
  db.recordAudit(
    actorUser,
    'UPDATE_USER',
    `更新账号 ${nextUsername}（状态：${isActive ? '启用' : '停用'}，权限：${USER_ROLE_LABELS[role] || role}${renameNote}）`
  );
  return res.json({
    ok: true,
    user: {
      id,
      username: nextUsername,
      account_uid: String(existing.account_uid || '').trim(),
      owner_name: ownerName,
      department: department.slice(0, 40),
      role,
      is_active: isActive === 1,
    },
    message: '账号信息已更新',
  });
});

router.delete('/users/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.user.id) {
    return res.status(400).json({ error: '不能删除当前正在登录的账号' });
  }
  const existing = db.get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '账号不存在' });

  if (existing.role === 'superadmin') {
    const activeSuperAdmins = Number(
      (db.get("SELECT COUNT(*) AS cnt FROM users WHERE role = 'superadmin' AND is_active = 1 AND id != ?", [id]) || {}).cnt || 0
    );
    if (activeSuperAdmins < 1) {
      return res.status(400).json({ error: '至少需要保留一位高级管理员' });
    }
  }

  db.run('DELETE FROM users WHERE id = ?', [id]);
  db.recordAudit(req.user, 'DELETE_USER', `删除账号 ${existing.username}`);
  return res.json({ ok: true, message: '账号已删除' });
});

// ================= 协会领导（历届主席团部长团）独立管理 =================
router.get('/leadership', (_req, res) => {
  const row = db.get("SELECT value FROM site_settings WHERE key = 'leadership_terms'");
  let terms = DEFAULT_LEADERSHIP_TERMS;
  if (row && row.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) terms = parsed;
    } catch (_) {
      terms = DEFAULT_LEADERSHIP_TERMS;
    }
  }
  res.json({ terms });
});

router.put('/leadership', (req, res) => {
  const incoming = req.body && Array.isArray(req.body.terms) ? req.body.terms : [];
  const cleaned = incoming
    .slice(0, 80)
    .filter((t) => t && typeof t === 'object' && String(t.term || '').trim())
    .map((t) => {
      const members = Array.isArray(t.members)
        ? t.members
            .slice(0, 80)
            .filter((m) => m && typeof m === 'object' && (String(m.role || '').trim() || String(m.name || '').trim()))
            .map((m) => ({
              role: String(m.role || '').trim().slice(0, 40),
              name: String(m.name || '').trim().slice(0, 400),
            }))
        : [];
      return {
        term: String(t.term || '').trim().slice(0, 40),
        year_range: String(t.year_range || '').trim().slice(0, 40),
        note: String(t.note || '').trim().slice(0, 300),
        members,
      };
    });

  const now = db.nowIso();
  db.run(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ('leadership_terms', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(cleaned), now]
  );

  db.recordAudit(req.user, 'UPDATE_LEADERSHIP', `更新历届主席团部长团名单（共 ${cleaned.length} 届）`);
  return res.json({ ok: true, terms: cleaned, message: '历届主席团部长团名单已保存并即时生效' });
});

// ================= 协会标识（会徽 / 会徽组合规范 / 周年纪念标识）独立管理 =================
function sanitizeIdentityFiles(list) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 40)
    .filter((f) => f && typeof f === 'object')
    .map((f) => {
      const imageUrl = sanitizeUrl(String(f.image_url || '').trim());
      const fileUrl = sanitizeUrl(String(f.file_url || '').trim());
      return {
        title: String(f.title || f.file_name || '标识文件').trim().slice(0, 100),
        desc: String(f.desc || '').trim().slice(0, 300),
        image_url: imageUrl,
        file_url: fileUrl,
        file_name: String(f.file_name || '').trim().slice(0, 140),
        file_ext: String(f.file_ext || '').trim().toUpperCase().slice(0, 12),
        file_size: Math.max(0, Number(f.file_size || 0)),
      };
    })
    .filter((f) => Boolean(f.image_url || f.file_url));
}

router.get('/identity', (_req, res) => {
  const row = db.get("SELECT value FROM site_settings WHERE key = 'identity_config'");
  let cfg = DEFAULT_IDENTITY_CONFIG;
  if (row && row.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === 'object') {
        cfg = {
          emblem_desc: typeof parsed.emblem_desc === 'string' ? parsed.emblem_desc : '',
          emblem_files: Array.isArray(parsed.emblem_files) ? parsed.emblem_files : [],
          combo_desc: typeof parsed.combo_desc === 'string' ? parsed.combo_desc : '',
          combo_files: Array.isArray(parsed.combo_files) ? parsed.combo_files : [],
          anniversaries: Array.isArray(parsed.anniversaries) ? parsed.anniversaries : [],
        };
      }
    } catch (_) {
      cfg = DEFAULT_IDENTITY_CONFIG;
    }
  }
  res.json({ config: cfg });
});

const VALID_OTHER_IDENTITY_CATS = new Set(['周年标识', '赛事标识', '赛季标识', '标语']);

router.put('/identity', (req, res) => {
  const body = (req.body && req.body.config && typeof req.body.config === 'object') ? req.body.config : {};
  const anniversaries = Array.isArray(body.anniversaries)
    ? body.anniversaries
        .slice(0, 40)
        .filter((a) => a && typeof a === 'object' && (String(a.label || '').trim() || String(a.title || '').trim()))
        .map((a) => {
          const rawCat = String(a.sub_category || '周年标识').trim();
          return {
            sub_category: VALID_OTHER_IDENTITY_CATS.has(rawCat) ? rawCat : '周年标识',
            label: String(a.label || '').trim().slice(0, 40),
            title: String(a.title || '').trim().slice(0, 120),
            desc: String(a.desc || '').trim().slice(0, 500),
            files: sanitizeIdentityFiles(a.files),
          };
        })
    : [];

  const cleaned = {
    emblem_desc: String(body.emblem_desc || '').trim().slice(0, 2000),
    emblem_files: sanitizeIdentityFiles(body.emblem_files),
    combo_desc: String(body.combo_desc || '').trim().slice(0, 2000),
    combo_files: sanitizeIdentityFiles(body.combo_files),
    anniversaries,
  };

  const now = db.nowIso();
  db.run(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ('identity_config', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(cleaned), now]
  );

  db.recordAudit(
    req.user,
    'UPDATE_IDENTITY',
    `更新协会标识（会徽 ${cleaned.emblem_files.length} 份、组合规范 ${cleaned.combo_files.length} 份、其他标识 ${cleaned.anniversaries.length} 组）`
  );
  return res.json({ ok: true, config: cleaned, message: '协会标识配置已保存并即时生效' });
});

// ================= 后台一级页面名称配置 =================
router.get('/nav-labels', (_req, res) => {
  const row = db.get("SELECT value FROM site_settings WHERE key = 'admin_nav_labels'");
  let custom = {};
  if (row && row.value) {
    try {
      custom = JSON.parse(row.value) || {};
    } catch (_) {
      custom = {};
    }
  }
  const labels = {};
  for (const [k, defVal] of Object.entries(DEFAULT_ADMIN_NAV_LABELS)) {
    const v = typeof custom[k] === 'string' ? custom[k].trim() : '';
    labels[k] = v || defVal;
  }
  res.json({ labels, defaults: DEFAULT_ADMIN_NAV_LABELS });
});

router.put('/nav-labels', (req, res) => {
  const incoming = (req.body && req.body.labels && typeof req.body.labels === 'object')
    ? req.body.labels
    : {};
  const cleaned = {};
  for (const [k, defVal] of Object.entries(DEFAULT_ADMIN_NAV_LABELS)) {
    const raw = typeof incoming[k] === 'string' ? incoming[k].trim() : '';
    cleaned[k] = raw ? raw.slice(0, 24) : defVal;
  }
  const now = db.nowIso();
  db.run(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ('admin_nav_labels', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(cleaned), now]
  );
  db.recordAudit(req.user, 'UPDATE_NAV_LABELS', '更新后台一级页面显示名称');
  return res.json({ ok: true, labels: cleaned, message: '后台页面显示名称已保存并即时生效' });
});

// ================= 操作留痕日志（每个账号保留 1000 条，按账号/操作类型筛选，仅高级管理员可删除） =================
router.get('/logs', (req, res) => {
  const pageSize = Math.min(200, Math.max(10, parseInt(req.query.pageSize || req.query.limit || '100', 10) || 100));
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const action = String(req.query.action || '').trim();
  const account = String(req.query.account || '').trim();
  const username = String(req.query.username || '').trim();
  const where = [];
  const params = [];

  if (action && action !== '全部') {
    where.push('l.action = ?');
    params.push(action);
  }
  if (account && account !== '全部') {
    if (account.startsWith('uid:')) {
      const uidNum = parseInt(account.slice(4), 10);
      if (Number.isInteger(uidNum) && uidNum > 0) {
        where.push('l.user_id = ?');
        params.push(uidNum);
      }
    } else if (account.startsWith('uname:')) {
      where.push('l.user_id IS NULL AND l.username = ?');
      params.push(account.slice(6));
    } else {
      where.push("(COALESCE(u.username, l.username) = ? OR COALESCE(NULLIF(u.account_uid, ''), l.account_uid) = ?)");
      params.push(account, account);
    }
  } else if (username && username !== '全部') {
    where.push('COALESCE(u.username, l.username) = ?');
    params.push(username);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = db.get(
    `SELECT COUNT(*) AS cnt FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id ${whereSql}`,
    params
  );
  const total = totalRow ? Number(totalRow.cnt || 0) : 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = db.all(
    `SELECT l.id, l.user_id,
            COALESCE(u.username, l.username) AS username,
            COALESCE(NULLIF(u.account_uid, ''), l.account_uid, '') AS account_uid,
            l.action, l.target, l.created_at
     FROM audit_logs l
     LEFT JOIN users u ON u.id = l.user_id
     ${whereSql}
     ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  const actionRows = db.all('SELECT DISTINCT action FROM audit_logs ORDER BY action ASC');
  const userRows = db.all("SELECT id, username, COALESCE(account_uid, '') AS account_uid FROM users ORDER BY id ASC");
  const logByUserIdRows = db.all(
    `SELECT user_id, MAX(username) AS username, MAX(account_uid) AS account_uid, COUNT(*) AS cnt
     FROM audit_logs
     WHERE user_id IS NOT NULL
     GROUP BY user_id`
  );
  const logOrphanRows = db.all(
    `SELECT username, MAX(account_uid) AS account_uid, COUNT(*) AS cnt
     FROM audit_logs
     WHERE user_id IS NULL
     GROUP BY username`
  );

  const accMap = new Map();
  for (const u of userRows) {
    const uidNum = Number(u.id);
    const key = `uid:${uidNum}`;
    accMap.set(key, {
      filter_key: key,
      user_id: uidNum,
      username: u.username,
      account_uid: String(u.account_uid || '').trim(),
      count: 0,
    });
  }
  for (const r of logByUserIdRows) {
    const uidNum = Number(r.user_id);
    const key = `uid:${uidNum}`;
    const existing = accMap.get(key);
    if (existing) {
      existing.count = Number(r.cnt || 0);
    } else {
      accMap.set(key, {
        filter_key: key,
        user_id: uidNum,
        username: r.username,
        account_uid: String(r.account_uid || '').trim(),
        count: Number(r.cnt || 0),
      });
    }
  }
  for (const r of logOrphanRows) {
    const key = `uname:${r.username}`;
    accMap.set(key, {
      filter_key: key,
      user_id: null,
      username: r.username,
      account_uid: String(r.account_uid || '').trim(),
      count: Number(r.cnt || 0),
    });
  }

  const accounts = Array.from(accMap.values()).sort((a, b) => a.username.localeCompare(b.username));

  res.json({
    items: rows,
    total,
    page: safePage,
    pageSize,
    totalPages,
    maxPerAccount: 1000,
    actions: actionRows.map((a) => a.action),
    accounts,
  });
});

// 仅高级管理员可删除单条日志
router.delete('/logs/:id', requireSuperAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: '无效的日志 ID' });
  }
  const existing = db.get('SELECT id FROM audit_logs WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: '日志记录不存在' });

  db.run('DELETE FROM audit_logs WHERE id = ?', [id], { bumpVersion: false });
  return res.json({ ok: true, deleted: 1, message: '日志已删除' });
});

// 仅高级管理员可批量删除或清空筛选日志
router.delete('/logs', requireSuperAdmin, (req, res) => {
  const body = req.body || {};
  if (Array.isArray(body.ids) && body.ids.length > 0) {
    const cleanIds = Array.from(
      new Set(body.ids.map((x) => parseInt(x, 10)).filter((n) => Number.isInteger(n) && n > 0))
    );
    if (!cleanIds.length) return res.status(400).json({ error: '未选择有效的日志记录' });
    const placeholders = cleanIds.map(() => '?').join(',');
    const r = db.run(`DELETE FROM audit_logs WHERE id IN (${placeholders})`, cleanIds, { bumpVersion: false });
    return res.json({ ok: true, deleted: r.changes, message: `已删除 ${r.changes} 条日志` });
  }

  const action = String(body.action || '').trim();
  const account = String(body.account || '').trim();
  const username = String(body.username || '').trim();
  const where = [];
  const params = [];
  if (action && action !== '全部') {
    where.push('action = ?');
    params.push(action);
  }
  if (account && account !== '全部') {
    if (account.startsWith('uid:')) {
      const uidNum = parseInt(account.slice(4), 10);
      if (Number.isInteger(uidNum) && uidNum > 0) {
        where.push('user_id = ?');
        params.push(uidNum);
      }
    } else if (account.startsWith('uname:')) {
      where.push('user_id IS NULL AND username = ?');
      params.push(account.slice(6));
    } else {
      where.push('(username = ? OR account_uid = ? OR user_id IN (SELECT id FROM users WHERE username = ? OR account_uid = ?))');
      params.push(account, account, account, account);
    }
  } else if (username && username !== '全部') {
    where.push('(username = ? OR user_id IN (SELECT id FROM users WHERE username = ?))');
    params.push(username, username);
  }
  if (!where.length && !body.clear_all) {
    return res.status(400).json({ error: '请指定要删除的日志条件' });
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = db.run(`DELETE FROM audit_logs ${whereSql}`, params, { bumpVersion: false });
  return res.json({ ok: true, deleted: r.changes, message: `已清空 ${r.changes} 条日志` });
});

// ================= 一键整站备份导出与恢复 =================
router.get('/backup', (req, res) => {
  try {
    db.recordAudit(req.user, 'EXPORT_BACKUP', '导出整站数据与附件备份包');
    const { buffer, filename } = createBackupBuffer(req.user.username);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    return res.send(buffer);
  } catch (err) {
    console.error('[Backup Export Error]', err);
    return res.status(500).json({ error: `导出备份失败：${err.message}` });
  }
});

router.post('/restore', uploadBackup.single('backup'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择要恢复的 .zip 备份文件' });
  }
  const tmpPath = req.file.path;
  try {
    const result = restoreFromBackupZip(tmpPath, req.user.username);
    db.recordAudit(
      req.user,
      'RESTORE_BACKUP',
      `成功恢复整站备份（公告 ${result.dbStats.notices} 条，资料 ${result.dbStats.resources} 条，存档 ${result.dbStats.archives} 条，附件 ${result.restoredFilesCount} 个）`
    );
    return res.json({
      ok: true,
      message: '整站备份已成功恢复并即时生效！恢复前的状态已自动快照保存在服务器 data/ 目录中。',
      result,
    });
  } catch (err) {
    console.error('[Backup Restore Error]', err);
    return res.status(400).json({ error: `恢复备份失败：${err.message}` });
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_) {
      // 忽略临时文件删除错误
    }
  }
});

// ================= 定时自动备份快照管理 =================
router.get('/auto-backup', (_req, res) => {
  return res.json({
    config: getAutoBackupConfig(),
    snapshots: listAutoBackups(),
  });
});

router.put('/auto-backup', (req, res) => {
  const body = req.body || {};
  const cfg = saveAutoBackupConfig({
    enabled: Boolean(body.enabled),
    interval_days: body.interval_days,
    keep_count: body.keep_count,
  });
  db.recordAudit(
    req.user,
    'UPDATE_AUTO_BACKUP',
    `${cfg.enabled ? `开启定时备份（每 ${cfg.interval_days} 天，保留 ${cfg.keep_count} 份）` : '关闭定时备份'}`
  );
  return res.json({
    ok: true,
    config: cfg,
    snapshots: listAutoBackups(),
    message: '定时自动备份配置已保存',
  });
});

router.post('/auto-backup/run', (req, res) => {
  try {
    const info = runAutoBackup(`manual-${req.user.username}`);
    db.recordAudit(req.user, 'RUN_AUTO_BACKUP', `手动触发服务器快照备份 ${info.filename}`);
    return res.json({
      ok: true,
      snapshot: info,
      config: getAutoBackupConfig(),
      snapshots: listAutoBackups(),
      message: `快照 ${info.filename} 已生成并保存至服务器`,
    });
  } catch (err) {
    return res.status(500).json({ error: `生成快照失败：${err.message}` });
  }
});

router.get('/auto-backup/download/:filename', (req, res) => {
  const fullPath = getAutoBackupFilePath(req.params.filename);
  if (!fullPath) return res.status(404).json({ error: '备份快照不存在' });
  return res.download(fullPath, req.params.filename);
});

router.delete('/auto-backup/:filename', (req, res) => {
  const ok = deleteAutoBackup(req.params.filename);
  if (!ok) return res.status(404).json({ error: '备份快照不存在' });
  db.recordAudit(req.user, 'DELETE_AUTO_BACKUP', `删除服务器备份快照 ${req.params.filename}`);
  return res.json({
    ok: true,
    snapshots: listAutoBackups(),
    message: '备份快照已删除',
  });
});

// ================= 媒体空间统计与孤立文件清理 =================
router.get('/media/scan', (_req, res) => {
  try {
    const report = scanUploadStorage();
    return res.json(report);
  } catch (err) {
    return res.status(500).json({ error: `扫描媒体空间失败：${err.message}` });
  }
});

router.post('/media/cleanup', (req, res) => {
  const body = req.body || {};
  const cleanAll = Boolean(body.clean_all);
  const urls = Array.isArray(body.urls) ? body.urls : null;
  if (!cleanAll && (!urls || !urls.length)) {
    return res.status(400).json({ error: '请选择要清理的未引用媒体文件' });
  }
  try {
    const result = cleanupOrphanMedia(urls, cleanAll);
    db.recordAudit(
      req.user,
      'CLEANUP_ORPHAN_MEDIA',
      `清理未引用媒体文件 ${result.deleted} 个（释放 ${(result.freedBytes / 1024).toFixed(1)} KB）`
    );
    return res.json({
      ok: true,
      ...result,
      report: scanUploadStorage(),
      message: `已安全清理 ${result.deleted} 个未引用文件`,
    });
  } catch (err) {
    return res.status(500).json({ error: `清理失败：${err.message}` });
  }
});

module.exports = router;
