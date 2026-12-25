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

  function getEventIcon(type) {
    if (type === 'goal') return '⚽';
    if (type === 'penalty_goal') return '🎯';
    if (type === 'own_goal') return '🥅';
    if (type === 'penalty_miss') return '❌';
    if (type === 'yellow_card') return '🟨';
    if (type === 'red_card') return '🟥';
    if (type === 'substitution') return '🔄';
    return '•';
  }

  function formatAdminEventText(ev) {
    const pNum = ev.player_jersey
      ? `<span style="color:var(--xjtu-blue);font-weight:800;margin-right:3px;">#${escapeHtml(ev.player_jersey)}</span>`
      : '';
    const rNum = ev.related_player_jersey
      ? `<span style="color:var(--xjtu-blue);font-weight:700;margin-right:2px;">#${escapeHtml(ev.related_player_jersey)}</span>`
      : '';
    const p = `${pNum}<strong>${escapeHtml(ev.player_name || '球员')}</strong>`;
    const r = ev.related_player_name ? `${rNum}<span>${escapeHtml(ev.related_player_name)}</span>` : '';
    let detail = '';
    if (ev.event_type === 'goal') {
      detail = `${p} 进球${r ? ` <span style="color:var(--text-muted);font-size:12px;">（助攻：${r}）</span>` : ''}`;
    } else if (ev.event_type === 'penalty_goal') {
      detail = `${p} 点球破门${r ? ` <span style="color:var(--text-muted);font-size:12px;">（造点：${r}）</span>` : ''}`;
    } else if (ev.event_type === 'penalty_miss') {
      detail = `${p} 失点球`;
    } else if (ev.event_type === 'own_goal') {
      detail = `${p} 乌龙球`;
    } else if (ev.event_type === 'yellow_card') {
      detail = `${p} 黄牌`;
    } else if (ev.event_type === 'red_card') {
      detail = `${p} 红牌`;
    } else if (ev.event_type === 'substitution') {
      detail = `上 ${p}${r ? ` <span style="color:var(--text-muted);font-size:12px;">/ 下 ${r}</span>` : ''}`;
    } else {
      detail = `${p} ${escapeHtml(ev.event_label || ev.event_type)}`;
    }
    if (ev.note) {
      detail += ` <span style="font-size:12px;color:var(--text-muted);">· ${escapeHtml(ev.note)}</span>`;
    }
    return detail;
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

  function bindInlineAddPublisher(selectId, btnId) {
    const btn = document.getElementById(btnId);
    const sel = document.getElementById(selectId);
    if (!btn || !sel) return;
    btn.addEventListener('click', async () => {
      const raw = window.prompt('请输入新发布人名称（如：宣传部 / 竞赛部 / 某同学）：');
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
        showToast(`已新增并选中发布人「${name}」`, 'success');
      } catch (err) {
        showToast(err.message || '新增失败', 'error');
      }
    });
  }

  async function openPublishersModal() {
    async function renderModalInner() {
      const list = await fetchPublishers();
      ctx.openModal({
        title: '发布人管理（新闻动态 / 通知公告共用）',
        size: 'sm',
        bodyHtml: `
          <div style="display:flex;gap:8px;margin-bottom:14px;">
            <input type="text" class="form-input" id="newPubNameInput" placeholder="输入新发布人名称..." maxlength="50">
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
                : '<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:16px;">暂无发布人</div>'
            }
          </div>
        `,
        footerHtml: '<button type="button" class="btn btn-outline" id="closePubModalBtn">关闭</button>',
      });

      document.getElementById('closePubModalBtn').addEventListener('click', ctx.closeModal);
      const doAdd = async () => {
        const inp = document.getElementById('newPubNameInput');
        const name = inp.value.trim();
        if (!name) return showToast('请输入发布人名称', 'warning');
        try {
          await apiFetch('/api/admin/publishers', { method: 'POST', body: { name } });
          showToast('发布人已添加', 'success');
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
          const next = window.prompt('修改发布人名称：', oldName);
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
          if (!window.confirm('确定删除该发布人选项吗？（不会影响已发布文章的署名）')) return;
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

  /* ==================== 2. 球队管理（书院足球队 / 老乡杯足球队） ==================== */
  async function renderTeamsPanel(category = '全部', q = '') {
    const params = new URLSearchParams();
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/teams${query}`);
    const items = Array.isArray(data.items) ? data.items : [];

    ctx.adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">球队列表（${items.length}）</h2>
            <select class="form-select" id="adminTeamCatFilter" style="width:150px;">
              <option value="全部" ${category === '全部' ? 'selected' : ''}>全部类别</option>
              <option value="书院足球队" ${category === '书院足球队' ? 'selected' : ''}>书院足球队</option>
              <option value="老乡杯足球队" ${category === '老乡杯足球队' ? 'selected' : ''}>老乡杯足球队</option>
            </select>
            <input type="search" class="form-input" id="adminTeamSearch" value="${escapeHtml(q)}" placeholder="搜索队名或队长..." style="width:200px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminTeamSearchBtn">筛选</button>
          </div>
          <button type="button" class="btn btn-primary" id="addTeamBtn">+ 新增球队</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>队徽</th>
                <th>球队名称</th>
                <th>大类</th>
                <th>荣誉数</th>
                <th>完赛战绩</th>
                <th>进/失球</th>
                <th>球员数</th>
                <th>操作</th>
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
                        <td>
                          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="队徽" style="width:42px;height:42px;object-fit:contain;border-radius:6px;border:1px solid var(--border-color);background:#fff;padding:2px;">
                        </td>
                        <td>
                          <strong>${escapeHtml(t.name)}</strong>
                          ${t.captain_name ? `<div style="font-size:12px;color:var(--text-muted);">队长：${escapeHtml(t.captain_name)}</div>` : ''}
                        </td>
                        <td><span class="badge ${t.category === '书院足球队' ? 'badge-blue' : 'badge-green'}">${escapeHtml(t.category)}</span></td>
                        <td><span class="badge badge-gold">🏆 ${st.honors_count || 0}</span></td>
                        <td style="white-space:nowrap;">${st.wins || 0}胜 ${st.draws || 0}平 ${st.losses || 0}负</td>
                        <td style="white-space:nowrap;">${st.goals_for || 0} / ${st.goals_against || 0}</td>
                        <td>${st.players_count || 0} 人</td>
                        <td>
                          <div class="table-actions">
                            <button type="button" class="btn btn-outline btn-sm" data-edit-team="${t.id}">编辑</button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-del-team="${t.id}">删除</button>
                          </div>
                        </td>
                      </tr>
                    `;
                      })
                      .join('')
                  : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px;">暂无注册球队，点击右上角「+ 注册新球队」添加</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reload = () =>
      renderTeamsPanel(
        document.getElementById('adminTeamCatFilter').value,
        document.getElementById('adminTeamSearch').value.trim()
      );

    document.getElementById('addTeamBtn').addEventListener('click', () => openTeamModal(null, reload));
    document.getElementById('adminTeamCatFilter').addEventListener('change', reload);
    document.getElementById('adminTeamSearchBtn').addEventListener('click', reload);
    document.getElementById('adminTeamSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reload();
    });

    ctx.adminContent.querySelectorAll('[data-edit-team]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = Number(b.getAttribute('data-edit-team'));
        const found = items.find((t) => t.id === id);
        if (found) openTeamModal(found, reload);
      });
    });

    ctx.adminContent.querySelectorAll('[data-del-team]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-team');
        if (!window.confirm('确定删除该球队吗？（该队关联的赛程记录也会同步移除）')) return;
        try {
          await apiFetch(`/api/admin/teams/${id}`, { method: 'DELETE' });
          showToast('球队已删除', 'success');
          reload();
        } catch (err) {
          showToast(err.message || '删除失败', 'error');
        }
      });
    });
  }

  function openTeamModal(existing, onSaved) {
    const isEdit = Boolean(existing);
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
              <option value="书院足球队" ${!existing || existing.category === '书院足球队' ? 'selected' : ''}>书院足球队</option>
              <option value="老乡杯足球队" ${existing && existing.category === '老乡杯足球队' ? 'selected' : ''}>老乡杯足球队</option>
            </select>
          </div>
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
            <label class="form-label" style="margin:0;">额外荣誉明细（赛事冠亚季军已自动关联）</label>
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
        const res = await uploadImageWithCompress(f, 512);
        document.getElementById('tmLogoUrl').value = res.url;
        document.getElementById('tmLogoPrev').src = res.url;
        showToast('队徽上传成功', 'success');
      } catch (err) {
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
          <button type="button" class="btn btn-primary" id="addPlayerBtn">+ 新增球员</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>照片</th>
                <th>姓名 / 位置</th>
                <th>生涯状态</th>
                <th>学号 / 班级</th>
                <th>所属球队</th>
                <th>进球 / 助攻</th>
                <th>荣誉数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                items.length
                  ? items
                      .map((p) => {
                        const st = p.stats || {};
                        const isRetired = p.career_status === '退役';
                        return `
                      <tr>
                        <td>
                          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="照片" style="width:38px;height:46px;object-fit:cover;border-radius:6px;border:1px solid var(--border-color);">
                        </td>
                        <td>
                          <strong>${escapeHtml(p.name)}</strong>
                          ${p.jersey_number ? `<span class="badge badge-blue" style="margin-left:4px;">#${escapeHtml(p.jersey_number)}</span>` : ''}
                          ${p.position ? `<div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.position)}</div>` : ''}
                        </td>
                        <td><span class="badge ${isRetired ? 'badge-gray' : 'badge-green'}">${escapeHtml(p.career_status || '现役')}</span></td>
                        <td>
                          <div>${escapeHtml(p.student_id || '—')}</div>
                          <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(p.class_name || '')}</div>
                        </td>
                        <td>
                          <div style="display:flex;gap:4px;flex-wrap:wrap;">
                            ${p.college_team_name ? `<span class="badge badge-blue">${escapeHtml(p.college_team_name)}</span>` : ''}
                            ${p.hometown_team_name ? `<span class="badge badge-green">${escapeHtml(p.hometown_team_name)}</span>` : ''}
                            ${!p.college_team_name && !p.hometown_team_name ? '<span style="color:var(--text-muted);">未绑定</span>' : ''}
                          </div>
                        </td>
                        <td style="white-space:nowrap;"><strong>${st.goals || 0}</strong> 球 / <strong>${st.assists || 0}</strong> 助</td>
                        <td><span class="badge badge-gold">🏆 ${st.honors_count || 0}</span></td>
                        <td>
                          <div class="table-actions">
                            <button type="button" class="btn btn-outline btn-sm" data-edit-player="${p.id}">编辑</button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-del-player="${p.id}">删除</button>
                          </div>
                        </td>
                      </tr>
                    `;
                      })
                      .join('')
                  : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px;">暂无球员，点击右上角「+ 新增球员」添加</td></tr>'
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
    const honors = existing && Array.isArray(existing.honors_list) ? existing.honors_list.map((h) => ({ ...h })) : [];
    const collegeTeams = teams.filter((t) => t.category === '书院足球队');
    const hometownTeams = teams.filter((t) => t.category === '老乡杯足球队');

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
            <label class="form-label" for="plCareerStatus">生涯状态</label>
            <select class="form-select" id="plCareerStatus">
              <option value="现役" ${!existing || existing.career_status !== '退役' ? 'selected' : ''}>现役</option>
              <option value="退役" ${existing && existing.career_status === '退役' ? 'selected' : ''}>退役</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="plStudentId">学号</label>
            <input type="text" class="form-input" id="plStudentId" value="${escapeHtml(existing ? existing.student_id : '')}" placeholder="如：2213410001">
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="plClass">所属班级</label>
            <input type="text" class="form-input" id="plClass" value="${escapeHtml(existing ? existing.class_name : '')}" placeholder="如：计试2201">
          </div>
          <div class="form-group">
            <label class="form-label" for="plPosition">场上位置</label>
            <input type="text" class="form-input" id="plPosition" value="${escapeHtml(existing ? existing.position : '')}" placeholder="如：前锋 / 中场 / 后卫 / 门将">
          </div>
          <div class="form-group">
            <label class="form-label" for="plJersey">球衣号码</label>
            <input type="text" class="form-input" id="plJersey" value="${escapeHtml(existing ? existing.jersey_number : '')}" placeholder="如：10">
          </div>
        </div>

        <div class="form-row-2">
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
            <label class="form-label" for="plHometownTeam">所属老乡杯足球队</label>
            <select class="form-select" id="plHometownTeam">
              <option value="">暂不绑定</option>
              ${hometownTeams
                .map(
                  (t) =>
                    `<option value="${t.id}" ${existing && existing.hometown_team_id === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="plBaseGoals">基础进球数 <span style="font-weight:400;color:var(--text-muted);">（赛中自动叠加）</span></label>
            <input type="number" min="0" class="form-input" id="plBaseGoals" value="${existing ? Number(existing.base_goals || 0) : 0}">
          </div>
          <div class="form-group">
            <label class="form-label" for="plBaseAssists">基础助攻数</label>
            <input type="number" min="0" class="form-input" id="plBaseAssists" value="${existing ? Number(existing.base_assists || 0) : 0}">
          </div>
          <div class="form-group">
            <label class="form-label" for="plBaseHonors">额外基础荣誉数</label>
            <input type="number" min="0" class="form-input" id="plBaseHonors" value="${existing ? Number(existing.base_honors || 0) : 0}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="plBio">球员简介</label>
          <textarea class="form-textarea" id="plBio" style="min-height:60px;" placeholder="可选">${escapeHtml(existing ? existing.bio : '')}</textarea>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <label class="form-label" style="margin:0;">额外荣誉明细（球队赛事冠亚季军及金靴/FMVP已自动绑定）</label>
            <button type="button" class="btn btn-outline btn-sm" id="plAddHonorBtn">+ 添加荣誉</button>
          </div>
          <div id="plHonorList" style="display:flex;flex-direction:column;gap:8px;"></div>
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
        const res = await uploadImageWithCompress(f, 800);
        document.getElementById('plPhotoUrl').value = res.url;
        document.getElementById('plPhotoPrev').src = res.url;
        showToast('照片上传成功', 'success');
      } catch (err) {
        showToast(err.message || '上传失败', 'error');
      }
    });

    function renderPlayerHonors() {
      const box = document.getElementById('plHonorList');
      if (!honors.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);">暂未添加手动荣誉条目</div>';
        return;
      }
      box.innerHTML = honors
        .map(
          (h, idx) => `
        <div style="display:grid;grid-template-columns:155px minmax(0,1fr) auto;gap:8px;align-items:center;">
          <select class="form-select" data-ph-field="year" data-idx="${idx}">${buildAcademicYearOptions(h.year || '')}</select>
          <input type="text" class="form-input" data-ph-field="title" data-idx="${idx}" value="${escapeHtml(h.title || '')}" placeholder="荣誉名称">
          <button type="button" class="btn btn-danger-outline btn-sm" data-ph-del="${idx}">删除</button>
        </div>
      `
        )
        .join('');
      box.querySelectorAll('[data-ph-field]').forEach((el) => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          honors[Number(el.getAttribute('data-idx'))][el.getAttribute('data-ph-field')] = el.value;
        });
      });
      box.querySelectorAll('[data-ph-del]').forEach((b) => {
        b.addEventListener('click', () => {
          honors.splice(Number(b.getAttribute('data-ph-del')), 1);
          renderPlayerHonors();
        });
      });
    }
    renderPlayerHonors();

    document.getElementById('plAddHonorBtn').addEventListener('click', () => {
      honors.push({ year: '', title: '' });
      renderPlayerHonors();
    });

    document.getElementById('plCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('plSaveBtn').addEventListener('click', async () => {
      const payload = {
        name: document.getElementById('plName').value.trim(),
        career_status: document.getElementById('plCareerStatus').value,
        student_id: document.getElementById('plStudentId').value.trim(),
        class_name: document.getElementById('plClass').value.trim(),
        photo_url: document.getElementById('plPhotoUrl').value.trim(),
        position: document.getElementById('plPosition').value.trim(),
        jersey_number: document.getElementById('plJersey').value.trim(),
        college_team_id: document.getElementById('plCollegeTeam').value || null,
        hometown_team_id: document.getElementById('plHometownTeam').value || null,
        base_goals: Number(document.getElementById('plBaseGoals').value || 0),
        base_assists: Number(document.getElementById('plBaseAssists').value || 0),
        base_honors: Number(document.getElementById('plBaseHonors').value || 0),
        bio: document.getElementById('plBio').value.trim(),
        honors_list: honors,
      };
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/players/${existing.id}`, { method: 'PUT', body: payload });
          showToast('球员已更新', 'success');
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

  /* ==================== 4. 赛事竞赛数据中心（参赛名单 / 赛程赛果 / 赛中事件） ==================== */
  async function renderArchiveCompetitionPanel(archiveId, activeSub = 'matches', expandedTeamIds = new Set()) {
    const [compData, teamsRes, playersRes] = await Promise.all([
      apiFetch(`/api/admin/archives/${archiveId}/competition`),
      apiFetch('/api/admin/teams'),
      apiFetch('/api/admin/players'),
    ]);

    const archive = compData.archive;
    const enrolledTeams = Array.isArray(compData.teams) ? compData.teams : [];
    const matches = Array.isArray(compData.matches) ? compData.matches : [];
    const allTeams = Array.isArray(teamsRes.items) ? teamsRes.items : [];
    const allPlayers = Array.isArray(playersRes.items) ? playersRes.items : [];

    const reload = (nextSub = activeSub) => renderArchiveCompetitionPanel(archiveId, nextSub, expandedTeamIds);

    let subBodyHtml = '';
    if (activeSub === 'matches') {
      subBodyHtml = `
        <div class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">赛程与赛果（共 ${matches.length} 场）</h2>
            <button type="button" class="btn btn-primary btn-sm" id="addMatchBtn">+ 新增比赛</button>
          </div>
          <div class="table-responsive">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>阶段 / 轮次 / 时间</th>
                  <th>主队 vs 客队</th>
                  <th>状态与比分</th>
                  <th>赛中事件</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${
                  matches.length
                    ? matches
                        .map((m) => {
                          const isComp = m.status === 'completed';
                          const hasPen =
                            isComp &&
                            m.home_penalty_score !== null &&
                            m.away_penalty_score !== null;
                          return `
                        <tr>
                          <td>
                            <div style="display:flex;gap:4px;flex-wrap:wrap;">
                              ${m.stage ? `<span class="badge badge-gray">${escapeHtml(m.stage)}</span>` : ''}
                              ${m.round_name ? `<span class="badge badge-blue">${escapeHtml(m.round_name)}</span>` : ''}
                            </div>
                            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">${escapeHtml(m.match_time || '待定')}</div>
                            ${m.venue ? `<div style="font-size:12px;color:var(--text-muted);">${escapeHtml(m.venue)}</div>` : ''}
                          </td>
                          <td>
                            <strong>${escapeHtml(m.home_team_name)}</strong>
                            <span style="color:var(--text-muted);margin:0 6px;">vs</span>
                            <strong>${escapeHtml(m.away_team_name)}</strong>
                          </td>
                          <td style="white-space:nowrap;">
                            ${
                              isComp
                                ? `<span class="badge badge-green" style="margin-right:6px;">已完赛</span><strong style="font-size:16px;color:var(--xjtu-blue-dark);">${m.home_score ?? 0} : ${m.away_score ?? 0}</strong>${hasPen ? `<div style="font-size:11.5px;color:var(--text-muted);">点球 ${m.home_penalty_score}:${m.away_penalty_score}</div>` : ''}`
                                : '<span class="badge badge-gray">未开始</span>'
                            }
                          </td>
                          <td>
                            ${
                              isComp
                                ? `<button type="button" class="btn btn-green btn-sm" data-match-events="${m.id}">赛中事件（${(m.events || []).length}）</button>`
                                : '<span style="font-size:12px;color:var(--text-muted);">完赛后可录入</span>'
                            }
                          </td>
                          <td>
                            <div class="table-actions">
                              <button type="button" class="btn btn-outline btn-sm" data-edit-match="${m.id}">编辑</button>
                              <button type="button" class="btn btn-danger-outline btn-sm" data-del-match="${m.id}">删除</button>
                            </div>
                          </td>
                        </tr>
                      `;
                        })
                        .join('')
                    : '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:32px;">暂未添加比赛赛程，点击右上角「+ 新增比赛」开始编排</td></tr>'
                }
              </tbody>
            </table>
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
                        (p) => !inRosterIds.has(p.id) && (p.college_team_id === t.team_id || p.hometown_team_id === t.team_id)
                      );
                      const activeOwn = teamOwn.filter((p) => p.career_status !== '退役');
                      const retiredOwn = teamOwn.filter((p) => p.career_status === '退役');
                      return `
                    <div class="admin-accordion ${isOpen ? 'is-open' : ''}" data-roster-acc="${t.team_id}">
                      <div class="admin-accordion-head" data-roster-toggle="${t.team_id}">
                        <div class="admin-accordion-title-area">
                          <span class="admin-accordion-chevron">▸</span>
                          <img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="队徽" style="width:28px;height:28px;object-fit:contain;border-radius:5px;background:#fff;border:1px solid var(--border-color);">
                          <strong style="font-size:15px;color:var(--xjtu-blue);">${escapeHtml(t.name)}</strong>
                          ${
                            t.group_name
                              ? `<span class="badge badge-blue">${escapeHtml(t.group_name)}</span>`
                              : '<span class="badge badge-gray">未分组</span>'
                          }
                          <span class="accordion-meta-count">官员 ${officials.length} 人 · 球员 ${t.players.length} 人</span>
                        </div>
                        <div class="admin-accordion-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-team-group="${t.team_id}" style="padding:4px 9px;">更改分组</button>
                          <button type="button" class="btn btn-outline btn-sm" data-add-official="${t.team_id}" style="padding:4px 9px;">+ 添加球队官员</button>
                          <button type="button" class="btn btn-green btn-sm" data-batch-add-players="${t.team_id}" style="padding:4px 9px;">+ 一键批量添加球员</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-rm-enrolled="${t.team_id}" style="padding:4px 8px;">移除</button>
                        </div>
                      </div>
                      <div class="admin-accordion-body">
                        <div style="margin-bottom:16px;padding:12px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
                            <strong style="font-size:13.5px;color:var(--xjtu-blue-dark);">球队官员（教练 / 领队 · ${officials.length} 人）</strong>
                            <button type="button" class="btn btn-outline btn-sm" data-add-official-inner="${t.team_id}" style="padding:3px 9px;font-size:12.5px;">+ 添加教练/领队</button>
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
                                        <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
                                          ${[o.student_id ? `学号 ${o.student_id}` : '', o.class_name].filter(Boolean).map(escapeHtml).join(' · ') || '未填学号/班级'}
                                        </div>
                                        <div style="font-size:11.5px;color:var(--text-secondary);margin-top:1px;">
                                          联系：${escapeHtml(o.contact || '未填写')}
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
                              : '<div style="font-size:12.5px;color:var(--text-muted);">暂未添加教练或领队，点击右上角「+ 添加教练/领队」录入照片、学号、班级及联系方式（导出秩序册时自动展示）。</div>'
                          }
                        </div>

                        <div style="font-size:13.5px;font-weight:700;color:var(--xjtu-blue-dark);margin-bottom:8px;">参赛球员名单（${t.players.length} 人）</div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
                          <select class="form-select" data-add-rp-select="${t.team_id}" style="width:240px;">
                            <option value="">单选本队球员加入名单...</option>
                            ${activeOwn
                              .map(
                                (p) =>
                                  `<option value="${p.id}">[现役] ${escapeHtml(p.name)}${p.jersey_number ? ` #${escapeHtml(p.jersey_number)}` : ''}${p.class_name ? ` (${escapeHtml(p.class_name)})` : ''}</option>`
                              )
                              .join('')}
                            ${retiredOwn
                              .map(
                                (p) =>
                                  `<option value="${p.id}">[退役] ${escapeHtml(p.name)}${p.jersey_number ? ` #${escapeHtml(p.jersey_number)}` : ''}</option>`
                              )
                              .join('')}
                          </select>
                          <input type="text" class="form-input" data-add-rp-num="${t.team_id}" placeholder="本届号码（可选）" style="width:120px;">
                          <input type="text" class="form-input" data-add-rp-pos="${t.team_id}" placeholder="位置（可选）" style="width:110px;">
                          <button type="button" class="btn btn-primary btn-sm" data-add-rp-btn="${t.team_id}">+ 加入</button>
                        </div>

                        ${
                          t.players.length
                            ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;">
                                ${t.players
                                  .map(
                                    (rp) => `
                                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#fafcff;">
                                    <div style="min-width:0;">
                                      <div style="font-weight:700;font-size:13.5px;">${rp.jersey_number ? `#${escapeHtml(rp.jersey_number)} ` : ''}${escapeHtml(rp.player_name)}</div>
                                      <div style="font-size:11.5px;color:var(--text-muted);">${[rp.position, rp.class_name].filter(Boolean).map(escapeHtml).join(' · ') || '参赛球员'}</div>
                                    </div>
                                    <button type="button" class="btn btn-danger-outline btn-sm" data-del-roster="${rp.id}" style="padding:2px 7px;font-size:12px;">移出</button>
                                  </div>
                                `
                                  )
                                  .join('')}
                              </div>`
                            : '<div style="font-size:13px;color:var(--text-muted);">暂未添加球员，点击卡片右上角「+ 一键批量添加球员」即可弹窗多选现役球员。</div>'
                        }
                      </div>
                    </div>
                  `;
                    })
                    .join('')
                : '<div class="empty-state"><div class="empty-state-title">暂未添加参赛球队</div><p style="margin:0;font-size:13px;">先在「球队管理」添加球队，再点击右上角「+ 批量添加参赛球队」加入本届赛事</p></div>'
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
          <button type="button" class="btn ${activeSub === 'matches' ? 'btn-primary' : 'btn-outline'} btn-sm" id="compTabMatchesBtn">赛程与赛果（${matches.length}）</button>
          <button type="button" class="btn ${activeSub === 'rosters' ? 'btn-primary' : 'btn-outline'} btn-sm" id="compTabRostersBtn">参赛球队与名单（${enrolledTeams.length}）</button>
        </div>
      </div>

      ${subBodyHtml}
    `;

    document.getElementById('backToArchivesBtn').addEventListener('click', () => ctx.switchTab('archives'));
    document.getElementById('compTabMatchesBtn').addEventListener('click', () => reload('matches'));
    document.getElementById('compTabRostersBtn').addEventListener('click', () => reload('rosters'));

    if (activeSub === 'matches') {
      document.getElementById('addMatchBtn').addEventListener('click', () =>
        openMatchModal(archiveId, null, allTeams, enrolledTeams, () => reload('matches'))
      );

      ctx.adminContent.querySelectorAll('[data-edit-match]').forEach((b) => {
        b.addEventListener('click', () => {
          const mid = Number(b.getAttribute('data-edit-match'));
          const found = matches.find((m) => m.id === mid);
          if (found) openMatchModal(archiveId, found, allTeams, enrolledTeams, () => reload('matches'));
        });
      });

      ctx.adminContent.querySelectorAll('[data-del-match]').forEach((b) => {
        b.addEventListener('click', async () => {
          const mid = b.getAttribute('data-del-match');
          if (!window.confirm('确定删除这场比赛及其全部赛中事件吗？')) return;
          try {
            await apiFetch(`/api/admin/matches/${mid}`, { method: 'DELETE' });
            showToast('比赛已删除', 'success');
            reload('matches');
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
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

      ctx.adminContent.querySelectorAll('[data-add-official]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          handleOpenAddOfficial(Number(b.getAttribute('data-add-official')));
        });
      });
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
          const posInp = ctx.adminContent.querySelector(`[data-add-rp-pos="${tid}"]`);
          const pid = Number(sel && sel.value ? sel.value : 0);
          if (!pid) return showToast('请先选择球员', 'warning');
          try {
            await apiFetch(`/api/admin/archives/${archiveId}/rosters`, {
              method: 'POST',
              body: {
                team_id: tid,
                player_id: pid,
                jersey_number: numInp ? numInp.value.trim() : '',
                position: posInp ? posInp.value.trim() : '',
              },
            });
            showToast('已加入名单', 'success');
            reload('rosters');
          } catch (err) {
            showToast(err.message || '添加失败', 'error');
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

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="offStudentId">学号</label>
            <input type="text" class="form-input" id="offStudentId" value="${escapeHtml(existing ? existing.student_id : '')}" placeholder="如：2213410001">
          </div>
          <div class="form-group">
            <label class="form-label" for="offClass">班级</label>
            <input type="text" class="form-input" id="offClass" value="${escapeHtml(existing ? existing.class_name : '')}" placeholder="如：计试2201">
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
        const res = await uploadImageWithCompress(f, 800);
        document.getElementById('offPhotoUrl').value = res.url;
        document.getElementById('offPhotoPrev').src = res.url;
        showToast('照片上传成功', 'success');
      } catch (err) {
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.getElementById('offCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('offSaveBtn').addEventListener('click', async () => {
      const payload = {
        team_id: teamObj.team_id,
        role: document.getElementById('offRole').value,
        name: document.getElementById('offName').value.trim(),
        student_id: document.getElementById('offStudentId').value.trim(),
        class_name: document.getElementById('offClass').value.trim(),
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
          <label class="form-label" for="editTeamGroupInput">小组名称（用于小组赛积分榜）</label>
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
    const teamAll = allPlayers.filter((p) => p.college_team_id === tid || p.hometown_team_id === tid);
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
        ${
          retiredHiddenCount > 0
            ? `<div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">已自动过滤 ${retiredHiddenCount} 名「退役」状态球员（仅展示现役球员）。</div>`
            : ''
        }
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
          '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;font-size:13.5px;">暂无可添加的现役本队球员（已全部加入或尚未在「球员管理」绑定所属球队）</div>';
        return;
      }

      box.innerHTML = filtered
        .map(
          (p) => `
        <label style="display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid ${selectedSet.has(p.id) ? 'var(--xjtu-blue)' : 'var(--border-color)'};border-radius:var(--radius-sm);background:${selectedSet.has(p.id) ? '#eef5fc' : '#fafcff'};cursor:pointer;">
          <input type="checkbox" data-batch-pid="${p.id}" ${selectedSet.has(p.id) ? 'checked' : ''}>
          <img src="${escapeHtml(p.photo_url || '/assets/player-default.svg')}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid var(--border-color);">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:13.5px;color:var(--xjtu-blue-dark);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${p.jersey_number ? `#${escapeHtml(p.jersey_number)} ` : ''}${escapeHtml(p.name)}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${[p.position, p.class_name, p.student_id].filter(Boolean).map(escapeHtml).join(' · ') || '现役队员'}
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

  /* ---------- 新增 / 编辑比赛弹窗（年月日 + 时分选择器 + 比赛阶段） ---------- */
  function openMatchModal(archiveId, existing, allTeams, enrolledTeams, onSaved) {
    const isEdit = Boolean(existing);
    const enrolledIds = new Set(enrolledTeams.map((t) => t.team_id));
    const sortedTeams = [
      ...allTeams.filter((t) => enrolledIds.has(t.id)),
      ...allTeams.filter((t) => !enrolledIds.has(t.id)),
    ];
    const teamOpts = (selectedId) =>
      sortedTeams
        .map(
          (t) =>
            `<option value="${t.id}" ${Number(selectedId) === t.id ? 'selected' : ''}>${enrolledIds.has(t.id) ? '★ ' : ''}${escapeHtml(t.name)}（${escapeHtml(t.category)}）</option>`
        )
        .join('');

    const initCompleted = existing && existing.status === 'completed';
    const rawTime = String(existing ? existing.match_time || '' : '').trim();
    const dateMatch = rawTime.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    const clockMatch = rawTime.match(/(\d{1,2}):(\d{2})/);
    const initDate = dateMatch
      ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`
      : new Date().toISOString().slice(0, 10);
    const initClock = clockMatch ? `${clockMatch[1].padStart(2, '0')}:${clockMatch[2]}` : '';
    const initStage = existing && existing.stage ? existing.stage : '小组赛';

    ctx.openModal({
      title: isEdit ? '编辑比赛赛程 / 赛果' : '新增比赛',
      bodyHtml: `
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="mtStage">比赛阶段</label>
            <select class="form-select" id="mtStage">
              ${['小组赛', '淘汰赛', '联赛', '其他']
                .map((st) => `<option value="${st}" ${initStage === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="mtRound">轮次名称</label>
            <input type="text" class="form-input" id="mtRound" value="${escapeHtml(existing ? existing.round_name : '')}" placeholder="如：第1轮 / 半决赛 / 决赛">
          </div>
          <div class="form-group">
            <label class="form-label" for="mtVenue">场地</label>
            <input type="text" class="form-input" id="mtVenue" value="${escapeHtml(existing ? existing.venue : '')}" placeholder="如：东南田径场">
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="mtDate">比赛日期 *</label>
            <input type="date" class="form-input" id="mtDate" value="${escapeHtml(initDate)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="mtClock">开球时间（可选）</label>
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

        <div class="form-group">
          <label class="form-label" for="mtStatus">比赛状态</label>
          <select class="form-select" id="mtStatus">
            <option value="scheduled" ${!initCompleted ? 'selected' : ''}>未开始（仅赛程）</option>
            <option value="completed" ${initCompleted ? 'selected' : ''}>已完赛（填写比分后可录入赛中事件）</option>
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
              <label class="form-label" for="mtHomePen">主队点球大战（可选）</label>
              <input type="number" min="0" class="form-input" id="mtHomePen" value="${existing && existing.home_penalty_score !== null ? existing.home_penalty_score : ''}" placeholder="无点球大战留空">
            </div>
            <div class="form-group">
              <label class="form-label" for="mtAwayPen">客队点球大战（可选）</label>
              <input type="number" min="0" class="form-input" id="mtAwayPen" value="${existing && existing.away_penalty_score !== null ? existing.away_penalty_score : ''}" placeholder="无点球大战留空">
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

    const statusSel = document.getElementById('mtStatus');
    statusSel.addEventListener('change', () => {
      document.getElementById('mtScoreBox').classList.toggle('hidden', statusSel.value !== 'completed');
    });

    document.getElementById('mtCancelBtn').addEventListener('click', ctx.closeModal);
    document.getElementById('mtSaveBtn').addEventListener('click', async () => {
      const st = statusSel.value;
      const dStr = document.getElementById('mtDate').value.trim();
      const cStr = document.getElementById('mtClock').value.trim();
      const matchTime = dStr ? (cStr ? `${dStr} ${cStr}` : dStr) : cStr;
      const payload = {
        stage: document.getElementById('mtStage').value,
        round_name: document.getElementById('mtRound').value.trim(),
        match_time: matchTime,
        venue: document.getElementById('mtVenue').value.trim(),
        home_team_id: Number(document.getElementById('mtHomeTeam').value || 0),
        away_team_id: Number(document.getElementById('mtAwayTeam').value || 0),
        status: st,
        home_score: st === 'completed' ? document.getElementById('mtHomeScore').value : null,
        away_score: st === 'completed' ? document.getElementById('mtAwayScore').value : null,
        home_penalty_score: st === 'completed' ? document.getElementById('mtHomePen').value : null,
        away_penalty_score: st === 'completed' ? document.getElementById('mtAwayPen').value : null,
        notes: document.getElementById('mtNotes').value.trim(),
      };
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

  /* ---------- 赛中事件录入弹窗（仅显示所选球队球员、无单独助攻、添加后保留填写状态、前后台统一左右时间轴） ---------- */
  async function openMatchEventsModal(archiveId, matchId, allPlayers, onCloseRefresh) {
    let dirty = false;

    const compInit = await apiFetch(`/api/admin/archives/${archiveId}/competition`);
    let match = (compInit.matches || []).find((m) => m.id === matchId);
    if (!match) return;

    const rosterMap = new Map();
    (compInit.teams || []).forEach((t) => {
      rosterMap.set(Number(t.team_id), t.players || []);
    });

    // 严格仅返回所选球队的球员（优先本届名单，其次本队球员，绝不显示其他球队球员）
    function buildStrictTeamPlayerOptions(teamId, emptyLabel) {
      const tid = Number(teamId);
      const roster = rosterMap.get(tid) || [];
      const seen = new Set();
      const opts = [];

      roster.forEach((r) => {
        if (!seen.has(r.player_id)) {
          seen.add(r.player_id);
          opts.push({ id: r.player_id, label: `【本届名单】${r.jersey_number ? `#${r.jersey_number} ` : ''}${r.player_name}` });
        }
      });
      allPlayers.forEach((p) => {
        if ((p.college_team_id === tid || p.hometown_team_id === tid) && !seen.has(p.id)) {
          seen.add(p.id);
          opts.push({ id: p.id, label: `【本队球员】${p.jersey_number ? `#${p.jersey_number} ` : ''}${p.name}` });
        }
      });

      if (!opts.length) {
        return '<option value="">该球队暂无球员，请先在「参赛球队与名单」添加</option>';
      }
      return (
        `<option value="">${escapeHtml(emptyLabel || '请选择球员...')}</option>` +
        opts.map((o) => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join('')
      );
    }

    ctx.openModal({
      title: `赛中事件：${match.home_team_name} ${match.home_score ?? 0}:${match.away_score ?? 0} ${match.away_team_name}`,
      onClose: () => {
        if (dirty && typeof onCloseRefresh === 'function') onCloseRefresh();
      },
      bodyHtml: `
        <div style="padding:14px;background:#f8fbff;border:1px solid #cbdcf5;border-radius:var(--radius-md);margin-bottom:16px;">
          <div style="font-weight:800;font-size:14px;color:var(--xjtu-blue-dark);margin-bottom:10px;">+ 录入赛中事件（添加后保留当前表单状态，连续录入更高效）</div>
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
                <option value="goal">⚽ 进球</option>
                <option value="penalty_goal">🎯 点球破门</option>
                <option value="penalty_miss">❌ 失点球</option>
                <option value="own_goal">🥅 乌龙球</option>
                <option value="yellow_card">🟨 黄牌</option>
                <option value="red_card">🟥 红牌</option>
                <option value="substitution">🔄 换人</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">时间（分钟 + 补时）</label>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="number" min="0" max="180" class="form-input" id="evMin" value="1" style="width:76px;" placeholder="分钟">
                <span style="color:var(--text-muted);">+</span>
                <input type="number" min="0" max="30" class="form-input" id="evExtra" value="0" style="width:64px;" placeholder="补时">
              </div>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="evPlayer" id="evPlayerLabel">进球球员 *</label>
              <select class="form-select" id="evPlayer"></select>
            </div>
            <div class="form-group" id="evRelatedWrap">
              <label class="form-label" for="evRelatedPlayer" id="evRelatedLabel">助攻球员（可选）</label>
              <select class="form-select" id="evRelatedPlayer"></select>
            </div>
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="text" class="form-input" id="evNote" placeholder="备注（可选，如 任意球直接破门）" style="flex:1;min-width:180px;">
            <button type="button" class="btn btn-primary btn-sm" id="evSubmitBtn">+ 添加事件</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <strong style="font-size:14px;color:var(--xjtu-blue-dark);">赛中事件时间轴（与前台展示一致）</strong>
          <span class="badge badge-blue" id="evCountBadge">${(match.events || []).length} 条</span>
        </div>
        <div id="evTimelineMount" style="max-height:340px;overflow-y:auto;border:1px solid var(--border-color);border-radius:var(--radius-md);background:#fafcff;padding:8px;"></div>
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

    function refreshPlayerSelects() {
      const tid = Number(teamSel.value);
      pSel.innerHTML = buildStrictTeamPlayerOptions(tid, '请选择球员...');
      rSel.innerHTML = buildStrictTeamPlayerOptions(tid, '无 / 可选');
    }

    function refreshLabelsByType() {
      const t = typeSel.value;
      if (t === 'goal') {
        pLabel.textContent = '进球球员 *';
        rLabel.textContent = '助攻球员（可选）';
        rWrap.classList.remove('hidden');
      } else if (t === 'penalty_goal') {
        pLabel.textContent = '点球进球球员 *';
        rLabel.textContent = '造点球员（可选）';
        rWrap.classList.remove('hidden');
      } else if (t === 'penalty_miss') {
        pLabel.textContent = '失点球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'own_goal') {
        pLabel.textContent = '乌龙球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'yellow_card' || t === 'red_card') {
        pLabel.textContent = '领牌球员 *';
        rWrap.classList.add('hidden');
      } else if (t === 'substitution') {
        pLabel.textContent = '换上球员 *';
        rLabel.textContent = '被换下球员';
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
        mount.innerHTML = '<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:20px;">暂无赛中事件</div>';
        return;
      }

      mount.innerHTML = `
        <div class="timeline-team-legend">
          <div class="timeline-legend-home">${escapeHtml(curMatch.home_team_name || '主队')}</div>
          <div style="text-align:center;color:var(--text-muted);font-size:11.5px;">时间</div>
          <div class="timeline-legend-away">${escapeHtml(curMatch.away_team_name || '客队')}</div>
        </div>
        <div class="match-timeline">
          ${events
            .map((ev) => {
              const isHome = Number(ev.team_id) === Number(curMatch.home_team_id);
              const delBtn = `<button type="button" class="timeline-del-btn" data-del-ev="${ev.id}" title="删除此事件">&times;</button>`;
              const bubble = `
                <div class="timeline-bubble">
                  ${
                    isHome
                      ? `${delBtn}<span>${formatAdminEventText(ev)}</span><span style="font-size:15px;">${getEventIcon(ev.event_type)}</span>`
                      : `<span style="font-size:15px;">${getEventIcon(ev.event_type)}</span><span>${formatAdminEventText(ev)}</span>${delBtn}`
                  }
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
      const payload = {
        team_id: Number(teamSel.value),
        event_type: typeSel.value,
        minute: Number(document.getElementById('evMin').value || 0),
        extra_minute: Number(document.getElementById('evExtra').value || 0),
        player_id: Number(pSel.value || 0),
        related_player_id: !rWrap.classList.contains('hidden') && rSel.value ? Number(rSel.value) : null,
        note: document.getElementById('evNote').value.trim(),
      };
      if (!payload.player_id) return showToast('请选择关联球员', 'warning');
      try {
        await apiFetch(`/api/admin/matches/${matchId}/events`, { method: 'POST', body: payload });
        dirty = true;
        showToast('赛中事件已记录', 'success', 1800);
        // 仅刷新下方时间轴，保留上方所有已填状态，不复原表单！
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
    renderArchiveCompetitionPanel,
  };
})(window);
