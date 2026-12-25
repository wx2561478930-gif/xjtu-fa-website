const config = require('../config');
const db = require('./database');
const { hashPassword } = require('../utils/password');

const DEFAULT_DEPARTMENTS = [
  {
    name: '主席团',
    duty: '统筹协会发展规划、对外联络与重大赛事决策',
    desc: '负责对接校团委、体育中心及各书院/学院球队，协调协会各部门有序运转与年度换届工作。',
  },
  {
    name: '竞赛部',
    duty: '校内品牌赛事筹备、赛程编排与赛风赛纪管理',
    desc: '负责「新生杯」「交大杯」「五人制联赛」等传统赛事的规程制定、抽签分组、赛程协调与成绩统计。',
  },
  {
    name: '裁判委员会',
    duty: '裁判员培训考核、赛事执裁指派与规则普及',
    desc: '定期开展校内足球裁判规则讲座与实操考核，为全校各级足球赛事提供公正、专业的执裁保障。',
  },
  {
    name: '秘书处',
    duty: '日常行政事务、规章档案维护与物资财务管理',
    desc: '负责协会章程与历届赛事记录归档、会议纪要整理、比赛器材借还及财务报销公示。',
  },
  {
    name: '宣传部',
    duty: '视觉设计、战报采编、赛场摄影与新媒体运营',
    desc: '负责官方网站、微信公众号及赛事海报、现场摄影与精彩集锦制作，记录交大绿茵场的每一次奔跑。',
  },
  {
    name: '外联与后勤部',
    duty: '场地对接、医疗补给保障与校际交流协作',
    desc: '协调兴庆、雁塔与创新港校区比赛场地与补给物资，联络兄弟高校足协开展友谊交流赛。',
  },
];

const DEFAULT_FRIENDLY_LINKS = [
  { name: '西安交通大学官方网站', url: 'https://www.xjtu.edu.cn/' },
  { name: '西安交通大学体育中心', url: 'https://tyzx.xjtu.edu.cn/' },
  { name: '共青团西安交通大学委员会', url: 'https://tuanwei.xjtu.edu.cn/' },
  { name: '中国学生体育网', url: 'https://www.nssc.org.cn/' },
];

const DEFAULT_ADMIN_NAV_LABELS = {
  dashboard: '工作台概览',
  news: '新闻动态与轮播',
  notices: '通知公告管理',
  archives: '赛事管理',
  teams: '球队管理',
  players: '球员管理',
  resources: '资料下载管理',
  settings: '协会与站点设置',
  leadership: '协会领导管理',
  identity: '协会标识管理',
  menu_labels: '页面名称设置',
  users: '干事账号与换届',
  backup: '整站备份与恢复',
  logs: '操作留痕日志',
};

const DEFAULT_PUBLISHERS = [
  '西安交通大学学生足球协会',
  '主席团',
  '竞赛部',
  '宣传部',
  '秘书处',
  '裁判委员会',
];

const DEFAULT_LEADERSHIP_TERMS = [
  {
    term: '第26届',
    year_range: '2025-2026学年',
    note: '（本条为示范数据，超级管理员可在后台「协会领导管理」中修改届次、职位与姓名，并添加历届名单）',
    members: [
      { role: '会长', name: '待更新' },
      { role: '副会长', name: '待更新' },
      { role: '竞赛部部长', name: '待更新' },
      { role: '裁判委员会主任', name: '待更新' },
      { role: '秘书处秘书长', name: '待更新' },
      { role: '宣传部部长', name: '待更新' },
    ],
  },
  {
    term: '第25届',
    year_range: '2024-2025学年',
    note: '（往届示范数据，点击可展开查看，可在后台自由增删历届主席团部长团）',
    members: [
      { role: '会长', name: '往届示范成员' },
      { role: '副会长', name: '往届示范成员' },
      { role: '竞赛部部长', name: '往届示范成员' },
      { role: '宣传部部长', name: '往届示范成员' },
    ],
  },
];

