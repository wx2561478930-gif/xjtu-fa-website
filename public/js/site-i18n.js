/* =========================================================
   西交大足协官网 - 夜间模式（Dark Mode）与中英双语切换（i18n）模块
   ========================================================= */
(function (global) {
  const THEME_KEY = 'xjtufa_theme';
  const LANG_KEY = 'xjtufa_lang';

  const EXACT_ZH_TO_EN = {
    '精勤求学 · 敦笃励志 · 绿茵筑梦 · 以球会友': 'Diligence · Integrity · Football Dreams · Friendship',
    '西安交通大学学生足球协会官方网站': "Xi'an Jiaotong University Student Football Association",
    '西安交通大学学生足球协会': 'XJTU Student Football Association',
    '首页': 'Home',
    '协会概况': 'About',
    '新闻动态': 'News',
    '通知公告': 'Notices',
    '赛事': 'Competitions',
    '球队': 'Teams',
    '球员': 'Players',
    '资料下载': 'Resources',
    '站内导航': 'Navigation',
    '搜索': 'Search',
    '筛选': 'Filter',
    '查看更多 →': 'View More →',
    '查看更多': 'View More',
    '阅读全文 →': 'Read More →',
    '浏览新闻动态 →': 'Browse News →',
    '查看详情 →': 'Details →',
    '查看球队主页 →': 'Team Profile →',
    '查看球队总档案 →': 'Team Profile →',
    '全部榜单 →': 'Full Table →',
    '⚽ 赛程速览': '⚽ Match Center',
    '赛程速览': 'Match Center',
    '赛程': 'Schedule',
    '进行中': 'Ongoing',
    '已结束': 'Finished',
    '已完赛': 'FT',
    '未开始': 'Upcoming',
    '时间待定': 'TBD',
    '场地待定': 'Venue TBD',
    '协会赛事': 'Association Cup',
    '全部': 'All',
    '学年：': 'Season:',
    '类别：': 'Category:',
    '全部所属球队': 'All Teams',
    '全部球员': 'All Players',
    '全部球队': 'All Teams',
    '所属球队：': 'Team:',
    '显示退役球员': 'Show Retired',
    '⚽ 生涯进球榜': '⚽ Career Top Scorers',
    '生涯进球榜': 'Career Top Scorers',
    '全站球员历史总进球排行': 'All-Time Goal Scorers',
    '🏆 球队积分排行榜': 'Team Power Rankings',
    '球队积分排行榜': 'Team Power Rankings',
    '分': ' pts',
    '按历届赛事名次与战绩随届数衰减计算': 'Weighted by tournament results with edition decay',
    '球队排名': 'Team Ranking',
    '赛事积分': 'Rating Pts',
    '总排名': 'Overall Rank',
    '活动地点': 'Location',
    '联系邮箱': 'Contact Email',
    '🏟️ 淘汰赛赛程图': '🏟️ Knockout Bracket',
    '淘汰赛赛程图': 'Knockout Bracket',
    '单败淘汰': 'Single Elimination',
    '双败淘汰': 'Double Elimination',
    '🏆 胜者组': '🏆 Winners Bracket',
    '胜者组': 'Winners Bracket',
    '🔥 败者组': '🔥 Losers Bracket',
    '败者组': 'Losers Bracket',
    '👑 总决赛': '👑 Grand Final',
    '1/8 决赛': 'Round of 16',
    '八分之一决赛': 'Round of 16',
    '1/4 决赛': 'Quarter-Finals',
    '四分之一决赛': 'Quarter-Finals',
    '半决赛': 'Semi-Finals',
    '决赛': 'Final',
    '季军争夺战': '3rd Place Match',
    '三四名决赛': '3rd Place Match',
    '总决赛': 'Grand Final',
    '总决赛加赛': 'Bracket Reset',
    '胜者组半决赛': 'Winners Semi-Finals',
    '胜者组决赛': 'Winners Final',
    '败者组半决赛': 'Losers Semi-Finals',
    '败者组决赛': 'Losers Final',
    '补赛': 'Rescheduled',
    '待定': 'TBD',
    '确认晋级': 'Qualified',
    '尚未确认': 'Undecided',
    '确认淘汰': 'Eliminated',
    '暂无进球记录': 'No goals recorded yet',
    '暂无积分排名数据': 'No ranking data yet',
    '最新注册': 'Newest',
    '进球榜': 'Goals',
    '助攻榜': 'Assists',
    '荣誉榜': 'Honors',
    '⚽ 射手榜': '⚽ Top Scorers',
    '射手榜': 'Top Scorers',
    '👟 助攻榜': '👟 Top Assists',
    '🟨🟥 球员红黄牌榜': '🟨🟥 Player Cards',
    '球员红黄牌榜': 'Player Cards',
    '🛡️ 球队红黄牌榜': '🛡️ Team Cards',
    '球队红黄牌榜': 'Team Cards',
    '📊 小组赛积分榜': '📊 Group Standings',
    '小组赛积分榜': 'Group Standings',
    '📈 本届赛事数据榜': '📈 Tournament Leaderboards',
    '本届赛事数据榜': 'Tournament Leaderboards',
    '暂无场次明细': 'No match details yet',
    '暂无团队荣誉': 'No team honors yet',
    '暂无个人荣誉': 'No personal honors yet',
    '荣誉与名次摘要': 'Honors & Awards',
    '赛事结果': 'Tournament Results',
    '事件标识说明': 'Event Legend',
    '查看所属赛事 →': 'View Competition →',
    '查看全部赛程 →': 'Full Schedule →',
    '← 返回全部赛程': '← Back to Full Schedule',
    '本届赛事暂未编排赛程': 'No fixtures scheduled yet',
    '查看比赛详情 →': 'Match Details →',
    '查看赛程详情 →': 'Fixture Details →',
    '← 返回比赛详情': '← Back to Match',
    '← 返回积分详情': '← Back to Rating Details',
    '← 返回历史荣誉': '← Back to Honors',
    '← 返回新闻详情': '← Back to News',
    '← 返回公告详情': '← Back to Notice',
    '← 返回球员档案': '← Back to Player',
    '← 返回协会概况': '← Back to About',
    '← 返回资料下载': '← Back to Resources',
    '← 返回上一页': '← Back',
    '历史荣誉': 'Honors',
    '冠军': 'Champion',
    '亚军': 'Runner-up',
    '季军': 'Third Place',
    '🥇 金靴奖': '🥇 Golden Boot',
    '🌟 FMVP': '🌟 Finals MVP',
    '金靴奖': 'Golden Boot',
    '轮次': 'P',
    '胜': 'W',
    '平': 'D',
    '负': 'L',
    '进/失': 'GF/GA',
    '净胜球': 'GD',
    '积分': 'Pts',
    '排名': 'Rank',
    '所属球队': 'Team',
    '进球（点球）': 'Goals (Pen)',
    '助攻': 'Assists',
    '红牌 / 黄牌': 'Red / Yellow',
    '红牌': 'Red',
    '黄牌': 'Yellow',
    '双黄变一红': '2nd Yellow / Red',
    '打进点球': 'Penalty Goal',
    '失点': 'Missed Pen',
    '乌龙': 'Own Goal',
    '换上': 'Sub On',
    '换下': 'Sub Off',
    '半场': 'HT',
    '足球特长生': 'Varsity Recruit',
    '🏅 球队名次': '🏅 Final Standings',
    '球队名次': 'Final Standings',
    '名次': 'Pos',
    '成绩阶段': 'Stage',
    '场次': 'P',
    '场均积分': 'PPG',
    '公平竞赛分': 'Fair Play',
    '查看积分计算与详情 →': 'Ranking Formula & Details →',
    '查看冠亚季军 →': 'View Medals →',
    '书院足球队实力积分（按历届名次衰减计算）': 'College Team Ratings (Edition-Decayed)',
    '实力积分详情': 'Rating Details',
    '📐 积分计算方式': '📐 How Points Are Calculated',
    '积分计算方式': 'How Points Are Calculated',
    '📊 逐届赛事积分明细': '📊 Tournament Points Breakdown',
    '逐届赛事积分明细': 'Tournament Points Breakdown',
    '赛事与学年': 'Competition & Season',
    '系列类别': 'Series',
    '取得名次': 'Finish',
    '战绩': 'Record',
    '基础分': 'Base',
    '战绩加分': 'Bonus',
    '届数衰减': 'Decay',
    '实得积分': 'Weighted Pts',
    '累计赛事积分总计：': 'Total Rating Points:',
    '查看全部球队': 'All Teams',
    '🏆 全部冠亚季军荣誉': '🏆 All Podium Honors',
    '📋 参赛记录': '📋 Tournament Appearances',
    '参赛记录': 'Tournament Appearances',
    '赛中事件时间轴': 'Match Timeline',
    '赛况': 'Match Events',
    '首发阵容': 'Starting XI',
    '裁判组': 'Officials',
    '裁判员': 'Referees',
    '主裁判': 'Referee',
    '第一助理裁判': 'Asst. Ref 1',
    '第二助理裁判': 'Asst. Ref 2',
    '助理裁判': 'Asst. Ref',
    '第四官员': 'Fourth Official',
    '四官': '4th Official',
    '国家级裁判': 'National Referee',
    '国家一级裁判': 'National Grade 1',
    '国家二级裁判': 'National Grade 2',
    '国家三级裁判': 'National Grade 3',
    '校级裁判': 'University Referee',
    '实习裁判': 'Trainee Referee',
    '在任': 'Active',
    '离任': 'Inactive',
    '全部状态': 'All Status',
    '全部级别': 'All Grades',
    '总执裁': 'Total Matches',
    '执裁赛事': 'Competitions',
    '主裁出牌统计': 'Cards Issued (as Referee)',
    '直接红牌': 'Straight Red',
    '场均出牌': 'Cards / Match',
    '历届参与赛事': 'Competitions Officiated',
    '按比赛时间由近及远排列': 'Sorted by newest first',
    '执裁记录': 'Officiated Matches',
    '← 返回裁判员列表': '← Back to Referees',
    '← 返回裁判员档案': '← Back to Referee Profile',
    '暂未指派本场比赛裁判组': 'No match officials assigned yet',
    '暂无符合条件的裁判员记录': 'No referees found',
    '暂无执裁场次记录': 'No officiated matches yet',
    '搜索裁判员姓名或级别...': 'Search referee name or grade...',
    '· 赛事积分详情': '· Rating Details',
    '· 历史荣誉': '· Honors',
    '置顶': 'Pinned',
    '外链资源': 'External Link',
    '直接下载': 'Download',
    '前往外链下载': 'Open Link',
    '历史交锋': 'Head-to-Head',
    '近期状态': 'Recent Form',
    '历史交锋记录': 'Head-to-Head History',
    '平局': 'Draws',
    '本场': 'Current',
    '暂无近期完赛记录': 'No recent completed matches',
    '两队暂无历史已完赛交锋记录': 'No completed head-to-head matches yet',
    '出场 / 首发': 'Apps / Starts',
    '总进球': 'Goals',
    '总助攻': 'Assists',
    '黄牌 / 红牌': 'Yellow / Red',
    '赛程日历 →': 'Match Calendar →',
    '赛程日历': 'Match Calendar',
    '← 返回赛程日历': '← Back to Calendar',
    '← 返回赛事中心': '← Back to Competitions',
    '加入日历': 'Add to Calendar',
    '加入日历 (.ics)': 'Add to Calendar (.ics)',
    '生成战报图': 'Match Poster',
    '纪律停赛与黄牌预警': 'Suspensions & Card Risks',
    '红牌停赛': 'Red Card Suspensions',
    '规则：红牌停赛 1 场': 'Rule: Red Card = 1-Match Ban',
    '双黄变一红停赛': '2nd Yellow Ban',
    '全部月份': 'All Months',
    '本月': 'This Month',
    '‹ 上月': '‹ Prev',
    '下月 ›': 'Next ›',
    '全部场地': 'All Venues',
    '场地：': 'Venue:',
    '其他': 'Other',
    '周一': 'Mon',
    '周二': 'Tue',
    '周三': 'Wed',
    '周四': 'Thu',
    '周五': 'Fri',
    '周六': 'Sat',
    '周日': 'Sun',
    '待定日期': 'Date TBD',
    '该条件下暂无比赛安排': 'No matches scheduled for this filter',
    '可切换月份、场地或查看「全部月份」': 'Try another month, venue, or view All Months',
    '兴庆校区-东南足球场': 'Xingqing · SE Pitch',
    '兴庆校区-西南足球场': 'Xingqing · SW Pitch',
    '创新港校区-1号巨构东侧足球场': 'iHarbour · East Pitch #1',
    '查看详情': 'Details',
    '查看详情 →': 'Details →',
    '暂无赛况记录': 'No match events yet',
    '暂未录入首发名单': 'No starting lineup yet',
    '暂未录入本场比赛首发阵容': 'No starting lineups recorded yet',
    '查看本届赛事详情 →': 'View Competition →',
    '殿军': '4th Place',
    '四强': 'Semi-Finals',
    '八强': 'Quarter-Finals',
    '十六强': 'Round of 16',
    '小组赛': 'Group Stage',
    '淘汰赛': 'Knockout',
    '联赛': 'League',
    '参赛': 'Participated',
    '暂无参赛历史成绩记录': 'No competition history yet',
    '暂无已绑定的赛事进球记录': 'No tournament goal records yet',
    '时间': 'Min',
    '荣誉数量': 'Honors',
    '历史场次': 'Played',
    '总战绩': 'Record',
    '胜率': 'Win Rate',
    '球队球员': 'Players',
    '进球': 'Goals',
    '点球破门': 'Penalty Goal',
    '失点球': 'Missed Pen',
    '乌龙球': 'Own Goal',
    '换人': 'Sub',
    '现役': 'Active',
    '退役': 'Retired',
    '领队': 'Manager',
    '主教练': 'Head Coach',
    '教练': 'Coach',
    '助理教练': 'Asst. Coach',
    '书院足球队': 'College Teams',
    '老乡杯足球队': 'Hometown Cup Teams',
    '暂未绑定球队': 'No Team Linked',
    '协会简介': 'Introduction',
    '协会领导': 'Leadership',
    '会史沿革': 'History',
    '协会标识': 'Visual Identity',
    '会徽': 'Emblem',
    '会徽组合规范': 'Logo Lockup Guide',
    '其他标识': 'Other Marks',
    '周年标识': 'Anniversary',
    '赛事标识': 'Tournament Mark',
    '赛季标识': 'Season Mark',
    '标语': 'Slogan',
    '部门架构': 'Departments',
    '联络方式': 'Contact',
    '新生杯': 'Freshmen Cup',
    '春季联赛': 'Spring League',
    '秋季联赛': 'Autumn League',
    '老乡杯': 'Hometown Cup',
    '女足赛事': "Women's Cup",
    '其他赛事': 'Other Events',
    '协会要闻': 'Association',
    '赛事战报': 'Match Report',
    '绿茵人物': 'Features',
    '校园交流': 'Campus Exchange',
    '赛事通知': 'Competition',
    '招新公告': 'Recruitment',
    '训练安排': 'Training',
    '常规通知': 'General',
    '章程制度': 'Charter & Rules',
    '竞赛规程': 'Regulations',
    '报名表格': 'Entry Forms',
    '裁判资料': 'Referee Docs',
    '宣传与其他': 'Media & Other',
    '友情链接': 'Friendly Links',
    '联系我们': 'Contact Us',
    '官方平台': 'Follow Us',
    '哔哩哔哩': 'Bilibili',
    '抖音': 'Douyin',
    '社团管理员入口': 'Admin Portal',
    '本网站由铃加Rinka提供制作及技术支持': 'Built & maintained by Rinka',
    '加入我们': 'Join Us',
    '复制本页分享链接': 'Copy Share Link',
    '上一页': 'Prev',
    '下一页': 'Next',
    '立即下载': 'Download',
    '前往下载 / 查看 ↗': 'Open Link ↗',
    '下载 / 查看文件': 'Download / View',
    '← 返回新闻动态列表': '← Back to News',
    '← 返回通知公告列表': '← Back to Notices',
    '← 返回赛事列表': '← Back to Competitions',
    '← 返回球队列表': '← Back to Teams',
    '← 返回球员列表': '← Back to Players',
    '← 返回完整榜单': '← Back to Leaderboard',
    '← 返回参赛球队名单': '← Back to Team Squad',
    '← 返回赛事详情': '← Back to Competition',
    '← 返回球队详情': '← Back to Team',
    '← 返回搜索结果': '← Back to Search',
    '← 返回首页': '← Back to Home',
    '📅 近期比赛': '📅 Recent Matches',
    '近期比赛': 'Recent Matches',
    '暂无新闻动态': 'No news yet',
    '暂无公开公告': 'No notices yet',
    '暂无赛事': 'No competitions yet',
    '暂无公开资料': 'No resources yet',
    '暂无关联赛程或赛果记录': 'No match records yet',
    '暂无登记荣誉记录': 'No honors recorded yet',
    '暂无登记本届赛事球队官员': 'No officials recorded yet',
    '暂未登记本届赛事球队官员': 'No officials recorded yet',
    '暂未录入该队本届赛事球员': 'No squad players recorded yet',
    '暂无已绑定的赛中事件记录': 'No match events recorded yet',
    '暂无该榜单数据': 'No leaderboard data yet',
    '暂无符合条件的赛事': 'No matching competitions',
    '暂无符合条件的球员': 'No matching players',
    '搜索新闻、赛事、球队、球员...': 'Search news, cups, teams, players...',
    '搜索新闻、公告、赛事、球队、球员...': 'Search news, notices, cups, teams, players...',
    '搜索新闻标题或摘要...': 'Search news...',
    '搜索公告标题或内容...': 'Search notices...',
    '搜索赛事名称、冠军或奖项...': 'Search competitions...',
    '搜索球队名称...': 'Search teams...',
    '搜索球员姓名...': 'Search player name...',
    '搜索资料名称或说明...': 'Search resources...',
  };

  let entityNames = { teams: {}, archives: {} };

  function setEntityNames(mapObj) {
    if (!mapObj || typeof mapObj !== 'object') return;
    const nextTeams = mapObj.teams && typeof mapObj.teams === 'object' ? { ...mapObj.teams } : {};
    const nextArchives = mapObj.archives && typeof mapObj.archives === 'object' ? { ...mapObj.archives } : {};
    entityNames = { teams: nextTeams, archives: nextArchives };
    if (currentLang === 'en') {
      applyLanguageToDom();
    }
  }

  function chineseNumeralToInt(raw) {
    const s = String(raw || '').trim();
    if (!s) return NaN;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    const digits = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    let total = 0;
    let cur = 0;
    for (const ch of s) {
      if (ch === '百') {
        total += (cur || 1) * 100;
        cur = 0;
      } else if (ch === '十') {
        total += (cur || 1) * 10;
        cur = 0;
      } else if (Object.prototype.hasOwnProperty.call(digits, ch)) {
        cur = digits[ch];
      } else {
        return NaN;
      }
    }
    return total + cur;
  }

  function toEnglishOrdinal(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num <= 0) return String(n || '');
    const mod100 = num % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
    const mod10 = num % 10;
    if (mod10 === 1) return `${num}st`;
    if (mod10 === 2) return `${num}nd`;
    if (mod10 === 3) return `${num}rd`;
    return `${num}th`;
  }

  function translateTeamNameExact(name) {
    const t = String(name || '').trim();
    if (!t) return name;
    if (Object.prototype.hasOwnProperty.call(entityNames.teams, t) && entityNames.teams[t]) {
      return entityNames.teams[t];
    }
    if (t.includes(' / ')) {
      const parts = t.split(' / ');
      const mapped = parts.map((p) => (Object.prototype.hasOwnProperty.call(entityNames.teams, p.trim()) && entityNames.teams[p.trim()] ? entityNames.teams[p.trim()] : p));
      if (mapped.some((m, i) => m !== parts[i])) return mapped.join(' / ');
    }
    return name;
  }

  function translateTeamText(raw) {
    if (!raw || typeof raw !== 'string') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const lead = raw.slice(0, raw.indexOf(trimmed));
    const tail = raw.slice(raw.indexOf(trimmed) + trimmed.length);

    const direct = translateTeamNameExact(trimmed);
    if (direct !== trimmed) return lead + direct + tail;

    // 兼容 "主队 2:1 客队" 组合文本节点
    const scorePair = trimmed.match(/^(.+?)\s+(\d+:\d+)\s+(.+)$/);
    if (scorePair) {
      const h = translateTeamNameExact(scorePair[1]);
      const a = translateTeamNameExact(scorePair[3]);
      if (h !== scorePair[1] || a !== scorePair[3]) {
        return lead + `${h} ${scorePair[2]} ${a}` + tail;
      }
    }

    return raw;
  }

  function translateEntityName(name) {
    const t = String(name || '').trim();
    if (!t) return t;
    if (Object.prototype.hasOwnProperty.call(entityNames.teams, t) && entityNames.teams[t]) {
      return entityNames.teams[t];
    }
    if (Object.prototype.hasOwnProperty.call(entityNames.archives, t) && entityNames.archives[t]) {
      return entityNames.archives[t];
    }
    const multiTeam = translateTeamNameExact(t);
    if (multiTeam !== t) return multiTeam;
    return t;
  }

  function translateText(raw) {
    if (!raw || typeof raw !== 'string') return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    const lead = raw.slice(0, raw.indexOf(trimmed));
    const tail = raw.slice(raw.indexOf(trimmed) + trimmed.length);

    if (Object.prototype.hasOwnProperty.call(EXACT_ZH_TO_EN, trimmed)) {
      return lead + EXACT_ZH_TO_EN[trimmed] + tail;
    }

    // 后台已配置英文名的球队与赛事优先直译
    if (Object.prototype.hasOwnProperty.call(entityNames.teams, trimmed) && entityNames.teams[trimmed]) {
      return lead + entityNames.teams[trimmed] + tail;
    }
    if (Object.prototype.hasOwnProperty.call(entityNames.archives, trimmed) && entityNames.archives[trimmed]) {
      return lead + entityNames.archives[trimmed] + tail;
    }

    // 最终名次（第四名、第五名...第11名、第 4 名等）与「第四名 · 殿军」组合
    const rankCombo = trimmed.match(/^第\s*([一二三四五六七八九十百零\d]+)\s*名\s*·\s*(.+)$/);
    if (rankCombo) {
      const n = chineseNumeralToInt(rankCombo[1]);
      if (!Number.isNaN(n) && n > 0) {
        return lead + `${toEnglishOrdinal(n)} · ${translateText(rankCombo[2])}` + tail;
      }
    }
    const rankOnly = trimmed.match(/^第\s*([一二三四五六七八九十百零\d]+)\s*名$/);
    if (rankOnly) {
      const n = chineseNumeralToInt(rankOnly[1]);
      if (!Number.isNaN(n) && n > 0) {
        return lead + toEnglishOrdinal(n) + tail;
      }
    }

    // 实体组合文案（返回按钮、荣誉、所属球队、括号球队、H2H 胜场、裁判多职务）
    const backMatch = trimmed.match(/^← 返回《(.+)》$/);
    if (backMatch) {
      return lead + `← Back to ${translateEntityName(backMatch[1])}` + tail;
    }
    const repTeamMatch = trimmed.match(/^代表 (.+)$/);
    if (repTeamMatch) {
      return lead + `For ${translateEntityName(repTeamMatch[1])}` + tail;
    }
    const collegeTeamMatch = trimmed.match(/^书院队：(.+)$/);
    if (collegeTeamMatch) {
      return lead + `College: ${translateEntityName(collegeTeamMatch[1])}` + tail;
    }
    const hometownTeamMatch = trimmed.match(/^老乡杯队：(.+)$/);
    if (hometownTeamMatch) {
      return lead + `Hometown: ${translateEntityName(hometownTeamMatch[1])}` + tail;
    }
    const h2hWinMatch = trimmed.match(/^(.+?)\s*胜$/);
    if (h2hWinMatch && !/^\d+$/.test(h2hWinMatch[1])) {
      return lead + `${translateEntityName(h2hWinMatch[1])} Wins` + tail;
    }
    const honorArchMatch = trimmed.match(/^(?:(\d{4}-\d{4}学年|\d{4})\s+)?(.+?)\s+(冠军|亚军|季军|金靴奖|FMVP)$/);
    if (honorArchMatch) {
      const yrPart = honorArchMatch[1] ? `${translateText(honorArchMatch[1])} ` : '';
      const archPart = translateEntityName(honorArchMatch[2]);
      const awdPart = EXACT_ZH_TO_EN[honorArchMatch[3]] || honorArchMatch[3];
      return lead + `${yrPart}${archPart} ${awdPart}` + tail;
    }
    const parenTeamMatch = trimmed.match(/^\((.+)\)$/) || trimmed.match(/^（(.+)）$/);
    if (parenTeamMatch) {
      const inner = parenTeamMatch[1].trim();
      const mapped = translateEntityName(inner);
      if (mapped !== inner) return lead + `(${mapped})` + tail;
    }
    if (trimmed.includes('、') && /^(?:主裁判|第一助理裁判|第二助理裁判|助理裁判|第四官员|四官)(?:、(?:主裁判|第一助理裁判|第二助理裁判|助理裁判|第四官员|四官))+$/.test(trimmed)) {
      return lead + trimmed.split('、').map((r) => EXACT_ZH_TO_EN[r] || r).join(', ') + tail;
    }

    let out = trimmed;

    // 常见动态模板转换
    const patterns = [
      [/^([A-Za-z0-9]+)组\s*第\s*(\d+)\s*轮$/, 'Group $1 · Matchday $2'],
      [/^([A-Za-z0-9]+)组\s*补赛$/, 'Group $1 · Rescheduled'],
      [/^第\s*(\d+)\s*轮$/, 'Matchday $1'],
      [/^([A-Za-z0-9]+)组（(\d+) 场）$/, 'Group $1 ($2 Matches)'],
      [/^([A-Za-z0-9]+)组$/, 'Group $1'],
      [/^胜者组\s*1\/8 决赛(?:\s*(\d+))?$/, (_, n) => `Winners R16${n ? ` #${n}` : ''}`],
      [/^胜者组\s*1\/4 决赛(?:\s*(\d+))?$/, (_, n) => `Winners QF${n ? ` #${n}` : ''}`],
      [/^胜者组半决赛(?:\s*(\d+))?$/, (_, n) => `Winners SF${n ? ` #${n}` : ''}`],
      [/^败者组第\s*(\d+)\s*轮(?:\s*(\d+))?$/, (_, r, n) => `Losers R${r}${n ? ` #${n}` : ''}`],
      [/^1\/8 决赛\s*(\d+)$/, 'Round of 16 #$1'],
      [/^1\/4 决赛\s*(\d+)$/, 'Quarter-Final #$1'],
      [/^半决赛\s*(\d+)$/, 'Semi-Final #$1'],
      [/^执裁\s*(\d+)\s*场$/, '$1 Matches'],
      [/^阅读 (\d+)$/, '$1 Views'],
      [/^下载 (\d+) 次$/, '$1 Downloads'],
      [/^含 (\d+) 个附件$/, '$1 Attachments'],
      [/^提取码：(.+)$/, 'Code: $1'],
      [/^(?:📅 )?赛程与赛果（共 (\d+) 场）$/, 'Schedule ($1 Matches)'],
      [/^(?:👥 )?参赛球队（共 (\d+) 支）$/, 'Participating Teams ($1)'],
      [/^(?:👔 )?球队官员（(\d+) 人）$/, 'Team Officials ($1)'],
      [/^(?:👥 )?参赛球员（(\d+) 人）$/, 'Squad Players ($1)'],
      [/^(?:🏆 )?荣誉记录（共 (\d+) 项）$/, 'Honors ($1)'],
      [/^团队荣誉（共 (\d+) 项）$/, 'Team Honors ($1)'],
      [/^个人荣誉（共 (\d+) 项）$/, 'Personal Honors ($1)'],
      [/^(?:👥 )?球队球员与个人数据（(\d+) 人）$/, 'Squad & Player Stats ($1)'],
      [/^(?:👥 )?所属球员（(\d+) 人）$/, 'Squad Players ($1)'],
      [/^(?:⏱️ )?赛中事件时间轴（共 (\d+) 条）$/, 'Match Timeline ($1 Events)'],
      [/^(?:⏱️ )?赛中事件时间轴$/, 'Match Timeline'],
      [/^赛况（共 (\d+) 条）$/, 'Match Events ($1)'],
      [/^出场 (\d+) \/ 首发 (\d+)$/, 'Apps $1 / Starts $2'],
      [/^历史交锋记录（共 (\d+) 场）$/, 'Head-to-Head ($1 Matches)'],
      [/^总进球 (\d+) : (\d+)$/, 'Total Goals $1 : $2'],
      [/^下轮停赛（(\d+) 人）$/, 'Suspended Next Match ($1)'],
      [/^黄牌预警（(\d+) 人）$/, 'Yellow Card Risk ($1)'],
      [/^规则：红牌停赛 1 场 · 累计 (\d+) 黄停赛 1 场$/, 'Rule: Red = 1-Match Ban · $1 Yellows = 1-Match Ban'],
      [/^累计 (\d+) 张黄牌停赛$/, 'Suspended ($1 Yellows)'],
      [/^已累计 (\d+) 黄，再得 1 黄停赛$/, '$1 Yellow(s) · 1 More = Ban'],
      [/^裁判组：(.+)$/, 'Officials: $1'],
      [/^清除日期筛选（(.+)）$/, 'Clear Day ($1)'],
      [/^总进球（含 (\d+) 点球）$/, 'Goals ($1 Pen)'],
      [/^黄牌 \/ 红牌 · 失点 (\d+)$/, 'Y / R · Missed Pen $1'],
      [/^(\d+) 场$/, '$1'],
      [/^(\d+) 人$/, '$1 Players'],
      [/^查看赛中事件时间轴（(\d+) 条记录） →$/, 'Match Timeline ($1 Events) →'],
      [/^(?:📅 )?全部赛程(?:与赛果)?（共 (\d+) 场）$/, 'Full Schedule ($1 Matches)'],
      [/^全部赛程（(\d+)）$/, 'All ($1)'],
      [/^淘汰赛（(\d+)）$/, 'Knockout ($1)'],
      [/^小组赛（(\d+)）$/, 'Group Stage ($1)'],
      [/^(?:🏆 )?淘汰赛（(\d+) 场）$/, 'Knockout Stage ($1 Matches)'],
      [/^(?:📊 )?小组赛（共 (\d+) 场）$/, 'Group Stage ($1 Matches)'],
      [/^(?:📋 )?联赛 \/ 其他比赛（(\d+) 场）$/, 'League / Other ($1 Matches)'],
      [/^(.+) · 历史荣誉$/, '$1 · Honors'],
      [/^📋 历届赛事注册记录$/, '📋 Tournament History'],
      [/^⚡ 赛中事件记录（共 (\d+) 条）$/, '⚡ Match Events ($1)'],
      [/^(?:🥇 )?冠军荣誉（(\d+)）$/, 'Champions ($1)'],
      [/^(?:🥈 )?亚军荣誉（(\d+)）$/, 'Runners-up ($1)'],
      [/^(?:🥉 )?季军荣誉（(\d+)）$/, 'Third Place ($1)'],
      [/^(?:🏅 )?其他荣誉（(\d+)）$/, 'Other Honors ($1)'],
      [/^冠军 (\d+) 次 · 亚军 (\d+) 次 · 季军 (\d+) 次$/, '1st: $1 · 2nd: $2 · 3rd: $3'],
      [/^(\d+)胜 · (\d+) 项荣誉$/, '$1W · $2 Honors'],
      [/^历届参与赛事（(\d+) 届）$/, 'Competitions Officiated ($1)'],
      [/^执裁记录（(\d+) 场）$/, 'Officiated Matches ($1)'],
      [/^已完赛 (\d+) · 待执裁 (\d+)$/, '$1 FT · $2 Upcoming'],
      [/^已完赛 (\d+) 场$/, '$1 Completed'],
      [/^一助 (\d+) · 二助 (\d+)$/, 'AR1 $1 · AR2 $2'],
      [/^相关裁判员（(\d+)）$/, 'Referees ($1)'],
      [/^已展示全部 (\d+) 场执裁记录$/, 'Showing all $1 matches'],
      [/^查看全部 (\d+) 人射手榜 →$/, 'View All $1 Scorers →'],
      [/^查看全部 (\d+) 人助攻榜 →$/, 'View All $1 Assisters →'],
      [/^查看全部 (\d+) 人红黄牌榜 →$/, 'View All $1 Player Cards →'],
      [/^查看全部 (\d+) 支球队红黄牌榜 →$/, 'View All $1 Team Cards →'],
      [/^查看更多（还有 (\d+) 场）$/, 'Show More ($1 left)'],
      [/^已展示全部 (\d+) 场赛程(?:与赛果)?$/, 'Showing all $1 matches'],
      [/^比赛时间：(.+)$/, 'Kickoff: $1'],
      [/^比赛场地：(.+)$/, (_, v) => `Venue: ${EXACT_ZH_TO_EN[v] || v}`],
      [/^备注：(.+)$/, 'Note: $1'],
      [/^点球大战 (\d+) : (\d+)$/, 'Penalties $1 : $2'],
      [/^已展示全部 (\d+) 场比赛$/, 'Showing all $1 matches'],
      [/^查看赛中事件时间轴（(\d+) 条记录）$/, 'Match Timeline ($1 events)'],
      [/^近期赛果 (\d+)$/, 'Results $1'],
      [/^即将开赛 (\d+)$/, 'Upcoming $1'],
      [/^(\d{4})-(\d{4})学年$/, '$1-$2 Season'],
      [/^起止日期：(.+)$/, 'Dates: $1'],
      [/^发布时间：(.+)$/, 'Published: $1'],
      [/^更新时间：(.+)$/, 'Updated: $1'],
      [/^归档人：(.+)$/, 'Archived by: $1'],
      [/^编辑：(.+)$/, 'Author: $1'],
      [/^作者：(.+)$/, 'Author: $1'],
      [/^发布部门：(.+)$/, 'Issued by: $1'],
      [/^发布人：(.+)$/, 'Issued by: $1'],
      [/^浏览次数：(\d+)$/, 'Views: $1'],
      [/^地址：(.+)$/, 'Address: $1'],
      [/^邮箱：(.+)$/, 'Email: $1'],
      [/^成立于 (.+)$/, 'Est. $1'],
      [/^队长：(.+)$/, 'Captain: $1'],
      [/^学号：(.+)$/, 'Student ID: $1'],
      [/^班级：(.+)$/, 'Class: $1'],
      [/^位置：(.+)$/, 'Position: $1'],
      [/^球队官员 (\d+) 人 · 参赛球员 (\d+) 人$/, '$1 Officials · $2 Players'],
      [/^(\d+)胜 (\d+)平 (\d+)负$/, '$1W $2D $3L'],
      [/^进球 \/ 失球（净胜 ([+-]?\d+)）$/, 'GF / GA (GD $1)'],
      [/^(\d+) 球（(\d+)点）$/, '$1G ($2P)'],
      [/^(\d+) 球$/, '$1 Goals'],
      [/^(\d+) 次$/, '$1 Assists'],
      [/^（(\d+)点）$/, ' ($1P)'],
      [/^点球 (\d+) : (\d+)$/, 'Pens $1 : $2'],
      [/^点 (\d+):(\d+)$/, 'P $1:$2'],
      [/^第 (\d+) \/ (\d+) 页（共 (\d+) 条）$/, 'Page $1 / $2 ($3 items)'],
      [/^(?:⚽ )?射手榜（(\d+)）$/, 'Top Scorers ($1)'],
      [/^(?:👟 )?助攻榜（(\d+)）$/, 'Top Assists ($1)'],
      [/^(?:🟨🟥 )?球员红黄牌榜（(\d+)）$/, 'Player Cards ($1)'],
      [/^(?:🛡️ )?球队红黄牌榜（(\d+)）$/, 'Team Cards ($1)'],
      [/^(?:⚽ )?射手榜（共 (\d+) 项）$/, 'Top Scorers ($1)'],
      [/^(?:👟 )?助攻榜（共 (\d+) 项）$/, 'Top Assists ($1)'],
      [/^(?:🟨🟥 )?球员红黄牌榜（共 (\d+) 项）$/, 'Player Cards ($1)'],
      [/^(?:🛡️ )?球队红黄牌榜（共 (\d+) 项）$/, 'Team Cards ($1)'],
      [/^精选影像图集（(?:点击查看大图，共 )?(\d+) 张）$/, 'Photo Gallery ($1 photos)'],
      [/^相关新闻动态（(\d+)）$/, 'News ($1)'],
      [/^相关通知公告（(\d+)）$/, 'Notices ($1)'],
      [/^相关赛事（(\d+)）$/, 'Competitions ($1)'],
      [/^相关球队（(\d+)）$/, 'Teams ($1)'],
      [/^相关球员（(\d+)）$/, 'Players ($1)'],
      [/^相关资料下载（(\d+)）$/, 'Resources ($1)'],
      [/^确认晋级（前 (\d+) 名）$/, 'Qualified (Top $1)'],
      [/^总排名（共 (\d+) 队）$/, 'Overall (of $1)'],
      [/^(\d+) 强$/, 'Top $1'],
      [/^全部书院足球队$/, 'All College Teams'],
      [/^全部老乡杯足球队$/, 'All Hometown Teams'],
      [/^书院足球队 第 (\d+) 名$/, 'College Rank #$1'],
      [/^老乡杯足球队 第 (\d+) 名$/, 'Hometown Rank #$1'],
      [/^(?:📜 )?历史成绩（共 (\d+) 届）$/, 'Competition History ($1)'],
      [/^(?:⚽ )?进球记录（共 (\d+) 球）$/, 'Goal Records ($1 Goals)'],
      [/^⚽ (\d+) 球（(\d+)点）$/, '⚽ $1G ($2P)'],
      [/^⚽ (\d+) 球$/, '⚽ $1 Goals'],
      [/^进 (\d+) 球$/, '$1 Goals'],
      [/^🏆 共 (\d+) 项荣誉$/, '🏆 $1 Honors'],
      [/^书院足球队（共 (\d+) 队）$/, 'College ($1 Teams)'],
      [/^老乡杯足球队（共 (\d+) 队）$/, 'Hometown ($1 Teams)'],
    ];

    for (const [regex, rep] of patterns) {
      if (regex.test(out)) {
        out = out.replace(regex, rep);
        return lead + out + tail;
      }
    }

    // 赛中事件片段轻翻译
    if (/^(进球|打进点球|点球破门|失点|失点球|乌龙|乌龙球|黄牌|红牌|双黄变一红|换上|换下|助攻|半场)$/.test(out)) {
      return lead + (EXACT_ZH_TO_EN[out] || out) + tail;
    }
    if (out.startsWith('（助攻：') && out.endsWith('）')) {
      return lead + `(Assist: ${out.slice(4, -1)})` + tail;
    }
    if (out.startsWith('（造点：') && out.endsWith('）')) {
      return lead + `(Won Pen: ${out.slice(4, -1)})` + tail;
    }
    if (out === '上 ') return 'In ';
    if (out === '/ 下 ') return '/ Out ';
    if (out === '号') return '';

    return raw;
  }

  let currentLang = 'zh';
  let currentTheme = 'light';
  let observer = null;
  let translating = false;
  let origDocTitle = document.title || '西安交通大学学生足球协会官方网站';

  try {
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang === 'en' || savedLang === 'zh') currentLang = savedLang;
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') currentTheme = savedTheme;
  } catch (_) {
    // 隐私模式可能禁用 localStorage
  }

  function applyThemeToDom() {
    document.documentElement.setAttribute('data-theme', currentTheme);
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      const isDark = currentTheme === 'dark';
      const iconSvg = isDark
        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>'
        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
      const label = currentLang === 'en' ? (isDark ? 'Light' : 'Dark') : (isDark ? '日间模式' : '夜间模式');
      btn.innerHTML = `${iconSvg}<span>${label}</span>`;
      btn.setAttribute('title', currentLang === 'en' ? (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') : (isDark ? '切换为日间模式' : '切换为夜间模式'));
    }
  }

  function updateLangButton() {
    const btn = document.getElementById('langToggleBtn');
    if (!btn) return;
    const globeSvg =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>';
    const label = currentLang === 'en' ? '中文' : 'EN';
    btn.innerHTML = `${globeSvg}<span>${label}</span>`;
    btn.setAttribute('title', currentLang === 'en' ? '切换为中文' : 'Switch to English');
  }

  function walkAndTranslate(root, toEnglish) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node = walker.nextNode();
    while (node) {
      const parent = node.parentElement;
      if (
        parent &&
        !parent.closest('.prose, script, style, #themeToggleBtn, #langToggleBtn, .player-name-text')
      ) {
        const isTeamNameNode = Boolean(parent.closest('.team-name-text'));
        if (toEnglish) {
          if (node._zhOrig === undefined) node._zhOrig = node.nodeValue;
          const nextVal = isTeamNameNode ? translateTeamText(node._zhOrig) : translateText(node._zhOrig);
          if (nextVal !== node.nodeValue) node.nodeValue = nextVal;
        } else if (node._zhOrig !== undefined) {
          if (node.nodeValue !== node._zhOrig) node.nodeValue = node._zhOrig;
        }
      }
      node = walker.nextNode();
    }

    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (toEnglish) {
        if (!el.hasAttribute('data-zh-ph')) el.setAttribute('data-zh-ph', el.getAttribute('placeholder') || '');
        const orig = el.getAttribute('data-zh-ph') || '';
        el.setAttribute('placeholder', translateText(orig));
      } else if (el.hasAttribute('data-zh-ph')) {
        el.setAttribute('placeholder', el.getAttribute('data-zh-ph') || '');
      }
    });
  }

  function applyLanguageToDom() {
    document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-CN';
    updateLangButton();
    applyThemeToDom();

    const toEnglish = currentLang === 'en';
    translating = true;
    try {
      const targets = [
        document.querySelector('.top-accent-bar'),
        document.getElementById('mainNavBar'),
        document.getElementById('homeCarouselHost'),
        document.getElementById('appMain'),
        document.querySelector('.site-footer'),
      ];
      targets.forEach((el) => walkAndTranslate(el, toEnglish));
      if (toEnglish) {
        if (document.title && !document.title.includes('XJTU')) {
          origDocTitle = document.title;
        }
        document.title = 'XJTU Student Football Association (XJTUFA)';
      } else if (origDocTitle) {
        document.title = origDocTitle;
      }
    } finally {
      translating = false;
    }
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(() => {
      if (translating || currentLang !== 'en') return;
      translating = true;
      try {
        walkAndTranslate(document.getElementById('homeCarouselHost'), true);
        walkAndTranslate(document.getElementById('appMain'), true);
        walkAndTranslate(document.querySelector('.site-footer'), true);
      } finally {
        translating = false;
      }
    });
    const opts = { childList: true, subtree: true, characterData: true };
    const main = document.getElementById('appMain');
    const carousel = document.getElementById('homeCarouselHost');
    const footer = document.querySelector('.site-footer');
    if (main) observer.observe(main, opts);
    if (carousel) observer.observe(carousel, opts);
    if (footer) observer.observe(footer, opts);
  }

  function init(onLangChanged) {
    applyThemeToDom();
    updateLangButton();
    startObserver();

    const themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
        try {
          localStorage.setItem(THEME_KEY, currentTheme);
        } catch (_) {
          // 忽略
        }
        applyThemeToDom();
      });
    }

    const langBtn = document.getElementById('langToggleBtn');
    if (langBtn) {
      langBtn.addEventListener('click', () => {
        currentLang = currentLang === 'en' ? 'zh' : 'en';
        try {
          localStorage.setItem(LANG_KEY, currentLang);
        } catch (_) {
          // 忽略
        }
        applyLanguageToDom();
        if (typeof onLangChanged === 'function') onLangChanged(currentLang);
      });
    }

    if (currentLang === 'en') {
      applyLanguageToDom();
    }
  }

  // 页面加载初期立即应用夜间模式避免白屏闪烁
  applyThemeToDom();

  global.SiteI18n = {
    init,
    setEntityNames,
    applyLanguageToDom,
    applyThemeToDom,
    getLang: () => currentLang,
    getTheme: () => currentTheme,
    t: (zh) => (currentLang === 'en' ? translateText(zh) : zh),
  };
})(window);
