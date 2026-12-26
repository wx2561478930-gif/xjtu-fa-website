const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  account_uid TEXT,
  owner_name TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('superadmin', 'admin', 'match_admin')),
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS publishers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '常规通知',
  summary TEXT NOT NULL DEFAULT '',
  content_html TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  views INTEGER NOT NULL DEFAULT 0,
  author_id INTEGER,
  author_name TEXT NOT NULL DEFAULT '西交大足协',
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '章程制度',
  description TEXT NOT NULL DEFAULT '',
  storage_type TEXT NOT NULL CHECK(storage_type IN ('local', 'external')) DEFAULT 'local',
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  file_ext TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  external_code TEXT NOT NULL DEFAULT '',
  download_count INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  author_id INTEGER,
  author_name TEXT NOT NULL DEFAULT '西交大足协',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS archives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '新生杯',
  event_status TEXT NOT NULL DEFAULT '已结束',
  group_advance_count INTEGER NOT NULL DEFAULT 2,
  yellow_suspend_threshold INTEGER NOT NULL DEFAULT 2,
  half_time_minutes INTEGER NOT NULL DEFAULT 45,
  knockout_config_json TEXT NOT NULL DEFAULT '{}',
  title TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL,
  end_date TEXT NOT NULL DEFAULT '',
  campus TEXT NOT NULL DEFAULT '兴庆 / 创新港校区',
  champion TEXT NOT NULL DEFAULT '',
  champion_team_id INTEGER,
  runner_up TEXT NOT NULL DEFAULT '',
  runner_up_team_id INTEGER,
  third_place TEXT NOT NULL DEFAULT '',
  third_place_team_id INTEGER,
  golden_boot_team_id INTEGER,
  golden_boot_player_id INTEGER,
  fmvp_team_id INTEGER,
  fmvp_player_id INTEGER,
  awards_summary TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  gallery_json TEXT NOT NULL DEFAULT '[]',
  content_html TEXT NOT NULL DEFAULT '',
  external_media_label TEXT NOT NULL DEFAULT '',
  external_media_url TEXT NOT NULL DEFAULT '',
  is_featured INTEGER NOT NULL DEFAULT 0,
  author_id INTEGER,
  author_name TEXT NOT NULL DEFAULT '西交大足协',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '协会要闻',
  summary TEXT NOT NULL DEFAULT '',
  cover_image TEXT NOT NULL DEFAULT '',
  content_html TEXT NOT NULL,
  is_carousel INTEGER NOT NULL DEFAULT 0,
  carousel_order INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  views INTEGER NOT NULL DEFAULT 0,
  author_id INTEGER,
  author_name TEXT NOT NULL DEFAULT '西交大足协',
  published_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK(category IN ('书院足球队', '老乡杯足球队')) DEFAULT '书院足球队',
  logo_url TEXT NOT NULL DEFAULT '',
  founded_year TEXT NOT NULL DEFAULT '',
  captain_name TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  base_honors INTEGER NOT NULL DEFAULT 0,
  honors_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  student_id TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT '',
  jersey_number TEXT NOT NULL DEFAULT '',
  career_status TEXT NOT NULL DEFAULT '现役',
  is_special_athlete INTEGER NOT NULL DEFAULT 0,
  college_team_id INTEGER,
  hometown_team_id INTEGER,
  hometown_team_ids_json TEXT NOT NULL DEFAULT '[]',
  base_goals INTEGER NOT NULL DEFAULT 0,
  base_assists INTEGER NOT NULL DEFAULT 0,
  base_honors INTEGER NOT NULL DEFAULT 0,
  honors_json TEXT NOT NULL DEFAULT '[]',
  bio TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS archive_teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  archive_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(archive_id, team_id)
);

CREATE TABLE IF NOT EXISTS archive_rosters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  archive_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  jersey_number TEXT NOT NULL DEFAULT '',
  position TEXT NOT NULL DEFAULT '',
  is_captain INTEGER NOT NULL DEFAULT 0,
  is_goalkeeper INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(archive_id, team_id, player_id)
);

