const db = require('../db/database');

function safeJsonParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

const EVENT_TYPE_LABELS = {
  goal: '进球',
  penalty_goal: '点球破门',
  own_goal: '乌龙球',
  penalty_miss: '失点球',
  assist: '助攻',
  yellow_card: '黄牌',
  red_card: '红牌',
  substitution: '换人',
};

function formatMinuteLabel(minute, extraMinute) {
  const m = Number(minute || 0);
  const ex = Number(extraMinute || 0);
  if (ex > 0) return `${m}+${ex}'`;
  return `${m}'`;
}

function getTeamOutcome(goalsFor, goalsAgainst, penFor, penAgainst) {
  if (goalsFor > goalsAgainst) return 'win';
  if (goalsFor < goalsAgainst) return 'loss';
  if (penFor !== null && penFor !== undefined && penAgainst !== null && penAgainst !== undefined) {
    const pf = Number(penFor);
    const pa = Number(penAgainst);
    if (!Number.isNaN(pf) && !Number.isNaN(pa) && pf !== pa) {
      return pf > pa ? 'win' : 'loss';
    }
  }
  return 'draw';
}

function isKnockoutMatch(m) {
  const stage = String(m.stage || '').trim();
  if (stage === '淘汰赛') return true;
  if (stage === '小组赛' || stage === '联赛') return false;
  const rn = String(m.round_name || '');
  return /(淘汰|决赛|半决|1\/[248]|季军|三四名|附加赛|排位)/.test(rn);
}

function normalizeMatchTimeSortKey(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  const dMatch = str.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!dMatch) return str;
  const datePart = `${dMatch[1]}-${dMatch[2].padStart(2, '0')}-${dMatch[3].padStart(2, '0')}`;
  const tMatch = str.match(/(\d{1,2}):(\d{2})/);
  const timePart = tMatch ? `${tMatch[1].padStart(2, '0')}:${tMatch[2]}` : '00:00';
  return `${datePart} ${timePart}`;
}

// 首页赛程滚动栏：默认定位于最近一场已完赛，可向前看 4 场已完赛、向后看 4 场未开始
function getHomeMatchTickerData() {
  const rows = db.all(
    `SELECT m.id, m.archive_id, m.stage, m.round_name, m.match_time, m.venue,
            m.home_team_id, m.away_team_id, m.home_score, m.away_score,
            m.home_penalty_score, m.away_penalty_score, m.status,
            ht.name AS home_team_name, ht.logo_url AS home_team_logo,
            at.name AS away_team_name, at.logo_url AS away_team_logo,
            a.title AS archive_title
     FROM matches m
     LEFT JOIN teams ht ON ht.id = m.home_team_id
     LEFT JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN archives a ON a.id = m.archive_id`
  );
  if (!rows.length) {
    return { items: [], defaultIndex: 0, completedCount: 0, scheduledCount: 0 };
  }

  const formatted = rows.map((r) => ({
    id: Number(r.id),
    archive_id: Number(r.archive_id),
    archive_title: r.archive_title || '',
    stage: r.stage || '',
    round_name: r.round_name || '',
    match_time: r.match_time || '',
    sort_key: normalizeMatchTimeSortKey(r.match_time),
    venue: r.venue || '',
    home_team_id: Number(r.home_team_id),
    home_team_name: r.home_team_name || '主队',
    home_team_logo: r.home_team_logo || '',
    away_team_id: Number(r.away_team_id),
    away_team_name: r.away_team_name || '客队',
    away_team_logo: r.away_team_logo || '',
    home_score: r.home_score !== null && r.home_score !== undefined ? Number(r.home_score) : null,
    away_score: r.away_score !== null && r.away_score !== undefined ? Number(r.away_score) : null,
    home_penalty_score:
      r.home_penalty_score !== null && r.home_penalty_score !== undefined ? Number(r.home_penalty_score) : null,
    away_penalty_score:
      r.away_penalty_score !== null && r.away_penalty_score !== undefined ? Number(r.away_penalty_score) : null,
    status: r.status,
  }));

  // 已完赛：取时间最近的 5 场（最近 1 场 + 向前 4 场），按时间正序排布使最近完赛位于最右侧锚点
  const completedLatest5 = formatted
    .filter((m) => m.status === 'completed')
    .sort((a, b) => {
      if (a.sort_key && b.sort_key && a.sort_key !== b.sort_key) return b.sort_key.localeCompare(a.sort_key);
      if (a.sort_key && !b.sort_key) return -1;
      if (!a.sort_key && b.sort_key) return 1;
      return b.id - a.id;
    })
    .slice(0, 5)
    .reverse();

  // 未开始：取接下来时间最近的 4 场，按时间正序排布紧接在最近完赛之后
  const upcomingNext4 = formatted
    .filter((m) => m.status !== 'completed')
    .sort((a, b) => {
      if (a.sort_key && b.sort_key && a.sort_key !== b.sort_key) return a.sort_key.localeCompare(b.sort_key);
      if (a.sort_key && !b.sort_key) return -1;
      if (!a.sort_key && b.sort_key) return 1;
      return a.id - b.id;
    })
    .slice(0, 4);

  const items = [...completedLatest5, ...upcomingNext4].map(({ sort_key, ...rest }) => rest);
  const defaultIndex = completedLatest5.length > 0 ? completedLatest5.length - 1 : 0;

  return {
    items,
    defaultIndex,
    completedCount: completedLatest5.length,
    scheduledCount: upcomingNext4.length,
  };
}

