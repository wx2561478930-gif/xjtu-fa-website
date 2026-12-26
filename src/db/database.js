const fs = require('fs');
const initSqlJs = require('sql.js');
const config = require('../config');
const { SCHEMA_SQL, REQUIRED_TABLES, runSchemaMigrations } = require('./schema');

let SQL = null;
let db = null;
let dataVersion = 1;
let deferredSaveTimer = null;

function getDataVersion() {
  return dataVersion;
}

function flushPendingSave() {
  if (deferredSaveTimer) {
    clearTimeout(deferredSaveTimer);
    deferredSaveTimer = null;
    if (db) saveToDisk();
  }
}

function scheduleDeferredSave() {
  if (deferredSaveTimer) return;
  deferredSaveTimer = setTimeout(() => {
    deferredSaveTimer = null;
    try {
      if (db) saveToDisk();
    } catch (err) {
      console.error('[DB] 延迟落盘失败:', err.message);
    }
  }, 3000);
  if (typeof deferredSaveTimer.unref === 'function') {
    deferredSaveTimer.unref();
  }
}

process.once('SIGINT', () => {
  try { flushPendingSave(); } catch (_) {}
  process.exit(0);
});
process.once('SIGTERM', () => {
  try { flushPendingSave(); } catch (_) {}
  process.exit(0);
});

function normalizeParams(params) {
  if (!Array.isArray(params)) return [];
  return params.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v;
  });
}

async function initDatabase() {
  config.ensureDirectories();
  SQL = await initSqlJs();

  if (fs.existsSync(config.DB_PATH)) {
    const fileBuf = fs.readFileSync(config.DB_PATH);
    db = new SQL.Database(fileBuf);
  } else {
    db = new SQL.Database();
  }

  db.run(SCHEMA_SQL);
  runSchemaMigrations(db);
  saveToDisk();
  return db;
}

function getInstance() {
  if (!db) {
    throw new Error('数据库尚未初始化');
  }
  return db;
}

function saveToDisk() {
  if (deferredSaveTimer) {
    clearTimeout(deferredSaveTimer);
    deferredSaveTimer = null;
  }
  const instance = getInstance();
  config.ensureDirectories();
  const data = Buffer.from(instance.export());
  const tmpPath = `${config.DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, data);
  try {
    fs.renameSync(tmpPath, config.DB_PATH);
  } catch (err) {
    // 兼容 Windows 偶发文件占用导致 rename 失败的情况
    fs.copyFileSync(tmpPath, config.DB_PATH);
    try {
      fs.unlinkSync(tmpPath);
    } catch (_) {
      // 忽略清理失败
    }
  }
}

function all(sql, params = []) {
  const instance = getInstance();
  const stmt = instance.prepare(sql);
  try {
    const bound = normalizeParams(params);
    if (bound.length > 0) {
      stmt.bind(bound);
    }
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = [], options = { persist: true }) {
  const instance = getInstance();
  const stmt = instance.prepare(sql);
  try {
    const bound = normalizeParams(params);
    if (bound.length > 0) {
      stmt.run(bound);
    } else {
      stmt.run();
    }
  } finally {
    stmt.free();
  }
  const changes = instance.getRowsModified();
  const lastRow = get('SELECT last_insert_rowid() AS id');
  if (options.bumpVersion !== false) {
    dataVersion += 1;
  }
  if (options.deferredPersist === true) {
    scheduleDeferredSave();
  } else if (options.persist !== false) {
    saveToDisk();
  }
  return {
    lastInsertRowid: lastRow ? Number(lastRow.id) : 0,
    changes,
  };
}

function transaction(fn) {
  const instance = getInstance();
  instance.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    instance.run('COMMIT');
    dataVersion += 1;
    saveToDisk();
    return result;
  } catch (err) {
    try {
      instance.run('ROLLBACK');
    } catch (_) {
      // 忽略回滚异常
    }
    throw err;
  }
}

function validateDatabaseBuffer(buffer) {
  if (!SQL) {
    throw new Error('SQL 引擎尚未就绪');
  }
  let testDb = null;
  try {
    testDb = new SQL.Database(buffer);
    const stmt = testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'");
    const tables = new Set();
    while (stmt.step()) {
      const row = stmt.getAsObject();
      if (row && row.name) tables.add(row.name);
    }
    stmt.free();

    const missing = REQUIRED_TABLES.filter((t) => !tables.has(t));
    if (missing.length > 0) {
      throw new Error(`备份数据库缺少核心数据表：${missing.join(', ')}`);
    }

    const stats = {};
    for (const tableName of ['users', 'notices', 'resources', 'archives']) {
      const countStmt = testDb.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName}`);
      countStmt.step();
      const row = countStmt.getAsObject();
      stats[tableName] = Number(row.cnt || 0);
      countStmt.free();
    }
    if (stats.users < 1) {
      throw new Error('备份数据库中没有任何管理员账号，已拒绝恢复以防后台锁死');
    }
    return stats;
  } finally {
    if (testDb) testDb.close();
  }
}