const DEFAULT_IDENTITY_CONFIG = {
  emblem_desc:
    '西安交通大学学生足球协会会徽融合标准交大蓝、荣誉金与绿茵足球意象。可在后台「协会标识管理 → 会徽」上传多版高清会徽图样与源文件供下载。',
  emblem_files: [],
  combo_desc:
    '协会会徽与正式多字体中文名称在不同版面、横竖构图与深浅背景下的组合规范。可在后台「协会标识管理 → 会徽组合规范」上传规范图样与文件。',
  combo_files: [],
  anniversaries: [
    {
      sub_category: '周年标识',
      label: '30周年',
      title: '西安交通大学学生足球协会周年纪念标识（示范）',
      desc: '可在后台「协会标识管理 → 其他标识」自由选择子分类（周年标识 / 赛事标识 / 赛季标识 / 标语）、编辑标题说明并批量上传多份图样或文件。',
      files: [],
    },
  ],
};

const DEFAULT_SETTINGS = {
  site_name: '西安交通大学学生足球协会',
  site_en_name: "Xi'an Jiaotong University Student Football Association",
  site_subtitle: '精勤求学 · 敦笃励志 · 绿茵筑梦 · 以球会友',
  logo_url: '/assets/logo-default.svg',
  name_image_url: '/assets/name-default.svg',
  header_bg_color: '#ffffff',
  header_bg_image: '',
  header_bg_dark: 'false',
  header_extra_logos: '[]',
  footer_name_invert: 'true',
  hero_image_url: '/assets/hero-default.svg',
  hero_title: '西安交通大学学生足球协会',
  hero_desc:
    '立足交大校园，服务全校足球爱好者。致力于组织高水平校内足球赛事、培养校园裁判与管理骨干、传承百年交大体育精神与绿茵文化。',
  about_intro: `<p><strong>西安交通大学学生足球协会（XJTUFA）</strong>是由西安交通大学热爱足球运动的在校学生自愿组成的全校性体育类学生社团，接受校团委与体育中心指导。</p>
<p>协会以“推广校园足球运动、丰富校园体育文化、提升学生身体素质、凝聚团队拼搏精神”为宗旨，面向兴庆校区、雁塔校区及中国西部科技创新港全体本科生与研究生开展常态化赛事组织、裁判培训与足球交流活动。</p>
<p><em>（提示：本段为系统默认示范文案，超级管理员登录后台「协会与站点设置」即可随时修改并替换会徽与名称图片。）</em></p>`,
  about_history: `<p>多年来，协会依托学校深厚的体育传统，逐步形成了覆盖全学年的校内多层次足球赛事体系：</p>
<ul>
<li><strong>秋季学期：</strong>举办面向新生的「新生杯」足球赛，以及院际/校际友谊交流赛，帮助刚入学的足球爱好者迅速融入校园球队；</li>
<li><strong>春季学期：</strong>举办全校规模最大的「交大杯」校园足球联赛（涵盖十一人制及八人制/五人制组别），汇聚各书院与学院代表队同场竞技；</li>
<li><strong>常态化建设：</strong>每学期定期开设校园足球裁判员培训班、规则科普与绿茵摄影沙龙，持续沉淀西交大校园足球档案。</li>
</ul>`,
  about_departments: JSON.stringify(DEFAULT_DEPARTMENTS),
  about_leadership: `<p>本届理事会由主席团及竞赛部、裁判委员会、秘书处、宣传部、外联与后勤部负责人共同组成。具体会长、副会长及各部门负责人换届公示名单请登录后台「协会与站点设置 → 协会领导」更新填写。</p>`,
  about_identity: `<p><strong>西安交通大学学生足球协会视觉标识</strong>由协会会徽与正式多字体中文名称组成，融合交大蓝学院底色、荣誉金镶边与绿茵足球意象，体现西交大足协规范、团结、拼搏的精神风貌。</p>
<p>协会对外海报、秩序册、官方文件与宣传物料请统一使用本站展示的标准会徽与名称标识，如需修改标识释义或更换标准图样，请登录后台「协会与站点设置」操作。</p>`,
  friendly_links: JSON.stringify(DEFAULT_FRIENDLY_LINKS),
  admin_nav_labels: JSON.stringify(DEFAULT_ADMIN_NAV_LABELS),
  leadership_terms: JSON.stringify(DEFAULT_LEADERSHIP_TERMS),
  identity_config: JSON.stringify(DEFAULT_IDENTITY_CONFIG),
  social_bilibili_url: '',
  social_douyin_url: '',
  social_github_url: 'https://github.com/wxrinka1019/xjtu-fa-website',
  recruit_title: '加入我们',
  recruit_desc:
    '无论你是驰骋绿茵的球员、公正严谨的裁判、热爱记录的摄影师，还是细心高效的组织骨干，西安交通大学学生足球协会都期待与你并肩同行！欢迎扫描下方二维码关注官方动态并加入招新交流群。',
  recruit_link_label: '前往招新问卷',
  recruit_link_url: '',
  qr_wechat_url: '/assets/qr-placeholder.svg',
  qr_wechat_label: '西交大足协官方微信公众号',
  qr_group_url: '/assets/qr-placeholder.svg',
  qr_group_label: '西交大足协招新交流群',
  contact_address: '西安交通大学兴庆校区体育中心 / 创新港校区文体中心',
  contact_email: 'xjtufa@example.edu.cn',
  contact_extra: '',
  footer_copyright: '© 西安交通大学学生足球协会（XJTUFA）',
};

