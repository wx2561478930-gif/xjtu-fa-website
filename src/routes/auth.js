const express = require('express');
const db = require('../db/database');
const { DEFAULT_ADMIN_NAV_LABELS } = require('../db/seed');
const { hashPassword, verifyPassword } = require('../utils/password');
const {
  setSessionCookie,
  clearSessionCookie,
  resolveUserFromRequest,
  requireAuth,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailure,
} = require('../middleware/auth');

const router = express.Router();

function getAdminNavLabels() {
  const row = db.get("SELECT value FROM site_settings WHERE key = 'admin_nav_labels'");
  let custom = {};
  if (row && row.value) {
    try {
      custom = JSON.parse(row.value) || {};
    } catch (_) {
      custom = {};
    }
  }
  const merged = {};
  for (const [k, defVal] of Object.entries(DEFAULT_ADMIN_NAV_LABELS)) {
    const v = typeof custom[k] === 'string' ? custom[k].trim() : '';
    merged[k] = v || defVal;
  }
  return merged;
}

// 获取当前登录状态
router.get('/me', (req, res) => {
  const user = resolveUserFromRequest(req);
  if (!user) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user, adminNavLabels: getAdminNavLabels() });
});

// 管理员登录
router.post('/login', (req, res) => {
  const limit = checkLoginRateLimit(req);
  if (limit.blocked) {
    return res.status(429).json({
      error: `登录尝试过于频繁，请 ${Math.ceil(limit.retryAfterSec / 60)} 分钟后再试`,
    });
  }

  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');

  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const userRow = db.get('SELECT * FROM users WHERE username = ?', [username]);
  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    recordLoginFailure(req);
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  if (Number(userRow.is_active) !== 1) {
    return res.status(403).json({ error: '该账号已被停用，请联系超级管理员' });
  }

  clearLoginFailure(req);
  const now = db.nowIso();
  db.run('UPDATE users SET last_login_at = ? WHERE id = ?', [now, userRow.id]);

  const safeUser = {
    id: Number(userRow.id),
    username: userRow.username,
    display_name: userRow.display_name,
    department: userRow.department || '',
    role: userRow.role,
    must_change_password: Number(userRow.must_change_password) === 1,
    is_active: true,
    last_login_at: now,
  };

  setSessionCookie(req, res, safeUser.id);
  db.recordAudit(safeUser, 'LOGIN', '登录管理后台');

  return res.json({ authenticated: true, user: safeUser, adminNavLabels: getAdminNavLabels() });
});

// 退出登录
router.post('/logout', (req, res) => {
  const user = resolveUserFromRequest(req);
  if (user) {
    db.recordAudit(user, 'LOGOUT', '退出管理后台');
  }
  clearSessionCookie(req, res);
  return res.json({ ok: true });
});

// 管理员修改个人密码
router.post('/change-password', requireAuth, (req, res) => {
  const currentPassword = String((req.body && req.body.currentPassword) || '');
  const newPassword = String((req.body && req.body.newPassword) || '');

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: '请填写当前密码和新密码' });
  }
  if (newPassword.length < 6 || newPassword.length > 64) {
    return res.status(400).json({ error: '新密码长度需在 6 至 64 位之间' });
  }

  const userRow = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    return res.status(400).json({ error: '当前密码验证失败' });
  }

  const newHash = hashPassword(newPassword);
  db.run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [
    newHash,
    req.user.id,
  ]);

  db.recordAudit(req.user, 'CHANGE_PASSWORD', '修改个人登录密码');
  return res.json({ ok: true, message: '密码已成功更新' });
});

module.exports = router;