function getAllTeamStatsMap() {
  const teams = db.all('SELECT id, name, category, logo_url, base_honors, honors_json FROM teams');
  const map = new Map();

  for (const t of teams) {
    const id = Number(t.id);
    const manualHonorsList = safeJsonParse(t.honors_json || '[]', []);
    map.set(id, {
      id,
      name: t.name || '',
      category: t.category || '书院足球队',
      logo_url: t.logo_url || '',
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goals_for: 0,
      goals_against: 0,
      goal_diff: 0,
      points: 0,
      win_rate: 0,
      yellow_cards: 0,
      red_cards: 0,
      base_honors: Number(t.base_honors || 0),
      manual_honors_list: Array.isArray(manualHonorsList) ? manualHonorsList : [],
      auto_honors_list: [],
      honors_count: 0,
      players_count: 0,
      ranking_points: 0,
      overall_rank: 0,
      category_rank: 0,
      total_teams_count: teams.length,
    });
  }

  // 统计已完成比赛的胜平负与进失球
  const completedMatches = db.all(
    `SELECT home_team_id, away_team_id, home_score, away_score, home_penalty_score, away_penalty_score
     FROM matches WHERE status = 'completed'`
  );

  for (const m of completedMatches) {
    const hId = Number(m.home_team_id);
    const aId = Number(m.away_team_id);
    const hs = Number(m.home_score || 0);
    const as = Number(m.away_score || 0);

    const homeStats = map.get(hId);
    if (homeStats) {
      homeStats.played += 1;
      homeStats.goals_for += hs;
      homeStats.goals_against += as;
      const res = getTeamOutcome(hs, as, m.home_penalty_score, m.away_penalty_score);
      if (res === 'win') {
        homeStats.wins += 1;
        homeStats.points += 3;
      } else if (res === 'draw') {
        homeStats.draws += 1;
        homeStats.points += 1;
      } else {
        homeStats.losses += 1;
      }
    }

    const awayStats = map.get(aId);
    if (awayStats) {
      awayStats.played += 1;
      awayStats.goals_for += as;
      awayStats.goals_against += hs;
      const res = getTeamOutcome(as, hs, m.away_penalty_score, m.home_penalty_score);
      if (res === 'win') {
        awayStats.wins += 1;
        awayStats.points += 3;
      } else if (res === 'draw') {
        awayStats.draws += 1;
        awayStats.points += 1;
      } else {
        awayStats.losses += 1;
      }
    }
  }

  // 统计各队累计红黄牌
  const cardEvents = db.all(
    `SELECT e.team_id, e.event_type
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     WHERE m.status = 'completed' AND e.event_type IN ('yellow_card', 'red_card')`
  );
  for (const ev of cardEvents) {
    const st = map.get(Number(ev.team_id));
    if (!st) continue;
    if (ev.event_type === 'yellow_card') st.yellow_cards += 1;
    else if (ev.event_type === 'red_card') st.red_cards += 1;
  }

  // 统计绑定赛事冠亚季军荣誉
  const podiumArchives = db.all(
    `SELECT id, title, academic_year, event_date, champion_team_id, runner_up_team_id, third_place_team_id
     FROM archives
     WHERE champion_team_id IS NOT NULL OR runner_up_team_id IS NOT NULL OR third_place_team_id IS NOT NULL
     ORDER BY academic_year DESC, event_date DESC`
  );
  for (const a of podiumArchives) {
    const yr = a.academic_year || (a.event_date || '').slice(0, 4);
    const pushHonor = (tid, rank) => {
      if (!tid) return;
      const st = map.get(Number(tid));
      if (st) {
        st.auto_honors_list.push({
          archive_id: Number(a.id),
          title: `${a.title} ${rank}`,
          year: yr,
          rank,
        });
      }
    };
    pushHonor(a.champion_team_id, '冠军');
    pushHonor(a.runner_up_team_id, '亚军');
    pushHonor(a.third_place_team_id, '季军');
  }

  // 统计各队球员数（合并球员档案主归属与赛事名单绑定）
  const teamPlayerSets = new Map();
  const addTeamPlayer = (tid, pid) => {
    if (!tid || !pid) return;
    if (!teamPlayerSets.has(tid)) teamPlayerSets.set(tid, new Set());
    teamPlayerSets.get(tid).add(pid);
  };
  for (const p of db.all('SELECT id, college_team_id, hometown_team_id FROM players')) {
    if (p.college_team_id) addTeamPlayer(Number(p.college_team_id), Number(p.id));
    if (p.hometown_team_id) addTeamPlayer(Number(p.hometown_team_id), Number(p.id));
  }
  for (const r of db.all('SELECT DISTINCT team_id, player_id FROM archive_rosters')) {
    addTeamPlayer(Number(r.team_id), Number(r.player_id));
  }

  for (const [tid, st] of map.entries()) {
    st.goal_diff = st.goals_for - st.goals_against;
    st.win_rate = st.played > 0 ? Math.round((st.wins / st.played) * 100) : 0;
    st.honors_count = st.base_honors + st.manual_honors_list.length + st.auto_honors_list.length;
    st.players_count = teamPlayerSets.has(tid) ? teamPlayerSets.get(tid).size : 0;
  }

  // 计算球队实力积分（按参加过的赛事排名决定，并按同系列赛事届数 0.75^k 几何衰减，最低保留 0.15）
  const allArchives = db.all(
    `SELECT id, title, event_type, academic_year, event_date,
            champion_team_id, runner_up_team_id, third_place_team_id
     FROM archives
     ORDER BY academic_year DESC, event_date DESC, id DESC`
  );
  const allArchiveTeams = db.all('SELECT archive_id, team_id FROM archive_teams');
  const enrolledByArch = new Map();
  for (const row of allArchiveTeams) {
    const aid = Number(row.archive_id);
    if (!enrolledByArch.has(aid)) enrolledByArch.set(aid, new Set());
    enrolledByArch.get(aid).add(Number(row.team_id));
  }
  const allCompletedByArch = new Map();
  for (const m of db.all(
    `SELECT archive_id, stage, round_name, home_team_id, away_team_id, home_score, away_score, home_penalty_score, away_penalty_score
     FROM matches WHERE status = 'completed'`
  )) {
    const aid = Number(m.archive_id);
    if (!allCompletedByArch.has(aid)) allCompletedByArch.set(aid, []);
    allCompletedByArch.get(aid).push(m);
  }

  const editionCounterByType = new Map();
  for (const arch of allArchives) {
    const aid = Number(arch.id);
    const aMatches = allCompletedByArch.get(aid) || [];
    const participants = new Set(enrolledByArch.get(aid) || []);
    if (arch.champion_team_id) participants.add(Number(arch.champion_team_id));
    if (arch.runner_up_team_id) participants.add(Number(arch.runner_up_team_id));
    if (arch.third_place_team_id) participants.add(Number(arch.third_place_team_id));
    for (const m of aMatches) {
      participants.add(Number(m.home_team_id));
      participants.add(Number(m.away_team_id));
    }
    if (participants.size === 0) continue;

    const seriesKey = String(arch.event_type || '其他赛事').trim();
    const editionIdx = editionCounterByType.get(seriesKey) || 0;
    editionCounterByType.set(seriesKey, editionIdx + 1);
    const decay = Math.max(0.15, Math.pow(0.75, editionIdx));

    // 统计每支球队在本届赛事的表现与最深淘汰赛轮次
    const perfMap = new Map();
    const ensurePerf = (tid) => {
      if (!perfMap.has(tid)) perfMap.set(tid, { played: 0, wins: 0, draws: 0, gd: 0, bestKo: 0 });
      return perfMap.get(tid);
    };
    const detectKoTier = (m) => {
      if (!isKnockoutMatch(m)) return 0;
      const rn = String(m.round_name || '');
      if (/(季军|三四名|半决|四强|1\/2)/.test(rn)) return 44;
      if (/(八强|1\/4|四分之一)/.test(rn)) return 32;
      return 22;
    };

    for (const m of aMatches) {
      const hId = Number(m.home_team_id);
      const aId = Number(m.away_team_id);
      const hs = Number(m.home_score || 0);
      const as = Number(m.away_score || 0);
      const koTier = detectKoTier(m);
      const hp = ensurePerf(hId);
      const ap = ensurePerf(aId);
      hp.played += 1;
      ap.played += 1;
      hp.gd += hs - as;
      ap.gd += as - hs;
      if (koTier > hp.bestKo) hp.bestKo = koTier;
      if (koTier > ap.bestKo) ap.bestKo = koTier;

      const res = getTeamOutcome(hs, as, m.home_penalty_score, m.away_penalty_score);
      if (res === 'win') hp.wins += 1;
      else if (res === 'loss') ap.wins += 1;
      else {
        hp.draws += 1;
        ap.draws += 1;
      }
    }

    for (const tid of participants) {
      const teamStat = map.get(tid);
      if (!teamStat) continue;

      let basePts = 0;
      if (Number(arch.champion_team_id) === tid) basePts = 100;
      else if (Number(arch.runner_up_team_id) === tid) basePts = 75;
      else if (Number(arch.third_place_team_id) === tid) basePts = 58;
      else {
        const pf = perfMap.get(tid);
        if (pf && pf.bestKo > 0) {
          basePts = pf.bestKo;
        } else if (pf && pf.played > 0) {
          const ptsRatio = (pf.wins * 3 + pf.draws) / (pf.played * 3);
          const gdAdj = Math.max(-3, Math.min(4, pf.gd * 0.6));
          basePts = Math.max(8, 10 + ptsRatio * 18 + gdAdj);
        } else {
          basePts = 10;
        }
      }

      const pf = perfMap.get(tid);
      const matchBonus = pf ? Math.min(12, pf.wins * 2 + pf.draws * 0.5) : 0;
      teamStat.ranking_points += (basePts + matchBonus) * decay;
    }
  }

  for (const st of map.values()) {
    st.ranking_points = Math.round(st.ranking_points * 10) / 10;
  }

  // 计算全站总排名与分类排名
  const rankedAll = Array.from(map.values()).sort(
    (a, b) =>
      b.ranking_points - a.ranking_points ||
      b.wins - a.wins ||
      b.goal_diff - a.goal_diff ||
      b.honors_count - a.honors_count ||
      a.id - b.id
  );
  const catCounters = new Map();
  rankedAll.forEach((st, idx) => {
    st.overall_rank = idx + 1;
    const cNext = (catCounters.get(st.category) || 0) + 1;
    catCounters.set(st.category, cNext);
    st.category_rank = cNext;
  });

  return map;
}