CREATE TABLE IF NOT EXISTS archive_officials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  archive_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT '领队',
  name TEXT NOT NULL,
  student_id TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '校级裁判',
  student_id TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '在任',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  archive_id INTEGER NOT NULL,
  match_no TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT '',
  round_name TEXT NOT NULL DEFAULT '',
  match_time TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL DEFAULT '',
  home_team_id INTEGER NOT NULL,
  away_team_id INTEGER NOT NULL,
  home_score INTEGER,
  away_score INTEGER,
  home_penalty_score INTEGER,
  away_penalty_score INTEGER,
  referee_id INTEGER,
  assistant_referee_1_id INTEGER,
  assistant_referee_2_id INTEGER,
  fourth_official_id INTEGER,
  status TEXT NOT NULL CHECK(status IN ('scheduled', 'completed')) DEFAULT 'scheduled',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  minute INTEGER NOT NULL DEFAULT 0,
  extra_minute INTEGER NOT NULL DEFAULT 0,
  is_halftime INTEGER NOT NULL DEFAULT 0,
  event_type TEXT NOT NULL CHECK(event_type IN (
    'goal', 'penalty_goal', 'own_goal', 'penalty_miss',
    'assist', 'yellow_card', 'second_yellow_red', 'red_card', 'substitution'
  )),
  player_id INTEGER,
  related_player_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_lineups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL,
  team_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(match_id, team_id, player_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT NOT NULL,
  account_uid TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notices_pub ON notices(is_published, is_pinned DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_pub ON news(is_published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_carousel ON news(is_published, is_carousel DESC, carousel_order DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_resources_cat ON resources(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_archives_year ON archives(academic_year DESC, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_teams_cat ON teams(category, sort_order ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_players_name ON players(name ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_referees_name ON referees(name ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_archive_teams_arch ON archive_teams(archive_id, team_id);
CREATE INDEX IF NOT EXISTS idx_archive_rosters_arch ON archive_rosters(archive_id, team_id, player_id);
CREATE INDEX IF NOT EXISTS idx_archive_officials_arch ON archive_officials(archive_id, team_id, sort_order ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_matches_arch ON matches(archive_id, sort_order ASC, match_time ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_match_events_match ON match_events(match_id, minute ASC, extra_minute ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_match_events_player ON match_events(player_id);
CREATE INDEX IF NOT EXISTS idx_match_events_related ON match_events(related_player_id);
CREATE INDEX IF NOT EXISTS idx_match_lineups_match ON match_lineups(match_id, team_id, sort_order ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_match_lineups_player ON match_lineups(player_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_username_id ON audit_logs(username, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_id_id ON audit_logs(user_id, id DESC);
`;

const REQUIRED_TABLES = [
  'site_settings',
  'users',
  'notices',
  'resources',
  'archives',
  'audit_logs',
];

function getTableColumns(instance, tableName) {
  const cols = new Set();
  const stmt = instance.prepare(`PRAGMA table_info(${tableName})`);
  try {
    while (stmt.step()) {
      const row = stmt.getAsObject();
      if (row && row.name) cols.add(String(row.name));
    }
  } finally {
    stmt.free();
  }
  return cols;
}

function runSchemaMigrations(instance) {
  const archCols = getTableColumns(instance, 'archives');
  if (!archCols.has('end_date')) {
    instance.run("ALTER TABLE archives ADD COLUMN end_date TEXT NOT NULL DEFAULT ''");
  }
  if (!archCols.has('event_status')) {
    instance.run("ALTER TABLE archives ADD COLUMN event_status TEXT NOT NULL DEFAULT '已结束'");
  }
  if (!archCols.has('group_advance_count')) {
    instance.run('ALTER TABLE archives ADD COLUMN group_advance_count INTEGER NOT NULL DEFAULT 2');
  }
  if (!archCols.has('yellow_suspend_threshold')) {
    instance.run('ALTER TABLE archives ADD COLUMN yellow_suspend_threshold INTEGER NOT NULL DEFAULT 2');
  }
  if (!archCols.has('half_time_minutes')) {
    instance.run('ALTER TABLE archives ADD COLUMN half_time_minutes INTEGER NOT NULL DEFAULT 45');
  }
  if (!archCols.has('knockout_config_json')) {
    instance.run("ALTER TABLE archives ADD COLUMN knockout_config_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (!archCols.has('champion_team_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN champion_team_id INTEGER');
  }
  if (!archCols.has('runner_up_team_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN runner_up_team_id INTEGER');
  }
  if (!archCols.has('third_place_team_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN third_place_team_id INTEGER');
  }
  if (!archCols.has('golden_boot_team_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN golden_boot_team_id INTEGER');
  }
  if (!archCols.has('golden_boot_player_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN golden_boot_player_id INTEGER');
  }
  if (!archCols.has('fmvp_team_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN fmvp_team_id INTEGER');
  }
  if (!archCols.has('fmvp_player_id')) {
    instance.run('ALTER TABLE archives ADD COLUMN fmvp_player_id INTEGER');
  }

  const playerCols = getTableColumns(instance, 'players');
  if (!playerCols.has('career_status')) {
    instance.run("ALTER TABLE players ADD COLUMN career_status TEXT NOT NULL DEFAULT '现役'");
  }
  if (!playerCols.has('hometown_team_ids_json')) {
    instance.run("ALTER TABLE players ADD COLUMN hometown_team_ids_json TEXT NOT NULL DEFAULT '[]'");
    instance.run(
      "UPDATE players SET hometown_team_ids_json = '[' || CAST(hometown_team_id AS TEXT) || ']' WHERE hometown_team_id IS NOT NULL AND (hometown_team_ids_json = '' OR hometown_team_ids_json = '[]')"
    );
  }
  if (!playerCols.has('is_special_athlete')) {
    instance.run('ALTER TABLE players ADD COLUMN is_special_athlete INTEGER NOT NULL DEFAULT 0');
  }

  const rosterCols = getTableColumns(instance, 'archive_rosters');
  if (!rosterCols.has('is_captain')) {
    instance.run('ALTER TABLE archive_rosters ADD COLUMN is_captain INTEGER NOT NULL DEFAULT 0');
  }
  if (!rosterCols.has('is_goalkeeper')) {
    instance.run('ALTER TABLE archive_rosters ADD COLUMN is_goalkeeper INTEGER NOT NULL DEFAULT 0');
  }

  const matchCols = getTableColumns(instance, 'matches');
  if (!matchCols.has('stage')) {
    instance.run("ALTER TABLE matches ADD COLUMN stage TEXT NOT NULL DEFAULT ''");
  }
  if (!matchCols.has('match_no')) {
    instance.run("ALTER TABLE matches ADD COLUMN match_no TEXT NOT NULL DEFAULT ''");
  }
  if (!matchCols.has('referee_id')) {
    instance.run('ALTER TABLE matches ADD COLUMN referee_id INTEGER');
  }
  if (!matchCols.has('assistant_referee_1_id')) {
    instance.run('ALTER TABLE matches ADD COLUMN assistant_referee_1_id INTEGER');
  }
  if (!matchCols.has('assistant_referee_2_id')) {
    instance.run('ALTER TABLE matches ADD COLUMN assistant_referee_2_id INTEGER');
  }
  if (!matchCols.has('fourth_official_id')) {
    instance.run('ALTER TABLE matches ADD COLUMN fourth_official_id INTEGER');
  }

  // 迁移 match_events 表的 CHECK 约束以支持「双黄变一红」(second_yellow_red)
  const evSqlStmt = instance.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'match_events'");
  let evCreateSql = '';
  try {
    if (evSqlStmt.step()) {
      const row = evSqlStmt.getAsObject();
      evCreateSql = String((row && row.sql) || '');
    }
  } finally {
    evSqlStmt.free();
  }
  if (evCreateSql && !evCreateSql.includes("'second_yellow_red'")) {
    instance.run('BEGIN TRANSACTION');
    try {
      instance.run(`
        CREATE TABLE match_events_migrated_v260 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          match_id INTEGER NOT NULL,
          team_id INTEGER NOT NULL,
          minute INTEGER NOT NULL DEFAULT 0,
          extra_minute INTEGER NOT NULL DEFAULT 0,
          is_halftime INTEGER NOT NULL DEFAULT 0,
          event_type TEXT NOT NULL CHECK(event_type IN (
            'goal', 'penalty_goal', 'own_goal', 'penalty_miss',
            'assist', 'yellow_card', 'second_yellow_red', 'red_card', 'substitution'
          )),
          player_id INTEGER,
          related_player_id INTEGER,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )
      `);
      instance.run(`
        INSERT INTO match_events_migrated_v260 (
          id, match_id, team_id, minute, extra_minute, is_halftime, event_type,
          player_id, related_player_id, note, created_at
        )
        SELECT
          id, match_id, team_id, minute, extra_minute, 0, event_type,
          player_id, related_player_id, note, created_at
        FROM match_events
      `);
      instance.run('DROP TABLE match_events');
      instance.run('ALTER TABLE match_events_migrated_v260 RENAME TO match_events');
      instance.run('CREATE INDEX IF NOT EXISTS idx_match_events_match ON match_events(match_id, minute ASC, extra_minute ASC, id ASC)');
      instance.run('CREATE INDEX IF NOT EXISTS idx_match_events_player ON match_events(player_id)');
      instance.run('CREATE INDEX IF NOT EXISTS idx_match_events_related ON match_events(related_player_id)');
      instance.run('COMMIT');
    } catch (err) {
      try {
        instance.run('ROLLBACK');
      } catch (_) {
        // 忽略回滚异常
      }
      throw err;
    }
  }

  const evCols = getTableColumns(instance, 'match_events');
  if (!evCols.has('is_halftime')) {
    instance.run('ALTER TABLE match_events ADD COLUMN is_halftime INTEGER NOT NULL DEFAULT 0');
  }

  // 迁移 users 表的角色 CHECK 约束以支持新增的「赛事管理」(match_admin) 角色
  const userSqlStmt = instance.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'");
  let usersCreateSql = '';
  try {
    if (userSqlStmt.step()) {
      const row = userSqlStmt.getAsObject();
      usersCreateSql = String((row && row.sql) || '');
    }
  } finally {
    userSqlStmt.free();
  }
  if (usersCreateSql && !usersCreateSql.includes("'match_admin'")) {
    instance.run('BEGIN TRANSACTION');
    try {
      instance.run(`
        CREATE TABLE users_migrated_v211 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          department TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL CHECK(role IN ('superadmin', 'admin', 'match_admin')),
          password_hash TEXT NOT NULL,
          must_change_password INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          last_login_at TEXT
        )
      `);
      instance.run(`
        INSERT INTO users_migrated_v211 (
          id, username, display_name, department, role,
          password_hash, must_change_password, is_active, created_at, last_login_at
        )
        SELECT
          id, username, display_name, department, role,
          password_hash, must_change_password, is_active, created_at, last_login_at
        FROM users
      `);
      instance.run('DROP TABLE users');
      instance.run('ALTER TABLE users_migrated_v211 RENAME TO users');
      instance.run('COMMIT');
    } catch (err) {
      try {
        instance.run('ROLLBACK');
      } catch (_) {
        // 忽略回滚异常
      }
      throw err;
    }
  }

  // v4.0.0：管理员账号唯一 ID 系统与日志归属绑定迁移
  const userCols = getTableColumns(instance, 'users');
  if (!userCols.has('account_uid')) {
    instance.run('ALTER TABLE users ADD COLUMN account_uid TEXT');
  }
  if (!userCols.has('owner_name')) {
    instance.run("ALTER TABLE users ADD COLUMN owner_name TEXT NOT NULL DEFAULT ''");
  }
  instance.run(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_account_uid ON users(account_uid) WHERE account_uid IS NOT NULL AND account_uid != ''"
  );

  const auditCols = getTableColumns(instance, 'audit_logs');
  if (!auditCols.has('account_uid')) {
    instance.run("ALTER TABLE audit_logs ADD COLUMN account_uid TEXT NOT NULL DEFAULT ''");
  }
  instance.run('CREATE INDEX IF NOT EXISTS idx_audit_user_id_id ON audit_logs(user_id, id DESC)');

  // 一次性幂等迁移：将既有操作日志全部同步归属给用户名为 Rinka1019 的管理员
  let rinkaMigrated = false;
  const flagStmt = instance.prepare("SELECT value FROM site_settings WHERE key = 'migrated_audit_logs_rinka1019_v400'");
  try {
    if (flagStmt.step()) {
      const row = flagStmt.getAsObject();
      rinkaMigrated = String((row && row.value) || '') === '1';
    }
  } finally {
    flagStmt.free();
  }

  if (!rinkaMigrated) {
    let rinkaUser = null;
    const findStmt = instance.prepare(
      "SELECT id, username, COALESCE(account_uid, '') AS account_uid FROM users WHERE LOWER(username) = 'rinka1019' ORDER BY CASE WHEN username = 'Rinka1019' THEN 0 ELSE 1 END, id ASC LIMIT 1"
    );
    try {
      if (findStmt.step()) {
        rinkaUser = findStmt.getAsObject();
      }
    } finally {
      findStmt.free();
    }

    if (rinkaUser && rinkaUser.id) {
      const nowIsoStr = new Date().toISOString();
      instance.run('BEGIN TRANSACTION');
      try {
        const updStmt = instance.prepare(
          "UPDATE audit_logs SET user_id = ?, username = ?, account_uid = ?, display_name = ''"
        );
        try {
          updStmt.run([
            Number(rinkaUser.id),
            String(rinkaUser.username),
            String(rinkaUser.account_uid || ''),
          ]);
        } finally {
          updStmt.free();
        }
        const setStmt = instance.prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES ('migrated_audit_logs_rinka1019_v400', '1', ?)
           ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`
        );
        try {
          setStmt.run([nowIsoStr]);
        } finally {
          setStmt.free();
        }
        instance.run('COMMIT');
      } catch (err) {
        try {
          instance.run('ROLLBACK');
        } catch (_) {
          // 忽略回滚异常
        }
        throw err;
      }
    }
  }
  // v5.2.0：支持球队英文名与赛事英文名（无损自动迁移）
  const archColsV520 = getTableColumns(instance, 'archives');
  if (!archColsV520.has('title_en')) {
    instance.run("ALTER TABLE archives ADD COLUMN title_en TEXT NOT NULL DEFAULT ''");
  }
  const teamColsV520 = getTableColumns(instance, 'teams');
  if (!teamColsV520.has('name_en')) {
    instance.run("ALTER TABLE teams ADD COLUMN name_en TEXT NOT NULL DEFAULT ''");
  }
}

module.exports = {
  SCHEMA_SQL,
  REQUIRED_TABLES,
  runSchemaMigrations,
};
