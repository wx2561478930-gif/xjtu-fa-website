const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK(role IN ('superadmin', 'admin')),
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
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
  event_type TEXT NOT NULL DEFAULT '校内杯赛',
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  campus TEXT NOT NULL DEFAULT '兴庆 / 创新港校区',
  champion TEXT NOT NULL DEFAULT '',
  runner_up TEXT NOT NULL DEFAULT '',
  third_place TEXT NOT NULL DEFAULT '',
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

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notices_pub ON notices(is_published, is_pinned DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_pub ON news(is_published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_carousel ON news(is_published, is_carousel DESC, carousel_order DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_resources_cat ON resources(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_archives_year ON archives(academic_year DESC, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
`;

const REQUIRED_TABLES = [
  'site_settings',
  'users',
  'notices',
  'resources',
  'archives',
  'audit_logs',
];

module.exports = {
  SCHEMA_SQL,
  REQUIRED_TABLES,
};