function getTeamRankingsList(category = '全部') {
  const statsMap = getAllTeamStatsMap();
  return Array.from(statsMap.values())
    .filter((st) => !category || category === '全部' || st.category === category)
    .sort((a, b) => a.overall_rank - b.overall_rank)
    .map((st) => ({
      id: st.id,
      name: st.name,
      category: st.category,
      logo_url: st.logo_url,
      ranking_points: st.ranking_points,
      overall_rank: st.overall_rank,
      category_rank: st.category_rank,
      honors_count: st.honors_count,
      played: st.played,
      wins: st.wins,
      win_rate: st.win_rate,
    }));
}

function getAllPlayerStatsMap() {
  const players = db.all('SELECT id, base_goals, base_assists, base_honors, honors_json FROM players');
  const map = new Map();

  for (const p of players) {
    const id = Number(p.id);
    const manualHonorsList = safeJsonParse(p.honors_json || '[]', []);
    map.set(id, {
      base_goals: Number(p.base_goals || 0),
      base_assists: Number(p.base_assists || 0),
      base_honors: Number(p.base_honors || 0),
      match_goals: 0,
      goals: Number(p.base_goals || 0),
      penalty_goals: 0,
      penalty_misses: 0,
      own_goals: 0,
      match_assists: 0,
      assists: Number(p.base_assists || 0),
      yellow_cards: 0,
      red_cards: 0,
      tournaments_count: 0,
      manual_honors_list: Array.isArray(manualHonorsList) ? manualHonorsList : [],
      auto_honors_list: [],
      honors_count: 0,
    });
  }

  // 仅统计已完赛场次的赛中事件
  const events = db.all(
    `SELECT e.event_type, e.player_id, e.related_player_id
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     WHERE m.status = 'completed'`
  );

  for (const ev of events) {
    const pId = ev.player_id ? Number(ev.player_id) : null;
    const relId = ev.related_player_id ? Number(ev.related_player_id) : null;
    const pStat = pId ? map.get(pId) : null;
    const relStat = relId ? map.get(relId) : null;

    if (ev.event_type === 'goal') {
      if (pStat) pStat.match_goals += 1;
      if (relStat) relStat.match_assists += 1;
    } else if (ev.event_type === 'penalty_goal') {
      if (pStat) {
        pStat.match_goals += 1;
        pStat.penalty_goals += 1;
      }
      if (relStat) relStat.match_assists += 1;
    } else if (ev.event_type === 'penalty_miss') {
      if (pStat) pStat.penalty_misses += 1;
    } else if (ev.event_type === 'own_goal') {
      if (pStat) pStat.own_goals += 1;
    } else if (ev.event_type === 'assist') {
      if (pStat) pStat.match_assists += 1;
    } else if (ev.event_type === 'yellow_card') {
      if (pStat) pStat.yellow_cards += 1;
    } else if (ev.event_type === 'red_card') {
      if (pStat) pStat.red_cards += 1;
    }
  }

  // 统计参赛赛事数
  const rosterArchiveCounts = db.all(
    `SELECT player_id, COUNT(DISTINCT archive_id) AS cnt FROM archive_rosters GROUP BY player_id`
  );
  for (const row of rosterArchiveCounts) {
    const st = map.get(Number(row.player_id));
    if (st) st.tournaments_count = Number(row.cnt || 0);
  }

  // 1) 团队赛事荣誉绑定：球员在某届赛事注册名单中代表的球队取得冠/亚/季军，自动记入该球员荣誉
  const playerPodiumRows = db.all(
    `SELECT DISTINCT r.player_id, r.team_id, a.id AS archive_id, a.title, a.academic_year, a.event_date,
            a.champion_team_id, a.runner_up_team_id, a.third_place_team_id, t.name AS team_name
     FROM archive_rosters r
     INNER JOIN archives a ON a.id = r.archive_id
     LEFT JOIN teams t ON t.id = r.team_id
     WHERE r.team_id = a.champion_team_id OR r.team_id = a.runner_up_team_id OR r.team_id = a.third_place_team_id
     ORDER BY a.academic_year DESC, a.event_date DESC`
  );
  for (const row of playerPodiumRows) {
    const st = map.get(Number(row.player_id));
    if (!st) continue;
    const tid = Number(row.team_id);
    const yr = row.academic_year || (row.event_date || '').slice(0, 4);
    let rank = '';
    if (Number(row.champion_team_id) === tid) rank = '冠军';
    else if (Number(row.runner_up_team_id) === tid) rank = '亚军';
    else if (Number(row.third_place_team_id) === tid) rank = '季军';
    if (rank) {
      st.auto_honors_list.push({
        archive_id: Number(row.archive_id),
        kind: 'team',
        title: `${row.title} ${rank}${row.team_name ? `（${row.team_name}）` : ''}`,
        year: yr,
      });
    }
  }

  // 2) 个人赛事荣誉绑定：金靴奖 & FMVP
  const personalAwardArchives = db.all(
    `SELECT id, title, academic_year, event_date, golden_boot_player_id, fmvp_player_id
     FROM archives
     WHERE golden_boot_player_id IS NOT NULL OR fmvp_player_id IS NOT NULL
     ORDER BY academic_year DESC, event_date DESC`
  );
  for (const a of personalAwardArchives) {
    const yr = a.academic_year || (a.event_date || '').slice(0, 4);
    if (a.golden_boot_player_id) {
      const st = map.get(Number(a.golden_boot_player_id));
      if (st) {
        st.auto_honors_list.push({
          archive_id: Number(a.id),
          kind: 'personal',
          title: `${a.title} 金靴奖`,
          year: yr,
        });
      }
    }
    if (a.fmvp_player_id) {
      const st = map.get(Number(a.fmvp_player_id));
      if (st) {
        st.auto_honors_list.push({
          archive_id: Number(a.id),
          kind: 'personal',
          title: `${a.title} FMVP`,
          year: yr,
        });
      }
    }
  }

  for (const st of map.values()) {
    st.goals = st.base_goals + st.match_goals;
    st.assists = st.base_assists + st.match_assists;
    st.honors_count = st.base_honors + st.manual_honors_list.length + st.auto_honors_list.length;
  }

  return map;
}

