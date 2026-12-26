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

  function parseMatchNoNumeric(raw) {
    const str = String(raw || '').trim();
    if (!str) return null;
    const m = str.match(/\d+/);
    return m ? parseInt(m[0], 10) : null;
  }

  function sortMatchesDesc(list) {
    return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
      const ka = normalizeMatchTimeKey(a && a.match_time);
      const kb = normalizeMatchTimeKey(b && b.match_time);
      if (ka && kb && ka !== kb) return kb.localeCompare(ka);
      if (ka && !kb) return -1;
      if (!ka && kb) return 1;
      const na = parseMatchNoNumeric(a && a.match_no);
      const nb = parseMatchNoNumeric(b && b.match_no);
      if (na !== null && nb !== null && na !== nb) return nb - na;
      return Number((b && b.id) || 0) - Number((a && a.id) || 0);
    });
  }

  function sortMatchesByNoDesc(list) {
    return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
      const na = parseMatchNoNumeric(a && a.match_no);
      const nb = parseMatchNoNumeric(b && b.match_no);
      if (na !== null && nb !== null && na !== nb) return nb - na;
      if (na !== null && nb === null) return -1;
      if (na === null && nb !== null) return 1;
      const ka = normalizeMatchTimeKey(a && a.match_time);
      const kb = normalizeMatchTimeKey(b && b.match_time);
      if (ka && kb && ka !== kb) return kb.localeCompare(ka);
      if (ka && !kb) return -1;
      if (!ka && kb) return 1;
      return Number((b && b.id) || 0) - Number((a && a.id) || 0);
    });
  }

  function groupArchiveMatchesStructured(matches, enrolledTeams) {
    const teamGroupMap = new Map();
    (enrolledTeams || []).forEach((t) => {
      if (t.group_name) teamGroupMap.set(Number(t.team_id), String(t.group_name).trim());
    });

    const knockout = [];
    const groupMap = new Map();
    const other = [];

    (matches || []).forEach((m) => {
      const st = String(m.stage || '').trim();
      const rn = String(m.round_name || '').trim();
      const isKo =
        st === '淘汰赛' ||
        (!st && /(淘汰|决赛|半决|1\/[248]|季军|三四名|胜者组|败者组|附加赛|排位)/.test(rn));
      if (isKo) {
        knockout.push(m);
        return;
      }
      const hg = teamGroupMap.get(Number(m.home_team_id)) || '';
      const ag = teamGroupMap.get(Number(m.away_team_id)) || '';
      const isGrp =
        st === '小组赛' ||
        (st !== '联赛' && st !== '其他' && (Boolean(hg || ag) || /(小组|[A-Za-z0-9]+组)/.test(rn)));
      if (isGrp) {
        let gName = '';
        if (hg && ag && hg === ag) gName = hg;
        else {
          const gm = rn.match(/([A-Za-z0-9\u4e00-\u9fa5]{1,4}组)/);
          if (gm) gName = gm[1];
          else gName = hg || ag || '未分组';
        }
        if (!groupMap.has(gName)) groupMap.set(gName, []);
        groupMap.get(gName).push(m);
        return;
      }
      other.push(m);
    });

    const groupSections = Array.from(groupMap.keys())
      .sort((a, b) => {
        if (a === '未分组') return 1;
        if (b === '未分组') return -1;
        return a.localeCompare(b, 'zh-CN');
      })
      .map((gName) => ({ groupName: gName, matches: sortMatchesByNoDesc(groupMap.get(gName)) }));

    return {
      knockout: sortMatchesByNoDesc(knockout),
      groupSections,
      other: sortMatchesByNoDesc(other),
    };
  }

  const INITIAL_MATCHES_VISIBLE = 5;
  const LOAD_MORE_MATCHES_STEP = 6;
  const LEADERBOARD_PREVIEW_LIMIT = 5;

  function renderJerseyBadge(num, small = false) {
    const val = String(num || '').trim();
    if (!val) return '';
    return `<span class="jersey-num-badge${small ? ' is-sm' : ''}">${escapeHtml(val)}</span>`;
  }

  function renderPlayerRoleBadges({ isSpecial, isCaptain, isGoalkeeper } = {}) {
    let html = '';
    if (isSpecial) html += '<span class="player-role-badge is-special" title="足球特长生">T</span>';
    if (isCaptain) html += '<span class="player-role-badge is-captain" title="队长">C</span>';
    if (isGoalkeeper) html += '<span class="player-role-badge is-gk" title="守门员">GK</span>';
    return html;
  }

  function renderTelstarBallSvg(color, size = 18) {
    const s = Number(size) || 18;
    return `<svg class="ev-svg-icon" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.8" fill="#ffffff" stroke="${color}" stroke-width="1.5"/><polygon points="12,7.8 15.99,10.7 14.47,15.4 9.53,15.4 8.01,10.7" fill="${color}"/><path d="M12 7.8V5M15.99 10.7l2.67-.86M14.47 15.4l1.64 2.26M9.53 15.4l-1.64 2.26M8.01 10.7l-2.67-.86" stroke="${color}" stroke-width="1.35" stroke-linecap="round"/><path d="M9 2.77A9.7 9.7 0 0 1 15 2.77L12 5.05Z M19.85 6.3A9.7 9.7 0 0 1 21.7 12L18.62 9.82Z M19.85 17.7A9.7 9.7 0 0 1 15 21.23L16.1 17.64Z M9 21.23A9.7 9.7 0 0 1 4.15 17.7L7.9 17.64Z M2.3 12A9.7 9.7 0 0 1 4.15 6.3L5.38 9.82Z" fill="${color}"/></svg>`;
  }

  function renderEventSvgIcon(type, size = 18) {
    const s = Number(size) || 18;
    const cls = 'ev-svg-icon';
    if (type === 'goal') {
      return renderTelstarBallSvg('#16a34a', s);
    }
    if (type === 'assist') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 17.5c-.9-.4-1.3-1.4-.9-2.3l3.9-9.1c.3-.7 1.1-1 1.8-.6l2.4 1.4 1.2-2.6c.4-.8 1.4-1.1 2.1-.6l4.6 3.2c.9.6 1 1.9.3 2.7l-7.2 7.8c-.7.8-1.9 1-2.9.6l-5.3-.5z" fill="#f5a623"/><path d="M12.2 7.8l2.5 1.7M10.7 10.3l2.5 1.7" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/><path d="M14.2 17.6h3.6M13.2 20.6h6.8" stroke="#f5a623" stroke-width="2" stroke-linecap="round"/></svg>`;
    }
    if (type === 'sub_in') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,4 21,19 3,19" fill="#4ade80"/></svg>`;
    }
    if (type === 'sub_out') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,20 21,5 3,5" fill="#ef4444"/></svg>`;
    }
    if (type === 'penalty_goal') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16.5V5.5h18v11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="14.5" r="5.9" fill="#ffffff" stroke="#16a34a" stroke-width="1.3"/><polygon points="12,11.9 14.4,13.6 13.5,16.4 10.5,16.4 9.6,13.6" fill="#16a34a"/><path d="M12 11.9V9.1M14.4 13.6l2.5-.8M13.5 16.4l1.5 2M10.5 16.4l-1.5 2M9.6 13.6l-2.5-.8" stroke="#16a34a" stroke-width="1.05" stroke-linecap="round"/></svg>`;
    }
    if (type === 'penalty_miss') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16.5V5.5h18v11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="14.5" r="5.9" fill="#ffffff" stroke="#16a34a" stroke-width="1.25"/><polygon points="12,11.9 14.4,13.6 13.5,16.4 10.5,16.4 9.6,13.6" fill="#16a34a" opacity="0.88"/><path d="M6.8 9.2l10.4 10.6M17.2 9.2L6.8 19.8" stroke="#ef4444" stroke-width="2.7" stroke-linecap="round"/></svg>`;
    }
    if (type === 'own_goal') {
      return renderTelstarBallSvg('#6b7280', s);
    }
    if (type === 'yellow_card') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2.2" fill="#f5a623"/></svg>`;
    }
    if (type === 'red_card') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2.2" fill="#ef4444"/></svg>`;
    }
    if (type === 'second_yellow_red') {
      return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.4" y="5.8" width="10.2" height="15.2" rx="1.8" fill="#f5a623" transform="rotate(-14 8.5 13.4)"/><rect x="8.6" y="3.2" width="11" height="16.8" rx="2" fill="#ef4444"/></svg>`;
    }
    return '';
  }

  function renderArchiveStatusBadge(status) {
    const isOngoing = status === '进行中';
    return `<span class="${isOngoing ? 'badge-status-ongoing' : 'badge-status-finished'}">${isOngoing ? '进行中' : '已结束'}</span>`;
  }

  /* ---------- 定制矢量奖项图标（金靴奖球鞋 / FMVP 金球 / 冠亚季军奖牌） ---------- */
  function renderMedalIcon(tier = 'gold', size = 18) {
    const palettes = {
      gold: { outer: '#d97706', face: '#fde047', rim: '#b45309', text: '#78350f', ribbonL: '#dc2626', ribbonR: '#004e97', num: '1' },
      silver: { outer: '#64748b', face: '#f1f5f9', rim: '#475569', text: '#1e293b', ribbonL: '#2563eb', ribbonR: '#0284c7', num: '2' },
      bronze: { outer: '#c2410c', face: '#fdba74', rim: '#9a3412', text: '#7c2d12', ribbonL: '#b45309', ribbonR: '#7c2d12', num: '3' },
    };
    const p = palettes[tier] || palettes.gold;
    return `<svg class="award-svg-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7.5 2h4l1.5 6.2H9.8L7.5 2z" fill="${p.ribbonL}"/>
      <path d="M16.5 2h-4l-1.5 6.2h3.2L16.5 2z" fill="${p.ribbonR}"/>
      <circle cx="12" cy="14.5" r="7.2" fill="${p.outer}" stroke="${p.rim}" stroke-width="1.2"/>
      <circle cx="12" cy="14.5" r="5.3" fill="${p.face}"/>
      <text x="12" y="17.2" text-anchor="middle" font-size="8.2" font-weight="900" fill="${p.text}" font-family="Arial, sans-serif">${p.num}</text>
    </svg>`;
  }

  function renderGoldenBootIcon(size = 20) {
    return `<svg class="award-svg-icon" width="${size}" height="${size}" viewBox="0 0 28 24" fill="none" aria-hidden="true">
      <path d="M5 5.5c0-.8.7-1.5 1.5-1.5h4.2c.6 0 1.2.4 1.4 1l1.1 3.3c.3.9 1.1 1.6 2 1.8l5.8 1.4c2.4.6 4 2.2 4 4.3 0 1.2-.9 2.2-2.2 2.2H5.8C4.8 18 4 17.2 4 16.2V7c0-.8.4-1.5 1-1.5z" fill="#f59e0b" stroke="#92400e" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M7 6h2.8l.9 2.9c.4 1.3 1.5 2.3 2.9 2.6l5.4 1.3c1.6.4 2.8 1.2 3 2.3H6.4V6.8C6.4 6.3 6.6 6 7 6z" fill="#fde047"/>
      <path d="M11.6 9.8l2-1.1M13.4 11.2l2-1M15.4 12.2l1.8-.9" stroke="#92400e" stroke-width="1.2" stroke-linecap="round"/>
      <rect x="4.5" y="17.5" width="20" height="2" rx="1" fill="#92400e"/>
      <rect x="6.5" y="19.5" width="2.1" height="2.6" rx="0.6" fill="#b45309"/>
      <rect x="11.5" y="19.5" width="2.1" height="2.6" rx="0.6" fill="#b45309"/>
      <rect x="17" y="19.5" width="2.1" height="2.6" rx="0.6" fill="#b45309"/>
      <rect x="21.2" y="19.5" width="2.1" height="2.6" rx="0.6" fill="#b45309"/>
    </svg>`;
  }

  function renderGoldenBallIcon(size = 20) {
    return `<svg class="award-svg-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.6" fill="#f59e0b" stroke="#92400e" stroke-width="1.3"/>
      <circle cx="10.6" cy="10.2" r="7.2" fill="#fde047" opacity="0.72"/>
      <polygon points="12,7.6 15.6,10.2 14.2,14.4 9.8,14.4 8.4,10.2" fill="#b45309"/>
      <path d="M12 7.6V2.6M15.6 10.2l4.8-1.5M14.2 14.4l3 4.2M9.8 14.4l-3 4.2M8.4 10.2L3.6 8.7" stroke="#92400e" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M9.6 3.1L12 2.4l2.4.7M19.8 6.8l.9 2.3-.7 2.2M18.9 17.4l-1.9 1.6-2.4.4M5.1 17.4l1.9 1.6 2.4.4M4.2 6.8l-.9 2.3.7 2.2" stroke="#92400e" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="8.8" cy="7.2" r="1.4" fill="#fef9c3" opacity="0.9"/>
    </svg>`;
  }

  /* ---------- 0. 首页赛程滚动栏（新闻动态上方，默认定位于最近完赛，向前4完赛/向后4未赛） ---------- */
  function formatTickerTimeHtml(raw) {
    const str = String(raw || '').trim();
    if (!str) return '<div class="match-ticker-date">时间待定</div>';
    const dMatch = str.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    const tMatch = str.match(/(\d{1,2}:\d{2})/);
    if (dMatch) {
      const md = `${dMatch[2].padStart(2, '0')}-${dMatch[3].padStart(2, '0')}`;
      return `<div class="match-ticker-date">${escapeHtml(md)}</div>${tMatch ? `<div class="match-ticker-clock">${escapeHtml(tMatch[1])}</div>` : ''}`;
    }
    return `<div class="match-ticker-date">${escapeHtml(str)}</div>`;
  }

  function renderHomeMatchTicker(ticker) {
    const items = ticker && Array.isArray(ticker.items) ? ticker.items : [];
    if (!items.length) return '';
    const defaultIdx = Math.min(Math.max(0, Number(ticker.defaultIndex || 0)), items.length - 1);
    const completedCnt = Number(ticker.completedCount || 0);
    const scheduledCnt = Number(ticker.scheduledCount || 0);

    return `
      <section class="match-ticker-section" aria-label="赛程速览">
        <div class="match-ticker-head">
          <h2 class="match-ticker-title">
            <span>赛程速览</span>
            ${completedCnt > 0 ? `<span class="badge badge-blue" style="font-size:11.5px;">近期赛果 ${completedCnt}</span>` : ''}
            ${scheduledCnt > 0 ? `<span class="badge badge-green" style="font-size:11.5px;">即将开赛 ${scheduledCnt}</span>` : ''}
          </h2>
          <div style="display:flex;align-items:center;gap:12px;">
            <span id="matchTickerPos" style="font-size:12.5px;color:var(--text-muted);font-weight:600;">${defaultIdx + 1} / ${items.length}</span>
            <a href="#/calendar" class="section-more" style="font-size:13px;">赛程日历 →</a>
          </div>
        </div>

        <div class="match-ticker-shell">
          <button type="button" class="match-ticker-arrow" id="matchTickerPrevBtn" aria-label="查看更早比赛" ${defaultIdx <= 0 ? 'disabled' : ''}>&#8249;</button>
          <div class="match-ticker-viewport" id="matchTickerViewport">
            <div class="match-ticker-track" id="matchTickerTrack">
              ${items
                .map((m, idx) => {
                  const isComp = m.status === 'completed';
                  const hasPen =
                    isComp &&
                    m.home_penalty_score !== null &&
                    m.home_penalty_score !== undefined &&
                    m.away_penalty_score !== null &&
                    m.away_penalty_score !== undefined;
                  const roundLabel = String(m.round_name || m.stage || '').trim();
                  return `
                    <a href="#/matches/${m.id}" class="match-ticker-card ${idx === defaultIdx ? 'is-active' : ''}" data-ticker-idx="${idx}">
                      <div class="match-ticker-top">
                        <div class="match-ticker-archive" title="${escapeHtml(m.archive_title)}">${escapeHtml(m.archive_title || '协会赛事')}</div>
                        ${roundLabel ? `<div class="match-ticker-round" title="${escapeHtml(roundLabel)}">${escapeHtml(roundLabel)}</div>` : ''}
                      </div>
                      <div class="match-ticker-main">
                        <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.home_team_name)}" title="${escapeHtml(m.home_team_name)}" class="match-ticker-logo" loading="lazy">
                        <div class="match-ticker-center">
                          ${
                            isComp
                              ? `<div class="match-ticker-score">${m.home_score ?? 0} : ${m.away_score ?? 0}</div>
                                 ${hasPen ? `<div class="match-ticker-pen">点 ${m.home_penalty_score}:${m.away_penalty_score}</div>` : ''}`
                              : `<div class="match-ticker-time">${formatTickerTimeHtml(m.match_time)}</div>
                                 <div class="match-ticker-upcoming-wrap"><span class="match-ticker-upcoming-tag">未开始</span></div>`
                          }
                        </div>
                        <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.away_team_name)}" title="${escapeHtml(m.away_team_name)}" class="match-ticker-logo" loading="lazy">
                      </div>
                      <div class="match-ticker-meta">
                        <div class="match-ticker-venue" title="${escapeHtml(m.venue || '')}">${escapeHtml(m.venue || '场地待定')}</div>
                      </div>
                    </a>
                  `;
                })
                .join('')}
            </div>
          </div>
          <button type="button" class="match-ticker-arrow" id="matchTickerNextBtn" aria-label="查看后续比赛" ${defaultIdx >= items.length - 1 ? 'disabled' : ''}>&#8250;</button>
        </div>
      </section>
    `;
  }

  function bindHomeMatchTicker(ticker) {
    const items = ticker && Array.isArray(ticker.items) ? ticker.items : [];
    if (!items.length) return;
    const viewport = document.getElementById('matchTickerViewport');
    const prevBtn = document.getElementById('matchTickerPrevBtn');
    const nextBtn = document.getElementById('matchTickerNextBtn');
    const posEl = document.getElementById('matchTickerPos');
    if (!viewport || !prevBtn || !nextBtn) return;

    let activeIdx = Math.min(Math.max(0, Number(ticker.defaultIndex || 0)), items.length - 1);

    function syncTicker(smooth) {
      const cards = viewport.querySelectorAll('.match-ticker-card');
      cards.forEach((c, i) => c.classList.toggle('is-active', i === activeIdx));
      prevBtn.disabled = activeIdx <= 0;
      nextBtn.disabled = activeIdx >= items.length - 1;
      if (posEl) posEl.textContent = `${activeIdx + 1} / ${items.length}`;

      const activeCard = cards[activeIdx];
      if (activeCard) {
        const targetLeft = Math.max(
          0,
          Math.min(
            viewport.scrollWidth - viewport.clientWidth,
            activeCard.offsetLeft - (viewport.clientWidth - activeCard.offsetWidth) / 2
          )
        );
        viewport.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
      }
    }

    prevBtn.addEventListener('click', () => {
      if (activeIdx <= 0) return;
      activeIdx -= 1;
      syncTicker(true);
    });

    nextBtn.addEventListener('click', () => {
      if (activeIdx >= items.length - 1) return;
      activeIdx += 1;
      syncTicker(true);
    });

    window.requestAnimationFrame(() => syncTicker(false));
  }

  function groupTimelineEventsByTime(events, homeTeamId) {
    const groups = [];
    const byKey = new Map();
    for (const ev of events || []) {
      const isHt = Boolean(ev.is_halftime);
      const key = isHt ? 'HT' : `${Number(ev.period || 0)}:${Number(ev.minute || 0)}:${Number(ev.extra_minute || 0)}`;
      let grp = byKey.get(key);
      if (!grp) {
        grp = {
          key,
          is_halftime: isHt,
          minute_label: ev.minute_label || (isHt ? '半场' : `${Number(ev.minute || 0)}'`),
          home: [],
          away: [],
        };
        byKey.set(key, grp);
        groups.push(grp);
      }
      if (Number(ev.team_id) === Number(homeTeamId)) grp.home.push(ev);
      else grp.away.push(ev);
    }
    return groups;
  }

  function groupSideEventsByPlayer(list) {
    const buckets = [];
    const byPlayer = new Map();
    (list || []).forEach((ev, idx) => {
      const key = ev.player_id ? `p:${Number(ev.player_id)}` : `e:${Number(ev.id || idx)}`;
      let b = byPlayer.get(key);
      if (!b) {
        b = { primary: ev, events: [] };
        byPlayer.set(key, b);
        buckets.push(b);
      }
      b.events.push(ev);
    });
    return buckets;
  }

  function renderMergedBucketRowsHtml(bucket) {
    const first = bucket.primary || {};
    const evList = Array.isArray(bucket.events) ? bucket.events : [];
    const pBadge = renderJerseyBadge(first.player_jersey, true);
    const pName = first.player_id
      ? `<a href="#/players/${first.player_id}" class="player-name-text" style="font-weight:700;">${escapeHtml(first.player_name || '球员')}</a>`
      : `<strong class="player-name-text">${escapeHtml(first.player_name || '球员')}</strong>`;
    const pWho = `<span class="timeline-ev-who">${pBadge}${pName}${renderPlayerRoleBadges({ isSpecial: first.player_is_special })}</span>`;

    const primaryIconsHtml = evList
      .map((ev) => {
        if (ev.event_type === 'substitution') {
          return `<span class="timeline-ev-ic" title="换上">${renderEventSvgIcon('sub_in', 17)}</span>`;
        }
        const tip = ev.event_type === 'penalty_goal' ? '打进点球' : ev.event_type === 'goal' ? '进球' : (ev.event_label || '');
        return `<span class="timeline-ev-ic" title="${escapeHtml(tip)}">${renderEventSvgIcon(ev.event_type, 18)}</span>`;
      })
      .join('');

    const rows = [
      `<div class="timeline-ev-head">${pWho}<div class="timeline-ic-stack">${primaryIconsHtml}</div></div>`,
    ];

    for (const ev of evList) {
      const isSub = ev.event_type === 'substitution';
      const rBadge = renderJerseyBadge(ev.related_player_jersey, true);
      const rWeight = isSub ? '700' : '600';
      const rName = ev.related_player_id
        ? `<a href="#/players/${ev.related_player_id}" class="player-name-text" style="font-weight:${rWeight};">${escapeHtml(ev.related_player_name || '球员')}</a>`
        : ev.related_player_name
        ? isSub
          ? `<strong class="player-name-text">${escapeHtml(ev.related_player_name)}</strong>`
          : `<span class="player-name-text" style="font-weight:600;">${escapeHtml(ev.related_player_name)}</span>`
        : '';
      const rWho = rName
        ? `<span class="timeline-ev-who">${rBadge}${rName}${renderPlayerRoleBadges({ isSpecial: ev.related_player_is_special })}</span>`
        : '';

      if (isSub && rWho) {
        rows.push(`<div class="timeline-ev-line">${rWho}<span class="timeline-ev-ic" title="换下">${renderEventSvgIcon('sub_out', 17)}</span></div>`);
      } else if ((ev.event_type === 'goal' || ev.event_type === 'penalty_goal') && rWho) {
        rows.push(`<div class="timeline-ev-line is-sub">${rWho}<span class="timeline-ev-ic" title="助攻">${renderEventSvgIcon('assist', 17)}</span></div>`);
      }
    }

    for (const ev of evList) {
      if (ev.note) {
        rows.push(`<div class="timeline-ev-note">${escapeHtml(ev.note)}</div>`);
      }
    }
    return `<div class="timeline-ev-rows">${rows.join('')}</div>`;
  }

  /* ---------- 左右分列赛况时间轴（同人同时间合并于一框并上对齐，图形标识统一居卡片最右侧） ---------- */
  function renderMatchTimelineHtml(match) {
    const events = Array.isArray(match.events) ? match.events : [];
    if (!events.length) {
      return '<div style="text-align:center;font-size:13px;color:var(--text-muted);padding:14px;">暂无赛况记录</div>';
    }
    const groups = groupTimelineEventsByTime(events, match.home_team_id);
    const renderSideStack = (list) => {
      if (!list.length) return '';
      const buckets = groupSideEventsByPlayer(list);
      return `<div class="timeline-side-stack">${buckets
        .map((bucket) => `<div class="timeline-bubble is-icon-right">${renderMergedBucketRowsHtml(bucket)}</div>`)
        .join('')}</div>`;
    };
    return `
      <div class="timeline-team-legend">
        <div class="timeline-legend-home team-name-text">${escapeHtml(match.home_team_name || '主队')}</div>
        <div style="text-align:center;color:var(--text-muted);font-size:11.5px;">时间</div>
        <div class="timeline-legend-away team-name-text">${escapeHtml(match.away_team_name || '客队')}</div>
      </div>
      <div class="match-timeline">
        ${groups
          .map(
            (grp) => `
              <div class="timeline-row">
                <div class="timeline-side timeline-side-home">${renderSideStack(grp.home)}</div>
                <div class="timeline-axis"><span class="timeline-min-pill${grp.is_halftime ? ' is-halftime' : ''}">${escapeHtml(grp.minute_label)}</span></div>
                <div class="timeline-side timeline-side-away">${renderSideStack(grp.away)}</div>
              </div>
            `
          )
          .join('')}
      </div>
    `;
  }

  /* ---------- 1. 赛事纵向横栏卡片（封面、状态、赛事名称、学年和起止日期） ---------- */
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
            ${renderArchiveStatusBadge(a.event_status || '已结束')}
            <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
            <span>起止日期：${escapeHtml(dateRange)}</span>
          </div>
        </div>
        <div class="archive-row-arrow">查看详情 →</div>
      </a>
    `;
  }

  /* ---------- 2. 比赛卡片（仅未开始标注、上方居中数字场序、可选执裁职务徽标、点击卡片直达比赛详情） ---------- */
  function renderMatchCard(m, showArchiveLink = false, showOutcome = false, extraRoleLabel = '') {
    const isCompleted = m.status === 'completed';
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

    const roleBadgeHtml = extraRoleLabel
      ? `<span class="badge ${String(extraRoleLabel).includes('主裁判') ? 'badge-gold' : 'badge-green'}">${escapeHtml(extraRoleLabel)}</span>`
      : '';

    return `
      <a href="#/matches/${m.id}" class="match-card match-card-link">
        <div class="match-card-head match-card-head-3col">
          <div class="match-card-head-left">
            ${outcomeHtml}
            ${roleBadgeHtml}
            ${showArchiveLink && m.archive_title ? `<span style="font-weight:700;color:var(--xjtu-blue);">${escapeHtml(m.archive_title)}</span>` : ''}
            ${m.stage ? `<span class="badge badge-gray">${escapeHtml(m.stage)}</span>` : ''}
            ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
            ${!isCompleted ? '<span class="badge badge-gray">未开始</span>' : ''}
          </div>
          <div class="match-card-head-center">
            ${m.match_no ? `<span class="match-no-pill">${escapeHtml(m.match_no)}</span>` : ''}
          </div>
          <div class="match-card-head-right">
            ${m.match_time ? `<span>${escapeHtml(m.match_time)}</span>` : ''}
            ${m.venue ? `<span>${escapeHtml(m.venue)}</span>` : ''}
          </div>
        </div>

        <div class="match-card-main">
          <div class="match-team-side home">
            <span class="team-name-text">${escapeHtml(m.home_team_name)}</span>
            <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.home_team_name)}" class="match-team-logo" loading="lazy">
          </div>

          <div class="match-score-box">
            ${
              isCompleted
                ? `<div class="match-score-num">${m.home_score ?? 0} : ${m.away_score ?? 0}</div>
                   ${hasPen ? `<div class="match-score-pen">点球 ${m.home_penalty_score} : ${m.away_penalty_score}</div>` : ''}`
                : `<div class="match-score-vs">VS</div>`
            }
          </div>

          <div class="match-team-side">
            <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.away_team_name)}" class="match-team-logo" loading="lazy">
            <span class="team-name-text">${escapeHtml(m.away_team_name)}</span>
          </div>
        </div>

        ${
          m.notes
            ? `<div style="padding:0 18px 12px;font-size:12.5px;color:var(--text-muted);text-align:center;">${escapeHtml(m.notes)}</div>`
            : ''
        }
      </a>
    `;
  }

  /* ---------- 2.2 比赛详情二级页面（上方居中场序号 + 双方比分/赛事/阶段 + 全事件图标图例 + 赛中事件时间轴） ---------- */
  async function renderMatchDetailPage(mainEl, matchId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载比赛详情...</div>';
    const data = await apiFetch(`/api/public/matches/${matchId}`);
    const m = data.item;
    const isCompleted = m.status === 'completed';
    const events = Array.isArray(m.events) ? m.events : [];
    const lineups = m.lineups && typeof m.lineups === 'object' ? m.lineups : { home: [], away: [] };
    const homeLineup = Array.isArray(lineups.home) ? lineups.home : [];
    const awayLineup = Array.isArray(lineups.away) ? lineups.away : [];
    const hasPen =
      isCompleted &&
      m.home_penalty_score !== null &&
      m.home_penalty_score !== undefined &&
      m.away_penalty_score !== null &&
      m.away_penalty_score !== undefined;

    const backHref = (returnInfo && returnInfo.href) || `#/archives/${m.archive_id}`;
    const backLabel = (returnInfo && returnInfo.label) || '← 返回赛事详情';
    // 历史交锋仅在比赛未开始（且赛事未结束）时显示，赛后隐藏
    const showH2H = !isCompleted && m.event_status !== '已结束';
    const h2h = m.h2h && typeof m.h2h === 'object' ? m.h2h : { total: 0, home_wins: 0, draws: 0, away_wins: 0, home_goals: 0, away_goals: 0, matches: [] };
    const recentForm = m.recent_form && typeof m.recent_form === 'object' ? m.recent_form : { home: [], away: [] };
    const refereeCrew = Array.isArray(m.referee_crew) ? m.referee_crew : [];

    const renderFormPills = (list) => {
      if (!Array.isArray(list) || !list.length) {
        return '<span style="font-size:12.5px;color:var(--text-muted);">暂无近期完赛记录</span>';
      }
      return list
        .map((f) => {
          const cls = f.result === 'W' ? 'is-win' : f.result === 'L' ? 'is-loss' : 'is-draw';
          const lbl = f.result === 'W' ? '胜' : f.result === 'L' ? '负' : '平';
          const tip = `${f.match_time || ''} vs ${f.opponent_name} (${f.score_text})`;
          return `<a href="#/matches/${f.match_id}" class="form-result-pill ${cls}" title="${escapeHtml(tip)}">${lbl}</a>`;
        })
        .join('');
    };

    const h2hTotal = Number(h2h.total || 0);
    const hwPct = h2hTotal > 0 ? Math.round((Number(h2h.home_wins || 0) / h2hTotal) * 100) : 33;
    const drPct = h2hTotal > 0 ? Math.round((Number(h2h.draws || 0) / h2hTotal) * 100) : 34;
    const awPct = Math.max(0, 100 - hwPct - drPct);

    const eventLegendItems = [
      { type: 'goal', label: '进球' },
      { type: 'assist', label: '助攻' },
      { type: 'sub_out', label: '换下' },
      { type: 'sub_in', label: '换上' },
      { type: 'penalty_goal', label: '打进点球' },
      { type: 'penalty_miss', label: '失点' },
      { type: 'own_goal', label: '乌龙' },
      { type: 'yellow_card', label: '黄牌' },
      { type: 'red_card', label: '红牌' },
      { type: 'second_yellow_red', label: '双黄变一红' },
    ];

    const renderTeamLineupCol = (teamId, teamName, teamLogo, starters) => `
      <div class="match-lineup-col">
        <div class="match-lineup-col-head">
          <a href="#/teams/${teamId}" class="match-lineup-team-link">
            <img src="${escapeHtml(teamLogo || '/assets/logo-default.svg')}" alt="${escapeHtml(teamName)}" class="match-lineup-team-logo" loading="lazy">
            <span class="team-name-text" style="font-weight:800;font-size:15px;">${escapeHtml(teamName || '')}</span>
          </a>
          <span class="badge badge-gray">${starters.length} 人</span>
        </div>
        ${
          starters.length
            ? `<div class="match-lineup-list">
                ${starters
                  .map(
                    (p) => `
                  <a href="#/players/${p.player_id}" class="match-lineup-row">
                    <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.player_name)}" class="match-lineup-avatar" loading="lazy">
                    <div class="match-lineup-player-info">
                      ${renderJerseyBadge(p.jersey_number, true)}
                      <span class="player-name-text" style="font-weight:700;">${escapeHtml(p.player_name)}</span>
                      ${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete, isCaptain: p.is_captain, isGoalkeeper: p.is_goalkeeper })}
                    </div>
                  </a>
                `
                  )
                  .join('')}
              </div>`
            : '<div class="match-lineup-empty">暂未录入首发名单</div>'
        }
      </div>
    `;

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${!isCompleted ? `<a href="/api/public/matches/${m.id}/calendar.ics" class="btn btn-outline btn-sm">加入日历</a>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="genMatchPosterBtn">生成战报图</button>
            <button type="button" class="btn btn-ghost btn-sm" id="copyMatchShareBtn">复制本页分享链接</button>
            ${m.archive_id && backHref !== `#/archives/${m.archive_id}` ? `<a href="#/archives/${m.archive_id}" class="btn btn-primary btn-sm">查看所属赛事 →</a>` : ''}
          </div>
        </div>

        <article class="detail-card match-detail-hero">
          ${m.match_no ? `<div class="match-detail-no-row"><span class="match-no-pill is-lg">${escapeHtml(m.match_no)}</span></div>` : ''}
          <div class="match-detail-tags">
            ${m.academic_year ? `<span class="badge badge-gray">${escapeHtml(m.academic_year)}</span>` : ''}
            ${m.archive_title ? `<a href="#/archives/${m.archive_id}" class="badge badge-blue" style="font-size:12.5px;">${escapeHtml(m.archive_title)}</a>` : ''}
            ${m.stage ? `<span class="badge badge-gold">${escapeHtml(m.stage)}</span>` : ''}
            ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
            ${!isCompleted ? '<span class="badge badge-gray">未开始</span>' : ''}
          </div>

          <div class="match-detail-scoreboard">
            <a href="#/teams/${m.home_team_id}" class="match-detail-team is-home">
              <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.home_team_name)}" class="match-detail-logo">
              <div class="match-detail-team-name team-name-text">${escapeHtml(m.home_team_name)}</div>
            </a>

            <div class="match-detail-score-col">
              ${
                isCompleted
                  ? `<div class="match-detail-score">${m.home_score ?? 0} : ${m.away_score ?? 0}</div>
                     ${hasPen ? `<div class="match-detail-pen">点球大战 ${m.home_penalty_score} : ${m.away_penalty_score}</div>` : ''}`
                  : `<div class="match-detail-vs">VS</div>`
              }
            </div>

            <a href="#/teams/${m.away_team_id}" class="match-detail-team is-away">
              <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="${escapeHtml(m.away_team_name)}" class="match-detail-logo">
              <div class="match-detail-team-name team-name-text">${escapeHtml(m.away_team_name)}</div>
            </a>
          </div>

          <div class="match-detail-meta">
            ${m.match_time ? `<span>比赛时间：${escapeHtml(m.match_time)}</span>` : ''}
            ${m.venue ? `<span>比赛场地：${escapeHtml(m.venue)}</span>` : ''}
            ${m.notes ? `<span>备注：${escapeHtml(m.notes)}</span>` : ''}
          </div>
        </article>

        <div class="match-detail-tabs" id="matchDetailTabs" role="tablist">
          <button type="button" class="match-detail-tab active" data-match-tab="events" role="tab" aria-selected="true">赛况</button>
          <button type="button" class="match-detail-tab" data-match-tab="lineups" role="tab" aria-selected="false">首发阵容</button>
          <button type="button" class="match-detail-tab" data-match-tab="referees" role="tab" aria-selected="false">裁判组</button>
          ${showH2H ? '<button type="button" class="match-detail-tab" data-match-tab="h2h" role="tab" aria-selected="false">历史交锋</button>' : ''}
        </div>

        <div data-match-panel="events">
          <section class="detail-card match-event-legend-card">
            <div class="match-event-legend-title">事件标识说明</div>
            <div class="match-event-legend-grid">
              ${eventLegendItems
                .map(
                  (it) => `<span class="match-legend-chip"><span class="match-legend-icon">${renderEventSvgIcon(it.type, 18)}</span><span>${it.label}</span></span>`
                )
                .join('')}
            </div>
          </section>

          <section class="detail-card">
            <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">赛况${events.length ? `（共 ${events.length} 条）` : ''}</h2>
            ${
              isCompleted
                ? renderMatchTimelineHtml(m)
                : '<div style="text-align:center;font-size:14px;color:var(--text-muted);padding:24px;">该场比赛尚未开始，开赛完赛后将在此展示赛况时间轴</div>'
            }
          </section>
        </div>

        <div data-match-panel="lineups" class="hidden">
          <section class="detail-card">
            <h2 style="margin:0 0 16px;font-size:19px;color:var(--xjtu-blue-dark);">首发阵容</h2>
            ${
              homeLineup.length || awayLineup.length
                ? `<div class="match-lineup-grid">
                    ${renderTeamLineupCol(m.home_team_id, m.home_team_name, m.home_team_logo, homeLineup)}
                    ${renderTeamLineupCol(m.away_team_id, m.away_team_name, m.away_team_logo, awayLineup)}
                  </div>`
                : '<div style="text-align:center;font-size:14px;color:var(--text-muted);padding:24px;">暂未录入本场比赛首发阵容</div>'
            }
          </section>
        </div>

        <div data-match-panel="referees" class="hidden">
          <section class="detail-card">
            <h2 style="margin:0 0 16px;font-size:19px;color:var(--xjtu-blue-dark);">裁判组</h2>
            ${
              refereeCrew.length
                ? `<div class="match-referee-grid">
                    ${refereeCrew
                      .map(
                        (rf) => `
                      <a href="#/referees/${rf.id}" class="match-referee-card">
                        <img src="${escapeHtml(rf.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(rf.name)}" class="match-referee-photo" loading="lazy">
                        <div class="match-referee-info">
                          <span class="badge ${rf.role === '主裁判' ? 'badge-gold' : 'badge-gray'}" style="margin-bottom:4px;">${escapeHtml(rf.role)}</span>
                          <div class="match-referee-name player-name-text">${escapeHtml(rf.name)}</div>
                          <span class="badge badge-blue">${escapeHtml(rf.level || '校级裁判')}</span>
                        </div>
                      </a>
                    `
                      )
                      .join('')}
                  </div>`
                : '<div style="text-align:center;font-size:14px;color:var(--text-muted);padding:24px;">暂未指派本场比赛裁判组</div>'
            }
          </section>
        </div>

        ${
          showH2H
            ? `<div data-match-panel="h2h" class="hidden">
          <section class="detail-card" style="margin-bottom:18px;">
            <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">近期状态</h2>
            <div class="h2h-form-grid">
              <div class="h2h-form-box">
                <a href="#/teams/${m.home_team_id}" class="h2h-form-team">
                  <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="" class="h2h-mini-logo">
                  <span class="team-name-text">${escapeHtml(m.home_team_name)}</span>
                </a>
                <div class="h2h-form-pills">${renderFormPills(recentForm.home)}</div>
              </div>
              <div class="h2h-form-box">
                <a href="#/teams/${m.away_team_id}" class="h2h-form-team">
                  <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="" class="h2h-mini-logo">
                  <span class="team-name-text">${escapeHtml(m.away_team_name)}</span>
                </a>
                <div class="h2h-form-pills">${renderFormPills(recentForm.away)}</div>
              </div>
            </div>
          </section>

          <section class="detail-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
              <h2 style="margin:0;font-size:19px;color:var(--xjtu-blue-dark);">历史交锋记录${h2hTotal ? `（共 ${h2hTotal} 场）` : ''}</h2>
            </div>
            ${
              h2hTotal
                ? `
                  <div class="h2h-summary-wrap">
                    <div class="h2h-summary-counts">
                      <div class="h2h-count-col is-home">
                        <strong class="h2h-count-num">${h2h.home_wins || 0}</strong>
                        <span class="team-name-text">${escapeHtml(m.home_team_name)} 胜</span>
                      </div>
                      <div class="h2h-count-col is-draw">
                        <strong class="h2h-count-num">${h2h.draws || 0}</strong>
                        <span>平局</span>
                      </div>
                      <div class="h2h-count-col is-away">
                        <strong class="h2h-count-num">${h2h.away_wins || 0}</strong>
                        <span class="team-name-text">${escapeHtml(m.away_team_name)} 胜</span>
                      </div>
                    </div>
                    <div class="h2h-ratio-bar">
                      <span class="h2h-bar-home" style="width:${hwPct}%;"></span>
                      <span class="h2h-bar-draw" style="width:${drPct}%;"></span>
                      <span class="h2h-bar-away" style="width:${awPct}%;"></span>
                    </div>
                  </div>
                  <div class="h2h-match-list">
                    ${(h2h.matches || [])
                      .map((hm) => {
                        const hmPen =
                          hm.home_penalty_score !== null &&
                          hm.home_penalty_score !== undefined &&
                          hm.away_penalty_score !== null &&
                          hm.away_penalty_score !== undefined;
                        return `
                          <a href="#/matches/${hm.id}" class="h2h-match-row ${hm.is_current ? 'is-current' : ''}">
                            <div class="h2h-match-meta">
                              ${hm.academic_year ? `<span class="badge badge-gray">${escapeHtml(hm.academic_year)}</span>` : ''}
                              <span style="font-weight:700;color:var(--xjtu-blue);">${escapeHtml(hm.archive_title)}</span>
                              ${hm.round_name ? `<span class="badge badge-blue">${escapeHtml(hm.round_name)}</span>` : ''}
                              ${hm.is_current ? '<span class="badge badge-gold">本场</span>' : ''}
                              ${hm.match_time ? `<span style="color:var(--text-muted);">${escapeHtml(hm.match_time)}</span>` : ''}
                            </div>
                            <div class="h2h-match-teams">
                              <span class="team-name-text" style="text-align:right;font-weight:800;">${escapeHtml(hm.home_team_name)}</span>
                              <span class="h2h-match-score">${hm.home_score}:${hm.away_score}${hmPen ? `<small>(${hm.home_penalty_score}:${hm.away_penalty_score})</small>` : ''}</span>
                              <span class="team-name-text" style="text-align:left;font-weight:800;">${escapeHtml(hm.away_team_name)}</span>
                            </div>
                          </a>
                        `;
                      })
                      .join('')}
                  </div>
                `
                : '<div style="text-align:center;font-size:14px;color:var(--text-muted);padding:24px;">两队暂无历史已完赛交锋记录</div>'
            }
          </section>
        </div>`
            : ''
        }
      </div>
    `;

    const posterBtn = document.getElementById('genMatchPosterBtn');
    if (posterBtn && global.PosterGenerator) {
      posterBtn.addEventListener('click', () => global.PosterGenerator.openMatchPoster(m));
    }
    const shareMatchBtn = document.getElementById('copyMatchShareBtn');
    if (shareMatchBtn) {
      shareMatchBtn.addEventListener('click', async () => {
        const url = `${global.location.origin}/share/matches/${m.id}`;
        const ok = await global.AppApi.copyText(url);
        global.AppApi.showToast(ok ? '已复制分享链接（微信/QQ自动显示战报卡片）' : '复制失败，请手动复制地址栏', ok ? 'success' : 'warning');
      });
    }

    const tabsWrap = document.getElementById('matchDetailTabs');
    if (tabsWrap) {
      tabsWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-match-tab]');
        if (!btn) return;
        const tabKey = btn.getAttribute('data-match-tab');
        tabsWrap.querySelectorAll('[data-match-tab]').forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        mainEl.querySelectorAll('[data-match-panel]').forEach((panel) => {
          panel.classList.toggle('hidden', panel.getAttribute('data-match-panel') !== tabKey);
        });
      });
    }
  }

  /* ---------- 2.5 淘汰赛赛程图（自适应 4/8/16 强与单败/双败赛制） ---------- */
  function buildKnockoutBracketSchema(format, teamCount, hasThirdPlace) {
    const fmt = format === 'double' ? 'double' : 'single';
    const cnt = [4, 8, 16].includes(Number(teamCount)) ? Number(teamCount) : 8;
    const makeSlots = (prefix, count, baseLabel) =>
      Array.from({ length: count }, (_, i) => ({
        id: `${prefix}-${i + 1}`,
        label: count === 1 ? baseLabel : `${baseLabel} ${i + 1}`,
      }));

    if (fmt === 'single') {
      const rounds = [];
      if (cnt === 16) rounds.push({ title: '1/8 决赛', slots: makeSlots('S-R16', 8, '1/8 决赛') });
      if (cnt >= 8) rounds.push({ title: '1/4 决赛', slots: makeSlots('S-QF', 4, '1/4 决赛') });
      rounds.push({ title: '半决赛', slots: makeSlots('S-SF', 2, '半决赛') });
      rounds.push({ title: '总决赛', slots: [{ id: 'S-F-1', label: '总决赛' }] });
      return {
        format: 'single',
        team_count: cnt,
        sections: [{ key: 'main', title: '', tone: 'main', rounds }],
        thirdPlace: hasThirdPlace ? { id: 'S-3RD', label: '三四名决赛' } : null,
      };
    }

    const winnersRounds = [];
    const losersRounds = [];
    if (cnt === 4) {
      winnersRounds.push({ title: '胜者组半决赛', slots: makeSlots('W-R1', 2, '胜者组半决赛') });
      winnersRounds.push({ title: '胜者组决赛', slots: [{ id: 'W-F-1', label: '胜者组决赛' }] });
      losersRounds.push({ title: '败者组第 1 轮', slots: [{ id: 'L-R1-1', label: '败者组第 1 轮' }] });
      losersRounds.push({ title: '败者组决赛', slots: [{ id: 'L-F-1', label: '败者组决赛' }] });
    } else if (cnt === 8) {
      winnersRounds.push({ title: '胜者组 1/4 决赛', slots: makeSlots('W-R1', 4, '胜者组 1/4 决赛') });
      winnersRounds.push({ title: '胜者组半决赛', slots: makeSlots('W-R2', 2, '胜者组半决赛') });
      winnersRounds.push({ title: '胜者组决赛', slots: [{ id: 'W-F-1', label: '胜者组决赛' }] });
      losersRounds.push({ title: '败者组第 1 轮', slots: makeSlots('L-R1', 2, '败者组第 1 轮') });
      losersRounds.push({ title: '败者组第 2 轮', slots: makeSlots('L-R2', 2, '败者组第 2 轮') });
      losersRounds.push({ title: '败者组半决赛', slots: [{ id: 'L-R3-1', label: '败者组半决赛' }] });
      losersRounds.push({ title: '败者组决赛', slots: [{ id: 'L-F-1', label: '败者组决赛' }] });
    } else {
      winnersRounds.push({ title: '胜者组 1/8 决赛', slots: makeSlots('W-R1', 8, '胜者组 1/8 决赛') });
      winnersRounds.push({ title: '胜者组 1/4 决赛', slots: makeSlots('W-R2', 4, '胜者组 1/4 决赛') });
      winnersRounds.push({ title: '胜者组半决赛', slots: makeSlots('W-R3', 2, '胜者组半决赛') });
      winnersRounds.push({ title: '胜者组决赛', slots: [{ id: 'W-F-1', label: '胜者组决赛' }] });
      losersRounds.push({ title: '败者组第 1 轮', slots: makeSlots('L-R1', 4, '败者组第 1 轮') });
      losersRounds.push({ title: '败者组第 2 轮', slots: makeSlots('L-R2', 4, '败者组第 2 轮') });
      losersRounds.push({ title: '败者组第 3 轮', slots: makeSlots('L-R3', 2, '败者组第 3 轮') });
      losersRounds.push({ title: '败者组第 4 轮', slots: makeSlots('L-R4', 2, '败者组第 4 轮') });
      losersRounds.push({ title: '败者组半决赛', slots: [{ id: 'L-R5-1', label: '败者组半决赛' }] });
      losersRounds.push({ title: '败者组决赛', slots: [{ id: 'L-F-1', label: '败者组决赛' }] });
    }

    return {
      format: 'double',
      team_count: cnt,
      sections: [
        { key: 'winners', title: '胜者组', tone: 'winners', rounds: winnersRounds },
        { key: 'losers', title: '败者组', tone: 'losers', rounds: losersRounds },
        {
          key: 'final',
          title: '总决赛',
          tone: 'final',
          rounds: [
            {
              title: '总决赛',
              slots: [
                { id: 'GF-1', label: '总决赛' },
                { id: 'GF-2', label: '总决赛加赛' },
              ],
            },
          ],
        },
      ],
      thirdPlace: null,
    };
  }

  function formatKoShortTime(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const m = str.match(/\d{4}[-/.](\d{1,2})[-/.](\d{1,2})(?:\s+(\d{1,2}:\d{2}))?/);
    if (m) return `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}${m[3] ? ` ${m[3]}` : ''}`;
    return str;
  }

  function renderKoSlotCard(slotDef, resolvedMap, extraClass = '') {
    const data = (resolvedMap && resolvedMap[slotDef.id]) || null;
    const isComp = data && data.status === 'completed';
    const linkedMatchId = data && data.match_id ? Number(data.match_id) : 0;
    const hasPen =
      isComp &&
      data.home_penalty_score !== null &&
      data.home_penalty_score !== undefined &&
      data.away_penalty_score !== null &&
      data.away_penalty_score !== undefined;

    const renderTeamLine = (side) => {
      const tid = data ? data[`${side}_team_id`] : null;
      const name = data ? data[`${side}_name`] : '';
      const logo = data ? data[`${side}_logo`] : '';
      const score = isComp ? data[`${side}_score`] : null;
      const pen = hasPen ? data[`${side}_penalty_score`] : null;
      const isWin = isComp && data.winner === side;
      const isLose = isComp && data.winner && data.winner !== side;

      const nameInner = name
        ? !linkedMatchId && tid
          ? `<a href="#/teams/${tid}" class="ko-team-name team-name-text">${escapeHtml(name)}</a>`
          : `<span class="ko-team-name team-name-text">${escapeHtml(name)}</span>`
        : '<span class="ko-team-name is-tbd">待定</span>';

      return `
        <div class="ko-team-row ${isWin ? 'is-winner' : ''} ${isLose ? 'is-loser' : ''}">
          <div class="ko-team-left">
            ${logo ? `<img src="${escapeHtml(logo)}" alt="" class="ko-team-logo" loading="lazy">` : '<span class="ko-team-dot"></span>'}
            ${nameInner}
          </div>
          <div class="ko-team-score">
            ${score !== null && score !== undefined ? `<span>${score}</span>${pen !== null ? `<small>(${pen})</small>` : ''}` : '<span class="ko-score-dash">-</span>'}
          </div>
        </div>
      `;
    };

    const timeText = data && data.match_time ? formatKoShortTime(data.match_time) : '';
    const matchNoHtml = data && data.match_no ? `<span class="match-no-pill is-sm">${escapeHtml(data.match_no)}</span>` : '';
    const innerHtml = `
      <div class="ko-match-meta ko-match-meta-3col">
        <span class="ko-match-lbl">${escapeHtml(slotDef.label)}</span>
        <span class="ko-match-no-center">${matchNoHtml}</span>
        ${timeText ? `<span class="ko-match-time">${escapeHtml(timeText)}</span>` : '<span></span>'}
      </div>
      ${renderTeamLine('home')}
      ${renderTeamLine('away')}
    `;

    if (linkedMatchId) {
      return `<a href="#/matches/${linkedMatchId}" class="ko-match-box ko-match-link ${isComp ? 'is-completed' : ''} ${extraClass}">${innerHtml}</a>`;
    }
    return `<div class="ko-match-box ${isComp ? 'is-completed' : ''} ${extraClass}">${innerHtml}</div>`;
  }

  function renderKnockoutBracketHtml(knockout) {
    if (!knockout || !knockout.enabled) return '';
    const schema = buildKnockoutBracketSchema(knockout.format, knockout.team_count, knockout.has_third_place);
    const slotsMap = knockout.slots || {};
    const fmtLabel = schema.format === 'double' ? '双败淘汰' : '单败淘汰';

    const sectionsHtml = schema.sections
      .map((sec) => {
        const isFinalSection = sec.key === 'final';
        const roundsHtml = sec.rounds
          .map((rd, rIdx) => {
            const nextRd = sec.rounds[rIdx + 1] || null;
            const visibleSlots = isFinalSection
              ? rd.slots.filter((sl) => sl.id === 'GF-1' || (slotsMap[sl.id] && (slotsMap[sl.id].match_id || slotsMap[sl.id].home_name || slotsMap[sl.id].away_name)))
              : rd.slots;

            let bodyHtml = '';
            if (nextRd && nextRd.slots.length === Math.floor(visibleSlots.length / 2) && visibleSlots.length >= 2) {
              // 成对汇聚到下一轮（标准树状连线）
              const pairs = [];
              for (let i = 0; i < visibleSlots.length; i += 2) {
                pairs.push(`
                  <div class="ko-pair-group">
                    <div class="ko-slot-wrap">${renderKoSlotCard(visibleSlots[i], slotsMap)}</div>
                    <div class="ko-slot-wrap">${renderKoSlotCard(visibleSlots[i + 1], slotsMap)}</div>
                  </div>
                `);
              }
              bodyHtml = pairs.join('');
            } else if (nextRd && nextRd.slots.length === visibleSlots.length) {
              // 败者组同场数轮次直连
              bodyHtml = visibleSlots
                .map((sl) => `<div class="ko-slot-wrap ko-straight-link">${renderKoSlotCard(sl, slotsMap)}</div>`)
                .join('');
            } else {
              // 末轮（决赛 / 胜者组决赛 / 败者组决赛 / 总决赛）
              const isChampCol = (schema.format === 'single' && rIdx === sec.rounds.length - 1) || isFinalSection;
              bodyHtml = visibleSlots
                .map((sl) => `<div class="ko-slot-wrap">${renderKoSlotCard(sl, slotsMap, isChampCol ? 'is-final-match' : '')}</div>`)
                .join('');
              if (schema.format === 'single' && rIdx === sec.rounds.length - 1 && schema.thirdPlace) {
                bodyHtml += `
                  <div class="ko-third-place-wrap">
                    <div class="ko-round-title">三四名决赛</div>
                    ${renderKoSlotCard(schema.thirdPlace, slotsMap)}
                  </div>
                `;
              }
            }

            return `
              <div class="ko-round-col ${rIdx > 0 ? 'has-prev' : ''} ${nextRd ? 'has-next' : ''}">
                <div class="ko-round-title">${escapeHtml(rd.title)}</div>
                <div class="ko-round-matches">${bodyHtml}</div>
              </div>
            `;
          })
          .join('');

        return `
          <div class="ko-zone ko-zone-${sec.tone}">
            ${sec.title ? `<div class="ko-zone-title">${sec.title}</div>` : ''}
            <div class="ko-bracket-scroll">
              <div class="ko-bracket-tree">${roundsHtml}</div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <section class="comp-section">
        <div class="ko-section-head">
          <h3 class="comp-section-title" style="margin:0;">淘汰赛赛程图</h3>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-blue">${fmtLabel}</span>
            <span class="badge badge-gold">${schema.team_count} 强</span>
          </div>
        </div>
        ${sectionsHtml}
      </section>
    `;
  }

  /* ---------- 2.8 左侧赛事详情下方的精简「球队名次」卡片（仅显示名次和球队） ---------- */
  function renderArchiveTeamRankingsCard(comp) {
    const teamRankings = comp && Array.isArray(comp.team_rankings) ? comp.team_rankings : [];
    if (!teamRankings.length) return '';
    return `
      <article class="detail-card archive-left-rankings-card">
        <h2 style="margin:0 0 14px;font-size:18px;font-weight:800;color:var(--xjtu-blue-dark);">球队名次</h2>
        <div class="archive-simple-rank-list">
          ${teamRankings
            .map((r) => {
              let rankCell = `<span class="badge badge-gray" style="font-weight:800;min-width:60px;justify-content:center;">${escapeHtml(r.rank_label)}</span>`;
              if (r.rank === 1) {
                rankCell = `<span class="rank-medal-pill is-gold">${renderMedalIcon('gold', 17)}<span>${escapeHtml(r.rank_label)}</span></span>`;
              } else if (r.rank === 2) {
                rankCell = `<span class="rank-medal-pill is-silver">${renderMedalIcon('silver', 17)}<span>${escapeHtml(r.rank_label)}</span></span>`;
              } else if (r.rank === 3) {
                rankCell = `<span class="rank-medal-pill is-bronze">${renderMedalIcon('bronze', 17)}<span>${escapeHtml(r.rank_label)}</span></span>`;
              }
              return `
                <a href="#/teams/${r.team_id}" class="archive-simple-rank-row">
                  <span class="archive-simple-rank-pos">${rankCell}</span>
                  <img src="${escapeHtml(r.team_logo || '/assets/logo-default.svg')}" alt="" class="archive-simple-rank-logo" loading="lazy">
                  <span class="archive-simple-rank-name team-name-text">${escapeHtml(r.team_name)}</span>
                </a>
              `;
            })
            .join('')}
        </div>
      </article>
    `;
  }

  /* ---------- 2.9 榜单单行可展开场次明细（射手榜 / 球员红黄牌榜 / 球队红黄牌榜） ---------- */
  function renderLeaderboardMatchRowsHtml(kind, matches) {
    const list = Array.isArray(matches) ? matches : [];
    if (!list.length) {
      return '<div class="lb-rank-match-empty">暂无场次明细</div>';
    }
    if (kind === 'scorers') {
      return list
        .map((m) => {
          const mins = (m.details || [])
            .map((d) => `${escapeHtml(d.minute_label)}${d.is_penalty ? '(点)' : ''}`)
            .filter(Boolean)
            .join('、');
          return `
            <a href="#/matches/${m.match_id}" class="lb-rank-match-row">
              <div class="lb-rank-match-left">
                ${m.round_name ? `<span class="badge badge-blue lb-match-round">${escapeHtml(m.round_name)}</span>` : ''}
                <span class="lb-rank-match-score"><span class="team-name-text">${escapeHtml(m.home_team_name)}</span> <strong>${m.home_score}:${m.away_score}</strong> <span class="team-name-text">${escapeHtml(m.away_team_name)}</span></span>
              </div>
              <div class="lb-rank-match-right">
                ${mins ? `<span class="lb-rank-match-mins">${mins}</span>` : ''}
                <span class="lb-rank-match-val is-goal">${m.goals_count} 球</span>
              </div>
            </a>
          `;
        })
        .join('');
    }
    if (kind === 'player_cards') {
      return list
        .map((m) => {
          const chips = (m.details || [])
            .map(
              (d) =>
                `<span class="lb-card-ev-chip">${renderEventSvgIcon(d.event_type, 13)}${d.minute_label ? `<span>${escapeHtml(d.minute_label)}</span>` : ''}</span>`
            )
            .join('');
          const fallback = `${m.red_cards > 0 ? `<span class="lb-card-count is-red">🟥 ${m.red_cards}</span>` : ''}${m.yellow_cards > 0 ? `<span class="lb-card-count is-yellow">🟨 ${m.yellow_cards}</span>` : ''}`;
          return `
            <a href="#/matches/${m.match_id}" class="lb-rank-match-row">
              <div class="lb-rank-match-left">
                ${m.round_name ? `<span class="badge badge-blue lb-match-round">${escapeHtml(m.round_name)}</span>` : ''}
                <span class="lb-rank-match-score"><span class="team-name-text">${escapeHtml(m.home_team_name)}</span> <strong>${m.home_score}:${m.away_score}</strong> <span class="team-name-text">${escapeHtml(m.away_team_name)}</span></span>
              </div>
              <div class="lb-rank-match-right">
                ${chips || fallback}
              </div>
            </a>
          `;
        })
        .join('');
    }
    if (kind === 'team_cards') {
      return list
        .map((m) => {
          const playersHtml = (m.players || [])
            .map((p) => {
              const pChips = (p.details || [])
                .map(
                  (d) =>
                    `<span class="lb-card-ev-chip">${renderEventSvgIcon(d.event_type, 12)}${d.minute_label ? `<span>${escapeHtml(d.minute_label)}</span>` : ''}</span>`
                )
                .join('');
              return `<span class="lb-team-card-player">${renderJerseyBadge(p.jersey_number, true)}<span class="player-name-text">${escapeHtml(p.player_name || '球员')}</span>${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}${pChips}</span>`;
            })
            .join('');
          return `
            <a href="#/matches/${m.match_id}" class="lb-rank-match-row is-team-card">
              <div class="lb-rank-match-top">
                <div class="lb-rank-match-left">
                  ${m.round_name ? `<span class="badge badge-blue lb-match-round">${escapeHtml(m.round_name)}</span>` : ''}
                  <span class="lb-rank-match-score"><span class="team-name-text">${escapeHtml(m.home_team_name)}</span> <strong>${m.home_score}:${m.away_score}</strong> <span class="team-name-text">${escapeHtml(m.away_team_name)}</span></span>
                </div>
                <div class="lb-rank-match-right">
                  ${m.red_cards > 0 ? `<span class="lb-card-count is-red">🟥 ${m.red_cards}</span>` : ''}
                  ${m.yellow_cards > 0 ? `<span class="lb-card-count is-yellow">🟨 ${m.yellow_cards}</span>` : ''}
                </div>
              </div>
              ${playersHtml ? `<div class="lb-rank-match-players">${playersHtml}</div>` : ''}
            </a>
          `;
        })
        .join('');
    }
    return '';
  }

  /* ---------- 3. 赛事详情页竞赛中心（小组赛积分榜、淘汰赛赛程图、赛程赛果、数据榜、参赛球队） ---------- */
  function renderArchiveCompetitionSection(comp, archiveId) {
    if (!comp) return '';
    const teams = Array.isArray(comp.teams) ? comp.teams : [];
    const matches = Array.isArray(comp.matches) ? comp.matches : [];
    const topScorers = Array.isArray(comp.top_scorers) ? comp.top_scorers : [];
    const topAssisters = Array.isArray(comp.top_assisters) ? comp.top_assisters : [];
    const playerCards = Array.isArray(comp.player_cards) ? comp.player_cards : [];
    const teamCards = Array.isArray(comp.team_cards) ? comp.team_cards : [];
    const groupStandings = Array.isArray(comp.group_standings) ? comp.group_standings : [];
    const knockout = comp.knockout && comp.knockout.enabled ? comp.knockout : null;
    const discipline = comp.discipline && typeof comp.discipline === 'object' ? comp.discipline : null;
    const isArchiveOngoing = String(comp.event_status || '') === '进行中';
    const hasDiscipline =
      isArchiveOngoing &&
      discipline &&
      ((Array.isArray(discipline.suspended) && discipline.suspended.length > 0) ||
        (Array.isArray(discipline.warned) && discipline.warned.length > 0));

    if (
      !teams.length &&
      !matches.length &&
      !topScorers.length &&
      !topAssisters.length &&
      !playerCards.length &&
      !teamCards.length &&
      !groupStandings.length &&
      !knockout &&
      !hasDiscipline
    ) {
      return '';
    }

    let html = '';

    // 0. 纪律停赛与黄牌预警
    if (hasDiscipline) {
      const susp = Array.isArray(discipline.suspended) ? discipline.suspended : [];
      const warn = Array.isArray(discipline.warned) ? discipline.warned : [];
      const th = Number(discipline.yellow_suspend_threshold || 0);
      html += `
        <section class="comp-section discipline-section">
          <div class="comp-section-head" style="margin-bottom:12px;">
            <h3 class="comp-section-title" style="margin:0;">纪律停赛与黄牌预警</h3>
            ${th > 0 ? `<span class="badge badge-gray">规则：红牌停赛 1 场 · 累计 ${th} 黄停赛 1 场</span>` : '<span class="badge badge-gray">规则：红牌停赛 1 场</span>'}
          </div>
          <div class="discipline-grid">
            ${
              susp.length
                ? `<div class="discipline-box is-suspended">
                    <div class="discipline-box-title">下轮停赛（${susp.length} 人）</div>
                    <div class="discipline-list">
                      ${susp
                        .map(
                          (item) => `
                        <a href="#/players/${item.player_id}" class="discipline-row">
                          <div class="discipline-player">
                            <img src="${escapeHtml(item.photo_url || '/assets/player-default.svg')}" alt="" class="discipline-avatar" loading="lazy">
                            ${renderJerseyBadge(item.jersey_number, true)}
                            <strong class="player-name-text">${escapeHtml(item.player_name)}</strong>
                            ${renderPlayerRoleBadges({ isSpecial: item.is_special_athlete })}
                            <span class="badge badge-gray">${escapeHtml(item.team_name)}</span>
                          </div>
                          <span class="badge badge-red">${escapeHtml(item.reason)}${item.matches_remaining > 1 ? ` · 剩 ${item.matches_remaining} 场` : ''}</span>
                        </a>
                      `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
            ${
              warn.length
                ? `<div class="discipline-box is-warned">
                    <div class="discipline-box-title">黄牌预警（${warn.length} 人）</div>
                    <div class="discipline-list">
                      ${warn
                        .map(
                          (item) => `
                        <a href="#/players/${item.player_id}" class="discipline-row">
                          <div class="discipline-player">
                            <img src="${escapeHtml(item.photo_url || '/assets/player-default.svg')}" alt="" class="discipline-avatar" loading="lazy">
                            ${renderJerseyBadge(item.jersey_number, true)}
                            <strong class="player-name-text">${escapeHtml(item.player_name)}</strong>
                            ${renderPlayerRoleBadges({ isSpecial: item.is_special_athlete })}
                            <span class="badge badge-gray">${escapeHtml(item.team_name)}</span>
                          </div>
                          <span class="badge badge-gold">${escapeHtml(item.reason)}</span>
                        </a>
                      `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
          </div>
        </section>
      `;
    }

    // 1. 小组赛积分榜（确认晋级绿底 / 确认淘汰红底，尚未确认保持普通底色）
    if (groupStandings.length) {
      const advCount = Number(
        (groupStandings[0] && groupStandings[0].advance_count !== undefined
          ? groupStandings[0].advance_count
          : comp.group_advance_count) || 0
      );
      html += `
        <section class="comp-section">
          <div class="standings-section-head">
            <h3 class="comp-section-title" style="margin:0;">小组赛积分榜</h3>
            ${
              advCount > 0
                ? `<div class="standings-qual-legend">
                    <span class="st-legend-item is-qualified"><i class="st-legend-dot"></i>确认晋级（前 ${advCount} 名）</span>
                    <span class="st-legend-item is-eliminated"><i class="st-legend-dot"></i>确认淘汰</span>
                  </div>`
                : ''
            }
          </div>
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
                        .map((r, idx) => {
                          const qst = r.qual_status || 'none';
                          const rowCls =
                            qst === 'qualified'
                              ? 'st-row-qualified'
                              : qst === 'eliminated'
                              ? 'st-row-eliminated'
                              : '';
                          const rankCls =
                            qst === 'qualified'
                              ? 'st-rank-qualified'
                              : qst === 'eliminated'
                              ? 'st-rank-eliminated'
                              : 'st-rank-default';
                          return `
                        <tr class="${rowCls}">
                          <td><span class="st-rank-pill ${rankCls}">${idx + 1}</span></td>
                          <td class="st-team-col">
                            <a href="#/teams/${r.team_id}" class="team-name-text" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;">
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
                      `;
                        })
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

    // 1.5 淘汰赛赛程图
    if (knockout) {
      html += renderKnockoutBracketHtml(knockout);
    }

    // 2. 赛程（按场序号倒序排列，场序号大的排在上方 + 「查看全部赛程」入口）
    if (matches.length) {
      const sortedMatches = sortMatchesByNoDesc(matches);
      const initialMatches = sortedMatches.slice(0, INITIAL_MATCHES_VISIBLE);
      const remain = sortedMatches.length - initialMatches.length;
      html += `
        <section class="comp-section">
          <div class="comp-section-head">
            <h3 class="comp-section-title" style="margin:0;">赛程</h3>
            <a href="#/archives/${archiveId}/matches" class="btn btn-outline btn-sm">查看全部赛程 →</a>
          </div>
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

    // 3. 本届赛事数据榜（点击榜单任意位置直接跳转至完整二级榜单页，二级榜单页内可逐项展开场次明细）
    const boardCards = [];

    if (topScorers.length) {
      const preview = topScorers.slice(0, LEADERBOARD_PREVIEW_LIMIT);
      const href = `#/archives/${archiveId}/leaderboards/scorers`;
      boardCards.push(`
        <a href="${href}" class="lb-card lb-card-link">
          <div class="lb-card-head">
            <span class="lb-card-title">射手榜</span>
          </div>
          ${preview
            .map(
              (s, idx) => `
            <div class="lb-row">
              <div class="lb-row-left">
                <span class="badge ${idx === 0 ? 'badge-gold' : 'badge-gray'}">${idx + 1}</span>
                <img src="${escapeHtml(s.photo_url || '/assets/player-default.svg')}" alt="" class="lb-avatar" loading="lazy">
                ${renderJerseyBadge(s.jersey_number, true)}
                <span class="player-name-text" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.player_name)}</span>${renderPlayerRoleBadges({ isSpecial: s.is_special_athlete })}
                <span class="team-name-text" style="font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.team_name || '')}</span>
              </div>
              <strong style="color:var(--xjtu-blue);white-space:nowrap;">${s.goals} 球${s.penalties > 0 ? `（${s.penalties}点）` : ''}</strong>
            </div>
          `
            )
            .join('')}
          ${topScorers.length > LEADERBOARD_PREVIEW_LIMIT ? `<div class="lb-footer-link">查看全部 ${topScorers.length} 人射手榜 →</div>` : ''}
        </a>
      `);
    }

    // 没有助攻记录时直接不显示助攻榜
    if (topAssisters.length) {
      const preview = topAssisters.slice(0, LEADERBOARD_PREVIEW_LIMIT);
      const href = `#/archives/${archiveId}/leaderboards/assists`;
      boardCards.push(`
        <a href="${href}" class="lb-card lb-card-link">
          <div class="lb-card-head">
            <span class="lb-card-title">助攻榜</span>
          </div>
          ${preview
            .map(
              (a, idx) => `
            <div class="lb-row">
              <div class="lb-row-left">
                <span class="badge ${idx < 3 ? 'badge-blue' : 'badge-gray'}">${idx + 1}</span>
                <img src="${escapeHtml(a.photo_url || '/assets/player-default.svg')}" alt="" class="lb-avatar" loading="lazy">
                ${renderJerseyBadge(a.jersey_number, true)}
                <span class="player-name-text" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.player_name)}</span>${renderPlayerRoleBadges({ isSpecial: a.is_special_athlete })}
                <span class="team-name-text" style="font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(a.team_name || '')}</span>
              </div>
              <strong style="color:var(--pitch-green);white-space:nowrap;">${a.assists} 次</strong>
            </div>
          `
            )
            .join('')}
          ${topAssisters.length > LEADERBOARD_PREVIEW_LIMIT ? `<div class="lb-footer-link">查看全部 ${topAssisters.length} 人助攻榜 →</div>` : ''}
        </a>
      `);
    }

    if (playerCards.length) {
      const preview = playerCards.slice(0, LEADERBOARD_PREVIEW_LIMIT);
      const href = `#/archives/${archiveId}/leaderboards/player_cards`;
      boardCards.push(`
        <a href="${href}" class="lb-card lb-card-link">
          <div class="lb-card-head">
            <span class="lb-card-title">球员红黄牌榜</span>
          </div>
          ${preview
            .map(
              (c, idx) => `
            <div class="lb-row">
              <div class="lb-row-left">
                <span class="badge badge-gray">${idx + 1}</span>
                <img src="${escapeHtml(c.photo_url || '/assets/player-default.svg')}" alt="" class="lb-avatar" loading="lazy">
                ${renderJerseyBadge(c.jersey_number, true)}
                <span class="player-name-text" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.player_name)}</span>${renderPlayerRoleBadges({ isSpecial: c.is_special_athlete })}
                <span class="team-name-text" style="font-size:12px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.team_name || '')}</span>
              </div>
              <span style="white-space:nowrap;font-weight:700;">🟥 ${c.red_cards} · 🟨 ${c.yellow_cards}</span>
            </div>
          `
            )
            .join('')}
          ${playerCards.length > LEADERBOARD_PREVIEW_LIMIT ? `<div class="lb-footer-link">查看全部 ${playerCards.length} 人红黄牌榜 →</div>` : ''}
        </a>
      `);
    }

    if (teamCards.length) {
      const preview = teamCards.slice(0, LEADERBOARD_PREVIEW_LIMIT);
      const href = `#/archives/${archiveId}/leaderboards/team_cards`;
      boardCards.push(`
        <a href="${href}" class="lb-card lb-card-link">
          <div class="lb-card-head">
            <span class="lb-card-title">球队红黄牌榜</span>
          </div>
          ${preview
            .map(
              (c, idx) => `
            <div class="lb-row">
              <div class="lb-row-left">
                <span class="badge badge-gray">${idx + 1}</span>
                <img src="${escapeHtml(c.team_logo || '/assets/logo-default.svg')}" alt="" style="width:24px;height:24px;object-fit:contain;border-radius:4px;flex-shrink:0;">
                <span class="team-name-text" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.team_name)}</span>
              </div>
              <span style="white-space:nowrap;font-weight:700;">🟥 ${c.red_cards} · 🟨 ${c.yellow_cards}</span>
            </div>
          `
            )
            .join('')}
          ${teamCards.length > LEADERBOARD_PREVIEW_LIMIT ? `<div class="lb-footer-link">查看全部 ${teamCards.length} 支球队红黄牌榜 →</div>` : ''}
        </a>
      `);
    }

    if (boardCards.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">本届赛事数据榜</h3>
          <div class="leaderboard-grid">${boardCards.join('')}</div>
        </section>
      `;
    }

    // 4. 参赛球队（仅展示队徽与队名，点击进入二级界面查看球队官员与球员）
    if (teams.length) {
      html += `
        <section class="comp-section">
          <h3 class="comp-section-title">参赛球队（共 ${teams.length} 支）</h3>
          <div class="archive-team-crest-grid">
            ${teams
              .map(
                (t) => `
              <a href="#/archives/${archiveId}/teams/${t.team_id}" class="archive-team-crest-card">
                <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="archive-team-crest-logo" loading="lazy">
                <div class="archive-team-crest-name team-name-text">${escapeHtml(t.name)}</div>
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

    const sortedMatches = sortMatchesByNoDesc(comp.matches);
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
        wrap.innerHTML = `<span style="font-size:12.5px;color:var(--text-muted);">已展示全部 ${sortedMatches.length} 场赛程</span>`;
      }
    });
  }

  /* ---------- 3.4 赛事全部赛程二级页面（与后台同步：按时间顺序，按淘汰赛/小组赛分阶段，小组赛内按组别分组） ---------- */
  async function renderArchiveMatchesPage(mainEl, archiveId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载全部赛程...</div>';
    const data = await apiFetch(`/api/public/archives/${archiveId}`);
    const a = data.item;
    const comp = (a && a.competition) || {};
    const matches = Array.isArray(comp.matches) ? comp.matches : [];
    const enrolledTeams = Array.isArray(comp.teams) ? comp.teams : [];
    const grouped = groupArchiveMatchesStructured(matches, enrolledTeams);
    const backHref = (returnInfo && returnInfo.href) || `#/archives/${archiveId}`;
    const backLabel = (returnInfo && returnInfo.label) || `← 返回《${a.title}》`;

    const hasKo = grouped.knockout.length > 0;
    const hasGrp = grouped.groupSections.length > 0;
    const hasOther = grouped.other.length > 0;

    let bodyHtml = '';
    if (!matches.length) {
      bodyHtml = '<div class="card empty-state"><div class="empty-state-title">本届赛事暂未编排赛程</div></div>';
    } else {
      if (hasKo) {
        bodyHtml += `
          <article class="detail-card schedule-stage-card" data-stage-section="knockout" style="margin-bottom:20px;">
            <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">淘汰赛（${grouped.knockout.length} 场）</h2>
            <div class="match-card-list">
              ${grouped.knockout.map((m) => renderMatchCard(m, false, false)).join('')}
            </div>
          </article>
        `;
      }
      if (hasGrp) {
        const totalGrpCount = grouped.groupSections.reduce((s, g) => s + g.matches.length, 0);
        bodyHtml += `
          <article class="detail-card schedule-stage-card" data-stage-section="group" style="margin-bottom:20px;">
            <h2 style="margin:0 0 16px;font-size:19px;color:var(--xjtu-blue-dark);">小组赛（共 ${totalGrpCount} 场）</h2>
            ${grouped.groupSections
              .map(
                (gs) => `
              <div class="schedule-subgroup-block">
                <div class="schedule-subgroup-title">${escapeHtml(gs.groupName)}（${gs.matches.length} 场）</div>
                <div class="match-card-list">
                  ${gs.matches.map((m) => renderMatchCard(m, false, false)).join('')}
                </div>
              </div>
            `
              )
              .join('')}
          </article>
        `;
      }
      if (hasOther) {
        bodyHtml += `
          <article class="detail-card schedule-stage-card" data-stage-section="other">
            <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">联赛 / 其他比赛（${grouped.other.length} 场）</h2>
            <div class="match-card-list">
              ${grouped.other.map((m) => renderMatchCard(m, false, false)).join('')}
            </div>
          </article>
        `;
      }
    }

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            ${renderArchiveStatusBadge(a.event_status || '已结束')}
            <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
            <span class="badge badge-gray">${escapeHtml(a.title)}</span>
          </div>
          <h1 class="detail-title" style="margin-bottom:${hasKo && hasGrp ? '14px' : '4px'};">全部赛程（共 ${matches.length} 场）</h1>
          ${
            hasKo && hasGrp
              ? `<div class="filter-pills" id="scheduleStageFilterPills">
                  <button type="button" class="filter-pill active" data-sched-filter="all">全部赛程（${matches.length}）</button>
                  <button type="button" class="filter-pill" data-sched-filter="knockout">淘汰赛（${grouped.knockout.length}）</button>
                  <button type="button" class="filter-pill" data-sched-filter="group">小组赛（${grouped.groupSections.reduce((s, g) => s + g.matches.length, 0)}）</button>
                </div>`
              : ''
          }
        </article>

        ${bodyHtml}
      </div>
    `;

    const pills = document.getElementById('scheduleStageFilterPills');
    if (pills) {
      pills.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sched-filter]');
        if (!btn) return;
        const val = btn.getAttribute('data-sched-filter');
        pills.querySelectorAll('[data-sched-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        mainEl.querySelectorAll('[data-stage-section]').forEach((sec) => {
          const secKey = sec.getAttribute('data-stage-section');
          sec.classList.toggle('hidden', val !== 'all' && secKey !== val);
        });
      });
    }
  }

  /* ---------- 3.6 赛事全部榜单二级页面（射手榜 / 助攻榜 / 球员红黄牌榜 / 球队红黄牌榜） ---------- */
  async function renderArchiveLeaderboardPage(mainEl, archiveId, boardKey = 'scorers', returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载完整榜单...</div>';
    const data = await apiFetch(`/api/public/archives/${archiveId}`);
    const a = data.item;
    const comp = (a && a.competition) || {};
    const backHref = (returnInfo && returnInfo.href) || `#/archives/${archiveId}`;
    const backLabel = (returnInfo && returnInfo.label) || `← 返回《${a.title}》`;

    const boards = [
      { key: 'scorers', label: '射手榜', items: Array.isArray(comp.top_scorers) ? comp.top_scorers : [] },
      { key: 'assists', label: '助攻榜', items: Array.isArray(comp.top_assisters) ? comp.top_assisters : [] },
      { key: 'player_cards', label: '球员红黄牌榜', items: Array.isArray(comp.player_cards) ? comp.player_cards : [] },
      { key: 'team_cards', label: '球队红黄牌榜', items: Array.isArray(comp.team_cards) ? comp.team_cards : [] },
    ].filter((b) => b.key !== 'assists' || b.items.length > 0);

    const activeBoard = boards.find((b) => b.key === boardKey) || boards[0];
    const items = activeBoard ? activeBoard.items : [];
    const isTeamBoard = activeBoard && activeBoard.key === 'team_cards';
    const isExpandableBoard =
      activeBoard && (activeBoard.key === 'scorers' || activeBoard.key === 'player_cards' || activeBoard.key === 'team_cards');

    let tableHtml = '';
    if (!items.length) {
      tableHtml = '<div class="empty-state"><div class="empty-state-title">暂无该榜单数据</div></div>';
    } else if (isTeamBoard) {
      tableHtml = `
        <div style="overflow-x:auto;">
          <table class="lb-full-table" id="lbFullTable">
            <thead>
              <tr>
                <th style="width:68px;">排名</th>
                <th>球队</th>
                <th style="text-align:center;">红牌</th>
                <th style="text-align:center;">黄牌</th>
                <th style="width:40px;"></th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map((c, idx) => {
                  const detailId = `lbDetail_team_${idx}`;
                  return `
                <tr class="lb-expandable-tr" data-lb-target="${detailId}">
                  <td><span class="badge ${idx < 3 ? 'badge-blue' : 'badge-gray'}">${idx + 1}</span></td>
                  <td>
                    <a href="#/teams/${c.team_id}" class="team-name-text" style="display:inline-flex;align-items:center;gap:10px;font-weight:700;">
                      <img src="${escapeHtml(c.team_logo || '/assets/logo-default.svg')}" alt="" style="width:32px;height:32px;object-fit:contain;border-radius:6px;border:1px solid var(--border-color);background:#fff;padding:2px;">
                      <span>${escapeHtml(c.team_name)}</span>
                    </a>
                  </td>
                  <td style="text-align:center;font-weight:800;color:#b91c1c;">🟥 ${c.red_cards}</td>
                  <td style="text-align:center;font-weight:800;color:#b45309;">🟨 ${c.yellow_cards}</td>
                  <td style="text-align:center;">
                    <button type="button" class="lb-tri-btn" data-lb-toggle="${detailId}" aria-expanded="false" aria-label="展开或收起"><span class="lb-tri" aria-hidden="true">▼</span></button>
                  </td>
                </tr>
                <tr class="lb-detail-tr hidden" id="${detailId}">
                  <td colspan="5">
                    <div class="lb-rank-matches is-full">${renderLeaderboardMatchRowsHtml('team_cards', c.matches)}</div>
                  </td>
                </tr>
              `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      const statColTitle =
        activeBoard.key === 'scorers'
          ? '进球（点球）'
          : activeBoard.key === 'assists'
          ? '助攻'
          : '红牌 / 黄牌';

      tableHtml = `
        <div style="overflow-x:auto;">
          <table class="lb-full-table" id="lbFullTable">
            <thead>
              <tr>
                <th style="width:68px;">排名</th>
                <th>球员</th>
                <th>所属球队</th>
                <th style="text-align:right;">${statColTitle}</th>
                ${isExpandableBoard ? '<th style="width:40px;"></th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${items
                .map((row, idx) => {
                  let statCell = '';
                  if (activeBoard.key === 'scorers') {
                    statCell = `<strong style="color:var(--xjtu-blue);font-size:15px;">${row.goals} 球</strong>${row.penalties > 0 ? `<span style="font-size:12px;color:var(--text-muted);margin-left:4px;">（${row.penalties}点）</span>` : ''}`;
                  } else if (activeBoard.key === 'assists') {
                    statCell = `<strong style="color:var(--pitch-green);font-size:15px;">${row.assists} 次</strong>`;
                  } else {
                    statCell = `<span style="font-weight:800;">🟥 ${row.red_cards} · 🟨 ${row.yellow_cards}</span>`;
                  }
                  const rankCls =
                    activeBoard.key === 'scorers'
                      ? idx === 0
                        ? 'badge-gold'
                        : 'badge-gray'
                      : idx < 3 && activeBoard.key === 'assists'
                      ? 'badge-blue'
                      : 'badge-gray';
                  const detailId = `lbDetail_${activeBoard.key}_${idx}`;
                  return `
                    <tr${isExpandableBoard ? ` class="lb-expandable-tr" data-lb-target="${detailId}"` : ''}>
                      <td><span class="badge ${rankCls}">${idx + 1}</span></td>
                      <td>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <img src="${escapeHtml(row.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(row.player_name)}" class="lb-avatar" style="width:36px;height:36px;" loading="lazy">
                          ${renderJerseyBadge(row.jersey_number)}
                          <a href="#/players/${row.player_id}" class="player-name-text" style="font-weight:700;">${escapeHtml(row.player_name)}</a>${renderPlayerRoleBadges({ isSpecial: row.is_special_athlete })}
                        </div>
                      </td>
                      <td>
                        ${row.team_id ? `<a href="#/teams/${row.team_id}" class="team-name-text" style="font-weight:600;">${escapeHtml(row.team_name || '')}</a>` : `<span class="team-name-text">${escapeHtml(row.team_name || '—')}</span>`}
                      </td>
                      <td style="text-align:right;white-space:nowrap;">${statCell}</td>
                      ${
                        isExpandableBoard
                          ? `<td style="text-align:center;">
                              <button type="button" class="lb-tri-btn" data-lb-toggle="${detailId}" aria-expanded="false" aria-label="展开或收起"><span class="lb-tri" aria-hidden="true">▼</span></button>
                            </td>`
                          : ''
                      }
                    </tr>
                    ${
                      isExpandableBoard
                        ? `<tr class="lb-detail-tr hidden" id="${detailId}">
                            <td colspan="5">
                              <div class="lb-rank-matches is-full">${renderLeaderboardMatchRowsHtml(activeBoard.key, row.matches)}</div>
                            </td>
                          </tr>`
                        : ''
                    }
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
        </div>

        <article class="detail-card">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            ${renderArchiveStatusBadge(a.event_status || '已结束')}
            <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
            <span class="badge badge-gray">${escapeHtml(a.title)}</span>
          </div>
          <h1 class="detail-title" style="margin-bottom:16px;">${activeBoard ? activeBoard.label : '赛事榜单'}（共 ${items.length} 项）</h1>

          <div class="filter-pills" style="margin-bottom:18px;">
            ${boards
              .map(
                (b) =>
                  `<a href="#/archives/${archiveId}/leaderboards/${b.key}" class="filter-pill ${activeBoard && b.key === activeBoard.key ? 'active' : ''}">${b.label}（${b.items.length}）</a>`
              )
              .join('')}
          </div>

          ${tableHtml}
        </article>
      </div>
    `;

    const fullTable = document.getElementById('lbFullTable');
    if (fullTable && isExpandableBoard) {
      fullTable.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        const btn = e.target.closest('[data-lb-toggle]');
        const row = btn ? btn.closest('tr') : e.target.closest('tr.lb-expandable-tr');
        if (!row) return;
        const targetId = (btn && btn.getAttribute('data-lb-toggle')) || row.getAttribute('data-lb-target');
        if (!targetId) return;
        const detailTr = document.getElementById(targetId);
        if (!detailTr) return;
        const nextOpen = detailTr.classList.contains('hidden');
        detailTr.classList.toggle('hidden', !nextOpen);
        row.classList.toggle('is-open', nextOpen);
        const toggleBtn = row.querySelector('[data-lb-toggle]');
        if (toggleBtn) {
          toggleBtn.classList.toggle('is-open', nextOpen);
          toggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        }
      });
    }
  }

  /* ---------- 3.5 赛事参赛球队二级页面（展示球队官员与本届参赛球员） ---------- */
  async function renderArchiveTeamRosterPage(mainEl, archiveId, teamId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载参赛球队名单...</div>';
    const data = await apiFetch(`/api/public/archives/${archiveId}`);
    const a = data.item;
    const teams = (a && a.competition && Array.isArray(a.competition.teams)) ? a.competition.teams : [];
    const team = teams.find((t) => Number(t.team_id) === Number(teamId));
    const backHref = (returnInfo && returnInfo.href) || `#/archives/${archiveId}`;
    const backLabel = (returnInfo && returnInfo.label) || `← 返回《${a.title}》`;

    if (!team) {
      mainEl.innerHTML = `
        <div class="container detail-container">
          <div class="detail-breadcrumb">
            <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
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
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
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
            <h1 class="team-name-text" style="margin:0 0 6px;font-size:24px;font-weight:900;">${escapeHtml(team.name)}</h1>
            <div style="font-size:13.5px;color:var(--text-secondary);">球队官员 ${officials.length} 人 · 参赛球员 ${players.length} 人</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:18px;color:var(--xjtu-blue-dark);">球队官员（${officials.length} 人）</h2>
          ${
            officials.length
              ? `<div class="roster-team-grid" style="margin-top:0;">
                  ${officials
                    .map(
                      (o) => `
                    <div class="roster-player-chip official-chip">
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
          <h2 style="margin:0 0 14px;font-size:18px;color:var(--xjtu-blue-dark);">参赛球员（${players.length} 人）</h2>
          ${
            players.length
              ? `<div class="roster-team-grid" style="margin-top:0;">
                  ${players
                    .map(
                      (p) => `
                    <a href="#/players/${p.player_id}" class="roster-player-chip">
                      <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.player_name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:14px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                          ${renderJerseyBadge(p.jersey_number, true)}<span class="player-name-text">${escapeHtml(p.player_name)}</span>${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete, isCaptain: p.is_captain, isGoalkeeper: p.is_goalkeeper })}
                        </div>
                        <div style="font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${escapeHtml(p.career_status || '现役')}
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

  /* ---------- 4. 球队一级页面（书院足球队时显示右侧球队积分排行榜，老乡杯不显示） ---------- */
  function renderTeamRankingsSidebarHtml(rankings) {
    const list = Array.isArray(rankings) ? rankings : [];
    return `
      <div class="sidebar-ranking-card">
        <div class="sidebar-ranking-head">
          <h2 class="sidebar-ranking-title">🏆 球队积分排行榜</h2>
        </div>
        ${
          list.length
            ? `<div class="sidebar-ranking-list">
                ${list
                  .map((r, idx) => {
                    const displayRank = r.category_rank || idx + 1;
                    const rankBadge =
                      idx === 0
                        ? renderMedalIcon('gold', 20)
                        : idx === 1
                        ? renderMedalIcon('silver', 20)
                        : idx === 2
                        ? renderMedalIcon('bronze', 20)
                        : `<span class="badge badge-gray" style="min-width:24px;justify-content:center;">${displayRank}</span>`;
                    return `
                      <a href="#/teams/${r.id}" class="sidebar-ranking-row">
                        <span class="sidebar-rank-pos">${rankBadge}</span>
                        <img src="${escapeHtml(r.logo_url || '/assets/logo-default.svg')}" alt="" class="sidebar-rank-logo" loading="lazy">
                        <div class="sidebar-rank-info">
                          <div class="sidebar-rank-name team-name-text">${escapeHtml(r.name)}</div>
                          <div class="sidebar-rank-meta">${r.wins || 0}胜 · ${r.honors_count || 0} 项荣誉</div>
                        </div>
                        <div class="sidebar-rank-val">${Number(r.ranking_points || 0).toFixed(1)}<small>分</small></div>
                      </a>
                    `;
                  })
                  .join('')}
              </div>`
            : '<div style="padding:18px;text-align:center;font-size:13px;color:var(--text-muted);">暂无积分排名数据</div>'
        }
      </div>
    `;
  }

  async function renderTeamsPage(mainEl, teamFilter, onReload) {
    const cat = teamFilter.category || '书院足球队';
    const q = teamFilter.q || '';
    const showRankings = cat === '书院足球队';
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
          <div class="teams-page-layout ${showRankings ? '' : 'is-single-col'}" id="teamsPageLayout">
            <div id="teamListMount"><div class="loading-box">正在加载球队...</div></div>
            <aside class="sidebar-ranking-col ${showRankings ? '' : 'hidden'}" id="teamRankingsMount"></aside>
          </div>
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
    const rankings = Array.isArray(data.rankings) ? data.rankings : [];

    const layoutEl = document.getElementById('teamsPageLayout');
    if (layoutEl) layoutEl.classList.toggle('is-single-col', !showRankings);

    const mount = document.getElementById('teamListMount');
    if (mount) {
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
                <h3 class="team-crest-name team-name-text">${escapeHtml(t.name)}</h3>
              </a>
            `
              )
              .join('')}
          </div>`
        : `<div class="card empty-state"><div class="empty-state-title">暂无${escapeHtml(cat)}</div></div>`;
    }

    const rankMount = document.getElementById('teamRankingsMount');
    if (rankMount) {
      rankMount.classList.toggle('hidden', !showRankings);
      rankMount.innerHTML = showRankings ? renderTeamRankingsSidebarHtml(rankings) : '';
    }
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
                ? `<a href="#/archives/${h.archive_id}" class="honor-pill-${tierKey}">${label}</a>`
                : `<span class="honor-pill-${tierKey}">${label}</span>`;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  async function renderTeamDetailPage(mainEl, teamId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球队详情...</div>';
    const data = await apiFetch(`/api/public/teams/${teamId}`);
    const t = data.item;
    const st = t.stats || {};
    const historyResults = Array.isArray(t.history_results) ? t.history_results : [];
    const displayRank = st.category_rank || st.overall_rank || 0;
    const displayTotal = st.category_teams_count || st.total_teams_count || 0;
    const backHref = (returnInfo && returnInfo.href) || '#/teams';
    const backLabel = (returnInfo && returnInfo.label) || '← 返回球队列表';

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyTeamShareBtn">复制本页分享链接</button>
        </div>

        <div class="team-hero-card">
          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-hero-logo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(t.category)}</span>
              ${t.founded_year ? `<span class="badge badge-gray">成立于 ${escapeHtml(t.founded_year)}</span>` : ''}
              ${t.captain_name ? `<span class="badge badge-green">队长：${escapeHtml(t.captain_name)}</span>` : ''}
            </div>
            <h1 class="team-name-text" style="margin:0 0 8px;font-size:26px;font-weight:900;">${escapeHtml(t.name)}</h1>
            ${t.intro ? `<p style="margin:0;font-size:14.5px;color:var(--text-secondary);line-height:1.7;white-space:pre-line;">${escapeHtml(t.intro)}</p>` : ''}
          </div>
          <a href="#/teams/${t.id}/ranking" class="team-rank-panel is-clickable" title="点击查看积分计算方式与逐届积分详情">
            <div class="team-rank-panel-head">球队排名</div>
            <div class="team-rank-metrics">
              <div class="team-rank-metric">
                <div class="team-rank-num">${displayRank ? `第 ${displayRank} 名` : '—'}</div>
                <div class="team-rank-lbl">${escapeHtml(t.category)}${displayTotal ? `（共 ${displayTotal} 队）` : ''}</div>
              </div>
              <div class="team-rank-divider"></div>
              <div class="team-rank-metric">
                <div class="team-rank-num is-pts">${Number(st.ranking_points || 0).toFixed(1)}<small>分</small></div>
                <div class="team-rank-lbl">赛事积分</div>
              </div>
            </div>
            <div class="team-rank-sub is-link">查看积分计算与详情 →</div>
          </a>
        </div>

        <div class="football-stat-grid">
          <a href="#/teams/${t.id}/honors" class="football-stat-box is-clickable" style="border-top-color:#d97706;" title="点击查看历史荣誉详情">
            <div class="football-stat-val" style="color:#b45309;">${st.honors_count || 0}</div>
            <div class="football-stat-label">荣誉数量</div>
            <div class="football-stat-hint">查看详情 →</div>
          </a>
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
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">历史成绩（共 ${historyResults.length} 届）</h2>
          ${
            historyResults.length
              ? `<div class="team-history-list">
                  ${historyResults
                    .map((hr) => {
                      let resultBadge = `<span class="badge badge-gray">${escapeHtml(hr.rank_label || hr.stage_label || '参赛')}</span>`;
                      if (hr.rank === 1) {
                        resultBadge = `<span class="rank-medal-pill is-gold">${renderMedalIcon('gold', 17)}<span>冠军</span></span>`;
                      } else if (hr.rank === 2) {
                        resultBadge = `<span class="rank-medal-pill is-silver">${renderMedalIcon('silver', 17)}<span>亚军</span></span>`;
                      } else if (hr.rank === 3) {
                        resultBadge = `<span class="rank-medal-pill is-bronze">${renderMedalIcon('bronze', 17)}<span>季军</span></span>`;
                      } else if (hr.rank && hr.rank <= 8) {
                        resultBadge = `<span class="badge badge-blue">${escapeHtml(hr.rank_label)}${hr.stage_label && hr.stage_label !== hr.rank_label ? ` · ${escapeHtml(hr.stage_label)}` : ''}</span>`;
                      } else if (hr.event_status === '进行中' && !hr.rank) {
                        resultBadge = '<span class="badge badge-green">进行中</span>';
                      }
                      const recordText = hr.played > 0 ? `${hr.wins}胜 ${hr.draws}平 ${hr.losses}负` : '';
                      return `
                        <a href="#/archives/${hr.archive_id}" class="team-history-row">
                          <div class="team-history-left">
                            <span class="badge badge-blue">${escapeHtml(hr.academic_year || (hr.event_date || '').slice(0, 4) || '历届')}</span>
                            <span class="team-history-title">${escapeHtml(hr.title)}</span>
                            <span class="badge badge-gray" style="font-size:11px;">${escapeHtml(hr.event_type)}</span>
                          </div>
                          <div class="team-history-right">
                            ${recordText ? `<span class="team-history-rec">${escapeHtml(recordText)}</span>` : ''}
                            ${resultBadge}
                          </div>
                        </a>
                      `;
                    })
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无参赛历史成绩记录</p>'
          }
        </article>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">近期比赛</h2>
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
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">所属球员（${(t.players || []).length} 人）</h2>
          ${
            t.players && t.players.length
              ? `<div class="roster-team-grid">
                  ${t.players
                    .map(
                      (p) => `
                    <a href="#/players/${p.id}" class="roster-player-chip">
                      <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="roster-player-avatar" loading="lazy">
                      <div style="min-width:0;flex:1;">
                        <div style="font-weight:700;font-size:14.5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="player-name-text">${escapeHtml(p.name)}</span>
                          ${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}
                          <span class="badge ${p.career_status === '退役' ? 'badge-gray' : 'badge-green'}" style="padding:1px 6px;font-size:11px;">${escapeHtml(p.career_status || '现役')}</span>
                        </div>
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

    const shareTeamBtn = document.getElementById('copyTeamShareBtn');
    if (shareTeamBtn) {
      shareTeamBtn.addEventListener('click', async () => {
        const url = `${global.location.origin}/share/teams/${t.id}`;
        try {
          await navigator.clipboard.writeText(url);
          showToast('分享链接已复制，可直接发送至微信或 QQ', 'success');
        } catch (_) {
          window.prompt('复制以下链接分享：', url);
        }
      });
    }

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

  /* ---------- 5.5 球队积分排名详情页（查看积分计算方式与逐届积分明细） ---------- */
  async function renderTeamRankingDetailPage(mainEl, teamId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球队积分详情...</div>';
    const data = await apiFetch(`/api/public/teams/${teamId}`);
    const t = data.item;
    const st = t.stats || {};
    const breakdown = Array.isArray(t.ranking_breakdown) ? t.ranking_breakdown : [];
    const displayRank = st.category_rank || st.overall_rank || 0;
    const displayTotal = st.category_teams_count || st.total_teams_count || 0;
    const backHref = (returnInfo && returnInfo.href) || `#/teams/${t.id}`;
    const backLabel = (returnInfo && returnInfo.label) || `← 返回《${t.name}》`;

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
        </div>

        <div class="team-hero-card">
          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-hero-logo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(t.category)}</span>
            </div>
            <h1 style="margin:0 0 6px;font-size:25px;font-weight:900;color:var(--xjtu-blue-dark);"><span class="team-name-text">${escapeHtml(t.name)}</span> · 赛事积分详情</h1>
            <div style="font-size:14px;color:var(--text-secondary);">
              当前排名：<strong>${displayRank ? `第 ${displayRank} 名` : '—'}</strong>${displayTotal ? `（${escapeHtml(t.category)}共 ${displayTotal} 队）` : ''}
              · 累计赛事积分：<strong style="color:#b45309;font-size:16px;">${Number(st.ranking_points || 0).toFixed(1)} 分</strong>
              · 计分赛事：<strong>${breakdown.length}</strong> 届
            </div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">积分计算方式</h2>
          <div class="ranking-formula-grid">
            <div class="ranking-formula-box">
              <div class="ranking-formula-title">1. 单届名次基础分</div>
              <p class="ranking-formula-desc">
                冠军 <strong>100</strong> 分 · 亚军 <strong>75</strong> 分 · 季军 <strong>58</strong> 分 · 殿军 <strong>48</strong> 分 · 八强 <strong>36</strong> 分 · 十六强/其他淘汰赛 <strong>24</strong> 分；
                小组赛阶段球队按 <code>10 + (场均积分/3)×14 + 净胜球修正(-3~+4)</code> 计分（最低 8 分）。
              </p>
            </div>
            <div class="ranking-formula-box">
              <div class="ranking-formula-title">2. 胜平战绩加分</div>
              <p class="ranking-formula-desc">
                每胜一场加 <strong>+2.0</strong> 分，每平一场加 <strong>+0.5</strong> 分，单届赛事战绩加分上限为 <strong>+12.0</strong> 分，鼓励球队在每一场比赛中全力争胜。
              </p>
            </div>
            <div class="ranking-formula-box">
              <div class="ranking-formula-title">3. 届数几何衰减系数</div>
              <p class="ranking-formula-desc">
                同一系列赛事（如春季联赛、秋季联赛、新生杯等）按时间由近及远编号为第 0、1、2… 届，衰减系数为 <code>max(0.15, 0.75^届数)</code>（最新一届 100%、上一届 75%、两届前 56.3%…），真实反映球队当前竞技实力。
              </p>
            </div>
            <div class="ranking-formula-box">
              <div class="ranking-formula-title">4. 单届实得与总分汇总</div>
              <p class="ranking-formula-desc">
                <strong>单届实得积分 = (名次基础分 + 战绩加分) × 衰减系数</strong>。累加全部计分赛事得分即为球队总赛事积分；总分相同时依次比较历史总胜场、总净胜球与荣誉数。
              </p>
            </div>
          </div>
        </article>

        <article class="detail-card">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">逐届赛事积分明细</h2>
          ${
            breakdown.length
              ? `<div style="overflow-x:auto;">
                  <table class="standings-table">
                    <thead>
                      <tr>
                        <th class="st-team-col">赛事与学年</th>
                        <th>系列类别</th>
                        <th>取得名次</th>
                        <th>战绩</th>
                        <th>基础分</th>
                        <th>战绩加分</th>
                        <th>届数衰减</th>
                        <th>实得积分</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${breakdown
                        .map(
                          (b) => `
                        <tr>
                          <td class="st-team-col">
                            <a href="#/archives/${b.archive_id}" style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(b.title)}</a>
                            <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(b.academic_year)}</div>
                          </td>
                          <td><span class="badge badge-gray">${escapeHtml(b.event_type)}</span></td>
                          <td>
                            <span class="badge ${b.rank <= 3 ? 'badge-gold' : 'badge-blue'}">${escapeHtml(b.rank_label || b.stage_label)}</span>
                          </td>
                          <td>${b.wins}胜 ${b.draws}平 ${b.losses}负</td>
                          <td>${Number(b.base_points || 0).toFixed(1)}</td>
                          <td>+${Number(b.match_bonus || 0).toFixed(1)}</td>
                          <td>×${Number(b.decay || 1).toFixed(2)} <span style="font-size:11px;color:var(--text-muted);">(近第${Number(b.edition_index || 0) + 1}届)</span></td>
                          <td class="standings-pts" style="font-size:15px;">${Number(b.weighted_points || 0).toFixed(1)}</td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colspan="7" style="text-align:right;font-weight:800;padding:10px 12px;">累计赛事积分总计：</td>
                        <td class="standings-pts" style="font-size:16px;padding:10px 8px;">${Number(st.ranking_points || 0).toFixed(1)} 分</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">该球队暂无已计分的完赛赛事记录</p>'
          }
        </article>
      </div>
    `;
  }

  /* ---------- 5.6 球队历史荣誉详情页（仅保留冠亚季军统计卡片） ---------- */
  async function renderTeamHonorsPage(mainEl, teamId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载历史荣誉...</div>';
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
    const hasPodiumHonors = goldHonors.length > 0 || silverHonors.length > 0 || bronzeHonors.length > 0;
    const backHref = (returnInfo && returnInfo.href) || `#/teams/${t.id}`;
    const backLabel = (returnInfo && returnInfo.label) || `← 返回《${t.name}》`;

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
        </div>

        <div class="team-hero-card">
          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-hero-logo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(t.category)}</span>
            </div>
            <h1 style="margin:0 0 6px;font-size:25px;font-weight:900;color:var(--xjtu-blue-dark);"><span class="team-name-text">${escapeHtml(t.name)}</span> · 历史荣誉</h1>
            <div style="font-size:14px;color:var(--text-secondary);">
              冠军 ${goldHonors.length} 次 · 亚军 ${silverHonors.length} 次 · 季军 ${bronzeHonors.length} 次
            </div>
          </div>
        </div>

        <article class="detail-card">
          ${
            hasPodiumHonors
              ? `<div class="honor-tiers-stack">
                  ${renderHonorTierGroup('gold', '冠军荣誉', renderMedalIcon('gold', 17), goldHonors)}
                  ${renderHonorTierGroup('silver', '亚军荣誉', renderMedalIcon('silver', 17), silverHonors)}
                  ${renderHonorTierGroup('bronze', '季军荣誉', renderMedalIcon('bronze', 17), bronzeHonors)}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无登记冠亚季军荣誉记录</p>'
          }
        </article>
      </div>
    `;
  }

  /* ---------- 6. 球员列表页（仅显示照片、姓名、现役/退役状态与所属球队，不显示号码） ---------- */
  function renderPlayerCard(p) {
    const teamTags = [];
    if (p.college_team) teamTags.push(`<span class="badge badge-blue" style="font-size:12px;">${escapeHtml(p.college_team.name)}</span>`);
    const htList =
      Array.isArray(p.hometown_teams) && p.hometown_teams.length
        ? p.hometown_teams
        : p.hometown_team
        ? [p.hometown_team]
        : [];
    htList.forEach((ht) => {
      teamTags.push(`<span class="badge badge-green" style="font-size:12px;">${escapeHtml(ht.name)}</span>`);
    });
    const isRetired = p.career_status === '退役';

    return `
      <a href="#/players/${p.id}" class="player-card">
        <div class="player-card-top">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-card-photo" loading="lazy">
          <div class="player-card-meta">
            <h3 class="player-card-name" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="player-name-text">${escapeHtml(p.name)}</span>
              ${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}
              <span class="badge ${isRetired ? 'badge-gray' : 'badge-green'}" style="font-size:11px;padding:2px 7px;">${escapeHtml(p.career_status || '现役')}</span>
            </h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${teamTags.length ? teamTags.join('') : '<span class="badge badge-gray" style="font-size:11.5px;">暂未绑定球队</span>'}
            </div>
          </div>
        </div>
      </a>
    `;
  }

  function renderCareerScorersSidebarHtml(scorers) {
    const list = Array.isArray(scorers) ? scorers : [];
    return `
      <div class="sidebar-ranking-card">
        <div class="sidebar-ranking-head">
          <h2 class="sidebar-ranking-title">生涯进球榜</h2>
        </div>
        ${
          list.length
            ? `<div class="sidebar-ranking-list">
                ${list
                  .map((s, idx) => {
                    const isRetired = s.career_status === '退役';
                    return `
                  <a href="#/players/${s.id}" class="sidebar-ranking-row">
                    <span class="sidebar-rank-pos">
                      <span class="badge ${idx === 0 ? 'badge-gold' : 'badge-gray'}" style="min-width:24px;justify-content:center;">${idx + 1}</span>
                    </span>
                    <img src="${escapeHtml(s.photo_url || '/assets/player-default.svg')}" alt="" class="lb-avatar" loading="lazy">
                    <div class="sidebar-rank-info">
                      <div class="sidebar-rank-name" style="display:flex;align-items:center;gap:5px;">
                        <span class="player-name-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</span>
                        ${renderPlayerRoleBadges({ isSpecial: s.is_special_athlete })}
                        <span class="badge ${isRetired ? 'badge-gray' : 'badge-green'}" style="font-size:10px;padding:1px 6px;flex-shrink:0;">${escapeHtml(s.career_status || '现役')}</span>
                      </div>
                      <div class="sidebar-rank-meta team-name-text" style="opacity:.8;">${escapeHtml(s.team_name || '西交大足协')}</div>
                    </div>
                    <div class="sidebar-rank-val">${s.goals}<small>球</small></div>
                  </a>
                `;
                  })
                  .join('')}
              </div>`
            : '<div style="padding:18px;text-align:center;font-size:13px;color:var(--text-muted);">暂无进球记录</div>'
        }
      </div>
    `;
  }

  async function renderPlayersPage(mainEl, playerFilter, onReload) {
    const activeCat = playerFilter.category || '全部';
    const existingMount = document.getElementById('playerListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-player-cat]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-player-cat') === activeCat);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>球员</h1>
          </div>
        </div>
        <div class="container">
          <div class="filter-toolbar" style="flex-direction:column;align-items:stretch;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div class="filter-pills">
                ${[
                  { key: '全部', label: '全部球员' },
                  { key: '书院足球队', label: '书院足球队' },
                  { key: '老乡杯足球队', label: '老乡杯足球队' },
                ]
                  .map(
                    (c) =>
                      `<button type="button" class="filter-pill ${activeCat === c.key ? 'active' : ''}" data-player-cat="${c.key}">${c.label}</button>`
                  )
                  .join('')}
              </div>
              <form class="filter-search" id="playerSearchForm">
                <input type="search" class="form-input" id="playerSearchInput" value="${escapeHtml(playerFilter.q || '')}" placeholder="搜索球员姓名...">
                <button type="submit" class="btn btn-primary btn-sm">筛选</button>
              </form>
            </div>
            <div class="player-subfilter-row">
              <label for="publicPlayerTeamFilter" style="font-size:13px;font-weight:700;color:var(--text-muted);white-space:nowrap;">所属球队：</label>
              <select class="form-select" id="publicPlayerTeamFilter" style="width:230px;max-width:100%;">
                <option value="">全部球队</option>
              </select>
            </div>
          </div>

          <div class="players-page-layout">
            <div id="playerListMount"><div class="loading-box">正在加载球员...</div></div>
            <aside class="sidebar-ranking-col" id="careerScorersMount"></aside>
          </div>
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
    if (activeCat && activeCat !== '全部') params.set('category', activeCat);
    if (playerFilter.teamId) params.set('team_id', String(playerFilter.teamId));
    if (playerFilter.q) params.set('q', playerFilter.q);

    const data = await apiFetch(`/api/public/players?${params.toString()}`);
    const items = Array.isArray(data.items) ? data.items : [];
    const allTeams = Array.isArray(data.teams) ? data.teams : [];
    const careerScorers = Array.isArray(data.career_top_scorers) ? data.career_top_scorers : [];

    const visibleTeams =
      activeCat && activeCat !== '全部' ? allTeams.filter((t) => t.category === activeCat) : allTeams;

    const sel = document.getElementById('publicPlayerTeamFilter');
    if (sel) {
      const curTeamId = Number(playerFilter.teamId || 0);
      sel.innerHTML =
        `<option value="">${activeCat && activeCat !== '全部' ? `全部${escapeHtml(activeCat)}` : '全部球队'}</option>` +
        visibleTeams
          .map(
            (t) =>
              `<option value="${t.id}" ${curTeamId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}${activeCat === '全部' ? `（${escapeHtml(t.category)}）` : ''}</option>`
          )
          .join('');
    }

    const mount = document.getElementById('playerListMount');
    if (mount) {
      mount.classList.remove('soft-loading');
      mount.innerHTML = items.length
        ? `<div class="player-grid">${items.map(renderPlayerCard).join('')}</div>`
        : '<div class="card empty-state"><div class="empty-state-title">暂无符合条件的球员</div></div>';
    }

    const scorersMount = document.getElementById('careerScorersMount');
    if (scorersMount) {
      scorersMount.innerHTML = renderCareerScorersSidebarHtml(careerScorers);
    }
  }

  /* ---------- 7. 球员详情页（智能返回来源页面） ---------- */
  function getPlayerHonorChronoKey(h) {
    const ed = String((h && h.event_date) || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(ed)) return ed.slice(0, 10);
    const ym = String((h && h.year) || '').match(/(\d{4})/);
    if (ym) return `${ym[1]}-00-00`;
    return '9999-99-99';
  }

  function sortHonorsChronologically(list) {
    return [...(Array.isArray(list) ? list : [])].sort(
      (a, b) =>
        getPlayerHonorChronoKey(a).localeCompare(getPlayerHonorChronoKey(b)) ||
        Number((a && a.archive_id) || 0) - Number((b && b.archive_id) || 0)
    );
  }

  function classifyPlayerHonorKind(h) {
    if (h && h.kind === 'personal') return 'personal';
    if (h && h.kind === 'team') return 'team';
    const title = String((h && h.title) || '');
    if (/(金靴|FMVP|MVP|最佳|射手王|助攻王)/i.test(title)) return 'personal';
    return 'team';
  }

  async function renderPlayerDetailPage(mainEl, playerId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载球员档案...</div>';
    const data = await apiFetch(`/api/public/players/${playerId}`);
    const p = data.item;
    const st = p.stats || {};
    const autoHonors = Array.isArray(p.auto_honors_list) ? p.auto_honors_list : [];
    const manualHonors = Array.isArray(p.honors_list) ? p.honors_list : [];
    const allHonors = [...autoHonors, ...manualHonors];
    const teamHonors = sortHonorsChronologically(allHonors.filter((h) => classifyPlayerHonorKind(h) === 'team'));
    const personalHonors = sortHonorsChronologically(allHonors.filter((h) => classifyPlayerHonorKind(h) === 'personal'));
    const hometownTeams =
      Array.isArray(p.hometown_teams) && p.hometown_teams.length
        ? p.hometown_teams
        : p.hometown_team
        ? [p.hometown_team]
        : [];
    const goalArchives = Array.isArray(p.goal_records_by_archive) ? p.goal_records_by_archive : [];

    const backHref = (returnInfo && returnInfo.href) || '#/players';
    const backLabel = (returnInfo && returnInfo.label) || '← 返回球员列表';

    const renderHonorPills = (list, pillCls) =>
      `<div class="player-honor-pills">${list
        .map((h) => {
          const text = `${h.year ? `${escapeHtml(h.year)} ` : ''}${escapeHtml(h.title)}`;
          return h.archive_id
            ? `<a href="#/archives/${h.archive_id}" class="badge ${pillCls} player-honor-pill">${text}</a>`
            : `<span class="badge ${pillCls} player-honor-pill">${text}</span>`;
        })
        .join('')}</div>`;

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyPlayerShareBtn">复制本页分享链接</button>
        </div>

        <div class="player-hero-card">
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(p.name)}" class="player-hero-photo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge ${p.career_status === '退役' ? 'badge-gray' : 'badge-green'}">${escapeHtml(p.career_status || '现役')}</span>
              ${
                p.college_team
                  ? `<a href="#/teams/${p.college_team.id}" class="badge badge-blue">书院队：${escapeHtml(p.college_team.name)}</a>`
                  : ''
              }
              ${hometownTeams
                .map((ht) => `<a href="#/teams/${ht.id}" class="badge badge-green">老乡杯队：${escapeHtml(ht.name)}</a>`)
                .join('')}
            </div>
            <h1 style="margin:0 0 8px;font-size:26px;font-weight:900;display:flex;align-items:center;gap:9px;flex-wrap:wrap;">
              ${renderJerseyBadge(p.jersey_number)}<span class="player-name-text">${escapeHtml(p.name)}</span>${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}
            </h1>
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
            <div class="football-stat-val">${st.appearances || 0} / ${st.starts || 0}</div>
            <div class="football-stat-label">出场 / 首发</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#eab308;">
            <div class="football-stat-val">${st.yellow_cards || 0} / ${st.red_cards || 0}</div>
            <div class="football-stat-label">黄牌 / 红牌${st.penalty_misses > 0 ? ` · 失点 ${st.penalty_misses}` : ''}</div>
          </div>
        </div>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">荣誉记录（共 ${st.honors_count || 0} 项）</h2>
          ${
            allHonors.length
              ? `<div class="player-honors-split">
                  <div class="player-honor-group">
                    <div class="player-honor-group-title">团队荣誉（共 ${teamHonors.length} 项）</div>
                    ${teamHonors.length ? renderHonorPills(teamHonors, 'badge-gold') : '<div class="player-honor-empty">暂无团队荣誉</div>'}
                  </div>
                  <div class="player-honor-group">
                    <div class="player-honor-group-title">个人荣誉（共 ${personalHonors.length} 项）</div>
                    ${personalHonors.length ? renderHonorPills(personalHonors, 'badge-blue') : '<div class="player-honor-empty">暂无个人荣誉</div>'}
                  </div>
                </div>`
              : `<p style="margin:0;color:var(--text-muted);font-size:14px;">${st.honors_count > 0 ? `累计荣誉 ${st.honors_count} 项` : '暂无登记荣誉记录'}</p>`
          }
        </article>

        <article class="detail-card" style="margin-bottom:20px;">
          <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">进球记录（共 ${st.goals || 0} 球）</h2>
          ${
            goalArchives.length
              ? `<div style="display:flex;flex-direction:column;gap:10px;">
                  ${goalArchives
                    .map(
                      (ga) => `
                    <details class="term-accordion player-goal-acc">
                      <summary>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
                          ${ga.academic_year ? `<span class="badge badge-blue">${escapeHtml(ga.academic_year)}</span>` : ''}
                          <span>${escapeHtml(ga.archive_title)}</span>
                          ${ga.team_name ? `<span class="badge badge-gray" style="font-weight:600;">${escapeHtml(ga.team_name)}</span>` : ''}
                        </div>
                        <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                          <span class="badge badge-gold" style="font-size:12.5px;">⚽ ${ga.total_goals} 球${ga.penalty_goals > 0 ? `（${ga.penalty_goals}点）` : ''}</span>
                          <span class="term-accordion-arrow">▼</span>
                        </div>
                      </summary>
                      <div class="term-accordion-body">
                        <div style="display:flex;flex-direction:column;gap:8px;">
                          ${(ga.matches || [])
                            .map(
                              (gm) => `
                            <a href="#/matches/${gm.match_id}" class="player-goal-match-row">
                              <div class="player-goal-match-info">
                                ${gm.round_name ? `<span class="badge badge-blue" style="font-size:11px;">${escapeHtml(gm.round_name)}</span>` : ''}
                                <strong class="team-name-text">${escapeHtml(gm.home_team_name)} ${gm.home_score}:${gm.away_score} ${escapeHtml(gm.away_team_name)}</strong>
                                ${gm.match_time ? `<span style="font-size:12px;color:var(--text-muted);">${escapeHtml(gm.match_time)}</span>` : ''}
                              </div>
                              <div class="player-goal-match-right">
                                <span style="font-size:12px;color:var(--text-muted);">${(gm.goal_details || []).map((d) => `${escapeHtml(d.minute_label)}${d.is_penalty ? '(点)' : ''}`).join('、')}</span>
                                <span class="badge badge-green">进 ${gm.goals_count} 球</span>
                              </div>
                            </a>
                          `
                            )
                            .join('')}
                        </div>
                        <div style="margin-top:10px;text-align:right;">
                          <a href="#/archives/${ga.archive_id}" style="font-size:12.5px;font-weight:700;">查看本届赛事详情 →</a>
                        </div>
                      </div>
                    </details>
                  `
                    )
                    .join('')}
                </div>`
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无已绑定的赛事进球记录</p>'
          }
        </article>

        ${
          p.rosters && p.rosters.length
            ? `<article class="detail-card">
                <h2 style="margin:0 0 14px;font-size:19px;color:var(--xjtu-blue-dark);">参赛记录</h2>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${p.rosters
                    .map(
                      (r) => `
                    <a href="#/archives/${r.archive_id}" class="player-roster-history-row">
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <span class="badge badge-blue">${escapeHtml(r.academic_year)}</span>
                        <strong>${escapeHtml(r.archive_title)}</strong>
                      </div>
                      <div class="player-roster-history-right">
                        <span class="badge badge-gray" style="font-weight:700;">出场 ${r.appearances || 0} / 首发 ${r.starts || 0}</span>
                        <span style="font-size:13px;color:var(--text-secondary);display:inline-flex;align-items:center;gap:6px;">代表 <span class="team-name-text" style="font-weight:700;">${escapeHtml(r.team_name)}</span>${r.jersey_number ? renderJerseyBadge(r.jersey_number, true) : ''}${renderPlayerRoleBadges({ isCaptain: r.is_captain, isGoalkeeper: r.is_goalkeeper })}</span>
                      </div>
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

    const sharePlayerBtn = document.getElementById('copyPlayerShareBtn');
    if (sharePlayerBtn) {
      sharePlayerBtn.addEventListener('click', async () => {
        const url = `${global.location.origin}/share/players/${p.id}`;
        const ok = await global.AppApi.copyText(url);
        global.AppApi.showToast(ok ? '已复制分享链接' : '复制失败，请手动复制地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  /* ---------- 8. 跨赛事「比赛日历」页（无闪烁局部更新 + 导出 .ics 导入手机日历） ---------- */
  let calCacheKey = '';
  let calCacheItems = [];

  function shiftMonthStr(ym, delta) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    const now = new Date();
    let y = m ? parseInt(m[1], 10) : now.getFullYear();
    let mo = m ? parseInt(m[2], 10) - 1 : now.getMonth();
    const d = new Date(y, mo + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatCalDayHeader(dateStr) {
    if (!dateStr) return '待定日期';
    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const weekNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const parts = dateStr.split('-').map((n) => parseInt(n, 10));
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const wk = Number.isNaN(dt.getTime()) ? '' : weekNames[dt.getDay()];
    const tag = dateStr === todayStr ? ' · 今天' : dateStr === tomorrow ? ' · 明天' : '';
    return `${dateStr} ${wk}${tag}`;
  }

  function buildCalListHtml(items, activeDay) {
    const visibleItems = activeDay ? items.filter((m) => m.date_str === activeDay) : items;
    const byDate = new Map();
    visibleItems.forEach((m) => {
      const key = m.date_str || '待定';
      if (!byDate.has(key)) byDate.set(key, []);
      byDate.get(key).push(m);
    });
    const groupsHtml = Array.from(byDate.entries())
      .map(
        ([dStr, list]) => `
        <div class="cal-day-group">
          <div class="cal-day-group-head">${escapeHtml(formatCalDayHeader(dStr === '待定' ? '' : dStr))} <span class="badge badge-gray">${list.length} 场</span></div>
          <div class="cal-match-list">
            ${list
              .map((m) => {
                const isComp = m.status === 'completed';
                const hasPen =
                  isComp &&
                  m.home_penalty_score !== null &&
                  m.home_penalty_score !== undefined &&
                  m.away_penalty_score !== null &&
                  m.away_penalty_score !== undefined;
                const clockMatch = String(m.match_time || '').match(/(\d{1,2}:\d{2})/);
                const clockStr = clockMatch ? clockMatch[1] : '';
                return `
                  <div class="cal-match-card">
                    <a href="#/matches/${m.id}" class="cal-match-main">
                      <div class="cal-match-top">
                        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                          <span style="font-weight:800;color:var(--xjtu-blue);">${escapeHtml(m.archive_title || '协会赛事')}</span>
                          ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
                          ${!isComp ? '<span class="badge badge-green">未开始</span>' : ''}
                        </div>
                        <div style="font-size:12.5px;color:var(--text-muted);display:flex;gap:10px;flex-wrap:wrap;">
                          ${clockStr ? `<strong>${escapeHtml(clockStr)}</strong>` : ''}
                          ${m.venue ? `<span>${escapeHtml(m.venue)}</span>` : ''}
                        </div>
                      </div>
                      <div class="match-card-main" style="padding:10px 0 4px;">
                        <div class="match-team-side home">
                          <span class="team-name-text">${escapeHtml(m.home_team_name)}</span>
                          <img src="${escapeHtml(m.home_team_logo || '/assets/logo-default.svg')}" alt="" class="match-team-logo" loading="lazy">
                        </div>
                        <div class="match-score-box">
                          ${
                            isComp
                              ? `<div class="match-score-num">${m.home_score ?? 0} : ${m.away_score ?? 0}</div>
                                 ${hasPen ? `<div class="match-score-pen">点球 ${m.home_penalty_score}:${m.away_penalty_score}</div>` : ''}`
                              : '<div class="match-score-vs">VS</div>'
                          }
                        </div>
                        <div class="match-team-side">
                          <img src="${escapeHtml(m.away_team_logo || '/assets/logo-default.svg')}" alt="" class="match-team-logo" loading="lazy">
                          <span class="team-name-text">${escapeHtml(m.away_team_name)}</span>
                        </div>
                      </div>
                    </a>
                    ${
                      !isComp
                        ? `<div class="cal-match-actions">
                            <a href="/api/public/matches/${m.id}/calendar.ics" class="btn btn-outline btn-sm">加入日历 (.ics)</a>
                          </div>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      )
      .join('');
    return (
      groupsHtml ||
      '<div class="card empty-state"><div class="empty-state-title">该条件下暂无比赛安排</div><p style="margin:0;font-size:13px;">可切换月份、场地或查看「全部月份」</p></div>'
    );
  }

  function buildCalGridHtml(activeMonth, items, activeDay) {
    if (activeMonth === 'all' || !/^\d{4}-\d{2}$/.test(activeMonth)) return '';
    const [yy, mm] = activeMonth.split('-').map((n) => parseInt(n, 10));
    const firstDay = new Date(yy, mm - 1, 1);
    const startDow = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(yy, mm, 0).getDate();
    const countByDate = new Map();
    items.forEach((m) => {
      if (m.date_str) countByDate.set(m.date_str, (countByDate.get(m.date_str) || 0) + 1);
    });
    const todayStr = new Date().toISOString().slice(0, 10);
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push('<div class="cal-cell is-pad"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${yy}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cnt = countByDate.get(ds) || 0;
      const isToday = ds === todayStr;
      const isSel = activeDay === ds;
      cells.push(`
        <button type="button" class="cal-cell ${cnt > 0 ? 'has-match' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}" data-cal-day="${ds}" ${cnt > 0 ? '' : 'disabled'}>
          <span class="cal-day-num">${d}</span>
          ${cnt > 0 ? `<span class="cal-day-dot">${cnt} 场</span>` : ''}
        </button>
      `);
    }
    return `
      <div class="detail-card cal-grid-card">
        <div class="cal-weekdays">
          <span>周一</span><span>周二</span><span>周三</span><span>周四</span><span>周五</span><span>周六</span><span>周日</span>
        </div>
        <div class="cal-days-grid">${cells.join('')}</div>
      </div>
    `;
  }

  async function renderCalendarPage(mainEl, calFilter, onReload) {
    const activeMonth = calFilter.month || new Date().toISOString().slice(0, 7);
    const activeVenue = calFilter.venue || '全部';
    const activeStatus = calFilter.status || 'all';
    const activeDay = calFilter.day || '';
    const presets = ['全部', '兴庆校区-东南足球场', '兴庆校区-西南足球场', '创新港校区-1号巨构东侧足球场', '其他'];

    const existingListMount = document.getElementById('calListMount');
    if (!existingListMount) {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <h1>赛程日历</h1>
            <a href="#/archives" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,.14);color:#fff;border-color:rgba(255,255,255,.35);">← 返回赛事中心</a>
          </div>
        </div>

        <div class="container">
          <div class="filter-toolbar" style="flex-direction:column;align-items:stretch;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" id="calPrevMonthBtn">‹ 上月</button>
                <strong id="calMonthLabel" style="font-size:16px;min-width:108px;text-align:center;color:var(--xjtu-blue-dark);"></strong>
                <button type="button" class="btn btn-outline btn-sm" id="calNextMonthBtn">下月 ›</button>
                <button type="button" class="btn btn-ghost btn-sm" id="calThisMonthBtn">本月</button>
                <button type="button" class="btn btn-outline btn-sm" id="calAllMonthsBtn">全部月份</button>
              </div>
              <div class="filter-pills" id="calStatusPills">
                ${[
                  { k: 'all', l: '全部' },
                  { k: 'scheduled', l: '未开始' },
                  { k: 'completed', l: '已完赛' },
                ]
                  .map((st) => `<button type="button" class="filter-pill" data-cal-status="${st.k}">${st.l}</button>`)
                  .join('')}
              </div>
            </div>

            <div class="filter-pills" id="calVenuePills">
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">场地：</span>
              ${presets
                .map((v) => `<button type="button" class="filter-pill" data-cal-venue="${escapeHtml(v)}">${v === '全部' ? '全部场地' : escapeHtml(v)}</button>`)
                .join('')}
              <button type="button" class="btn btn-ghost btn-sm hidden" id="calClearDayBtn"></button>
            </div>
          </div>

          <div id="calGridMount"></div>
          <div id="calListMount" style="margin-top:16px;"><div class="loading-box">正在加载比赛日历...</div></div>
        </div>
      `;

      document.getElementById('calPrevMonthBtn').addEventListener('click', () => {
        const curM = calFilter.month || new Date().toISOString().slice(0, 7);
        calFilter.month = shiftMonthStr(curM === 'all' ? new Date().toISOString().slice(0, 7) : curM, -1);
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calNextMonthBtn').addEventListener('click', () => {
        const curM = calFilter.month || new Date().toISOString().slice(0, 7);
        calFilter.month = shiftMonthStr(curM === 'all' ? new Date().toISOString().slice(0, 7) : curM, 1);
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calThisMonthBtn').addEventListener('click', () => {
        calFilter.month = new Date().toISOString().slice(0, 7);
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calAllMonthsBtn').addEventListener('click', () => {
        calFilter.month = calFilter.month === 'all' ? new Date().toISOString().slice(0, 7) : 'all';
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calClearDayBtn').addEventListener('click', () => {
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calStatusPills').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cal-status]');
        if (!btn) return;
        calFilter.status = btn.getAttribute('data-cal-status');
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calVenuePills').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cal-venue]');
        if (!btn) return;
        calFilter.venue = btn.getAttribute('data-cal-venue');
        calFilter.day = '';
        onReload();
      });
      document.getElementById('calGridMount').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-cal-day]');
        if (!btn || btn.disabled) return;
        const d = btn.getAttribute('data-cal-day');
        calFilter.day = calFilter.day === d ? '' : d;
        onReload();
      });
    }

    // 同步顶部筛选栏高亮状态（零重建，无闪烁）
    const monthLbl = document.getElementById('calMonthLabel');
    if (monthLbl) monthLbl.textContent = activeMonth === 'all' ? '全部月份' : activeMonth;
    const allBtn = document.getElementById('calAllMonthsBtn');
    if (allBtn) {
      allBtn.classList.toggle('btn-primary', activeMonth === 'all');
      allBtn.classList.toggle('btn-outline', activeMonth !== 'all');
    }
    mainEl.querySelectorAll('[data-cal-status]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-cal-status') === activeStatus);
    });
    mainEl.querySelectorAll('[data-cal-venue]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-cal-venue') === activeVenue);
    });
    const clearDayBtn = document.getElementById('calClearDayBtn');
    if (clearDayBtn) {
      clearDayBtn.classList.toggle('hidden', !activeDay);
      if (activeDay) clearDayBtn.textContent = `清除日期筛选（${activeDay}）`;
    }

    const params = new URLSearchParams();
    if (activeMonth && activeMonth !== 'all') params.set('month', activeMonth);
    if (activeVenue && activeVenue !== '全部') params.set('venue', activeVenue);
    if (activeStatus && activeStatus !== 'all') params.set('status', activeStatus);
    const queryKey = params.toString();

    const gridMount = document.getElementById('calGridMount');
    const listMount = document.getElementById('calListMount');

    // 同月内点选具体日期时直接复用当前缓存，0ms 无闪烁切换
    if (existingListMount && queryKey === calCacheKey) {
      if (gridMount) {
        gridMount.querySelectorAll('[data-cal-day]').forEach((cell) => {
          cell.classList.toggle('is-selected', cell.getAttribute('data-cal-day') === activeDay);
        });
      }
      if (listMount) {
        listMount.innerHTML = buildCalListHtml(calCacheItems, activeDay);
      }
      return;
    }

    if (existingListMount && listMount) {
      listMount.classList.add('soft-loading');
    }

    const data = await apiFetch(`/api/public/calendar?${queryKey}`);
    const items = Array.isArray(data.items) ? data.items : [];
    calCacheKey = queryKey;
    calCacheItems = items;

    if (gridMount) gridMount.innerHTML = buildCalGridHtml(activeMonth, items, activeDay);
    if (listMount) {
      listMount.classList.remove('soft-loading');
      listMount.innerHTML = buildCalListHtml(items, activeDay);
    }
  }

  /* ==================== 8. 裁判员中心（一级页面展示照片、姓名、级别和状态；二级档案页精细化统计与时间倒序执裁记录） ==================== */
  function renderRefereeSimpleCard(r) {
    const isInactive = r.status === '离任';
    return `
      <a href="#/referees/${r.id}" class="referee-simple-card">
        <img src="${escapeHtml(r.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(r.name)}" class="referee-simple-photo" loading="lazy">
        <div class="referee-simple-name player-name-text">${escapeHtml(r.name)}</div>
        <div class="referee-simple-badges">
          <span class="badge badge-blue">${escapeHtml(r.level || '校级裁判')}</span>
          <span class="badge ${isInactive ? 'badge-gray' : 'badge-green'}">${escapeHtml(r.status || '在任')}</span>
        </div>
      </a>
    `;
  }

  async function renderRefereesPage(mainEl, filterState, onReload) {
    const activeStatus = filterState.status || '全部';
    const activeLevel = filterState.level || '全部';
    const q = filterState.q || '';

    const params = new URLSearchParams();
    if (activeStatus && activeStatus !== '全部') params.set('status', activeStatus);
    if (activeLevel && activeLevel !== '全部') params.set('level', activeLevel);
    if (q) params.set('q', q);

    const existingMount = document.getElementById('refereesGridMount');
    if (existingMount) {
      existingMount.classList.add('soft-loading');
    } else {
      mainEl.innerHTML = '<div class="loading-box">正在加载裁判员信息...</div>';
    }

    const data = await apiFetch(`/api/public/referees${params.toString() ? `?${params.toString()}` : ''}`);
    const items = Array.isArray(data.items) ? data.items : [];
    const levels = Array.isArray(data.levels) ? data.levels : [];

    const gridHtml = items.length
      ? `<div class="referee-list-grid">${items.map(renderRefereeSimpleCard).join('')}</div>`
      : '<div class="card empty-state"><div class="empty-state-title">暂无符合条件的裁判员记录</div></div>';

    if (existingMount) {
      existingMount.classList.remove('soft-loading');
      existingMount.innerHTML = gridHtml;
      return;
    }

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>裁判员</h1>
        </div>
      </div>

      <div class="container">
        <form class="filter-toolbar" id="refereeFilterForm">
          <select class="form-select" id="refereeStatusFilter" style="width:130px;">
            <option value="全部" ${activeStatus === '全部' ? 'selected' : ''}>全部状态</option>
            <option value="在任" ${activeStatus === '在任' ? 'selected' : ''}>在任</option>
            <option value="离任" ${activeStatus === '离任' ? 'selected' : ''}>离任</option>
          </select>
          <select class="form-select" id="refereeLevelFilter" style="width:160px;">
            <option value="全部" ${activeLevel === '全部' ? 'selected' : ''}>全部级别</option>
            ${levels
              .map(
                (lv) =>
                  `<option value="${escapeHtml(lv)}" ${activeLevel === lv ? 'selected' : ''}>${escapeHtml(lv)}</option>`
              )
              .join('')}
          </select>
          <input type="search" class="form-input" id="refereeSearchInput" value="${escapeHtml(q)}" placeholder="搜索裁判员姓名或级别..." style="flex:1;min-width:180px;">
          <button type="submit" class="btn btn-primary btn-sm">筛选</button>
        </form>

        <div id="refereesGridMount">${gridHtml}</div>
      </div>
    `;

    const applyFilter = () => {
      filterState.status = document.getElementById('refereeStatusFilter').value;
      filterState.level = document.getElementById('refereeLevelFilter').value;
      filterState.q = document.getElementById('refereeSearchInput').value.trim();
      onReload();
    };
    document.getElementById('refereeStatusFilter').addEventListener('change', applyFilter);
    document.getElementById('refereeLevelFilter').addEventListener('change', applyFilter);
    document.getElementById('refereeFilterForm').addEventListener('submit', (e) => {
      e.preventDefault();
      applyFilter();
    });
  }

  async function renderRefereeDetailPage(mainEl, refereeId, returnInfo = null) {
    mainEl.innerHTML = '<div class="loading-box">正在加载裁判员档案...</div>';
    const data = await apiFetch(`/api/public/referees/${refereeId}`);
    const r = data.item;
    const st = r.stats || {};
    const tournaments = Array.isArray(r.tournaments) ? r.tournaments : [];
    const matches = Array.isArray(r.matches) ? r.matches : [];
    const backHref = (returnInfo && returnInfo.href) || '#/referees';
    const backLabel = (returnInfo && returnInfo.label) || '← 返回裁判员列表';

    const initSlice = matches.slice(0, INITIAL_MATCHES_VISIBLE);
    const remainCount = matches.length - initSlice.length;

    const assistantSub =
      (st.assistant_1_count || 0) > 0 || (st.assistant_2_count || 0) > 0
        ? `一助 ${st.assistant_1_count || 0} · 二助 ${st.assistant_2_count || 0}`
        : '';
    const totalSub =
      (st.upcoming_count || 0) > 0
        ? `已完赛 ${st.completed_count || 0} · 待执裁 ${st.upcoming_count || 0}`
        : st.completed_count
        ? `已完赛 ${st.completed_count} 场`
        : '';

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(backHref)}" class="btn btn-outline btn-sm">${escapeHtml(backLabel)}</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyRefereeShareBtn">复制本页分享链接</button>
        </div>

        <div class="player-hero-card">
          <img src="${escapeHtml(r.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(r.name)}" class="player-hero-photo">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="badge badge-blue">${escapeHtml(r.level || '校级裁判')}</span>
              <span class="badge ${r.status === '离任' ? 'badge-gray' : 'badge-green'}">${escapeHtml(r.status || '在任')}</span>
              <span class="badge badge-gray">累计执裁 ${st.total_count || 0} 场 · ${st.tournaments_count || 0} 届赛事</span>
            </div>
            <h1 class="player-name-text" style="margin:0 0 8px;font-size:26px;font-weight:900;">${escapeHtml(r.name)}</h1>
            ${r.notes ? `<p style="margin:0;font-size:14px;color:var(--text-secondary);line-height:1.7;white-space:pre-line;">${escapeHtml(r.notes)}</p>` : ''}
          </div>
        </div>

        <div class="football-stat-grid referee-stat-grid" style="margin-bottom:20px;">
          <div class="football-stat-box">
            <div class="football-stat-val">${st.total_count || 0}</div>
            <div class="football-stat-label">总执裁${totalSub ? `<div class="referee-stat-sub">${escapeHtml(totalSub)}</div>` : ''}</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#d97706;">
            <div class="football-stat-val" style="color:#b45309;">${st.main_count || 0}</div>
            <div class="football-stat-label">主裁判</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#15803d;">
            <div class="football-stat-val" style="color:#15803d;">${st.assistant_count || 0}</div>
            <div class="football-stat-label">助理裁判${assistantSub ? `<div class="referee-stat-sub">${escapeHtml(assistantSub)}</div>` : ''}</div>
          </div>
          <div class="football-stat-box">
            <div class="football-stat-val">${st.fourth_count || 0}</div>
            <div class="football-stat-label">第四官员</div>
          </div>
          <div class="football-stat-box" style="border-top-color:#64748b;">
            <div class="football-stat-val">${st.tournaments_count || 0}</div>
            <div class="football-stat-label">执裁赛事</div>
          </div>
        </div>

        ${
          (st.main_completed_count || 0) > 0
            ? `
              <article class="detail-card" style="margin-bottom:20px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                  <h2 style="margin:0;font-size:18px;color:var(--xjtu-blue-dark);">主裁出牌统计</h2>
                  <span style="font-size:12.5px;color:var(--text-muted);">基于担任主裁判的 ${st.main_completed_count} 场已完赛比赛</span>
                </div>
                <div class="referee-cards-bar">
                  <div class="referee-card-metric">
                    <span class="referee-card-swatch is-yellow"></span>
                    <div>
                      <div class="referee-card-num">${st.yellow_cards_issued || 0}</div>
                      <div class="referee-card-lbl">黄牌</div>
                    </div>
                  </div>
                  <div class="referee-card-metric">
                    <span class="referee-card-swatch is-2yr"></span>
                    <div>
                      <div class="referee-card-num">${st.second_yellow_red_issued || 0}</div>
                      <div class="referee-card-lbl">双黄变一红</div>
                    </div>
                  </div>
                  <div class="referee-card-metric">
                    <span class="referee-card-swatch is-red"></span>
                    <div>
                      <div class="referee-card-num">${st.red_cards_issued || 0}</div>
                      <div class="referee-card-lbl">直接红牌</div>
                    </div>
                  </div>
                  <div class="referee-card-metric">
                    <div>
                      <div class="referee-card-num" style="color:var(--xjtu-blue);">${Number(st.avg_cards_per_match || 0).toFixed(2)}</div>
                      <div class="referee-card-lbl">场均出牌</div>
                    </div>
                  </div>
                </div>
              </article>
            `
            : ''
        }

        ${
          tournaments.length
            ? `
              <article class="detail-card" style="margin-bottom:20px;">
                <h2 style="margin:0 0 14px;font-size:18px;color:var(--xjtu-blue-dark);">历届参与赛事（${tournaments.length} 届）</h2>
                <div class="referee-tour-grid">
                  ${tournaments
                    .map(
                      (tr) => `
                    <a href="#/archives/${tr.archive_id}" class="referee-tour-card">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                        ${renderArchiveStatusBadge(tr.event_status || '已结束')}
                        <span class="badge badge-blue">${escapeHtml(tr.academic_year || '')}</span>
                      </div>
                      <div class="referee-tour-title">${escapeHtml(tr.archive_title)}</div>
                      <div class="referee-tour-meta">
                        <span>执裁 <strong>${tr.matches_count}</strong> 场</span>
                        <span>${escapeHtml((tr.roles || []).join('、'))}</span>
                      </div>
                    </a>
                  `
                    )
                    .join('')}
                </div>
              </article>
            `
            : ''
        }

        <article class="detail-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
            <h2 style="margin:0;font-size:19px;color:var(--xjtu-blue-dark);">执裁记录（${matches.length} 场）</h2>
            <span style="font-size:12.5px;color:var(--text-muted);">按比赛时间由近及远排列</span>
          </div>
          ${
            matches.length
              ? `
                <div class="match-card-list" id="refMatchListMount">
                  ${initSlice.map((m) => renderMatchCard(m, true, false, m.referee_role || '')).join('')}
                </div>
                ${
                  remainCount > 0
                    ? `<div id="refMatchesMoreWrap" style="margin-top:14px;text-align:center;">
                        <button type="button" class="btn btn-outline btn-sm" id="loadMoreRefMatchesBtn">查看更多（还有 ${remainCount} 场）</button>
                      </div>`
                    : ''
                }
              `
              : '<p style="margin:0;color:var(--text-muted);font-size:14px;">暂无执裁场次记录</p>'
          }
        </article>
      </div>
    `;

    const shareBtn = document.getElementById('copyRefereeShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const url = `${global.location.origin}/share/referees/${r.id}`;
        try {
          await navigator.clipboard.writeText(url);
          showToast('分享链接已复制，可直接发送至微信或 QQ', 'success');
        } catch (_) {
          window.prompt('复制以下链接分享：', url);
        }
      });
    }

    const moreBtn = document.getElementById('loadMoreRefMatchesBtn');
    const listMount = document.getElementById('refMatchListMount');
    const moreWrap = document.getElementById('refMatchesMoreWrap');
    if (moreBtn && listMount && matches.length > INITIAL_MATCHES_VISIBLE) {
      let shown = INITIAL_MATCHES_VISIBLE;
      moreBtn.addEventListener('click', () => {
        const nextSlice = matches.slice(shown, shown + LOAD_MORE_MATCHES_STEP);
        if (nextSlice.length) {
          listMount.insertAdjacentHTML(
            'beforeend',
            nextSlice.map((m) => renderMatchCard(m, true, false, m.referee_role || '')).join('')
          );
          shown += nextSlice.length;
        }
        const remain = matches.length - shown;
        if (remain > 0) {
          moreBtn.textContent = `查看更多（还有 ${remain} 场）`;
        } else if (moreWrap) {
          moreWrap.innerHTML = `<span style="font-size:12.5px;color:var(--text-muted);">已展示全部 ${matches.length} 场执裁记录</span>`;
        }
      });
    }
  }

  global.SiteFootball = {
    formatDateRange,
    renderJerseyBadge,
    renderPlayerRoleBadges,
    renderEventSvgIcon,
    renderArchiveStatusBadge,
    renderMedalIcon,
    renderGoldenBootIcon,
    renderGoldenBallIcon,
    renderHomeMatchTicker,
    bindHomeMatchTicker,
    renderMatchTimelineHtml,
    renderArchiveRowCard,
    renderMatchCard,
    renderMatchDetailPage,
    renderArchiveTeamRankingsCard,
    renderArchiveCompetitionSection,
    bindArchiveCompetitionEvents,
    renderArchiveMatchesPage,
    renderArchiveLeaderboardPage,
    renderArchiveTeamRosterPage,
    renderTeamsPage,
    renderTeamDetailPage,
    renderTeamRankingDetailPage,
    renderTeamHonorsPage,
    renderPlayerCard,
    renderPlayersPage,
    renderPlayerDetailPage,
    renderRefereeSimpleCard,
    renderRefereesPage,
    renderRefereeDetailPage,
    renderCalendarPage,
  };
})(window);
