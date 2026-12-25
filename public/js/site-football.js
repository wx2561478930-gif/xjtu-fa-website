/* =========================================================
   西交大足协官网 - 赛事纵向列表、赛程事件、队伍与球员视图模块
   ========================================================= */
(function (global) {
  const { apiFetch, escapeHtml } = global.AppApi;

  function formatDateRange(startDate, endDate) {
    const s = String(startDate || '').trim();
    const e = String(endDate || '').trim();
    if (s && e && e !== s) return `${s} 至 ${e}`;
    return s || e || '待定';
  }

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
    const pLink = ev.player_id
      ? `<a href="#/players/${ev.player_id}" style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(ev.player_name || '球员')}</a>`
      : `<strong>${escapeHtml(ev.player_name || '球员')}</strong>`;
    const rLink = ev.related_player_id
      ? `<a href="#/players/${ev.related_player_id}" style="font-weight:600;color:var(--xjtu-blue);">${escapeHtml(ev.related_player_name || '球员')}</a>`
      : ev.related_player_name
      ? `<span>${escapeHtml(ev.related_player_name)}</span>`
      : '';

    let detail = '';
    if (ev.event_type === 'goal') {
      detail = `${pLink} 进球${rLink ? ` <span style="color:var(--text-muted);">（助攻：${rLink}）</span>` : ''}`;
    } else if (ev.event_type === 'penalty_goal') {
      detail = `${pLink} 点球破门${rLink ? ` <span style="color:var(--text-muted);">（造点/助攻：${rLink}）</span>` : ''}`;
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
      detail = `换上 ${pLink}${rLink ? ` <span style="color:var(--text-muted);">（换下 ${rLink}）</span>` : ''}`;
    } else {
      detail = `${pLink} ${escapeHtml(ev.event_label || ev.event_type)}`;
    }
    if (ev.note) {
      detail += ` <span style="font-size:12px;color:var(--text-muted);">· ${escapeHtml(ev.note)}</span>`;
    }
    return detail;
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

  /* ---------- 2. 比赛卡片（支持展开赛中事件时间轴） ---------- */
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
                <summary>查看赛中事件明细（${events.length} 条记录）</summary>
                <div class="match-events-timeline">
                  ${events
                    .map(
                      (ev) => `
                    <div class="match-event-row">
                      <span class="match-event-min">${escapeHtml(ev.minute_label)}</span>
                      <span style="font-size:15px;">${getEventIcon(ev.event_type)}</span>
                      <span class="badge badge-gray" style="font-size:11.5px;">${escapeHtml(ev.team_name || '')}</span>
                      <span>${formatEventDescriptionHtml(ev)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </details>`
            : ''
        }
      </div>
    `;
  }

  /* ---------- 3. 赛事详情页竞赛中心区块（赛程赛果、参赛名单、射手助攻榜） ---------- */
  function renderArchiveCompetitionSection(comp) {
    if (!comp) return '';
    const teams = Array.isArray(comp.teams) ? comp.teams : [];
    const matches = Array.isArray(comp.matches) ? comp.matches : [];
    const topScorers = Array.isArray(comp.top_scorers) ? comp.top_scorers : [];
    const topAssisters = Array.isArray(comp.top_assisters) ? comp.top_assisters : [];

    if (!teams.length && !matches.length && !topScorers.length && !topAssisters.length) {
      return '';
    }

    let html = '';

    // 赛程与赛果
    if (matches.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">赛程与赛果（共 ${matches.length} 场）</h3>
          <div class="match-card-list">
            ${matches.map((m) => renderMatchCard(m, false, false)).join('')}
          </div>
        </section>
      `;
    }

    // 赛事数据榜（射手榜 + 助攻榜）
    if (topScorers.length || topAssisters.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">本届赛事数据榜</h3>
          <div class="leaderboard-grid">
            <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
              <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">⚽ 射手榜</div>
              ${
                topScorers.length
                  ? topScorers
                      .map(
                        (s, idx) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        <span class="badge ${idx < 3 ? 'badge-gold' : 'badge-gray'}">${idx + 1}</span>
                        <a href="#/players/${s.player_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(s.player_name)}</a>
                        <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(s.team_name || '')}</span>
                      </div>
                      <strong style="color:var(--xjtu-blue);white-space:nowrap;">${s.goals} 球${s.penalties > 0 ? `（含${s.penalties}点）` : ''}</strong>
                    </div>
                  `
                      )
                      .join('')
                  : '<div style="font-size:13px;color:var(--text-muted);">暂无进球记录</div>'
              }
            </div>

            <div style="border:1px solid var(--border-color);border-radius:var(--radius-md);padding:16px;background:#fafcff;">
              <div style="font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;font-size:15px;">👟 助攻榜</div>
              ${
                topAssisters.length
                  ? topAssisters
                      .map(
                        (a, idx) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 4px;border-bottom:1px dashed var(--border-color);font-size:13.5px;">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        <span class="badge ${idx < 3 ? 'badge-blue' : 'badge-gray'}">${idx + 1}</span>
                        <a href="#/players/${a.player_id}" style="font-weight:700;color:var(--text-primary);">${escapeHtml(a.player_name)}</a>
                        <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(a.team_name || '')}</span>
                      </div>
                      <strong style="color:var(--pitch-green);white-space:nowrap;">${a.assists} 次</strong>
                    </div>
                  `
                      )
                      .join('')
                  : '<div style="font-size:13px;color:var(--text-muted);">暂无助攻记录</div>'
              }
            </div>
          </div>
        </section>
      `;
    }

    // 参赛球队与注册球员名单
    if (teams.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">参赛球队与注册球员名单（共 ${teams.length} 支球队）</h3>
          ${teams
            .map(
              (t) => `
            <details class="term-accordion">
              <summary>
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                  <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" style="width:30px;height:30px;object-fit:contain;border-radius:6px;background:#fff;border:1px solid var(--border-color);">
                  <span>${escapeHtml(t.name)}</span>
                  ${t.group_name ? `<span class="badge badge-blue">${escapeHtml(t.group_name)}</span>` : ''}
                  <span class="badge badge-gray">${t.players.length} 名注册球员</span>
                </div>
                <span class="term-accordion-arrow">▼</span>
              </summary>
              <div class="term-accordion-body">
                <div style="margin-bottom:10px;">
                  <a href="#/teams/${t.team_id}" class="btn btn-outline btn-sm">查看球队主页 →</a>
                </div>
                ${
                  t.players.length
                    ? `<div class="roster-team-grid">
                        ${t.players
                          .map(
                            (p) => `
                          <a href="#/players/${p.player_id}" class="roster-player-chip">
                            <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.player_name)}" class="roster-player-avatar" loading="lazy">
                            <div style="min-width:0;">
                              <div style="font-weight:700;font-size:14px;color:var(--xjtu-blue-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                ${p.jersey_number ? `<span style="color:var(--xjtu-blue);margin-right:4px;">#${escapeHtml(p.jersey_number)}</span>` : ''}${escapeHtml(p.player_name)}
                              </div>
                              <div style="font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                ${[p.position, p.class_name].filter(Boolean).map(escapeHtml).join(' · ') || '注册队员'}
                              </div>
                            </div>
                          </a>
                        `
                          )
                          .join('')}
                      </div>`
                    : '<div style="font-size:13px;color:var(--text-muted);">暂未录入该队本届赛事注册球员</div>'
                }
              </div>
            </details>
          `
            )
            .join('')}
        </section>
      `;
    }

    return html;
  }

  /* ---------- 4. 队伍一级页面（分「书院足球队」和「老乡杯足球队」，一级只显示 Logo 和队名） ---------- */
  async function renderTeamsPage(mainEl, teamFilter, onReload) {
    mainEl.innerHTML = '<div class="loading-box">正在加载注册球队...</div>';
    const cat = teamFilter.category || '书院足球队';
    const q = teamFilter.q || '';
    const params = new URLSearchParams({ category: cat });
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/teams?${params.toString()}`);
    const items = Array.isArray(data.items) ? data.items : [];

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>队伍</h1>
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

        ${
          items.length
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
            : `<div class="card empty-state"><div class="empty-state-title">暂无已注册的${escapeHtml(cat)}</div><p style="margin:0;font-size:13px;">管理员可在后台「队伍管理」中注册球队</p></div>`
        }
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

  /* ---------- 5. 球队详情页（荣誉数量、近期比赛、球队数据与注册球员） ---------- */
  async function renderTeamDetailPage(mainEl, teamId) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球队详情...</div>';
    const data = await apiFetch(`/api/public/teams/${teamId}`);
    const t = data.item;
    const st = t.stats || {};
    const allHonors = [
      ...(Array.isArray(t.auto_honors_list) ? t.auto_honors_list.map((h) => ({ ...h, auto: true })) : []),
      ...(Array.isArray(t.honors_list) ? t.honors_list.map((h) => ({ ...h, auto: false })) : []),
    ];

    mainEl.innerHTML = `
      <div class="container detail-container" style="max-width:980px;">
        <div class="detail-breadcrumb">
          <a href="#/teams" class="btn btn-outline btn-sm">← 返回队伍列表</a>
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
            <div class="football-stat-label">已完赛场次</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#15803d;">
            <div class="football-stat-val" style="font-size:21px;">${st.wins || 0}胜 ${st.draws || 0}平 ${st.losses || 0}负</div>
            <div class="football-stat-label">总战绩（胜率 ${st.win_rate || 0}%）</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val" style="font-size:21px;">${st.goals_for || 0} / ${st.goals_against || 0}</div>
            <div class="football-stat-label">进球 / 失球（净胜 ${(st.goal_diff || 0) >= 0 ? `+${st.goal_diff || 0}` : st.goal_diff}）</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val">${st.players_count || 0}</div>
            <div class="football-stat-label">注册球员</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">🏆 荣誉记录（共 ${st.honors_count || 0} 项）</h2>
          ${
            allHonors.length
              ? `<div style="display:flex;flex-wrap:wrap;gap:10px;">
                  ${allHonors
                    .map((h) =>
                      h.archive_id
                        ? `<a href="#/archives/${h.archive_id}" class="badge badge-gold" style="padding:7px 13px;font-size:13.5px;">🏆 ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</a>`
                        : `<span class="badge badge-gold" style="padding:7px 13px;font-size:13.5px;">🏆 ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</span>`
                    )
                    .join('')}
                </div>`
              : `<p style="margin:0;color:var(--text-muted);font-size:14px;">${st.honors_count > 0 ? `累计荣誉 ${st.honors_count} 项` : '暂无登记荣誉记录'}</p>`
          }
        </article>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">📅 近期比赛</h2>
          ${
            t.recent_matches && t.recent_matches.length
              ? `<div class="match-card-list">${t.recent_matches.map((m) => renderMatchCard(m, true, true)).join('')}</div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无关联赛程或赛果记录</p>'
          }
        </article>

        <article class="detail-card">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">👥 球队注册球员与个人数据（${(t.players || []).length} 人）</h2>
          ${
            t.players && t.players.length
              ? `<div class="roster-team-grid">
                  ${t.players
                    .map(
                      (p) => `
                    <a href="#/players/${p.id}" class="roster-player-chip">
                      <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;flex:1;">
                        <div style="font-weight:700;font-size:14px;color:var(--xjtu-blue-dark);">
                          ${p.jersey_number ? `<span style="color:var(--xjtu-blue);margin-right:4px;">#${escapeHtml(p.jersey_number)}</span>` : ''}${escapeHtml(p.name)}
                        </div>
                        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.class_name || p.position || '注册球员')}</div>
                        <div style="font-size:11.5px;color:var(--xjtu-blue);margin-top:2px;">⚽ ${p.goals} · 👟 ${p.assists} · 🏆 ${p.honors_count}</div>
                      </div>
                    </a>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂未绑定注册球员</p>'
          }
        </article>
      </div>
    `;
  }

  /* ---------- 6. 球员列表页 ---------- */
  function renderPlayerCard(p) {
    const teamTags = [];
    if (p.college_team) teamTags.push(`<span class="badge badge-blue" style="font-size:11.5px;">${escapeHtml(p.college_team.name)}</span>`);
    if (p.hometown_team) teamTags.push(`<span class="badge badge-green" style="font-size:11.5px;">${escapeHtml(p.hometown_team.name)}</span>`);

    return `
      <a href="#/players/${p.id}" class="player-card">
        <div class="player-card-top">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-card-photo" loading="lazy">
          <div class="player-card-meta">
            <h3 class="player-card-name">
              ${escapeHtml(p.name)}
              ${p.jersey_number ? `<span style="font-size:13px;color:var(--xjtu-blue);margin-left:4px;">#${escapeHtml(p.jersey_number)}</span>` : ''}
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
    mainEl.innerHTML = '<div class="loading-box">正在加载注册球员...</div>';
    const params = new URLSearchParams();
    if (playerFilter.teamId) params.set('team_id', String(playerFilter.teamId));
    if (playerFilter.sort && playerFilter.sort !== 'default') params.set('sort', playerFilter.sort);
    if (playerFilter.q) params.set('q', playerFilter.q);

    const data = await apiFetch(`/api/public/players?${params.toString()}`);
    const items = Array.isArray(data.items) ? data.items : [];
    const teams = Array.isArray(data.teams) ? data.teams : [];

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
              ${teams
                .map(
                  (t) =>
                    `<option value="${t.id}" ${Number(playerFilter.teamId) === t.id ? 'selected' : ''}>${escapeHtml(t.name)}（${escapeHtml(t.category)}）</option>`
                )
                .join('')}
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

        ${
          items.length
            ? `<div class="player-grid">${items.map(renderPlayerCard).join('')}</div>`
            : '<div class="card empty-state"><div class="empty-state-title">暂无符合条件的注册球员</div><p style="margin:0;font-size:13px;">管理员可在后台「球员管理」中注册球员信息</p></div>'
        }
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

  /* ---------- 7. 球员详情页 ---------- */
  async function renderPlayerDetailPage(mainEl, playerId) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球员档案...</div>';
    const data = await apiFetch(`/api/public/players/${playerId}`);
    const p = data.item;
    const st = p.stats || {};
    const allHonors = [
      ...(Array.isArray(p.auto_honors_list) ? p.auto_honors_list : []),
      ...(Array.isArray(p.honors_list) ? p.honors_list : []),
    ];

    mainEl.innerHTML = `
      <div class="container detail-container" style="max-width:960px;">
        <div class="detail-breadcrumb">
          <a href="#/players" class="btn btn-outline btn-sm">← 返回球员列表</a>
        </div>

        <div class="player-hero-card">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-hero-photo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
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
                    .map((h) =>
                      h.archive_id
                        ? `<a href="#/archives/${h.archive_id}" class="badge badge-gold" style="padding:7px 13px;font-size:13.5px;">🏆 ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</a>`
                        : `<span class="badge badge-gold" style="padding:7px 13px;font-size:13.5px;">🏆 ${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}</span>`
                    )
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
    renderArchiveRowCard,
    renderMatchCard,
    renderArchiveCompetitionSection,
    renderTeamsPage,
    renderTeamDetailPage,
    renderPlayerCard,
    renderPlayersPage,
    renderPlayerDetailPage,
  };
})(window);