function enrichMatchEvents(matchIds) {
  const map = new Map();
  if (!Array.isArray(matchIds) || !matchIds.length) return map;

  const placeholders = matchIds.map(() => '?').join(',');
  const rows = db.all(
    `SELECT e.*,
            p.name AS player_name,
            COALESCE(NULLIF(ar1.jersey_number, ''), p.jersey_number, '') AS player_jersey,
            rp.name AS related_player_name,
            COALESCE(NULLIF(ar2.jersey_number, ''), rp.jersey_number, '') AS related_player_jersey,
            t.name AS team_name
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     LEFT JOIN players p ON p.id = e.player_id
     LEFT JOIN players rp ON rp.id = e.related_player_id
     LEFT JOIN archive_rosters ar1 ON ar1.archive_id = m.archive_id AND ar1.team_id = e.team_id AND ar1.player_id = e.player_id
     LEFT JOIN archive_rosters ar2 ON ar2.archive_id = m.archive_id AND ar2.team_id = e.team_id AND ar2.player_id = e.related_player_id
     LEFT JOIN teams t ON t.id = e.team_id
     WHERE e.match_id IN (${placeholders})
     ORDER BY e.minute ASC, e.extra_minute ASC, e.id ASC`,
    matchIds
  );

  for (const r of rows) {
    const mid = Number(r.match_id);
    if (!map.has(mid)) map.set(mid, []);
    map.get(mid).push({
      id: Number(r.id),
      match_id: mid,
      team_id: Number(r.team_id),
      team_name: r.team_name || '',
      minute: Number(r.minute || 0),
      extra_minute: Number(r.extra_minute || 0),
      minute_label: formatMinuteLabel(r.minute, r.extra_minute),
      event_type: r.event_type,
      event_label: EVENT_TYPE_LABELS[r.event_type] || r.event_type,
      player_id: r.player_id ? Number(r.player_id) : null,
      player_name: r.player_name || '',
      player_jersey: r.player_jersey || '',
      related_player_id: r.related_player_id ? Number(r.related_player_id) : null,
      related_player_name: r.related_player_name || '',
      related_player_jersey: r.related_player_jersey || '',
      note: r.note || '',
    });
  }
  return map;
}

function enrichMatchesList(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const teamRows = db.all('SELECT id, name, logo_url, category FROM teams');
  const teamMap = new Map(teamRows.map((t) => [Number(t.id), t]));
  const archRows = db.all('SELECT id, title, academic_year FROM archives');
  const archMap = new Map(archRows.map((a) => [Number(a.id), a]));

  const matchIds = rows.map((r) => Number(r.id));
  const eventsByMatch = enrichMatchEvents(matchIds);

  return rows.map((m) => {
    const mid = Number(m.id);
    const home = teamMap.get(Number(m.home_team_id)) || null;
    const away = teamMap.get(Number(m.away_team_id)) || null;
    const arch = archMap.get(Number(m.archive_id)) || null;
    return {
      id: mid,
      archive_id: Number(m.archive_id),
      archive_title: arch ? arch.title : '',
      academic_year: arch ? arch.academic_year : '',
      stage: m.stage || '',
      round_name: m.round_name || '',
      match_time: m.match_time || '',
      venue: m.venue || '',
      home_team_id: Number(m.home_team_id),
      home_team_name: home ? home.name : '待定球队',
      home_team_logo: home ? home.logo_url : '',
      away_team_id: Number(m.away_team_id),
      away_team_name: away ? away.name : '待定球队',
      away_team_logo: away ? away.logo_url : '',
      home_score: m.home_score !== null && m.home_score !== undefined ? Number(m.home_score) : null,
      away_score: m.away_score !== null && m.away_score !== undefined ? Number(m.away_score) : null,
      home_penalty_score:
        m.home_penalty_score !== null && m.home_penalty_score !== undefined ? Number(m.home_penalty_score) : null,
      away_penalty_score:
        m.away_penalty_score !== null && m.away_penalty_score !== undefined ? Number(m.away_penalty_score) : null,
      status: m.status,
      notes: m.notes || '',
      sort_order: Number(m.sort_order || 0),
      events: eventsByMatch.get(mid) || [],
    };
  });
}

function getTeamDetail(teamId) {
  const row = db.get('SELECT * FROM teams WHERE id = ?', [teamId]);
  if (!row) return null;

  const teamStatsMap = getAllTeamStatsMap();
  const playerStatsMap = getAllPlayerStatsMap();
  const st = teamStatsMap.get(Number(row.id)) || {
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goals_for: 0,
    goals_against: 0,
    goal_diff: 0,
    points: 0,
    win_rate: 0,
    yellow_cards: 0,
    red_cards: 0,
    base_honors: Number(row.base_honors || 0),
    manual_honors_list: [],
    auto_honors_list: [],
    honors_count: Number(row.base_honors || 0),
    players_count: 0,
    ranking_points: 0,
    overall_rank: 0,
    category_rank: 0,
    total_teams_count: teamStatsMap.size,
  };

  const matchRows = db.all(
    `SELECT * FROM matches
     WHERE home_team_id = ? OR away_team_id = ?
     ORDER BY CASE status WHEN 'completed' THEN 0 ELSE 1 END, match_time DESC, id DESC
     LIMIT 20`,
    [teamId, teamId]
  );
  const recentMatches = enrichMatchesList(matchRows).map((m) => {
    const isHome = m.home_team_id === Number(row.id);
    let outcome = 'scheduled';
    if (m.status === 'completed' && m.home_score !== null && m.away_score !== null) {
      outcome = isHome
        ? getTeamOutcome(m.home_score, m.away_score, m.home_penalty_score, m.away_penalty_score)
        : getTeamOutcome(m.away_score, m.home_score, m.away_penalty_score, m.home_penalty_score);
    }
    return { ...m, outcome };
  });

  const playerRows = db.all(
    `SELECT DISTINCT p.*
     FROM players p
     LEFT JOIN archive_rosters r ON r.player_id = p.id
     WHERE p.college_team_id = ? OR p.hometown_team_id = ? OR r.team_id = ?
     ORDER BY CASE p.career_status WHEN '现役' THEN 0 ELSE 1 END, CAST(p.jersey_number AS INTEGER) ASC, p.name ASC`,
    [teamId, teamId, teamId]
  );

  const players = playerRows.map((p) => {
    const ps = playerStatsMap.get(Number(p.id)) || { goals: 0, assists: 0, honors_count: 0, yellow_cards: 0, red_cards: 0 };
    return {
      id: Number(p.id),
      name: p.name,
      student_id: p.student_id,
      class_name: p.class_name,
      photo_url: p.photo_url,
      position: p.position,
      jersey_number: p.jersey_number,
      career_status: p.career_status || '现役',
      goals: ps.goals,
      assists: ps.assists,
      honors_count: ps.honors_count,
      yellow_cards: ps.yellow_cards,
      red_cards: ps.red_cards,
    };
  });

  const tournaments = db.all(
    `SELECT DISTINCT a.id, a.title, a.academic_year, a.event_date, a.end_date, a.champion_team_id
     FROM archives a
     LEFT JOIN archive_teams at ON at.archive_id = a.id
     LEFT JOIN matches m ON m.archive_id = a.id
     WHERE at.team_id = ? OR m.home_team_id = ? OR m.away_team_id = ?
        OR a.champion_team_id = ? OR a.runner_up_team_id = ? OR a.third_place_team_id = ?
     ORDER BY a.academic_year DESC, a.event_date DESC`,
    [teamId, teamId, teamId, teamId, teamId, teamId]
  );

  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    logo_url: row.logo_url,
    founded_year: row.founded_year,
    captain_name: row.captain_name,
    intro: row.intro,
    base_honors: Number(row.base_honors || 0),
    honors_list: st.manual_honors_list,
    auto_honors_list: st.auto_honors_list,
    stats: {
      played: st.played,
      wins: st.wins,
      draws: st.draws,
      losses: st.losses,
      goals_for: st.goals_for,
      goals_against: st.goals_against,
      goal_diff: st.goal_diff,
      points: st.points,
      win_rate: st.win_rate,
      yellow_cards: st.yellow_cards,
      red_cards: st.red_cards,
      honors_count: st.honors_count,
      players_count: players.length,
      ranking_points: st.ranking_points || 0,
      overall_rank: st.overall_rank || 0,
      category_rank: st.category_rank || 0,
      total_teams_count: st.total_teams_count || teamStatsMap.size,
    },
    recent_matches: recentMatches,
    players,
    tournaments: tournaments.map((t) => ({
      id: Number(t.id),
      title: t.title,
      academic_year: t.academic_year,
      event_date: t.event_date,
      end_date: t.end_date || '',
      is_champion: Number(t.champion_team_id) === Number(row.id),
    })),
  };
}

