/* =========================================================
   西交大足协官网 - 赛事纵向列表、左右时间轴、积分红黄牌榜、球队与球员模块
   ========================================================= */
(function (global) {
  const { apiFetch, escapeHtml } = global.AppApi;

  function formatDateRange(startDate, endDate) {
    const s = String(startDate || '').trim();
    const e = String(endDate || '').trim();
    if (s && e && e !== s) return `${s} 至 ${e}`;
    return s || e || '待定';
  }

  function normalizeMatchTimeKey(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const dMatch = str.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (!dMatch) return str;
    const datePart = `${dMatch[1]}-${dMatch[2].padStart(2, '0')}-${dMatch[3].padStart(2, '0')}`;
    const tMatch = str.match(/(\d{1,2}):(\d{2})/);
    const timePart = tMatch ? `${tMatch[1].padStart(2, '0')}:${tMatch[2]}` : '00:00';
    return `${datePart} ${timePart}`;
  }

  function sortMatchesDesc(list) {
    return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
      const ka = normalizeMatchTimeKey(a && a.match_time);
      const kb = normalizeMatchTimeKey(b && b.match_time);
      if (ka && kb && ka !== kb) return kb.localeCompare(ka);
      if (ka && !kb) return -1;
      if (!ka && kb) return 1;
      return Number((b && b.id) || 0) - Number((a && a.id) || 0);
    });
  }

  const INITIAL_MATCHES_VISIBLE = 5;
  const LOAD_MORE_MATCHES_STEP = 6;

  function getEventIcon(type) {
    if (type === 'goal') return '⚽';
    if (type === 'penalty_goal') return '🎯';
    if (type === 'own_goal') return '🥅';
    if (type === 'penalty_miss') return '❌';
    if (type === 'assist') return '👟';
    if (type === 'yellow_card') return '🟨';
    if (type === 'red_card') return '🟥';
    if (type === 'substitution') return '🔄';
    return '•';
  }

  function formatEventDescriptionHtml(ev) {
    const pNum = ev.player_jersey
      ? `<span style="color:var(--xjtu-blue);font-weight:800;margin-right:3px;">#${escapeHtml(ev.player_jersey)}</span>`
      : '';
    const rNum = ev.related_player_jersey
      ? `<span style="color:var(--xjtu-blue);font-weight:700;margin-right:2px;">#${escapeHtml(ev.related_player_jersey)}</span>`
      : '';
    const pLink = ev.player_id
      ? `${pNum}<a href="#/players/${ev.player_id}" style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(ev.player_name || '球员')}</a>`
      : `${pNum}<strong>${escapeHtml(ev.player_name || '球员')}</strong>`;
    const rLink = ev.related_player_id
      ? `${rNum}<a href="#/players/${ev.related_player_id}" style="font-weight:600;color:var(--xjtu-blue);">${escapeHtml(ev.related_player_name || '球员')}</a>`
      : ev.related_player_name
      ? `${rNum}<span>${escapeHtml(ev.related_player_name)}</span>`
      : '';

    let detail = '';
    if (ev.event_type === 'goal') {
      detail = `${pLink} 进球${rLink ? ` <span style="color:var(--text-muted);font-size:12px;">（助攻：${rLink}）</span>` : ''}`;
    } else if (ev.event_type === 'penalty_goal') {
      detail = `${pLink} 点球破门${rLink ? ` <span style="color:var(--text-muted);font-size:12px;">（造点：${rLink}）</span>` : ''}`;
    } else if (ev.event_type === 'penalty_miss') {
      detail = `${pLink} 失点球`;
    } else if (ev.event_type === 'own_goal') {
      detail = `${pLink} 乌龙球`;
    } else if (ev.event_type === 'assist') {
      detail = `${pLink} 助攻`;
    } else if (ev.event_type === 'yellow_card') {
      detail = `${pLink} 黄牌`;
    } else if (ev.event_type === 'red_card') {
      detail = `${pLink} 红牌`;
    } else if (ev.event_type === 'substitution') {
      detail = `上 ${pLink}${rLink ? ` <span style="color:var(--text-muted);font-size:12px;">/ 下 ${rLink}</span>` : ''}`;
    } else {
      detail = `${pLink} ${escapeHtml(ev.event_label || ev.event_type)}`;
    }
    if (ev.note) {
      detail += ` <span style="font-size:12px;color:var(--text-muted);">· ${escapeHtml(ev.note)}</span>`;
    }
    return detail;
  }

  /* ---------- 左右分列赛中事件时间轴（主队在左、时间居中、客队在右） ---------- */
  function renderMatchTimelineHtml(match) {
    const events = Array.isArray(match.events) ? match.events : [];
    if (!events.length) {
      return '<div style="text-align:center;font-size:13px;color:var(--text-muted);padding:14px;">暂无赛中事件</div>';
    }
    return `
      <div class="timeline-team-legend">
        <div class="timeline-legend-home">${escapeHtml(match.home_team_name || '主队')}</div>
        <div style="text-align:center;color:var(--text-muted);font-size:11.5px;">时间</div>
        <div class="timeline-legend-away">${escapeHtml(match.away_team_name || '客队')}</div>
      </div>
      <div class="match-timeline">
        ${events
          .map((ev) => {
            const isHome = Number(ev.team_id) === Number(match.home_team_id);
            const bubble = `
              <div class="timeline-bubble">
                ${isHome ? `<span>${formatEventDescriptionHtml(ev)}</span><span style="font-size:15px;">${getEventIcon(ev.event_type)}</span>` : `<span style="font-size:15px;">${getEventIcon(ev.event_type)}</span><span>${formatEventDescriptionHtml(ev)}</span>`}
              </div>
            `;
            return `
              <div class="timeline-row">
                <div class="timeline-side timeline-side-home">${isHome ? bubble : ''}</div>
                <div class="timeline-axis"><span class="timeline-min-pill">${escapeHtml(ev.minute_label)}</span></div>
                <div class="timeline-side timeline-side-away">${!isHome ? bubble : ''}</div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  /* ---------- 1. 赛事记录纵向横栏卡片（仅显示封面、赛事名称、学年和起止日期） ---------- */
  function renderArchiveRowCard(a) {
    const cover = a.cover_image || '/assets/hero-default.svg';
    const dateRange = formatDateRange(a.event_date, a.end_date);
    return `
      <a class="archive-row-card" href="#/archives/${a.id}">
        <div class="archive-row-cover">
          <img src="${escapeHtml(cover)}" alt="${escapeHtml(a.title)}" loading="lazy">
        </div>
        <div class="archive-row-info">
          <h3 class="archive-row-title">${escapeHtml(a.title)}</h3>
          <div class="archive-row-meta">
            <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
            <span>起止日期：${escapeHtml(dateRange)}</span>
          </div>
        </div>
        <div class="archive-row-arrow">查看详情 →</div>
      </a>
    `;
  }

  /* ---------- 2. 比赛卡片（左右时间轴模式展示赛中事件） ---------- */
  function renderMatchCard(m, showArchiveLink = false, showOutcome = false) {
    const isCompleted = m.status === 'completed';
    const events = Array.isArray(m.events) ? m.events : [];
    const hasPen =
      isCompleted &&
      m.home_penalty_score !== null &&
      m.home_penalty_score !== undefined &&
      m.away_penalty_score !== null &&
      m.away_penalty_score !== undefined;

    let outcomeHtml = '';
    if (showOutcome) {
      const labelMap = { win: '胜', draw: '平', loss: '负', scheduled: '未赛' };
      const cls = `outcome-${m.outcome || 'scheduled'}`;
      outcomeHtml = `<span class="outcome-pill ${cls}">${labelMap[m.outcome] || '未赛'}</span>`;
    }

    return `
      <div class="match-card">
        <div class="match-card-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${outcomeHtml}
            ${showArchiveLink && m.archive_title ? `<a href="#/archives/${m.archive_id}" style="font-weight:700;color:var(--xjtu-blue);">${escapeHtml(m.archive_title)}</a>` : ''}
            ${m.stage ? `<span class="badge badge-gray">${escapeHtml(m.stage)}</span>` : ''}
            ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
            <span class="badge ${isCompleted ? 'badge-green' : 'badge-gray'}">${isCompleted ? '已完赛' : '未开始'}</span>
          </div>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            ${m.match_time ? `<span>${escapeHtml(m.match_time)}</span>` : ''}
            ${m.venue ? `<span>${escapeHtml(m.venue)}</span>` : ''}
          </div>
        </div>

        <div class="match-card-main">
          <a href="#/teams/${m.home_team_id}" class="match-team-side home">
            <span>${escapeHtml(m.home_team_name)}</span>
            <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.home_team_name)}" class="match-team-logo" loading="lazy">
          </a>

          <div class="match-score-box">
            ${
              isCompleted
                ? `<div class="match-score-num">${m.home_score ?? 0} : ${m.away_score ?? 0}</div>
                   ${hasPen ? `<div class="match-score-pen">点球 ${m.home_penalty_score} : ${m.away_penalty_score}</div>` : ''}`
                : `<div class="match-score-vs">VS</div>`
            }
          </div>

          <a href="#/teams/${m.away_team_id}" class="match-team-side">
            <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.away_team_name)}" class="match-team-logo" loading="lazy">
            <span>${escapeHtml(m.away_team_name)}</span>
          </a>
        </div>

        ${
          m.notes
            ? `<div style="padding:0 18px 10px;font-size:12.5px;color:var(--text-muted);text-align:center;">${escapeHtml(m.notes)}</div>`
            : ''
        }

        ${
          isCompleted && events.length > 0
            ? `<details class="match-events-details">
                <summary>查看赛中事件时间轴（${events.length} 条记录）</summary>
                <div style="padding:6px 12px 10px;">
                  ${renderMatchTimelineHtml(m)}
                </div>
              </details>`
            : ''
        }
      </div>
    `;
  }

  /* ---------- 3. 赛事详情页竞赛中心（小组赛积分榜、赛程赛果、射手/助攻/红黄牌榜、参赛球队） ---------- */
  function renderArchiveCompetitionSection(comp, archiveId) {
    if (!comp) return '';
    const teams = Array.isArray(comp.teams) ? comp.teams : [];
    const matches = Array.isArray(comp.matches) ? comp.matches : [];
    const topScorers = Array.isArray(comp.top_scorers) ? comp.top_scorers : [];
    const topAssisters = Array.isArray(comp.top_assisters) ? comp.top_assisters : [];
    const playerCards = Array.isArray(comp.player_cards) ? comp.player_cards : [];
    const teamCards = Array.isArray(comp.team_cards) ? comp.team_cards : [];
    const groupStandings = Array.isArray(comp.group_standings) ? comp.group_standings : [];

    if (
      !teams.length &&
      !matches.length &&
      !topScorers.length &&
      !topAssisters.length &&
      !playerCards.length &&
      !teamCards.length &&
      !groupStandings.length
    ) {
      return '';
    }

    let html = '';

    // 1. 小组赛积分榜
    if (groupStandings.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">📊 小组赛积分榜</h3>
          <div class="standings-grid">
            ${groupStandings
              .map(
                (grp) => `
              <div class="standings-card">
                <div class="standings-card-title">${escapeHtml(grp.group_name)}</div>
                <div style="overflow-x:auto;">
                  <table class="standings-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th class="st-team-col">球队</th>
                        <th>轮次</th>
                        <th>胜</th>
                        <th>平</th>
                        <th>负</th>
                        <th>进/失</th>
                        <th>净胜球</th>
                        <th>积分</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${grp.rows
                        .map(
                          (r, idx) => `
                        <tr>
                          <td><span class="badge ${idx < 2 ? 'badge-blue' : 'badge-gray'}" style="padding:1px 6px;font-size:11.5px;">${idx + 1}</span></td>
                          <td class="st-team-col">
                            <a href="#/teams/${r.team_id}" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;color:var(--text-primary);">
                              <img src="${escapeHtml(r.team_logo || '/assets/logo-default.svg')}" alt="" style="width:20px;height:20px;object-fit:contain;border-radius:3px;">
                              <span>${escapeHtml(r.team_name)}</span>
                            </a>
                          </td>
                          <td>${r.played}</td>
                          <td>${r.wins}</td>
                          <td>${r.draws}</td>
                          <td>${r.losses}</td>
                          <td>${r.goals_for}/${r.goals_against}</td>
                          <td>${r.goal_diff > 0 ? `+${r.goal_diff}` : r.goal_diff}</td>
                          <td class="standings-pts">${r.points}</td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>
      `;
    }

    // 2. 赛程与赛果（按时间倒序排列，时间越早越靠后，默认展示前 5 场并提供「查看更多」）
    if (matches.length) {
      const sortedMatches = sortMatchesDesc(matches);
      const initialMatches = sortedMatches.slice(0, INITIAL_MATCHES_VISIBLE);
      const remain = sortedMatches.length - initialMatches.length;
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">📅 赛程与赛果（共 ${sortedMatches.length} 场）</h3>
          <div class="match-card-list" id="archiveMatchListMount">
            ${initialMatches.map((m) => renderMatchCard(m, false, false)).join('')}
          </div>
          ${
            remain > 0
              ? `<div style="text-align:center;margin-top:14px;" id="archiveMatchesMoreWrap">
                  <button type="button" class="btn btn-outline" id="loadMoreArchiveMatchesBtn">查看更多（还有 ${remain} 场）</button>
                </div>`
              : ''
          }
        </section>
      `;
    }

    // 3. 赛事数据榜（射手榜 / 有数据时才显示助攻榜 / 球员红黄牌榜 / 球队红黄牌榜）
    const boardCards = [];

    if (topScorers.length) {
      boardCards.push(`
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
          <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">⚽ 射手榜</div>
          ${topScorers
            .map(
              (s, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span class="badge ${idx < 3 ? 'badge-gold' : 'badge-gray'}">${idx + 1}</span>
                <a href="#/players/${s.player_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(s.player_name)}</a>
                <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(s.team_name || '')}</span>
              </div>
              <strong style="color:var(--xjtu-blue);white-space:nowrap;">${s.goals} 球${s.penalties > 0 ? `（含${s.penalties}点）` : ''}</strong>
            </div>
          `
            )
            .join('')}
        </div>
      `);
    }

    // 没有助攻记录时直接不显示助攻榜
    if (topAssisters.length) {
      boardCards.push(`
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
          <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">👟 助攻榜</div>
          ${topAssisters
            .map(
              (a, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span class="badge ${idx < 3 ? 'badge-blue' : 'badge-gray'}">${idx + 1}</span>
                <a href="#/players/${a.player_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(a.player_name)}</a>
                <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(a.team_name || '')}</span>
              </div>
              <strong style="color:var(--pitch-green);white-space:nowrap;">${a.assists} 次</strong>
            </div>
          `
            )
            .join('')}
        </div>
      `);
    }

    if (playerCards.length) {
      boardCards.push(`
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
          <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">🟨🟥 球员红黄牌榜</div>
          ${playerCards
            .map(
              (c, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span class="badge badge-gray">${idx + 1}</span>
                <a href="#/players/${c.player_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(c.player_name)}</a>
                <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(c.team_name || '')}</span>
              </div>
              <span style="white-space:nowrap;font-weight:700;">🟥 ${c.red_cards} · 🟨 ${c.yellow_cards}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `);
    }

    if (teamCards.length) {
      boardCards.push(`
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
          <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">🛡️ 球队红黄牌榜</div>
          ${teamCards
            .map(
              (c, idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <span class="badge badge-gray">${idx + 1}</span>
                <img src="${escapeHtml(c.team_logo || '/assets/logo-default.svg')}" alt="" style="width:20px;height:20px;object-fit:contain;border-radius:3px;">
                <a href="#/teams/${c.team_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(c.team_name)}</a>
              </div>
              <span style="white-space:nowrap;font-weight:700;">🟥 ${c.red_cards} · 🟨 ${c.yellow_cards}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `);
    }

    if (boardCards.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">📈 本届赛事数据榜</h3>
          <div class="leaderboard-grid">${boardCards.join('')}</div>
        </section>
      `;
    }

    // 4. 参赛球队（仅展示队徽与队名，点击进入二级界面查看球队官员与球员）
    if (teams.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">👥 参赛球队（共 ${teams.length} 支）</h3>
          <div class="archive-team-crest-grid">
            ${teams
              .map(
                (t) => `
              <a href="#/archives/${archiveId}/teams/${t.team_id}" class="archive-team-crest-card">
                <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="archive-team-crest-logo" loading="lazy">
                <div class="archive-team-crest-name">${escapeHtml(t.name)}</div>
              </a>
            `
              )
              .join('')}
          </div>
        </section>
      `;
    }

    return html;
  }

  function bindArchiveCompetitionEvents(comp) {
    if (!comp || !Array.isArray(comp.matches) || comp.matches.length <= INITIAL_MATCHES_VISIBLE) return;
    const btn = document.getElementById('loadMoreArchiveMatchesBtn');
    const mount = document.getElementById('archiveMatchListMount');
    const wrap = document.getElementById('archiveMatchesMoreWrap');
    if (!btn || !mount) return;

    const sortedMatches = sortMatchesDesc(comp.matches);
    let shown = INITIAL_MATCHES_VISIBLE;

    btn.addEventListener('click', () => {
      const nextSlice = sortedMatches.slice(shown, shown + LOAD_MORE_MATCHES_STEP);
      if (nextSlice.length) {
        mount.insertAdjacentHTML('beforeend', nextSlice.map((m) => renderMatchCard(m, false, false)).join(''));
        shown += nextSlice.length;
      }
      const remain = sortedMatches.length - shown;
      if (remain > 0) {
        btn.textContent = `查看更多（还有 ${remain} 场）`;
      } else if (wrap) {
        wrap.innerHTML = `<span style="font-size:12.5px;color:var(--text-muted);">已展示全部 ${sortedMatches.length} 场赛程与赛果</span>`;
      }
    });
  }

  /* ---------- 3.5 赛事参赛球队二级页面（展示球队官员与本届参赛球员） ---------- */
  async function renderArchiveTeamRosterPage(mainEl, archiveId, teamId) {
    mainEl.innerHTML = '<div class="loading-box">正在加载参赛球队名单...</div>';
    const data = await apiFetch(`/api/public/archives/${archiveId}`);
    const a = data.item;
    const teams = (a && a.competition && Array.isArray(a.competition.teams)) ? a.competition.teams : [];
    const team = teams.find((t) => Number(t.team_id) === Number(teamId));

    if (!team) {
      mainEl.innerHTML = `
        <div class="container detail-container">
          <div class="detail-breadcrumb">
            <a href="#/archives/${archiveId}" class="btn btn-outline btn-sm">← 返回赛事详情</a>
          </div>
          <div class="card empty-state">
            <div class="empty-state-title">未找到该参赛球队信息</div>
            <p style="margin:0;font-size:13.5px;">该球队可能已移出本届赛事名单</p>
          </div>
        </div>
      `;
      return;
    }

    const officials = Array.isArray(team.officials) ? team.officials : [];
    const players = Array.isArray(team.players) ? team.players : [];

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="#/archives/${archiveId}" class="btn btn-outline btn-sm">← 返回《${escapeHtml(a.title)}》</a>
          <a href="#/teams/${team.team_id}" class="btn btn-primary btn-sm">查看球队主页 →</a>
        </div>

        <div class="team-hero-card">
          <img src="${escapeHtml(team.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(team.name)}" class="team-hero-logo">
          <div style="flex:1;min-width:200px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
              <span class="badge badge-green">${escapeHtml(a.title)}</span>
              ${team.group_name ? `<span class="badge badge-gold">${escapeHtml(team.group_name)}</span>` : ''}
            </div>
            <h1 style="margin:0 0 6px;font-size:24px;font-weight:900;color:var(--xjtu-blue-dark);">${escapeHtml(team.name)}</h1>
            <div style="font-size:13.5px;color:var(--text-secondary);">球队官员 ${officials.length} 人 · 参赛球员 ${players.length} 人</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:18px;color:var(--xjtu-blue-dark);">👔 球队官员（${officials.length} 人）</h2>
          ${
            officials.length
              ? `<div class="roster-team-grid" style="margin-top:0;">
                  ${officials
                    .map(
                      (o) => `
                    <div class="roster-player-chip" style="background:#f3f8fe;">
                      <img src="${escapeHtml(o.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(o.name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:14.5px;color:var(--xjtu-blue-dark);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="badge badge-blue" style="padding:1px 7px;font-size:11.5px;">${escapeHtml(o.role || '领队')}</span>
                          <span>${escapeHtml(o.name)}</span>
                        </div>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂未登记本届赛事球队官员</p>'
          }
        </article>

        <article class="detail-card">
          <h2 style="margin:0 0 14px;font-size:18px;color:var(--xjtu-blue-dark);">👥 参赛球员（${players.length} 人）</h2>
          ${
            players.length
              ? `<div class="roster-team-grid" style="margin-top:0;">
                  ${players
                    .map(
                      (p) => `
                    <a href="#/players/${p.player_id}" class="roster-player-chip">
                      <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.player_name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:14px;color:var(--xjtu-blue-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${p.jersey_number ? `<span style="color:var(--xjtu-blue);margin-right:4px;">#${escapeHtml(p.jersey_number)}</span>` : ''}${escapeHtml(p.player_name)}
                        </div>
                        <div style="font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${[p.position, p.class_name].filter(Boolean).map(escapeHtml).join(' · ') || '参赛球员'}
                        </div>
                      </div>
                    </a>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂未录入该队本届赛事球员</p>'
          }
        </article>
      </div>
    `;
  }

  /* ---------- 4. 球队一级页面（切换书院/老乡杯零闪烁，一级只显示 Logo 和队名） ---------- */
  async function renderTeamsPage(mainEl, teamFilter, onReload) {
    const cat = teamFilter.category || '书院足球队';
    const q = teamFilter.q || '';
    const existingMount = document.getElementById('teamListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-team-cat]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-team-cat') === cat);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>球队</h1>
          </div>
        </div>
        <div class="container">
          <div class="filter-toolbar">
            <div class="team-category-tabs">
              <button type="button" class="team-cat-tab ${cat === '书院足球队' ? 'active' : ''}" data-team-cat="书院足球队">书院足球队</button>
              <button type="button" class="team-cat-tab ${cat === '老乡杯足球队' ? 'active' : ''}" data-team-cat="老乡杯足球队">老乡杯足球队</button>
            </div>
            <form class="filter-search" id="teamSearchForm">
              <input type="search" class="form-input" id="teamSearchInput" value="${escapeHtml(q)}" placeholder="搜索球队名称...">
              <button type="submit" class="btn btn-primary btn-sm">筛选</button>
            </form>
          </div>
          <div id="teamListMount"><div class="loading-box">正在加载球队...</div></div>
        </div>
      `;
      const form = document.getElementById('teamSearchForm');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          teamFilter.q = document.getElementById('teamSearchInput').value.trim();
          onReload();
        });
      }
    }

    const params = new URLSearchParams({ category: cat });
    if (q) params.set('q', q);
    const data = await apiFetch(`/api/public/teams?${params.toString()}`);
    const items = Array.isArray(data.items) ? data.items : [];

    const mount = document.getElementById('teamListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = items.length
      ? `<div class="team-crest-grid">
          ${items
            .map(
              (t) => `
            <a href="#/teams/${t.id}" class="team-crest-card">
              <div class="team-crest-logo-wrap">
                <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-crest-logo" loading="lazy">
              </div>
              <h3 class="team-crest-name">${escapeHtml(t.name)}</h3>
            </a>
          `
            )
            .join('')}
        </div>`
      : `<div class="card empty-state"><div class="empty-state-title">暂无${escapeHtml(cat)}</div><p style="margin:0;font-size:13px;">管理员可在后台「球队管理」中添加球队</p></div>`;
  }

  /* ---------- 5. 球队详情页 ---------- */
  function classifyTeamHonorTier(h) {
    const rank = String((h && h.rank) || '');
    const title = String((h && h.title) || '');
    if (rank === '冠军' || title.includes('冠军')) return 'gold';
    if (rank === '亚军' || title.includes('亚军')) return 'silver';
    if (rank === '季军' || title.includes('季军')) return 'bronze';
    return 'other';
  }

  function renderHonorTierGroup(tierKey, headingText, iconText, list) {
    if (!list.length) return '';
    return `
      <div class="honor-tier-group honor-tier-${tierKey}">
        <div class="honor-tier-heading">${iconText} ${headingText}（${list.length}）</div>
        <div class="honor-tier-items">
          ${list
            .map((h) => {
              const label = `${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}`;
              return h.archive_id
                ? `<a href="#/archives/${h.archive_id}" class="honor-pill-${tierKey}">${iconText} ${label}</a>`
                : `<span class="honor-pill-${tierKey}">${iconText} ${label}</span>`;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  async function renderTeamDetailPage(mainEl, teamId) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球队详情...</div>';
    const data = await apiFetch(`/api/public/teams/${teamId}`);
    const t = data.item;
    const st = t.stats || {};
    const allHonors = [
      ...(Array.isArray(t.auto_honors_list) ? t.auto_honors_list.map((h) => ({ ...h, auto: true })) : []),
      ...(Array.isArray(t.honors_list) ? t.honors_list.map((h) => ({ ...h, auto: false })) : []),
    ];
    const goldHonors = allHonors.filter((h) => classifyTeamHonorTier(h) === 'gold');
    const silverHonors = allHonors.filter((h) => classifyTeamHonorTier(h) === 'silver');
    const bronzeHonors = allHonors.filter((h) => classifyTeamHonorTier(h) === 'bronze');
    const otherHonors = allHonors.filter((h) => classifyTeamHonorTier(h) === 'other');

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="#/teams" class="btn btn-outline btn-sm">← 返回球队列表</a>
        </div>

        <div class="team-hero-card">
          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-hero-logo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(t.category)}</span>
              ${t.founded_year ? `<span class="badge badge-gray">成立于 ${escapeHtml(t.founded_year)}</span>` : ''}
              ${t.captain_name ? `<span class="badge badge-green">队长：${escapeHtml(t.captain_name)}</span>` : ''}
            </div>
            <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:var(--xjtu-blue-dark);">${escapeHtml(t.name)}</h1>
            ${t.intro ? `<p style="margin:0;font-size:14.5px;color:var(--text-secondary);line-height:1.7;white-space:pre-line;">${escapeHtml(t.intro)}</p>` : ''}
          </div>
        </div>

        <div class="football-stat-grid">
          <div class="football-stat-box" style="border-top-color:#d97706;">
            <div class="football-stat-val" style="color:#b45309;">${st.honors_count || 0}</div>
            <div class="football-stat-label">荣誉数量</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val">${st.played || 0}</div>
            <div class="football-stat-label">历史场次</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#15803d;">
            <div class="football-stat-val" style="font-size:21px;">${st.wins || 0}胜 ${st.draws || 0}平 ${st.losses || 0}负</div>
            <div class="football-stat-label">总战绩</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#0284c7;">
            <div class="football-stat-val" style="color:#0369a1;">${st.win_rate || 0}%</div>
            <div class="football-stat-label">胜率</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val" style="font-size:21px;">${st.goals_for || 0} / ${st.goals_against || 0}</div>
            <div class="football-stat-label">进球 / 失球（净胜 ${(st.goal_diff || 0) >= 0 ? `+${st.goal_diff || 0}` : st.goal_diff}）</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val">${st.players_count || 0}</div>
            <div class="football-stat-label">球队球员</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">🏆 荣誉记录（共 ${st.honors_count || 0} 项）</h2>
          ${
            allHonors.length
              ? `<div class="honor-tiers-stack">
                  ${renderHonorTierGroup('gold', '冠军荣誉', '🥇', goldHonors)}
                  ${renderHonorTierGroup('silver', '亚军荣誉', '🥈', silverHonors)}
                  ${renderHonorTierGroup('bronze', '季军荣誉', '🥉', bronzeHonors)}
                  ${renderHonorTierGroup('other', '其他荣誉', '🏅', otherHonors)}
                </div>`
              : `<p style="margin:0;color:var(--text-muted);font-size:14px;">${st.honors_count > 0 ? `累计荣誉 ${st.honors_count} 项` : '暂无登记荣誉记录'}</p>`
          }
        </article>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">📅 近期比赛</h2>
          ${(() => {
            const sortedRecent = sortMatchesDesc(t.recent_matches || []);
            if (!sortedRecent.length) {
              return '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无关联赛程或赛果记录</p>';
            }
            const initSlice = sortedRecent.slice(0, INITIAL_MATCHES_VISIBLE);
            const remain = sortedRecent.length - initSlice.length;
            return `
              <div class="match-card-list" id="teamMatchListMount">${initSlice.map((m) => renderMatchCard(m, true, true)).join('')}</div>
              ${
                remain > 0
                  ? `<div style="text-align:center;margin-top:14px;" id="teamMatchesMoreWrap">
                      <button type="button" class="btn btn-outline" id="loadMoreTeamMatchesBtn">查看更多（还有 ${remain} 场）</button>
                    </div>`
                  : ''
              }
            `;
          })()}
        </article>

        <article class="detail-card">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">👥 球队球员与个人数据（${(t.players || []).length} 人）</h2>
          ${
            t.players && t.players.length
              ? `<div class="roster-team-grid">
                  ${t.players
                    .map(
                      (p) => `
                    <a href="#/players/${p.id}" class="roster-player-chip">
                      <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;flex:1;">
                        <div style="font-weight:700;font-size:14px;color:var(--xjtu-blue-dark);display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                          <span>${p.jersey_number ? `<span style="color:var(--xjtu-blue);margin-right:3px;">#${escapeHtml(p.jersey_number)}</span>` : ''}${escapeHtml(p.name)}</span>
                          <span class="badge ${p.career_status === '退役' ? 'badge-gray' : 'badge-green'}" style="padding:1px 5px;font-size:10.5px;">${escapeHtml(p.career_status || '现役')}</span>
                        </div>
                        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.class_name || p.position || '球员')}</div>
                        <div style="font-size:11.5px;color:var(--xjtu-blue);margin-top:2px;">⚽ ${p.goals} · 👟 ${p.assists} · 🏆 ${p.honors_count}</div>
                      </div>
                    </a>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂未绑定球员</p>'
          }
        </article>
      </div>
    `;

    const sortedRecent = sortMatchesDesc(t.recent_matches || []);
    const moreBtn = document.getElementById('loadMoreTeamMatchesBtn');
    const teamMount = document.getElementById('teamMatchListMount');
    const moreWrap = document.getElementById('teamMatchesMoreWrap');
    if (moreBtn && teamMount && sortedRecent.length > INITIAL_MATCHES_VISIBLE) {
      let shown = INITIAL_MATCHES_VISIBLE;
      moreBtn.addEventListener('click', () => {
        const nextSlice = sortedRecent.slice(shown, shown + LOAD_MORE_MATCHES_STEP);
        if (nextSlice.length) {
          teamMount.insertAdjacentHTML('beforeend', nextSlice.map((m) => renderMatchCard(m, true, true)).join(''));
          shown += nextSlice.length;
        }
        const remain = sortedRecent.length - shown;
        if (remain > 0) {
          moreBtn.textContent = `查看更多（还有 ${remain} 场）`;
        } else if (moreWrap) {
          moreWrap.innerHTML = `<span style="font-size:12.5px;color:var(--text-muted);">已展示全部 ${sortedRecent.length} 场比赛</span>`;
        }
      });
    }
  }

  /* ---------- 6. 球员列表页（筛选切换零闪烁） ---------- */
  function renderPlayerCard(p) {
    const teamTags = [];
    if (p.college_team) teamTags.push(`<span class="badge badge-blue" style="font-size:11.5px;">${escapeHtml(p.college_team.name)}</span>`);
    if (p.hometown_team) teamTags.push(`<span class="badge badge-green" style="font-size:11.5px;">${escapeHtml(p.hometown_team.name)}</span>`);
    const isRetired = p.career_status === '退役';

    return `
      <a href="#/players/${p.id}" class="player-card">
        <div class="player-card-top">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-card-photo" loading="lazy">
          <div class="player-card-meta">
            <h3 class="player-card-name" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>${escapeHtml(p.name)}${p.jersey_number ? ` <span style="font-size:13px;color:var(--xjtu-blue);">#${escapeHtml(p.jersey_number)}</span>` : ''}</span>
              <span class="badge ${isRetired ? 'badge-gray' : 'badge-green'}" style="font-size:11px;padding:1px 6px;">${escapeHtml(p.career_status || '现役')}</span>
            </h3>
            <div class="player-card-sub">
              ${p.student_id ? `<div>学号：${escapeHtml(p.student_id)}</div>` : ''}
              ${p.class_name ? `<div>班级：${escapeHtml(p.class_name)}</div>` : ''}
              ${p.position ? `<div>位置：${escapeHtml(p.position)}</div>` : ''}
            </div>
            ${teamTags.length ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">${teamTags.join('')}</div>` : ''}
          </div>
        </div>
        <div class="player-card-stats">
          <div>
            <div class="player-mini-stat-val">${p.goals || 0}</div>
            <div class="player-mini-stat-lbl">进球</div>
          </div>
          <div>
            <div class="player-mini-stat-val" style="color:var(--pitch-green);">${p.assists || 0}</div>
            <div class="player-mini-stat-lbl">助攻</div>
          </div>
          <div>
            <div class="player-mini-stat-val" style="color:#b45309;">${p.honors_count || 0}</div>
            <div class="player-mini-stat-lbl">荣誉</div>
          </div>
        </div>
      </a>
    `;
  }

  async function renderPlayersPage(mainEl, playerFilter, onReload) {
    const existingMount = document.getElementById('playerListMount');
    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-player-sort]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-player-sort') === (playerFilter.sort || 'default'));
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>球员</h1>
          </div>
        </div>
        <div class="container">
          <div class="filter-toolbar">
            <div class="filter-pills">
              <select class="form-select" id="publicPlayerTeamFilter" style="width:185px;">
                <option value="">全部所属球队</option>
              </select>
              ${[
                { key: 'default', label: '最新注册' },
                { key: 'goals', label: '进球榜' },
                { key: 'assists', label: '助攻榜' },
                { key: 'honors', label: '荣誉榜' },
              ]
                .map(
                  (s) =>
                    `<button type="button" class="filter-pill ${(playerFilter.sort || 'default') === s.key ? 'active' : ''}" data-player-sort="${s.key}">${s.label}</button>`
                )
                .join('')}
            </div>
            <form class="filter-search" id="playerSearchForm">
              <input type="search" class="form-input" id="playerSearchInput" value="${escapeHtml(playerFilter.q || '')}" placeholder="搜索姓名、学号或班级...">
              <button type="submit" class="btn btn-primary btn-sm">筛选</button>
            </form>
          </div>
          <div id="playerListMount"><div class="loading-box">正在加载球员...</div></div>
        </div>
      `;

      const sel = document.getElementById('publicPlayerTeamFilter');
      if (sel) {
        sel.addEventListener('change', () => {
          playerFilter.teamId = sel.value ? Number(sel.value) : 0;
          onReload();
        });
      }
      const form = document.getElementById('playerSearchForm');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          playerFilter.q = document.getElementById('playerSearchInput').value.trim();
          onReload();
        });
      }
    }

    const params = new URLSearchParams();
    if (playerFilter.teamId) params.set('team_id', String(playerFilter.teamId));
    if (playerFilter.sort && playerFilter.sort !== 'default') params.set('sort', playerFilter.sort);
    if (playerFilter.q) params.set('q', playerFilter.q);

    const data = await apiFetch(`/api/public/players?${params.toString()}`);
    const items = Array.isArray(data.items) ? data.items : [];
    const teams = Array.isArray(data.teams) ? data.teams : [];

    const sel = document.getElementById('publicPlayerTeamFilter');
    if (sel && sel.options.length <= 1 && teams.length) {
      sel.innerHTML =
        '<option value="">全部所属球队</option>' +
        teams
          .map(
            (t) =>
              `<option value="${t.id}" ${Number(playerFilter.teamId) === t.id ? 'selected' : ''}>${escapeHtml(t.name)}（${escapeHtml(t.category)}）</option>`
          )
          .join('');
    }

    const mount = document.getElementById('playerListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = items.length
      ? `<div class="player-grid">${items.map(renderPlayerCard).join('')}</div>`
      : '<div class="card empty-state"><div class="empty-state-title">暂无符合条件的球员</div><p style="margin:0;font-size:13px;">管理员可在后台「球员管理」中添加球员信息</p></div>';
  }

  /* ---------- 7. 球员详情页 ---------- */
  async function renderPlayerDetailPage(mainEl, playerId) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球员档案...</div>';
    const data = await apiFetch(`/api/public/players/${playerId}`);
    const p = data.item;
    const st = p.stats || {};
    const autoHonors = Array.isArray(p.auto_honors_list) ? p.auto_honors_list : [];
    const manualHonors = Array.isArray(p.honors_list) ? p.honors_list : [];
    const allHonors = [...autoHonors, ...manualHonors];

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="#/players" class="btn btn-outline btn-sm">← 返回球员列表</a>
        </div>

        <div class="player-hero-card">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-hero-photo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge ${p.career_status === '退役' ? 'badge-gray' : 'badge-green'}">${escapeHtml(p.career_status || '现役')}</span>
              ${p.jersey_number ? `<span class="badge badge-blue">#${escapeHtml(p.jersey_number)} 号</span>` : ''}
              ${p.position ? `<span class="badge badge-gray">${escapeHtml(p.position)}</span>` : ''}
              ${
                p.college_team
                  ? `<a href="#/teams/${p.college_team.id}" class="badge badge-blue">书院队：${escapeHtml(p.college_team.name)}</a>`
                  : ''
              }
              ${
                p.hometown_team
                  ? `<a href="#/teams/${p.hometown_team.id}" class="badge badge-green">老乡杯队：${escapeHtml(p.hometown_team.name)}</a>`
                  : ''
              }
            </div>
            <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;color:var(--xjtu-blue-dark);">${escapeHtml(p.name)}</h1>
            <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:14px;color:var(--text-secondary);margin-bottom:8px;">
              ${p.student_id ? `<span><strong>学号：</strong>${escapeHtml(p.student_id)}</span>` : ''}
              ${p.class_name ? `<span><strong>所属班级：</strong>${escapeHtml(p.class_name)}</span>` : ''}
            </div>
            ${p.bio ? `<p style="margin:0;font-size:14px;color:var(--text-secondary);line-height:1.7;white-space:pre-line;">${escapeHtml(p.bio)}</p>` : ''}
          </div>
        </div>

        <div class="football-stat-grid">
          <div class="football-stat-box">
            <div class="football-stat-val">${st.goals || 0}</div>
            <div class="football-stat-label">总进球${st.penalty_goals > 0 ? `（含 ${st.penalty_goals} 点球）` : ''}</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#15803d;">
            <div class="football-stat-val" style="color:#15803d;">${st.assists || 0}</div>
            <div class="football-stat-label">总助攻</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#d97706;">
            <div class="football-stat-val" style="color:#b45309;">${st.honors_count || 0}</div>
            <div class="football-stat-label">荣誉数量</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val">${st.tournaments_count || 0}</div>
            <div class="football-stat-label">注册参赛届数</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#eab308;">
            <div class="football-stat-val" style="font-size:21px;">🟨 ${st.yellow_cards || 0} / 🟥 ${st.red_cards || 0}</div>
            <div class="football-stat-label">黄牌 / 红牌${st.penalty_misses > 0 ? ` · 失点 ${st.penalty_misses}` : ''}</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">🏆 荣誉记录（共 ${st.honors_count || 0} 项）</h2>
          ${
            allHonors.length
              ? `<div style="display:flex;flex-wrap:wrap;gap:10px;">
                  ${allHonors
                    .map((h) => {
                      const icon = h.kind === 'personal' ? '🌟' : '🏆';
                      const cls = h.kind === 'personal' ? 'badge-blue' : 'badge-gold';
                      return h.archive_id
                        ? `<a href="#/archives/${h.archive_id}" class="badge ${cls}" style="padding:7px 13px;font-size:13.5px;">${icon} ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</a>`
                        : `<span class="badge badge-gold" style="padding:7px 13px;font-size:13.5px;">🏆 ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</span>`;
                    })
                    .join('')}
                </div>`
              : `<p style="margin:0;color:var(--text-muted);font-size:14px;">${st.honors_count > 0 ? `累计荣誉 ${st.honors_count} 项` : '暂无登记荣誉记录'}</p>`
          }
        </article>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">⚡ 赛中事件记录</h2>
          ${
            p.match_events && p.match_events.length
              ? `<div class="match-events-timeline" style="padding:0;">
                  ${p.match_events
                    .map(
                      (ev) => `
                    <div class="match-event-row">
                      <span class="match-event-min">${escapeHtml(ev.minute_label)}</span>
                      <span style="font-size:15px;">${getEventIcon(ev.event_type)}</span>
                      <strong style="color:var(--xjtu-blue-dark);">${escapeHtml(ev.role_desc)}</strong>
                      <span style="font-size:12.5px;color:var(--text-muted);margin-left:auto;">
                        <a href="#/archives/${ev.archive_id}">${escapeHtml(ev.archive_title)}</a> ·
                        ${escapeHtml(ev.home_team_name)} ${ev.home_score ?? 0}:${ev.away_score ?? 0} ${escapeHtml(ev.away_team_name)}
                      </span>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无已绑定的赛中事件记录</p>'
          }
        </article>

        ${
          p.rosters && p.rosters.length
            ? `<article class="detail-card">
                <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">📋 历届赛事注册记录</h2>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${p.rosters
                    .map(
                      (r) => `
                    <a href="#/archives/${r.archive_id}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;color:inherit;flex-wrap:wrap;">
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <span class="badge badge-blue">${escapeHtml(r.academic_year)}</span>
                        <strong>${escapeHtml(r.archive_title)}</strong>
                      </div>
                      <span style="font-size:13px;color:var(--text-secondary);">代表 ${escapeHtml(r.team_name)}${r.jersey_number ? ` · #${escapeHtml(r.jersey_number)}` : ''}</span>
                    </a>
                  `
                    )
                    .join('')}
                </div>
              </article>`
            : ''
        }
      </div>
    `;
  }

  global.SiteFootball = {
    formatDateRange,
    renderMatchTimelineHtml,
    renderArchiveRowCard,
    renderMatchCard,
    renderArchiveCompetitionSection,
    bindArchiveCompetitionEvents,
    renderArchiveTeamRosterPage,
    renderTeamsPage,
    renderTeamDetailPage,
    renderPlayerCard,
    renderPlayersPage,
    renderPlayerDetailPage,
  };
})(window);
