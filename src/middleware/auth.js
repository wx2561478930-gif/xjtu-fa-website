const crypto = require('crypto');
const config = require('../config');
const db = require('../db/database');

const SESSION_SECRET = config.getSessionSecret();

// 登录防爆破限流记录（按 IP，15 分钟窗口最多失败 15 次）
const loginAttempts = new Map();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_FAILS = 15;

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch (_) {
      cookies[key] = val;
    }
  }
  return cookies;
}

function signSessionToken(userId) {
  const payload = {
    uid: Number(userId),
    exp: Date.now() + config.SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !payload.uid || !payload.exp || Date.now() > Number(payload.exp)) {
      return null;
    }
    return payload;
  } catch (_) {
    return null;
  }
}

function setSessionCookie(req, res, userId) {
  const token = signSessionToken(userId);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(config.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isHttps),
    maxAge: config.SESSION_TTL_MS,
    path: '/',
  });
}

function clearSessionCookie(req, res) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(config.SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: Boolean(isHttps),
    path: '/',
  });
}

function resolveUserFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[config.SESSION_COOKIE_NAME];
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = db.get(
    `SELECT id, username, COALESCE(account_uid, '') AS account_uid, COALESCE(owner_name, '') AS owner_name, department, role, must_change_password, is_active, created_at, last_login_at
     FROM users WHERE id = ?`,
    [payload.uid]
  );
  if (!user || Number(user.is_active) !== 1) {
    return null;
  }
  const accountUid = String(user.account_uid || '').trim();
  return {
    id: Number(user.id),
    username: user.username,
    account_uid: accountUid,
    owner_name: String(user.owner_name || '').trim(),
    needs_account_uid: !accountUid,
    department: user.department || '',
    role: user.role,
    must_change_password: Number(user.must_change_password) === 1,
    is_active: Number(user.is_active) === 1,
    created_at: user.created_at,
    last_login_at: user.last_login_at,
  };
}

function requireAuth(req, res, next) {
  const user = resolveUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: '登录已失效或未登录，请重新登录管理后台' });
  }
  req.user = user;
  return next();
}

function requireSuperAdmin(req, res, next) {
  const user = req.user || resolveUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: '登录已失效或未登录，请重新登录管理后台' });
  }
  req.user = user;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: '仅高级管理员可执行此操作' });
  }
  return next();
}

function requireRoles(...allowedRoles) {
  const allowed = new Set(allowedRoles);
  return (req, res, next) => {
    const user = req.user || resolveUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: '登录已失效或未登录，请重新登录管理后台' });
    }
    req.user = user;
    if (!allowed.has(user.role)) {
      return res.status(403).json({ error: '当前账号权限不足，无法执行此操作' });
    }
    return next();
  };
}

function getClientIp(req) {
  return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkLoginRateLimit(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    return { blocked: false, retryAfterSec: 0 };
  }
  if (record.count >= RATE_MAX_FAILS) {
    return { blocked: true, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordLoginFailure(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    record.count += 1;
  }
  // 定期清理过期 IP 记录，防止内存膨胀
  if (loginAttempts.size > 500) {
    for (const [k, v] of loginAttempts.entries()) {
      if (now > v.resetAt) loginAttempts.delete(k);
    }
  }
}

function clearLoginFailure(req) {
  loginAttempts.delete(getClientIp(req));
}

module.exports = {
  setSessionCookie,
  clearSessionCookie,
  resolveUserFromRequest,
  requireAuth,
  requireSuperAdmin,
  requireRoles,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailure,
};