function getPlayerDetail(playerId) {
  const row = db.get('SELECT * FROM players WHERE id = ?', [playerId]);
  if (!row) return null;

  const playerStatsMap = getAllPlayerStatsMap();
  const ps = playerStatsMap.get(Number(row.id)) || {
    base_goals: 0,
    base_assists: 0,
    base_honors: 0,
    match_goals: 0,
    goals: 0,
    penalty_goals: 0,
    penalty_misses: 0,
    own_goals: 0,
    match_assists: 0,
    assists: 0,
    yellow_cards: 0,
    red_cards: 0,
    tournaments_count: 0,
    manual_honors_list: [],
    auto_honors_list: [],
    honors_count: 0,
  };

  const collegeTeam = row.college_team_id
    ? db.get('SELECT id, name, logo_url, category FROM teams WHERE id = ?', [row.college_team_id])
    : null;
  const hometownTeam = row.hometown_team_id
    ? db.get('SELECT id, name, logo_url, category FROM teams WHERE id = ?', [row.hometown_team_id])
    : null;

  const eventRows = db.all(
    `SELECT e.*, m.archive_id, m.round_name, m.match_time, m.home_team_id, m.away_team_id,
            m.home_score, m.away_score, m.status,
            a.title AS archive_title, a.academic_year,
            ht.name AS home_team_name, at.name AS away_team_name,
            t.name AS team_name,
            p.name AS player_name, rp.name AS related_player_name
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     LEFT JOIN archives a ON a.id = m.archive_id
     LEFT JOIN teams ht ON ht.id = m.home_team_id
     LEFT JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN teams t ON t.id = e.team_id
     LEFT JOIN players p ON p.id = e.player_id
     LEFT JOIN players rp ON rp.id = e.related_player_id
     WHERE (e.player_id = ? OR e.related_player_id = ?) AND m.status = 'completed'
     ORDER BY m.match_time DESC, e.id DESC
     LIMIT 60`,
    [playerId, playerId]
  );

  const matchEvents = eventRows.map((ev) => {
    const isPrimary = Number(ev.player_id) === Number(row.id);
    let roleDesc = EVENT_TYPE_LABELS[ev.event_type] || ev.event_type;
    if (!isPrimary && (ev.event_type === 'goal' || ev.event_type === 'penalty_goal')) {
      roleDesc = `助攻（${ev.player_name || '队友'}进球）`;
    } else if (ev.event_type === 'substitution') {
      roleDesc = isPrimary
        ? `替补上场（换下 ${ev.related_player_name || '队友'}）`
        : `被换下场（换上 ${ev.player_name || '队友'}）`;
    } else if (isPrimary && ev.event_type === 'goal' && ev.related_player_name) {
      roleDesc = `进球（${ev.related_player_name}助攻）`;
    }
    return {
      id: Number(ev.id),
      match_id: Number(ev.match_id),
      archive_id: Number(ev.archive_id),
      archive_title: ev.archive_title || '',
      academic_year: ev.academic_year || '',
      round_name: ev.round_name || '',
      match_time: ev.match_time || '',
      home_team_name: ev.home_team_name || '',
      away_team_name: ev.away_team_name || '',
      home_score: ev.home_score,
      away_score: ev.away_score,
      team_name: ev.team_name || '',
      minute_label: formatMinuteLabel(ev.minute, ev.extra_minute),
      event_type: ev.event_type,
      role_desc: roleDesc,
      note: ev.note || '',
    };
  });

  const rosters = db.all(
    `SELECT r.archive_id, r.team_id, r.jersey_number, r.position,
            a.title AS archive_title, a.academic_year, a.event_date, a.end_date,
            t.name AS team_name, t.logo_url AS team_logo
     FROM archive_rosters r
     INNER JOIN archives a ON a.id = r.archive_id
     LEFT JOIN teams t ON t.id = r.team_id
     WHERE r.player_id = ?
     ORDER BY a.academic_year DESC, a.event_date DESC`,
    [playerId]
  );

  return {
    id: Number(row.id),
    name: row.name,
    student_id: row.student_id,
    class_name: row.class_name,
    photo_url: row.photo_url,
    position: row.position,
    jersey_number: row.jersey_number,
    career_status: row.career_status || '现役',
    bio: row.bio,
    college_team: collegeTeam
      ? { id: Number(collegeTeam.id), name: collegeTeam.name, logo_url: collegeTeam.logo_url, category: collegeTeam.category }
      : null,
    hometown_team: hometownTeam
      ? { id: Number(hometownTeam.id), name: hometownTeam.name, logo_url: hometownTeam.logo_url, category: hometownTeam.category }
      : null,
    base_goals: ps.base_goals,
    base_assists: ps.base_assists,
    base_honors: ps.base_honors,
    honors_list: ps.manual_honors_list,
    auto_honors_list: ps.auto_honors_list,
    stats: {
      goals: ps.goals,
      match_goals: ps.match_goals,
      penalty_goals: ps.penalty_goals,
      penalty_misses: ps.penalty_misses,
      own_goals: ps.own_goals,
      assists: ps.assists,
      match_assists: ps.match_assists,
      yellow_cards: ps.yellow_cards,
      red_cards: ps.red_cards,
      honors_count: ps.honors_count,
      tournaments_count: ps.tournaments_count,
    },
    match_events: matchEvents,
    rosters: rosters.map((r) => ({
      archive_id: Number(r.archive_id),
      archive_title: r.archive_title,
      academic_year: r.academic_year,
      event_date: r.event_date,
      end_date: r.end_date || '',
      team_id: Number(r.team_id),
      team_name: r.team_name || '',
      team_logo: r.team_logo || '',
      jersey_number: r.jersey_number || row.jersey_number || '',
      position: r.position || row.position || '',
    })),
  };
}