function reloadFromBuffer(buffer) {
  const stats = validateDatabaseBuffer(buffer);
  const newDb = new SQL.Database(buffer);
  newDb.run(SCHEMA_SQL);
  runSchemaMigrations(newDb);
  if (db) {
    try {
      db.close();
    } catch (_) {
      // 忽略关闭异常
    }
  }
  db = newDb;
  dataVersion += 1;
  saveToDisk();
  return stats;
}

function nowIso() {
  return new Date().toISOString();
}

const MAX_AUDIT_LOGS_PER_ACCOUNT = 1000;

function recordAudit(user, action, target = '') {
  try {
    const userId = user && user.id ? Number(user.id) : null;
    const uname = user && user.username ? String(user.username) : 'system';
    const accountUid = user && user.account_uid ? String(user.account_uid).trim() : '';
    run(
      `INSERT INTO audit_logs (user_id, username, account_uid, display_name, action, target, created_at)
       VALUES (?, ?, ?, '', ?, ?, ?)`,
      [
        userId,
        uname,
        accountUid,
        action,
        String(target || '').slice(0, 240),
        nowIso(),
      ],
      { persist: false, bumpVersion: false }
    );
    // 每个账号最多保留最近 1000 条操作日志（按账号 user_id 绑定，改用户名不影响归属）
    if (userId !== null) {
      const cntRow = get('SELECT COUNT(*) AS cnt FROM audit_logs WHERE user_id = ?', [userId]);
      if (cntRow && Number(cntRow.cnt || 0) > MAX_AUDIT_LOGS_PER_ACCOUNT) {
        run(
          `DELETE FROM audit_logs
           WHERE user_id = ?
             AND id NOT IN (
               SELECT id FROM audit_logs
               WHERE user_id = ?
               ORDER BY id DESC
               LIMIT ?
             )`,
          [userId, userId, MAX_AUDIT_LOGS_PER_ACCOUNT],
          { persist: false, bumpVersion: false }
        );
      }
    } else {
      const cntRow = get('SELECT COUNT(*) AS cnt FROM audit_logs WHERE user_id IS NULL AND username = ?', [uname]);
      if (cntRow && Number(cntRow.cnt || 0) > MAX_AUDIT_LOGS_PER_ACCOUNT) {
        run(
          `DELETE FROM audit_logs
           WHERE user_id IS NULL AND username = ?
             AND id NOT IN (
               SELECT id FROM audit_logs
               WHERE user_id IS NULL AND username = ?
               ORDER BY id DESC
               LIMIT ?
             )`,
          [uname, uname, MAX_AUDIT_LOGS_PER_ACCOUNT],
          { persist: false, bumpVersion: false }
        );
      }
    }
    saveToDisk();
  } catch (err) {
    console.error('[AuditLog] 写入日志失败:', err.message);
  }
}

module.exports = {
  initDatabase,
  getInstance,
  getDataVersion,
  flushPendingSave,
  saveToDisk,
  all,
  get,
  run,
  transaction,
  validateDatabaseBuffer,
  reloadFromBuffer,
  recordAudit,
  nowIso,
};