function ensureDefaultSettings() {
  const now = db.nowIso();
  const legacyUpgrades = [
    {
      key: 'recruit_title',
      oldValue: '加入我们 · 招新与赛事报名引导',
      newValue: DEFAULT_SETTINGS.recruit_title,
    },
    {
      key: 'recruit_desc',
      oldValue:
        '无论你是驰骋绿茵的球员、公正严谨的裁判、热爱记录的摄影师，还是细心高效的赛事组织者，西交大足协都期待你的加入！赛事报名表可在「资料下载」栏目获取，也可扫描下方二维码关注最新动态。',
      newValue: DEFAULT_SETTINGS.recruit_desc,
    },
    {
      key: 'recruit_link_label',
      oldValue: '查看最新招新与报名通知',
      newValue: DEFAULT_SETTINGS.recruit_link_label,
    },
    {
      key: 'qr_group_label',
      oldValue: '招新与赛事通知交流群',
      newValue: DEFAULT_SETTINGS.qr_group_label,
    },
  ];

  db.transaction(() => {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      db.run(
        `INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`,
        [key, String(value), now],
        { persist: false }
      );
    }
    // 仅执行一次：若老数据库仍存有系统初代默认含“赛事报名”的示范文案，自动清理为纯「加入我们」默认文案（不覆盖用户后续自定义修改）
    const cleanedFlag = db.get("SELECT value FROM site_settings WHERE key = 'joinus_cleaned_v2'");
    if (!cleanedFlag || cleanedFlag.value !== '1') {
      for (const item of legacyUpgrades) {
        db.run(
          `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = ? AND TRIM(value) = ?`,
          [item.newValue, now, item.key, item.oldValue],
          { persist: false }
        );
      }
      db.run(
        `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'recruit_title' AND value LIKE '%赛事报名%'`,
        [DEFAULT_SETTINGS.recruit_title, now],
        { persist: false }
      );
      db.run(
        `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'recruit_desc' AND value LIKE '%赛事报名表可在「资料下载」栏目获取%'`,
        [DEFAULT_SETTINGS.recruit_desc, now],
        { persist: false }
      );
      db.run(
        `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'qr_group_label' AND value LIKE '%赛事通知交流群%'`,
        [DEFAULT_SETTINGS.qr_group_label, now],
        { persist: false }
      );
      db.run(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('joinus_cleaned_v2', '1', ?)
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
        [now],
        { persist: false }
      );
    }
    // 仅执行一次：将旧默认 GitHub 仓库地址平滑迁移至新地址（不覆盖用户自定义的其他地址）
    const ghMigrated = db.get("SELECT value FROM site_settings WHERE key = 'github_url_migrated_v1'");
    if (!ghMigrated || ghMigrated.value !== '1') {
      db.run(
        `UPDATE site_settings SET value = ?, updated_at = ?
         WHERE key = 'social_github_url'
           AND TRIM(value) IN ('https://github.com/wx2561478930-gif/xjtu-fa-website', 'https://github.com/wx2561478930-gif/xjtu-fa-website.git')`,
        [DEFAULT_SETTINGS.social_github_url, now],
        { persist: false }
      );
      db.run(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('github_url_migrated_v1', '1', ?)
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
        [now],
        { persist: false }
      );
    }
    // 仅执行一次：将旧默认后台一级菜单名「队伍管理」平滑迁移为「球队管理」
    const teamsLabelMigrated = db.get("SELECT value FROM site_settings WHERE key = 'teams_label_migrated_v220'");
    if (!teamsLabelMigrated || teamsLabelMigrated.value !== '1') {
      const navRow = db.get("SELECT value FROM site_settings WHERE key = 'admin_nav_labels'");
      if (navRow && navRow.value) {
        try {
          const parsed = JSON.parse(navRow.value);
          if (parsed && parsed.teams === '队伍管理') {
            parsed.teams = '球队管理';
            db.run(
              `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'admin_nav_labels'`,
              [JSON.stringify(parsed), now],
              { persist: false }
            );
          }
        } catch (_) {
          // 忽略异常
        }
      }
      db.run(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('teams_label_migrated_v220', '1', ?)
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
        [now],
        { persist: false }
      );
    }
    // 仅执行一次：将旧默认后台一级菜单名「赛事记录管理」平滑迁移为「赛事管理」
    const archLabelMigrated = db.get("SELECT value FROM site_settings WHERE key = 'archives_label_migrated_v230'");
    if (!archLabelMigrated || archLabelMigrated.value !== '1') {
      const navRow = db.get("SELECT value FROM site_settings WHERE key = 'admin_nav_labels'");
      if (navRow && navRow.value) {
        try {
          const parsed = JSON.parse(navRow.value);
          if (parsed && parsed.archives === '赛事记录管理') {
            parsed.archives = '赛事管理';
            db.run(
              `UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'admin_nav_labels'`,
              [JSON.stringify(parsed), now],
              { persist: false }
            );
          }
        } catch (_) {
          // 忽略异常
        }
      }
      db.run(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('archives_label_migrated_v230', '1', ?)
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
        [now],
        { persist: false }
      );
    }
  });
}