function getArchiveCompetitionData(archiveId, options = {}) {
  const includePrivateContact = Boolean(options && options.includePrivateContact);
  const enrolledRows = db.all(
    `SELECT at.id, at.team_id, at.group_name, t.name, t.category, t.logo_url
     FROM archive_teams at
     INNER JOIN teams t ON t.id = at.team_id
     WHERE at.archive_id = ?
     ORDER BY CASE WHEN at.group_name = '' THEN 1 ELSE 0 END, at.group_name ASC, t.sort_order ASC, t.id ASC`,
    [archiveId]
  );

  const rosterRows = db.all(
    `SELECT r.id, r.team_id, r.player_id, r.jersey_number, r.position,
            p.name AS player_name, p.student_id, p.class_name, p.photo_url, p.career_status,
            p.jersey_number AS default_jersey, p.position AS default_position
     FROM archive_rosters r
     INNER JOIN players p ON p.id = r.player_id
     WHERE r.archive_id = ?
     ORDER BY CASE WHEN COALESCE(NULLIF(r.jersey_number, ''), p.jersey_number, '') = '' THEN 1 ELSE 0 END,
              CAST(COALESCE(NULLIF(r.jersey_number, ''), p.jersey_number) AS INTEGER) ASC,
              p.name ASC`,
    [archiveId]
  );

  const officialRows = db.all(
    `SELECT * FROM archive_officials
     WHERE archive_id = ?
     ORDER BY CASE role WHEN '领队' THEN 0 WHEN '主教练' THEN 1 WHEN '教练' THEN 2 ELSE 3 END, sort_order ASC, id ASC`,
    [archiveId]
  );

  const rosterByTeam = new Map();
  for (const r of rosterRows) {
    const tid = Number(r.team_id);
    if (!rosterByTeam.has(tid)) rosterByTeam.set(tid, []);
    rosterByTeam.get(tid).push({
      id: Number(r.id),
      team_id: tid,
      player_id: Number(r.player_id),
      player_name: r.player_name,
      student_id: r.student_id || '',
      class_name: r.class_name || '',
      photo_url: r.photo_url || '',
      career_status: r.career_status || '现役',
      jersey_number: r.jersey_number || r.default_jersey || '',
      position: r.position || r.default_position || '',
    });
  }

  const officialsByTeam = new Map();
  for (const o of officialRows) {
    const tid = Number(o.team_id);
    if (!officialsByTeam.has(tid)) officialsByTeam.set(tid, []);
    officialsByTeam.get(tid).push({
      id: Number(o.id),
      archive_id: Number(o.archive_id),
      team_id: tid,
      role: o.role || '领队',
      name: o.name || '',
      student_id: o.student_id || '',
      class_name: o.class_name || '',
      contact: includePrivateContact ? (o.contact || '') : '',
      photo_url: o.photo_url || '',
      sort_order: Number(o.sort_order || 0),
    });
  }

  const enrolledMap = new Map();
  for (const row of enrolledRows) {
    const tid = Number(row.team_id);
    enrolledMap.set(tid, {
      enrollment_id: Number(row.id),
      team_id: tid,
      name: row.name,
      category: row.category,
      logo_url: row.logo_url || '',
      group_name: row.group_name || '',
      players: rosterByTeam.get(tid) || [],
      officials: officialsByTeam.get(tid) || [],
    });
  }
  const extraTeamIds = new Set([...rosterByTeam.keys(), ...officialsByTeam.keys()]);
  for (const tid of extraTeamIds) {
    if (!enrolledMap.has(tid)) {
      const t = db.get('SELECT id, name, category, logo_url FROM teams WHERE id = ?', [tid]);
      if (t) {
        enrolledMap.set(tid, {
          enrollment_id: null,
          team_id: tid,
          name: t.name,
          category: t.category,
          logo_url: t.logo_url || '',
          group_name: '',
          players: rosterByTeam.get(tid) || [],
          officials: officialsByTeam.get(tid) || [],
        });
      }
    }
  }

  const teamsList = Array.from(enrolledMap.values());
  const teamInfoMap = new Map(teamsList.map((t) => [t.team_id, t]));

  const matchRows = db.all(
    `SELECT * FROM matches
     WHERE archive_id = ?
     ORDER BY sort_order ASC, match_time ASC, id ASC`,
    [archiveId]
  );
  const matches = enrichMatchesList(matchRows);

  // 射手榜、助攻榜、球员红黄牌榜、球队红黄牌榜（均携带球员照片与号码，且返回完整榜单供二级页查看）
  const playerPhotoMap = new Map();
  const playerDefaultJerseyMap = new Map();
  for (const pr of db.all('SELECT id, photo_url, jersey_number FROM players')) {
    const pid = Number(pr.id);
    playerPhotoMap.set(pid, pr.photo_url || '');
    playerDefaultJerseyMap.set(pid, pr.jersey_number || '');
  }
  const rosterJerseyMap = new Map();
  for (const rr of rosterRows) {
    const pid = Number(rr.player_id);
    const jn = rr.jersey_number || rr.default_jersey || '';
    if (jn) rosterJerseyMap.set(pid, jn);
  }
  const getPlayerPhoto = (pid) => playerPhotoMap.get(Number(pid)) || '';
  const getPlayerJersey = (pid, evJersey) =>
    evJersey || rosterJerseyMap.get(Number(pid)) || playerDefaultJerseyMap.get(Number(pid)) || '';

  const scorerMap = new Map();
  const assisterMap = new Map();
  const playerCardMap = new Map();
  const teamCardMap = new Map();

  for (const m of matches) {
    if (m.status !== 'completed') continue;
    for (const ev of m.events) {
      if ((ev.event_type === 'goal' || ev.event_type === 'penalty_goal') && ev.player_id) {
        const cur = scorerMap.get(ev.player_id) || {
          player_id: ev.player_id,
          player_name: ev.player_name,
          photo_url: getPlayerPhoto(ev.player_id),
          jersey_number: getPlayerJersey(ev.player_id, ev.player_jersey),
          team_id: ev.team_id,
          team_name: ev.team_name,
          goals: 0,
          penalties: 0,
        };
        cur.goals += 1;
        if (ev.event_type === 'penalty_goal') cur.penalties += 1;
        scorerMap.set(ev.player_id, cur);

        if (ev.related_player_id) {
          const ac = assisterMap.get(ev.related_player_id) || {
            player_id: ev.related_player_id,
            player_name: ev.related_player_name,
            photo_url: getPlayerPhoto(ev.related_player_id),
            jersey_number: getPlayerJersey(ev.related_player_id, ev.related_player_jersey),
            team_id: ev.team_id,
            team_name: ev.team_name,
            assists: 0,
          };
          ac.assists += 1;
          assisterMap.set(ev.related_player_id, ac);
        }
      } else if (ev.event_type === 'assist' && ev.player_id) {
        const ac = assisterMap.get(ev.player_id) || {
          player_id: ev.player_id,
          player_name: ev.player_name,
          photo_url: getPlayerPhoto(ev.player_id),
          jersey_number: getPlayerJersey(ev.player_id, ev.player_jersey),
          team_id: ev.team_id,
          team_name: ev.team_name,
          assists: 0,
        };
        ac.assists += 1;
        assisterMap.set(ev.player_id, ac);
      } else if (ev.event_type === 'yellow_card' || ev.event_type === 'red_card') {
        if (ev.player_id) {
          const pc = playerCardMap.get(ev.player_id) || {
            player_id: ev.player_id,
            player_name: ev.player_name,
            photo_url: getPlayerPhoto(ev.player_id),
            jersey_number: getPlayerJersey(ev.player_id, ev.player_jersey),
            team_id: ev.team_id,
            team_name: ev.team_name,
            yellow_cards: 0,
            red_cards: 0,
          };
          if (ev.event_type === 'yellow_card') pc.yellow_cards += 1;
          else pc.red_cards += 1;
          playerCardMap.set(ev.player_id, pc);
        }
        if (ev.team_id) {
          const tInfo = teamInfoMap.get(ev.team_id);
          const tc = teamCardMap.get(ev.team_id) || {
            team_id: ev.team_id,
            team_name: ev.team_name || (tInfo ? tInfo.name : ''),
            team_logo: tInfo ? tInfo.logo_url : '',
            yellow_cards: 0,
            red_cards: 0,
          };
          if (ev.event_type === 'yellow_card') tc.yellow_cards += 1;
          else tc.red_cards += 1;
          teamCardMap.set(ev.team_id, tc);
        }
      }
    }
  }

  const topScorers = Array.from(scorerMap.values())
    .sort((a, b) => b.goals - a.goals || a.penalties - b.penalties);
  const topAssisters = Array.from(assisterMap.values())
    .sort((a, b) => b.assists - a.assists);
  const playerCards = Array.from(playerCardMap.values())
    .sort((a, b) => b.red_cards - a.red_cards || b.yellow_cards - a.yellow_cards);
  const teamCards = Array.from(teamCardMap.values())
    .sort((a, b) => b.red_cards - a.red_cards || b.yellow_cards - a.yellow_cards);

  // 读取赛事配置（小组前 N 名晋级、赛事状态、淘汰赛赛程图配置）
  const archMetaRow = db.get(
    `SELECT event_status, group_advance_count, knockout_config_json,
            golden_boot_team_id, golden_boot_player_id, fmvp_team_id, fmvp_player_id
     FROM archives WHERE id = ?`,
    [archiveId]
  );
  const archiveEnded = archMetaRow && archMetaRow.event_status === '已结束';
  const groupAdvanceCount =
    archMetaRow && archMetaRow.group_advance_count !== null && archMetaRow.group_advance_count !== undefined
      ? Math.max(0, Number(archMetaRow.group_advance_count))
      : 2;

  function applyQualificationStatus(rows, groupTeamIdsSet) {
    const M = rows.length;
    const N = groupAdvanceCount;
    if (N <= 0 || M === 0) {
      return rows.map((r) => ({ ...r, remaining: 0, qual_status: 'none' }));
    }
    if (N >= M) {
      return rows.map((r) => ({ ...r, remaining: 0, qual_status: 'qualified' }));
    }

    // 计算小组内已排期但未完赛的比赛场次
    const schedCounts = new Map();
    let totalScheduledInGroup = 0;
    for (const m of matches) {
      if (m.status === 'completed' || isKnockoutMatch(m)) continue;
      if (groupTeamIdsSet.has(m.home_team_id) && groupTeamIdsSet.has(m.away_team_id)) {
        schedCounts.set(m.home_team_id, (schedCounts.get(m.home_team_id) || 0) + 1);
        schedCounts.set(m.away_team_id, (schedCounts.get(m.away_team_id) || 0) + 1);
        totalScheduledInGroup += 1;
      }
    }

    const maxPlayed = rows.reduce((mx, r) => Math.max(mx, r.played), 0);
    const expectedGamesPerTeam = maxPlayed > M - 1 ? 2 * (M - 1) : M - 1;

    const enriched = rows.map((r, idx) => {
      let rem = 0;
      if (!archiveEnded) {
        rem =
          totalScheduledInGroup > 0
            ? (schedCounts.get(r.team_id) || 0)
            : Math.max(0, expectedGamesPerTeam - r.played);
      }
      return {
        ...r,
        _rank: idx,
        remaining: rem,
        _maxPts: r.points + rem * 3,
      };
    });

    return enriched.map((r) => {
      let canFinishAhead = 0;
      let guaranteedAhead = 0;
      for (const o of enriched) {
        if (o.team_id === r.team_id) continue;
        // 若两人均无剩余比赛，按当前积分/净胜球排序已确定名次
        if (r.remaining === 0 && o.remaining === 0) {
          if (o._rank < r._rank) {
            canFinishAhead += 1;
            guaranteedAhead += 1;
          }
          continue;
        }
        // 对方最高可能积分高于或等于自己当前积分（且有变数），对方就有可能排在自己前面
        if (o._maxPts > r.points || (o._maxPts === r.points && (o.remaining > 0 || r.remaining > 0 || o._rank < r._rank))) {
          canFinishAhead += 1;
        }
        // 对方当前积分已严格超过自己最高可能积分，对方已稳稳排在自己前面
        if (o.points > r._maxPts) {
          guaranteedAhead += 1;
        }
      }

      let qualStatus = 'undecided';
      if (canFinishAhead < N) qualStatus = 'qualified';
      else if (guaranteedAhead >= N) qualStatus = 'eliminated';

      const { _rank, _maxPts, ...cleanRow } = r;
      return { ...cleanRow, qual_status: qualStatus };
    });
  }

  // 小组赛积分榜计算（含数学确认晋级 / 尚未确认 / 确认淘汰三态标注）
  const groupMap = new Map();
  for (const t of teamsList) {
    const g = String(t.group_name || '').trim();
    if (!g) continue;
    if (!groupMap.has(g)) groupMap.set(g, new Map());
    groupMap.get(g).set(t.team_id, {
      team_id: t.team_id,
      team_name: t.name,
      team_logo: t.logo_url || '',
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goals_for: 0,
      goals_against: 0,
      goal_diff: 0,
      points: 0,
    });
  }

  const groupStandings = [];
  if (groupMap.size > 0) {
    for (const m of matches) {
      if (m.status !== 'completed' || isKnockoutMatch(m)) continue;
      for (const rowsMap of groupMap.values()) {
        const h = rowsMap.get(m.home_team_id);
        const a = rowsMap.get(m.away_team_id);
        if (!h || !a) continue;
        const hs = Number(m.home_score || 0);
        const as = Number(m.away_score || 0);
        h.played += 1;
        a.played += 1;
        h.goals_for += hs;
        h.goals_against += as;
        a.goals_for += as;
        a.goals_against += hs;
        if (hs > as) {
          h.wins += 1;
          h.points += 3;
          a.losses += 1;
        } else if (hs < as) {
          a.wins += 1;
          a.points += 3;
          h.losses += 1;
        } else {
          h.draws += 1;
          a.draws += 1;
          h.points += 1;
          a.points += 1;
        }
      }
    }
    const sortedGroupNames = Array.from(groupMap.keys()).sort((x, y) => x.localeCompare(y, 'zh-CN'));
    for (const gName of sortedGroupNames) {
      const gTeamSet = new Set(groupMap.get(gName).keys());
      const rows = Array.from(groupMap.get(gName).values()).map((r) => ({
        ...r,
        goal_diff: r.goals_for - r.goals_against,
      }));
      rows.sort((a, b) => b.points - a.points || b.goal_diff - a.goal_diff || b.goals_for - a.goals_for || a.team_name.localeCompare(b.team_name, 'zh-CN'));
      groupStandings.push({
        group_name: gName,
        advance_count: groupAdvanceCount,
        rows: applyQualificationStatus(rows, gTeamSet),
      });
    }
  } else {
    // 若未设置分组但存在标记为小组赛/联赛的已完赛场次，自动生成总积分榜
    const leagueMatches = matches.filter(
      (m) =>
        m.status === 'completed' &&
        (m.stage === '小组赛' || m.stage === '联赛' || (!m.stage && /(小组|联赛|积分)/.test(m.round_name || '') && !isKnockoutMatch(m)))
    );
    if (leagueMatches.length > 0) {
      const rowsMap = new Map();
      const ensureRow = (tid, name, logo) => {
        if (!rowsMap.has(tid)) {
          rowsMap.set(tid, {
            team_id: tid,
            team_name: name,
            team_logo: logo || '',
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goals_for: 0,
            goals_against: 0,
            goal_diff: 0,
            points: 0,
          });
        }
        return rowsMap.get(tid);
      };
      for (const m of leagueMatches) {
        const h = ensureRow(m.home_team_id, m.home_team_name, m.home_team_logo);
        const a = ensureRow(m.away_team_id, m.away_team_name, m.away_team_logo);
        const hs = Number(m.home_score || 0);
        const as = Number(m.away_score || 0);
        h.played += 1;
        a.played += 1;
        h.goals_for += hs;
        h.goals_against += as;
        a.goals_for += as;
        a.goals_against += hs;
        if (hs > as) {
          h.wins += 1;
          h.points += 3;
          a.losses += 1;
        } else if (hs < as) {
          a.wins += 1;
          a.points += 3;
          h.losses += 1;
        } else {
          h.draws += 1;
          a.draws += 1;
          h.points += 1;
          a.points += 1;
        }
      }
      const gTeamSet = new Set(rowsMap.keys());
      const rows = Array.from(rowsMap.values()).map((r) => ({ ...r, goal_diff: r.goals_for - r.goals_against }));
      rows.sort((a, b) => b.points - a.points || b.goal_diff - a.goal_diff || b.goals_for - a.goals_for || a.team_name.localeCompare(b.team_name, 'zh-CN'));
      groupStandings.push({
        group_name: '积分榜',
        advance_count: groupAdvanceCount,
        rows: applyQualificationStatus(rows, gTeamSet),
      });
    }
  }

  // 解析淘汰赛对阵图配置并自动关联实时比赛比分与球队信息
  const rawKo = safeJsonParse((archMetaRow && archMetaRow.knockout_config_json) || '{}', {});
  const matchById = new Map(matches.map((m) => [Number(m.id), m]));
  const allTeamBasicMap = new Map(db.all('SELECT id, name, logo_url FROM teams').map((t) => [Number(t.id), t]));
  const resolvedSlots = {};
  const rawSlots = rawKo && rawKo.slots && typeof rawKo.slots === 'object' ? rawKo.slots : {};

  for (const [slotId, slotVal] of Object.entries(rawSlots)) {
    if (!slotVal || typeof slotVal !== 'object') continue;
    const mid = slotVal.match_id ? Number(slotVal.match_id) : null;
    if (mid && matchById.has(mid)) {
      const m = matchById.get(mid);
      let winner = null;
      if (m.status === 'completed') {
        const res = getTeamOutcome(m.home_score ?? 0, m.away_score ?? 0, m.home_penalty_score, m.away_penalty_score);
        if (res === 'win') winner = 'home';
        else if (res === 'loss') winner = 'away';
      }
      resolvedSlots[slotId] = {
        match_id: mid,
        home_team_id: m.home_team_id,
        home_name: m.home_team_name,
        home_logo: m.home_team_logo || '',
        away_team_id: m.away_team_id,
        away_name: m.away_team_name,
        away_logo: m.away_team_logo || '',
        home_score: m.home_score,
        away_score: m.away_score,
        home_penalty_score: m.home_penalty_score,
        away_penalty_score: m.away_penalty_score,
        status: m.status,
        match_time: m.match_time || '',
        winner,
      };
    } else {
      const htid = slotVal.home_team_id ? Number(slotVal.home_team_id) : null;
      const atid = slotVal.away_team_id ? Number(slotVal.away_team_id) : null;
      const ht = htid ? allTeamBasicMap.get(htid) : null;
      const at = atid ? allTeamBasicMap.get(atid) : null;
      resolvedSlots[slotId] = {
        match_id: null,
        home_team_id: htid,
        home_name: ht ? ht.name : (slotVal.home_label || ''),
        home_logo: ht ? ht.logo_url || '' : '',
        away_team_id: atid,
        away_name: at ? at.name : (slotVal.away_label || ''),
        away_logo: at ? at.logo_url || '' : '',
        home_score: null,
        away_score: null,
        home_penalty_score: null,
        away_penalty_score: null,
        status: 'scheduled',
        match_time: slotVal.time_label || '',
        winner: null,
      };
    }
  }

  const knockoutConfig = {
    enabled: Boolean(rawKo && rawKo.enabled),
    format: rawKo && rawKo.format === 'double' ? 'double' : 'single',
    team_count: [4, 8, 16].includes(Number(rawKo && rawKo.team_count)) ? Number(rawKo.team_count) : 8,
    has_third_place: rawKo && rawKo.has_third_place !== undefined ? Boolean(rawKo.has_third_place) : true,
    slots: resolvedSlots,
    raw_slots: rawSlots,
  };

  // 解析赛事固定个人奖项（金靴奖 & FMVP）
  const resolveAward = (tid, pid) => {
    if (!pid) return null;
    const p = db.get('SELECT id, name, photo_url, jersey_number FROM players WHERE id = ?', [pid]);
    if (!p) return null;
    const t = tid ? db.get('SELECT id, name, logo_url FROM teams WHERE id = ?', [tid]) : null;
    return {
      player_id: Number(p.id),
      player_name: p.name,
      photo_url: p.photo_url || '',
      jersey_number: p.jersey_number || '',
      team_id: t ? Number(t.id) : null,
      team_name: t ? t.name : '',
      team_logo: t ? t.logo_url || '' : '',
    };
  };

  const personalAwards = archMetaRow
    ? {
        golden_boot: resolveAward(archMetaRow.golden_boot_team_id, archMetaRow.golden_boot_player_id),
        fmvp: resolveAward(archMetaRow.fmvp_team_id, archMetaRow.fmvp_player_id),
      }
    : { golden_boot: null, fmvp: null };

  return {
    teams: teamsList,
    matches,
    top_scorers: topScorers,
    top_assisters: topAssisters,
    player_cards: playerCards,
    team_cards: teamCards,
    group_advance_count: groupAdvanceCount,
    group_standings: groupStandings,
    knockout: knockoutConfig,
    personal_awards: personalAwards,
  };
}

module.exports = {
  EVENT_TYPE_LABELS,
  formatMinuteLabel,
  getAllTeamStatsMap,
  getTeamRankingsList,
  getAllPlayerStatsMap,
  enrichMatchesList,
  getHomeMatchTickerData,
  getTeamDetail,
  getPlayerDetail,
  getArchiveCompetitionData,
};
