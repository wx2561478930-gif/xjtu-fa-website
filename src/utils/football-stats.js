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
  penalty_goal: '打进点球',
  own_goal: '乌龙',
  penalty_miss: '失点',
  assist: '助攻',
  yellow_card: '黄牌',
  second_yellow_red: '双黄变一红',
  red_card: '红牌',
  substitution: '换人',
};

function parseHometownTeamIds(row) {
  if (!row) return [];
  const set = new Set();
  const raw = safeJsonParse(row.hometown_team_ids_json || '[]', []);
  if (Array.isArray(raw)) {
    for (const v of raw) {
      const n = parseInt(v, 10);
      if (Number.isInteger(n) && n > 0) set.add(n);
    }
  }
  const legacy = parseInt(row.hometown_team_id, 10);
  if (Number.isInteger(legacy) && legacy > 0) set.add(legacy);
  return Array.from(set);
}

// 单场单人红黄牌归一化统计：
// 若某球员在单场比赛中出现「双黄变一红」(second_yellow_red)，该场该球员的黄牌（无论录入 1 张还是 2 张）
// 均已合并转化为红牌，在红黄牌榜及统计中仅计为 1 张红牌、0 张黄牌。
function aggregateNormalizedCards(events) {
  if (!Array.isArray(events) || !events.length) return [];
  const byMatchPlayer = new Map();
  let seq = 0;
  for (const ev of events) {
    if (ev.event_type !== 'yellow_card' && ev.event_type !== 'second_yellow_red' && ev.event_type !== 'red_card') {
      continue;
    }
    seq += 1;
    const mid = Number(ev.match_id || 0);
    const pid = ev.player_id ? Number(ev.player_id) : 0;
    const tid = ev.team_id ? Number(ev.team_id) : 0;
    const key = pid ? `${mid}:p:${pid}` : `${mid}:e:${ev.id || seq}`;
    const cur = byMatchPlayer.get(key) || {
      match_id: mid,
      player_id: pid,
      team_id: tid,
      y: 0,
      syr: 0,
      dr: 0,
      sample: ev,
    };
    if (ev.event_type === 'yellow_card') cur.y += 1;
    else if (ev.event_type === 'second_yellow_red') cur.syr += 1;
    else if (ev.event_type === 'red_card') cur.dr += 1;
    if (!cur.team_id && tid) cur.team_id = tid;
    // 优先保留携带红牌或完整球员信息的事件样本
    if (ev.event_type !== 'yellow_card' && cur.sample && cur.sample.event_type === 'yellow_card') {
      cur.sample = ev;
    }
    byMatchPlayer.set(key, cur);
  }
  const list = [];
  for (const c of byMatchPlayer.values()) {
    const effectiveYellow = c.syr > 0 ? Math.max(0, c.y - c.syr * 2) : c.y;
    const effectiveRed = c.syr + c.dr;
    list.push({
      match_id: c.match_id,
      player_id: c.player_id,
      team_id: c.team_id,
      yellow: effectiveYellow,
      red: effectiveRed,
      second_yellow_red: c.syr,
      direct_red: c.dr,
      sample: c.sample,
    });
  }
  return list;
}

// 公平竞赛积分：黄牌 -1 分，双黄变一红 -3 分，直接红牌 -4 分（分值越高越靠前）
function computeFairPlayPoints(events) {
  let score = 0;
  for (const c of aggregateNormalizedCards(events)) {
    score -= c.yellow * 1 + c.second_yellow_red * 3 + c.direct_red * 4;
  }
  return score;
}

function formatChineseRankLabel(rank) {
  const n = Number(rank || 0);
  if (n === 1) return '冠军';
  if (n === 2) return '亚军';
  if (n === 3) return '季军';
  const cn = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  if (n >= 4 && n <= 10) return `第${cn[n]}名`;
  return `第${n}名`;
}

// 小组赛同分细化排序（6级规则）：
// 1. 相互间比赛积分 -> 2. 相互间净胜球 -> 3. 相互间进球数 -> 4. 组内净胜球 -> 5. 组内进球数 -> 6. 组内公平竞赛积分
function sortGroupStandingsRows(rows, groupMatches) {
  if (!Array.isArray(rows) || rows.length <= 1) return rows || [];

  function sortFallback(list) {
    return [...list].sort(
      (a, b) =>
        b.goal_diff - a.goal_diff ||
        b.goals_for - a.goals_for ||
        (b.fair_play_points || 0) - (a.fair_play_points || 0) ||
        String(a.team_name || '').localeCompare(String(b.team_name || ''), 'zh-CN')
    );
  }

  function resolveTiedGroup(subset) {
    if (subset.length <= 1) return subset;
    const idSet = new Set(subset.map((r) => r.team_id));
    const h2h = new Map();
    for (const r of subset) {
      h2h.set(r.team_id, { pts: 0, gf: 0, ga: 0, gd: 0 });
    }
    let h2hPlayed = 0;
    for (const m of groupMatches) {
      if (m.status !== 'completed') continue;
      if (!idSet.has(m.home_team_id) || !idSet.has(m.away_team_id)) continue;
      h2hPlayed += 1;
      const hs = Number(m.home_score || 0);
      const as = Number(m.away_score || 0);
      const hRec = h2h.get(m.home_team_id);
      const aRec = h2h.get(m.away_team_id);
      hRec.gf += hs;
      hRec.ga += as;
      aRec.gf += as;
      aRec.ga += hs;
      if (hs > as) hRec.pts += 3;
      else if (hs < as) aRec.pts += 3;
      else {
        hRec.pts += 1;
        aRec.pts += 1;
      }
    }
    if (h2hPlayed === 0) return sortFallback(subset);

    for (const rec of h2h.values()) rec.gd = rec.gf - rec.ga;

    const ordered = [...subset].sort((a, b) => {
      const ha = h2h.get(a.team_id);
      const hb = h2h.get(b.team_id);
      return hb.pts - ha.pts || hb.gd - ha.gd || hb.gf - ha.gf;
    });

    // 按相互交锋三项指标分桶
    const buckets = [];
    for (const r of ordered) {
      const hr = h2h.get(r.team_id);
      const key = `${hr.pts}|${hr.gd}|${hr.gf}`;
      const last = buckets[buckets.length - 1];
      if (last && last.key === key) last.items.push(r);
      else buckets.push({ key, items: [r] });
    }

    if (buckets.length === 1) {
      // 相互交锋完全相同，按组内净胜球 -> 进球数 -> 公平竞赛积分排序
      return sortFallback(subset);
    }

    // 相互交锋已区分出部分球队，对仍同分的子桶递归应用规则
    const result = [];
    for (const b of buckets) {
      if (b.items.length === 1) result.push(b.items[0]);
      else result.push(...resolveTiedGroup(b.items));
    }
    return result;
  }

  // 先按小组总积分分桶
  const byPts = [...rows].sort((a, b) => b.points - a.points);
  const ptsBuckets = [];
  for (const r of byPts) {
    const last = ptsBuckets[ptsBuckets.length - 1];
    if (last && last.points === r.points) last.items.push(r);
    else ptsBuckets.push({ points: r.points, items: [r] });
  }

  const finalRows = [];
  for (const b of ptsBuckets) {
    if (b.items.length === 1) finalRows.push(b.items[0]);
    else finalRows.push(...resolveTiedGroup(b.items));
  }
  return finalRows;
}