function seedNewsDemoIfNeeded() {
  if (!config.SEED_DEMO_DATA) return;
  const flag = db.get("SELECT value FROM site_settings WHERE key = 'news_demo_seeded'");
  if (flag && flag.value === '1') return;

  const existingNews = db.get('SELECT COUNT(*) AS cnt FROM news');
  const now = db.nowIso();

  if (existingNews && Number(existingNews.cnt) > 0) {
    db.run(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('news_demo_seeded', '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
      [now]
    );
    return;
  }

  const adminUser = db.get("SELECT id, display_name FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1");
  const authorId = adminUser ? Number(adminUser.id) : null;
  const authorName = adminUser ? adminUser.display_name : config.INIT_ADMIN_NAME;

  const demoNews = [
    {
      title: '【示范】西安交通大学「交大杯」校园足球联赛精彩开幕，绿茵逐梦燃动全校',
      category: '赛事战报',
      summary:
        '来自兴庆、雁塔与创新港校区的各书院、学院代表队齐聚绿茵场，揭幕战攻防精彩纷呈，全面展现交大学子团结拼搏的体育风貌。',
      cover_image: '/assets/hero-default.svg',
      content_html: `<p>春风拂面，绿茵焕新。西安交通大学「交大杯」校园足球联赛在师生们的热烈掌声中正式拉开帷幕。</p>
<p>揭幕战双方队员精神饱满、配合默契，精准的边路传中与多次门前险情引来场边阵阵喝彩。裁判委员会派出骨干裁判组全程公正执裁，保障赛事规范有序推进。</p>
<blockquote>温馨提示：本条为系统首次引入「新闻动态」时生成的示范新闻，管理员可在后台「新闻动态管理」中上传真实比赛照片、修改正文或一键开关首页顶部大展板轮播。</blockquote>`,
      is_carousel: 1,
      carousel_order: 30,
      published_at: '2026-03-18T10:00:00.000Z',
    },
    {
      title: '【示范】西交大足协举办新学期校园足球裁判规则专题讲座与实操演练',
      category: '协会要闻',
      summary:
        '裁判委员会结合最新足球竞赛规则修订要点开展案例复盘与边裁旗语实操，进一步提升校内足球赛事专业执裁水平。',
      cover_image: '/assets/hero-default.svg',
      content_html: `<p>为打造更加专业、公正的校园足球竞赛环境，西安交通大学学生足球协会裁判委员会组织开展了新学期专题培训。</p>
<p>培训分为室内规则研讨与场地实操两部分，围绕越位判定、犯规尺度及裁判组跑位协作进行了深入讲解与模拟演练，新老裁判员均收获颇丰。</p>`,
      is_carousel: 1,
      carousel_order: 20,
      published_at: '2026-03-10T14:30:00.000Z',
    },
    {
      title: '【示范】兴庆与创新港双校区足球文化交流友谊赛圆满举行',
      category: '校园交流',
      summary:
        '以球会友，凝聚跨校区绿茵情谊。多支跨书院、跨学院联队展开友谊切磋，赛后围绕校园足球发展与赛事组织展开深入交流。',
      cover_image: '/assets/hero-default.svg',
      content_html: `<p>为进一步加强兴庆校区与创新港校区足球爱好者的互动交流，西安交通大学学生足球协会组织开展了跨校区足球文化交流友谊赛。</p>
<p>比赛中大家秉持“友谊第一、比赛第二”的精神尽情奔跑，赛后围坐畅谈技战术心得与校园足球文化建设，充分诠释了交大足协“以球会友”的初心。</p>`,
      is_carousel: 1,
      carousel_order: 10,
      published_at: '2026-03-02T09:00:00.000Z',
    },
  ];

  db.transaction(() => {
    for (const item of demoNews) {
      db.run(
        `INSERT INTO news (title, category, summary, cover_image, content_html, is_carousel, carousel_order, is_published, views, author_id, author_name, published_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        [
          item.title,
          item.category,
          item.summary,
          item.cover_image,
          item.content_html,
          item.is_carousel,
          item.carousel_order,
          Math.floor(Math.random() * 70) + 40,
          authorId,
          authorName,
          item.published_at,
          item.published_at,
          now,
        ],
        { persist: false }
      );
    }
    db.run(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('news_demo_seeded', '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
      [now],
      { persist: false }
    );
  });
}

function ensureDefaultPublishers() {
  const flag = db.get("SELECT value FROM site_settings WHERE key = 'publishers_seeded_v1'");
  if (flag && flag.value === '1') return;
  const now = db.nowIso();
  db.transaction(() => {
    const existing = db.get('SELECT COUNT(*) AS cnt FROM publishers');
    if (!existing || Number(existing.cnt) === 0) {
      DEFAULT_PUBLISHERS.forEach((name, idx) => {
        db.run(
          `INSERT OR IGNORE INTO publishers (name, sort_order, created_at) VALUES (?, ?, ?)`,
          [name, idx * 10, now],
          { persist: false }
        );
      });
    }
    db.run(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ('publishers_seeded_v1', '1', ?)
       ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
      [now],
      { persist: false }
    );
  });
}

function seedInitialDataIfNeeded() {
  ensureDefaultSettings();
  ensureDefaultPublishers();

  const existingUsers = db.get('SELECT COUNT(*) AS cnt FROM users');
  if (existingUsers && Number(existingUsers.cnt) > 0) {
    seedNewsDemoIfNeeded();
    return;
  }

  const now = db.nowIso();
  const isDefaultPassword = config.INIT_ADMIN_PASSWORD === 'XjtuFA@2026';

  db.transaction(() => {
    // 1. 初始化超级管理员账号
    const adminRes = db.run(
      `INSERT INTO users (username, display_name, department, role, password_hash, must_change_password, is_active, created_at)
       VALUES (?, ?, ?, 'superadmin', ?, ?, 1, ?)`,
      [
        config.INIT_ADMIN_USERNAME,
        config.INIT_ADMIN_NAME,
        '主席团',
        hashPassword(config.INIT_ADMIN_PASSWORD),
        isDefaultPassword ? 1 : 0,
        now,
      ],
      { persist: false }
    );
    const adminId = adminRes.lastInsertRowid;

    if (!config.SEED_DEMO_DATA) {
      return;
    }

    // 2. 示范通知公告
    const demoNotices = [
      {
        title: '【置顶·示范】关于2026年春季「交大杯」校园足球联赛报名及领队会的通知',
        category: '赛事通知',
        summary:
          '2026年春季「交大杯」校园足球联赛即将拉开帷幕，请各书院、学院代表队按时前往「资料下载」获取竞赛规程与报名表，并于截止日前提交审核。',
        content_html: `<p>全校各书院、学院足球队及广大足球爱好者：</p>
<p>为进一步弘扬校园体育精神，加强各单位之间的足球文化交流，西安交通大学学生足球协会将于本学期组织开展<strong>「交大杯」校园足球联赛</strong>。现将报名与赛前筹备有关事项通知如下：</p>
<h3>一、参赛对象与分组</h3>
<p>全校在籍全日制本科生及研究生均可以书院、学院为单位组队参赛，比赛分为兴庆校区赛区与创新港校区赛区，淘汰赛阶段将统筹安排跨校区焦点对决。</p>
<h3>二、报名材料与时间节点</h3>
<ol>
<li>请各参赛球队领队前往本网站<strong>「资料下载」</strong>栏目下载最新版《竞赛规程》及《球队报名表》；</li>
<li>请如实核对队员学号、保险信息及球衣号码，经单位核验后在截止时间前提交至竞赛部指定邮箱；</li>
<li>领队抽签仪式暨赛前技术会议的具体时间地点将通过官方通知群同步公布。</li>
</ol>
<blockquote>温馨提示：本条为系统内置示范公告，管理员登录后台后可直接修改为正式通知或删除。</blockquote>`,
        is_pinned: 1,
        published_at: '2026-03-08T09:00:00.000Z',
      },
      {
        title: '【示范】西安交通大学学生足球协会2026学年干事与校园裁判员纳新公告',
        category: '招新公告',
        summary:
          '竞赛部、裁判委员会、秘书处、宣传部、外联与后勤部同步面向全校招新，无需高超球技，只要热爱足球即可加入我们！',
        content_html: `<p>亲爱的交大同学：</p>
<p>你想亲手策划一场点燃全校的足球杯赛吗？想走上绿茵场吹响公正的哨声，还是用镜头定格制胜进球的瞬间？<strong>西安交通大学学生足球协会</strong>期待与你并肩同行！</p>
<h3>招新部门</h3>
<ul>
<li><strong>竞赛部：</strong>赛事筹备、分组抽签、赛程维护与数据记录；</li>
<li><strong>裁判委员会：</strong>接受系统规则培训与执裁实践，保障校内比赛公平公正；</li>
<li><strong>宣传部：</strong>海报视觉设计、比赛战报撰写、赛场摄影摄像与官网/公众号运营；</li>
<li><strong>秘书处 &amp; 外联后勤部：</strong>档案管理、器材统筹与赛场物资保障。</li>
</ul>
<p>有意向的同学请扫描首页二维码进入招新咨询群，或下载招新报名表参与面试交流。</p>`,
        is_pinned: 0,
        published_at: '2026-02-26T10:30:00.000Z',
      },
      {
        title: '【示范】本学期校园足球裁判规则专题培训与体能测试安排',
        category: '训练安排',
        summary:
          '裁判委员会将于本周末举办最新一版《足球竞赛规则》修订解读与旗语手势实操训练，欢迎新老裁判员及各队队长参加。',
        content_html: `<p>各位裁判员及各书院、学院球队队长：</p>
<p>为保障新赛季各项赛事的执裁专业度，帮助参赛队员准确理解越位、手球及犯规判罚尺度，裁判委员会将开展春季学期第一次专题培训。</p>
<ul>
<li><strong>理论宣讲：</strong>最新足球竞赛规则要点解析与典型判例复盘；</li>
<li><strong>场地实操：</strong>助理裁判跑位、越位判罚配合与突发伤情处理流程；</li>
<li><strong>参与方式：</strong>提前 10 分钟到达指定场地签到，建议穿着运动装与碎钉球鞋。</li>
</ul>`,
        is_pinned: 0,
        published_at: '2026-02-18T14:00:00.000Z',
      },
      {
        title: '【示范】关于启用西安交通大学学生足球协会新版官方网站及历届档案征集的公告',
        category: '常规通知',
        summary:
          '新版官方网站正式上线，整合通知发布、资料下载与历届赛事记录存档功能，同时面向全校校友与同学征集往届老照片与战绩资料。',
        content_html: `<p>为了更好地服务全校师生，沉淀交大校园足球的珍贵记忆，西安交通大学学生足球协会正式启用新版官方网站。</p>
<p>网站现设有<strong>协会介绍、通知公告、资料下载、记录存档</strong>四大核心板块。同时，我们长期面向历届足协成员、球队队长及校友征集往届「交大杯」「新生杯」比赛照片、秩序册与战绩记录，欢迎通过页脚邮箱与秘书处联系投稿。</p>`,
        is_pinned: 0,
        published_at: '2026-01-12T08:00:00.000Z',
      },
    ];

    for (const item of demoNotices) {
      db.run(
        `INSERT INTO notices (title, category, summary, content_html, is_pinned, is_published, attachments_json, views, author_id, author_name, published_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, '[]', ?, ?, ?, ?, ?, ?)`,
        [
          item.title,
          item.category,
          item.summary,
          item.content_html,
          item.is_pinned,
          Math.floor(Math.random() * 60) + 45,
          adminId,
          config.INIT_ADMIN_NAME,
          item.published_at,
          item.published_at,
          now,
        ],
        { persist: false }
      );
    }

    // 3. 示范资料下载（默认用外链示例占位，管理员可直接改为本地上传 PDF/DOCX/XLSX）
    const demoResources = [
      {
        title: '【示范】西安交通大学学生足球协会章程（修订版）',
        category: '章程制度',
        description: '明确协会宗旨、会员权利与义务、组织架构、理事会换届选举办法及财务公开制度。（可在后台替换为正式 PDF 文件）',
        storage_type: 'external',
        file_url: 'https://www.xjtu.edu.cn/',
        file_name: '西交大足协章程-示范链接',
        file_ext: 'LINK',
        file_size: 0,
        external_code: '',
        is_featured: 1,
      },
      {
        title: '【示范】「交大杯」校园足球联赛竞赛规程模板',
        category: '竞赛规程',
        description: '包含参赛资格审核、比赛时长、换人规则、红黄牌停赛规定、申诉流程及名次决定办法。（支持后台直接上传 Word/PDF）',
        storage_type: 'external',
        file_url: 'https://www.xjtu.edu.cn/',
        file_name: '交大杯竞赛规程-示范链接',
        file_ext: 'LINK',
        file_size: 0,
        external_code: '',
        is_featured: 1,
      },
      {
        title: '【示范】校内足球赛事球队报名表与自愿参赛安全责任书',
        category: '报名表格',
        description: '供各书院、学院球队报名时填写队员名单、学号、球衣号码及紧急联系人信息。（支持后台直接上传 Excel/Word 附件）',
        storage_type: 'external',
        file_url: 'https://www.xjtu.edu.cn/',
        file_name: '球队报名表-示范链接',
        file_ext: 'LINK',
        file_size: 0,
        external_code: '',
        is_featured: 1,
      },
      {
        title: '【示范】校园足球比赛执裁报告单与最新规则速查手册',
        category: '裁判资料',
        description: '供裁判委员会执裁登记比分、进球队员及红黄牌情况，以及新裁判培训学习使用。（超大视频资料也可直接填网盘外链+提取码）',
        storage_type: 'external',
        file_url: 'https://www.xjtu.edu.cn/',
        file_name: '裁判资料包-示范链接',
        file_ext: 'LINK',
        file_size: 0,
        external_code: 'xjtu',
        is_featured: 0,
      },
    ];

    for (const resItem of demoResources) {
      db.run(
        `INSERT INTO resources (title, category, description, storage_type, file_url, file_name, file_ext, file_size, external_code, download_count, is_featured, author_id, author_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          resItem.title,
          resItem.category,
          resItem.description,
          resItem.storage_type,
          resItem.file_url,
          resItem.file_name,
          resItem.file_ext,
          resItem.file_size,
          resItem.external_code,
          Math.floor(Math.random() * 40) + 18,
          resItem.is_featured,
          adminId,
          config.INIT_ADMIN_NAME,
          now,
          now,
        ],
        { persist: false }
      );
    }

    // 4. 示范记录存档
    const demoArchives = [
      {
        academic_year: '2025-2026学年',
        event_type: '新生杯',
        title: '【示范】2025年西安交通大学「新生杯」校园足球赛',
        event_date: '2025-11-16',
        campus: '兴庆校区 / 创新港校区',
        champion: '示范冠军球队（请后台替换为真实战绩）',
        runner_up: '示范亚军球队',
        third_place: '示范季军球队',
        awards_summary: '最佳射手：待补充 | 最佳门将：待补充 | 体育道德风尚奖：待补充',
        cover_image: '/assets/hero-default.svg',
        gallery_json: JSON.stringify([
          { url: '/assets/hero-default.svg', caption: '【示范配图】可在后台上传多张赛场精选照片并填写图说' },
        ]),
        content_html: `<p>2025年秋季学期「新生杯」校园足球赛历时一个多月，共有来自全校各书院、学院的多支新生代表队参加，累计奉献了数十场精彩对决。</p>
<p>从小组赛的初露锋芒到淘汰赛的激烈拼搏，新生队员们在绿茵场上展现了交大学子顽强拼搏、团结协作的昂扬风貌。决赛日现场气氛热烈，双方攻防节奏紧凑，为观众带来了一场难忘的青春足球盛宴。</p>
<blockquote>提示：本条为「记录存档」示范条目，管理员在后台可以随时按真实历届比赛修改冠亚季军、奖项、上传比赛精选照片，或挂载网盘高清原图/B站集锦链接。</blockquote>`,
        external_media_label: '',
        external_media_url: '',
        is_featured: 1,
      },
      {
        academic_year: '2024-2025学年',
        event_type: '春季联赛',
        title: '【示范】2025年西安交通大学「交大杯」校园足球联赛',
        event_date: '2025-05-24',
        campus: '兴庆校区东南田径场 / 创新港足球场',
        champion: '示范冠军球队（请后台替换为真实战绩）',
        runner_up: '示范亚军球队',
        third_place: '示范季军球队',
        awards_summary: '赛事最佳球员（MVP）：待补充 | 金靴奖：待补充 | 最佳组织奖：待补充',
        cover_image: '/assets/hero-default.svg',
        gallery_json: '[]',
        content_html: `<p>作为学校最具影响力的传统品牌赛事之一，2025年春季「交大杯」校园足球联赛汇聚了各书院与学院高水平代表队。</p>
<p>整个赛季严格执行竞赛规程，裁判委员会全程提供专业执裁保障，宣传部制作了多期战报与精选图集，完整记录了每一个激动人心的进球瞬间与团队荣光。</p>`,
        external_media_label: '',
        external_media_url: '',
        is_featured: 1,
      },
      {
        academic_year: '2024-2025学年',
        event_type: '其他赛事',
        title: '【示范】西交大足协春季校园足球裁判员培训与考核结业存档',
        event_date: '2025-03-30',
        campus: '兴庆校区',
        champion: '累计通过考核新晋校园裁判员 28 名',
        runner_up: '',
        third_place: '',
        awards_summary: '优秀学员表彰若干，全部纳入本年度校内赛事执裁名单',
        cover_image: '',
        gallery_json: '[]',
        content_html: `<p>本次培训历时两周，包含理论课程、视频判例研讨、场地模拟执裁及笔试考核四个环节，进一步充实了西交大校园足球裁判人才梯队。</p>`,
        external_media_label: '',
        external_media_url: '',
        is_featured: 0,
      },
    ];

    for (const arch of demoArchives) {
      db.run(
        `INSERT INTO archives (
          academic_year, event_type, title, event_date, campus,
          champion, runner_up, third_place, awards_summary,
          cover_image, gallery_json, content_html,
          external_media_label, external_media_url,
          is_featured, author_id, author_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          arch.academic_year,
          arch.event_type,
          arch.title,
          arch.event_date,
          arch.campus,
          arch.champion,
          arch.runner_up,
          arch.third_place,
          arch.awards_summary,
          arch.cover_image,
          arch.gallery_json,
          arch.content_html,
          arch.external_media_label,
          arch.external_media_url,
          arch.is_featured,
          adminId,
          config.INIT_ADMIN_NAME,
          now,
          now,
        ],
        { persist: false }
      );
    }
  });

  seedNewsDemoIfNeeded();

  console.log(`[Init] 已初始化默认超级管理员账号: ${config.INIT_ADMIN_USERNAME}`);
  if (isDefaultPassword) {
    console.log('[Init] 当前使用的是默认初始密码，请首次登录后台后立即修改！');
  }
}

module.exports = {
  DEFAULT_SETTINGS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_ADMIN_NAV_LABELS,
  DEFAULT_LEADERSHIP_TERMS,
  DEFAULT_IDENTITY_CONFIG,
  DEFAULT_PUBLISHERS,
  ensureDefaultSettings,
  ensureDefaultPublishers,
  seedInitialDataIfNeeded,
};
