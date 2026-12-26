/* =========================================================
   西交大足协管理后台 - 发布人、球队、球员与赛事竞赛中心模块
   ========================================================= */
(function (global) {
  const { apiFetch, escapeHtml, showToast, uploadImageWithCompress } = global.AppApi;

  let ctx = null;

  function init(context) {
    ctx = context;
  }

  function buildAcademicYearOptions(selectedVal) {
    const list = [];
    for (let y = 2032; y >= 2012; y--) {
      list.push(`${y}-${y + 1}学年`);
    }
    const cur = String(selectedVal || '').trim();
    if (cur && !list.includes(cur)) list.unshift(cur);
    return (
      '<option value="">选择学年</option>' +
      list.map((v) => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')
    );
  }

  function buildYearOptions(selectedVal, emptyLabel = '不填写') {
    const list = [];
    for (let y = 2032; y >= 1985; y--) list.push(String(y));
    const cur = String(selectedVal || '').trim();
    if (cur && !list.includes(cur)) list.unshift(cur);
    return (
      `<option value="">${escapeHtml(emptyLabel)}</option>` +
      list.map((v) => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(v)}年</option>`).join('')
    );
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

  function renderPlayerRoleBadges({ isSpecial, isCaptain, isGoalkeeper } = {}) {
    let html = '';
    if (isSpecial) html += '<span class="player-role-badge is-special" title="足球特长生">T</span>';
    if (isCaptain) html += '<span class="player-role-badge is-captain" title="队长">C</span>';
    if (isGoalkeeper) html += '<span class="player-role-badge is-gk" title="守门员">GK</span>';
    return html;
  }

  function playerBelongsToTeam(p, tid) {
    const target = Number(tid || 0);
    if (!p || !target) return false;
    if (Number(p.college_team_id) === target) return true;
    if (Array.isArray(p.hometown_team_ids) && p.hometown_team_ids.some((id) => Number(id) === target)) return true;
    return Number(p.hometown_team_id) === target;
  }

  function renderJerseyBadge(num, small = false) {
    const val = String(num || '').trim();
    if (!val) return '';
    return `<span class="jersey-num-badge${small ? ' is-sm' : ''}">${escapeHtml(val)}</span>`;
  }

  function groupAdminTimelineEventsByTime(events, homeTeamId) {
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

  function groupAdminSideEventsByPlayer(list) {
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

  function renderAdminMergedBucketHtml(bucket, isHomeSide) {
    const first = bucket.primary || {};
    const evList = Array.isArray(bucket.events) ? bucket.events : [];
    const pBadge = renderJerseyBadge(first.player_jersey, true);
    const pWho = `<span class="timeline-ev-who">${pBadge}<strong class="player-name-text">${escapeHtml(first.player_name || '球员')}</strong>${renderPlayerRoleBadges({ isSpecial: first.player_is_special })}</span>`;

    const iconRowsHtml = evList
      .map((ev) => {
        const isSub = ev.event_type === 'substitution';
        const iconHtml = isSub
          ? `<span class="timeline-ev-ic" title="换上">${renderEventSvgIcon('sub_in', 17)}</span>`
          : `<span class="timeline-ev-ic" title="${escapeHtml(ev.event_label || '')}">${renderEventSvgIcon(ev.event_type, 18)}</span>`;
        const delBtn = `<button type="button" class="timeline-del-btn" data-del-ev="${ev.id}" title="删除此事件">&times;</button>`;
        return `<span class="timeline-ev-ic-row">${isHomeSide ? `${iconHtml}${delBtn}` : `${iconHtml}${delBtn}`}</span>`;
      })
      .join('');

    const rows = [
      `<div class="timeline-ev-head">${pWho}<div class="timeline-ic-stack">${iconRowsHtml}</div></div>`,
    ];

    for (const ev of evList) {
      const isSub = ev.event_type === 'substitution';
      const rBadge = renderJerseyBadge(ev.related_player_jersey, true);
      const rNameHtml = ev.related_player_name
        ? isSub
          ? `<strong class="player-name-text">${escapeHtml(ev.related_player_name)}</strong>`
          : `<span class="player-name-text" style="font-weight:600;">${escapeHtml(ev.related_player_name)}</span>`
        : '';
      const rWho = rNameHtml
        ? `<span class="timeline-ev-who">${rBadge}${rNameHtml}${renderPlayerRoleBadges({ isSpecial: ev.related_player_is_special })}</span>`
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

  /* ==================== 1. 独立发布人管理（新闻/公告解绑后台账号） ==================== */
  async function fetchPublishers() {
    try {
      const res = await apiFetch('/api/admin/publishers');
      return Array.isArray(res.items) ? res.items : [];
    } catch (_) {
      return [];
    }
  }

  function buildPublisherOptionsHtml(publishers, selectedName) {
    const names = publishers.map((p) => p.name);
    const current = (selectedName || '').trim();
    if (current && !names.includes(current)) {
      names.unshift(current);
    }
    if (!names.length) {
      names.push('西安交通大学学生足球协会');
    }
    const target = current || names[0];
    return names
      .map((nm) => `<option value="${escapeHtml(nm)}" ${nm === target ? 'selected' : ''}>${escapeHtml(nm)}</option>`)
      .join('');
  }

  function bindInlineAddPublisher(selectId, btnId, label = '发布人') {
    const btn = document.getElementById(btnId);
    const sel = document.getElementById(selectId);
    if (!btn || !sel) return;
    btn.addEventListener('click', async () => {
      const raw = window.prompt(`请输入新${label}名称：`);
      if (!raw || !raw.trim()) return;
      const name = raw.trim();
      try {
        await apiFetch('/api/admin/publishers', { method: 'POST', body: { name } });
        const exists = Array.from(sel.options).some((o) => o.value === name);
        if (!exists) {
          const opt = document.createElement('option');
          opt.value = name;
          opt.textContent = name;
          sel.appendChild(opt);
        }
        sel.value = name;
        showToast(`已新增并选中${label}「${name}」`, 'success');
      } catch (err) {
        showToast(err.message || '新增失败', 'error');
      }
    });
  }

  async function openPublishersModal(label = '发布人') {
    async function renderModalInner() {
      const list = await fetchPublishers();
      ctx.openModal({
        title: `${label}管理`,
        size: 'sm',
        bodyHtml: `
          <div style="display:flex;gap:8px;margin-bottom:14px;">
            <input type="text" class="form-input" id="newPubNameInput" placeholder="输入新${escapeHtml(label)}名称..." maxlength="50">
            <button type="button" class="btn btn-primary btn-sm" id="addPubModalBtn" style="white-space:nowrap;">+ 添加</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto;">
            ${
              list.length
                ? list
                    .map(
                      (p) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;">
                    <span style="font-weight:600;font-size:14px;">${escapeHtml(p.name)}</span>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-outline btn-sm" data-rename-pub="${p.id}" data-pub-name="${escapeHtml(p.name)}" style="padding:3px 8px;">改名</button>
                      <button type="button" class="btn btn-danger-outline btn-sm" data-del-pub="${p.id}" style="padding:3px 8px;">删除</button>
                    </div>
                  </div>
                `
                    )
                    .join('')
                : `<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:16px;">暂无${escapeHtml(label)}</div>`
            }
          </div>
        `,
        footerHtml: '<button type="button" class="btn btn-outline" id="closePubModalBtn">关闭</button>',
      });

      document.getElementById('closePubModalBtn').addEventListener('click', ctx.closeModal);
      const doAdd = async () => {
        const inp = document.getElementById('newPubNameInput');
        const name = inp.value.trim();
        if (!name) return showToast(`请输入${label}名称`, 'warning');
        try {
          await apiFetch('/api/admin/publishers', { method: 'POST', body: { name } });
          showToast(`${label}已添加`, 'success');
          renderModalInner();
        } catch (err) {
          showToast(err.message || '添加失败', 'error');
        }
      };
      document.getElementById('addPubModalBtn').addEventListener('click', doAdd);
      document.getElementById('newPubNameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          doAdd();
        }
      });

      document.querySelectorAll('[data-rename-pub]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-rename-pub');
          const oldName = b.getAttribute('data-pub-name');
          const next = window.prompt(`修改${label}名称：`, oldName);
          if (!next || !next.trim() || next.trim() === oldName) return;
          try {
            await apiFetch(`/api/admin/publishers/${id}`, { method: 'PUT', body: { name: next.trim() } });
            showToast('已更新', 'success');
            renderModalInner();
          } catch (err) {
            showToast(err.message || '修改失败', 'error');
          }
        });
      });

      document.querySelectorAll('[data-del-pub]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-del-pub');
          if (!window.confirm(`确定删除该${label}选项吗？`)) return;
          try {
            await apiFetch(`/api/admin/publishers/${id}`, { method: 'DELETE' });
            showToast('已删除', 'success');
            renderModalInner();
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      });
    }

    await renderModalInner();
  }

  /* ==================== 2. 球队管理（与前台同步：分为「书院足球队」与「老乡杯足球队」两大类） ==================== */
  async function renderTeamsPanel(category = '书院足球队', q = '') {
    const activeCat = category === '老乡杯足球队' ? '老乡杯足球队' : '书院足球队';
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/teams${query}`);
    const allItems = Array.isArray(data.items) ? data.items : [];
    const collegeCount = allItems.filter((t) => t.category === '书院足球队').length;
    const hometownCount = allItems.filter((t) => t.category === '老乡杯足球队').length;
    const items = allItems.filter((t) => t.category === activeCat);

    ctx.adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline" style="gap:10px;">
            <div class="admin-team-cat-tabs" role="tablist">
              <button type="button" class="admin-team-cat-tab ${activeCat === '书院足球队' ? 'active' : ''}" data-admin-team-cat="书院足球队">书院足球队（${collegeCount}）</button>
              <button type="button" class="admin-team-cat-tab ${activeCat === '老乡杯足球队' ? 'active' : ''}" data-admin-team-cat="老乡杯足球队">老乡杯足球队（${hometownCount}）</button>
            </div>
            <input type="search" class="form-input" id="adminTeamSearch" value="${escapeHtml(q)}" placeholder="搜索队名或队长..." style="width:200px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminTeamSearchBtn">筛选</button>
          </div>
          <button type="button" class="btn btn-primary" id="addTeamBtn">+ 新增球队</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">队徽</th>
                <th>球队名称</th>
                <th style="text-align:center;">荣誉数</th>
                <th style="text-align:center;">历史战绩</th>
                <th style="text-align:center;">进/失球</th>
                <th style="text-align:center;">球员数</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                items.length
                  ? items
                      .map((t) => {
                        const st = t.stats || {};
                        return `
                      <tr>
                        <td style="text-align:center;">
                          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="队徽" style="width:42px;height:42px;object-fit:contain;border-radius:6px;border:1px solid var(--border-color);background:#fff;padding:2px;display:inline-block;">
                        </td>
                        <td>
                          <strong class="team-name-text">${escapeHtml(t.name)}</strong>
                          ${t.name_en ? `<div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(t.name_en)}</div>` : ''}
                          ${t.captain_name ? `<div style="font-size:12px;color:var(--text-muted);">队长：${escapeHtml(t.captain_name)}</div>` : ''}
                        </td>
                        <td style="text-align:center;"><span class="badge badge-gold">🏆 ${st.honors_count || 0}</span></td>
                        <td style="white-space:nowrap;text-align:center;">${st.wins || 0}胜 ${st.draws || 0}平 ${st.losses || 0}负</td>
                        <td style="white-space:nowrap;text-align:center;">${st.goals_for || 0} / ${st.goals_against || 0}</td>
                        <td style="text-align:center;">${st.players_count || 0} 人</td>
                        <td style="text-align:center;">
                          <div class="table-actions">
                            <button type="button" class="btn btn-outline btn-sm" data-edit-team="${t.id}">编辑</button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-del-team="${t.id}">删除</button>
                          </div>
                        </td>
                      </tr>
                    `;
                      })
                      .join('')
                  : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">暂无${escapeHtml(activeCat)}，点击右上角「+ 新增球队」添加</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reload = (nextCat = activeCat) =>
      renderTeamsPanel(nextCat, document.getElementById('adminTeamSearch').value.trim());

    ctx.adminContent.querySelectorAll('[data-admin-team-cat]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const nextCat = tabBtn.getAttribute('data-admin-team-cat');
        if (nextCat !== activeCat) reload(nextCat);
      });
    });

    document.getElementById('addTeamBtn').addEventListener('click', () => openTeamModal(null, () => reload(activeCat), activeCat));
    document.getElementById('adminTeamSearchBtn').addEventListener('click', () => reload(activeCat));
    document.getElementById('adminTeamSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reload(activeCat);
    });

    ctx.adminContent.querySelectorAll('[data-edit-team]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.getAttribute('data-edit-team'));
        const found = items.find((t) => t.id === id);
        if (found) openTeamModal(found, () => reload(activeCat), activeCat);
      });
    });

    ctx.adminContent.querySelectorAll('[data-del-team]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-team');
        if (!window.confirm('确定删除该球队吗？（该队关联的赛程记录也会同步移除）')) return;
        try {
          await apiFetch(`/api/admin/teams/${id}`, { method: 'DELETE' });
          showToast('球队已删除', 'success');
          reload(activeCat);
        } catch (err) {
          showToast(err.message || '删除失败', 'error');
        }
      });
    });
  }

  function openTeamModal(existing, onSaved, defaultCategory = '书院足球队') {
    const isEdit = Boolean(existing);
    const initCat = existing ? existing.category : defaultCategory === '老乡杯足球队' ? '老乡杯足球队' : '书院足球队';
    const honors = existing && Array.isArray(existing.honors_list) ? existing.honors_list.map((h) => ({ ...h })) : [];

    ctx.openModal({
      title: isEdit ? `编辑球队：${existing.name}` : '注册新球队',
      bodyHtml: `
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="tmName">球队名称 *</label>
            <input type="text" class="form-input" id="tmName" value="${escapeHtml(existing ? existing.name : '')}" placeholder="如：仲英书院足球队 / 陕西老乡队" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="tmCategory">球队类别 *</label>
            <select class="form-select" id="tmCategory">
              <option value="书院足球队" ${initCat === '书院足球队' ? 'selected' : ''}>书院足球队</option>
              <option value="老乡杯足球队" ${initCat === '老乡杯足球队' ? 'selected' : ''}>老乡杯足球队</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="tmNameEn">球队英文名</label>
          <input type="text" class="form-input" id="tmNameEn" value="${escapeHtml(existing ? existing.name_en || '' : '')}" placeholder="可选，英文模式下显示，如：Zhongying College FC">
        </div>

        <div class="form-group">
          <label class="form-label">球队 Logo</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.logo_url) || '/assets/logo-default.svg')}" alt="球队Logo" class="upload-thumb" id="tmLogoPrev">
            <input type="file" id="tmLogoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="tmLogoUrl" value="${escapeHtml(existing ? existing.logo_url : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="tmLogoUploadBtn">上传队徽</button>
              <button type="button" class="btn btn-ghost btn-sm" id="tmLogoClearBtn">清除</button>
            </div>
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="tmFounded">成立年份</label>
            <select class="form-select" id="tmFounded">${buildYearOptions(existing ? existing.founded_year : '')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="tmCaptain">队长 / 联系人</label>
            <input type="text" class="form-input" id="tmCaptain" value="${escapeHtml(existing ? existing.captain_name : '')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="tmBaseHonors">额外基础荣誉数</label>
            <input type="number" min="0" class="form-input" id="tmBaseHonors" value="${existing ? Number(existing.base_honors || 0) : 0}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="tmIntro">球队简介</label>
          <textarea class="form-textarea" id="tmIntro" style="min-height:76px;" placeholder="球队风格、历史战绩或特色简介">${escapeHtml(existing ? existing.intro : '')}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <label class="form-label" style="margin:0;">额外荣誉明细</label>
            <button type="button" class="btn btn-outline btn-sm" id="tmAddHonorBtn">+ 添加荣誉</button>
          </div>
          <div id="tmHonorList" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="tmCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="tmSaveBtn">${isEdit ? '保存修改' : '确认注册'}</button>
      `,
    });

    const logoFile = document.getElementById('tmLogoFile');
    document.getElementById('tmLogoUploadBtn').addEventListener('click', () => {
      logoFile.value = '';
      logoFile.click();
    });
    document.getElementById('tmLogoClearBtn').addEventListener('click', () => {
      document.getElementById('tmLogoUrl').value = '';
      document.getElementById('tmLogoPrev').src = '/assets/logo-default.svg';
    });
    logoFile.addEventListener('change', async () => {
      const f = logoFile.files && logoFile.files[0];
      if (!f) return;
      try {
        const res = await uploadImageWithCompress(f, 512, { aspect: 1, title: '裁剪球队队徽' });
        document.getElementById('tmLogoUrl').value = res.url;
        document.getElementById('tmLogoPrev').src = res.url;
        showToast('队徽上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '上传失败', 'error');
      }
    });

    function renderHonorInputs() {
      const box = document.getElementById('tmHonorList');
      if (!honors.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);">暂未添加手动荣誉条目</div>';
        return;
      }
      box.innerHTML = honors
        .map(
          (h, idx) => `
        <div style="display:grid;grid-template-columns:155px minmax(0,1fr) auto;gap:8px;align-items:center;">
          <select class="form-select" data-th-field="year" data-idx="${idx}">${buildAcademicYearOptions(h.year || '')}</select>
          <input type="text" class="form-input" data-th-field="title" data-idx="${idx}" value="${escapeHtml(h.title || '')}" placeholder="荣誉名称">
          <button type="button" class="btn btn-danger-outline btn-sm" data-th-del="${idx}">删除</button>
        </div>
      `
        )
        .join('');
      box.querySelectorAll('[data-th-field]').forEach((el) => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          honors[Number(el.getAttribute('data-idx'))][el.getAttribute('data-th-field')] = el.value;
        });
      });
      box.querySelectorAll('[data-th-del]').forEach((b) => {
        b.addEventListener('click', () => {
          honors.splice(Number(b.getAttribute('data-th-del')), 1);
          renderHonorInputs();
        });
      });
    }
    renderHonorInputs();

    document.getElementById('tmAddHonorBtn').addEventListener('click', () => {
      honors.push({ year: '', title: '' });
      renderHonorInputs();
    });

    document.getElementById('tmCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('tmSaveBtn').addEventListener('click', async () => {
      const payload = {
        name: document.getElementById('tmName').value.trim(),
        name_en: document.getElementById('tmNameEn').value.trim(),
        category: document.getElementById('tmCategory').value,
        logo_url: document.getElementById('tmLogoUrl').value.trim(),
        founded_year: document.getElementById('tmFounded').value.trim(),
        captain_name: document.getElementById('tmCaptain').value.trim(),
        base_honors: Number(document.getElementById('tmBaseHonors').value || 0),
        intro: document.getElementById('tmIntro').value.trim(),
        honors_list: honors,
      };
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/teams/${existing.id}`, { method: 'PUT', body: payload });
          showToast('球队已更新', 'success');
        } else {
          await apiFetch('/api/admin/teams', { method: 'POST', body: payload });
          showToast('球队注册成功', 'success');
        }
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ==================== 3. 球员管理（含现役/退役状态） ==================== */
  async function renderPlayersPanel(teamId = 0, q = '', careerStatus = '全部') {
    const params = new URLSearchParams();
    if (teamId) params.set('team_id', String(teamId));
    if (careerStatus && careerStatus !== '全部') params.set('career_status', careerStatus);
    if (q) params.set('q', q);
    const query = params.toString() ? `?${params.toString()}` : '';

    const [pData, tData] = await Promise.all([
      apiFetch(`/api/admin/players${query}`),
      apiFetch('/api/admin/teams'),
    ]);
    const items = Array.isArray(pData.items) ? pData.items : [];
    const teams = Array.isArray(tData.items) ? tData.items : [];

    ctx.adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">球员列表（${items.length}）</h2>
            <select class="form-select" id="adminPlayerTeamFilter" style="width:170px;">
              <option value="0">全部所属球队</option>
              ${teams
                .map(
                  (t) =>
                    `<option value="${t.id}" ${Number(teamId) === t.id ? 'selected' : ''}>${escapeHtml(t.name)}（${escapeHtml(t.category)}）</option>`
                )
                .join('')}
            </select>
            <select class="form-select" id="adminPlayerStatusFilter" style="width:118px;">
              <option value="全部" ${careerStatus === '全部' ? 'selected' : ''}>全部状态</option>
              <option value="现役" ${careerStatus === '现役' ? 'selected' : ''}>现役</option>
              <option value="退役" ${careerStatus === '退役' ? 'selected' : ''}>退役</option>
            </select>
            <input type="search" class="form-input" id="adminPlayerSearch" value="${escapeHtml(q)}" placeholder="搜索姓名、学号或班级..." style="width:195px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminPlayerSearchBtn">筛选</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="batchImportPlayersBtn">批量导入 Excel/CSV</button>
            <button type="button" class="btn btn-primary" id="addPlayerBtn">+ 新增球员</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">照片</th>
                <th>号码 / 姓名</th>
                <th style="text-align:center;">生涯状态</th>
                <th>学号 / 班级</th>
                <th style="text-align:center;">所属球队</th>
                <th style="text-align:center;">出场 / 首发</th>
                <th style="text-align:center;">进球 / 助攻</th>
                <th style="text-align:center;">荣誉数</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                items.length
                  ? items
                      .map((p) => {
                        const st = p.stats || {};
                        const isRetired = p.career_status === '退役';
                        const hTeams = Array.isArray(p.hometown_teams) ? p.hometown_teams : [];
                        return `
                      <tr>
                        <td style="text-align:center;">
                          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="照片" style="width:38px;height:46px;object-fit:cover;border-radius:6px;border:1px solid var(--border-color);display:inline-block;">
                        </td>
                        <td>
                          <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">
                            ${renderJerseyBadge(p.jersey_number, true)}
                            <strong class="player-name-text">${escapeHtml(p.name)}</strong>
                            ${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}
                          </div>
                        </td>
                        <td style="text-align:center;"><span class="badge ${isRetired ? 'badge-gray' : 'badge-green'}">${escapeHtml(p.career_status || '现役')}</span></td>
                        <td>
                          <div>${escapeHtml(p.student_id || '—')}</div>
                          <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.class_name || '')}</div>
                        </td>
                        <td style="text-align:center;">
                          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:center;">
                            ${
                              p.college_team_name
                                ? `<span class="admin-team-chip is-college"><img src="${escapeHtml(p.college_team_logo || '/assets/logo-default.svg')}" alt="" class="admin-team-chip-logo"><span class="team-name-text">${escapeHtml(p.college_team_name)}</span></span>`
                                : ''
                            }
                            ${
                              hTeams.length
                                ? hTeams
                                    .map(
                                      (ht) =>
                                        `<span class="admin-team-chip is-hometown"><img src="${escapeHtml(ht.logo_url || '/assets/logo-default.svg')}" alt="" class="admin-team-chip-logo"><span class="team-name-text">${escapeHtml(ht.name)}</span></span>`
                                    )
                                    .join('')
                                : p.hometown_team_name
                                ? `<span class="admin-team-chip is-hometown"><img src="/assets/logo-default.svg" alt="" class="admin-team-chip-logo"><span class="team-name-text">${escapeHtml(p.hometown_team_name)}</span></span>`
                                : ''
                            }
                            ${!p.college_team_name && !hTeams.length && !p.hometown_team_name ? '<span style="color:var(--text-muted);">未绑定</span>' : ''}
                          </div>
                        </td>
                        <td style="white-space:nowrap;text-align:center;"><strong>${st.appearances || 0}</strong> / <strong>${st.starts || 0}</strong></td>
                        <td style="white-space:nowrap;text-align:center;"><strong>${st.goals || 0}</strong> 球 / <strong>${st.assists || 0}</strong> 助</td>
                        <td style="text-align:center;"><span class="badge badge-gold">🏆 ${st.honors_count || 0}</span></td>
                        <td style="text-align:center;">
                          <div class="table-actions">
                            <button type="button" class="btn btn-outline btn-sm" data-edit-player="${p.id}">编辑</button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-del-player="${p.id}">删除</button>
                          </div>
                        </td>
                      </tr>
                    `;
                      })
                      .join('')
                  : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:32px;">暂无球员，点击右上角「+ 新增球员」添加</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reload = () =>
      renderPlayersPanel(
        Number(document.getElementById('adminPlayerTeamFilter').value || 0),
        document.getElementById('adminPlayerSearch').value.trim(),
        document.getElementById('adminPlayerStatusFilter').value
      );

    document.getElementById('batchImportPlayersBtn').addEventListener('click', () => openBatchImportPlayersModal(teams, reload));
    document.getElementById('addPlayerBtn').addEventListener('click', () => openPlayerModal(null, teams, reload));
    document.getElementById('adminPlayerTeamFilter').addEventListener('change', reload);
    document.getElementById('adminPlayerStatusFilter').addEventListener('change', reload);
    document.getElementById('adminPlayerSearchBtn').addEventListener('click', reload);
    document.getElementById('adminPlayerSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reload();
    });

    ctx.adminContent.querySelectorAll('[data-edit-player]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.getAttribute('data-edit-player'));
        const found = items.find((p) => p.id === id);
        if (found) openPlayerModal(found, teams, reload);
      });
    });

    ctx.adminContent.querySelectorAll('[data-del-player]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-player');
        if (!window.confirm('确定删除该球员吗？')) return;
        try {
          await apiFetch(`/api/admin/players/${id}`, { method: 'DELETE' });
          showToast('球员已删除', 'success');
          reload();
        } catch (err) {
          showToast(err.message || '删除失败', 'error');
        }
      });
    });
  }

  function openPlayerModal(existing, teams, onSaved) {
    const isEdit = Boolean(existing);
    const collegeTeams = teams.filter((t) => t.category === '书院足球队');
    const hometownTeams = teams.filter((t) => t.category === '老乡杯足球队');
    const initHometownIdSet = new Set(
      existing && Array.isArray(existing.hometown_team_ids) && existing.hometown_team_ids.length
        ? existing.hometown_team_ids.map((n) => Number(n))
        : existing && existing.hometown_team_id
        ? [Number(existing.hometown_team_id)]
        : []
    );

    ctx.openModal({
      title: isEdit ? `编辑球员：${existing.name}` : '注册新球员',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">球员照片</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.photo_url) || '/assets/player-default.svg')}" alt="照片" class="upload-thumb" id="plPhotoPrev" style="object-fit:cover;">
            <input type="file" id="plPhotoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="plPhotoUrl" value="${escapeHtml(existing ? existing.photo_url : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="plPhotoUploadBtn">上传照片</button>
              <button type="button" class="btn btn-ghost btn-sm" id="plPhotoClearBtn">清除</button>
            </div>
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="plName">姓名 *</label>
            <input type="text" class="form-input" id="plName" value="${escapeHtml(existing ? existing.name : '')}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="plJersey">球衣号码</label>
            <input type="text" class="form-input" id="plJersey" value="${escapeHtml(existing ? existing.jersey_number : '')}" placeholder="如：10">
          </div>
          <div class="form-group">
            <label class="form-label" for="plCareerStatus">生涯状态</label>
            <select class="form-select" id="plCareerStatus">
              <option value="现役" ${!existing || existing.career_status !== '退役' ? 'selected' : ''}>现役</option>
              <option value="退役" ${existing && existing.career_status === '退役' ? 'selected' : ''}>退役</option>
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="plStudentId">学号</label>
            <input type="text" class="form-input" id="plStudentId" value="${escapeHtml(existing ? existing.student_id : '')}" placeholder="如：2213410001">
          </div>
          <div class="form-group">
            <label class="form-label" for="plClass">所属班级</label>
            <input type="text" class="form-input" id="plClass" value="${escapeHtml(existing ? existing.class_name : '')}" placeholder="如：计试2201">
          </div>
        </div>

        <div class="form-group" style="padding:10px 14px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
          <label class="checkbox-inline">
            <input type="checkbox" id="plSpecialAthlete" ${existing && existing.is_special_athlete ? 'checked' : ''}> 是否为足球特长生 <span class="player-role-badge is-special">T</span>
          </label>
        </div>

        <div class="form-group">
          <label class="form-label" for="plCollegeTeam">所属书院足球队</label>
          <select class="form-select" id="plCollegeTeam">
            <option value="">暂不绑定</option>
            ${collegeTeams
              .map(
                (t) =>
                  `<option value="${t.id}" ${existing && existing.college_team_id === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">所属老乡杯足球队</label>
          <div id="plHometownTeamsBox" style="display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;max-height:150px;overflow-y:auto;">
            ${
              hometownTeams.length
                ? hometownTeams
                    .map((t) => {
                      const checked = initHometownIdSet.has(Number(t.id));
                      return `
                        <label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid ${checked ? 'var(--pitch-green)' : 'var(--border-color)'};border-radius:999px;background:${checked ? '#ecfdf5' : '#ffffff'};font-size:13px;font-weight:600;cursor:pointer;">
                          <input type="checkbox" data-pl-ht-id="${t.id}" ${checked ? 'checked' : ''}>
                          <span>${escapeHtml(t.name)}</span>
                        </label>
                      `;
                    })
                    .join('')
                : '<span style="font-size:12.5px;color:var(--text-muted);">暂未注册老乡杯足球队</span>'
            }
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="plBio">球员简介</label>
          <textarea class="form-textarea" id="plBio" style="min-height:60px;" placeholder="可选">${escapeHtml(existing ? existing.bio : '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="plCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="plSaveBtn">${isEdit ? '保存修改' : '确认注册'}</button>
      `,
    });

    const photoFile = document.getElementById('plPhotoFile');
    document.getElementById('plPhotoUploadBtn').addEventListener('click', () => {
      photoFile.value = '';
      photoFile.click();
    });
    document.getElementById('plPhotoClearBtn').addEventListener('click', () => {
      document.getElementById('plPhotoUrl').value = '';
      document.getElementById('plPhotoPrev').src = '/assets/player-default.svg';
    });
    photoFile.addEventListener('change', async () => {
      const f = photoFile.files && photoFile.files[0];
      if (!f) return;
      try {
        const res = await uploadImageWithCompress(f, 800, { aspect: 3 / 4, title: '裁剪球员照片' });
        document.getElementById('plPhotoUrl').value = res.url;
        document.getElementById('plPhotoPrev').src = res.url;
        showToast('照片上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.querySelectorAll('#plHometownTeamsBox [data-pl-ht-id]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const lbl = chk.closest('label');
        if (lbl) {
          lbl.style.borderColor = chk.checked ? 'var(--pitch-green)' : 'var(--border-color)';
          lbl.style.background = chk.checked ? '#ecfdf5' : '#ffffff';
        }
      });
    });

    document.getElementById('plCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('plSaveBtn').addEventListener('click', async () => {
      const selectedHometownIds = Array.from(document.querySelectorAll('#plHometownTeamsBox [data-pl-ht-id]:checked'))
        .map((chk) => Number(chk.getAttribute('data-pl-ht-id')))
        .filter((n) => n > 0);
      const payload = {
        name: document.getElementById('plName').value.trim(),
        jersey_number: document.getElementById('plJersey').value.trim(),
        career_status: document.getElementById('plCareerStatus').value,
        is_special_athlete: document.getElementById('plSpecialAthlete').checked,
        student_id: document.getElementById('plStudentId').value.trim(),
        class_name: document.getElementById('plClass').value.trim(),
        photo_url: document.getElementById('plPhotoUrl').value.trim(),
        college_team_id: document.getElementById('plCollegeTeam').value || null,
        hometown_team_id: selectedHometownIds[0] || null,
        hometown_team_ids: selectedHometownIds,
        bio: document.getElementById('plBio').value.trim(),
      };
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/players/${existing.id}`, { method: 'PUT', body: payload });
          showToast('球员资料已更新并同步至参赛名单', 'success');
        } else {
          await apiFetch('/api/admin/players', { method: 'POST', body: payload });
          showToast('球员注册成功', 'success');
        }
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ---------- 3.2 Excel / CSV 批量导入球员弹窗（支持上传 .csv 或直接粘贴表格） ---------- */
  function parseDelimitedTable(text) {
    const cleanText = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!cleanText) return [];
    const firstLine = cleanText.split(/\r?\n/)[0] || '';
    const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i];
      if (inQuotes) {
        if (ch === '"' && cleanText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && cleanText[i + 1] === '\n') i += 1;
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
    return rows;
  }

  function mapParsedPlayerRows(matrix) {
    if (!Array.isArray(matrix) || !matrix.length) return [];
    const headerRow = matrix[0].map((h) => String(h || '').trim().toLowerCase());
    const looksLikeHeader = headerRow.some((h) => ['姓名', 'name', '学号', '球衣号码', '号码', '照片', '书院足球队'].includes(h));
    const dataRows = looksLikeHeader ? matrix.slice(1) : matrix;

    const findCol = (aliases, fallbackIdx) => {
      if (!looksLikeHeader) return fallbackIdx;
      for (let i = 0; i < headerRow.length; i++) {
        if (aliases.some((a) => headerRow[i].includes(a))) return i;
      }
      return -1;
    };

    const idxName = findCol(['姓名', 'name'], 0);
    const idxJersey = findCol(['号码', 'jersey', '号'], 1);
    const idxSid = findCol(['学号', 'student'], 2);
    const idxClass = findCol(['班级', 'class'], 3);
    const idxPhoto = findCol(['照片', '头像', 'photo', 'avatar', '图片'], 4);
    const idxStatus = findCol(['状态', 'career', '现役'], 5);
    const idxSpecial = findCol(['特长生', 'special'], 6);
    const idxCollege = findCol(['书院', 'college'], 7);
    const idxHometown = findCol(['老乡', 'hometown'], 8);

    const getCell = (r, i) => (i >= 0 && i < r.length ? String(r[i] || '').trim() : '');
    return dataRows
      .map((r) => {
        const rawPhoto = getCell(r, idxPhoto);
        return {
          name: getCell(r, idxName),
          jersey_number: getCell(r, idxJersey),
          student_id: getCell(r, idxSid),
          class_name: getCell(r, idxClass),
          photo_url: /^(\/uploads\/|https?:\/\/)/i.test(rawPhoto) ? rawPhoto : '',
          career_status: getCell(r, idxStatus) === '退役' ? '退役' : '现役',
          is_special_athlete: getCell(r, idxSpecial),
          college_team: getCell(r, idxCollege),
          hometown_teams: getCell(r, idxHometown),
        };
      })
      .filter((item) => Boolean(item.name));
  }

  function openBatchImportPlayersModal(_teams, onSaved) {
    let parsedRows = [];
    ctx.openModal({
      title: '批量导入球员（Excel / CSV）',
      bodyHtml: `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;margin-bottom:14px;border-radius:var(--radius-sm);background:#f8fbff;border:1px solid #cbdcf5;">
          <span style="font-size:13px;color:var(--text-secondary);">推荐使用原生 <code>.xlsx</code> 模板（学号已设为文本格式，生涯状态与足球特长生支持下拉选择，照片列支持直接嵌入图片或粘贴链接）。</span>
          <a href="/api/admin/players/import-template" download="xjtufa-players-template.xlsx" class="btn btn-outline btn-sm">下载 Excel 模板 (.xlsx)</a>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="biExcelFile">上传 Excel (.xlsx) 或 CSV 文件</label>
            <input type="file" class="form-input" id="biExcelFile" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv">
          </div>
          <div class="form-group">
            <label class="form-label" for="biDupMode">重复球员处理策略（按学号或姓名+书院队判定）</label>
            <select class="form-select" id="biDupMode">
              <option value="skip" selected>跳过已存在球员</option>
              <option value="update">覆盖更新已存在球员资料</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="biPasteInput">或直接粘贴表格内容（表头：姓名,球衣号码,学号,班级,照片,生涯状态,足球特长生,书院足球队,老乡杯足球队）</label>
          <textarea class="form-textarea" id="biPasteInput" style="min-height:110px;font-family:monospace;font-size:12.5px;" placeholder="可直接从 Excel 选中多行 Ctrl+C 复制后粘贴至此（如需导入单元格内嵌照片，请通过上方上传 .xlsx 文件）..."></textarea>
        </div>

        <div id="biPreviewBox" style="max-height:240px;overflow:auto;border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:10px;background:#fafcff;font-size:12.5px;color:var(--text-muted);">
          尚未解析数据，请上传 .xlsx / .csv 文件或粘贴内容。
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="biCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="biSubmitBtn" disabled>确认导入（0 人）</button>
      `,
    });

    const fileInput = document.getElementById('biExcelFile');
    const pasteInput = document.getElementById('biPasteInput');
    const previewBox = document.getElementById('biPreviewBox');
    const submitBtn = document.getElementById('biSubmitBtn');

    function renderParsedPreview(rows, extractedPhotosCount = 0) {
      parsedRows = Array.isArray(rows) ? rows : [];
      submitBtn.disabled = parsedRows.length === 0;
      submitBtn.textContent = `确认导入（${parsedRows.length} 人）`;
      if (!parsedRows.length) {
        previewBox.innerHTML = '未识别到有效球员行（至少需包含姓名列）。';
        return;
      }
      const photoNote = extractedPhotosCount > 0 ? `，已自动提取 ${extractedPhotosCount} 张内嵌照片` : '';
      previewBox.innerHTML = `
        <div style="margin-bottom:6px;font-weight:700;color:var(--xjtu-blue-dark);">已识别 ${parsedRows.length} 名球员${photoNote}（预览前 10 条）：</div>
        <table class="admin-table" style="font-size:12px;">
          <thead>
            <tr>
              <th style="text-align:center;">照片</th>
              <th>姓名</th>
              <th>号码</th>
              <th>学号 / 班级</th>
              <th>状态 / 特长</th>
              <th>书院队</th>
              <th>老乡杯队</th>
            </tr>
          </thead>
          <tbody>
            ${parsedRows
              .slice(0, 10)
              .map(
                (r) => `
              <tr>
                <td style="text-align:center;">
                  ${
                    r.photo_url
                      ? `<img src="${escapeHtml(r.photo_url)}" alt="" style="width:28px;height:34px;object-fit:cover;border-radius:4px;border:1px solid var(--border-color);display:inline-block;">`
                      : '<span style="color:var(--text-muted);">—</span>'
                  }
                </td>
                <td><strong>${escapeHtml(r.name)}</strong></td>
                <td>${escapeHtml(r.jersey_number || '—')}</td>
                <td>${escapeHtml([r.student_id, r.class_name].filter(Boolean).join(' · ') || '—')}</td>
                <td>${escapeHtml(r.career_status)}${r.is_special_athlete ? ` / ${escapeHtml(r.is_special_athlete)}` : ''}</td>
                <td>${escapeHtml(r.college_team || '—')}</td>
                <td>${escapeHtml(r.hometown_teams || '—')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
    }

    function refreshPreviewFromText(rawText) {
      renderParsedPreview(mapParsedPlayerRows(parseDelimitedTable(rawText)), 0);
    }

    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const lower = String(f.name || '').toLowerCase();
      if (lower.endsWith('.xlsx')) {
        previewBox.innerHTML = '正在解析 Excel 文件并提取内嵌照片，请稍候...';
        submitBtn.disabled = true;
        try {
          const fd = new FormData();
          fd.append('file', f);
          const resp = await fetch('/api/admin/players/parse-xlsx', {
            method: 'POST',
            credentials: 'same-origin',
            body: fd,
          });
          const data = await resp.json().catch(() => null);
          if (!resp.ok || !data || !data.ok) {
            throw new Error((data && data.error) || `解析失败（状态码 ${resp.status}）`);
          }
          pasteInput.value = '';
          renderParsedPreview(data.rows || [], Number(data.extracted_photos_count || 0));
          showToast(`已解析 ${data.rows ? data.rows.length : 0} 名球员${data.extracted_photos_count ? `，提取照片 ${data.extracted_photos_count} 张` : ''}`, 'success');
        } catch (err) {
          previewBox.innerHTML = `<span style="color:#b91c1c;">${escapeHtml(err.message || 'Excel 解析失败')}</span>`;
          showToast(err.message || 'Excel 解析失败', 'error');
        }
        return;
      }

      try {
        const buf = await f.arrayBuffer();
        let text = '';
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
        } catch (_) {
          text = new TextDecoder('gb18030').decode(buf);
        }
        pasteInput.value = text;
        refreshPreviewFromText(text);
      } catch (err) {
        showToast('读取文件失败，请确认文件格式为 .xlsx 或 .csv', 'error');
      }
    });

    pasteInput.addEventListener('input', () => refreshPreviewFromText(pasteInput.value));
    document.getElementById('biCancelBtn').addEventListener('click', ctx.closeModal);
    submitBtn.addEventListener('click', async () => {
      if (!parsedRows.length) return;
      submitBtn.disabled = true;
      submitBtn.textContent = '正在导入...';
      try {
        const res = await apiFetch('/api/admin/players/batch-import', {
          method: 'POST',
          body: {
            rows: parsedRows,
            duplicate_mode: document.getElementById('biDupMode').value,
          },
        });
        showToast(res.message || '批量导入成功', 'success', 4500);
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '导入失败', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = `确认导入（${parsedRows.length} 人）`;
      }
    });
  }

  /* ==================== 3.5 裁判员管理与执裁统计 ==================== */
  async function renderRefereesPanel(q = '', status = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status && status !== '全部') params.set('status', status);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/referees${query}`);
    const items = Array.isArray(data.items) ? data.items : [];

    ctx.adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">裁判员名录（${items.length}）</h2>
            <select class="form-select" id="adminRefStatusFilter" style="width:120px;">
              <option value="全部" ${status === '全部' ? 'selected' : ''}>全部状态</option>
              <option value="在任" ${status === '在任' ? 'selected' : ''}>在任</option>
              <option value="离任" ${status === '离任' ? 'selected' : ''}>离任</option>
            </select>
            <input type="search" class="form-input" id="adminRefSearch" value="${escapeHtml(q)}" placeholder="搜索裁判姓名、等级或学号..." style="width:210px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminRefSearchBtn">筛选</button>
          </div>
          <button type="button" class="btn btn-primary" id="addRefereeBtn">+ 新增裁判员</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">照片</th>
                <th style="text-align:center;">姓名</th>
                <th style="text-align:center;">裁判等级</th>
                <th style="text-align:center;">状态</th>
                <th style="text-align:center;">学号 / 联系方式</th>
                <th style="text-align:center;">执裁场次（主裁/边裁/四官）</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                items.length
                  ? items
                      .map(
                        (r) => `
                    <tr>
                      <td style="text-align:center;">
                        <img src="${escapeHtml(r.photo_url || '/assets/player-default.svg')}" alt="" style="width:36px;height:44px;object-fit:cover;border-radius:6px;border:1px solid var(--border-color);display:inline-block;">
                      </td>
                      <td style="text-align:center;"><strong>${escapeHtml(r.name)}</strong></td>
                      <td style="text-align:center;"><span class="badge badge-blue">${escapeHtml(r.level || '校级裁判')}</span></td>
                      <td style="text-align:center;"><span class="badge ${r.status === '离任' ? 'badge-gray' : 'badge-green'}">${escapeHtml(r.status || '在任')}</span></td>
                      <td style="text-align:center;">
                        <div>${escapeHtml(r.student_id || '—')}</div>
                        ${r.contact ? `<div style="font-size:12px;color:var(--text-muted);">${escapeHtml(r.contact)}</div>` : ''}
                      </td>
                      <td style="text-align:center;white-space:nowrap;">
                        <strong>${r.total_count || 0} 场</strong>
                        <span style="font-size:12px;color:var(--text-muted);">（${r.main_count || 0} / ${r.assistant_count || 0} / ${r.fourth_count || 0}）</span>
                      </td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-ref="${r.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-ref="${r.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">暂无裁判员记录，点击右上角「+ 新增裁判员」添加</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reload = () =>
      renderRefereesPanel(
        document.getElementById('adminRefSearch').value.trim(),
        document.getElementById('adminRefStatusFilter').value
      );

    document.getElementById('addRefereeBtn').addEventListener('click', () => openRefereeModal(null, reload));
    document.getElementById('adminRefStatusFilter').addEventListener('change', reload);
    document.getElementById('adminRefSearchBtn').addEventListener('click', reload);
    document.getElementById('adminRefSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reload();
    });

    ctx.adminContent.querySelectorAll('[data-edit-ref]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.getAttribute('data-edit-ref'));
        const found = items.find((r) => r.id === id);
        if (found) openRefereeModal(found, reload);
      });
    });

    ctx.adminContent.querySelectorAll('[data-del-ref]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-ref');
        if (!window.confirm('确定删除该裁判员记录吗？（已指派场次将自动清空裁判关联）')) return;
        try {
          await apiFetch(`/api/admin/referees/${id}`, { method: 'DELETE' });
          showToast('裁判员已删除', 'success');
          reload();
        } catch (err) {
          showToast(err.message || '删除失败', 'error');
        }
      });
    });
  }

  function openRefereeModal(existing, onSaved) {
    const isEdit = Boolean(existing);
    const levels = ['国家级裁判', '国家一级裁判', '国家二级裁判', '国家三级裁判', '校级裁判', '实习裁判'];
    const initLevel = (existing && existing.level) || '校级裁判';

    ctx.openModal({
      title: isEdit ? `编辑裁判员：${existing.name}` : '新增裁判员',
      size: 'sm',
      bodyHtml: `
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="rfName">姓名 *</label>
            <input type="text" class="form-input" id="rfName" value="${escapeHtml(existing ? existing.name : '')}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="rfLevel">裁判等级</label>
            <select class="form-select" id="rfLevel">
              ${levels.map((lv) => `<option value="${lv}" ${initLevel === lv ? 'selected' : ''}>${lv}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="rfStudentId">学号</label>
            <input type="text" class="form-input" id="rfStudentId" value="${escapeHtml(existing ? existing.student_id : '')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="rfStatus">状态</label>
            <select class="form-select" id="rfStatus">
              <option value="在任" ${!existing || existing.status !== '离任' ? 'selected' : ''}>在任</option>
              <option value="离任" ${existing && existing.status === '离任' ? 'selected' : ''}>离任</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="rfContact">联系方式</label>
          <input type="text" class="form-input" id="rfContact" value="${escapeHtml(existing ? existing.contact : '')}" placeholder="手机号 / 微信号">
        </div>
        <div class="form-group">
          <label class="form-label">证件照</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.photo_url) || '/assets/player-default.svg')}" alt="" class="upload-thumb" id="rfPhotoPrev">
            <input type="hidden" id="rfPhotoUrl" value="${escapeHtml(existing ? existing.photo_url : '')}">
            <input type="file" id="rfPhotoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="rfPhotoBtn">上传照片</button>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="rfNotes">备注</label>
          <input type="text" class="form-input" id="rfNotes" value="${escapeHtml(existing ? existing.notes : '')}" placeholder="如：证书编号、执裁特长等">
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="rfCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="rfSaveBtn">${isEdit ? '保存更改' : '添加裁判员'}</button>
      `,
    });

    const fEl = document.getElementById('rfPhotoFile');
    document.getElementById('rfPhotoBtn').addEventListener('click', () => {
      fEl.value = '';
      fEl.click();
    });
    fEl.addEventListener('change', async () => {
      const f = fEl.files && fEl.files[0];
      if (!f) return;
      try {
        const res = await uploadImageWithCompress(f, 600, { aspect: 3 / 4, title: '裁剪裁判员照片' });
        document.getElementById('rfPhotoUrl').value = res.url;
        document.getElementById('rfPhotoPrev').src = res.url;
        showToast('照片上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.getElementById('rfCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('rfSaveBtn').addEventListener('click', async () => {
      const payload = {
        name: document.getElementById('rfName').value.trim(),
        level: document.getElementById('rfLevel').value,
        student_id: document.getElementById('rfStudentId').value.trim(),
        status: document.getElementById('rfStatus').value,
        contact: document.getElementById('rfContact').value.trim(),
        photo_url: document.getElementById('rfPhotoUrl').value.trim(),
        notes: document.getElementById('rfNotes').value.trim(),
      };
      if (!payload.name) return showToast('请填写裁判员姓名', 'warning');
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/referees/${existing.id}`, { method: 'PUT', body: payload });
          showToast('裁判员资料已更新', 'success');
        } else {
          await apiFetch('/api/admin/referees', { method: 'POST', body: payload });
          showToast('裁判员添加成功', 'success');
        }
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ==================== 4. 赛事竞赛数据中心（参赛名单 / 赛程赛果 / 赛中事件 / 淘汰赛对阵图） ==================== */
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
        sections: [{ key: 'main', title: `单败淘汰赛（${cnt} 强）`, tone: 'main', rounds }],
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
        { key: 'winners', title: `胜者组（${cnt} 强双败）`, tone: 'winners', rounds: winnersRounds },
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

  function normalizeAdminMatchTimeKey(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const dMatch = str.match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (!dMatch) return str;
    const datePart = `${dMatch[1]}-${dMatch[2].padStart(2, '0')}-${dMatch[3].padStart(2, '0')}`;
    const tMatch = str.match(/(\d{1,2}):(\d{2})/);
    const timePart = tMatch ? `${tMatch[1].padStart(2, '0')}:${tMatch[2]}` : '00:00';
    return `${datePart} ${timePart}`;
  }

  function parseAdminMatchNoNumeric(raw) {
    const str = String(raw || '').trim();
    if (!str) return null;
    const m = str.match(/\d+/);
    return m ? parseInt(m[0], 10) : null;
  }

  function sortAdminMatchesByNoDesc(list) {
    return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
      const na = parseAdminMatchNoNumeric(a && a.match_no);
      const nb = parseAdminMatchNoNumeric(b && b.match_no);
      if (na !== null && nb !== null && na !== nb) return nb - na;
      if (na !== null && nb === null) return -1;
      if (na === null && nb !== null) return 1;
      const ka = normalizeAdminMatchTimeKey(a && a.match_time);
      const kb = normalizeAdminMatchTimeKey(b && b.match_time);
      if (ka && kb && ka !== kb) return kb.localeCompare(ka);
      if (ka && !kb) return -1;
      if (!ka && kb) return 1;
      return Number((b && b.id) || 0) - Number((a && a.id) || 0);
    });
  }

  function groupAdminMatchesStructured(matches, enrolledTeams) {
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
      .map((gName) => ({ groupName: gName, matches: sortAdminMatchesByNoDesc(groupMap.get(gName)) }));

    return {
      knockout: sortAdminMatchesByNoDesc(knockout),
      groupSections,
      other: sortAdminMatchesByNoDesc(other),
    };
  }

  async function renderArchiveCompetitionPanel(archiveId, activeSub = 'matches', expandedTeamIds = new Set()) {
    const [compData, teamsRes, playersRes] = await Promise.all([
      apiFetch(`/api/admin/archives/${archiveId}/competition`),
      apiFetch('/api/admin/teams'),
      apiFetch('/api/admin/players'),
    ]);

    const archive = compData.archive;
    const enrolledTeams = Array.isArray(compData.teams) ? compData.teams : [];
    const matches = Array.isArray(compData.matches) ? compData.matches : [];
    const refereesList = Array.isArray(compData.referees) ? compData.referees : [];
    const discipline = compData.discipline && typeof compData.discipline === 'object' ? compData.discipline : null;
    const knockout = compData.knockout || {
      enabled: false,
      format: 'single',
      team_count: 8,
      has_third_place: true,
      raw_slots: {},
    };
    const allTeams = Array.isArray(teamsRes.items) ? teamsRes.items : [];
    const allPlayers = Array.isArray(playersRes.items) ? playersRes.items : [];

    const reload = (nextSub = activeSub) => renderArchiveCompetitionPanel(archiveId, nextSub, expandedTeamIds);

    let subBodyHtml = '';
    if (activeSub === 'matches') {
      const grouped = groupAdminMatchesStructured(matches, enrolledTeams);
      const renderAdminMatchesTable = (list) => `
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="width:66px;text-align:center;">场序</th>
                <th>轮次 / 时间 / 场地</th>
                <th style="text-align:center;">主队 vs 客队</th>
                <th style="text-align:center;">比分 / 状态</th>
                <th style="text-align:center;">赛况</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${list
                .map((m) => {
                  const isComp = m.status === 'completed';
                  const hasPen =
                    isComp &&
                    m.home_penalty_score !== null &&
                    m.away_penalty_score !== null;
                  const hLuCnt = (m.lineups && Array.isArray(m.lineups.home) ? m.lineups.home.length : 0);
                  const aLuCnt = (m.lineups && Array.isArray(m.lineups.away) ? m.lineups.away.length : 0);
                  const luLabel = hLuCnt > 0 || aLuCnt > 0 ? `填写首发（${hLuCnt}/${aLuCnt}）` : '填写首发';
                  return `
                    <tr>
                      <td style="text-align:center;">
                        ${m.match_no ? `<span class="match-no-pill">${escapeHtml(m.match_no)}</span>` : '<span style="color:var(--text-muted);">—</span>'}
                      </td>
                      <td>
                        <div style="display:flex;gap:4px;flex-wrap:wrap;">
                          ${m.stage ? `<span class="badge badge-gray">${escapeHtml(m.stage)}</span>` : ''}
                          ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
                        </div>
                        <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">${escapeHtml(m.match_time || '待定')}</div>
                        ${m.venue ? `<div style="font-size:12px;color:var(--text-muted);">${escapeHtml(m.venue)}</div>` : ''}
                        ${m.referee_name ? `<div style="font-size:11.5px;color:var(--xjtu-blue);">主裁：${escapeHtml(m.referee_name)}</div>` : ''}
                      </td>
                      <td style="text-align:center;">
                        <strong class="team-name-text">${escapeHtml(m.home_team_name)}</strong>
                        <span style="color:var(--text-muted);margin:0 6px;">vs</span>
                        <strong class="team-name-text">${escapeHtml(m.away_team_name)}</strong>
                      </td>
                      <td style="white-space:nowrap;text-align:center;">
                        ${
                          isComp
                            ? `<strong style="font-size:16px;color:var(--xjtu-blue-dark);">${m.home_score ?? 0} : ${m.away_score ?? 0}</strong>${hasPen ? `<div style="margin-top:3px;"><span style="display:inline-block;padding:1px 7px;border-radius:5px;background:#eaf3fc;border:1px solid #96bee8;color:#004e97;font-size:11.5px;font-weight:800;">点球 ${m.home_penalty_score}:${m.away_penalty_score}</span></div>` : ''}`
                            : '<span class="badge badge-gray">未开始</span>'
                        }
                      </td>
                      <td style="text-align:center;">
                        <div style="display:inline-flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="btn btn-outline btn-sm" data-match-lineup="${m.id}">${luLabel}</button>
                          ${
                            isComp
                              ? `<button type="button" class="btn btn-green btn-sm" data-match-events="${m.id}">赛况（${(m.events || []).length}）</button>`
                              : ''
                          }
                        </div>
                      </td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-match-poster="${m.id}">战报图</button>
                          <button type="button" class="btn btn-outline btn-sm" data-edit-match="${m.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-match="${m.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      let matchGroupsHtml = '';
      if (!matches.length) {
        matchGroupsHtml = '<div style="text-align:center;color:var(--text-muted);padding:36px;">暂未添加比赛赛程，点击右上角「+ 新增比赛」开始编排</div>';
      } else {
        if (grouped.knockout.length) {
          matchGroupsHtml += `
            <div style="margin-bottom:20px;">
              <div style="padding:10px 16px;background:#eef5fc;border-bottom:1px solid var(--border-color);font-size:15px;font-weight:800;color:var(--xjtu-blue-dark);">淘汰赛（${grouped.knockout.length} 场）</div>
              ${renderAdminMatchesTable(grouped.knockout)}
            </div>
          `;
        }
        if (grouped.groupSections.length) {
          const totalGrpMatches = grouped.groupSections.reduce((sum, g) => sum + g.matches.length, 0);
          matchGroupsHtml += `
            <div style="margin-bottom:20px;">
              <div style="padding:10px 16px;background:#eef5fc;border-bottom:1px solid var(--border-color);font-size:15px;font-weight:800;color:var(--xjtu-blue-dark);">小组赛（共 ${totalGrpMatches} 场）</div>
              ${grouped.groupSections
                .map(
                  (gs) => `
                <div style="border-bottom:1px solid var(--border-color);">
                  <div style="padding:8px 16px;background:#f8fbff;border-bottom:1px solid var(--border-color);font-size:13.5px;font-weight:800;color:var(--xjtu-blue);">${escapeHtml(gs.groupName)}（${gs.matches.length} 场）</div>
                  ${renderAdminMatchesTable(gs.matches)}
                </div>
              `
                )
                .join('')}
            </div>
          `;
        }
        if (grouped.other.length) {
          matchGroupsHtml += `
            <div>
              <div style="padding:10px 16px;background:#f1f5f9;border-bottom:1px solid var(--border-color);font-size:15px;font-weight:800;color:var(--text-secondary);">联赛 / 其他比赛（${grouped.other.length} 场）</div>
              ${renderAdminMatchesTable(grouped.other)}
            </div>
          `;
        }
      }

      const isArchiveOngoing = String(archive.event_status || '') === '进行中';
      const discSusp =
        isArchiveOngoing && discipline && Array.isArray(discipline.suspended)
          ? discipline.suspended.filter((s) => s.trigger_type === 'red' || /红牌|双黄/.test(s.reason || ''))
          : [];
      const discAlertHtml =
        isArchiveOngoing && discSusp.length
          ? `
            <div class="panel-card" style="margin-bottom:16px;">
              <div class="panel-header">
                <h2 class="panel-title">红牌停赛</h2>
              </div>
              <div class="panel-body" style="display:flex;flex-direction:column;gap:10px;">
                <div>
                  <strong style="font-size:13px;color:#b91c1c;display:block;margin-bottom:6px;">下轮停赛（${discSusp.length} 人）</strong>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${discSusp
                      .map(
                        (s) =>
                          `<span class="badge badge-red">${escapeHtml(s.team_name)} · ${s.jersey_number ? `${escapeHtml(s.jersey_number)} ` : ''}${escapeHtml(s.player_name)}（${escapeHtml(s.reason)}）</span>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            </div>
          `
          : '';

      subBodyHtml = `
        ${discAlertHtml}
        <div class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">赛程（${matches.length} 场）</h2>
            <button type="button" class="btn btn-primary btn-sm" id="addMatchBtn">+ 新增比赛</button>
          </div>
          ${matchGroupsHtml}
        </div>
      `;
    } else if (activeSub === 'bracket') {
      subBodyHtml = `
        <div class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">淘汰赛赛程图配置</h2>
            <div class="toolbar-inline">
              <button type="button" class="btn btn-outline btn-sm" id="koAutoMatchBtn">智能关联淘汰赛场次</button>
              <button type="button" class="btn btn-primary btn-sm" id="koSaveBtn">保存赛程图配置</button>
            </div>
          </div>
          <div class="panel-body">
            <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:14px 16px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-md);margin-bottom:16px;">
              <label class="checkbox-inline" style="font-weight:700;color:var(--xjtu-blue-dark);">
                <input type="checkbox" id="koEnabledChk" ${knockout.enabled ? 'checked' : ''}> 在前台赛事页展示淘汰赛赛程图
              </label>
              <div style="display:flex;align-items:center;gap:6px;">
                <label class="form-label" for="koFormatSel" style="margin:0;white-space:nowrap;">赛制：</label>
                <select class="form-select" id="koFormatSel" style="width:140px;">
                  <option value="single" ${knockout.format !== 'double' ? 'selected' : ''}>单败淘汰</option>
                  <option value="double" ${knockout.format === 'double' ? 'selected' : ''}>双败淘汰</option>
                </select>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <label class="form-label" for="koTeamCountSel" style="margin:0;white-space:nowrap;">晋级队数：</label>
                <select class="form-select" id="koTeamCountSel" style="width:118px;">
                  <option value="4" ${Number(knockout.team_count) === 4 ? 'selected' : ''}>4 强</option>
                  <option value="8" ${Number(knockout.team_count) === 8 || ![4, 16].includes(Number(knockout.team_count)) ? 'selected' : ''}>8 强</option>
                  <option value="16" ${Number(knockout.team_count) === 16 ? 'selected' : ''}>16 强</option>
                </select>
              </div>
              <label class="checkbox-inline ${knockout.format === 'double' ? 'hidden' : ''}" id="koThirdWrap">
                <input type="checkbox" id="koThirdChk" ${knockout.has_third_place !== false ? 'checked' : ''}> 包含三四名决赛
              </label>
            </div>
            <div id="koSlotsMount"></div>
          </div>
        </div>
      `;
    } else {
      subBodyHtml = `
        <div class="panel-card">
          <div class="panel-header">
            <div class="toolbar-inline">
              <h2 class="panel-title">参赛球队与名单（${enrolledTeams.length} 队）</h2>
              ${
                enrolledTeams.length
                  ? `<button type="button" class="btn btn-outline btn-sm" id="expAllRostersBtn">全部展开</button>
                     <button type="button" class="btn btn-outline btn-sm" id="colAllRostersBtn">全部收起</button>`
                  : ''
              }
            </div>
            <div class="toolbar-inline">
              <button type="button" class="btn btn-primary btn-sm" id="batchAddTeamsBtn">+ 批量添加参赛球队</button>
              <button type="button" class="btn btn-outline btn-sm" id="batchEditTeamGroupsBtn" ${enrolledTeams.length ? '' : 'disabled'}>批量更改参赛球队分组</button>
              <button type="button" class="btn btn-green btn-sm" id="exportOrderBookBtn" ${enrolledTeams.length ? '' : 'disabled'}>📄 一键导出秩序册</button>
            </div>
          </div>
          <div class="panel-body">
            ${
              enrolledTeams.length
                ? enrolledTeams
                    .map((t) => {
                      const isOpen = expandedTeamIds.has(t.team_id);
                      const officials = Array.isArray(t.officials) ? t.officials : [];
                      const inRosterIds = new Set(t.players.map((p) => p.player_id));
                      const teamOwn = allPlayers.filter(
                        (p) => !inRosterIds.has(p.id) && playerBelongsToTeam(p, t.team_id)
                      );
                      const activeOwn = teamOwn.filter((p) => p.career_status !== '退役');
                      const retiredOwn = teamOwn.filter((p) => p.career_status === '退役');
                      return `
                    <div class="admin-accordion ${isOpen ? 'is-open' : ''}" data-roster-acc="${t.team_id}">
                      <div class="admin-accordion-head" data-roster-toggle="${t.team_id}">
                        <div class="admin-accordion-title-area">
                          <span class="admin-accordion-chevron">▸</span>
                          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="队徽" style="width:28px;height:28px;object-fit:contain;border-radius:5px;background:#fff;border:1px solid var(--border-color);">
                          <strong class="team-name-text" style="font-size:15px;">${escapeHtml(t.name)}</strong>
                          ${
                            t.group_name
                              ? `<span class="badge badge-blue">${escapeHtml(t.group_name)}</span>`
                              : '<span class="badge badge-gray">未分组</span>'
                          }
                          <span class="accordion-meta-count">官员 ${officials.length} 人 · 球员 ${t.players.length} 人</span>
                        </div>
                        <div class="admin-accordion-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-team-group="${t.team_id}" style="padding:4px 9px;">更改分组</button>
                          <button type="button" class="btn btn-green btn-sm" data-batch-add-players="${t.team_id}" style="padding:4px 9px;">+ 一键批量添加球员</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-rm-enrolled="${t.team_id}" style="padding:4px 8px;">移除</button>
                        </div>
                      </div>
                      <div class="admin-accordion-body">
                        <div style="margin-bottom:16px;padding:12px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                            <strong style="font-size:13.5px;color:var(--xjtu-blue-dark);">球队官员（${officials.length} 人）</strong>
                            <button type="button" class="btn btn-outline btn-sm" data-add-official-inner="${t.team_id}" style="padding:3px 9px;font-size:12.5px;">+ 添加球队官员</button>
                          </div>
                          ${
                            officials.length
                              ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:8px;">
                                  ${officials
                                    .map(
                                      (o) => `
                                    <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#ffffff;">
                                      <img src="${escapeHtml(o.photo_url || '/assets/player-default.svg')}" alt="${escapeHtml(o.name)}" style="width:40px;height:48px;object-fit:cover;border-radius:6px;border:1px solid var(--border-color);flex-shrink:0;">
                                      <div style="min-width:0;flex:1;">
                                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                          <span class="badge badge-blue" style="padding:1px 6px;font-size:11px;">${escapeHtml(o.role || '领队')}</span>
                                          <strong style="font-size:13.5px;color:var(--xjtu-blue-dark);">${escapeHtml(o.name)}</strong>
                                        </div>
                                        <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">
                                          联系方式：${escapeHtml(o.contact || '未填写')}
                                        </div>
                                      </div>
                                      <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0;">
                                        <button type="button" class="btn btn-outline btn-sm" data-edit-official="${t.team_id}:${o.id}" style="padding:2px 7px;font-size:11.5px;">编辑</button>
                                        <button type="button" class="btn btn-danger-outline btn-sm" data-del-official="${o.id}" style="padding:2px 7px;font-size:11.5px;">删除</button>
                                      </div>
                                    </div>
                                  `
                                    )
                                    .join('')}
                                </div>`
                              : '<div style="font-size:12.5px;color:var(--text-muted);">暂无球队官员</div>'
                          }
                        </div>

                        <div style="font-size:13.5px;font-weight:700;color:var(--xjtu-blue-dark);margin-bottom:8px;">参赛球员名单（${t.players.length} 人）</div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
                          <select class="form-select" data-add-rp-select="${t.team_id}" style="width:260px;">
                            <option value="">单选本队球员加入名单...</option>
                            ${activeOwn
                              .map(
                                (p) =>
                                  `<option value="${p.id}">[现役] ${p.jersey_number ? `${escapeHtml(p.jersey_number)} ` : ''}${escapeHtml(p.name)}${p.is_special_athlete ? ' [T]' : ''}${p.class_name ? ` (${escapeHtml(p.class_name)})` : ''}</option>`
                              )
                              .join('')}
                            ${retiredOwn
                              .map(
                                (p) =>
                                  `<option value="${p.id}">[退役] ${p.jersey_number ? `${escapeHtml(p.jersey_number)} ` : ''}${escapeHtml(p.name)}${p.is_special_athlete ? ' [T]' : ''}</option>`
                              )
                              .join('')}
                          </select>
                          <input type="text" class="form-input" data-add-rp-num="${t.team_id}" placeholder="本届号码" style="width:110px;">
                          <button type="button" class="btn btn-primary btn-sm" data-add-rp-btn="${t.team_id}">+ 加入</button>
                        </div>

                        ${
                          t.players.length
                            ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px;">
                                ${t.players
                                  .map(
                                    (rp) => `
                                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;">
                                    <div style="min-width:0;flex:1;">
                                      <div style="font-weight:700;font-size:13.5px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                                        ${renderJerseyBadge(rp.jersey_number, true)}
                                        <span class="player-name-text">${escapeHtml(rp.player_name)}</span>
                                        ${renderPlayerRoleBadges({ isSpecial: rp.is_special_athlete, isCaptain: rp.is_captain, isGoalkeeper: rp.is_goalkeeper })}
                                      </div>
                                      <div style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(rp.class_name || '') || '参赛球员'}</div>
                                    </div>
                                    <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                                      <button type="button" class="roster-role-toggle is-captain${rp.is_captain ? ' is-active' : ''}" data-toggle-captain="${rp.id}" data-cur-cap="${rp.is_captain ? '1' : '0'}" data-cur-gk="${rp.is_goalkeeper ? '1' : '0'}" title="${rp.is_captain ? '取消队长' : '设为队长'}">C</button>
                                      <button type="button" class="roster-role-toggle is-gk${rp.is_goalkeeper ? ' is-active' : ''}" data-toggle-gk="${rp.id}" data-cur-cap="${rp.is_captain ? '1' : '0'}" data-cur-gk="${rp.is_goalkeeper ? '1' : '0'}" title="${rp.is_goalkeeper ? '取消守门员' : '设为守门员'}">GK</button>
                                      <button type="button" class="btn btn-danger-outline btn-sm" data-del-roster="${rp.id}" style="padding:2px 7px;font-size:12px;">移出</button>
                                    </div>
                                  </div>
                                `
                                  )
                                  .join('')}
                              </div>`
                            : '<div style="font-size:13px;color:var(--text-muted);">暂无参赛球员</div>'
                        }
                      </div>
                    </div>
                  `;
                    })
                    .join('')
                : '<div class="empty-state"><div class="empty-state-title">暂未添加参赛球队</div></div>'
            }
          </div>
        </div>
      `;
    }

    ctx.adminContent.innerHTML = `
      <div class="sticky-action-bar">
        <div class="sticky-bar-group">
          <button type="button" class="btn btn-outline btn-sm" id="backToArchivesBtn">← 返回赛事列表</button>
          <strong style="font-size:15px;color:var(--xjtu-blue-dark);">${escapeHtml(archive.title)}</strong>
          <span class="badge badge-blue">${escapeHtml(archive.academic_year)}</span>
        </div>
        <div class="sticky-bar-group">
          <button type="button" class="btn ${activeSub === 'matches' ? 'btn-primary' : 'btn-outline'} btn-sm" id="compTabMatchesBtn">赛程（${matches.length}）</button>
          <button type="button" class="btn ${activeSub === 'rosters' ? 'btn-primary' : 'btn-outline'} btn-sm" id="compTabRostersBtn">参赛球队与名单（${enrolledTeams.length}）</button>
          <button type="button" class="btn ${activeSub === 'bracket' ? 'btn-primary' : 'btn-outline'} btn-sm" id="compTabBracketBtn">淘汰赛对阵图${knockout.enabled ? ' ✓' : ''}</button>
        </div>
      </div>

      ${subBodyHtml}
    `;

    document.getElementById('backToArchivesBtn').addEventListener('click', () => ctx.switchTab('archives'));
    document.getElementById('compTabMatchesBtn').addEventListener('click', () => reload('matches'));
    document.getElementById('compTabRostersBtn').addEventListener('click', () => reload('rosters'));
    document.getElementById('compTabBracketBtn').addEventListener('click', () => reload('bracket'));

    if (activeSub === 'matches') {
      document.getElementById('addMatchBtn').addEventListener('click', () =>
        openMatchModal(archiveId, null, allTeams, enrolledTeams, refereesList, knockout, () => reload('matches'))
      );

      ctx.adminContent.querySelectorAll('[data-match-poster]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = Number(b.getAttribute('data-match-poster'));
          const found = matches.find((m) => m.id === mid);
          if (found && global.PosterGenerator) {
            global.PosterGenerator.openMatchPoster({
              ...found,
              archive_title: archive.title,
              academic_year: archive.academic_year,
            });
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-edit-match]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = Number(b.getAttribute('data-edit-match'));
          const found = matches.find((m) => m.id === mid);
          if (found) openMatchModal(archiveId, found, allTeams, enrolledTeams, refereesList, knockout, () => reload('matches'));
        });
      });

      ctx.adminContent.querySelectorAll('[data-del-match]').forEach((b) => {
        b.addEventListener('click', async () => {
          const mid = b.getAttribute('data-del-match');
          if (!window.confirm('确定删除这场比赛及其全部赛况与首发记录吗？')) return;
          try {
            await apiFetch(`/api/admin/matches/${mid}`, { method: 'DELETE' });
            showToast('比赛已删除', 'success');
            reload('matches');
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-match-lineup]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = Number(b.getAttribute('data-match-lineup'));
          const found = matches.find((m) => m.id === mid);
          if (found) {
            openMatchLineupModal(found, enrolledTeams, () => reload('matches'));
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-match-events]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = Number(b.getAttribute('data-match-events'));
          const found = matches.find((m) => m.id === mid);
          if (found) {
            openMatchEventsModal(archiveId, found.id, allPlayers, () => reload('matches'));
          }
        });
      });
    } else if (activeSub === 'bracket') {
      const koDraft = {
        enabled: Boolean(knockout.enabled),
        format: knockout.format === 'double' ? 'double' : 'single',
        team_count: [4, 8, 16].includes(Number(knockout.team_count)) ? Number(knockout.team_count) : 8,
        has_third_place: knockout.has_third_place !== false,
        slots: JSON.parse(JSON.stringify(knockout.raw_slots || {})),
      };

      const koMatchesOrdered = [
        ...matches.filter((m) => m.stage === '淘汰赛' || /(淘汰|决赛|半决|1\/[248]|季军|三四名|胜者组|败者组)/.test(m.round_name || '')),
        ...matches.filter((m) => !(m.stage === '淘汰赛' || /(淘汰|决赛|半决|1\/[248]|季军|三四名|胜者组|败者组)/.test(m.round_name || ''))),
      ];

      function buildMatchSelectOpts(selectedMatchId) {
        return (
          '<option value="">— 不绑定比赛（使用下方手动占位/球队）—</option>' +
          koMatchesOrdered
            .map((m) => {
              const isKo = m.stage === '淘汰赛' || /(淘汰|决赛|半决|1\/[248]|季军|三四名|胜者组|败者组)/.test(m.round_name || '');
              const scoreText = m.status === 'completed' ? ` ${m.home_score ?? 0}:${m.away_score ?? 0}` : ' 未开赛';
              const label = `${isKo ? '★ ' : ''}${m.round_name ? `[${m.round_name}] ` : ''}${m.home_team_name} vs ${m.away_team_name}${scoreText}${m.match_time ? ` (${m.match_time})` : ''}`;
              return `<option value="${m.id}" ${Number(selectedMatchId) === m.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
            })
            .join('')
        );
      }

      function buildEnrolledTeamOpts(selectedTeamId, placeholderText) {
        return (
          `<option value="">${escapeHtml(placeholderText)}</option>` +
          enrolledTeams
            .map(
              (t) =>
                `<option value="${t.team_id}" ${Number(selectedTeamId) === Number(t.team_id) ? 'selected' : ''}>${escapeHtml(t.name)}${t.group_name ? ` (${escapeHtml(t.group_name)})` : ''}</option>`
            )
            .join('')
        );
      }

      function renderSlotCard(slot) {
        const val = koDraft.slots[slot.id] || {};
        const hasMatch = Boolean(val.match_id);
        return `
          <div class="ko-admin-slot" data-ko-slot-card="${slot.id}" style="border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:12px;background:#ffffff;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <strong style="font-size:13.5px;color:var(--xjtu-blue-dark);">${escapeHtml(slot.label)}</strong>
              <span style="font-size:11px;color:var(--text-muted);font-family:monospace;">${escapeHtml(slot.id)}</span>
            </div>
            <div>
              <select class="form-select" data-ko-match="${slot.id}" style="font-size:12.5px;">
                ${buildMatchSelectOpts(val.match_id)}
              </select>
            </div>
            <div data-ko-manual="${slot.id}" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;${hasMatch ? 'opacity:0.45;pointer-events:none;' : ''}">
              <select class="form-select" data-ko-home-team="${slot.id}" style="font-size:12px;">
                ${buildEnrolledTeamOpts(val.home_team_id, '上方球队（可选）')}
              </select>
              <select class="form-select" data-ko-away-team="${slot.id}" style="font-size:12px;">
                ${buildEnrolledTeamOpts(val.away_team_id, '下方球队（可选）')}
              </select>
              <input type="text" class="form-input" data-ko-home-lbl="${slot.id}" value="${escapeHtml(val.home_label || '')}" placeholder="上方占位文字（如 A组第1）" style="font-size:12px;padding:6px 8px;">
              <input type="text" class="form-input" data-ko-away-lbl="${slot.id}" value="${escapeHtml(val.away_label || '')}" placeholder="下方占位文字（如 B组第2）" style="font-size:12px;padding:6px 8px;">
              <input type="text" class="form-input" data-ko-time="${slot.id}" value="${escapeHtml(val.time_label || '')}" placeholder="时间备注（可选，如 05-20 16:00）" style="grid-column:1/-1;font-size:12px;padding:6px 8px;">
            </div>
          </div>
        `;
      }

      function renderKoEditor() {
        const mount = document.getElementById('koSlotsMount');
        if (!mount) return;
        const schema = buildKnockoutBracketSchema(koDraft.format, koDraft.team_count, koDraft.has_third_place);
        const thirdWrap = document.getElementById('koThirdWrap');
        if (thirdWrap) thirdWrap.classList.toggle('hidden', koDraft.format === 'double');

        let html = schema.sections
          .map(
            (sec) => `
          <div style="margin-bottom:20px;">
            <h3 style="margin:0 0 12px;font-size:15.5px;font-weight:800;color:var(--xjtu-blue-dark);padding-bottom:6px;border-bottom:2px solid var(--border-color);">${escapeHtml(sec.title)}</h3>
            ${sec.rounds
              .map(
                (rd) => `
              <div style="margin-bottom:14px;">
                <div style="font-size:13px;font-weight:700;color:var(--text-secondary);margin-bottom:8px;">${escapeHtml(rd.title)}（${rd.slots.length} 场）</div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;">
                  ${rd.slots.map(renderSlotCard).join('')}
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `
          )
          .join('');

        if (schema.thirdPlace) {
          html += `
            <div style="margin-bottom:16px;">
              <h3 style="margin:0 0 12px;font-size:15.5px;font-weight:800;color:#b45309;padding-bottom:6px;border-bottom:2px solid var(--border-color);">三四名决赛</h3>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;">
                ${renderSlotCard(schema.thirdPlace)}
              </div>
            </div>
          `;
        }

        mount.innerHTML = html;

        const updateSlotField = (slotId, field, value) => {
          if (!koDraft.slots[slotId]) koDraft.slots[slotId] = {};
          koDraft.slots[slotId][field] = value;
        };

        mount.querySelectorAll('[data-ko-match]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const sid = sel.getAttribute('data-ko-match');
            const mid = sel.value ? Number(sel.value) : null;
            updateSlotField(sid, 'match_id', mid);
            const manualBox = mount.querySelector(`[data-ko-manual="${sid}"]`);
            if (manualBox) {
              manualBox.style.opacity = mid ? '0.45' : '1';
              manualBox.style.pointerEvents = mid ? 'none' : '';
            }
          });
        });
        mount.querySelectorAll('[data-ko-home-team]').forEach((sel) => {
          sel.addEventListener('change', () => updateSlotField(sel.getAttribute('data-ko-home-team'), 'home_team_id', sel.value ? Number(sel.value) : null));
        });
        mount.querySelectorAll('[data-ko-away-team]').forEach((sel) => {
          sel.addEventListener('change', () => updateSlotField(sel.getAttribute('data-ko-away-team'), 'away_team_id', sel.value ? Number(sel.value) : null));
        });
        mount.querySelectorAll('[data-ko-home-lbl]').forEach((inp) => {
          inp.addEventListener('input', () => updateSlotField(inp.getAttribute('data-ko-home-lbl'), 'home_label', inp.value));
        });
        mount.querySelectorAll('[data-ko-away-lbl]').forEach((inp) => {
          inp.addEventListener('input', () => updateSlotField(inp.getAttribute('data-ko-away-lbl'), 'away_label', inp.value));
        });
        mount.querySelectorAll('[data-ko-time]').forEach((inp) => {
          inp.addEventListener('input', () => updateSlotField(inp.getAttribute('data-ko-time'), 'time_label', inp.value));
        });
      }

      renderKoEditor();

      document.getElementById('koEnabledChk').addEventListener('change', (e) => {
        koDraft.enabled = e.target.checked;
      });
      document.getElementById('koFormatSel').addEventListener('change', (e) => {
        koDraft.format = e.target.value === 'double' ? 'double' : 'single';
        renderKoEditor();
      });
      document.getElementById('koTeamCountSel').addEventListener('change', (e) => {
        koDraft.team_count = Number(e.target.value) || 8;
        renderKoEditor();
      });
      document.getElementById('koThirdChk').addEventListener('change', (e) => {
        koDraft.has_third_place = e.target.checked;
        renderKoEditor();
      });

      document.getElementById('koAutoMatchBtn').addEventListener('click', () => {
        const schema = buildKnockoutBracketSchema(koDraft.format, koDraft.team_count, koDraft.has_third_place);
        const usedMatchIds = new Set(
          Object.values(koDraft.slots)
            .map((s) => Number(s && s.match_id))
            .filter((n) => n > 0)
        );
        const koPool = matches.filter((m) => m.stage === '淘汰赛' || /(淘汰|决赛|半决|1\/[248]|季军|三四名|胜者组|败者组)/.test(m.round_name || ''));
        const allSlots = [];
        schema.sections.forEach((sec) => sec.rounds.forEach((rd) => rd.slots.forEach((sl) => allSlots.push({ ...sl, roundTitle: rd.title }))));
        if (schema.thirdPlace) allSlots.push({ ...schema.thirdPlace, roundTitle: '三四名决赛' });

        let matchedCount = 0;
        const pickMatch = (predicate) => {
          const found = koPool.find((m) => !usedMatchIds.has(m.id) && predicate(m));
          if (found) usedMatchIds.add(found.id);
          return found || null;
        };

        allSlots.forEach((sl) => {
          if (koDraft.slots[sl.id] && koDraft.slots[sl.id].match_id) return;
          let picked = null;
          if (sl.id === 'S-3RD') {
            picked = pickMatch((m) => /(季军|三四名|三、四名)/.test(m.round_name || ''));
          } else if (sl.id === 'S-F-1' || sl.id === 'GF-1') {
            picked = pickMatch((m) => /决赛/.test(m.round_name || '') && !/(半决|1\/[48]|四分之一|八分之一|季军|三四名|胜者组|败者组)/.test(m.round_name || ''));
          } else if (sl.id.startsWith('S-SF-')) {
            picked = pickMatch((m) => /(半决|1\/2|四强)/.test(m.round_name || ''));
          } else if (sl.id.startsWith('S-QF-')) {
            picked = pickMatch((m) => /(1\/4|四分之一|八强)/.test(m.round_name || ''));
          } else if (sl.id.startsWith('S-R16-')) {
            picked = pickMatch((m) => /(1\/8|八分之一|十六强)/.test(m.round_name || ''));
          } else if (sl.id === 'W-F-1') {
            picked = pickMatch((m) => /胜者组.*决赛/.test(m.round_name || ''));
          } else if (sl.id === 'L-F-1') {
            picked = pickMatch((m) => /败者组.*决赛/.test(m.round_name || ''));
          } else if (sl.id.startsWith('W-')) {
            picked = pickMatch((m) => /胜者组/.test(m.round_name || ''));
          } else if (sl.id.startsWith('L-')) {
            picked = pickMatch((m) => /败者组/.test(m.round_name || ''));
          }
          if (picked) {
            koDraft.slots[sl.id] = { ...(koDraft.slots[sl.id] || {}), match_id: picked.id };
            matchedCount += 1;
          }
        });

        renderKoEditor();
        showToast(matchedCount > 0 ? `已智能关联 ${matchedCount} 场淘汰赛，请核对后点击保存` : '未找到更多可自动匹配的淘汰赛场次，可手动逐槽选择', matchedCount > 0 ? 'success' : 'info');
      });

      document.getElementById('koSaveBtn').addEventListener('click', async () => {
        try {
          const res = await apiFetch(`/api/admin/archives/${archiveId}/knockout`, {
            method: 'PUT',
            body: koDraft,
          });
          showToast(res.message || '淘汰赛赛程图已保存', 'success');
          reload('bracket');
        } catch (err) {
          showToast(err.message || '保存失败', 'error');
        }
      });
    } else {
      const expBtn = document.getElementById('expAllRostersBtn');
      if (expBtn) {
        expBtn.addEventListener('click', () => {
          enrolledTeams.forEach((t) => expandedTeamIds.add(t.team_id));
          reload('rosters');
        });
      }
      const colBtn = document.getElementById('colAllRostersBtn');
      if (colBtn) {
        colBtn.addEventListener('click', () => {
          expandedTeamIds.clear();
          reload('rosters');
        });
      }

      ctx.adminContent.querySelectorAll('[data-roster-toggle]').forEach((head) => {
        head.addEventListener('click', (e) => {
          if (e.target.closest('.admin-accordion-actions')) return;
          const tid = Number(head.getAttribute('data-roster-toggle'));
          const acc = head.closest('.admin-accordion');
          if (expandedTeamIds.has(tid)) {
            expandedTeamIds.delete(tid);
            if (acc) acc.classList.remove('is-open');
          } else {
            expandedTeamIds.add(tid);
            if (acc) acc.classList.add('is-open');
          }
        });
      });

      document.getElementById('batchAddTeamsBtn').addEventListener('click', () => {
        openBatchEnrollTeamsModal(archiveId, allTeams, enrolledTeams, () => reload('rosters'));
      });

      const batchEditGroupsBtn = document.getElementById('batchEditTeamGroupsBtn');
      if (batchEditGroupsBtn) {
        batchEditGroupsBtn.addEventListener('click', () => {
          openBatchEditGroupsModal(archiveId, enrolledTeams, () => reload('rosters'));
        });
      }

      const exportOrderBookBtn = document.getElementById('exportOrderBookBtn');
      if (exportOrderBookBtn) {
        exportOrderBookBtn.addEventListener('click', async () => {
          const origText = exportOrderBookBtn.textContent;
          exportOrderBookBtn.disabled = true;
          exportOrderBookBtn.textContent = '正在生成 Word 秩序册...';
          try {
            const resp = await fetch(`/api/admin/archives/${archiveId}/order-book.docx`, {
              credentials: 'same-origin',
            });
            if (!resp.ok) {
              const errData = await resp.json().catch(() => null);
              throw new Error((errData && errData.error) || `导出失败（状态码 ${resp.status}）`);
            }
            const blob = await resp.blob();
            const safeName = String(archive.title || `赛事${archiveId}`).replace(/[\\/:*?"<>|]+/g, '_');
            const dlUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = dlUrl;
            a.download = `${safeName}-秩序册.docx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
            showToast('秩序册 Word 文档已开始下载', 'success');
          } catch (err) {
            showToast(err.message || '导出秩序册失败', 'error');
          } finally {
            exportOrderBookBtn.disabled = !enrolledTeams.length;
            exportOrderBookBtn.textContent = origText;
          }
        });
      }

      ctx.adminContent.querySelectorAll('[data-edit-team-group]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const tid = Number(b.getAttribute('data-edit-team-group'));
          const teamObj = enrolledTeams.find((t) => t.team_id === tid);
          if (!teamObj) return;
          openEditTeamGroupModal(archiveId, teamObj, () => reload('rosters'));
        });
      });

      const handleOpenAddOfficial = (tid) => {
        const teamObj = enrolledTeams.find((t) => t.team_id === tid);
        if (!teamObj) return;
        openOfficialModal(archiveId, teamObj, null, () => {
          expandedTeamIds.add(tid);
          reload('rosters');
        });
      };

      ctx.adminContent.querySelectorAll('[data-add-official-inner]').forEach((b) => {
        b.addEventListener('click', () => {
          handleOpenAddOfficial(Number(b.getAttribute('data-add-official-inner')));
        });
      });
      ctx.adminContent.querySelectorAll('[data-edit-official]').forEach((b) => {
        b.addEventListener('click', () => {
          const [tidStr, oidStr] = b.getAttribute('data-edit-official').split(':');
          const tid = Number(tidStr);
          const oid = Number(oidStr);
          const teamObj = enrolledTeams.find((t) => t.team_id === tid);
          if (!teamObj) return;
          const off = (teamObj.officials || []).find((o) => o.id === oid);
          if (!off) return;
          openOfficialModal(archiveId, teamObj, off, () => {
            expandedTeamIds.add(tid);
            reload('rosters');
          });
        });
      });
      ctx.adminContent.querySelectorAll('[data-del-official]').forEach((b) => {
        b.addEventListener('click', async () => {
          const oid = b.getAttribute('data-del-official');
          if (!window.confirm('确定删除该球队官员记录吗？')) return;
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/officials/${oid}`, { method: 'DELETE' });
            showToast('已删除球队官员', 'success');
            reload('rosters');
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-batch-add-players]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const tid = Number(b.getAttribute('data-batch-add-players'));
          const teamObj = enrolledTeams.find((t) => t.team_id === tid);
          if (!teamObj) return;
          openBatchAddPlayersModal(archiveId, teamObj, allPlayers, () => {
            expandedTeamIds.add(tid);
            reload('rosters');
          });
        });
      });

      ctx.adminContent.querySelectorAll('[data-rm-enrolled]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const tid = Number(b.getAttribute('data-rm-enrolled'));
          if (!window.confirm('确定移除该参赛球队及其本届官员和球员名单吗？')) return;
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/teams/${tid}`, { method: 'DELETE' });
            expandedTeamIds.delete(tid);
            showToast('已移除', 'success');
            reload('rosters');
          } catch (err) {
            showToast(err.message || '移除失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-add-rp-btn]').forEach((b) => {
        b.addEventListener('click', async () => {
          const tid = Number(b.getAttribute('data-add-rp-btn'));
          const sel = ctx.adminContent.querySelector(`[data-add-rp-select="${tid}"]`);
          const numInp = ctx.adminContent.querySelector(`[data-add-rp-num="${tid}"]`);
          const pid = Number(sel && sel.value ? sel.value : 0);
          if (!pid) return showToast('请先选择球员', 'warning');
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/rosters`, {
              method: 'POST',
              body: {
                team_id: tid,
                player_id: pid,
                jersey_number: numInp ? numInp.value.trim() : '',
              },
            });
            showToast('已加入名单', 'success');
            reload('rosters');
          } catch (err) {
            showToast(err.message || '添加失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-toggle-captain]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rid = b.getAttribute('data-toggle-captain');
          const nextCap = b.getAttribute('data-cur-cap') !== '1';
          const curGk = b.getAttribute('data-cur-gk') === '1';
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/rosters/${rid}`, {
              method: 'PUT',
              body: { is_captain: nextCap, is_goalkeeper: curGk },
            });
            showToast(nextCap ? '已设为队长（C）' : '已取消队长标记', 'success', 1600);
            reload('rosters');
          } catch (err) {
            showToast(err.message || '更新失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-toggle-gk]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rid = b.getAttribute('data-toggle-gk');
          const curCap = b.getAttribute('data-cur-cap') === '1';
          const nextGk = b.getAttribute('data-cur-gk') !== '1';
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/rosters/${rid}`, {
              method: 'PUT',
              body: { is_captain: curCap, is_goalkeeper: nextGk },
            });
            showToast(nextGk ? '已设为守门员（GK）' : '已取消守门员标记', 'success', 1600);
            reload('rosters');
          } catch (err) {
            showToast(err.message || '更新失败', 'error');
          }
        });
      });

      ctx.adminContent.querySelectorAll('[data-del-roster]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rid = b.getAttribute('data-del-roster');
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/rosters/${rid}`, { method: 'DELETE' });
            showToast('已移出名单', 'success');
            reload('rosters');
          } catch (err) {
            showToast(err.message || '移除失败', 'error');
          }
        });
      });
    }
  }

  /* ---------- 批量添加参赛球队弹窗（多选未参赛球队并统一/逐队分配分组） ---------- */
  function openBatchEnrollTeamsModal(archiveId, allTeams, enrolledTeams, onSaved) {
    const enrolledIdSet = new Set((enrolledTeams || []).map((t) => Number(t.team_id)));
    const candidates = (allTeams || []).filter((t) => !enrolledIdSet.has(Number(t.id)));
    const selectedGroups = new Map(); // teamId -> group_name

    ctx.openModal({
      title: '批量添加参赛球队',
      bodyHtml: `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <select class="form-select" id="batchTeamCatFilter" style="width:136px;">
              <option value="全部">全部类别</option>
              <option value="书院足球队">书院足球队</option>
              <option value="老乡杯足球队">老乡杯足球队</option>
            </select>
            <input type="search" class="form-input" id="batchTeamSearch" placeholder="搜索队名..." style="width:170px;">
          </div>
          <label class="checkbox-inline" style="font-size:13.5px;">
            <input type="checkbox" id="batchTeamSelectAll"> 全选当前显示（可选 ${candidates.length} 队）
          </label>
        </div>

        <div style="padding:10px 12px;background:#f8fbff;border:1px solid #cbdcf5;border-radius:var(--radius-sm);margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-size:13px;font-weight:700;color:var(--xjtu-blue-dark);">统一分配分组：</span>
          <input type="text" class="form-input" id="batchDefaultGroup" placeholder="如 A组 / B组" style="width:130px;padding:5px 9px;">
          ${['A组', 'B组', 'C组', 'D组', 'E组', 'F组']
            .map((g) => `<button type="button" class="btn btn-outline btn-sm" data-bt-preset="${g}" style="padding:3px 8px;">${g}</button>`)
            .join('')}
          <button type="button" class="btn btn-outline btn-sm" data-bt-preset="" style="padding:3px 8px;">不分组</button>
          <button type="button" class="btn btn-primary btn-sm" id="batchApplyGroupBtn" style="margin-left:auto;">应用到已勾选球队</button>
        </div>

        <div id="batchTeamsList" style="display:flex;flex-direction:column;gap:8px;max-height:360px;overflow-y:auto;"></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="batchTeamCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="batchTeamConfirmBtn">确认批量添加（0 队）</button>
      `,
    });

    const catSel = document.getElementById('batchTeamCatFilter');
    const searchInp = document.getElementById('batchTeamSearch');
    const defGroupInp = document.getElementById('batchDefaultGroup');
    const selectAllChk = document.getElementById('batchTeamSelectAll');

    function updateConfirmBtn() {
      const btn = document.getElementById('batchTeamConfirmBtn');
      if (btn) btn.textContent = `确认批量添加（${selectedGroups.size} 队）`;
    }

    function getFilteredCandidates() {
      const cat = catSel.value;
      const kw = searchInp.value.trim().toLowerCase();
      return candidates.filter((t) => {
        if (cat !== '全部' && t.category !== cat) return false;
        if (kw && !(t.name || '').toLowerCase().includes(kw)) return false;
        return true;
      });
    }

    function renderList() {
      const box = document.getElementById('batchTeamsList');
      const filtered = getFilteredCandidates();
      if (!filtered.length) {
        box.innerHTML =
          '<div style="text-align:center;color:var(--text-muted);padding:26px;font-size:13.5px;">暂无可添加的未参赛球队</div>';
        selectAllChk.checked = false;
        return;
      }

      box.innerHTML = filtered
        .map((t) => {
          const tid = Number(t.id);
          const isChecked = selectedGroups.has(tid);
          const grpVal = isChecked ? selectedGroups.get(tid) : '';
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid ${isChecked ? 'var(--xjtu-blue)' : 'var(--border-color)'};border-radius:var(--radius-sm);background:${isChecked ? '#eef5fc' : '#fafcff'};flex-wrap:wrap;" data-bt-row="${tid}">
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;flex:1;min-width:180px;">
                <input type="checkbox" data-bt-chk="${tid}" ${isChecked ? 'checked' : ''}>
                <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="" style="width:28px;height:28px;object-fit:contain;border-radius:5px;background:#fff;border:1px solid var(--border-color);flex-shrink:0;">
                <strong style="font-size:14px;color:var(--xjtu-blue-dark);">${escapeHtml(t.name)}</strong>
                <span class="badge ${t.category === '书院足球队' ? 'badge-blue' : 'badge-green'}">${escapeHtml(t.category)}</span>
              </label>
              <input type="text" class="form-input" data-bt-grp="${tid}" value="${escapeHtml(grpVal)}" placeholder="分组（如 A组）" style="width:130px;padding:5px 8px;font-size:13px;">
            </div>
          `;
        })
        .join('');

      selectAllChk.checked = filtered.every((t) => selectedGroups.has(Number(t.id)));

      box.querySelectorAll('[data-bt-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const tid = Number(chk.getAttribute('data-bt-chk'));
          const row = box.querySelector(`[data-bt-row="${tid}"]`);
          const grpInp = box.querySelector(`[data-bt-grp="${tid}"]`);
          if (chk.checked) {
            const existingVal = grpInp ? grpInp.value.trim() : '';
            const val = existingVal || defGroupInp.value.trim();
            selectedGroups.set(tid, val);
            if (grpInp && !existingVal && val) grpInp.value = val;
          } else {
            selectedGroups.delete(tid);
          }
          if (row) {
            row.style.borderColor = chk.checked ? 'var(--xjtu-blue)' : 'var(--border-color)';
            row.style.background = chk.checked ? '#eef5fc' : '#fafcff';
          }
          selectAllChk.checked = filtered.every((t) => selectedGroups.has(Number(t.id)));
          updateConfirmBtn();
        });
      });

      box.querySelectorAll('[data-bt-grp]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const tid = Number(inp.getAttribute('data-bt-grp'));
          const val = inp.value.trim();
          const chk = box.querySelector(`[data-bt-chk="${tid}"]`);
          const row = box.querySelector(`[data-bt-row="${tid}"]`);
          if (val && !selectedGroups.has(tid)) {
            selectedGroups.set(tid, val);
            if (chk) chk.checked = true;
            if (row) {
              row.style.borderColor = 'var(--xjtu-blue)';
              row.style.background = '#eef5fc';
            }
            updateConfirmBtn();
          } else if (selectedGroups.has(tid)) {
            selectedGroups.set(tid, val);
          }
        });
      });
    }

    renderList();

    catSel.addEventListener('change', renderList);
    searchInp.addEventListener('input', renderList);

    document.querySelectorAll('[data-bt-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        defGroupInp.value = btn.getAttribute('data-bt-preset') || '';
      });
    });

    document.getElementById('batchApplyGroupBtn').addEventListener('click', () => {
      if (!selectedGroups.size) return showToast('请先勾选至少一支球队', 'warning');
      const g = defGroupInp.value.trim();
      for (const tid of selectedGroups.keys()) {
        selectedGroups.set(tid, g);
      }
      renderList();
      showToast(g ? `已为选中的 ${selectedGroups.size} 支球队设为「${g}」` : `已清空选中球队分组`, 'info', 1600);
    });

    selectAllChk.addEventListener('change', () => {
      const filtered = getFilteredCandidates();
      const defG = defGroupInp.value.trim();
      filtered.forEach((t) => {
        const tid = Number(t.id);
        if (selectAllChk.checked) {
          if (!selectedGroups.has(tid)) selectedGroups.set(tid, defG);
        } else {
          selectedGroups.delete(tid);
        }
      });
      renderList();
      updateConfirmBtn();
    });

    document.getElementById('batchTeamCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('batchTeamConfirmBtn').addEventListener('click', async () => {
      if (!selectedGroups.size) return showToast('请至少勾选一支参赛球队', 'warning');
      const items = Array.from(selectedGroups.entries()).map(([team_id, group_name]) => ({
        team_id,
        group_name,
      }));
      try {
        const res = await apiFetch(`/api/admin/archives/${archiveId}/teams/batch`, {
          method: 'POST',
          body: { items },
        });
        showToast(res.message || '批量添加成功', 'success');
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '批量添加失败', 'error');
      }
    });
  }

  /* ---------- 批量更改已参赛球队分组弹窗 ---------- */
  function openBatchEditGroupsModal(archiveId, enrolledTeams, onSaved) {
    const teams = Array.isArray(enrolledTeams) ? enrolledTeams : [];
    const selectedIds = new Set();

    ctx.openModal({
      title: '批量更改参赛球队分组',
      bodyHtml: `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <select class="form-select" id="bgFilterSelect" style="width:130px;">
              <option value="全部">全部参赛球队</option>
              <option value="__ungrouped__">仅看未分组</option>
              <option value="__grouped__">仅看已分组</option>
            </select>
            <input type="search" class="form-input" id="bgSearchInput" placeholder="搜索球队名称..." style="width:165px;">
          </div>
          <label class="checkbox-inline" style="font-size:13.5px;">
            <input type="checkbox" id="bgSelectAllChk"> 全选当前显示
          </label>
        </div>

        <div style="padding:10px 12px;background:#f8fbff;border:1px solid #cbdcf5;border-radius:var(--radius-sm);margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:13px;font-weight:700;color:var(--xjtu-blue-dark);">统一分配至分组：</span>
            <input type="text" class="form-input" id="bgTargetGroupInput" placeholder="如 A组 / B组（留空则清空分组）" style="width:190px;padding:5px 9px;">
            ${['A组', 'B组', 'C组', 'D组', 'E组', 'F组', 'G组', 'H组']
              .map((g) => `<button type="button" class="btn btn-outline btn-sm" data-bg-preset="${g}" style="padding:3px 8px;">${g}</button>`)
              .join('')}
            <button type="button" class="btn btn-danger-outline btn-sm" data-bg-preset="" style="padding:3px 8px;">清空分组</button>
          </div>
        </div>

        <div id="bgTeamsList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px;max-height:340px;overflow-y:auto;"></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="bgCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="bgConfirmBtn">保存分组（已选 0 队）</button>
      `,
    });

    const filterSel = document.getElementById('bgFilterSelect');
    const searchInp = document.getElementById('bgSearchInput');
    const targetGrpInp = document.getElementById('bgTargetGroupInput');
    const selectAllChk = document.getElementById('bgSelectAllChk');

    function updateBtn() {
      const btn = document.getElementById('bgConfirmBtn');
      if (btn) btn.textContent = `保存分组（已选 ${selectedIds.size} 队）`;
    }

    function getFiltered() {
      const mode = filterSel.value;
      const kw = searchInp.value.trim().toLowerCase();
      return teams.filter((t) => {
        if (mode === '__ungrouped__' && t.group_name) return false;
        if (mode === '__grouped__' && !t.group_name) return false;
        if (kw && !(t.name || '').toLowerCase().includes(kw)) return false;
        return true;
      });
    }

    function renderList() {
      const box = document.getElementById('bgTeamsList');
      const filtered = getFiltered();
      if (!filtered.length) {
        box.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;font-size:13.5px;">暂无符合条件的参赛球队</div>';
        selectAllChk.checked = false;
        return;
      }
      box.innerHTML = filtered
        .map((t) => {
          const tid = Number(t.team_id);
          const checked = selectedIds.has(tid);
          return `
            <label style="display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid ${checked ? 'var(--xjtu-blue)' : 'var(--border-color)'};border-radius:var(--radius-sm);background:${checked ? '#eef5fc' : '#fafcff'};cursor:pointer;">
              <input type="checkbox" data-bg-chk="${tid}" ${checked ? 'checked' : ''}>
              <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="" style="width:26px;height:26px;object-fit:contain;border-radius:4px;background:#fff;border:1px solid var(--border-color);flex-shrink:0;">
              <div style="min-width:0;flex:1;">
                <div style="font-weight:700;font-size:13.5px;color:var(--xjtu-blue-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.name)}</div>
                <div style="margin-top:2px;">
                  ${t.group_name ? `<span class="badge badge-blue" style="padding:1px 6px;font-size:11px;">当前：${escapeHtml(t.group_name)}</span>` : '<span class="badge badge-gray" style="padding:1px 6px;font-size:11px;">当前：未分组</span>'}
                </div>
              </div>
            </label>
          `;
        })
        .join('');

      selectAllChk.checked = filtered.every((t) => selectedIds.has(Number(t.team_id)));

      box.querySelectorAll('[data-bg-chk]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const tid = Number(chk.getAttribute('data-bg-chk'));
          if (chk.checked) selectedIds.add(tid);
          else selectedIds.delete(tid);
          const lbl = chk.closest('label');
          if (lbl) {
            lbl.style.borderColor = chk.checked ? 'var(--xjtu-blue)' : 'var(--border-color)';
            lbl.style.background = chk.checked ? '#eef5fc' : '#fafcff';
          }
          selectAllChk.checked = filtered.every((t) => selectedIds.has(Number(t.team_id)));
          updateBtn();
        });
      });
    }

    renderList();
    filterSel.addEventListener('change', renderList);
    searchInp.addEventListener('input', renderList);

    document.querySelectorAll('[data-bg-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        targetGrpInp.value = btn.getAttribute('data-bg-preset') || '';
        targetGrpInp.focus();
      });
    });

    selectAllChk.addEventListener('change', () => {
      const filtered = getFiltered();
      filtered.forEach((t) => {
        const tid = Number(t.team_id);
        if (selectAllChk.checked) selectedIds.add(tid);
        else selectedIds.delete(tid);
      });
      renderList();
      updateBtn();
    });

    document.getElementById('bgCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('bgConfirmBtn').addEventListener('click', async () => {
      if (!selectedIds.size) return showToast('请至少勾选一支参赛球队', 'warning');
      const groupName = targetGrpInp.value.trim();
      try {
        const res = await apiFetch(`/api/admin/archives/${archiveId}/teams/batch-groups`, {
          method: 'PUT',
          body: { team_ids: Array.from(selectedIds), group_name: groupName },
        });
        showToast(res.message || '批量更改分组成功', 'success');
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '批量更改分组失败', 'error');
      }
    });
  }

  /* ---------- 球队官员（教练 / 领队）添加与编辑弹窗 ---------- */
  function openOfficialModal(archiveId, teamObj, existing, onSaved) {
    const isEdit = Boolean(existing);
    const roleOptions = ['领队', '教练', '主教练', '助理教练'];
    const curRole = existing && existing.role ? existing.role : '领队';
    if (!roleOptions.includes(curRole)) roleOptions.unshift(curRole);

    ctx.openModal({
      title: `${isEdit ? '编辑球队官员' : '添加球队官员'} · ${teamObj.name}`,
      size: 'sm',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">照片</label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <img src="${escapeHtml((existing && existing.photo_url) || '/assets/player-default.svg')}" alt="照片预览" id="offPhotoPrev" style="width:68px;height:82px;object-fit:cover;border-radius:8px;border:1px solid var(--border-color);background:#fff;">
            <input type="hidden" id="offPhotoUrl" value="${escapeHtml(existing ? existing.photo_url : '')}">
            <input type="file" id="offPhotoFile" accept="image/*" class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="offPhotoUploadBtn">上传照片</button>
            <button type="button" class="btn btn-danger-outline btn-sm" id="offPhotoClearBtn">清除</button>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="offRole">职务 *</label>
            <select class="form-select" id="offRole">
              ${roleOptions.map((r) => `<option value="${escapeHtml(r)}" ${r === curRole ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="offName">姓名 *</label>
            <input type="text" class="form-input" id="offName" value="${escapeHtml(existing ? existing.name : '')}" placeholder="官员姓名">
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="offContact">联系方式</label>
          <input type="text" class="form-input" id="offContact" value="${escapeHtml(existing ? existing.contact : '')}" placeholder="手机号 / 微信号（将写入导出秩序册）">
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="offCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="offSaveBtn">${isEdit ? '保存修改' : '确认添加'}</button>
      `,
    });

    const photoFile = document.getElementById('offPhotoFile');
    document.getElementById('offPhotoUploadBtn').addEventListener('click', () => {
      photoFile.value = '';
      photoFile.click();
    });
    document.getElementById('offPhotoClearBtn').addEventListener('click', () => {
      document.getElementById('offPhotoUrl').value = '';
      document.getElementById('offPhotoPrev').src = '/assets/player-default.svg';
    });
    photoFile.addEventListener('change', async () => {
      const f = photoFile.files && photoFile.files[0];
      if (!f) return;
      try {
        const res = await uploadImageWithCompress(f, 800, { aspect: 3 / 4, title: '裁剪球队官员照片' });
        document.getElementById('offPhotoUrl').value = res.url;
        document.getElementById('offPhotoPrev').src = res.url;
        showToast('照片上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.getElementById('offCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('offSaveBtn').addEventListener('click', async () => {
      const payload = {
        team_id: teamObj.team_id,
        role: document.getElementById('offRole').value,
        name: document.getElementById('offName').value.trim(),
        contact: document.getElementById('offContact').value.trim(),
        photo_url: document.getElementById('offPhotoUrl').value.trim(),
      };
      if (!payload.name) return showToast('请填写官员姓名', 'warning');
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/archives/${archiveId}/officials/${existing.id}`, { method: 'PUT', body: payload });
          showToast('球队官员已更新', 'success');
        } else {
          await apiFetch(`/api/admin/archives/${archiveId}/officials`, { method: 'POST', body: payload });
          showToast('已添加球队官员', 'success');
        }
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ---------- 修改已参赛球队分组弹窗 ---------- */
  function openEditTeamGroupModal(archiveId, teamObj, onSaved) {
    ctx.openModal({
      title: `更改小组分组 · ${teamObj.name}`,
      size: 'sm',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="editTeamGroupInput">小组名称</label>
          <input type="text" class="form-input" id="editTeamGroupInput" value="${escapeHtml(teamObj.group_name || '')}" placeholder="如：A组、B组（留空表示未分组）">
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          ${['A组', 'B组', 'C组', 'D组', 'E组', 'F组', 'G组', 'H组']
            .map((g) => `<button type="button" class="btn btn-outline btn-sm" data-quick-grp="${g}" style="padding:3px 9px;">${g}</button>`)
            .join('')}
          <button type="button" class="btn btn-danger-outline btn-sm" data-quick-grp="" style="padding:3px 9px;">清空分组</button>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="editGrpCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="editGrpSaveBtn">保存分组</button>
      `,
    });

    const grpInp = document.getElementById('editTeamGroupInput');
    document.querySelectorAll('[data-quick-grp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        grpInp.value = btn.getAttribute('data-quick-grp') || '';
        grpInp.focus();
      });
    });

    document.getElementById('editGrpCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('editGrpSaveBtn').addEventListener('click', async () => {
      const groupName = grpInp.value.trim();
      try {
        const res = await apiFetch(`/api/admin/archives/${archiveId}/teams/${teamObj.team_id}`, {
          method: 'PUT',
          body: { group_name: groupName },
        });
        showToast(res.message || '分组已更新', 'success');
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '更新失败', 'error');
      }
    });
  }

  /* ---------- 批量选择添加现役球员弹窗 ---------- */
  function openBatchAddPlayersModal(archiveId, teamObj, allPlayers, onSaved) {
    const tid = Number(teamObj.team_id);
    const existingIds = new Set((teamObj.players || []).map((p) => Number(p.player_id)));
    const teamAll = allPlayers.filter((p) => playerBelongsToTeam(p, tid));
    const retiredHiddenCount = teamAll.filter((p) => p.career_status === '退役' && !existingIds.has(p.id)).length;
    const candidates = teamAll.filter((p) => p.career_status !== '退役' && !existingIds.has(p.id));
    const selectedSet = new Set();

    ctx.openModal({
      title: `批量添加现役球员 · ${teamObj.name}`,
      bodyHtml: `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <label class="checkbox-inline" style="font-size:13.5px;">
            <input type="checkbox" id="batchSelectAllChk"> 全选当前显示（可添加 ${candidates.length} 名现役球员）
          </label>
          <input type="search" class="form-input" id="batchPlayerSearch" placeholder="按姓名/学号/班级筛选..." style="width:210px;">
        </div>
        <div id="batchPlayersList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;max-height:380px;overflow-y:auto;"></div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="batchCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="batchConfirmBtn">确认批量添加（0 人）</button>
      `,
    });

    function updateConfirmText() {
      const btn = document.getElementById('batchConfirmBtn');
      if (btn) btn.textContent = `确认批量添加（${selectedSet.size} 人）`;
    }

    function renderCandidateList(kw = '') {
      const box = document.getElementById('batchPlayersList');
      const key = kw.trim().toLowerCase();
      const filtered = key
        ? candidates.filter(
            (p) =>
              (p.name || '').toLowerCase().includes(key) ||
              (p.student_id || '').toLowerCase().includes(key) ||
              (p.class_name || '').toLowerCase().includes(key)
          )
        : candidates;

      if (!filtered.length) {
        box.innerHTML =
          '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;font-size:13.5px;">暂无可添加的现役球员</div>';
        return;
      }

      box.innerHTML = filtered
        .map(
          (p) => `
        <label style="display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid ${selectedSet.has(p.id) ? 'var(--xjtu-blue)' : 'var(--border-color)'};border-radius:var(--radius-sm);background:${selectedSet.has(p.id) ? '#eef5fc' : '#fafcff'};cursor:pointer;">
          <input type="checkbox" data-batch-pid="${p.id}" ${selectedSet.has(p.id) ? 'checked' : ''}>
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid var(--border-color);">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:13.5px;display:flex;align-items:center;gap:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${renderJerseyBadge(p.jersey_number, true)}<span class="player-name-text" style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</span>${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete })}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${[p.class_name, p.student_id].filter(Boolean).map(escapeHtml).join(' · ') || '现役队员'}
            </div>
          </div>
        </label>
      `
        )
        .join('');

      box.querySelectorAll('[data-batch-pid]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const pid = Number(chk.getAttribute('data-batch-pid'));
          if (chk.checked) selectedSet.add(pid);
          else selectedSet.delete(pid);
          const lbl = chk.closest('label');
          if (lbl) {
            lbl.style.borderColor = chk.checked ? 'var(--xjtu-blue)' : 'var(--border-color)';
            lbl.style.background = chk.checked ? '#eef5fc' : '#fafcff';
          }
          updateConfirmText();
        });
      });
    }

    renderCandidateList('');

    document.getElementById('batchPlayerSearch').addEventListener('input', (e) => {
      renderCandidateList(e.target.value);
    });

    document.getElementById('batchSelectAllChk').addEventListener('change', (e) => {
      const checked = e.target.checked;
      document.querySelectorAll('#batchPlayersList [data-batch-pid]').forEach((chk) => {
        const pid = Number(chk.getAttribute('data-batch-pid'));
        chk.checked = checked;
        if (checked) selectedSet.add(pid);
        else selectedSet.delete(pid);
        const lbl = chk.closest('label');
        if (lbl) {
          lbl.style.borderColor = checked ? 'var(--xjtu-blue)' : 'var(--border-color)';
          lbl.style.background = checked ? '#eef5fc' : '#fafcff';
        }
      });
      updateConfirmText();
    });

    document.getElementById('batchCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('batchConfirmBtn').addEventListener('click', async () => {
      if (!selectedSet.size) return showToast('请至少勾选一名球员', 'warning');
      try {
        const res = await apiFetch(`/api/admin/archives/${archiveId}/rosters/batch`, {
          method: 'POST',
          body: { team_id: tid, player_ids: Array.from(selectedSet) },
        });
        showToast(res.message || '批量添加成功', 'success');
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '批量添加失败', 'error');
      }
    });
  }

  /* ---------- 新增 / 编辑比赛弹窗（仅列本届参赛球队 + 阶段联动组别/轮次/淘汰赛配置 + 裁判组指派） ---------- */
  function openMatchModal(archiveId, existing, allTeams, enrolledTeams, refereesList, knockoutConfig, onSaved) {
    if (typeof refereesList === 'function') {
      onSaved = refereesList;
      refereesList = [];
      knockoutConfig = null;
    } else if (typeof knockoutConfig === 'function') {
      onSaved = knockoutConfig;
      knockoutConfig = null;
    }
    const safeRefs = Array.isArray(refereesList) ? refereesList : [];
    const safeKo = knockoutConfig && typeof knockoutConfig === 'object' ? knockoutConfig : {};
    const buildRefOpts = (selectedId) =>
      '<option value="">暂未指派</option>' +
      safeRefs
        .map(
          (r) =>
            `<option value="${r.id}" ${Number(selectedId) === Number(r.id) ? 'selected' : ''}>${escapeHtml(r.name)}${r.level ? ` (${escapeHtml(r.level)})` : ''}${r.status === '离任' ? ' [离任]' : ''}</option>`
        )
        .join('');
    const isEdit = Boolean(existing);
    const enrolledList = (Array.isArray(enrolledTeams) ? enrolledTeams : []).map((t) => ({
      id: Number(t.team_id),
      team_id: Number(t.team_id),
      name: t.name,
      category: t.category || '',
      group_name: t.group_name || '',
      players: Array.isArray(t.players) ? t.players : [],
      isLegacy: false,
    }));
    const enrolledIds = new Set(enrolledList.map((t) => t.id));
    const selectableTeams = [...enrolledList];

    // 编辑历史比赛时若原参赛球队后续被移出名单，仅保留该场已选球队以免数据丢失
    if (isEdit) {
      [Number(existing.home_team_id || 0), Number(existing.away_team_id || 0)].forEach((tid) => {
        if (tid && !enrolledIds.has(tid)) {
          const found = (allTeams || []).find((t) => Number(t.id) === tid);
          if (found) {
            enrolledIds.add(tid);
            selectableTeams.push({
              id: tid,
              team_id: tid,
              name: found.name,
              category: found.category || '',
              group_name: '',
              players: [],
              isLegacy: true,
            });
          }
        }
      });
    }

    const teamOpts = (selectedId) =>
      selectableTeams
        .map(
          (t) =>
            `<option value="${t.id}" ${Number(selectedId) === t.id ? 'selected' : ''}>${escapeHtml(t.name)}${t.group_name ? ` [${escapeHtml(t.group_name)}]` : ''}${t.isLegacy ? '（已移出本届参赛名单）' : ''}</option>`
        )
        .join('');

    const noEnoughEnrolledWarn =
      enrolledList.length < 2
        ? `<div style="padding:10px 12px;margin-bottom:14px;border-radius:var(--radius-sm);background:#fffbeb;border:1px solid #f59e0b;color:#92400e;font-size:13px;font-weight:600;">当前本届赛事仅添加了 ${enrolledList.length} 支参赛球队。请先在「参赛球队与名单」中添加参赛球队，再排期比赛。</div>`
        : '';

    const initCompleted = existing && existing.status === 'completed';
    const rawTime = String(existing ? existing.match_time || '' : '').trim();
    const dateMatch = rawTime.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    const clockMatch = rawTime.match(/(\d{1,2}):(\d{2})/);
    const initDate = dateMatch
      ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`
      : new Date().toISOString().slice(0, 10);
    const initClock = clockMatch ? `${clockMatch[1].padStart(2, '0')}:${clockMatch[2]}` : isEdit ? '' : '12:30';
    const initStage = existing && existing.stage ? existing.stage : '小组赛';
    const existingRoundRaw = String(existing ? existing.round_name || '' : '').trim();

    // 1. 构建小组赛「组别」与「轮次」下拉选项，并反向解析已有轮次名称
    const enrolledGroupSet = new Set();
    enrolledList.forEach((t) => {
      const gn = String(t.group_name || '').trim();
      if (gn) enrolledGroupSet.add(gn);
    });
    const defaultGroups = ['A组', 'B组', 'C组', 'D组', 'E组', 'F组', 'G组', 'H组'];
    const groupOptions = Array.from(new Set([...Array.from(enrolledGroupSet).sort((a, b) => a.localeCompare(b, 'zh-CN')), ...defaultGroups]));
    const baseGroupRounds = Array.from({ length: 14 }, (_, i) => `第${i + 1}轮`).concat(['补赛']);
    const groupRoundOptions = [...baseGroupRounds];

    let initGroupVal = '';
    let initGroupRoundVal = '';
    if (initStage === '小组赛') {
      if (existingRoundRaw) {
        const mBoth = existingRoundRaw.match(/^([A-Za-z0-9\u4e00-\u9fa5]+?组)\s*(第\s*\d+\s*轮|补赛)$/);
        const mRoundOnly = existingRoundRaw.match(/^(第\s*\d+\s*轮|补赛)$/);
        const mGroupOnly = existingRoundRaw.match(/^([A-Za-z0-9\u4e00-\u9fa5]+?组)$/);
        if (mBoth) {
          initGroupVal = mBoth[1].trim();
          initGroupRoundVal = mBoth[2].replace(/\s+/g, '');
        } else if (mRoundOnly) {
          initGroupRoundVal = mRoundOnly[1].replace(/\s+/g, '');
          const hTeam = enrolledList.find((t) => t.id === Number(existing && existing.home_team_id));
          const aTeam = enrolledList.find((t) => t.id === Number(existing && existing.away_team_id));
          if (hTeam && hTeam.group_name && (!aTeam || !aTeam.group_name || aTeam.group_name === hTeam.group_name)) {
            initGroupVal = hTeam.group_name;
          }
        } else if (mGroupOnly) {
          initGroupVal = mGroupOnly[1].trim();
        } else {
          initGroupRoundVal = existingRoundRaw;
        }
      } else if (!isEdit) {
        initGroupVal = enrolledGroupSet.size > 0 ? Array.from(enrolledGroupSet).sort((a, b) => a.localeCompare(b, 'zh-CN'))[0] : 'A组';
        initGroupRoundVal = '第1轮';
      }
    } else {
      initGroupVal = enrolledGroupSet.size > 0 ? Array.from(enrolledGroupSet).sort((a, b) => a.localeCompare(b, 'zh-CN'))[0] : 'A组';
      initGroupRoundVal = '第1轮';
    }
    if (initGroupVal && !groupOptions.includes(initGroupVal)) groupOptions.unshift(initGroupVal);
    if (initGroupRoundVal && !groupRoundOptions.includes(initGroupRoundVal)) groupRoundOptions.unshift(initGroupRoundVal);

    // 2. 根据本届赛事已配置的淘汰赛赛制动态生成「淘汰赛轮次」选项
    const koRoundOptions = [];
    const pushKoOpt = (lbl) => {
      const s = String(lbl || '').trim();
      if (s && !koRoundOptions.includes(s)) koRoundOptions.push(s);
    };
    if (safeKo.enabled) {
      const koSchema = buildKnockoutBracketSchema(
        safeKo.format === 'double' ? 'double' : 'single',
        [4, 8, 16].includes(Number(safeKo.team_count)) ? Number(safeKo.team_count) : 8,
        safeKo.has_third_place !== false
      );
      koSchema.sections.forEach((sec) => {
        (sec.rounds || []).forEach((rd) => {
          if (sec.key === 'final') {
            (rd.slots || []).forEach((sl) => pushKoOpt(sl.label));
          } else {
            if (koSchema.thirdPlace && rd.title === '总决赛') {
              pushKoOpt(koSchema.thirdPlace.label);
            }
            pushKoOpt(rd.title);
          }
        });
      });
    } else {
      ['1/8 决赛', '1/4 决赛', '半决赛', '三四名决赛', '总决赛'].forEach(pushKoOpt);
    }
    let initKoRoundVal = initStage === '淘汰赛' ? existingRoundRaw : '';
    if (initKoRoundVal && !koRoundOptions.includes(initKoRoundVal)) {
      koRoundOptions.unshift(initKoRoundVal);
    }
    if (!initKoRoundVal && koRoundOptions.length) {
      initKoRoundVal = koRoundOptions[0];
    }

    const MATCH_VENUE_PRESETS = [
      '兴庆校区-东南足球场',
      '兴庆校区-西南足球场',
      '创新港校区-1号巨构东侧足球场',
    ];
    const existingVenue = String(existing ? existing.venue || '' : '').trim();
    const isPresetVenue = MATCH_VENUE_PRESETS.includes(existingVenue);
    const isOtherVenue = Boolean(existingVenue && !isPresetVenue);
    const initVenueSel = isPresetVenue ? existingVenue : isOtherVenue ? '其他' : '';

    ctx.openModal({
      title: isEdit ? '编辑比赛赛程' : '新增比赛',
      bodyHtml: `
        ${noEnoughEnrolledWarn}
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mtMatchNo">场序号</label>
            <input type="text" inputmode="numeric" class="form-input" id="mtMatchNo" value="${escapeHtml(existing ? existing.match_no || '' : '')}" placeholder="数字，如：1">
          </div>
          <div class="form-group">
            <label class="form-label" for="mtStage">比赛阶段</label>
            <select class="form-select" id="mtStage">
              ${['小组赛', '淘汰赛', '联赛', '其他']
                .map((st) => `<option value="${st}" ${initStage === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div id="mtRoundGroupWrap" class="form-row-2 ${initStage === '小组赛' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label" for="mtGroupSelect">组别</label>
            <select class="form-select" id="mtGroupSelect">
              <option value="" ${!initGroupVal ? 'selected' : ''}>不指定组别</option>
              ${groupOptions
                .map((g) => `<option value="${escapeHtml(g)}" ${initGroupVal === g ? 'selected' : ''}>${escapeHtml(g)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="mtGroupRoundSelect">轮次</label>
            <select class="form-select" id="mtGroupRoundSelect">
              <option value="" ${!initGroupRoundVal ? 'selected' : ''}>请选择轮次...</option>
              ${groupRoundOptions
                .map((r) => `<option value="${escapeHtml(r)}" ${initGroupRoundVal === r ? 'selected' : ''}>${escapeHtml(r)}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div id="mtRoundKoWrap" class="form-group ${initStage === '淘汰赛' ? '' : 'hidden'}">
          <label class="form-label" for="mtKoRoundSelect">淘汰赛轮次</label>
          <select class="form-select" id="mtKoRoundSelect">
            <option value="">请选择轮次...</option>
            ${koRoundOptions
              .map((r) => `<option value="${escapeHtml(r)}" ${initKoRoundVal === r ? 'selected' : ''}>${escapeHtml(r)}</option>`)
              .join('')}
          </select>
        </div>

        <div id="mtRoundFreeWrap" class="form-group ${initStage !== '小组赛' && initStage !== '淘汰赛' ? '' : 'hidden'}">
          <label class="form-label" for="mtRound">轮次名称</label>
          <input type="text" class="form-input" id="mtRound" value="${escapeHtml(initStage !== '小组赛' && initStage !== '淘汰赛' ? existingRoundRaw : '')}" placeholder="如：第1轮 / 揭幕战 / 友谊赛">
        </div>

        <div class="form-group">
          <label class="form-label" for="mtVenueSelect">场地</label>
          <select class="form-select" id="mtVenueSelect">
            <option value="" ${!initVenueSel ? 'selected' : ''}>请选择场地...</option>
            ${MATCH_VENUE_PRESETS.map(
              (v) => `<option value="${escapeHtml(v)}" ${initVenueSel === v ? 'selected' : ''}>${escapeHtml(v)}</option>`
            ).join('')}
            <option value="其他" ${initVenueSel === '其他' ? 'selected' : ''}>其他</option>
          </select>
          <input type="text" class="form-input ${isOtherVenue ? '' : 'hidden'}" id="mtVenueCustom" style="margin-top:8px;" value="${escapeHtml(isOtherVenue ? existingVenue : '')}" placeholder="请输入自定义场地名称">
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mtDate">比赛日期 *</label>
            <input type="date" class="form-input" id="mtDate" value="${escapeHtml(initDate)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="mtClock">开球时间</label>
            <input type="time" class="form-input" id="mtClock" value="${escapeHtml(initClock)}">
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mtHomeTeam">主队 *</label>
            <select class="form-select" id="mtHomeTeam">
              <option value="">请选择主队...</option>
              ${teamOpts(existing ? existing.home_team_id : 0)}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="mtAwayTeam">客队 *</label>
            <select class="form-select" id="mtAwayTeam">
              <option value="">请选择客队...</option>
              ${teamOpts(existing ? existing.away_team_id : 0)}
            </select>
          </div>
        </div>

        ${
          !isEdit
            ? `<div class="form-group">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 12px;border:1px solid #cbdcf5;border-radius:var(--radius-sm);background:#f8fbff;">
                  <div>
                    <strong style="font-size:13.5px;color:var(--xjtu-blue-dark);">首发阵容</strong>
                    <span id="mtLineupSummary" style="font-size:12.5px;color:var(--text-secondary);margin-left:8px;"></span>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm" id="mtToggleLineupBtn">填写首发</button>
                </div>
                <div id="mtLineupPanel" class="hidden" style="margin-top:10px;"></div>
              </div>`
            : ''
        }

        <div class="form-group">
          <label class="form-label" for="mtStatus">比赛状态</label>
          <select class="form-select" id="mtStatus">
            <option value="scheduled" ${!initCompleted ? 'selected' : ''}>未开始</option>
            <option value="completed" ${initCompleted ? 'selected' : ''}>已完赛</option>
          </select>
        </div>

        <div id="mtScoreBox" class="${initCompleted ? '' : 'hidden'}">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="mtHomeScore">主队比分</label>
              <input type="number" min="0" class="form-input" id="mtHomeScore" value="${existing && existing.home_score !== null ? existing.home_score : 0}">
            </div>
            <div class="form-group">
              <label class="form-label" for="mtAwayScore">客队比分</label>
              <input type="number" min="0" class="form-input" id="mtAwayScore" value="${existing && existing.away_score !== null ? existing.away_score : 0}">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="mtHomePen">主队点球大战</label>
              <input type="number" min="0" class="form-input" id="mtHomePen" value="${existing && existing.home_penalty_score !== null ? existing.home_penalty_score : ''}" placeholder="无点球大战留空">
            </div>
            <div class="form-group">
              <label class="form-label" for="mtAwayPen">客队点球大战</label>
              <input type="number" min="0" class="form-input" id="mtAwayPen" value="${existing && existing.away_penalty_score !== null ? existing.away_penalty_score : ''}" placeholder="无点球大战留空">
            </div>
          </div>
        </div>

        <div class="form-group">
          <div style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;">
            <div style="font-size:13px;font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:8px;">裁判组指派</div>
            <div class="form-row-2" style="margin-bottom:8px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="mtRefMain">主裁判</label>
                <select class="form-select" id="mtRefMain">${buildRefOpts(existing ? existing.referee_id : 0)}</select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="mtRefAr1">第一助理裁判</label>
                <select class="form-select" id="mtRefAr1">${buildRefOpts(existing ? existing.assistant_referee_1_id : 0)}</select>
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="mtRefAr2">第二助理裁判</label>
                <select class="form-select" id="mtRefAr2">${buildRefOpts(existing ? existing.assistant_referee_2_id : 0)}</select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" for="mtRefFourth">第四官员</label>
                <select class="form-select" id="mtRefFourth">${buildRefOpts(existing ? existing.fourth_official_id : 0)}</select>
              </div>
            </div>
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="mtNotes">备注</label>
          <input type="text" class="form-input" id="mtNotes" value="${escapeHtml(existing ? existing.notes : '')}" placeholder="可选">
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="mtCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mtSaveBtn">${isEdit ? '保存修改' : '添加比赛'}</button>
      `,
    });

    const stageSel = document.getElementById('mtStage');
    const roundGroupWrap = document.getElementById('mtRoundGroupWrap');
    const roundKoWrap = document.getElementById('mtRoundKoWrap');
    const roundFreeWrap = document.getElementById('mtRoundFreeWrap');
    const groupSel = document.getElementById('mtGroupSelect');
    const groupRoundSel = document.getElementById('mtGroupRoundSelect');
    const koRoundSel = document.getElementById('mtKoRoundSelect');
    let groupManuallyChosen = isEdit;

    function syncStageRoundUi() {
      const st = stageSel.value;
      roundGroupWrap.classList.toggle('hidden', st !== '小组赛');
      roundKoWrap.classList.toggle('hidden', st !== '淘汰赛');
      roundFreeWrap.classList.toggle('hidden', st === '小组赛' || st === '淘汰赛');
    }
    stageSel.addEventListener('change', syncStageRoundUi);
    groupSel.addEventListener('change', () => {
      groupManuallyChosen = true;
    });

    const homeTeamSel = document.getElementById('mtHomeTeam');
    const awayTeamSel = document.getElementById('mtAwayTeam');
    const lineupPanel = document.getElementById('mtLineupPanel');
    const lineupSummary = document.getElementById('mtLineupSummary');
    const toggleLineupBtn = document.getElementById('mtToggleLineupBtn');

    const homeLineupSet = new Set(
      existing && existing.lineups && Array.isArray(existing.lineups.home)
        ? existing.lineups.home.map((x) => Number(x.player_id))
        : []
    );
    const awayLineupSet = new Set(
      existing && existing.lineups && Array.isArray(existing.lineups.away)
        ? existing.lineups.away.map((x) => Number(x.player_id))
        : []
    );
    let lineupTouched = false;

    const enrolledById = new Map(enrolledList.map((t) => [Number(t.team_id), t]));
    function autoSyncGroupFromTeams() {
      if (stageSel.value !== '小组赛' || groupManuallyChosen) return;
      const hTeam = enrolledById.get(Number(homeTeamSel.value || 0));
      const aTeam = enrolledById.get(Number(awayTeamSel.value || 0));
      const detected = (hTeam && hTeam.group_name) || (aTeam && aTeam.group_name) || '';
      if (detected && Array.from(groupSel.options).some((o) => o.value === detected)) {
        groupSel.value = detected;
      }
    }
    homeTeamSel.addEventListener('change', autoSyncGroupFromTeams);
    awayTeamSel.addEventListener('change', autoSyncGroupFromTeams);

    function syncInlineLineupSummary() {
      if (lineupSummary) {
        lineupSummary.textContent = `主队 ${homeLineupSet.size} / 11 人 · 客队 ${awayLineupSet.size} / 11 人`;
      }
    }
    function renderInlineLineupPicker() {
      const hId = Number(homeTeamSel.value || 0);
      const aId = Number(awayTeamSel.value || 0);
      const hTeam = enrolledById.get(hId);
      const aTeam = enrolledById.get(aId);
      lineupPanel.innerHTML = buildDualLineupPickerHtml(
        hTeam ? hTeam.name : '主队',
        hTeam ? hTeam.players || [] : [],
        homeLineupSet,
        aTeam ? aTeam.name : '客队',
        aTeam ? aTeam.players || [] : [],
        awayLineupSet
      );
      bindDualLineupPickerEvents(lineupPanel, homeLineupSet, awayLineupSet, () => {
        lineupTouched = true;
        syncInlineLineupSummary();
      });
      syncInlineLineupSummary();
    }

    syncInlineLineupSummary();
    if (toggleLineupBtn && lineupPanel) {
      toggleLineupBtn.addEventListener('click', () => {
        const hId = Number(homeTeamSel.value || 0);
        const aId = Number(awayTeamSel.value || 0);
        if (!hId || !aId) {
          showToast('请先选择主队和客队', 'warning');
          return;
        }
        const willOpen = lineupPanel.classList.contains('hidden');
        lineupPanel.classList.toggle('hidden', !willOpen);
        toggleLineupBtn.textContent = willOpen ? '收起首发' : '填写首发';
        if (willOpen) renderInlineLineupPicker();
      });
      homeTeamSel.addEventListener('change', () => {
        homeLineupSet.clear();
        lineupTouched = true;
        syncInlineLineupSummary();
        if (!lineupPanel.classList.contains('hidden')) renderInlineLineupPicker();
      });
      awayTeamSel.addEventListener('change', () => {
        awayLineupSet.clear();
        lineupTouched = true;
        syncInlineLineupSummary();
        if (!lineupPanel.classList.contains('hidden')) renderInlineLineupPicker();
      });
    }

    const venueSel = document.getElementById('mtVenueSelect');
    const venueCustom = document.getElementById('mtVenueCustom');
    venueSel.addEventListener('change', () => {
      const showCustom = venueSel.value === '其他';
      venueCustom.classList.toggle('hidden', !showCustom);
      if (showCustom) venueCustom.focus();
    });

    const statusSel = document.getElementById('mtStatus');
    statusSel.addEventListener('change', () => {
      document.getElementById('mtScoreBox').classList.toggle('hidden', statusSel.value !== 'completed');
    });

    document.getElementById('mtCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('mtSaveBtn').addEventListener('click', async () => {
      const st = statusSel.value;
      const stageVal = stageSel.value;
      let composedRound = '';
      if (stageVal === '小组赛') {
        const gVal = groupSel.value.trim();
        const rVal = groupRoundSel.value.trim();
        composedRound = gVal && rVal ? `${gVal}${rVal}` : gVal || rVal;
      } else if (stageVal === '淘汰赛') {
        composedRound = koRoundSel.value.trim();
      } else {
        composedRound = document.getElementById('mtRound').value.trim();
      }
      const dStr = document.getElementById('mtDate').value.trim();
      const cStr = document.getElementById('mtClock').value.trim();
      const matchTime = dStr ? (cStr ? `${dStr} ${cStr}` : dStr) : cStr;
      const venueVal = venueSel.value === '其他' ? venueCustom.value.trim() : venueSel.value.trim();
      if (venueSel.value === '其他' && !venueVal) {
        showToast('请手动填写场地名称', 'warning');
        venueCustom.focus();
        return;
      }
      const payload = {
        match_no: document.getElementById('mtMatchNo').value.trim(),
        stage: stageVal,
        round_name: composedRound,
        match_time: matchTime,
        venue: venueVal,
        home_team_id: Number(homeTeamSel.value || 0),
        away_team_id: Number(awayTeamSel.value || 0),
        status: st,
        home_score: st === 'completed' ? document.getElementById('mtHomeScore').value : null,
        away_score: st === 'completed' ? document.getElementById('mtAwayScore').value : null,
        home_penalty_score: st === 'completed' ? document.getElementById('mtHomePen').value : null,
        away_penalty_score: st === 'completed' ? document.getElementById('mtAwayPen').value : null,
        referee_id: document.getElementById('mtRefMain').value || null,
        assistant_referee_1_id: document.getElementById('mtRefAr1').value || null,
        assistant_referee_2_id: document.getElementById('mtRefAr2').value || null,
        fourth_official_id: document.getElementById('mtRefFourth').value || null,
        notes: document.getElementById('mtNotes').value.trim(),
      };
      if (lineupTouched || homeLineupSet.size > 0 || awayLineupSet.size > 0) {
        payload.home_lineup_ids = Array.from(homeLineupSet);
        payload.away_lineup_ids = Array.from(awayLineupSet);
      }
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/matches/${existing.id}`, { method: 'PUT', body: payload });
          showToast('比赛已更新', 'success');
        } else {
          await apiFetch(`/api/admin/archives/${archiveId}/matches`, { method: 'POST', body: payload });
          showToast('比赛已添加', 'success');
        }
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ---------- 批量填写双方首发阵容公共组件（每队最多 11 人） ---------- */
  function sortRosterForLineup(players) {
    return [...(Array.isArray(players) ? players : [])].sort((a, b) => {
      const gka = a.is_goalkeeper ? 1 : 0;
      const gkb = b.is_goalkeeper ? 1 : 0;
      if (gka !== gkb) return gkb - gka;
      const ja = parseInt(a.jersey_number, 10);
      const jb = parseInt(b.jersey_number, 10);
      if (!Number.isNaN(ja) && !Number.isNaN(jb) && ja !== jb) return ja - jb;
      if (!Number.isNaN(ja) && Number.isNaN(jb)) return -1;
      if (Number.isNaN(ja) && !Number.isNaN(jb)) return 1;
      return String(a.player_name || '').localeCompare(String(b.player_name || ''), 'zh-CN');
    });
  }

  function buildDualLineupPickerHtml(homeName, homePlayers, homeSet, awayName, awayPlayers, awaySet) {
    const renderSideCol = (side, label, teamName, players, set) => {
      const sorted = sortRosterForLineup(players);
      return `
        <div class="lineup-picker-col">
          <div class="lineup-picker-head">
            <div style="min-width:0;">
              <span class="badge ${side === 'home' ? 'badge-blue' : 'badge-green'}" style="margin-right:4px;">${label}</span>
              <strong class="team-name-text" style="font-size:13.5px;">${escapeHtml(teamName)}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <span class="badge badge-gray" data-lineup-cnt="${side}">${set.size} / 11</span>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:12px;" data-clear-lineup="${side}">清空</button>
            </div>
          </div>
          <div class="lineup-picker-list">
            ${
              sorted.length
                ? sorted
                    .map((p) => {
                      const pid = Number(p.player_id);
                      const checked = set.has(pid);
                      return `
                        <label class="lineup-picker-item${checked ? ' is-checked' : ''}">
                          <input type="checkbox" data-lineup-side="${side}" data-lineup-pid="${pid}" ${checked ? 'checked' : ''}>
                          ${renderJerseyBadge(p.jersey_number, true)}
                          <span class="player-name-text" style="font-weight:700;font-size:13.5px;">${escapeHtml(p.player_name)}</span>
                          ${renderPlayerRoleBadges({ isSpecial: p.is_special_athlete, isCaptain: p.is_captain, isGoalkeeper: p.is_goalkeeper })}
                        </label>
                      `;
                    })
                    .join('')
                : '<div style="padding:18px 10px;text-align:center;font-size:12.5px;color:var(--text-muted);">该队在本届名单中暂无参赛球员</div>'
            }
          </div>
        </div>
      `;
    };
    return `
      <div class="lineup-picker-grid">
        ${renderSideCol('home', '主队', homeName, homePlayers, homeSet)}
        ${renderSideCol('away', '客队', awayName, awayPlayers, awaySet)}
      </div>
    `;
  }

  function bindDualLineupPickerEvents(container, homeSet, awaySet, onChange) {
    if (!container) return;
    const syncCnt = (side) => {
      const cntEl = container.querySelector(`[data-lineup-cnt="${side}"]`);
      const s = side === 'home' ? homeSet : awaySet;
      if (cntEl) cntEl.textContent = `${s.size} / 11`;
    };

    container.querySelectorAll('input[data-lineup-side]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const side = chk.getAttribute('data-lineup-side');
        const pid = Number(chk.getAttribute('data-lineup-pid'));
        const set = side === 'home' ? homeSet : awaySet;
        if (chk.checked) {
          if (set.size >= 11) {
            chk.checked = false;
            showToast('每支球队最多选择 11 名首发球员', 'warning');
            return;
          }
          set.add(pid);
        } else {
          set.delete(pid);
        }
        const item = chk.closest('.lineup-picker-item');
        if (item) item.classList.toggle('is-checked', chk.checked);
        syncCnt(side);
        if (typeof onChange === 'function') onChange();
      });
    });

    container.querySelectorAll('[data-clear-lineup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const side = btn.getAttribute('data-clear-lineup');
        const set = side === 'home' ? homeSet : awaySet;
        set.clear();
        container.querySelectorAll(`input[data-lineup-side="${side}"]`).forEach((chk) => {
          chk.checked = false;
          const item = chk.closest('.lineup-picker-item');
          if (item) item.classList.remove('is-checked');
        });
        syncCnt(side);
        if (typeof onChange === 'function') onChange();
      });
    });
  }

  function openMatchLineupModal(match, enrolledTeams, onSaved) {
    const enrolledById = new Map((enrolledTeams || []).map((t) => [Number(t.team_id), t]));
    const homeTeam = enrolledById.get(Number(match.home_team_id));
    const awayTeam = enrolledById.get(Number(match.away_team_id));
    const homeSet = new Set(
      match.lineups && Array.isArray(match.lineups.home) ? match.lineups.home.map((x) => Number(x.player_id)) : []
    );
    const awaySet = new Set(
      match.lineups && Array.isArray(match.lineups.away) ? match.lineups.away.map((x) => Number(x.player_id)) : []
    );

    ctx.openModal({
      title: `填写首发：${match.home_team_name} vs ${match.away_team_name}`,
      bodyHtml: `
        <div id="matchLineupModalMount">
          ${buildDualLineupPickerHtml(
            match.home_team_name || '主队',
            homeTeam ? homeTeam.players || [] : [],
            homeSet,
            match.away_team_name || '客队',
            awayTeam ? awayTeam.players || [] : [],
            awaySet
          )}
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="mlCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="mlSaveBtn">保存首发阵容</button>
      `,
    });

    bindDualLineupPickerEvents(document.getElementById('matchLineupModalMount'), homeSet, awaySet);
    document.getElementById('mlCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('mlSaveBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch(`/api/admin/matches/${match.id}/lineups`, {
          method: 'PUT',
          body: {
            home_player_ids: Array.from(homeSet),
            away_player_ids: Array.from(awaySet),
          },
        });
        showToast(res.message || '首发阵容已保存', 'success');
        ctx.closeModal();
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });
  }

  /* ---------- 赛况录入弹窗（仅显示所选球队球员、无单独助攻、添加后保留填写状态、前后台统一左右时间轴） ---------- */
  async function openMatchEventsModal(archiveId, matchId, allPlayers, onCloseRefresh) {
    let dirty = false;

    const compInit = await apiFetch(`/api/admin/archives/${archiveId}/competition`);
    let match = (compInit.matches || []).find((m) => m.id === matchId);
    if (!match) return;

    const rosterMap = new Map();
    (compInit.teams || []).forEach((t) => {
      rosterMap.set(Number(t.team_id), t.players || []);
    });

    // 严格仅返回本届赛事该球队的参赛球员，不展示前缀标注与“号”字，仅保留「号码 姓名」
    function buildStrictTeamPlayerOptions(teamId, emptyLabel) {
      const tid = Number(teamId);
      const roster = rosterMap.get(tid) || [];
      const seen = new Set();
      const opts = [];

      roster.forEach((r) => {
        if (!seen.has(r.player_id)) {
          seen.add(r.player_id);
          opts.push({ id: r.player_id, label: `${r.jersey_number ? `${r.jersey_number} ` : ''}${r.player_name}` });
        }
      });

      if (!opts.length) {
        return '<option value="">本届名单暂无该队球员，请先在「参赛球队与名单」添加</option>';
      }
      return (
        `<option value="">${escapeHtml(emptyLabel || '请选择球员...')}</option>` +
        opts.map((o) => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join('')
      );
    }

    ctx.openModal({
      title: `赛况：${match.home_team_name} ${match.home_score ?? 0}:${match.away_score ?? 0} ${match.away_team_name}`,
      onClose: () => {
        if (dirty && typeof onCloseRefresh === 'function') onCloseRefresh();
      },
      bodyHtml: `
        <div style="padding:14px;background:#f8fbff;border:1px solid #cbdcf5;border-radius:var(--radius-md);margin-bottom:16px;">
          <div style="font-weight:800;font-size:14px;color:var(--xjtu-blue-dark);margin-bottom:10px;">+ 录入赛况</div>
          <div class="form-row-3">
            <div class="form-group">
              <label class="form-label" for="evTeam">所属球队 *</label>
              <select class="form-select" id="evTeam">
                <option value="${match.home_team_id}">主队（左）：${escapeHtml(match.home_team_name)}</option>
                <option value="${match.away_team_id}">客队（右）：${escapeHtml(match.away_team_name)}</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="evType">事件类型 *</label>
              <select class="form-select" id="evType">
                <option value="goal">进球</option>
                <option value="penalty_goal">打进点球</option>
                <option value="penalty_miss">失点</option>
                <option value="own_goal">乌龙</option>
                <option value="yellow_card">黄牌</option>
                <option value="second_yellow_red">双黄变一红</option>
                <option value="red_card">红牌</option>
                <option value="substitution">换人</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">时间</label>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <input type="number" min="0" max="180" class="form-input" id="evMin" value="1" style="width:66px;" placeholder="分钟">
                <span style="color:var(--text-muted);">+</span>
                <input type="number" min="0" max="30" class="form-input" id="evExtra" value="0" style="width:56px;" placeholder="补时">
                <label class="checkbox-inline" style="margin-left:2px;font-size:13px;white-space:nowrap;">
                  <input type="checkbox" id="evHalfTime"> 半场
                </label>
              </div>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="evPlayer" id="evPlayerLabel">进球球员 *</label>
              <select class="form-select" id="evPlayer"></select>
            </div>
            <div class="form-group" id="evRelatedWrap">
              <label class="form-label" for="evRelatedPlayer" id="evRelatedLabel">助攻球员</label>
              <select class="form-select" id="evRelatedPlayer"></select>
            </div>
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="text" class="form-input" id="evNote" placeholder="备注（如 任意球直接破门）" style="flex:1;min-width:180px;">
            <button type="button" class="btn btn-primary btn-sm" id="evSubmitBtn">+ 添加事件</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <strong style="font-size:14px;color:var(--xjtu-blue-dark);">赛况时间轴</strong>
          <span class="badge badge-blue" id="evCountBadge">${(match.events || []).length} 条</span>
        </div>
        <div id="evTimelineMount" style="max-height:360px;overflow-y:auto;border:1px solid var(--border-color);border-radius:var(--radius-md);background:#fafcff;padding:8px;"></div>
      `,
      footerHtml: '<button type="button" class="btn btn-primary" id="evDoneBtn">完成关闭</button>',
    });

    const teamSel = document.getElementById('evTeam');
    const typeSel = document.getElementById('evType');
    const pSel = document.getElementById('evPlayer');
    const rSel = document.getElementById('evRelatedPlayer');
    const pLabel = document.getElementById('evPlayerLabel');
    const rWrap = document.getElementById('evRelatedWrap');
    const rLabel = document.getElementById('evRelatedLabel');
    const minInp = document.getElementById('evMin');
    const extraInp = document.getElementById('evExtra');
    const halfTimeChk = document.getElementById('evHalfTime');

    halfTimeChk.addEventListener('change', () => {
      const checked = halfTimeChk.checked;
      minInp.disabled = checked;
      extraInp.disabled = checked;
    });

    function refreshPlayerSelects() {
      const tid = Number(teamSel.value);
      pSel.innerHTML = buildStrictTeamPlayerOptions(tid, '请选择球员...');
      rSel.innerHTML = buildStrictTeamPlayerOptions(tid, '无');
    }

    function refreshLabelsByType() {
      const t = typeSel.value;
      if (t === 'goal') {
        pLabel.textContent = '进球球员 *';
        rLabel.textContent = '助攻球员';
        rWrap.classList.remove('hidden');
      } else if (t === 'penalty_goal') {
        pLabel.textContent = '点球进球球员 *';
        rLabel.textContent = '助攻 / 造点球员';
        rWrap.classList.remove('hidden');
      } else if (t === 'penalty_miss') {
        pLabel.textContent = '失点球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'own_goal') {
        pLabel.textContent = '乌龙球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'yellow_card' || t === 'second_yellow_red' || t === 'red_card') {
        pLabel.textContent = '领牌球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'substitution') {
        pLabel.textContent = '换上球员 *';
        rLabel.textContent = '换下球员';
        rWrap.classList.remove('hidden');
      }
    }

    function renderTimelineMount(curMatch) {
      const mount = document.getElementById('evTimelineMount');
      const badge = document.getElementById('evCountBadge');
      const events = Array.isArray(curMatch.events) ? curMatch.events : [];
      if (badge) badge.textContent = `${events.length} 条`;
      if (!mount) return;

      if (!events.length) {
        mount.innerHTML = '<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:20px;">暂无赛况记录</div>';
        return;
      }

      const groups = groupAdminTimelineEventsByTime(events, curMatch.home_team_id);
      const renderAdminSideStack = (list, isHomeSide) => {
        if (!list.length) return '';
        const buckets = groupAdminSideEventsByPlayer(list);
        return `<div class="timeline-side-stack">${buckets
          .map((bucket) => `<div class="timeline-bubble is-icon-right">${renderAdminMergedBucketHtml(bucket, isHomeSide)}</div>`)
          .join('')}</div>`;
      };

      mount.innerHTML = `
        <div class="timeline-team-legend">
          <div class="timeline-legend-home team-name-text">${escapeHtml(curMatch.home_team_name || '主队')}</div>
          <div style="text-align:center;color:var(--text-muted);font-size:11.5px;">时间</div>
          <div class="timeline-legend-away team-name-text">${escapeHtml(curMatch.away_team_name || '客队')}</div>
        </div>
        <div class="match-timeline">
          ${groups
            .map(
              (grp) => `
                <div class="timeline-row">
                  <div class="timeline-side timeline-side-home">${renderAdminSideStack(grp.home, true)}</div>
                  <div class="timeline-axis"><span class="timeline-min-pill${grp.is_halftime ? ' is-halftime' : ''}">${escapeHtml(grp.minute_label)}</span></div>
                  <div class="timeline-side timeline-side-away">${renderAdminSideStack(grp.away, false)}</div>
                </div>
              `
            )
            .join('')}
        </div>
      `;

      mount.querySelectorAll('[data-del-ev]').forEach((b) => {
        b.addEventListener('click', async () => {
          const eid = b.getAttribute('data-del-ev');
          try {
            await apiFetch(`/api/admin/match-events/${eid}`, { method: 'DELETE' });
            dirty = true;
            showToast('已删除事件', 'success', 1800);
            await refreshTimelineOnly();
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      });
    }

    async function refreshTimelineOnly() {
      const compNext = await apiFetch(`/api/admin/archives/${archiveId}/competition`);
      const updated = (compNext.matches || []).find((m) => m.id === matchId);
      if (updated) {
        match = updated;
        renderTimelineMount(match);
      }
    }

    refreshPlayerSelects();
    refreshLabelsByType();
    renderTimelineMount(match);

    teamSel.addEventListener('change', refreshPlayerSelects);
    typeSel.addEventListener('change', refreshLabelsByType);

    document.getElementById('evSubmitBtn').addEventListener('click', async () => {
      const isHt = halfTimeChk.checked;
      const payload = {
        team_id: Number(teamSel.value),
        event_type: typeSel.value,
        is_halftime: isHt,
        minute: isHt ? 0 : Number(minInp.value || 0),
        extra_minute: isHt ? 0 : Number(extraInp.value || 0),
        player_id: Number(pSel.value || 0),
        related_player_id: !rWrap.classList.contains('hidden') && rSel.value ? Number(rSel.value) : null,
        note: document.getElementById('evNote').value.trim(),
      };
      if (!payload.player_id) return showToast('请选择关联球员', 'warning');
      try {
        await apiFetch(`/api/admin/matches/${matchId}/events`, { method: 'POST', body: payload });
        dirty = true;
        showToast('赛况已记录', 'success', 1800);
        await refreshTimelineOnly();
      } catch (err) {
        showToast(err.message || '添加失败', 'error');
      }
    });

    document.getElementById('evDoneBtn').addEventListener('click', ctx.closeModal);
  }

  global.AdminFootball = {
    init,
    fetchPublishers,
    buildPublisherOptionsHtml,
    bindInlineAddPublisher,
    openPublishersModal,
    renderTeamsPanel,
    renderPlayersPanel,
    renderRefereesPanel,
    renderArchiveCompetitionPanel,
  };
})(window);