// 统一计算单届赛事的完整球队名次（冠军、亚军、季军、第四名、第五名...）
// 小组赛未晋级及同淘汰轮次出局球队严格按：场均积分 -> 净胜球 -> 进球数 -> 公平竞赛积分 排序
function computeArchiveFinalStandings(archRow, enrolledTeams, matches, knockoutRawObj, teamBasicMap, cardEventsByTeam) {
  const completedMatches = (matches || []).filter((m) => m.status === 'completed');
  const hasPodium = Boolean(
    archRow && (archRow.champion_team_id || archRow.runner_up_team_id || archRow.third_place_team_id)
  );
  if (!hasPodium && completedMatches.length === 0) {
    return [];
  }

  const teamStats = new Map();
  const groupNameByTeam = new Map();
  for (const t of enrolledTeams || []) {
    const tid = Number(t.team_id);
    if (t.group_name) groupNameByTeam.set(tid, t.group_name);
    teamStats.set(tid, {
      team_id: tid,
      team_name: t.name || '',
      team_logo: t.logo_url || '',
      group_name: t.group_name || '',
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      goals_for: 0,
      goals_against: 0,
      goal_diff: 0,
      avg_points: 0,
      fair_play_points: 0,
      best_ko_depth: 0,
    });
  }

  const ensureTeam = (tid, fallbackName = '', fallbackLogo = '') => {
    const id = Number(tid);
    if (!id) return null;
    if (!teamStats.has(id)) {
      const info = teamBasicMap && teamBasicMap.get(id);
      teamStats.set(id, {
        team_id: id,
        team_name: (info && info.name) || fallbackName || '待定球队',
        team_logo: (info && info.logo_url) || fallbackLogo || '',
        group_name: groupNameByTeam.get(id) || '',
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        goals_for: 0,
        goals_against: 0,
        goal_diff: 0,
        avg_points: 0,
        fair_play_points: 0,
        best_ko_depth: 0,
      });
    }
    return teamStats.get(id);
  };

  if (archRow) {
    if (archRow.champion_team_id) ensureTeam(archRow.champion_team_id);
    if (archRow.runner_up_team_id) ensureTeam(archRow.runner_up_team_id);
    if (archRow.third_place_team_id) ensureTeam(archRow.third_place_team_id);
  }

  // 解析淘汰赛对阵图槽位绑定（若配置了淘汰赛对阵图，可精准识别决赛/季军赛/半决赛/八强等轮次）
  const slotByMatchId = new Map();
  const koSlots = knockoutRawObj && knockoutRawObj.slots && typeof knockoutRawObj.slots === 'object' ? knockoutRawObj.slots : {};
  for (const [slotId, val] of Object.entries(koSlots)) {
    if (val && val.match_id) slotByMatchId.set(Number(val.match_id), slotId);
  }

  const getMatchKoDepth = (m) => {
    const sid = slotByMatchId.get(Number(m.id)) || '';
    if (sid === 'S-F-1' || sid === 'GF-1' || sid === 'GF-2') return 5;
    if (sid === 'S-3RD') return 4.5;
    if (sid.startsWith('S-SF-') || sid === 'W-F-1' || sid === 'L-F-1') return 4;
    if (sid.startsWith('S-QF-') || sid.startsWith('W-R2-') || sid.startsWith('L-R3-') || sid.startsWith('L-R2-')) return 3;
    if (sid.startsWith('S-R16-') || sid.startsWith('W-R1-') || sid.startsWith('L-R1-')) return 2;

    if (!isKnockoutMatch(m)) return 0;
    const rn = String(m.round_name || '');
    if (/(季军|三四名|三、四名)/.test(rn)) return 4.5;
    if (/决赛/.test(rn) && !/(半决|1\/[48]|四分之一|八分之一|胜者组|败者组)/.test(rn)) return 5;
    if (/(半决|四强|1\/2|胜者组.*决赛|败者组.*决赛)/.test(rn)) return 4;
    if (/(八强|1\/4|四分之一)/.test(rn)) return 3;
    if (/(十六强|1\/8|八分之一)/.test(rn)) return 2;
    return 1;
  };

  let finalMatch = null;
  let thirdPlaceMatch = null;

  for (const m of completedMatches) {
    const h = ensureTeam(m.home_team_id, m.home_team_name, m.home_team_logo);
    const a = ensureTeam(m.away_team_id, m.away_team_name, m.away_team_logo);
    if (!h || !a) continue;

    const hs = Number(m.home_score || 0);
    const as = Number(m.away_score || 0);
    const depth = getMatchKoDepth(m);
    if (depth === 5) finalMatch = m;
    if (depth === 4.5) thirdPlaceMatch = m;

    h.played += 1;
    a.played += 1;
    h.goals_for += hs;
    h.goals_against += as;
    a.goals_for += as;
    a.goals_against += hs;
    if (depth > h.best_ko_depth) h.best_ko_depth = depth;
    if (depth > a.best_ko_depth) a.best_ko_depth = depth;

    const res = getTeamOutcome(hs, as, m.home_penalty_score, m.away_penalty_score);
    if (res === 'win') {
      h.wins += 1;
      h.points += 3;
      a.losses += 1;
    } else if (res === 'loss') {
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

  for (const st of teamStats.values()) {
    st.goal_diff = st.goals_for - st.goals_against;
    st.avg_points = st.played > 0 ? Math.round((st.points / st.played) * 100) / 100 : 0;
    const evList = (cardEventsByTeam && cardEventsByTeam.get(st.team_id)) || [];
    st.fair_play_points = computeFairPlayPoints(evList);
  }

  const getWinnerLoser = (m) => {
    if (!m || m.status !== 'completed') return { winner: null, loser: null };
    const res = getTeamOutcome(Number(m.home_score || 0), Number(m.away_score || 0), m.home_penalty_score, m.away_penalty_score);
    if (res === 'win') return { winner: Number(m.home_team_id), loser: Number(m.away_team_id) };
    if (res === 'loss') return { winner: Number(m.away_team_id), loser: Number(m.home_team_id) };
    return { winner: null, loser: null };
  };

  const finalWL = getWinnerLoser(finalMatch);
  const thirdWL = getWinnerLoser(thirdPlaceMatch);

  const placedIds = new Set();
  const ordered = [];
  const pushPlaced = (tid, stageLabel) => {
    const id = Number(tid || 0);
    if (!id || placedIds.has(id) || !teamStats.has(id)) return;
    placedIds.add(id);
    ordered.push({ ...teamStats.get(id), stage_label: stageLabel });
  };

  pushPlaced((archRow && archRow.champion_team_id) || finalWL.winner, '冠军');
  pushPlaced((archRow && archRow.runner_up_team_id) || finalWL.loser, '亚军');
  pushPlaced((archRow && archRow.third_place_team_id) || thirdWL.winner, '季军');
  if (thirdWL.loser && !placedIds.has(thirdWL.loser)) {
    pushPlaced(thirdWL.loser, '殿军');
  }

  const remaining = Array.from(teamStats.values()).filter((st) => !placedIds.has(st.team_id));
  const depthStageLabel = (d, played) => {
    if (d >= 4) return '四强';
    if (d >= 3) return '八强';
    if (d >= 2) return '十六强';
    if (d >= 1) return '淘汰赛';
    return played > 0 ? '小组赛' : '参赛';
  };

  // 同层级（含所有小组赛未晋级球队）严格按：场均积分 -> 净胜球 -> 进球数 -> 公平竞赛积分 排序
  remaining.sort((a, b) => {
    const tierA = a.best_ko_depth >= 4 ? 4 : a.best_ko_depth >= 3 ? 3 : a.best_ko_depth >= 2 ? 2 : a.best_ko_depth >= 1 ? 1 : 0;
    const tierB = b.best_ko_depth >= 4 ? 4 : b.best_ko_depth >= 3 ? 3 : b.best_ko_depth >= 2 ? 2 : b.best_ko_depth >= 1 ? 1 : 0;
    if (tierB !== tierA) return tierB - tierA;
    // 有完赛记录的球队排在尚未出战球队前
    if ((b.played > 0 ? 1 : 0) !== (a.played > 0 ? 1 : 0)) return (b.played > 0 ? 1 : 0) - (a.played > 0 ? 1 : 0);
    const avgA = a.played > 0 ? a.points / a.played : -1;
    const avgB = b.played > 0 ? b.points / b.played : -1;
    if (Math.abs(avgB - avgA) > 1e-6) return avgB - avgA;
    if (b.goal_diff !== a.goal_diff) return b.goal_diff - a.goal_diff;
    if (b.goals_for !== a.goals_for) return b.goals_for - a.goals_for;
    if (b.fair_play_points !== a.fair_play_points) return b.fair_play_points - a.fair_play_points;
    return String(a.team_name || '').localeCompare(String(b.team_name || ''), 'zh-CN');
  });

  for (const st of remaining) {
    ordered.push({ ...st, stage_label: depthStageLabel(st.best_ko_depth, st.played) });
  }

  return ordered.map((row, idx) => {
    const rank = idx + 1;
    let stageLbl = row.stage_label;
    if (rank === 4 && stageLbl === '四强') stageLbl = '殿军';
    return {
      rank,
      rank_label: formatChineseRankLabel(rank),
      stage_label: stageLbl,
      team_id: row.team_id,
      team_name: row.team_name,
      team_logo: row.team_logo,
      group_name: row.group_name,
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      points: row.points,
      avg_points: row.avg_points,
      goals_for: row.goals_for,
      goals_against: row.goals_against,
      goal_diff: row.goal_diff,
      fair_play_points: row.fair_play_points,
    };
  });
}

function formatMinuteLabel(minute, extraMinute, isHalftime = false) {
  if (isHalftime) return '半场';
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
      category_teams_count: 0,
      total_teams_count: teams.length,
      ranking_breakdown: [],
      history_results: [],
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

  // 统计各队累计红黄牌（双黄变一红归一化仅计红牌，不叠计黄牌）
  const cardEvents = db.all(
    `SELECT e.id, e.match_id, e.team_id, e.player_id, e.event_type, m.archive_id
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     WHERE m.status = 'completed' AND e.event_type IN ('yellow_card', 'second_yellow_red', 'red_card')`
  );
  const cardEventsByArchTeam = new Map();
  for (const ev of cardEvents) {
    const aid = Number(ev.archive_id);
    if (!cardEventsByArchTeam.has(aid)) cardEventsByArchTeam.set(aid, new Map());
    const tMap = cardEventsByArchTeam.get(aid);
    const tid = Number(ev.team_id);
    if (!tMap.has(tid)) tMap.set(tid, []);
    tMap.get(tid).push(ev);
  }
  for (const c of aggregateNormalizedCards(cardEvents)) {
    const st = map.get(Number(c.team_id));
    if (st) {
      st.yellow_cards += c.yellow;
      st.red_cards += c.red;
    }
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
  for (const p of db.all('SELECT id, college_team_id, hometown_team_id, hometown_team_ids_json FROM players')) {
    if (p.college_team_id) addTeamPlayer(Number(p.college_team_id), Number(p.id));
    for (const htid of parseHometownTeamIds(p)) {
      addTeamPlayer(htid, Number(p.id));
    }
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

  // 计算球队实力积分明细与历届赛事历史成绩（按参加过的赛事名次与战绩计算，同系列按届数 0.75^k 几何衰减，下限 0.15）
  const allArchives = db.all(
    `SELECT id, title, event_type, event_status, academic_year, event_date, end_date,
            champion_team_id, runner_up_team_id, third_place_team_id, knockout_config_json
     FROM archives
     ORDER BY academic_year DESC, event_date DESC, id DESC`
  );
  const allArchiveTeams = db.all('SELECT archive_id, team_id, group_name FROM archive_teams');
  const enrolledRowsByArch = new Map();
  for (const row of allArchiveTeams) {
    const aid = Number(row.archive_id);
    if (!enrolledRowsByArch.has(aid)) enrolledRowsByArch.set(aid, []);
    const tBasic = map.get(Number(row.team_id));
    enrolledRowsByArch.get(aid).push({
      team_id: Number(row.team_id),
      name: tBasic ? tBasic.name : '',
      logo_url: tBasic ? tBasic.logo_url : '',
      group_name: row.group_name || '',
    });
  }
  const allCompletedByArch = new Map();
  for (const m of db.all(
    `SELECT id, archive_id, stage, round_name, home_team_id, away_team_id, home_score, away_score, home_penalty_score, away_penalty_score, status
     FROM matches WHERE status = 'completed'`
  )) {
    const aid = Number(m.archive_id);
    if (!allCompletedByArch.has(aid)) allCompletedByArch.set(aid, []);
    allCompletedByArch.get(aid).push({
      ...m,
      id: Number(m.id),
      archive_id: aid,
      home_team_id: Number(m.home_team_id),
      away_team_id: Number(m.away_team_id),
      home_score: m.home_score !== null ? Number(m.home_score) : null,
      away_score: m.away_score !== null ? Number(m.away_score) : null,
      home_penalty_score: m.home_penalty_score !== null ? Number(m.home_penalty_score) : null,
      away_penalty_score: m.away_penalty_score !== null ? Number(m.away_penalty_score) : null,
    });
  }

  const editionCounterByType = new Map();
  for (const arch of allArchives) {
    const aid = Number(arch.id);
    const aMatches = allCompletedByArch.get(aid) || [];
    const enrolledList = enrolledRowsByArch.get(aid) || [];
    const rawKo = safeJsonParse(arch.knockout_config_json || '{}', {});
    const standings = computeArchiveFinalStandings(
      arch,
      enrolledList,
      aMatches,
      rawKo,
      map,
      cardEventsByArchTeam.get(aid)
    );

    const participantSet = new Set(enrolledList.map((e) => e.team_id));
    for (const r of standings) participantSet.add(r.team_id);
    if (participantSet.size === 0) continue;

    // 仅当赛事存在完赛记录或已录入名次时计入衰减届次与实力积分
    if (standings.length > 0) {
      const seriesKey = String(arch.event_type || '其他赛事').trim();
      const editionIdx = editionCounterByType.get(seriesKey) || 0;
      editionCounterByType.set(seriesKey, editionIdx + 1);
      const decay = Math.round(Math.max(0.15, Math.pow(0.75, editionIdx)) * 1000) / 1000;

      for (const row of standings) {
        const teamStat = map.get(row.team_id);
        if (!teamStat) continue;

        let basePts = 10;
        if (row.rank === 1) basePts = 100;
        else if (row.rank === 2) basePts = 75;
        else if (row.rank === 3) basePts = 58;
        else if (row.rank === 4) basePts = 48;
        else if (row.stage_label === '八强') basePts = 36;
        else if (row.stage_label === '十六强' || row.stage_label === '淘汰赛') basePts = 24;
        else if (row.played > 0) {
          const ptsRatio = row.points / (row.played * 3);
          const gdAdj = Math.max(-3, Math.min(4, row.goal_diff * 0.5));
          basePts = Math.round(Math.max(8, 10 + ptsRatio * 14 + gdAdj) * 10) / 10;
        } else {
          basePts = 10;
        }

        const matchBonus = Math.round(Math.min(12, row.wins * 2 + row.draws * 0.5) * 10) / 10;
        const weightedPoints = Math.round((basePts + matchBonus) * decay * 10) / 10;
        teamStat.ranking_points += weightedPoints;

        teamStat.ranking_breakdown.push({
          archive_id: aid,
          title: arch.title,
          academic_year: arch.academic_year || '',
          event_type: seriesKey,
          event_date: arch.event_date || '',
          event_status: arch.event_status || '已结束',
          rank: row.rank,
          rank_label: row.rank_label,
          stage_label: row.stage_label,
          played: row.played,
          wins: row.wins,
          draws: row.draws,
          losses: row.losses,
          goal_diff: row.goal_diff,
          edition_index: editionIdx,
          decay,
          base_points: basePts,
          match_bonus: matchBonus,
          weighted_points: weightedPoints,
        });

        teamStat.history_results.push({
          archive_id: aid,
          title: arch.title,
          academic_year: arch.academic_year || '',
          event_type: seriesKey,
          event_date: arch.event_date || '',
          end_date: arch.end_date || '',
          event_status: arch.event_status || '已结束',
          rank: row.rank,
          rank_label: row.rank_label,
          stage_label: row.stage_label,
          played: row.played,
          wins: row.wins,
          draws: row.draws,
          losses: row.losses,
          goal_diff: row.goal_diff,
        });
      }
    } else {
      // 尚未开赛的进行中赛事也写入历史成绩（标注进行中/参赛）
      for (const tid of participantSet) {
        const teamStat = map.get(tid);
        if (!teamStat) continue;
        teamStat.history_results.push({
          archive_id: aid,
          title: arch.title,
          academic_year: arch.academic_year || '',
          event_type: String(arch.event_type || '其他赛事').trim(),
          event_date: arch.event_date || '',
          end_date: arch.end_date || '',
          event_status: arch.event_status || '进行中',
          rank: null,
          rank_label: arch.event_status === '进行中' ? '进行中' : '参赛',
          stage_label: arch.event_status === '进行中' ? '进行中' : '参赛',
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goal_diff: 0,
        });
      }
    }
  }

  for (const st of map.values()) {
    st.ranking_points = Math.round(st.ranking_points * 10) / 10;
    // 历史成绩按赛事起止时间倒序排列（起止时间越近的排在最上方）
    st.history_results.sort((a, b) => {
      const endA = a.end_date || a.event_date || '';
      const endB = b.end_date || b.event_date || '';
      if (endA !== endB) return endB.localeCompare(endA);
      const startA = a.event_date || '';
      const startB = b.event_date || '';
      if (startA !== startB) return startB.localeCompare(startA);
      const yrA = a.academic_year || '';
      const yrB = b.academic_year || '';
      if (yrA !== yrB) return yrB.localeCompare(yrA);
      return b.archive_id - a.archive_id;
    });
  }

  // 计算全站总排名与同类别（书院足球队 / 老乡杯足球队）排名
  const rankedAll = Array.from(map.values()).sort(
    (a, b) =>
      b.ranking_points - a.ranking_points ||
      b.wins - a.wins ||
      b.goal_diff - a.goal_diff ||
      b.honors_count - a.honors_count ||
      a.id - b.id
  );
  const catTotals = new Map();
  for (const st of rankedAll) {
    catTotals.set(st.category, (catTotals.get(st.category) || 0) + 1);
  }
  const catCounters = new Map();
  rankedAll.forEach((st, idx) => {
    st.overall_rank = idx + 1;
    const cNext = (catCounters.get(st.category) || 0) + 1;
    catCounters.set(st.category, cNext);
    st.category_rank = cNext;
    st.category_teams_count = catTotals.get(st.category) || 0;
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
      appearances: 0,
      starts: 0,
      _appearedMatches: new Set(),
      _startedMatches: new Set(),
      tournaments_count: 0,
      manual_honors_list: Array.isArray(manualHonorsList) ? manualHonorsList : [],
      auto_honors_list: [],
      honors_count: 0,
    });
  }

  // 统计已完赛场次的首发与出场（首发计入首发+出场；替补上场计入出场；同场去重）
  const completedLineupRows = db.all(
    `SELECT ml.match_id, ml.player_id
     FROM match_lineups ml
     INNER JOIN matches m ON m.id = ml.match_id
     WHERE m.status = 'completed'`
  );
  for (const lr of completedLineupRows) {
    const pStat = lr.player_id ? map.get(Number(lr.player_id)) : null;
    if (pStat) {
      const mid = Number(lr.match_id);
      pStat._startedMatches.add(mid);
      pStat._appearedMatches.add(mid);
    }
  }

  // 仅统计已完赛场次的赛况事件
  const events = db.all(
    `SELECT e.id, e.match_id, e.team_id, e.event_type, e.player_id, e.related_player_id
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
    } else if (ev.event_type === 'substitution') {
      if (pStat) pStat._appearedMatches.add(Number(ev.match_id));
    }
  }

  for (const c of aggregateNormalizedCards(events)) {
    const pStat = c.player_id ? map.get(c.player_id) : null;
    if (pStat) {
      pStat.yellow_cards += c.yellow;
      pStat.red_cards += c.red;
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
     ORDER BY a.event_date ASC, a.academic_year ASC, a.id ASC`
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
        rank,
        title: `${row.title} ${rank}${row.team_name ? `（${row.team_name}）` : ''}`,
        year: yr,
        event_date: row.event_date || '',
      });
    }
  }

  // 2) 个人赛事荣誉绑定：金靴奖 & FMVP
  const personalAwardArchives = db.all(
    `SELECT id, title, academic_year, event_date, golden_boot_player_id, fmvp_player_id
     FROM archives
     WHERE golden_boot_player_id IS NOT NULL OR fmvp_player_id IS NOT NULL
     ORDER BY event_date ASC, academic_year ASC, id ASC`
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
          event_date: a.event_date || '',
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
          event_date: a.event_date || '',
        });
      }
    }
  }

  const getHonorSortKey = (h) => {
    const ed = String((h && h.event_date) || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(ed)) return ed.slice(0, 10);
    const ym = String((h && h.year) || '').match(/(\d{4})/);
    if (ym) return `${ym[1]}-00-00`;
    return '9999-99-99';
  };

  for (const st of map.values()) {
    st.auto_honors_list.sort(
      (a, b) => getHonorSortKey(a).localeCompare(getHonorSortKey(b)) || Number(a.archive_id || 0) - Number(b.archive_id || 0)
    );
    st.starts = st._startedMatches ? st._startedMatches.size : 0;
    st.appearances = st._appearedMatches ? st._appearedMatches.size : 0;
    delete st._startedMatches;
    delete st._appearedMatches;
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
            a.half_time_minutes,
            p.name AS player_name,
            p.is_special_athlete AS player_is_special,
            COALESCE(NULLIF(ar1.jersey_number, ''), p.jersey_number, '') AS player_jersey,
            rp.name AS related_player_name,
            rp.is_special_athlete AS related_player_is_special,
            COALESCE(NULLIF(ar2.jersey_number, ''), rp.jersey_number, '') AS related_player_jersey,
            t.name AS team_name
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     LEFT JOIN archives a ON a.id = m.archive_id
     LEFT JOIN players p ON p.id = e.player_id
     LEFT JOIN players rp ON rp.id = e.related_player_id
     LEFT JOIN archive_rosters ar1 ON ar1.archive_id = m.archive_id AND ar1.team_id = e.team_id AND ar1.player_id = e.player_id
     LEFT JOIN archive_rosters ar2 ON ar2.archive_id = m.archive_id AND ar2.team_id = e.team_id AND ar2.player_id = e.related_player_id
     LEFT JOIN teams t ON t.id = e.team_id
     WHERE e.match_id IN (${placeholders})`,
    matchIds
  );

  for (const r of rows) {
    const mid = Number(r.match_id);
    if (!map.has(mid)) map.set(mid, []);
    const isHalf = Number(r.is_halftime || 0) === 1;
    const halfMin = Math.min(90, Math.max(5, Number(r.half_time_minutes || 45)));
    const minute = Number(r.minute || 0);
    const extraMinute = Number(r.extra_minute || 0);
    const period = isHalf ? 2 : minute <= halfMin ? 1 : 3;
    map.get(mid).push({
      id: Number(r.id),
      match_id: mid,
      team_id: Number(r.team_id),
      team_name: r.team_name || '',
      minute,
      extra_minute: extraMinute,
      is_halftime: isHalf,
      period,
      minute_label: formatMinuteLabel(minute, extraMinute, isHalf),
      event_type: r.event_type,
      event_label: EVENT_TYPE_LABELS[r.event_type] || r.event_type,
      player_id: r.player_id ? Number(r.player_id) : null,
      player_name: r.player_name || '',
      player_jersey: r.player_jersey || '',
      player_is_special: Number(r.player_is_special || 0) === 1,
      related_player_id: r.related_player_id ? Number(r.related_player_id) : null,
      related_player_name: r.related_player_name || '',
      related_player_jersey: r.related_player_jersey || '',
      related_player_is_special: Number(r.related_player_is_special || 0) === 1,
      note: r.note || '',
    });
  }

  // 上半场 (<= half_time_minutes，含补时) -> 半场 (is_halftime) -> 下半场 (> half_time_minutes)
  for (const list of map.values()) {
    list.sort((a, b) => a.period - b.period || a.minute - b.minute || a.extra_minute - b.extra_minute || a.id - b.id);
  }
  return map;
}

function enrichMatchLineups(matchIds) {
  const map = new Map();
  if (!Array.isArray(matchIds) || !matchIds.length) return map;

  const placeholders = matchIds.map(() => '?').join(',');
  const rows = db.all(
    `SELECT ml.id, ml.match_id, ml.team_id, ml.player_id, ml.sort_order,
            m.home_team_id, m.away_team_id,
            p.name AS player_name, p.photo_url, p.is_special_athlete,
            COALESCE(NULLIF(ar.jersey_number, ''), p.jersey_number, '') AS jersey_number,
            COALESCE(ar.is_captain, 0) AS is_captain,
            COALESCE(ar.is_goalkeeper, 0) AS is_goalkeeper
     FROM match_lineups ml
     INNER JOIN matches m ON m.id = ml.match_id
     INNER JOIN players p ON p.id = ml.player_id
     LEFT JOIN archive_rosters ar ON ar.archive_id = m.archive_id AND ar.team_id = ml.team_id AND ar.player_id = ml.player_id
     WHERE ml.match_id IN (${placeholders})`,
    matchIds
  );

  for (const r of rows) {
    const mid = Number(r.match_id);
    if (!map.has(mid)) map.set(mid, { home: [], away: [] });
    const entry = {
      player_id: Number(r.player_id),
      team_id: Number(r.team_id),
      player_name: r.player_name || '',
      photo_url: r.photo_url || '',
      jersey_number: r.jersey_number || '',
      is_special_athlete: Number(r.is_special_athlete || 0) === 1,
      is_captain: Number(r.is_captain || 0) === 1,
      is_goalkeeper: Number(r.is_goalkeeper || 0) === 1,
      sort_order: Number(r.sort_order || 0),
    };
    const bucket = map.get(mid);
    if (Number(r.team_id) === Number(r.home_team_id)) bucket.home.push(entry);
    else if (Number(r.team_id) === Number(r.away_team_id)) bucket.away.push(entry);
  }

  const sortStarters = (arr) =>
    arr.sort((a, b) => {
      if (a.is_goalkeeper !== b.is_goalkeeper) return a.is_goalkeeper ? -1 : 1;
      const ja = parseInt(a.jersey_number, 10);
      const jb = parseInt(b.jersey_number, 10);
      if (!Number.isNaN(ja) && !Number.isNaN(jb) && ja !== jb) return ja - jb;
      if (!Number.isNaN(ja) && Number.isNaN(jb)) return -1;
      if (Number.isNaN(ja) && !Number.isNaN(jb)) return 1;
      return a.sort_order - b.sort_order || String(a.player_name).localeCompare(String(b.player_name), 'zh-CN');
    });

  for (const b of map.values()) {
    sortStarters(b.home);
    sortStarters(b.away);
  }
  return map;
}

function enrichMatchesList(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const teamRows = db.all('SELECT id, name, logo_url, category FROM teams');
  const teamMap = new Map(teamRows.map((t) => [Number(t.id), t]));
  const archRows = db.all('SELECT id, title, academic_year, half_time_minutes FROM archives');
  const archMap = new Map(archRows.map((a) => [Number(a.id), a]));
  const refRows = db.all('SELECT id, name, level, photo_url FROM referees');
  const refMap = new Map(refRows.map((r) => [Number(r.id), r]));

  const matchIds = rows.map((r) => Number(r.id));
  const eventsByMatch = enrichMatchEvents(matchIds);
  const lineupsByMatch = enrichMatchLineups(matchIds);

  return rows.map((m) => {
    const mid = Number(m.id);
    const home = teamMap.get(Number(m.home_team_id)) || null;
    const away = teamMap.get(Number(m.away_team_id)) || null;
    const arch = archMap.get(Number(m.archive_id)) || null;
    const refMain = m.referee_id ? refMap.get(Number(m.referee_id)) : null;
    const refAr1 = m.assistant_referee_1_id ? refMap.get(Number(m.assistant_referee_1_id)) : null;
    const refAr2 = m.assistant_referee_2_id ? refMap.get(Number(m.assistant_referee_2_id)) : null;
    const refFourth = m.fourth_official_id ? refMap.get(Number(m.fourth_official_id)) : null;
    const makeRefObj = (r, roleLabel, shortRoleLabel) =>
      r
        ? {
            id: Number(r.id),
            role: roleLabel,
            short_role: shortRoleLabel || roleLabel,
            name: r.name || '',
            level: r.level || '校级裁判',
            photo_url: r.photo_url || '',
          }
        : null;
    const refereeCrew = [
      makeRefObj(refMain, '主裁判', '主裁'),
      makeRefObj(refAr1, '第一助理裁判', '一助'),
      makeRefObj(refAr2, '第二助理裁判', '二助'),
      makeRefObj(refFourth, '第四官员', '四官'),
    ].filter(Boolean);
    const lu = lineupsByMatch.get(mid) || { home: [], away: [] };
    return {
      id: mid,
      archive_id: Number(m.archive_id),
      archive_title: arch ? arch.title : '',
      academic_year: arch ? arch.academic_year : '',
      half_time_minutes: arch && arch.half_time_minutes ? Number(arch.half_time_minutes) : 45,
      match_no: m.match_no || '',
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
      referee_id: m.referee_id ? Number(m.referee_id) : null,
      referee_name: refMain ? refMain.name : '',
      assistant_referee_1_id: m.assistant_referee_1_id ? Number(m.assistant_referee_1_id) : null,
      assistant_referee_1_name: refAr1 ? refAr1.name : '',
      assistant_referee_2_id: m.assistant_referee_2_id ? Number(m.assistant_referee_2_id) : null,
      assistant_referee_2_name: refAr2 ? refAr2.name : '',
      fourth_official_id: m.fourth_official_id ? Number(m.fourth_official_id) : null,
      fourth_official_name: refFourth ? refFourth.name : '',
      referee_crew: refereeCrew,
      status: m.status,
      notes: m.notes || '',
      sort_order: Number(m.sort_order || 0),
      events: eventsByMatch.get(mid) || [],
      lineups: lu,
    };
  });
}

// 计算两支球队历史交锋（H2H）与各自近 5 场状态
function computeMatchH2HAndForm(match) {
  const homeId = Number(match.home_team_id || 0);
  const awayId = Number(match.away_team_id || 0);
  if (!homeId || !awayId) {
    return {
      h2h: { total: 0, home_wins: 0, draws: 0, away_wins: 0, home_goals: 0, away_goals: 0, matches: [] },
      recent_form: { home: [], away: [] },
    };
  }

  const allCompleted = db.all(
    `SELECT m.id, m.archive_id, m.match_no, m.stage, m.round_name, m.match_time, m.venue,
            m.home_team_id, m.away_team_id, m.home_score, m.away_score,
            m.home_penalty_score, m.away_penalty_score,
            ht.name AS home_team_name, ht.logo_url AS home_team_logo,
            at.name AS away_team_name, at.logo_url AS away_team_logo,
            a.title AS archive_title, a.academic_year
     FROM matches m
     LEFT JOIN teams ht ON ht.id = m.home_team_id
     LEFT JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN archives a ON a.id = m.archive_id
     WHERE m.status = 'completed'
       AND (m.home_team_id IN (?, ?) OR m.away_team_id IN (?, ?))`,
    [homeId, awayId, homeId, awayId]
  );

  const sorted = allCompleted
    .map((r) => ({
      ...r,
      id: Number(r.id),
      archive_id: Number(r.archive_id),
      home_team_id: Number(r.home_team_id),
      away_team_id: Number(r.away_team_id),
      home_score: r.home_score !== null && r.home_score !== undefined ? Number(r.home_score) : 0,
      away_score: r.away_score !== null && r.away_score !== undefined ? Number(r.away_score) : 0,
      home_penalty_score:
        r.home_penalty_score !== null && r.home_penalty_score !== undefined ? Number(r.home_penalty_score) : null,
      away_penalty_score:
        r.away_penalty_score !== null && r.away_penalty_score !== undefined ? Number(r.away_penalty_score) : null,
      _sortKey: normalizeMatchTimeSortKey(r.match_time),
    }))
    .sort((a, b) => {
      if (a._sortKey && b._sortKey && a._sortKey !== b._sortKey) return b._sortKey.localeCompare(a._sortKey);
      if (a._sortKey && !b._sortKey) return -1;
      if (!a._sortKey && b._sortKey) return 1;
      return b.id - a.id;
    });

  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let homeGoals = 0;
  let awayGoals = 0;
  const h2hMatches = [];

  for (const r of sorted) {
    const isDirect =
      (r.home_team_id === homeId && r.away_team_id === awayId) ||
      (r.home_team_id === awayId && r.away_team_id === homeId);
    if (!isDirect) continue;
    const homeIsMatchHome = r.home_team_id === homeId;
    const hFor = homeIsMatchHome ? r.home_score : r.away_score;
    const aFor = homeIsMatchHome ? r.away_score : r.home_score;
    const hPen = homeIsMatchHome ? r.home_penalty_score : r.away_penalty_score;
    const aPen = homeIsMatchHome ? r.away_penalty_score : r.home_penalty_score;
    homeGoals += hFor;
    awayGoals += aFor;
    const res = getTeamOutcome(hFor, aFor, hPen, aPen);
    if (res === 'win') homeWins += 1;
    else if (res === 'loss') awayWins += 1;
    else draws += 1;

    h2hMatches.push({
      id: r.id,
      archive_id: r.archive_id,
      archive_title: r.archive_title || '',
      academic_year: r.academic_year || '',
      stage: r.stage || '',
      round_name: r.round_name || '',
      match_time: r.match_time || '',
      home_team_id: r.home_team_id,
      home_team_name: r.home_team_name || '主队',
      home_team_logo: r.home_team_logo || '',
      away_team_id: r.away_team_id,
      away_team_name: r.away_team_name || '客队',
      away_team_logo: r.away_team_logo || '',
      home_score: r.home_score,
      away_score: r.away_score,
      home_penalty_score: r.home_penalty_score,
      away_penalty_score: r.away_penalty_score,
      is_current: r.id === Number(match.id),
    });
  }

  const buildRecentForm = (tid) =>
    sorted
      .filter((r) => r.home_team_id === tid || r.away_team_id === tid)
      .slice(0, 5)
      .map((r) => {
        const isHome = r.home_team_id === tid;
        const gf = isHome ? r.home_score : r.away_score;
        const ga = isHome ? r.away_score : r.home_score;
        const pf = isHome ? r.home_penalty_score : r.away_penalty_score;
        const pa = isHome ? r.away_penalty_score : r.home_penalty_score;
        const res = getTeamOutcome(gf, ga, pf, pa);
        return {
          match_id: r.id,
          archive_title: r.archive_title || '',
          match_time: r.match_time || '',
          opponent_id: isHome ? r.away_team_id : r.home_team_id,
          opponent_name: isHome ? (r.away_team_name || '客队') : (r.home_team_name || '主队'),
          score_text: `${gf}:${ga}${pf !== null && pa !== null ? ` (${pf}:${pa})` : ''}`,
          result: res === 'win' ? 'W' : res === 'loss' ? 'L' : 'D',
        };
      });

  return {
    h2h: {
      total: h2hMatches.length,
      home_wins: homeWins,
      draws,
      away_wins: awayWins,
      home_goals: homeGoals,
      away_goals: awayGoals,
      matches: h2hMatches.slice(0, 15),
    },
    recent_form: {
      home: buildRecentForm(homeId),
      away: buildRecentForm(awayId),
    },
  };
}

function getMatchDetail(matchId) {
  const row = db.get('SELECT * FROM matches WHERE id = ?', [matchId]);
  if (!row) return null;
  const enriched = enrichMatchesList([row])[0];
  if (!enriched) return null;
  const arch = db.get('SELECT id, title, academic_year, event_type, event_status FROM archives WHERE id = ?', [
    enriched.archive_id,
  ]);
  const extra = computeMatchH2HAndForm(enriched);
  return {
    ...enriched,
    archive_title: (arch && arch.title) || enriched.archive_title || '',
    academic_year: (arch && arch.academic_year) || enriched.academic_year || '',
    event_type: (arch && arch.event_type) || '',
    event_status: (arch && arch.event_status) || '已结束',
    h2h: extra.h2h,
    recent_form: extra.recent_form,
  };
}

function getTeamDetail(teamId, options = {}) {
  const includePrivate = Boolean(options && options.includePrivate);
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
    category_teams_count: 0,
    total_teams_count: teamStatsMap.size,
    ranking_breakdown: [],
    history_results: [],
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

  const rosterPlayerIds = new Set(
    db.all('SELECT DISTINCT player_id FROM archive_rosters WHERE team_id = ?', [teamId]).map((r) => Number(r.player_id))
  );
  const targetTeamId = Number(teamId);
  const playerRows = db
    .all(
      `SELECT * FROM players
       ORDER BY CASE career_status WHEN '现役' THEN 0 ELSE 1 END, CAST(jersey_number AS INTEGER) ASC, name ASC`
    )
    .filter(
      (p) =>
        Number(p.college_team_id) === targetTeamId ||
        parseHometownTeamIds(p).includes(targetTeamId) ||
        rosterPlayerIds.has(Number(p.id))
    );

  const players = playerRows.map((p) => {
    const ps = playerStatsMap.get(Number(p.id)) || { goals: 0, assists: 0, honors_count: 0, yellow_cards: 0, red_cards: 0 };
    const item = {
      id: Number(p.id),
      name: p.name,
      photo_url: p.photo_url,
      jersey_number: p.jersey_number,
      career_status: p.career_status || '现役',
      is_special_athlete: Number(p.is_special_athlete) === 1,
      goals: ps.goals,
      assists: ps.assists,
      honors_count: ps.honors_count,
      yellow_cards: ps.yellow_cards,
      red_cards: ps.red_cards,
    };
    if (includePrivate) {
      item.student_id = p.student_id || '';
      item.class_name = p.class_name || '';
    }
    return item;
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
    name_en: row.name_en || '',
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
      category_teams_count: st.category_teams_count || 0,
      total_teams_count: st.total_teams_count || teamStatsMap.size,
    },
    ranking_breakdown: Array.isArray(st.ranking_breakdown) ? st.ranking_breakdown : [],
    history_results: Array.isArray(st.history_results) ? st.history_results : [],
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

function getPlayerDetail(playerId, options = {}) {
  const includePrivate = Boolean(options && options.includePrivate);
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
  const htIds = parseHometownTeamIds(row);
  const hometownTeams = htIds.length
    ? db
        .all(
          `SELECT id, name, logo_url, category FROM teams WHERE id IN (${htIds.map(() => '?').join(',')}) ORDER BY sort_order ASC, id ASC`,
          htIds
        )
        .map((t) => ({ id: Number(t.id), name: t.name, logo_url: t.logo_url || '', category: t.category }))
    : [];
  const hometownTeam = hometownTeams[0] || null;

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

  // 按赛事聚合该球员的进球记录（支持点击当届赛事展开查看每场比赛进了几球）
  const goalRows = db.all(
    `SELECT e.id, e.match_id, e.minute, e.extra_minute, e.event_type, e.team_id,
            m.archive_id, m.round_name, m.match_time, m.home_team_id, m.away_team_id,
            m.home_score, m.away_score,
            a.title AS archive_title, a.academic_year, a.event_date,
            ht.name AS home_team_name, at.name AS away_team_name,
            t.name AS team_name
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     LEFT JOIN archives a ON a.id = m.archive_id
     LEFT JOIN teams ht ON ht.id = m.home_team_id
     LEFT JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN teams t ON t.id = e.team_id
     WHERE e.player_id = ? AND e.event_type IN ('goal', 'penalty_goal') AND m.status = 'completed'
     ORDER BY a.academic_year DESC, a.event_date DESC, m.match_time ASC, e.minute ASC, e.extra_minute ASC, e.id ASC`,
    [playerId]
  );
  const goalArchMap = new Map();
  for (const g of goalRows) {
    const aid = Number(g.archive_id);
    if (!goalArchMap.has(aid)) {
      goalArchMap.set(aid, {
        archive_id: aid,
        archive_title: g.archive_title || '赛事',
        academic_year: g.academic_year || '',
        event_date: g.event_date || '',
        team_name: g.team_name || '',
        total_goals: 0,
        penalty_goals: 0,
        _matchMap: new Map(),
      });
    }
    const aEntry = goalArchMap.get(aid);
    aEntry.total_goals += 1;
    if (g.event_type === 'penalty_goal') aEntry.penalty_goals += 1;
    const mid = Number(g.match_id);
    if (!aEntry._matchMap.has(mid)) {
      aEntry._matchMap.set(mid, {
        match_id: mid,
        round_name: g.round_name || '',
        match_time: g.match_time || '',
        home_team_name: g.home_team_name || '主队',
        away_team_name: g.away_team_name || '客队',
        home_score: g.home_score !== null ? Number(g.home_score) : 0,
        away_score: g.away_score !== null ? Number(g.away_score) : 0,
        team_name: g.team_name || '',
        goals_count: 0,
        penalty_count: 0,
        goal_details: [],
      });
    }
    const mEntry = aEntry._matchMap.get(mid);
    mEntry.goals_count += 1;
    if (g.event_type === 'penalty_goal') mEntry.penalty_count += 1;
    mEntry.goal_details.push({
      minute_label: formatMinuteLabel(g.minute, g.extra_minute),
      is_penalty: g.event_type === 'penalty_goal',
    });
  }
  const goalRecordsByArchive = Array.from(goalArchMap.values()).map(({ _matchMap, ...rest }) => ({
    ...rest,
    matches: Array.from(_matchMap.values()),
  }));

  const rosters = db.all(
    `SELECT r.archive_id, r.team_id, r.jersey_number, r.position, r.is_captain, r.is_goalkeeper,
            a.title AS archive_title, a.academic_year, a.event_date, a.end_date,
            t.name AS team_name, t.logo_url AS team_logo
     FROM archive_rosters r
     INNER JOIN archives a ON a.id = r.archive_id
     LEFT JOIN teams t ON t.id = r.team_id
     WHERE r.player_id = ?
     ORDER BY a.academic_year DESC, a.event_date DESC`,
    [playerId]
  );

  // 按（赛事, 球队）聚合该球员的出场/首发次数（仅计入已完赛场次）
  const startsByArchTeam = new Map();
  const appsByArchTeam = new Map();
  const addArchTeamMatch = (mp, key, mid) => {
    if (!mp.has(key)) mp.set(key, new Set());
    mp.get(key).add(mid);
  };
  const playerArchLineups = db.all(
    `SELECT m.archive_id, ml.team_id, ml.match_id
     FROM match_lineups ml
     INNER JOIN matches m ON m.id = ml.match_id
     WHERE ml.player_id = ? AND m.status = 'completed'`,
    [playerId]
  );
  for (const lr of playerArchLineups) {
    const k = `${Number(lr.archive_id)}:${Number(lr.team_id)}`;
    addArchTeamMatch(startsByArchTeam, k, Number(lr.match_id));
    addArchTeamMatch(appsByArchTeam, k, Number(lr.match_id));
  }
  const playerArchSubs = db.all(
    `SELECT m.archive_id, e.team_id, e.match_id
     FROM match_events e
     INNER JOIN matches m ON m.id = e.match_id
     WHERE e.player_id = ? AND e.event_type = 'substitution' AND m.status = 'completed'`,
    [playerId]
  );
  for (const sr of playerArchSubs) {
    const k = `${Number(sr.archive_id)}:${Number(sr.team_id)}`;
    addArchTeamMatch(appsByArchTeam, k, Number(sr.match_id));
  }

  const detailObj = {
    id: Number(row.id),
    name: row.name,
    photo_url: row.photo_url,
    jersey_number: row.jersey_number,
    career_status: row.career_status || '现役',
    is_special_athlete: Number(row.is_special_athlete) === 1,
    bio: row.bio,
    college_team: collegeTeam
      ? { id: Number(collegeTeam.id), name: collegeTeam.name, logo_url: collegeTeam.logo_url, category: collegeTeam.category }
      : null,
    hometown_team: hometownTeam,
    hometown_teams: hometownTeams,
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
      appearances: ps.appearances || 0,
      starts: ps.starts || 0,
      honors_count: ps.honors_count,
      tournaments_count: ps.tournaments_count,
    },
    match_events: matchEvents,
    goal_records_by_archive: goalRecordsByArchive,
    rosters: rosters.map((r) => {
      const ak = `${Number(r.archive_id)}:${Number(r.team_id)}`;
      return {
        archive_id: Number(r.archive_id),
        archive_title: r.archive_title,
        academic_year: r.academic_year,
        event_date: r.event_date,
        end_date: r.end_date || '',
        team_id: Number(r.team_id),
        team_name: r.team_name || '',
        team_logo: r.team_logo || '',
        jersey_number: r.jersey_number || row.jersey_number || '',
        is_captain: Number(r.is_captain || 0) === 1,
        is_goalkeeper: Number(r.is_goalkeeper || 0) === 1,
        appearances: appsByArchTeam.has(ak) ? appsByArchTeam.get(ak).size : 0,
        starts: startsByArchTeam.has(ak) ? startsByArchTeam.get(ak).size : 0,
      };
    }),
  };
  if (includePrivate) {
    detailObj.student_id = row.student_id || '';
    detailObj.class_name = row.class_name || '';
  }
  return detailObj;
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
    `SELECT r.id, r.team_id, r.player_id, r.jersey_number, r.is_captain, r.is_goalkeeper,
            p.name AS player_name, p.student_id, p.class_name, p.photo_url, p.career_status,
            p.is_special_athlete, p.jersey_number AS default_jersey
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
    const item = {
      id: Number(r.id),
      team_id: tid,
      player_id: Number(r.player_id),
      player_name: r.player_name,
      photo_url: r.photo_url || '',
      career_status: r.career_status || '现役',
      is_special_athlete: Number(r.is_special_athlete) === 1,
      is_captain: Number(r.is_captain) === 1,
      is_goalkeeper: Number(r.is_goalkeeper) === 1,
      jersey_number: r.jersey_number || r.default_jersey || '',
    };
    if (includePrivateContact) {
      item.student_id = r.student_id || '';
      item.class_name = r.class_name || '';
    }
    rosterByTeam.get(tid).push(item);
  }

  const officialsByTeam = new Map();
  for (const o of officialRows) {
    const tid = Number(o.team_id);
    if (!officialsByTeam.has(tid)) officialsByTeam.set(tid, []);
    const offItem = {
      id: Number(o.id),
      archive_id: Number(o.archive_id),
      team_id: tid,
      role: o.role || '领队',
      name: o.name || '',
      photo_url: o.photo_url || '',
      sort_order: Number(o.sort_order || 0),
    };
    if (includePrivateContact) {
      offItem.student_id = o.student_id || '';
      offItem.class_name = o.class_name || '';
      offItem.contact = o.contact || '';
    }
    officialsByTeam.get(tid).push(offItem);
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
  const playerSpecialMap = new Map();
  for (const pr of db.all('SELECT id, photo_url, jersey_number, is_special_athlete FROM players')) {
    const pid = Number(pr.id);
    playerPhotoMap.set(pid, pr.photo_url || '');
    playerDefaultJerseyMap.set(pid, pr.jersey_number || '');
    playerSpecialMap.set(pid, Number(pr.is_special_athlete) === 1);
  }
  const rosterJerseyMap = new Map();
  for (const rr of rosterRows) {
    const pid = Number(rr.player_id);
    const jn = rr.jersey_number || rr.default_jersey || '';
    if (jn) rosterJerseyMap.set(pid, jn);
  }
  const getPlayerPhoto = (pid) => playerPhotoMap.get(Number(pid)) || '';
  const getPlayerSpecial = (pid) => Boolean(playerSpecialMap.get(Number(pid)));
  const getPlayerJersey = (pid, evJersey) =>
    evJersey || rosterJerseyMap.get(Number(pid)) || playerDefaultJerseyMap.get(Number(pid)) || '';

  const scorerMap = new Map();
  const assisterMap = new Map();
  const playerCardMap = new Map();
  const teamCardMap = new Map();
  const matchById = new Map(matches.map((m) => [Number(m.id), m]));

  const makeMatchBrief = (m) => ({
    match_id: Number(m.id),
    match_no: m.match_no || '',
    stage: m.stage || '',
    round_name: m.round_name || '',
    match_time: m.match_time || '',
    home_team_id: Number(m.home_team_id || 0),
    home_team_name: m.home_team_name || '主队',
    away_team_id: Number(m.away_team_id || 0),
    away_team_name: m.away_team_name || '客队',
    home_score: m.home_score !== null && m.home_score !== undefined ? Number(m.home_score) : 0,
    away_score: m.away_score !== null && m.away_score !== undefined ? Number(m.away_score) : 0,
  });

  const completedCardEvents = [];
  const rawCardsByMatchPlayer = new Map();
  for (const m of matches) {
    if (m.status !== 'completed') continue;
    for (const ev of m.events) {
      if ((ev.event_type === 'goal' || ev.event_type === 'penalty_goal') && ev.player_id) {
        const cur = scorerMap.get(ev.player_id) || {
          player_id: ev.player_id,
          player_name: ev.player_name,
          photo_url: getPlayerPhoto(ev.player_id),
          jersey_number: getPlayerJersey(ev.player_id, ev.player_jersey),
          is_special_athlete: getPlayerSpecial(ev.player_id),
          team_id: ev.team_id,
          team_name: ev.team_name,
          goals: 0,
          penalties: 0,
          _matchMap: new Map(),
        };
        cur.goals += 1;
        if (ev.event_type === 'penalty_goal') cur.penalties += 1;
        const mid = Number(m.id);
        let sm = cur._matchMap.get(mid);
        if (!sm) {
          sm = {
            ...makeMatchBrief(m),
            goals_count: 0,
            penalty_count: 0,
            details: [],
          };
          cur._matchMap.set(mid, sm);
        }
        sm.goals_count += 1;
        if (ev.event_type === 'penalty_goal') sm.penalty_count += 1;
        sm.details.push({
          minute_label: ev.minute_label || formatMinuteLabel(ev.minute, ev.extra_minute, ev.is_halftime),
          is_penalty: ev.event_type === 'penalty_goal',
        });
        scorerMap.set(ev.player_id, cur);

        if (ev.related_player_id) {
          const ac = assisterMap.get(ev.related_player_id) || {
            player_id: ev.related_player_id,
            player_name: ev.related_player_name,
            photo_url: getPlayerPhoto(ev.related_player_id),
            jersey_number: getPlayerJersey(ev.related_player_id, ev.related_player_jersey),
            is_special_athlete: getPlayerSpecial(ev.related_player_id),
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
          is_special_athlete: getPlayerSpecial(ev.player_id),
          team_id: ev.team_id,
          team_name: ev.team_name,
          assists: 0,
        };
        ac.assists += 1;
        assisterMap.set(ev.player_id, ac);
      } else if (ev.event_type === 'yellow_card' || ev.event_type === 'second_yellow_red' || ev.event_type === 'red_card') {
        completedCardEvents.push(ev);
        const mpKey = `${Number(m.id)}:${Number(ev.player_id || 0)}`;
        if (!rawCardsByMatchPlayer.has(mpKey)) rawCardsByMatchPlayer.set(mpKey, []);
        rawCardsByMatchPlayer.get(mpKey).push(ev);
      }
    }
  }

  for (const c of aggregateNormalizedCards(completedCardEvents)) {
    if (c.yellow <= 0 && c.red <= 0) continue;
    const ev = c.sample || {};
    const m = matchById.get(Number(c.match_id));
    const rawList = rawCardsByMatchPlayer.get(`${Number(c.match_id)}:${Number(c.player_id || 0)}`) || (ev.event_type ? [ev] : []);
    const cardDetails = [];
    if (c.second_yellow_red > 0) {
      let remYellow = c.yellow;
      for (const re of rawList) {
        const minLbl = re.minute_label || formatMinuteLabel(re.minute, re.extra_minute, re.is_halftime);
        if (re.event_type === 'second_yellow_red' || re.event_type === 'red_card') {
          cardDetails.push({ event_type: re.event_type, minute_label: minLbl });
        } else if (re.event_type === 'yellow_card' && remYellow > 0) {
          cardDetails.push({ event_type: 'yellow_card', minute_label: minLbl });
          remYellow -= 1;
        }
      }
    } else {
      for (const re of rawList) {
        const minLbl = re.minute_label || formatMinuteLabel(re.minute, re.extra_minute, re.is_halftime);
        cardDetails.push({ event_type: re.event_type, minute_label: minLbl });
      }
    }

    if (c.player_id) {
      const pc = playerCardMap.get(c.player_id) || {
        player_id: c.player_id,
        player_name: ev.player_name || '',
        photo_url: getPlayerPhoto(c.player_id),
        jersey_number: getPlayerJersey(c.player_id, ev.player_jersey),
        is_special_athlete: getPlayerSpecial(c.player_id),
        team_id: c.team_id,
        team_name: ev.team_name || '',
        yellow_cards: 0,
        red_cards: 0,
        _matchMap: new Map(),
      };
      pc.yellow_cards += c.yellow;
      pc.red_cards += c.red;
      if (m) {
        const mid = Number(m.id);
        let pm = pc._matchMap.get(mid);
        if (!pm) {
          pm = {
            ...makeMatchBrief(m),
            yellow_cards: 0,
            red_cards: 0,
            details: [],
          };
          pc._matchMap.set(mid, pm);
        }
        pm.yellow_cards += c.yellow;
        pm.red_cards += c.red;
        pm.details.push(...cardDetails);
      }
      playerCardMap.set(c.player_id, pc);
    }
    if (c.team_id) {
      const tInfo = teamInfoMap.get(c.team_id);
      const tc = teamCardMap.get(c.team_id) || {
        team_id: c.team_id,
        team_name: ev.team_name || (tInfo ? tInfo.name : ''),
        team_logo: tInfo ? tInfo.logo_url : '',
        yellow_cards: 0,
        red_cards: 0,
        _matchMap: new Map(),
      };
      tc.yellow_cards += c.yellow;
      tc.red_cards += c.red;
      if (m) {
        const mid = Number(m.id);
        let tm = tc._matchMap.get(mid);
        if (!tm) {
          tm = {
            ...makeMatchBrief(m),
            yellow_cards: 0,
            red_cards: 0,
            players: [],
          };
          tc._matchMap.set(mid, tm);
        }
        tm.yellow_cards += c.yellow;
        tm.red_cards += c.red;
        tm.players.push({
          player_id: c.player_id || 0,
          player_name: ev.player_name || '',
          jersey_number: c.player_id ? getPlayerJersey(c.player_id, ev.player_jersey) : '',
          is_special_athlete: c.player_id ? getPlayerSpecial(c.player_id) : false,
          yellow_cards: c.yellow,
          red_cards: c.red,
          details: cardDetails,
        });
      }
      teamCardMap.set(c.team_id, tc);
    }
  }

  const finalizeMatchMap = (mp) =>
    Array.from(mp.values()).sort(
      (a, b) => String(a.match_time || '').localeCompare(String(b.match_time || '')) || Number(a.match_id) - Number(b.match_id)
    );

  const topScorers = Array.from(scorerMap.values())
    .sort((a, b) => b.goals - a.goals || a.penalties - b.penalties)
    .map(({ _matchMap, ...rest }) => ({ ...rest, matches: finalizeMatchMap(_matchMap) }));
  const topAssisters = Array.from(assisterMap.values())
    .sort((a, b) => b.assists - a.assists);
  const playerCards = Array.from(playerCardMap.values())
    .sort((a, b) => b.red_cards - a.red_cards || b.yellow_cards - a.yellow_cards)
    .map(({ _matchMap, ...rest }) => ({ ...rest, matches: finalizeMatchMap(_matchMap) }));
  const teamCards = Array.from(teamCardMap.values())
    .sort((a, b) => b.red_cards - a.red_cards || b.yellow_cards - a.yellow_cards)
    .map(({ _matchMap, ...rest }) => ({ ...rest, matches: finalizeMatchMap(_matchMap) }));

  // 读取赛事配置（小组前 N 名晋级、黄牌停赛阈值、赛事状态、淘汰赛赛程图配置、冠亚季军）
  const archMetaRow = db.get(
    `SELECT event_status, group_advance_count, yellow_suspend_threshold, knockout_config_json,
            champion_team_id, runner_up_team_id, third_place_team_id,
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
    const groupMatchesMap = new Map();
    const groupCardEventsMap = new Map();
    for (const m of matches) {
      if (m.status !== 'completed' || isKnockoutMatch(m)) continue;
      for (const [gName, rowsMap] of groupMap.entries()) {
        const h = rowsMap.get(m.home_team_id);
        const a = rowsMap.get(m.away_team_id);
        if (!h || !a) continue;
        if (!groupMatchesMap.has(gName)) groupMatchesMap.set(gName, []);
        groupMatchesMap.get(gName).push(m);
        if (!groupCardEventsMap.has(gName)) groupCardEventsMap.set(gName, new Map());
        const gEvByTeam = groupCardEventsMap.get(gName);
        for (const ev of m.events || []) {
          if (ev.event_type === 'yellow_card' || ev.event_type === 'second_yellow_red' || ev.event_type === 'red_card') {
            if (!gEvByTeam.has(ev.team_id)) gEvByTeam.set(ev.team_id, []);
            gEvByTeam.get(ev.team_id).push(ev);
          }
        }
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
      const gEvByTeam = groupCardEventsMap.get(gName) || new Map();
      const rows = Array.from(groupMap.get(gName).values()).map((r) => ({
        ...r,
        goal_diff: r.goals_for - r.goals_against,
        fair_play_points: computeFairPlayPoints(gEvByTeam.get(r.team_id) || []),
      }));
      const sortedRows = sortGroupStandingsRows(rows, groupMatchesMap.get(gName) || []);
      groupStandings.push({
        group_name: gName,
        advance_count: groupAdvanceCount,
        rows: applyQualificationStatus(sortedRows, gTeamSet),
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
      const lgEvByTeam = new Map();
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
        for (const ev of m.events || []) {
          if (ev.event_type === 'yellow_card' || ev.event_type === 'second_yellow_red' || ev.event_type === 'red_card') {
            if (!lgEvByTeam.has(ev.team_id)) lgEvByTeam.set(ev.team_id, []);
            lgEvByTeam.get(ev.team_id).push(ev);
          }
        }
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
      const rows = Array.from(rowsMap.values()).map((r) => ({
        ...r,
        goal_diff: r.goals_for - r.goals_against,
        fair_play_points: computeFairPlayPoints(lgEvByTeam.get(r.team_id) || []),
      }));
      const sortedRows = sortGroupStandingsRows(rows, leagueMatches);
      groupStandings.push({
        group_name: '积分榜',
        advance_count: groupAdvanceCount,
        rows: applyQualificationStatus(sortedRows, gTeamSet),
      });
    }
  }

  // 解析淘汰赛对阵图配置并自动关联实时比赛比分与球队信息（复用上方构建的 matchById 索引）
  const rawKo = safeJsonParse((archMetaRow && archMetaRow.knockout_config_json) || '{}', {});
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
        match_no: m.match_no || '',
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

  // 解析赛事固定个人奖项（金靴奖 & FMVP，优先读取本届参赛名单球衣号码）
  const resolveAward = (tid, pid) => {
    if (!pid) return null;
    const p = db.get('SELECT id, name, photo_url, jersey_number, is_special_athlete FROM players WHERE id = ?', [pid]);
    if (!p) return null;
    const t = tid ? db.get('SELECT id, name, logo_url FROM teams WHERE id = ?', [tid]) : null;
    const rosterNum = rosterJerseyMap.get(Number(p.id)) || '';
    return {
      player_id: Number(p.id),
      player_name: p.name,
      photo_url: p.photo_url || '',
      jersey_number: rosterNum || p.jersey_number || '',
      is_special_athlete: Number(p.is_special_athlete) === 1,
      team_id: t ? Number(t.id) : null,
      team_name: t ? t.name : '',
      team_logo: t ? t.logo_url || '' : '',
    };
  };

  // 计算本届赛事完整球队名次（冠军、亚军、季军、第四名、第五名...）
  const allArchiveCardEventsByTeam = new Map();
  for (const m of matches) {
    if (m.status !== 'completed') continue;
    for (const ev of m.events || []) {
      if (ev.event_type === 'yellow_card' || ev.event_type === 'second_yellow_red' || ev.event_type === 'red_card') {
        if (!allArchiveCardEventsByTeam.has(ev.team_id)) allArchiveCardEventsByTeam.set(ev.team_id, []);
        allArchiveCardEventsByTeam.get(ev.team_id).push(ev);
      }
    }
  }
  const teamRankings = computeArchiveFinalStandings(
    archMetaRow,
    teamsList,
    matches,
    rawKo,
    allTeamBasicMap,
    allArchiveCardEventsByTeam
  );

  // 计算本届赛事纪律停赛与黄牌预警（红牌/双黄变一红停赛 1 场；累计 N 张黄牌停赛 1 场，N=0 关闭）
  const yellowThreshold =
    archMetaRow && archMetaRow.yellow_suspend_threshold !== null && archMetaRow.yellow_suspend_threshold !== undefined
      ? Math.max(0, Math.min(10, Number(archMetaRow.yellow_suspend_threshold)))
      : 2;

  const disciplineState = new Map();
  const completedChronological = matches
    .filter((m) => m.status === 'completed')
    .sort((a, b) => {
      const ka = normalizeMatchTimeSortKey(a.match_time);
      const kb = normalizeMatchTimeSortKey(b.match_time);
      if (ka && kb && ka !== kb) return ka.localeCompare(kb);
      const na = parseInt(a.match_no, 10);
      const nb = parseInt(b.match_no, 10);
      if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
      return a.id - b.id;
    });

  for (const m of completedChronological) {
    // 1) 本场参赛球队中此前处于停赛状态的球员自动执行 1 场停赛
    for (const st of disciplineState.values()) {
      if ((st.team_id === m.home_team_id || st.team_id === m.away_team_id) && st.pending_suspensions > 0) {
        st.pending_suspensions = Math.max(0, st.pending_suspensions - 1);
      }
    }
    // 2) 应用本场红黄牌（双黄变一红按 1 张红牌计，不重复叠黄牌）
    const cardEvents = (m.events || []).filter(
      (ev) => ev.event_type === 'yellow_card' || ev.event_type === 'second_yellow_red' || ev.event_type === 'red_card'
    );
    for (const c of aggregateNormalizedCards(cardEvents)) {
      if (!c.player_id) continue;
      const key = `${Number(c.team_id)}:${Number(c.player_id)}`;
      let st = disciplineState.get(key);
      if (!st) {
        const teamMeta = allTeamBasicMap.get(Number(c.team_id)) || null;
        const ev = c.sample || {};
        st = {
          player_id: Number(c.player_id),
          player_name: ev.player_name || '球员',
          photo_url: getPlayerPhoto(c.player_id),
          jersey_number: getPlayerJersey(c.player_id, ev.player_jersey),
          is_special_athlete: getPlayerSpecial(c.player_id),
          team_id: Number(c.team_id),
          team_name: (teamMeta && teamMeta.name) || ev.team_name || '',
          team_logo: (teamMeta && teamMeta.logo_url) || '',
          yellow_cycle: 0,
          total_yellows: 0,
          total_reds: 0,
          pending_suspensions: 0,
          reason: '',
          trigger_type: '',
          trigger_match: null,
        };
        disciplineState.set(key, st);
      }
      if (c.red > 0) {
        st.total_reds += c.red;
        st.pending_suspensions += c.red;
        st.reason = c.second_yellow_red > 0 ? '双黄变一红停赛' : '红牌停赛';
        st.trigger_type = 'red';
        st.trigger_match = makeMatchBrief(m);
      }
      if (c.yellow > 0) {
        st.total_yellows += c.yellow;
        st.yellow_cycle += c.yellow;
        if (yellowThreshold > 0 && st.yellow_cycle >= yellowThreshold) {
          const times = Math.floor(st.yellow_cycle / yellowThreshold);
          st.pending_suspensions += times;
          st.yellow_cycle = st.yellow_cycle % yellowThreshold;
          st.reason = `累计 ${yellowThreshold} 张黄牌停赛`;
          st.trigger_type = 'yellow';
          st.trigger_match = makeMatchBrief(m);
        }
      }
    }
  }

  const suspendedList = [];
  const warnedList = [];
  for (const st of disciplineState.values()) {
    if (st.pending_suspensions > 0) {
      suspendedList.push({
        player_id: st.player_id,
        player_name: st.player_name,
        photo_url: st.photo_url,
        jersey_number: st.jersey_number,
        is_special_athlete: st.is_special_athlete,
        team_id: st.team_id,
        team_name: st.team_name,
        team_logo: st.team_logo,
        matches_remaining: st.pending_suspensions,
        reason: st.reason,
        trigger_type: st.trigger_type || (/红牌|双黄/.test(st.reason || '') ? 'red' : 'yellow'),
        trigger_match: st.trigger_match,
      });
    } else if (yellowThreshold > 1 && st.yellow_cycle === yellowThreshold - 1) {
      warnedList.push({
        player_id: st.player_id,
        player_name: st.player_name,
        photo_url: st.photo_url,
        jersey_number: st.jersey_number,
        is_special_athlete: st.is_special_athlete,
        team_id: st.team_id,
        team_name: st.team_name,
        team_logo: st.team_logo,
        active_yellows: st.yellow_cycle,
        threshold: yellowThreshold,
        reason: `已累计 ${st.yellow_cycle} 黄，再得 1 黄停赛`,
      });
    }
  }
  suspendedList.sort((a, b) => a.team_name.localeCompare(b.team_name, 'zh-CN') || a.player_name.localeCompare(b.player_name, 'zh-CN'));
  warnedList.sort((a, b) => a.team_name.localeCompare(b.team_name, 'zh-CN') || a.player_name.localeCompare(b.player_name, 'zh-CN'));

  const discipline = {
    yellow_suspend_threshold: yellowThreshold,
    suspended: suspendedList,
    warned: warnedList,
  };

  const personalAwards = archMetaRow
    ? {
        golden_boot: resolveAward(archMetaRow.golden_boot_team_id, archMetaRow.golden_boot_player_id),
        fmvp: resolveAward(archMetaRow.fmvp_team_id, archMetaRow.fmvp_player_id),
      }
    : { golden_boot: null, fmvp: null };

  return {
    event_status: (archMetaRow && archMetaRow.event_status) || '已结束',
    teams: teamsList,
    matches,
    top_scorers: topScorers,
    top_assisters: topAssisters,
    player_cards: playerCards,
    team_cards: teamCards,
    group_advance_count: groupAdvanceCount,
    yellow_suspend_threshold: yellowThreshold,
    group_standings: groupStandings,
    team_rankings: teamRankings,
    knockout: knockoutConfig,
    personal_awards: personalAwards,
    discipline,
  };
}

// 跨赛事比赛日历数据（支持按月份、场地与状态筛选）
function getPublicCalendarData(filters = {}) {
  const monthFilter = String(filters.month || '').trim();
  const venueFilter = String(filters.venue || '').trim();
  const statusFilter = String(filters.status || '').trim();

  const rows = db.all(
    `SELECT m.id, m.archive_id, m.match_no, m.stage, m.round_name, m.match_time, m.venue,
            m.home_team_id, m.away_team_id, m.home_score, m.away_score,
            m.home_penalty_score, m.away_penalty_score, m.status, m.notes,
            ht.name AS home_team_name, ht.logo_url AS home_team_logo,
            at.name AS away_team_name, at.logo_url AS away_team_logo,
            a.title AS archive_title, a.academic_year, a.event_type
     FROM matches m
     LEFT JOIN teams ht ON ht.id = m.home_team_id
     LEFT JOIN teams at ON at.id = m.away_team_id
     LEFT JOIN archives a ON a.id = m.archive_id`
  );

  const monthSet = new Set();
  const venueSet = new Set([
    '兴庆校区-东南足球场',
    '兴庆校区-西南足球场',
    '创新港校区-1号巨构东侧足球场',
  ]);

  const parsed = rows.map((r) => {
    const sortKey = normalizeMatchTimeSortKey(r.match_time);
    const dateStr = sortKey ? sortKey.slice(0, 10) : '';
    const monthStr = dateStr ? dateStr.slice(0, 7) : '';
    if (monthStr) monthSet.add(monthStr);
    const venueStr = String(r.venue || '').trim();
    if (venueStr) venueSet.add(venueStr);
    return {
      id: Number(r.id),
      archive_id: Number(r.archive_id),
      archive_title: r.archive_title || '',
      academic_year: r.academic_year || '',
      event_type: r.event_type || '',
      match_no: r.match_no || '',
      stage: r.stage || '',
      round_name: r.round_name || '',
      match_time: r.match_time || '',
      date_str: dateStr,
      month_str: monthStr,
      venue: venueStr,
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
      notes: r.notes || '',
      _sortKey: sortKey,
    };
  });

  const filtered = parsed
    .filter((m) => {
      if (monthFilter && monthFilter !== 'all' && m.month_str !== monthFilter) return false;
      if (venueFilter && venueFilter !== '全部') {
        if (venueFilter === '其他') {
          if (
            m.venue === '兴庆校区-东南足球场' ||
            m.venue === '兴庆校区-西南足球场' ||
            m.venue === '创新港校区-1号巨构东侧足球场'
          ) {
            return false;
          }
        } else if (m.venue !== venueFilter) {
          return false;
        }
      }
      if (statusFilter === 'scheduled' && m.status !== 'scheduled') return false;
      if (statusFilter === 'completed' && m.status !== 'completed') return false;
      return true;
    })
    .sort((a, b) => {
      if (a._sortKey && b._sortKey && a._sortKey !== b._sortKey) return a._sortKey.localeCompare(b._sortKey);
      if (a._sortKey && !b._sortKey) return -1;
      if (!a._sortKey && b._sortKey) return 1;
      return a.id - b.id;
    })
    .map(({ _sortKey, ...rest }) => rest);

  const months = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  const venues = Array.from(venueSet);
  const scheduledCount = filtered.filter((m) => m.status !== 'completed').length;
  const completedCount = filtered.length - scheduledCount;

  return {
    items: filtered,
    months,
    venues,
    summary: {
      total: filtered.length,
      scheduled: scheduledCount,
      completed: completedCount,
    },
  };
}

// 公开裁判员详情与历史执裁场次（严格不暴露学号与联系方式等隐私字段；执裁记录严格按时间从近到远排列）
function getPublicRefereeDetail(refereeId) {
  const rid = Number(refereeId);
  if (!Number.isInteger(rid) || rid <= 0) return null;
  const row = db.get(
    'SELECT id, name, level, photo_url, status, notes FROM referees WHERE id = ?',
    [rid]
  );
  if (!row) return null;

  const rawMatches = db.all(
    `SELECT * FROM matches
     WHERE referee_id = ? OR assistant_referee_1_id = ? OR assistant_referee_2_id = ? OR fourth_official_id = ?`,
    [rid, rid, rid, rid]
  );
  const enriched = enrichMatchesList(rawMatches);

  // 严格按比赛时间从近到远排序（空时间排最后，同时间按 id 倒序）
  const parseTimeKey = (str) => {
    const s = String(str || '').trim();
    if (!s) return -1;
    const normalized = s.replace(/\//g, '-').replace(' ', 'T');
    const ms = Date.parse(normalized);
    if (!Number.isNaN(ms)) return ms;
    return 0;
  };
  enriched.sort((a, b) => {
    const ta = parseTimeKey(a.match_time);
    const tb = parseTimeKey(b.match_time);
    if (tb !== ta) return tb - ta;
    const cmp = String(b.match_time || '').localeCompare(String(a.match_time || ''));
    if (cmp !== 0) return cmp;
    return Number(b.id) - Number(a.id);
  });

  const archStatusMap = new Map(
    db.all('SELECT id, event_status FROM archives').map((a) => [Number(a.id), a.event_status || '已结束'])
  );

  let mainCount = 0;
  let ar1Count = 0;
  let ar2Count = 0;
  let fourthCount = 0;
  let completedCount = 0;
  let upcomingCount = 0;
  let mainCompletedCount = 0;
  let yellowIssued = 0;
  let secondYellowRedIssued = 0;
  let redIssued = 0;

  const tourMap = new Map();

  const matches = enriched.map((m) => {
    const roles = [];
    const isMain = Number(m.referee_id) === rid;
    if (isMain) {
      roles.push('主裁判');
      mainCount += 1;
    }
    if (Number(m.assistant_referee_1_id) === rid) {
      roles.push('第一助理裁判');
      ar1Count += 1;
    }
    if (Number(m.assistant_referee_2_id) === rid) {
      roles.push('第二助理裁判');
      ar2Count += 1;
    }
    if (Number(m.fourth_official_id) === rid) {
      roles.push('第四官员');
      fourthCount += 1;
    }

    if (m.status === 'completed') {
      completedCount += 1;
      if (isMain) {
        mainCompletedCount += 1;
        for (const ev of m.events || []) {
          if (ev.event_type === 'yellow_card') yellowIssued += 1;
          else if (ev.event_type === 'second_yellow_red') secondYellowRedIssued += 1;
          else if (ev.event_type === 'red_card') redIssued += 1;
        }
      }
    } else {
      upcomingCount += 1;
    }

    if (m.archive_id) {
      if (!tourMap.has(m.archive_id)) {
        tourMap.set(m.archive_id, {
          archive_id: m.archive_id,
          archive_title: m.archive_title || '校园足球赛事',
          academic_year: m.academic_year || '',
          event_status: archStatusMap.get(m.archive_id) || '已结束',
          matches_count: 0,
          roles_set: new Set(),
        });
      }
      const tEntry = tourMap.get(m.archive_id);
      tEntry.matches_count += 1;
      roles.forEach((rl) => tEntry.roles_set.add(rl));
    }

    return {
      ...m,
      referee_role: roles.join(' / '),
    };
  });

  const roleOrder = { 主裁判: 1, 第一助理裁判: 2, 第二助理裁判: 3, 第四官员: 4 };
  const tournaments = Array.from(tourMap.values())
    .map((t) => ({
      archive_id: t.archive_id,
      archive_title: t.archive_title,
      academic_year: t.academic_year,
      event_status: t.event_status,
      matches_count: t.matches_count,
      roles: Array.from(t.roles_set).sort((a, b) => (roleOrder[a] || 9) - (roleOrder[b] || 9)),
    }))
    .sort((a, b) => String(b.academic_year).localeCompare(String(a.academic_year)) || b.archive_id - a.archive_id);

  const totalCardsIssued = yellowIssued + secondYellowRedIssued + redIssued;
  const avgCardsPerMatch = mainCompletedCount > 0 ? Number((totalCardsIssued / mainCompletedCount).toFixed(2)) : 0;

  return {
    id: Number(row.id),
    name: row.name || '',
    level: row.level || '校级裁判',
    photo_url: row.photo_url || '',
    status: row.status || '在任',
    notes: row.notes || '',
    stats: {
      main_count: mainCount,
      assistant_1_count: ar1Count,
      assistant_2_count: ar2Count,
      assistant_count: ar1Count + ar2Count,
      fourth_count: fourthCount,
      total_count: matches.length,
      completed_count: completedCount,
      upcoming_count: upcomingCount,
      tournaments_count: tournaments.length,
      main_completed_count: mainCompletedCount,
      yellow_cards_issued: yellowIssued,
      second_yellow_red_issued: secondYellowRedIssued,
      red_cards_issued: redIssued,
      avg_cards_per_match: avgCardsPerMatch,
    },
    tournaments,
    matches,
  };
}

module.exports = {
  EVENT_TYPE_LABELS,
  parseHometownTeamIds,
  computeFairPlayPoints,
  formatMinuteLabel,
  getAllTeamStatsMap,
  getTeamRankingsList,
  getAllPlayerStatsMap,
  enrichMatchesList,
  getHomeMatchTickerData,
  getMatchDetail,
  getTeamDetail,
  getPlayerDetail,
  getPublicRefereeDetail,
  getArchiveCompetitionData,
  getPublicCalendarData,
};
