/* =========================================================
   西安交通大学学生足球协会官网 - 管理后台核心控制台
   ========================================================= */
(function () {
  const {
    apiFetch,
    escapeHtml,
    formatDate,
    formatDateTime,
    formatBytes,
    showToast,
    copyText,
    uploadImageWithCompress,
    uploadRawFile,
  } = window.AppApi;

  const DEFAULT_TAB_TITLES = {
    dashboard: '工作台概览',
    news: '新闻动态与轮播',
    notices: '通知公告管理',
    archives: '赛事管理',
    teams: '球队管理',
    players: '球员管理',
    referees: '裁判员管理',
    resources: '资料下载管理',
    settings: '协会与站点设置',
    leadership: '协会领导管理',
    identity: '协会标识管理',
    menu_labels: '页面名称设置',
    users: '管理员账号管理',
    backup: '整站备份与恢复',
    logs: '操作留痕日志',
  };

  const state = {
    user: null,
    activeTab: 'dashboard',
    navLabels: { ...DEFAULT_TAB_TITLES },
    news: [],
    notices: [],
    resources: [],
    archives: [],
    users: [],
    settings: null,
  };

  const loginView = document.getElementById('loginView');
  const adminShell = document.getElementById('adminShell');
  const adminContent = document.getElementById('adminContent');
  const adminPageTitle = document.getElementById('adminPageTitle');
  const pwdWarningBanner = document.getElementById('pwdWarningBanner');
  const sidebarEl = document.getElementById('adminSidebar');
  const sidebarOverlay = document.getElementById('sidebarOverlay');

  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalDialog = document.getElementById('modalDialog');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const modalFooter = document.getElementById('modalFooter');

  function getNewsBadgeClass(cat) {
    if (cat === '协会要闻') return 'badge-cat-yaowen';
    if (cat === '赛事战报') return 'badge-cat-zhanbao';
    if (cat === '绿茵人物') return 'badge-cat-renwu';
    if (cat === '校园交流') return 'badge-cat-jiaoliu';
    return 'badge-cat-other';
  }

  function reorderArray(list, idx, direction, toExtreme = false) {
    if (!Array.isArray(list) || idx < 0 || idx >= list.length) return false;
    if (direction === 'up') {
      if (idx <= 0) return false;
      if (toExtreme) {
        const [item] = list.splice(idx, 1);
        list.unshift(item);
      } else {
        [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
      }
      return true;
    }
    if (direction === 'down') {
      if (idx >= list.length - 1) return false;
      if (toExtreme) {
        const [item] = list.splice(idx, 1);
        list.push(item);
      } else {
        [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
      }
      return true;
    }
    return false;
  }

  function reorderFilteredArray(list, visibleIndices, visiblePos, direction, toExtreme = false) {
    if (!Array.isArray(list) || !Array.isArray(visibleIndices)) return false;
    if (visiblePos < 0 || visiblePos >= visibleIndices.length) return false;
    const globalIdx = visibleIndices[visiblePos];
    if (direction === 'up') {
      if (visiblePos <= 0) return false;
      if (toExtreme) {
        const [item] = list.splice(globalIdx, 1);
        list.unshift(item);
      } else {
        const prevGlobalIdx = visibleIndices[visiblePos - 1];
        [list[prevGlobalIdx], list[globalIdx]] = [list[globalIdx], list[prevGlobalIdx]];
      }
      return true;
    }
    if (direction === 'down') {
      if (visiblePos >= visibleIndices.length - 1) return false;
      if (toExtreme) {
        const [item] = list.splice(globalIdx, 1);
        list.push(item);
      } else {
        const nextGlobalIdx = visibleIndices[visiblePos + 1];
        [list[globalIdx], list[nextGlobalIdx]] = [list[nextGlobalIdx], list[globalIdx]];
      }
      return true;
    }
    return false;
  }

  function applyAdminNavLabels(labels) {
    if (labels && typeof labels === 'object') {
      state.navLabels = { ...DEFAULT_TAB_TITLES, ...labels };
    }
    document.querySelectorAll('.sidebar-item[data-tab]').forEach((el) => {
      const tabKey = el.getAttribute('data-tab');
      if (state.navLabels[tabKey]) {
        el.textContent = state.navLabels[tabKey];
      }
    });
    if (state.activeTab && state.navLabels[state.activeTab]) {
      adminPageTitle.textContent = state.navLabels[state.activeTab];
    }
  }

  /* ==================== 弹窗辅助 ==================== */
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  let currentModalOnClose = null;
  let currentModalClosable = true;

  function openModal({ title, bodyHtml, footerHtml, size = 'normal', onClose = null, closable = true }) {
    currentModalOnClose = typeof onClose === 'function' ? onClose : null;
    currentModalClosable = closable !== false;
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalFooter.innerHTML = footerHtml || '';
    modalDialog.classList.toggle('modal-sm', size === 'sm');
    if (modalCloseBtn) modalCloseBtn.classList.toggle('hidden', !currentModalClosable);
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal(force = false) {
    if (force !== true && !currentModalClosable) return;
    const cb = currentModalOnClose;
    currentModalOnClose = null;
    currentModalClosable = true;
    if (modalCloseBtn) modalCloseBtn.classList.remove('hidden');
    modalBackdrop.classList.add('hidden');
    modalBody.innerHTML = '';
    modalFooter.innerHTML = '';
    if (cb) cb();
  }

  modalCloseBtn.addEventListener('click', () => closeModal(false));
  // 点击弹窗外部空白区域不关闭弹窗，防止误触丢失未保存内容；仅通过 ×、取消或保存按钮关闭

  function closeMobileSidebar() {
    sidebarEl.classList.remove('open');
    sidebarOverlay.classList.remove('open');
  }

  document.getElementById('sidebarToggleBtn').addEventListener('click', () => {
    sidebarEl.classList.toggle('open');
    sidebarOverlay.classList.toggle('open');
  });
  sidebarOverlay.addEventListener('click', closeMobileSidebar);

  /* ==================== 后台品牌会徽实时同步 ==================== */
  function applyAdminLogo(logoUrl) {
    const safeUrl = logoUrl || '/assets/logo-default.svg';
    const loginLogo = document.getElementById('adminLoginLogo');
    const sidebarLogo = document.getElementById('adminSidebarLogo');
    const favicon = document.getElementById('adminFavicon');
    const appleIcon = document.getElementById('adminAppleIcon');
    if (loginLogo) loginLogo.src = safeUrl;
    if (sidebarLogo) sidebarLogo.src = safeUrl;
    if (favicon) favicon.href = safeUrl;
    if (appleIcon) appleIcon.href = safeUrl;
  }

  async function loadAdminBranding() {
    try {
      const data = await apiFetch('/api/public/site');
      if (data && data.settings && data.settings.logo_url) {
        applyAdminLogo(data.settings.logo_url);
      }
    } catch (_) {
      // 忽略静默品牌加载失败
    }
  }

  /* ==================== 认证与初始化 ==================== */
  async function checkSession() {
    loadAdminBranding();
    try {
      const res = await apiFetch('/api/auth/me');
      if (res.authenticated && res.user) {
        if (res.adminNavLabels) applyAdminNavLabels(res.adminNavLabels);
        enterDashboard(res.user);
      } else {
        showLoginView();
      }
    } catch (_) {
      showLoginView();
    }
  }

  function showLoginView() {
    state.user = null;
    adminShell.classList.add('hidden');
    loginView.classList.remove('hidden');
  }

  function getRoleDisplayName(role) {
    if (role === 'superadmin') return '高级管理员';
    if (role === 'match_admin') return '赛务管理员';
    return '中级管理员';
  }

  function updateSidebarUserDisplay() {
    const user = state.user;
    if (!user) return;
    document.getElementById('currentUserName').textContent = user.username;
    const uidEl = document.getElementById('currentUserUid');
    if (uidEl) {
      uidEl.textContent = user.account_uid ? `ID: ${user.account_uid}` : '未绑定唯一 ID';
    }
    document.getElementById('currentUserRole').textContent =
      `${getRoleDisplayName(user.role)}${user.department ? ` · ${user.department}` : ''}`;
  }

  function openBindAccountUidModal() {
    const user = state.user;
    if (!user) return;
    openModal({
      title: '首次登录 · 设置永久唯一 ID',
      size: 'sm',
      closable: false,
      bodyHtml: `
        <div style="padding:10px 12px;margin-bottom:14px;border-radius:var(--radius-sm);background:#fff7ed;border:1px solid #fdba74;color:#9a3412;font-size:13px;line-height:1.6;">
          <strong>重要提示：</strong>唯一 ID 与当前账号 <strong>${escapeHtml(user.username)}</strong> 永久一一绑定，后续更改用户名不会改变唯一 ID 及操作日志归属；<strong>一经填写永久不可更改</strong>，请仔细核对后再提交。
        </div>
        <form id="bindUidForm">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="bindAccountUidInput">您的唯一 ID *</label>
            <input type="text" class="form-input" id="bindAccountUidInput" maxlength="32" autocomplete="off" placeholder="2~32位字母、数字、下划线、短横线或点号" required>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="bindUidLogoutBtn">退出登录</button>
        <button type="button" class="btn btn-primary" id="bindUidSaveBtn">确认永久绑定</button>
      `,
    });

    const inputEl = document.getElementById('bindAccountUidInput');
    const saveBtn = document.getElementById('bindUidSaveBtn');
    const logoutBtn = document.getElementById('bindUidLogoutBtn');
    const formEl = document.getElementById('bindUidForm');

    if (inputEl) inputEl.focus();

    async function submitBindUid() {
      const uid = inputEl.value.trim();
      if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(uid)) {
        showToast('唯一 ID 需为 2~32 位字母、数字、下划线、短横线或点号', 'warning');
        inputEl.focus();
        return;
      }
      if (!window.confirm(`确定将当前账号的唯一 ID 永久绑定为「${uid}」吗？\n\n绑定后永久不可修改，请确认无误。`)) {
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = '正在绑定...';
      try {
        const res = await apiFetch('/api/auth/account-uid', {
          method: 'POST',
          body: { account_uid: uid },
        });
        state.user.account_uid = res.account_uid || uid;
        state.user.needs_account_uid = false;
        updateSidebarUserDisplay();
        closeModal(true);
        showToast(res.message || '唯一 ID 绑定成功', 'success');
        switchTab('dashboard');
      } catch (err) {
        showToast(err.message || '绑定失败', 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = '确认永久绑定';
      }
    }

    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      submitBindUid();
    });
    saveBtn.addEventListener('click', submitBindUid);
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch (_) {
        // 忽略
      }
      closeModal(true);
      showToast('已安全退出登录', 'info');
      showLoginView();
    });
  }

  function enterDashboard(user) {
    state.user = user;
    loginView.classList.add('hidden');
    adminShell.classList.remove('hidden');

    updateSidebarUserDisplay();
    pwdWarningBanner.classList.toggle('hidden', !user.must_change_password);

    const isSuper = user.role === 'superadmin';
    const isGeneralAdmin = user.role === 'superadmin' || user.role === 'admin';
    document.querySelectorAll('.superadmin-only').forEach((el) => {
      el.classList.toggle('hidden', !isSuper);
    });
    document.querySelectorAll('.general-admin-only').forEach((el) => {
      el.classList.toggle('hidden', !isGeneralAdmin);
    });

    if (user.needs_account_uid || !user.account_uid) {
      adminContent.innerHTML =
        '<div style="text-align:center;padding:80px 20px;color:var(--text-muted);">请先完成唯一 ID 绑定后进入管理后台...</div>';
      openBindAccountUidModal();
      return;
    }

    switchTab('dashboard');
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    const btn = document.getElementById('loginSubmitBtn');
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = '正在验证...';

    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      document.getElementById('loginPassword').value = '';
      if (res.adminNavLabels) applyAdminNavLabels(res.adminNavLabels);
      showToast(`欢迎回来，${res.user.username}`, 'success');
      enterDashboard(res.user);
    } catch (err) {
      errEl.textContent = err.message || '登录失败';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = '登录管理后台';
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      // 忽略
    }
    showToast('已安全退出登录', 'info');
    showLoginView();
  });

  /* ==================== 修改个人密码 ==================== */
  function openChangePasswordModal() {
    if (state.user && (state.user.needs_account_uid || !state.user.account_uid)) {
      openBindAccountUidModal();
      return;
    }
    openModal({
      title: '修改登录密码',
      size: 'sm',
      bodyHtml: `
        <form id="changePwdForm">
          <div class="form-group">
            <label class="form-label" for="cpCurrent">当前密码</label>
            <input type="password" class="form-input" id="cpCurrent" required autocomplete="current-password">
          </div>
          <div class="form-group">
            <label class="form-label" for="cpNew">新密码（至少 6 位）</label>
            <input type="password" class="form-input" id="cpNew" required minlength="6" maxlength="64" autocomplete="new-password">
          </div>
          <div class="form-group">
            <label class="form-label" for="cpConfirm">确认新密码</label>
            <input type="password" class="form-input" id="cpConfirm" required minlength="6" maxlength="64" autocomplete="new-password">
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="cpCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="cpSaveBtn">保存新密码</button>
      `,
    });

    document.getElementById('cpCancelBtn').addEventListener('click', closeModal);
    document.getElementById('cpSaveBtn').addEventListener('click', async () => {
      const currentPassword = document.getElementById('cpCurrent').value;
      const newPassword = document.getElementById('cpNew').value;
      const confirmPassword = document.getElementById('cpConfirm').value;

      if (!currentPassword || !newPassword) {
        return showToast('请完整填写密码字段', 'warning');
      }
      if (newPassword !== confirmPassword) {
        return showToast('两次输入的新密码不一致', 'warning');
      }

      try {
        await apiFetch('/api/auth/change-password', {
          method: 'POST',
          body: { currentPassword, newPassword },
        });
        state.user.must_change_password = false;
        pwdWarningBanner.classList.add('hidden');
        closeModal();
        showToast('密码已更新成功', 'success');
      } catch (err) {
        showToast(err.message || '修改失败', 'error');
      }
    });
  }

  document.getElementById('openChangePwdBtn').addEventListener('click', openChangePasswordModal);
  document.getElementById('bannerChangePwdBtn').addEventListener('click', openChangePasswordModal);

  /* ==================== Tab 切换 ==================== */
  document.getElementById('sidebarNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.sidebar-item[data-tab]');
    if (!btn) return;
    closeMobileSidebar();
    switchTab(btn.getAttribute('data-tab'));
  });

  async function switchTab(tab) {
    if (state.user && (state.user.needs_account_uid || !state.user.account_uid)) {
      openBindAccountUidModal();
      return;
    }
    const role = state.user ? state.user.role : '';
    const matchAllowedTabs = new Set(['dashboard', 'archives', 'teams', 'players', 'referees']);
    const superOnlyTabs = new Set(['settings', 'leadership', 'identity', 'menu_labels', 'users', 'backup', 'logs']);
    if (role === 'match_admin' && !matchAllowedTabs.has(tab)) {
      tab = 'archives';
    } else if (role !== 'superadmin' && superOnlyTabs.has(tab)) {
      tab = 'dashboard';
    }

    state.activeTab = tab;
    adminPageTitle.textContent = state.navLabels[tab] || DEFAULT_TAB_TITLES[tab] || '管理后台';
    document.querySelectorAll('.sidebar-item[data-tab]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-tab') === tab);
    });

    adminContent.innerHTML = '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">正在加载数据...</div>';

    try {
      if (tab === 'dashboard') await renderDashboard();
      else if (tab === 'news') await renderNewsPanel('', '全部');
      else if (tab === 'notices') await renderNoticesPanel('', '全部');
      else if (tab === 'resources') await renderResourcesPanel('', '全部');
      else if (tab === 'archives') await renderArchivesPanel('', '全部', '全部');
      else if (tab === 'teams') await window.AdminFootball.renderTeamsPanel('书院足球队', '');
      else if (tab === 'players') await window.AdminFootball.renderPlayersPanel(0, '');
      else if (tab === 'referees') await window.AdminFootball.renderRefereesPanel('', '全部');
      else if (tab === 'settings') await renderSettingsPanel();
      else if (tab === 'leadership') await renderLeadershipPanel();
      else if (tab === 'identity') await renderIdentityPanel();
      else if (tab === 'menu_labels') await renderMenuLabelsPanel();
      else if (tab === 'users') await renderUsersPanel();
      else if (tab === 'backup') await renderBackupPanel();
      else if (tab === 'logs') await renderLogsPanel('全部', '全部', 1);
    } catch (err) {
      if (err.status === 401) {
        showToast('登录已过期，请重新登录', 'warning');
        showLoginView();
        return;
      }
      adminContent.innerHTML = `<div class="panel-card"><div class="panel-body"><p style="color:var(--danger);">${escapeHtml(err.message || '加载失败')}</p></div></div>`;
    }
  }

  /* ==================== 1. 工作台概览 ==================== */
  async function renderDashboard() {
    const data = await apiFetch('/api/admin/dashboard');
    const st = data.stats;
    const isMatchAdmin = state.user && state.user.role === 'match_admin';

    if (isMatchAdmin) {
      adminContent.innerHTML = `
        <div class="stat-cards-grid">
          <div class="stat-card">
            <div class="stat-card-label">赛事数量</div>
            <div class="stat-card-value">${st.totalArchives || 0}</div>
            <div class="stat-card-sub">已录入赛事</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">球队数量</div>
            <div class="stat-card-value">${st.totalTeams || 0}</div>
            <div class="stat-card-sub">书院足球队与老乡杯足球队</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">球员数量</div>
            <div class="stat-card-value">${st.totalPlayers || 0}</div>
            <div class="stat-card-sub">含现役与退役球员</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">比赛场次</div>
            <div class="stat-card-value">${st.totalMatches || 0}</div>
            <div class="stat-card-sub">赛事赛程</div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">快捷操作</h2>
          </div>
          <div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="dashNewArchiveBtn">+ 录入赛事</button>
            <button type="button" class="btn btn-outline" id="dashGoTeamsBtn">前往球队管理</button>
            <button type="button" class="btn btn-outline" id="dashGoPlayersBtn">前往球员管理</button>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">最近操作记录</h2>
          </div>
          <div class="table-responsive">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>操作账号</th>
                  <th>动作</th>
                  <th>内容摘要</th>
                </tr>
              </thead>
              <tbody>
                ${
                  data.recentLogs.length
                    ? data.recentLogs
                        .map(
                          (log) => `
                      <tr>
                        <td style="white-space:nowrap;">${formatDateTime(log.created_at)}</td>
                        <td><strong>${escapeHtml(log.username)}</strong>${log.account_uid ? ` <span class="badge badge-gray" style="font-family:monospace;">${escapeHtml(log.account_uid)}</span>` : ''}</td>
                        <td><span class="badge badge-blue">${escapeHtml(log.action)}</span></td>
                        <td>${escapeHtml(log.target)}</td>
                      </tr>
                    `
                        )
                        .join('')
                    : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">暂无操作记录</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById('dashNewArchiveBtn').addEventListener('click', () => openArchiveModal(null));
      document.getElementById('dashGoTeamsBtn').addEventListener('click', () => switchTab('teams'));
      document.getElementById('dashGoPlayersBtn').addEventListener('click', () => switchTab('players'));
      return;
    }

    adminContent.innerHTML = `
      <div class="stat-cards-grid">
        <div class="stat-card">
          <div class="stat-card-label">新闻动态</div>
          <div class="stat-card-value">${st.publishedNews || 0}</div>
          <div class="stat-card-sub">首页滚动 ${st.carouselNews || 0} · 草稿 ${st.draftNews || 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">通知公告</div>
          <div class="stat-card-value">${st.publishedNotices}</div>
          <div class="stat-card-sub">已发布 · 草稿 ${st.draftNotices}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">赛事 / 球队 / 球员</div>
          <div class="stat-card-value" style="font-size:24px;">${st.totalArchives} / ${st.totalTeams || 0} / ${st.totalPlayers || 0}</div>
          <div class="stat-card-sub">比赛 ${st.totalMatches || 0} 场 · 资料 ${st.totalResources} 份</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">存储占用</div>
          <div class="stat-card-value" style="font-size:22px;">${formatBytes(st.dbSizeBytes + st.uploadsSizeBytes)}</div>
          <div class="stat-card-sub">数据库 ${formatBytes(st.dbSizeBytes)} · 附件 ${formatBytes(st.uploadsSizeBytes)}</div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">快捷发布</h2>
          <span style="font-size:12.5px;color:var(--text-muted);">活跃账号：${st.activeUsers}</span>
        </div>
        <div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="dashNewNewsBtn">+ 发布新闻</button>
          <button type="button" class="btn btn-outline" id="dashNewNoticeBtn">+ 发布公告</button>
          <button type="button" class="btn btn-outline" id="dashNewArchiveBtn">+ 录入赛事</button>
          <button type="button" class="btn btn-green" id="dashNewResourceBtn">+ 上传资料</button>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">最近操作记录</h2>
        </div>
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作账号</th>
                <th>动作</th>
                <th>内容摘要</th>
              </tr>
            </thead>
            <tbody>
              ${
                data.recentLogs.length
                  ? data.recentLogs
                      .map(
                        (log) => `
                    <tr>
                      <td style="white-space:nowrap;">${formatDateTime(log.created_at)}</td>
                      <td><strong>${escapeHtml(log.username)}</strong>${log.account_uid ? ` <span class="badge badge-gray" style="font-family:monospace;">${escapeHtml(log.account_uid)}</span>` : ''}</td>
                      <td><span class="badge badge-blue">${escapeHtml(log.action)}</span></td>
                      <td>${escapeHtml(log.target)}</td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);">暂无操作记录</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('dashNewNewsBtn').addEventListener('click', () => openNewsModal(null));
    document.getElementById('dashNewNoticeBtn').addEventListener('click', () => openNoticeModal(null));
    document.getElementById('dashNewResourceBtn').addEventListener('click', () => openResourceModal(null));
    document.getElementById('dashNewArchiveBtn').addEventListener('click', () => openArchiveModal(null));
  }

  /* ==================== 1.5 新闻动态与首页轮播拖拽管理 ==================== */
  async function renderNewsPanel(q = '', category = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== '全部') params.set('category', category);
    const queryStr = params.toString() ? `?${params.toString()}` : '';

    // 若当前启用了筛选条件，并行获取完整新闻列表，保证上方「首页滚动卡片拖拽排序区」始终完整
    const [filteredData, fullData] = await Promise.all([
      apiFetch(`/api/admin/news${queryStr}`),
      queryStr ? apiFetch('/api/admin/news') : Promise.resolve(null),
    ]);

    state.news = filteredData.items || [];
    const allNews = fullData ? (fullData.items || []) : state.news;
    const defaultCats = ['协会要闻', '赛事战报', '绿茵人物', '校园交流'];
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(filteredData.categories || [])]))];

    let carouselItems = allNews.filter((n) => n.is_carousel && n.is_published);

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">首页新闻滚动（${carouselItems.length}）</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="newsManagePubBtn">作者管理</button>
            <button type="button" class="btn btn-primary" id="addNewsBtn">+ 发布新闻</button>
          </div>
        </div>
        <div class="panel-body">
          <div id="carouselSortMount"></div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">全部新闻（${state.news.length}）</h2>
            <select class="form-select" id="adminNewsCatFilter" style="width:140px;">
              ${allCats
                .map((c) => `<option value="${escapeHtml(c)}" ${c === category ? 'selected' : ''}>${c === '全部' ? '全部分类' : escapeHtml(c)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminNewsSearch" value="${escapeHtml(q)}" placeholder="搜索标题..." style="width:210px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminNewsSearchBtn">筛选</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">封面</th>
                <th>新闻标题</th>
                <th style="text-align:center;">分类</th>
                <th style="text-align:center;">作者</th>
                <th style="text-align:center;">首页滚动</th>
                <th style="text-align:center;">状态</th>
                <th style="text-align:center;">发布日期</th>
                <th style="text-align:center;">浏览</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.news.length
                  ? state.news
                      .map(
                        (item) => `
                    <tr>
                      <td style="text-align:center;">
                        <img src="${escapeHtml(item.cover_image || '/assets/hero-default.svg')}" alt="封面" style="width:68px;height:42px;object-fit:cover;border-radius:4px;border:1px solid var(--border-color);display:inline-block;">
                      </td>
                      <td class="admin-cell-left" style="max-width:260px;">
                        <strong>${escapeHtml(item.title)}</strong>
                      </td>
                      <td style="text-align:center;"><span class="badge ${getNewsBadgeClass(item.category)}">${escapeHtml(item.category)}</span></td>
                      <td style="white-space:nowrap;text-align:center;">${escapeHtml(item.author_name || '西交大足协')}</td>
                      <td style="white-space:nowrap;text-align:center;">
                        ${item.is_carousel ? '<span class="badge badge-gold">首页滚动</span>' : '<span class="badge badge-gray">未滚动</span>'}
                        <button type="button" class="btn btn-ghost btn-sm" data-toggle-carousel="${item.id}" style="margin-left:4px;padding:3px 7px;font-size:12px;">
                          ${item.is_carousel ? '移出' : '加入滚动'}
                        </button>
                      </td>
                      <td style="text-align:center;">${item.is_published ? '<span class="badge badge-green">已发布</span>' : '<span class="badge badge-gray">草稿</span>'}</td>
                      <td style="white-space:nowrap;text-align:center;">${formatDate(item.published_at)}</td>
                      <td style="text-align:center;">${item.views}</td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-news="${item.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-news="${item.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的新闻动态</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    function getFilterValues() {
      return {
        q: document.getElementById('adminNewsSearch').value.trim(),
        cat: document.getElementById('adminNewsCatFilter').value,
      };
    }

    async function persistCarouselOrder(toastText = '滚动顺序已保存') {
      const ids = carouselItems.map((it) => it.id);
      if (!ids.length) return;
      try {
        await apiFetch('/api/admin/news/carousel-order', {
          method: 'PUT',
          body: { ids },
        });
        showToast(toastText, 'success', 2000);
      } catch (err) {
        showToast(err.message || '保存排序失败', 'error');
      }
    }

    function renderCarouselSortCards() {
      const mount = document.getElementById('carouselSortMount');
      if (!mount) return;
      if (!carouselItems.length) {
        mount.innerHTML = '<div style="text-align:center;padding:22px;color:var(--text-muted);font-size:13.5px;border:1px dashed var(--border-strong);border-radius:var(--radius-md);">暂无首页滚动新闻</div>';
        return;
      }

      mount.innerHTML = `
        <div class="carousel-sort-grid" id="carouselSortGrid">
          ${carouselItems
            .map(
              (item, idx) => `
            <div class="carousel-sort-card" draggable="true" data-sort-idx="${idx}" data-news-id="${item.id}">
              <div class="carousel-sort-cover">
                <img src="${escapeHtml(item.cover_image || '/assets/hero-default.svg')}" alt="${escapeHtml(item.title)}">
                <span class="carousel-sort-order-badge">第 ${idx + 1} 张</span>
                <span class="carousel-sort-grip" title="按住拖动排序">⋮⋮ 拖动</span>
              </div>
              <div class="carousel-sort-body">
                <div><span class="badge ${getNewsBadgeClass(item.category)}">${escapeHtml(item.category)}</span></div>
                <div class="carousel-sort-title">${escapeHtml(item.title)}</div>
                <div class="carousel-sort-actions">
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn btn-outline btn-sm" data-move-prev="${idx}" ${idx === 0 ? 'disabled' : ''} title="前移（Shift+点击置顶）" style="padding:3px 7px;">←</button>
                    <button type="button" class="btn btn-outline btn-sm" data-move-next="${idx}" ${idx === carouselItems.length - 1 ? 'disabled' : ''} title="后移（Shift+点击置底）" style="padding:3px 7px;">→</button>
                  </div>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-remove-carousel="${item.id}" style="padding:3px 8px;font-size:12px;">移出</button>
                </div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;

      let dragFromIdx = null;
      const cards = mount.querySelectorAll('.carousel-sort-card');
      cards.forEach((card) => {
        card.addEventListener('dragstart', (e) => {
          dragFromIdx = Number(card.getAttribute('data-sort-idx'));
          card.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(dragFromIdx));
          }
        });
        card.addEventListener('dragend', () => {
          card.classList.remove('dragging');
          cards.forEach((c) => c.classList.remove('drag-over'));
        });
        card.addEventListener('dragover', (e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          card.classList.add('drag-over');
        });
        card.addEventListener('dragleave', () => {
          card.classList.remove('drag-over');
        });
        card.addEventListener('drop', async (e) => {
          e.preventDefault();
          card.classList.remove('drag-over');
          const toIdx = Number(card.getAttribute('data-sort-idx'));
          if (dragFromIdx === null || dragFromIdx === toIdx) return;
          const [moved] = carouselItems.splice(dragFromIdx, 1);
          carouselItems.splice(toIdx, 0, moved);
          dragFromIdx = null;
          renderCarouselSortCards();
          await persistCarouselOrder();
        });
      });

      mount.querySelectorAll('[data-move-prev]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          const i = Number(b.getAttribute('data-move-prev'));
          if (!reorderArray(carouselItems, i, 'up', e.shiftKey)) return;
          renderCarouselSortCards();
          await persistCarouselOrder(e.shiftKey ? '已置顶并保存顺序' : '滚动顺序已保存');
        });
      });
      mount.querySelectorAll('[data-move-next]').forEach((b) => {
        b.addEventListener('click', async (e) => {
          const i = Number(b.getAttribute('data-move-next'));
          if (!reorderArray(carouselItems, i, 'down', e.shiftKey)) return;
          renderCarouselSortCards();
          await persistCarouselOrder(e.shiftKey ? '已置底并保存顺序' : '滚动顺序已保存');
        });
      });
      mount.querySelectorAll('[data-remove-carousel]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-remove-carousel');
          try {
            const res = await apiFetch(`/api/admin/news/${id}/carousel`, {
              method: 'PATCH',
              body: { is_carousel: false },
            });
            showToast(res.message, 'success');
            const f = getFilterValues();
            renderNewsPanel(f.q, f.cat);
          } catch (err) {
            showToast(err.message || '操作失败', 'error');
          }
        });
      });
    }

    renderCarouselSortCards();

    document.getElementById('newsManagePubBtn').addEventListener('click', () => window.AdminFootball.openPublishersModal('作者'));
    document.getElementById('addNewsBtn').addEventListener('click', () => openNewsModal(null));
    document.getElementById('adminNewsCatFilter').addEventListener('change', () => {
      const f = getFilterValues();
      renderNewsPanel(f.q, f.cat);
    });
    document.getElementById('adminNewsSearchBtn').addEventListener('click', () => {
      const f = getFilterValues();
      renderNewsPanel(f.q, f.cat);
    });
    document.getElementById('adminNewsSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const f = getFilterValues();
        renderNewsPanel(f.q, f.cat);
      }
    });

    adminContent.querySelectorAll('[data-toggle-carousel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-toggle-carousel');
        try {
          const res = await apiFetch(`/api/admin/news/${id}/carousel`, { method: 'PATCH' });
          showToast(res.message, 'success');
          const f = getFilterValues();
          renderNewsPanel(f.q, f.cat);
        } catch (err) {
          showToast(err.message || '切换失败', 'error');
        }
      });
    });

    adminContent.querySelectorAll('[data-edit-news]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-news');
        try {
          const res = await apiFetch(`/api/admin/news/${id}`);
          openNewsModal(res.item);
        } catch (err) {
          showToast(err.message || '获取新闻详情失败', 'error');
        }
      });
    });

    adminContent.querySelectorAll('[data-del-news]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-news');
        if (!window.confirm('确定要永久删除这条新闻动态吗？')) return;
        try {
          await apiFetch(`/api/admin/news/${id}`, { method: 'DELETE' });
          showToast('新闻动态已删除', 'success');
          const f = getFilterValues();
          renderNewsPanel(f.q, f.cat);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function openNewsModal(existing) {
    const isEdit = Boolean(existing);
    const publishers = await window.AdminFootball.fetchPublishers();

    openModal({
      title: isEdit ? '编辑新闻动态' : '发布新闻动态',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="nwTitle">新闻标题 *</label>
          <input type="text" class="form-input" id="nwTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年「交大杯」校园足球联赛精彩落幕" required>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="nwCategory">新闻分类</label>
            <select class="form-select" id="nwCategory">
              ${['协会要闻', '赛事战报', '绿茵人物', '校园交流']
                .map((c) => `<option value="${c}" ${existing && existing.category === c ? 'selected' : ''}>${c}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="nwAuthor">作者</label>
            <div style="display:flex;gap:6px;">
              <select class="form-select" id="nwAuthor" style="flex:1;min-width:0;">
                ${window.AdminFootball.buildPublisherOptionsHtml(publishers, existing ? existing.author_name : '')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="nwAddPubBtn" style="white-space:nowrap;">+ 新增</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="nwDate">发布日期</label>
            <input type="date" class="form-input" id="nwDate" value="${formatDate(existing ? existing.published_at : new Date().toISOString())}">
          </div>
        </div>

        <div class="form-group" style="display:flex;gap:22px;flex-wrap:wrap;padding:10px 14px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
          <label class="checkbox-inline">
            <input type="checkbox" id="nwCarousel" ${existing && existing.is_carousel ? 'checked' : ''}> 加入首页新闻滚动
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="nwPublished" ${!existing || existing.is_published ? 'checked' : ''}> 公开发布
          </label>
        </div>

        <div class="form-group">
          <label class="form-label">封面图片</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.cover_image) || '/assets/hero-default.svg')}" alt="新闻封面预览" class="upload-thumb upload-thumb-wide" id="nwCoverPreview">
            <input type="file" id="nwCoverInput" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="nwCoverUrl" value="${escapeHtml(existing ? existing.cover_image : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="nwCoverUploadBtn">上传封面</button>
              <button type="button" class="btn btn-outline btn-sm" id="nwPickBodyImgBtn">从正文图片选择</button>
              <button type="button" class="btn btn-ghost btn-sm" id="nwCoverClearBtn">清除</button>
            </div>
          </div>
          <div id="nwBodyImgPicker" class="hidden" style="margin-top:10px;padding:10px 12px;background:#f8fbff;border:1px solid #cbdcf5;border-radius:var(--radius-sm);"></div>
        </div>

        <div class="form-group">
          <label class="form-label" for="nwSummary">摘要</label>
          <textarea class="form-textarea" id="nwSummary" style="min-height:60px;" placeholder="留空自动从正文提取">${escapeHtml(existing ? existing.summary : '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">新闻正文 *</label>
          <div id="nwEditorMount"></div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="nwCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="nwSaveBtn">${isEdit ? '保存修改' : '确认发布'}</button>
      `,
    });

    const editor = window.RichEditor.create(
      document.getElementById('nwEditorMount'),
      existing ? existing.content_html : '<p></p>'
    );
    window.AdminFootball.bindInlineAddPublisher('nwAuthor', 'nwAddPubBtn', '作者');

    const coverInput = document.getElementById('nwCoverInput');
    document.getElementById('nwCoverUploadBtn').addEventListener('click', () => {
      coverInput.value = '';
      coverInput.click();
    });
    document.getElementById('nwCoverClearBtn').addEventListener('click', () => {
      document.getElementById('nwCoverUrl').value = '';
      document.getElementById('nwCoverPreview').src = '/assets/hero-default.svg';
    });
    document.getElementById('nwPickBodyImgBtn').addEventListener('click', () => {
      const picker = document.getElementById('nwBodyImgPicker');
      const imgs = typeof editor.getImages === 'function' ? editor.getImages() : [];
      if (!imgs.length) {
        picker.classList.add('hidden');
        showToast('正文中暂未插入图片，请先在下方正文插入图片或直接上传封面', 'warning');
        return;
      }
      const curUrl = document.getElementById('nwCoverUrl').value.trim();
      picker.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <span style="font-size:12.5px;font-weight:700;color:var(--xjtu-blue-dark);">点击选择正文图片作为封面（共 ${imgs.length} 张）</span>
          <button type="button" class="btn btn-ghost btn-sm" id="nwCloseBodyPickerBtn" style="padding:2px 8px;">收起</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;">
          ${imgs
            .map(
              (url, idx) => `
            <button type="button" data-pick-body-img="${escapeHtml(url)}" style="padding:3px;border-radius:6px;border:2px solid ${url === curUrl ? 'var(--xjtu-blue)' : 'var(--border-color)'};background:#fff;cursor:pointer;overflow:hidden;" title="设为封面（图 ${idx + 1}）">
              <img src="${escapeHtml(url)}" alt="正文图 ${idx + 1}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px;display:block;">
            </button>
          `
            )
            .join('')}
        </div>
      `;
      picker.classList.remove('hidden');
      const closeBtn = document.getElementById('nwCloseBodyPickerBtn');
      if (closeBtn) closeBtn.addEventListener('click', () => picker.classList.add('hidden'));
      picker.querySelectorAll('[data-pick-body-img]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosen = btn.getAttribute('data-pick-body-img');
          document.getElementById('nwCoverUrl').value = chosen;
          document.getElementById('nwCoverPreview').src = chosen;
          picker.classList.add('hidden');
          showToast('已选用正文图片作为新闻封面', 'success');
        });
      });
    });
    coverInput.addEventListener('change', async () => {
      const file = coverInput.files && coverInput.files[0];
      if (!file) return;
      try {
        const res = await uploadImageWithCompress(file, 1920, { aspect: 16 / 9, title: '裁剪新闻封面' });
        document.getElementById('nwCoverUrl').value = res.url;
        document.getElementById('nwCoverPreview').src = res.url;
        showToast('新闻封面上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '封面上传失败', 'error');
      }
    });

    document.getElementById('nwCancelBtn').addEventListener('click', closeModal);
    document.getElementById('nwSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('nwSaveBtn');
      const dateStr = document.getElementById('nwDate').value;
      const payload = {
        title: document.getElementById('nwTitle').value.trim(),
        category: document.getElementById('nwCategory').value,
        author_name: document.getElementById('nwAuthor').value,
        summary: document.getElementById('nwSummary').value.trim(),
        cover_image: document.getElementById('nwCoverUrl').value.trim(),
        content_html: editor.getHtml(),
        is_carousel: document.getElementById('nwCarousel').checked,
        carousel_order: existing ? Number(existing.carousel_order || 0) : 0,
        is_published: document.getElementById('nwPublished').checked,
        published_at: dateStr ? `${dateStr}T09:00:00.000Z` : new Date().toISOString(),
      };

      btn.disabled = true;
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/news/${existing.id}`, { method: 'PUT', body: payload });
          showToast('新闻动态已保存', 'success');
        } else {
          await apiFetch('/api/admin/news', { method: 'POST', body: payload });
          showToast('新闻动态发布成功', 'success');
        }
        closeModal();
        if (state.activeTab === 'news') {
          const qEl = document.getElementById('adminNewsSearch');
          const cEl = document.getElementById('adminNewsCatFilter');
          renderNewsPanel(qEl ? qEl.value.trim() : '', cEl ? cEl.value : '全部');
        } else {
          renderDashboard();
        }
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 2. 通知公告管理 ==================== */
  async function renderNoticesPanel(q = '', category = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== '全部') params.set('category', category);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/notices${query}`);
    state.notices = data.items || [];
    const defaultCats = ['赛事通知', '招新公告', '训练安排', '常规通知'];
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">通知公告列表（${state.notices.length}）</h2>
            <select class="form-select" id="adminNoticeCatFilter" style="width:140px;">
              ${allCats
                .map((c) => `<option value="${escapeHtml(c)}" ${c === category ? 'selected' : ''}>${c === '全部' ? '全部分类' : escapeHtml(c)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminNoticeSearch" value="${escapeHtml(q)}" placeholder="搜索公告标题..." style="width:210px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminNoticeSearchBtn">筛选</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="noticeManagePubBtn">发布部门管理</button>
            <button type="button" class="btn btn-primary" id="addNoticeBtn">+ 发布新公告</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>标题</th>
                <th style="text-align:center;">分类</th>
                <th style="text-align:center;">状态</th>
                <th style="text-align:center;">发布部门</th>
                <th style="text-align:center;">发布日期</th>
                <th style="text-align:center;">浏览</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.notices.length
                  ? state.notices
                      .map(
                        (n) => `
                    <tr>
                      <td class="admin-cell-left" style="max-width:340px;">
                        ${n.is_pinned ? '<span class="badge badge-gold" style="margin-right:4px;">置顶</span>' : ''}
                        <strong>${escapeHtml(n.title)}</strong>
                      </td>
                      <td style="text-align:center;"><span class="badge badge-blue">${escapeHtml(n.category)}</span></td>
                      <td style="text-align:center;">${n.is_published ? '<span class="badge badge-green">已发布</span>' : '<span class="badge badge-gray">草稿</span>'}</td>
                      <td style="text-align:center;">${escapeHtml(n.author_name)}</td>
                      <td style="white-space:nowrap;text-align:center;">${formatDate(n.published_at)}</td>
                      <td style="text-align:center;">${n.views}</td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-notice="${n.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-notice="${n.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的通知公告</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reloadNotices = () => {
      renderNoticesPanel(
        document.getElementById('adminNoticeSearch').value.trim(),
        document.getElementById('adminNoticeCatFilter').value
      );
    };

    document.getElementById('noticeManagePubBtn').addEventListener('click', () => window.AdminFootball.openPublishersModal('发布部门'));
    document.getElementById('addNoticeBtn').addEventListener('click', () => openNoticeModal(null));
    document.getElementById('adminNoticeCatFilter').addEventListener('change', reloadNotices);
    document.getElementById('adminNoticeSearchBtn').addEventListener('click', reloadNotices);
    document.getElementById('adminNoticeSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reloadNotices();
    });

    adminContent.querySelectorAll('[data-edit-notice]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-notice');
        try {
          const res = await apiFetch(`/api/admin/notices/${id}`);
          openNoticeModal(res.item);
        } catch (err) {
          showToast(err.message || '获取公告详情失败', 'error');
        }
      });
    });

    adminContent.querySelectorAll('[data-del-notice]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-notice');
        if (!window.confirm('确定要永久删除这条通知公告吗？')) return;
        try {
          await apiFetch(`/api/admin/notices/${id}`, { method: 'DELETE' });
          showToast('公告已删除', 'success');
          reloadNotices();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function openNoticeModal(existing) {
    const isEdit = Boolean(existing);
    let attachments = existing && Array.isArray(existing.attachments) ? [...existing.attachments] : [];
    const publishers = await window.AdminFootball.fetchPublishers();

    openModal({
      title: isEdit ? '编辑通知公告' : '发布新通知公告',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="ntTitle">公告标题 *</label>
          <input type="text" class="form-input" id="ntTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：关于2026年春季「交大杯」足球联赛报名的通知" required>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="ntCategory">公告分类</label>
            <select class="form-select" id="ntCategory">
              ${['赛事通知', '招新公告', '训练安排', '常规通知']
                .map(
                  (c) => `<option value="${c}" ${existing && existing.category === c ? 'selected' : ''}>${c}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="ntAuthor">发布部门</label>
            <div style="display:flex;gap:6px;">
              <select class="form-select" id="ntAuthor" style="flex:1;min-width:0;">
                ${window.AdminFootball.buildPublisherOptionsHtml(publishers, existing ? existing.author_name : '')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="ntAddPubBtn" style="white-space:nowrap;">+ 新增</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="ntDate">发布日期</label>
            <input type="date" class="form-input" id="ntDate" value="${formatDate(existing ? existing.published_at : new Date().toISOString())}">
          </div>
        </div>

        <div class="form-group" style="display:flex;gap:22px;flex-wrap:wrap;padding:10px 14px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
          <label class="checkbox-inline">
            <input type="checkbox" id="ntPinned" ${existing && existing.is_pinned ? 'checked' : ''}> 置顶
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="ntPublished" ${!existing || existing.is_published ? 'checked' : ''}> 公开发布
          </label>
        </div>

        <div class="form-group">
          <label class="form-label" for="ntSummary">摘要</label>
          <textarea class="form-textarea" id="ntSummary" style="min-height:60px;" placeholder="留空自动从正文提取">${escapeHtml(existing ? existing.summary : '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">公告正文 *</label>
          <div id="ntEditorMount"></div>
        </div>

        <div class="form-group">
          <label class="form-label">附件</label>
          <div>
            <input type="file" id="ntAttachInput" class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="ntAttachUploadBtn">+ 上传附件</button>
          </div>
          <div class="chip-list" id="ntAttachList"></div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="ntCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="ntSaveBtn">${isEdit ? '保存修改' : '确认发布'}</button>
      `,
    });

    const editor = window.RichEditor.create(
      document.getElementById('ntEditorMount'),
      existing ? existing.content_html : '<p></p>'
    );
    window.AdminFootball.bindInlineAddPublisher('ntAuthor', 'ntAddPubBtn', '发布部门');

    function renderAttachList() {
      const listEl = document.getElementById('ntAttachList');
      if (!attachments.length) {
        listEl.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);">暂未挂接附件</div>';
        return;
      }
      listEl.innerHTML = attachments
        .map(
          (att, idx) => `
        <div class="chip-row">
          <span>${escapeHtml(att.name)} <span style="color:var(--text-muted);">(${formatBytes(att.size)})</span></span>
          <button type="button" class="btn btn-danger-outline btn-sm" data-rm-att="${idx}">移除</button>
        </div>
      `
        )
        .join('');
      listEl.querySelectorAll('[data-rm-att]').forEach((b) => {
        b.addEventListener('click', () => {
          attachments.splice(Number(b.getAttribute('data-rm-att')), 1);
          renderAttachList();
        });
      });
    }
    renderAttachList();

    const attachInput = document.getElementById('ntAttachInput');
    document.getElementById('ntAttachUploadBtn').addEventListener('click', () => {
      attachInput.value = '';
      attachInput.click();
    });
    attachInput.addEventListener('change', async () => {
      const file = attachInput.files && attachInput.files[0];
      if (!file) return;
      showToast('正在上传附件...', 'info', 2000);
      try {
        const res = await uploadRawFile(file);
        attachments.push({ name: res.originalName, url: res.url, size: res.size });
        renderAttachList();
        showToast('附件上传成功', 'success');
      } catch (err) {
        showToast(err.message || '附件上传失败', 'error');
      }
    });

    document.getElementById('ntCancelBtn').addEventListener('click', closeModal);
    document.getElementById('ntSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('ntSaveBtn');
      const dateStr = document.getElementById('ntDate').value;
      const payload = {
        title: document.getElementById('ntTitle').value.trim(),
        category: document.getElementById('ntCategory').value,
        author_name: document.getElementById('ntAuthor').value,
        summary: document.getElementById('ntSummary').value.trim(),
        content_html: editor.getHtml(),
        is_pinned: document.getElementById('ntPinned').checked,
        is_published: document.getElementById('ntPublished').checked,
        published_at: dateStr ? `${dateStr}T09:00:00.000Z` : new Date().toISOString(),
        attachments,
      };

      btn.disabled = true;
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/notices/${existing.id}`, { method: 'PUT', body: payload });
          showToast('公告修改已保存', 'success');
        } else {
          await apiFetch('/api/admin/notices', { method: 'POST', body: payload });
          showToast('公告发布成功', 'success');
        }
        closeModal();
        if (state.activeTab === 'notices') {
          const qEl = document.getElementById('adminNoticeSearch');
          const cEl = document.getElementById('adminNoticeCatFilter');
          renderNoticesPanel(qEl ? qEl.value.trim() : '', cEl ? cEl.value : '全部');
        } else {
          renderDashboard();
        }
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 3. 资料下载管理 ==================== */
  async function renderResourcesPanel(q = '', category = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== '全部') params.set('category', category);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/resources${query}`);
    state.resources = data.items || [];
    const defaultCats = ['章程制度', '竞赛规程', '报名表格', '裁判资料', '宣传与其他'];
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">资料下载库（${state.resources.length}）</h2>
            <select class="form-select" id="adminResCatFilter" style="width:140px;">
              ${allCats
                .map((c) => `<option value="${escapeHtml(c)}" ${c === category ? 'selected' : ''}>${c === '全部' ? '全部分类' : escapeHtml(c)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminResSearch" value="${escapeHtml(q)}" placeholder="搜索资料名称..." style="width:210px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminResSearchBtn">筛选</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="resManagePubBtn">发布部门管理</button>
            <button type="button" class="btn btn-green" id="addResBtn">+ 上传 / 新增资料</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>资料名称</th>
                <th style="text-align:center;">分类</th>
                <th>存储方式</th>
                <th>格式/大小</th>
                <th>下载次数</th>
                <th style="text-align:center;">发布部门</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.resources.length
                  ? state.resources
                      .map(
                        (r) => `
                    <tr>
                      <td class="admin-cell-left" style="max-width:300px;">
                        ${r.is_featured ? '<span class="badge badge-gold" style="margin-right:4px;">首页推荐</span>' : ''}
                        <strong>${escapeHtml(r.title)}</strong>
                      </td>
                      <td style="text-align:center;"><span class="badge badge-blue">${escapeHtml(r.category)}</span></td>
                      <td>${r.storage_type === 'external' ? '<span class="badge badge-gray">外部链接</span>' : '<span class="badge badge-green">本地文件</span>'}</td>
                      <td style="white-space:nowrap;">${escapeHtml(r.file_ext || 'FILE')} · ${r.storage_type === 'external' ? (r.external_code ? `码:${escapeHtml(r.external_code)}` : '外链') : formatBytes(r.file_size)}</td>
                      <td>${r.download_count}</td>
                      <td style="text-align:center;">${escapeHtml(r.author_name || '—')}</td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-res="${r.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-res="${r.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的资料文件</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reloadRes = () => {
      renderResourcesPanel(
        document.getElementById('adminResSearch').value.trim(),
        document.getElementById('adminResCatFilter').value
      );
    };

    document.getElementById('resManagePubBtn').addEventListener('click', () => window.AdminFootball.openPublishersModal('发布部门'));
    document.getElementById('addResBtn').addEventListener('click', () => openResourceModal(null));
    document.getElementById('adminResCatFilter').addEventListener('change', reloadRes);
    document.getElementById('adminResSearchBtn').addEventListener('click', reloadRes);
    document.getElementById('adminResSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reloadRes();
    });

    adminContent.querySelectorAll('[data-edit-res]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-res'));
        const found = state.resources.find((r) => r.id === id);
        if (found) openResourceModal(found);
      });
    });

    adminContent.querySelectorAll('[data-del-res]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-res');
        if (!window.confirm('确定要删除这份资料吗？（若为本地上传文件且无其他引用，也会同步释放服务器磁盘空间）')) return;
        try {
          await apiFetch(`/api/admin/resources/${id}`, { method: 'DELETE' });
          showToast('资料已删除', 'success');
          reloadRes();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function openResourceModal(existing) {
    const isEdit = Boolean(existing);
    const initialMode = existing ? existing.storage_type : 'local';
    const publishers = await window.AdminFootball.fetchPublishers();

    openModal({
      title: isEdit ? '编辑资料文件' : '上传 / 新增资料文件',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="rsTitle">资料名称 *</label>
          <input type="text" class="form-input" id="rsTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年「交大杯」足球联赛球队报名表" required>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="rsCategory">资料分类</label>
            <select class="form-select" id="rsCategory">
              ${['章程制度', '竞赛规程', '报名表格', '裁判资料', '宣传与其他']
                .map((c) => `<option value="${c}" ${existing && existing.category === c ? 'selected' : ''}>${c}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="rsAuthor">发布部门</label>
            <div style="display:flex;gap:6px;">
              <select class="form-select" id="rsAuthor" style="flex:1;min-width:0;">
                ${window.AdminFootball.buildPublisherOptionsHtml(publishers, existing ? existing.author_name : '')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="rsAddPubBtn" style="white-space:nowrap;">+ 新增</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="rsStorageType">存储方式</label>
            <select class="form-select" id="rsStorageType">
              <option value="local" ${initialMode === 'local' ? 'selected' : ''}>本地上传（≤25MB）</option>
              <option value="external" ${initialMode === 'external' ? 'selected' : ''}>外部链接（网盘等）</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="rsDesc">简介</label>
          <textarea class="form-textarea" id="rsDesc" style="min-height:68px;" placeholder="简要说明文件用途或版本">${escapeHtml(existing ? existing.description : '')}</textarea>
        </div>

        <!-- 本地上传区 -->
        <div id="rsLocalBox" class="${initialMode === 'local' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">本地文件</label>
            <div class="upload-preview-box">
              <input type="file" id="rsFileInput" class="hidden">
              <button type="button" class="btn btn-primary btn-sm" id="rsFileUploadBtn">选择文件并上传</button>
              <div style="font-size:13px;color:var(--text-secondary);" id="rsFileInfo">
                ${
                  existing && existing.storage_type === 'local'
                    ? `当前文件：${escapeHtml(existing.file_name || existing.file_url)} (${formatBytes(existing.file_size)})`
                    : '尚未选择文件'
                }
              </div>
            </div>
            <input type="hidden" id="rsLocalUrl" value="${escapeHtml(existing && existing.storage_type === 'local' ? existing.file_url : '')}">
            <input type="hidden" id="rsLocalName" value="${escapeHtml(existing && existing.storage_type === 'local' ? existing.file_name : '')}">
            <input type="hidden" id="rsLocalExt" value="${escapeHtml(existing && existing.storage_type === 'local' ? existing.file_ext : '')}">
            <input type="hidden" id="rsLocalSize" value="${existing && existing.storage_type === 'local' ? existing.file_size : 0}">
          </div>
        </div>

        <!-- 外链区 -->
        <div id="rsExternalBox" class="${initialMode === 'external' ? '' : 'hidden'}">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="rsExternalUrl">外部链接 *</label>
              <input type="url" class="form-input" id="rsExternalUrl" value="${escapeHtml(existing && existing.storage_type === 'external' ? existing.file_url : '')}" placeholder="https://pan.baidu.com/s/...">
            </div>
            <div class="form-group">
              <label class="form-label" for="rsExternalCode">提取码</label>
              <input type="text" class="form-input" id="rsExternalCode" value="${escapeHtml(existing ? existing.external_code : '')}" placeholder="无提取码可留空">
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="checkbox-inline">
            <input type="checkbox" id="rsFeatured" ${existing && existing.is_featured ? 'checked' : ''}> 首页推荐
          </label>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="rsCancelBtn">取消</button>
        <button type="button" class="btn btn-green" id="rsSaveBtn">${isEdit ? '保存修改' : '发布资料'}</button>
      `,
    });

    window.AdminFootball.bindInlineAddPublisher('rsAuthor', 'rsAddPubBtn', '发布部门');
    const storageSelect = document.getElementById('rsStorageType');
    storageSelect.addEventListener('change', () => {
      const isLocal = storageSelect.value === 'local';
      document.getElementById('rsLocalBox').classList.toggle('hidden', !isLocal);
      document.getElementById('rsExternalBox').classList.toggle('hidden', isLocal);
    });

    const fileInput = document.getElementById('rsFileInput');
    document.getElementById('rsFileUploadBtn').addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      document.getElementById('rsFileInfo').textContent = '正在上传文件，请稍候...';
      try {
        const res = await uploadRawFile(file);
        document.getElementById('rsLocalUrl').value = res.url;
        document.getElementById('rsLocalName').value = res.originalName;
        document.getElementById('rsLocalExt').value = res.ext;
        document.getElementById('rsLocalSize').value = res.size;
        document.getElementById('rsFileInfo').textContent = `已上传：${res.originalName} (${formatBytes(res.size)})`;
        if (!document.getElementById('rsTitle').value.trim()) {
          document.getElementById('rsTitle').value = res.originalName.replace(/\.[^.]+$/, '');
        }
        showToast('文件上传成功', 'success');
      } catch (err) {
        document.getElementById('rsFileInfo').textContent = `上传失败：${err.message}`;
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.getElementById('rsCancelBtn').addEventListener('click', closeModal);
    document.getElementById('rsSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('rsSaveBtn');
      const mode = storageSelect.value;
      const payload = {
        title: document.getElementById('rsTitle').value.trim(),
        category: document.getElementById('rsCategory').value,
        author_name: document.getElementById('rsAuthor').value,
        description: document.getElementById('rsDesc').value.trim(),
        storage_type: mode,
        file_url: mode === 'local' ? document.getElementById('rsLocalUrl').value : document.getElementById('rsExternalUrl').value.trim(),
        file_name: mode === 'local' ? document.getElementById('rsLocalName').value : document.getElementById('rsTitle').value.trim(),
        file_ext: mode === 'local' ? document.getElementById('rsLocalExt').value || 'FILE' : 'LINK',
        file_size: mode === 'local' ? Number(document.getElementById('rsLocalSize').value || 0) : 0,
        external_code: mode === 'external' ? document.getElementById('rsExternalCode').value.trim() : '',
        is_featured: document.getElementById('rsFeatured').checked,
      };

      btn.disabled = true;
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/resources/${existing.id}`, { method: 'PUT', body: payload });
          showToast('资料已更新', 'success');
        } else {
          await apiFetch('/api/admin/resources', { method: 'POST', body: payload });
          showToast('资料已发布', 'success');
        }
        closeModal();
        if (state.activeTab === 'resources') {
          const qEl = document.getElementById('adminResSearch');
          const cEl = document.getElementById('adminResCatFilter');
          renderResourcesPanel(qEl ? qEl.value.trim() : '', cEl ? cEl.value : '全部');
        } else {
          renderDashboard();
        }
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 4. 赛事管理 ==================== */
  async function renderArchivesPanel(q = '', eventType = '全部', year = '全部', eventStatus = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (eventType && eventType !== '全部') params.set('event_type', eventType);
    if (year && year !== '全部') params.set('year', year);
    if (eventStatus && eventStatus !== '全部') params.set('status', eventStatus);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/archives${query}`);
    state.archives = data.items || [];

    const defaultTypes = ['新生杯', '春季联赛', '秋季联赛', '老乡杯', '女足赛事', '其他赛事'];
    const allTypes = ['全部', ...Array.from(new Set([...defaultTypes, ...(data.eventTypes || [])]))];
    const allYears = ['全部', ...(data.years || [])];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">赛事列表（${state.archives.length}）</h2>
            <select class="form-select" id="adminArchStatusFilter" style="width:116px;">
              <option value="全部" ${eventStatus === '全部' ? 'selected' : ''}>全部状态</option>
              <option value="进行中" ${eventStatus === '进行中' ? 'selected' : ''}>进行中</option>
              <option value="已结束" ${eventStatus === '已结束' ? 'selected' : ''}>已结束</option>
            </select>
            <select class="form-select" id="adminArchTypeFilter" style="width:130px;">
              ${allTypes
                .map((t) => `<option value="${escapeHtml(t)}" ${t === eventType ? 'selected' : ''}>${t === '全部' ? '全部类别' : escapeHtml(t)}</option>`)
                .join('')}
            </select>
            <select class="form-select" id="adminArchYearFilter" style="width:138px;">
              ${allYears
                .map((y) => `<option value="${escapeHtml(y)}" ${y === year ? 'selected' : ''}>${y === '全部' ? '全部学年' : escapeHtml(y)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminArchSearch" value="${escapeHtml(q)}" placeholder="搜索赛事名称或冠军..." style="width:190px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminArchSearchBtn">筛选</button>
          </div>
          <button type="button" class="btn btn-primary" id="addArchBtn">+ 新增赛事</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">学年</th>
                <th style="text-align:center;">状态</th>
                <th>赛事名称</th>
                <th>起止日期</th>
                <th>参赛队 / 比赛</th>
                <th>冠军</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.archives.length
                  ? state.archives
                      .map((a) => {
                        const isOngoing = a.event_status === '进行中';
                        return `
                    <tr>
                      <td style="white-space:nowrap;text-align:center;"><span class="badge badge-blue">${escapeHtml(a.academic_year)}</span></td>
                      <td style="white-space:nowrap;text-align:center;">
                        <span class="${isOngoing ? 'badge-status-ongoing' : 'badge-status-finished'}">${isOngoing ? '进行中' : '已结束'}</span>
                      </td>
                      <td class="admin-cell-left" style="max-width:260px;">
                        ${a.is_featured ? '<span class="badge badge-gold" style="margin-right:4px;">精选</span>' : ''}
                        <strong>${escapeHtml(a.title)}</strong>
                        ${a.title_en ? `<div style="font-size:12px;color:var(--text-secondary);">${escapeHtml(a.title_en)}</div>` : ''}
                        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(a.event_type)}</div>
                      </td>
                      <td style="white-space:nowrap;">${escapeHtml(a.event_date)}${a.end_date && a.end_date !== a.event_date ? ` ~ ${escapeHtml(a.end_date)}` : ''}</td>
                      <td style="white-space:nowrap;">
                        <span class="badge badge-gray">${a.teams_count || 0} 队 · ${a.matches_count || 0} 场</span>
                      </td>
                      <td style="max-width:160px;" class="team-name-text">${escapeHtml(a.champion || '—')}</td>
                      <td style="text-align:center;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-green btn-sm" data-comp-arch="${a.id}">赛程与球队</button>
                          <button type="button" class="btn btn-outline btn-sm" data-edit-arch="${a.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-arch="${a.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `;
                      })
                      .join('')
                  : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的赛事</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reloadArch = () => {
      renderArchivesPanel(
        document.getElementById('adminArchSearch').value.trim(),
        document.getElementById('adminArchTypeFilter').value,
        document.getElementById('adminArchYearFilter').value,
        document.getElementById('adminArchStatusFilter').value
      );
    };

    document.getElementById('addArchBtn').addEventListener('click', () => openArchiveModal(null));
    document.getElementById('adminArchStatusFilter').addEventListener('change', reloadArch);
    document.getElementById('adminArchTypeFilter').addEventListener('change', reloadArch);
    document.getElementById('adminArchYearFilter').addEventListener('change', reloadArch);
    document.getElementById('adminArchSearchBtn').addEventListener('click', reloadArch);
    document.getElementById('adminArchSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reloadArch();
    });

    adminContent.querySelectorAll('[data-comp-arch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-comp-arch'));
        window.AdminFootball.renderArchiveCompetitionPanel(id, 'matches');
      });
    });

    adminContent.querySelectorAll('[data-edit-arch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-arch');
        try {
          const res = await apiFetch(`/api/admin/archives/${id}`);
          openArchiveModal(res.item);
        } catch (err) {
          showToast(err.message || '获取赛事详情失败', 'error');
        }
      });
    });

    adminContent.querySelectorAll('[data-del-arch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-arch');
        if (!window.confirm('确定要删除这条赛事吗？')) return;
        try {
          await apiFetch(`/api/admin/archives/${id}`, { method: 'DELETE' });
          showToast('赛事已删除', 'success');
          reloadArch();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function openArchiveModal(existing) {
    const isEdit = Boolean(existing);
    let gallery = existing && Array.isArray(existing.gallery) ? existing.gallery.map((g) => ({ ...g })) : [];
    const ARCHIVE_TYPES = ['新生杯', '春季联赛', '秋季联赛', '老乡杯', '女足赛事', '其他赛事'];

    let allTeams = [];
    let allPlayers = [];
    let rosterByTeam = new Map();
    try {
      const reqs = [apiFetch('/api/admin/teams'), apiFetch('/api/admin/players')];
      if (isEdit && existing.id) reqs.push(apiFetch(`/api/admin/archives/${existing.id}/competition`));
      const [tRes, pRes, cRes] = await Promise.all(reqs);
      allTeams = Array.isArray(tRes.items) ? tRes.items : [];
      allPlayers = Array.isArray(pRes.items) ? pRes.items : [];
      if (cRes && Array.isArray(cRes.teams)) {
        cRes.teams.forEach((t) => rosterByTeam.set(Number(t.team_id), t.players || []));
      }
    } catch (_) {
      // 忽略静默拉取异常
    }

    // 解析学年 XXXX-XXXX学年
    const curYear = new Date().getFullYear();
    let initYearStart = curYear;
    let initYearEnd = curYear + 1;
    if (existing && existing.academic_year) {
      const ym = String(existing.academic_year).match(/(\d{4})\s*[-—–]\s*(\d{4})/);
      if (ym) {
        initYearStart = parseInt(ym[1], 10);
        initYearEnd = parseInt(ym[2], 10);
      }
    }
    const yearOpts = [];
    for (let y = 2012; y <= 2036; y++) yearOpts.push(y);

    const toDateInputVal = (val) => {
      const m = String(val || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m) return '';
      return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    };
    const initStartDate = existing ? toDateInputVal(existing.event_date) : new Date().toISOString().slice(0, 10);
    const initEndDate = existing ? toDateInputVal(existing.end_date) : '';

    const buildTeamOptions = (selectedId, emptyText = '未选择') =>
      `<option value="">${escapeHtml(emptyText)}</option>` +
      allTeams
        .map(
          (t) =>
            `<option value="${t.id}" ${Number(selectedId) === t.id ? 'selected' : ''}>${escapeHtml(t.name)}（${escapeHtml(t.category)}）</option>`
        )
        .join('');

    const initType = existing && existing.event_type ? existing.event_type : '新生杯';
    const typeOptions = ARCHIVE_TYPES.includes(initType) ? ARCHIVE_TYPES : [initType, ...ARCHIVE_TYPES];
    const initStatus = existing ? (existing.event_status || '已结束') : '进行中';

    openModal({
      title: isEdit ? '编辑赛事' : '新增赛事',
      bodyHtml: `
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="arTitle">赛事名称 *</label>
            <input type="text" class="form-input" id="arTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年西安交通大学「交大杯」足球联赛" required>
          </div>
          <div class="form-group">
            <label class="form-label">学年 *</label>
            <div style="display:flex;align-items:center;gap:6px;">
              <select class="form-select" id="arYearStart" style="flex:1;">
                ${yearOpts.map((y) => `<option value="${y}" ${y === initYearStart ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
              <span style="font-weight:700;color:var(--text-muted);">-</span>
              <select class="form-select" id="arYearEnd" style="flex:1;">
                ${yearOpts.map((y) => `<option value="${y}" ${y === initYearEnd ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
              <span style="font-size:13.5px;font-weight:600;color:var(--text-secondary);white-space:nowrap;">学年</span>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="arTitleEn">赛事英文名</label>
          <input type="text" class="form-input" id="arTitleEn" value="${escapeHtml(existing ? existing.title_en || '' : '')}" placeholder="可选，英文模式下显示，如：2026 XJTU Cup Football League">
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="arDate">开始日期 *</label>
            <input type="date" class="form-input" id="arDate" value="${escapeHtml(initStartDate)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="arEndDate">结束日期</label>
            <input type="date" class="form-input" id="arEndDate" value="${escapeHtml(initEndDate)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="arType">赛事类别</label>
            <select class="form-select" id="arType">
              ${typeOptions
                .map((t) => `<option value="${escapeHtml(t)}" ${initType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="arStatus">赛事状态 *</label>
            <select class="form-select" id="arStatus">
              <option value="进行中" ${initStatus === '进行中' ? 'selected' : ''}>进行中</option>
              <option value="已结束" ${initStatus !== '进行中' ? 'selected' : ''}>已结束</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="arHalfTime">半场时间（分钟）</label>
            <input type="number" min="5" max="90" class="form-input" id="arHalfTime" value="${existing && existing.half_time_minutes !== undefined ? Number(existing.half_time_minutes) : 45}" placeholder="默认 45">
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="arGroupAdvance">小组前 N 名晋级</label>
            <input type="number" min="0" max="16" class="form-input" id="arGroupAdvance" value="${existing && existing.group_advance_count !== undefined ? Number(existing.group_advance_count) : 2}" placeholder="0 表示关闭">
          </div>
          <div class="form-group">
            <label class="form-label" for="arYellowSuspend">累计黄牌停赛阈值</label>
            <input type="number" min="0" max="10" class="form-input" id="arYellowSuspend" value="${existing && existing.yellow_suspend_threshold !== undefined ? Number(existing.yellow_suspend_threshold) : 2}" placeholder="默认 2，0 关闭">
          </div>
          <div class="form-group">
            <label class="form-label" for="arCampus">校区 / 场地</label>
            <input type="text" class="form-input" id="arCampus" value="${escapeHtml(existing ? existing.campus : '兴庆校区 / 创新港校区')}">
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="arChampTeamId">冠军球队</label>
            <select class="form-select" id="arChampTeamId">${buildTeamOptions(existing ? existing.champion_team_id : 0, '暂未决出')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="arRunnerTeamId">亚军球队</label>
            <select class="form-select" id="arRunnerTeamId">${buildTeamOptions(existing ? existing.runner_up_team_id : 0, '暂未决出')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="arThirdTeamId">季军球队</label>
            <select class="form-select" id="arThirdTeamId">${buildTeamOptions(existing ? existing.third_place_team_id : 0, '暂未决出')}</select>
          </div>
        </div>

        <div style="padding:12px 14px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);margin-bottom:16px;">
          <div style="font-size:13.5px;font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:10px;">个人奖项</div>
          <div class="form-row-2" style="margin-bottom:10px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="arGbTeamId">🥇 金靴奖 · 所属球队</label>
              <select class="form-select" id="arGbTeamId">${buildTeamOptions(existing ? existing.golden_boot_team_id : 0, '请选择球队...')}</select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="arGbPlayerId">🥇 金靴奖 · 获奖球员</label>
              <select class="form-select" id="arGbPlayerId"><option value="">请先选择球队</option></select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="arFmvpTeamId">🌟 FMVP · 所属球队</label>
              <select class="form-select" id="arFmvpTeamId">${buildTeamOptions(existing ? existing.fmvp_team_id : 0, '请选择球队...')}</select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="arFmvpPlayerId">🌟 FMVP · 获奖球员</label>
              <select class="form-select" id="arFmvpPlayerId"><option value="">请先选择球队</option></select>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">封面图片</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.cover_image) || '/assets/hero-default.svg')}" alt="封面预览" class="upload-thumb upload-thumb-wide" id="arCoverPreview">
            <input type="file" id="arCoverInput" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="arCoverUrl" value="${escapeHtml(existing ? existing.cover_image : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="arCoverUploadBtn">上传封面</button>
              <button type="button" class="btn btn-ghost btn-sm" id="arCoverClearBtn">清除</button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">回顾正文</label>
          <div id="arEditorMount"></div>
        </div>

        <div class="form-group">
          <label class="form-label">比赛照片集</label>
          <div>
            <input type="file" id="arGalleryInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="arGalleryAddBtn">+ 添加照片</button>
          </div>
          <div class="gallery-edit-list" id="arGalleryList"></div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="arExtLabel">外链按钮文字</label>
            <input type="text" class="form-input" id="arExtLabel" value="${escapeHtml(existing ? existing.external_media_label : '')}" placeholder="如：查看高清原图 / B站集锦">
          </div>
          <div class="form-group">
            <label class="form-label" for="arExtUrl">外链地址</label>
            <input type="url" class="form-input" id="arExtUrl" value="${escapeHtml(existing ? existing.external_media_url : '')}" placeholder="https://...">
          </div>
        </div>

        <div class="form-group">
          <label class="checkbox-inline">
            <input type="checkbox" id="arFeatured" ${existing && existing.is_featured ? 'checked' : ''}> 首页推荐
          </label>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="arCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="arSaveBtn">${isEdit ? '保存修改' : '保存记录'}</button>
      `,
    });

    const editor = window.RichEditor.create(
      document.getElementById('arEditorMount'),
      existing ? existing.content_html : '<p></p>'
    );

    const yearStartSel = document.getElementById('arYearStart');
    const yearEndSel = document.getElementById('arYearEnd');
    yearStartSel.addEventListener('change', () => {
      const nextEnd = String(parseInt(yearStartSel.value, 10) + 1);
      if (Array.from(yearEndSel.options).some((o) => o.value === nextEnd)) {
        yearEndSel.value = nextEnd;
      }
    });

    function populateTeamPlayersSelect(teamSelId, playerSelId, initialPlayerId) {
      const tSel = document.getElementById(teamSelId);
      const pSel = document.getElementById(playerSelId);
      const tid = Number(tSel.value || 0);
      if (!tid) {
        pSel.innerHTML = '<option value="">请先选择球队</option>';
        return;
      }
      const list = [];
      const seen = new Set();
      (rosterByTeam.get(tid) || []).forEach((rp) => {
        if (!seen.has(rp.player_id)) {
          seen.add(rp.player_id);
          list.push({ id: rp.player_id, name: rp.player_name, num: rp.jersey_number });
        }
      });
      allPlayers.forEach((p) => {
        const belongs =
          p.college_team_id === tid ||
          p.hometown_team_id === tid ||
          (Array.isArray(p.hometown_team_ids) && p.hometown_team_ids.includes(tid));
        if (belongs && !seen.has(p.id)) {
          seen.add(p.id);
          list.push({ id: p.id, name: p.name, num: p.jersey_number });
        }
      });
      if (!list.length) {
        pSel.innerHTML = '<option value="">该球队暂无球员</option>';
        return;
      }
      pSel.innerHTML =
        '<option value="">请选择球员...</option>' +
        list
          .map(
            (p) =>
              `<option value="${p.id}" ${Number(initialPlayerId) === p.id ? 'selected' : ''}>${p.num ? `${escapeHtml(p.num)} ` : ''}${escapeHtml(p.name)}</option>`
          )
          .join('');
    }

    populateTeamPlayersSelect('arGbTeamId', 'arGbPlayerId', existing ? existing.golden_boot_player_id : 0);
    populateTeamPlayersSelect('arFmvpTeamId', 'arFmvpPlayerId', existing ? existing.fmvp_player_id : 0);
    document.getElementById('arGbTeamId').addEventListener('change', () => populateTeamPlayersSelect('arGbTeamId', 'arGbPlayerId', 0));
    document.getElementById('arFmvpTeamId').addEventListener('change', () => populateTeamPlayersSelect('arFmvpTeamId', 'arFmvpPlayerId', 0));

    const coverInput = document.getElementById('arCoverInput');
    document.getElementById('arCoverUploadBtn').addEventListener('click', () => {
      coverInput.value = '';
      coverInput.click();
    });
    document.getElementById('arCoverClearBtn').addEventListener('click', () => {
      document.getElementById('arCoverUrl').value = '';
      document.getElementById('arCoverPreview').src = '/assets/hero-default.svg';
    });
    coverInput.addEventListener('change', async () => {
      const file = coverInput.files && coverInput.files[0];
      if (!file) return;
      try {
        const res = await uploadImageWithCompress(file, 1600, { aspect: 16 / 9, title: '裁剪赛事封面' });
        document.getElementById('arCoverUrl').value = res.url;
        document.getElementById('arCoverPreview').src = res.url;
        showToast('封面上传成功', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '封面上传失败', 'error');
      }
    });

    function renderGalleryEditor() {
      const box = document.getElementById('arGalleryList');
      if (!gallery.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);grid-column:1/-1;">暂未添加图集照片</div>';
        return;
      }
      box.innerHTML = gallery
        .map(
          (g, idx) => `
        <div class="gallery-edit-item">
          <img src="${escapeHtml(g.url)}" alt="图集预览">
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
            <input type="text" class="form-input" data-gal-caption="${idx}" value="${escapeHtml(g.caption || '')}" placeholder="照片说明（可选）" style="padding:5px 8px;font-size:12.5px;">
            <div>
              <button type="button" class="btn btn-danger-outline btn-sm" data-gal-del="${idx}" style="padding:3px 8px;font-size:12px;">移除</button>
            </div>
          </div>
        </div>
      `
        )
        .join('');

      box.querySelectorAll('[data-gal-caption]').forEach((inp) => {
        inp.addEventListener('input', () => {
          gallery[Number(inp.getAttribute('data-gal-caption'))].caption = inp.value;
        });
      });
      box.querySelectorAll('[data-gal-del]').forEach((b) => {
        b.addEventListener('click', () => {
          gallery.splice(Number(b.getAttribute('data-gal-del')), 1);
          renderGalleryEditor();
        });
      });
    }
    renderGalleryEditor();

    const galInput = document.getElementById('arGalleryInput');
    document.getElementById('arGalleryAddBtn').addEventListener('click', () => {
      galInput.value = '';
      galInput.click();
    });
    galInput.addEventListener('change', async () => {
      const files = Array.from(galInput.files || []);
      if (!files.length) return;
      let uploaded = 0;
      for (const file of files) {
        try {
          const res = await uploadImageWithCompress(file, 1600, { aspect: null, title: `裁剪图集照片：${file.name}` });
          gallery.push({ url: res.url, caption: '' });
          uploaded += 1;
        } catch (err) {
          if (err && err.cancelled) continue;
          showToast(`${file.name} 上传失败：${err.message}`, 'error');
        }
      }
      renderGalleryEditor();
      if (uploaded > 0) showToast(`已成功上传 ${uploaded} 张照片`, 'success');
    });

    document.getElementById('arCancelBtn').addEventListener('click', closeModal);
    document.getElementById('arSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('arSaveBtn');
      const payload = {
        academic_year: `${document.getElementById('arYearStart').value}-${document.getElementById('arYearEnd').value}学年`,
        event_type: document.getElementById('arType').value,
        event_status: document.getElementById('arStatus').value,
        half_time_minutes: Math.max(5, Math.min(90, parseInt(document.getElementById('arHalfTime').value || '45', 10) || 45)),
        group_advance_count: Math.max(0, Math.min(16, parseInt(document.getElementById('arGroupAdvance').value || '0', 10) || 0)),
        yellow_suspend_threshold: Math.max(0, Math.min(10, parseInt(document.getElementById('arYellowSuspend').value || '0', 10) || 0)),
        title: document.getElementById('arTitle').value.trim(),
        title_en: document.getElementById('arTitleEn').value.trim(),
        event_date: document.getElementById('arDate').value.trim(),
        end_date: document.getElementById('arEndDate').value.trim(),
        campus: document.getElementById('arCampus').value.trim(),
        champion_team_id: document.getElementById('arChampTeamId').value || null,
        runner_up_team_id: document.getElementById('arRunnerTeamId').value || null,
        third_place_team_id: document.getElementById('arThirdTeamId').value || null,
        golden_boot_team_id: document.getElementById('arGbTeamId').value || null,
        golden_boot_player_id: document.getElementById('arGbPlayerId').value || null,
        fmvp_team_id: document.getElementById('arFmvpTeamId').value || null,
        fmvp_player_id: document.getElementById('arFmvpPlayerId').value || null,
        cover_image: document.getElementById('arCoverUrl').value.trim(),
        content_html: editor.getHtml(),
        gallery,
        external_media_label: document.getElementById('arExtLabel').value.trim(),
        external_media_url: document.getElementById('arExtUrl').value.trim(),
        is_featured: document.getElementById('arFeatured').checked,
      };

      btn.disabled = true;
      try {
        if (isEdit) {
          await apiFetch(`/api/admin/archives/${existing.id}`, { method: 'PUT', body: payload });
          showToast('赛事已更新', 'success');
        } else {
          await apiFetch('/api/admin/archives', { method: 'POST', body: payload });
          showToast('赛事已保存', 'success');
        }
        closeModal();
        if (state.activeTab === 'archives') {
          const qEl = document.getElementById('adminArchSearch');
          const tEl = document.getElementById('adminArchTypeFilter');
          const yEl = document.getElementById('adminArchYearFilter');
          const sEl = document.getElementById('adminArchStatusFilter');
          renderArchivesPanel(
            qEl ? qEl.value.trim() : '',
            tEl ? tEl.value : '全部',
            yEl ? yEl.value : '全部',
            sEl ? sEl.value : '全部'
          );
        } else {
          renderDashboard();
        }
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 5. 协会与站点设置（高级管理员） ==================== */
  async function renderSettingsPanel() {
    const data = await apiFetch('/api/admin/system/settings');
    const s = data.settings || {};
    state.settings = s;
    if (s.logo_url) applyAdminLogo(s.logo_url);

    let depts = Array.isArray(s.about_departments_list) ? s.about_departments_list.map((d) => ({ ...d })) : [];
    let friendlyLinks = Array.isArray(s.friendly_links_list) ? s.friendly_links_list.map((l) => ({ ...l })) : [];
    let headerExtraLogos = Array.isArray(s.header_extra_logos_list)
      ? s.header_extra_logos_list.map((b) => ({ ...b }))
      : [];
    const headerBgColor = /^#[0-9a-fA-F]{6}$/.test(s.header_bg_color || '') ? s.header_bg_color : '#ffffff';
    const parseHexRgb = (hex) => {
      let raw = String(hex || '').trim().replace(/^#/, '');
      if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
      if (!/^[0-9a-fA-F]{6}$/.test(raw)) return { r: 255, g: 255, b: 255 };
      return {
        r: parseInt(raw.slice(0, 2), 16),
        g: parseInt(raw.slice(2, 4), 16),
        b: parseInt(raw.slice(4, 6), 16),
      };
    };
    const isHexDark = (hex) => {
      const { r, g, b } = parseHexRgb(hex);
      return 0.299 * r + 0.587 * g + 0.114 * b < 150;
    };
    let detectedHeaderBgDark = s.header_bg_image
      ? s.header_bg_dark === 'true' || isHexDark(headerBgColor)
      : isHexDark(headerBgColor);

    adminContent.innerHTML = `
      <div class="sticky-action-bar">
        <div class="sticky-bar-group">
          <strong style="font-size:14.5px;color:var(--xjtu-blue-dark);">协会与站点设置</strong>
        </div>
        <div class="sticky-bar-group">
          <button type="button" class="btn btn-primary" id="saveSettingsBtn">保存全部设置</button>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">品牌与默认展示</h2>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">足协会徽 Logo</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.logo_url || '/assets/logo-default.svg')}" alt="Logo" class="upload-thumb" id="stLogoPrev">
                <input type="hidden" id="stLogoUrl" value="${escapeHtml(s.logo_url || '/assets/logo-default.svg')}">
                <input type="file" id="stLogoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" id="stLogoBtn">上传会徽</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="stLogoReset">恢复默认</button>
                </div>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">协会名称图片</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.name_image_url || '/assets/name-default.svg')}" alt="协会名称图" class="upload-thumb-name" id="stNameImgPrev">
                <input type="hidden" id="stNameImgUrl" value="${escapeHtml(s.name_image_url || '/assets/name-default.svg')}">
                <input type="file" id="stNameImgFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" id="stNameImgBtn">上传名称图</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="stNameImgReset">恢复默认</button>
                </div>
              </div>
              <div style="margin-top:6px;font-size:12px;color:var(--text-muted);">
                建议上传黑色文字图片
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="stSubtitle">顶部标语</label>
            <input type="text" class="form-input" id="stSubtitle" value="${escapeHtml(s.site_subtitle || '')}">
          </div>

          <!-- 页首会徽横栏背景与右对齐其他标识设置 -->
          <div style="margin:18px 0;padding:16px;border:1px solid var(--border-color);border-radius:var(--radius-md);background:#fafcff;">
            <div style="font-size:14.5px;font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:12px;">页首品牌横栏设置</div>
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">横栏背景色</label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <input type="color" id="stHeaderBgColor" value="${escapeHtml(headerBgColor)}" style="width:46px;height:38px;padding:2px;border:1px solid var(--border-strong);border-radius:6px;background:#fff;cursor:pointer;">
                  <input type="text" class="form-input" id="stHeaderBgColorText" value="${escapeHtml(headerBgColor)}" placeholder="#ffffff" style="width:120px;">
                  <span class="badge ${detectedHeaderBgDark ? 'badge-blue' : 'badge-gray'}" id="stHeaderBgModeBadge">${detectedHeaderBgDark ? '深色背景 · 名称图自动反白' : '浅色背景 · 名称图保持原色'}</span>
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">横栏背景图</label>
                <div class="upload-preview-box" style="padding:8px 10px;">
                  <img src="${escapeHtml(s.header_bg_image || '/assets/hero-default.svg')}" alt="横栏背景预览" class="upload-thumb upload-thumb-wide" id="stHeaderBgImgPrev" style="height:48px;width:96px;${s.header_bg_image ? '' : 'opacity:0.35;'}">
                  <input type="hidden" id="stHeaderBgImgUrl" value="${escapeHtml(s.header_bg_image || '')}">
                  <input type="file" id="stHeaderBgImgFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-outline btn-sm" id="stHeaderBgImgBtn">上传背景图</button>
                    <button type="button" class="btn btn-ghost btn-sm" id="stHeaderBgImgClear">清除</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <label class="form-label" style="margin:0;">页首右侧其他标识</label>
                <div>
                  <input type="file" id="stAddHeaderLogoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                  <button type="button" class="btn btn-outline btn-sm" id="stAddHeaderLogoBtn">+ 上传添加标识</button>
                </div>
              </div>
              <div id="headerExtraLogosList" style="display:flex;flex-direction:column;gap:8px;"></div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">默认首页背景图</label>
            <div class="upload-preview-box">
              <img src="${escapeHtml(s.hero_image_url || '/assets/hero-default.svg')}" alt="Hero" class="upload-thumb upload-thumb-wide" id="stHeroPrev">
              <input type="hidden" id="stHeroUrl" value="${escapeHtml(s.hero_image_url || '/assets/hero-default.svg')}">
              <input type="file" id="stHeroFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
              <div style="display:flex;flex-direction:column;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" id="stHeroBtn">上传背景图</button>
                <button type="button" class="btn btn-ghost btn-sm" id="stHeroReset">恢复默认</button>
              </div>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stHeroTitle">默认背景标题</label>
              <input type="text" class="form-input" id="stHeroTitle" value="${escapeHtml(s.hero_title || '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stHeroDesc">默认背景简介</label>
              <input type="text" class="form-input" id="stHeroDesc" value="${escapeHtml(s.hero_desc || '')}">
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">协会概况内容</h2>
        </div>
        <div class="panel-body">
          <div class="form-group">
            <label class="form-label">协会简介</label>
            <div id="stIntroEditor"></div>
          </div>
          <div class="form-group">
            <label class="form-label">会史沿革</label>
            <div id="stHistoryEditor"></div>
          </div>

          <div class="form-group" style="margin-top:20px;padding-top:16px;border-top:1px dashed var(--border-color);margin-bottom:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <label class="form-label" style="margin:0;">部门架构</label>
              <button type="button" class="btn btn-outline btn-sm" id="addDeptBtn">+ 新增部门</button>
            </div>
            <div id="deptEditorList" style="display:flex;flex-direction:column;gap:10px;"></div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">底部友情链接</h2>
          <button type="button" class="btn btn-outline btn-sm" id="addFriendLinkBtn">+ 新增链接</button>
        </div>
        <div class="panel-body">
          <div id="friendLinkEditorList" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">主页「加入我们」</h2>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stRecruitTitle">模块标题</label>
              <input type="text" class="form-input" id="stRecruitTitle" value="${escapeHtml(s.recruit_title || '加入我们')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stRecruitUrl">招新问卷链接</label>
              <input type="url" class="form-input" id="stRecruitUrl" value="${escapeHtml(s.recruit_link_url || '')}" placeholder="留空则不显示跳转按钮">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stRecruitLabel">按钮文字</label>
              <input type="text" class="form-input" id="stRecruitLabel" value="${escapeHtml(s.recruit_link_label || '前往招新问卷')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stRecruitDesc">引导文字</label>
              <input type="text" class="form-input" id="stRecruitDesc" value="${escapeHtml(s.recruit_desc || '')}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">微信公众号二维码</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.qr_wechat_url || '/assets/qr-placeholder.svg')}" alt="微信二维码" class="upload-thumb" id="stQrWxPrev">
                <input type="hidden" id="stQrWxUrl" value="${escapeHtml(s.qr_wechat_url || '/assets/qr-placeholder.svg')}">
                <input type="file" id="stQrWxFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" class="form-input" id="stQrWxLabel" value="${escapeHtml(s.qr_wechat_label || '')}" placeholder="二维码标题">
                  <button type="button" class="btn btn-outline btn-sm" id="stQrWxBtn">上传二维码</button>
                </div>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">招新交流群二维码</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}" alt="招新群二维码" class="upload-thumb" id="stQrGrpPrev">
                <input type="hidden" id="stQrGrpUrl" value="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}">
                <input type="file" id="stQrGrpFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" class="form-input" id="stQrGrpLabel" value="${escapeHtml(s.qr_group_label || '')}" placeholder="二维码标题">
                  <button type="button" class="btn btn-outline btn-sm" id="stQrGrpBtn">上传二维码</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">底部「联系我们」与平台链接</h2>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stAddress">办公地点</label>
              <input type="text" class="form-input" id="stAddress" value="${escapeHtml(s.contact_address || '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stEmail">联系邮箱</label>
              <input type="text" class="form-input" id="stEmail" value="${escapeHtml(s.contact_email || '')}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stBilibiliUrl">哔哩哔哩主页链接</label>
              <input type="url" class="form-input" id="stBilibiliUrl" value="${escapeHtml(s.social_bilibili_url || '')}" placeholder="https://space.bilibili.com/...">
            </div>
            <div class="form-group">
              <label class="form-label" for="stDouyinUrl">抖音主页链接</label>
              <input type="url" class="form-input" id="stDouyinUrl" value="${escapeHtml(s.social_douyin_url || '')}" placeholder="https://www.douyin.com/user/...">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stGithubUrl">GitHub 仓库链接</label>
              <input type="url" class="form-input" id="stGithubUrl" value="${escapeHtml(s.social_github_url || '')}" placeholder="https://github.com/...">
            </div>
            <div class="form-group">
              <label class="form-label" for="stExtra">补充联系信息</label>
              <input type="text" class="form-input" id="stExtra" value="${escapeHtml(s.contact_extra || '')}" placeholder="如 QQ 群号等">
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="stCopyright">页脚版权文字</label>
            <input type="text" class="form-input" id="stCopyright" value="${escapeHtml(s.footer_copyright || '')}">
          </div>
        </div>
      </div>
    `;

    const introEditor = window.RichEditor.create(document.getElementById('stIntroEditor'), s.about_intro || '');
    const historyEditor = window.RichEditor.create(document.getElementById('stHistoryEditor'), s.about_history || '');

    function bindImgUploader(btnId, fileId, urlId, prevId, maxEdge, onSuccess, cropOpts = null) {
      const fileEl = document.getElementById(fileId);
      document.getElementById(btnId).addEventListener('click', () => {
        fileEl.value = '';
        fileEl.click();
      });
      fileEl.addEventListener('change', async () => {
        const file = fileEl.files && fileEl.files[0];
        if (!file) return;
        try {
          const res = await uploadImageWithCompress(file, maxEdge, cropOpts);
          document.getElementById(urlId).value = res.url;
          document.getElementById(prevId).src = res.url;
          if (typeof onSuccess === 'function') onSuccess(res.url);
          showToast('上传成功，请点击顶部「保存全部设置」生效', 'success');
        } catch (err) {
          if (err && err.cancelled) return;
          showToast(err.message || '上传失败', 'error');
        }
      });
    }

    const bgColorPicker = document.getElementById('stHeaderBgColor');
    const bgColorText = document.getElementById('stHeaderBgColorText');
    const bgModeBadge = document.getElementById('stHeaderBgModeBadge');
    const updateHeaderBgBadgeUI = (isDark) => {
      detectedHeaderBgDark = Boolean(isDark);
      if (!bgModeBadge) return;
      bgModeBadge.className = `badge ${detectedHeaderBgDark ? 'badge-blue' : 'badge-gray'}`;
      bgModeBadge.textContent = detectedHeaderBgDark ? '深色背景 · 名称图自动反白' : '浅色背景 · 名称图保持原色';
    };
    const refreshHeaderBgDetection = () => {
      const curColor = (bgColorText.value || '').trim() || '#ffffff';
      const curImg = (document.getElementById('stHeaderBgImgUrl').value || '').trim();
      const colorDark = isHexDark(curColor);
      if (!curImg) {
        updateHeaderBgBadgeUI(colorDark);
        return;
      }
      const probe = new Image();
      if (/^https?:\/\//i.test(curImg) && !curImg.startsWith(window.location.origin)) {
        probe.crossOrigin = 'anonymous';
      }
      probe.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const cw = 32;
          const ch = 16;
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (!ctx) return updateHeaderBgBadgeUI(colorDark);
          const bgRgb = parseHexRgb(curColor);
          ctx.fillStyle = `rgb(${bgRgb.r},${bgRgb.g},${bgRgb.b})`;
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(probe, 0, 0, cw, ch);
          const sampleW = Math.max(1, Math.round(cw * 0.6));
          const pixels = ctx.getImageData(0, 0, sampleW, ch).data;
          let sum = 0;
          const count = pixels.length / 4;
          for (let i = 0; i < pixels.length; i += 4) {
            sum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
          }
          updateHeaderBgBadgeUI(count > 0 ? sum / count < 150 : colorDark);
        } catch (_) {
          updateHeaderBgBadgeUI(colorDark);
        }
      };
      probe.onerror = () => updateHeaderBgBadgeUI(colorDark);
      probe.src = curImg;
    };

    bindImgUploader('stLogoBtn', 'stLogoFile', 'stLogoUrl', 'stLogoPrev', 512, (url) => applyAdminLogo(url), { aspect: 1, title: '裁剪协会会徽' });
    bindImgUploader('stNameImgBtn', 'stNameImgFile', 'stNameImgUrl', 'stNameImgPrev', 1600, null, { aspect: null, title: '裁剪协会名称图片' });
    bindImgUploader('stHeaderBgImgBtn', 'stHeaderBgImgFile', 'stHeaderBgImgUrl', 'stHeaderBgImgPrev', 1920, () => {
      const p = document.getElementById('stHeaderBgImgPrev');
      if (p) p.style.opacity = '1';
      refreshHeaderBgDetection();
    }, { aspect: null, title: '裁剪页首背景图片' });
    bindImgUploader('stHeroBtn', 'stHeroFile', 'stHeroUrl', 'stHeroPrev', 1920, null, { aspect: 16 / 9, title: '裁剪默认展板底图' });
    bindImgUploader('stQrWxBtn', 'stQrWxFile', 'stQrWxUrl', 'stQrWxPrev', 800, null, { aspect: 1, title: '裁剪公众号二维码' });
    bindImgUploader('stQrGrpBtn', 'stQrGrpFile', 'stQrGrpUrl', 'stQrGrpPrev', 800, null, { aspect: 1, title: '裁剪交流群二维码' });

    bgColorPicker.addEventListener('input', () => {
      bgColorText.value = bgColorPicker.value;
      refreshHeaderBgDetection();
    });
    bgColorText.addEventListener('input', () => {
      const val = bgColorText.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        bgColorPicker.value = val;
        refreshHeaderBgDetection();
      }
    });

    document.getElementById('stHeaderBgImgClear').addEventListener('click', () => {
      document.getElementById('stHeaderBgImgUrl').value = '';
      const prev = document.getElementById('stHeaderBgImgPrev');
      prev.src = '/assets/hero-default.svg';
      prev.style.opacity = '0.35';
      refreshHeaderBgDetection();
    });
    refreshHeaderBgDetection();

    function renderHeaderExtraLogosEditor() {
      const box = document.getElementById('headerExtraLogosList');
      if (!headerExtraLogos.length) {
        box.innerHTML = '<div style="font-size:12.5px;color:var(--text-muted);">暂未添加页首右侧其他标识</div>';
        return;
      }
      box.innerHTML = headerExtraLogos
        .map(
          (b, idx) => `
        <div class="identity-edit-file-row" style="margin-bottom:0;background:#fff;">
          <img src="${escapeHtml(b.image_url)}" alt="标识" class="identity-edit-thumb">
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0;">
            <input type="text" class="form-input" data-hl-field="title" data-idx="${idx}" value="${escapeHtml(b.title || '')}" placeholder="标识名称/提示">
            <input type="url" class="form-input" data-hl-field="link_url" data-idx="${idx}" value="${escapeHtml(b.link_url || '')}" placeholder="点击跳转链接（可选）">
          </div>
          <div class="reorder-actions">
            <button type="button" class="btn btn-outline btn-sm" data-hl-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
            <button type="button" class="btn btn-outline btn-sm" data-hl-down="${idx}" ${idx === headerExtraLogos.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-hl-del="${idx}" style="padding:4px 8px;">删除</button>
          </div>
        </div>
      `
        )
        .join('');

      box.querySelectorAll('[data-hl-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          headerExtraLogos[Number(inp.getAttribute('data-idx'))][inp.getAttribute('data-hl-field')] = inp.value;
        });
      });
      box.querySelectorAll('[data-hl-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(headerExtraLogos, Number(b.getAttribute('data-hl-up')), 'up', e.shiftKey)) return;
          renderHeaderExtraLogosEditor();
          if (e.shiftKey) showToast('已置顶', 'info', 1400);
        });
      });
      box.querySelectorAll('[data-hl-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(headerExtraLogos, Number(b.getAttribute('data-hl-down')), 'down', e.shiftKey)) return;
          renderHeaderExtraLogosEditor();
          if (e.shiftKey) showToast('已置底', 'info', 1400);
        });
      });
      box.querySelectorAll('[data-hl-del]').forEach((b) => {
        b.addEventListener('click', () => {
          headerExtraLogos.splice(Number(b.getAttribute('data-hl-del')), 1);
          renderHeaderExtraLogosEditor();
        });
      });
    }
    renderHeaderExtraLogosEditor();

    const addHlFile = document.getElementById('stAddHeaderLogoFile');
    document.getElementById('stAddHeaderLogoBtn').addEventListener('click', () => {
      addHlFile.value = '';
      addHlFile.click();
    });
    addHlFile.addEventListener('change', async () => {
      const f = addHlFile.files && addHlFile.files[0];
      if (!f) return;
      try {
        const res = await uploadImageWithCompress(f, 800, { aspect: 1, title: '裁剪页首扩展标识' });
        headerExtraLogos.push({
          image_url: res.url,
          title: (res.originalName || f.name || '').replace(/\.[^.]+$/, ''),
          link_url: '',
        });
        renderHeaderExtraLogosEditor();
        showToast('标识上传成功，请点击顶部「保存全部设置」生效', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '上传失败', 'error');
      }
    });

    document.getElementById('stLogoReset').addEventListener('click', () => {
      document.getElementById('stLogoUrl').value = '/assets/logo-default.svg';
      document.getElementById('stLogoPrev').src = '/assets/logo-default.svg';
      applyAdminLogo('/assets/logo-default.svg');
    });
    document.getElementById('stNameImgReset').addEventListener('click', () => {
      document.getElementById('stNameImgUrl').value = '/assets/name-default.svg';
      document.getElementById('stNameImgPrev').src = '/assets/name-default.svg';
    });
    document.getElementById('stHeroReset').addEventListener('click', () => {
      document.getElementById('stHeroUrl').value = '/assets/hero-default.svg';
      document.getElementById('stHeroPrev').src = '/assets/hero-default.svg';
    });

    function renderDeptsEditor() {
      const container = document.getElementById('deptEditorList');
      if (!depts.length) {
        container.innerHTML = '<div style="font-size:13px;color:var(--text-muted);">暂未添加部门</div>';
        return;
      }
      container.innerHTML = depts
        .map(
          (d, idx) => `
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:12px;background:#fafcff;">
          <div class="form-row-2" style="margin-bottom:8px;">
            <input type="text" class="form-input" data-dept-field="name" data-idx="${idx}" value="${escapeHtml(d.name || '')}" placeholder="部门名称（如 竞赛部）">
            <input type="text" class="form-input" data-dept-field="duty" data-idx="${idx}" value="${escapeHtml(d.duty || '')}" placeholder="核心职责">
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" class="form-input" data-dept-field="desc" data-idx="${idx}" value="${escapeHtml(d.desc || '')}" placeholder="工作说明">
            <div class="reorder-actions">
              <button type="button" class="btn btn-outline btn-sm" data-dept-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
              <button type="button" class="btn btn-outline btn-sm" data-dept-down="${idx}" ${idx === depts.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-dept-del="${idx}" style="padding:4px 8px;">删除</button>
            </div>
          </div>
        </div>
      `
        )
        .join('');

      container.querySelectorAll('[data-dept-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const i = Number(inp.getAttribute('data-idx'));
          const field = inp.getAttribute('data-dept-field');
          depts[i][field] = inp.value;
        });
      });
      container.querySelectorAll('[data-dept-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(depts, Number(b.getAttribute('data-dept-up')), 'up', e.shiftKey)) return;
          renderDeptsEditor();
          if (e.shiftKey) showToast('已置顶', 'info', 1400);
        });
      });
      container.querySelectorAll('[data-dept-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(depts, Number(b.getAttribute('data-dept-down')), 'down', e.shiftKey)) return;
          renderDeptsEditor();
          if (e.shiftKey) showToast('已置底', 'info', 1400);
        });
      });
      container.querySelectorAll('[data-dept-del]').forEach((b) => {
        b.addEventListener('click', () => {
          depts.splice(Number(b.getAttribute('data-dept-del')), 1);
          renderDeptsEditor();
        });
      });
    }
    renderDeptsEditor();

    document.getElementById('addDeptBtn').addEventListener('click', () => {
      depts.push({ name: '', duty: '', desc: '' });
      renderDeptsEditor();
    });

    function renderFriendlyLinksEditor() {
      const container = document.getElementById('friendLinkEditorList');
      if (!friendlyLinks.length) {
        container.innerHTML = '<div style="font-size:13px;color:var(--text-muted);">暂未添加友情链接</div>';
        return;
      }
      container.innerHTML = friendlyLinks
        .map(
          (lk, idx) => `
        <div class="friend-link-row">
          <input type="text" class="form-input" data-fl-field="name" data-idx="${idx}" value="${escapeHtml(lk.name || '')}" placeholder="链接名称">
          <input type="url" class="form-input" data-fl-field="url" data-idx="${idx}" value="${escapeHtml(lk.url || '')}" placeholder="https://...">
          <div class="reorder-actions">
            <button type="button" class="btn btn-outline btn-sm" data-fl-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
            <button type="button" class="btn btn-outline btn-sm" data-fl-down="${idx}" ${idx === friendlyLinks.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-fl-del="${idx}" style="padding:4px 8px;">删除</button>
          </div>
        </div>
      `
        )
        .join('');

      container.querySelectorAll('[data-fl-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const i = Number(inp.getAttribute('data-idx'));
          const field = inp.getAttribute('data-fl-field');
          friendlyLinks[i][field] = inp.value;
        });
      });
      container.querySelectorAll('[data-fl-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(friendlyLinks, Number(b.getAttribute('data-fl-up')), 'up', e.shiftKey)) return;
          renderFriendlyLinksEditor();
          if (e.shiftKey) showToast('已置顶', 'info', 1400);
        });
      });
      container.querySelectorAll('[data-fl-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          if (!reorderArray(friendlyLinks, Number(b.getAttribute('data-fl-down')), 'down', e.shiftKey)) return;
          renderFriendlyLinksEditor();
          if (e.shiftKey) showToast('已置底', 'info', 1400);
        });
      });
      container.querySelectorAll('[data-fl-del]').forEach((b) => {
        b.addEventListener('click', () => {
          friendlyLinks.splice(Number(b.getAttribute('data-fl-del')), 1);
          renderFriendlyLinksEditor();
        });
      });
    }
    renderFriendlyLinksEditor();

    document.getElementById('addFriendLinkBtn').addEventListener('click', () => {
      friendlyLinks.push({ name: '', url: 'https://' });
      renderFriendlyLinksEditor();
    });

    async function saveAllSettings() {
      const logoUrl = document.getElementById('stLogoUrl').value.trim();
      const chosenBgColor = document.getElementById('stHeaderBgColorText').value.trim() || '#ffffff';
      const chosenBgImg = document.getElementById('stHeaderBgImgUrl').value.trim();
      const payload = {
        site_subtitle: document.getElementById('stSubtitle').value.trim(),
        logo_url: logoUrl,
        name_image_url: document.getElementById('stNameImgUrl').value.trim(),
        header_bg_color: chosenBgColor,
        header_bg_image: chosenBgImg,
        header_bg_dark: detectedHeaderBgDark ? 'true' : 'false',
        header_bg_dark_key: `${chosenBgColor}|${chosenBgImg}`,
        header_extra_logos_list: headerExtraLogos,
        footer_name_invert: 'true',
        hero_image_url: document.getElementById('stHeroUrl').value.trim(),
        hero_title: document.getElementById('stHeroTitle').value.trim(),
        hero_desc: document.getElementById('stHeroDesc').value.trim(),
        about_intro: introEditor.getHtml(),
        about_history: historyEditor.getHtml(),
        about_departments_list: depts,
        friendly_links_list: friendlyLinks,
        social_bilibili_url: document.getElementById('stBilibiliUrl').value.trim(),
        social_douyin_url: document.getElementById('stDouyinUrl').value.trim(),
        social_github_url: document.getElementById('stGithubUrl').value.trim(),
        recruit_title: document.getElementById('stRecruitTitle').value.trim(),
        recruit_link_url: document.getElementById('stRecruitUrl').value.trim(),
        recruit_link_label: document.getElementById('stRecruitLabel').value.trim(),
        recruit_desc: document.getElementById('stRecruitDesc').value.trim(),
        qr_wechat_url: document.getElementById('stQrWxUrl').value.trim(),
        qr_wechat_label: document.getElementById('stQrWxLabel').value.trim(),
        qr_group_url: document.getElementById('stQrGrpUrl').value.trim(),
        qr_group_label: document.getElementById('stQrGrpLabel').value.trim(),
        contact_address: document.getElementById('stAddress').value.trim(),
        contact_email: document.getElementById('stEmail').value.trim(),
        contact_extra: document.getElementById('stExtra').value.trim(),
        footer_copyright: document.getElementById('stCopyright').value.trim(),
      };

      try {
        await apiFetch('/api/admin/system/settings', { method: 'PUT', body: payload });
        applyAdminLogo(logoUrl);
        showToast('站点设置已保存', 'success');
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    }

    document.getElementById('saveSettingsBtn').addEventListener('click', saveAllSettings);
  }

  /* ==================== 5.2 协会领导（历届主席团部长团）独立管理 ==================== */
  async function renderLeadershipPanel() {
    const data = await apiFetch('/api/admin/system/leadership');
    let terms = Array.isArray(data.terms)
      ? data.terms.map((t) => ({
          term: t.term || '',
          year_range: t.year_range || '',
          note: t.note || '',
          members: Array.isArray(t.members) ? t.members.map((m) => ({ role: m.role || '', name: m.name || '' })) : [],
        }))
      : [];

    // 按对象引用记录展开状态（默认全部折叠，方便大量届次快速浏览；排序时展开状态跟随项目移动）
    let expandedTerms = new WeakSet();

    function copyRolesFromTerm(sourceIdx) {
      const src = terms[sourceIdx];
      if (!src || !Array.isArray(src.members)) return [];
      return src.members.map((m) => ({ role: m.role || '', name: '' }));
    }

    function renderTermsUI() {
      const templateOptionsHtml = terms
        .map((t, idx) => `<option value="${idx}">使用模板：${escapeHtml(t.term || `第${idx + 1}届`)}（${t.members.length} 职位）</option>`)
        .join('');

      adminContent.innerHTML = `
        <div class="sticky-action-bar">
          <div class="sticky-bar-group">
            <strong style="font-size:14.5px;color:var(--xjtu-blue-dark);">共 ${terms.length} 届</strong>
            ${
              terms.length
                ? `<button type="button" class="btn btn-outline btn-sm" id="expandAllTermsBtn">全部展开</button>
                   <button type="button" class="btn btn-outline btn-sm" id="collapseAllTermsBtn">全部收起</button>`
                : ''
            }
          </div>
          <div class="sticky-bar-group">
            ${
              terms.length
                ? `<select class="form-select" id="newTermTemplateSelect" style="width:210px;padding:6px 10px;font-size:13px;">
                    <option value="">新增方式：空白届次</option>
                    ${templateOptionsHtml}
                  </select>`
                : ''
            }
            <button type="button" class="btn btn-green btn-sm" id="addTermBtn">+ 新增届次</button>
            <button type="button" class="btn btn-primary" id="saveLeadershipBtn">保存全部</button>
          </div>
        </div>

        ${
          terms.length
            ? terms
                .map((t, tIdx) => {
                  const isOpen = expandedTerms.has(t);
                  const displayTitle = `${t.term || '未命名届次'}${String(t.term || '').includes('主席团') ? '' : '主席团部长团'}`;
                  return `
                <div class="admin-accordion ${isOpen ? 'is-open' : ''}" data-term-acc="${tIdx}">
                  <div class="admin-accordion-head" data-term-toggle="${tIdx}">
                    <div class="admin-accordion-title-area">
                      <span class="admin-accordion-chevron">▸</span>
                      <span class="badge ${tIdx === 0 ? 'badge-blue' : 'badge-gray'}">${tIdx === 0 ? '现任' : '往届'}</span>
                      <strong class="accordion-live-title" style="font-size:15px;color:var(--xjtu-blue);">${escapeHtml(displayTitle)}</strong>
                      <span class="badge badge-gray accordion-live-year ${t.year_range ? '' : 'hidden'}">${escapeHtml(t.year_range || '')}</span>
                      <span class="accordion-meta-count">${t.members.length} 个职位</span>
                    </div>
                    <div class="admin-accordion-actions">
                      <button type="button" class="btn btn-outline btn-sm" data-term-up="${tIdx}" ${tIdx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
                      <button type="button" class="btn btn-outline btn-sm" data-term-down="${tIdx}" ${tIdx === terms.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
                      <button type="button" class="btn btn-danger-outline btn-sm" data-term-del="${tIdx}" style="padding:4px 8px;">删除</button>
                    </div>
                  </div>

                  <div class="admin-accordion-body">
                    <div class="form-row-3">
                      <div class="form-group">
                        <label class="form-label">届次 *</label>
                        <input type="text" class="form-input" data-term-field="term" data-tidx="${tIdx}" value="${escapeHtml(t.term)}" placeholder="如：第26届">
                      </div>
                      <div class="form-group">
                        <label class="form-label">任期学年</label>
                        <select class="form-select" data-term-field="year_range" data-tidx="${tIdx}">
                          <option value="">不填写</option>
                          ${(() => {
                            const opts = [];
                            for (let y = 2035; y >= 2000; y--) opts.push(`${y}-${y + 1}学年`);
                            if (t.year_range && !opts.includes(t.year_range)) opts.unshift(t.year_range);
                            return opts
                              .map((v) => `<option value="${escapeHtml(v)}" ${v === t.year_range ? 'selected' : ''}>${escapeHtml(v)}</option>`)
                              .join('');
                          })()}
                        </select>
                      </div>
                      <div class="form-group">
                        <label class="form-label">备注</label>
                        <input type="text" class="form-input" data-term-field="note" data-tidx="${tIdx}" value="${escapeHtml(t.note)}" placeholder="可选">
                      </div>
                    </div>

                    <div style="display:flex;align-items:center;justify-content:space-between;margin:6px 0 10px;gap:8px;flex-wrap:wrap;">
                      <span style="font-size:13.5px;font-weight:700;color:var(--text-primary);">职位与成员</span>
                      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                        ${
                          terms.length > 1
                            ? `<select class="form-select" data-apply-tpl-select="${tIdx}" style="width:155px;padding:4px 8px;font-size:12.5px;">
                                <option value="">使用模板...</option>
                                ${terms
                                  .map((ot, oi) => (oi === tIdx ? '' : `<option value="${oi}">${escapeHtml(ot.term || `第${oi + 1}届`)}</option>`))
                                  .join('')}
                              </select>
                              <button type="button" class="btn btn-outline btn-sm" data-apply-tpl-btn="${tIdx}">套用</button>`
                            : ''
                        }
                        <button type="button" class="btn btn-outline btn-sm" data-add-member="${tIdx}">+ 添加职位</button>
                      </div>
                    </div>

                    <div>
                      ${
                        t.members.length
                          ? t.members
                              .map(
                                (m, mIdx) => `
                            <div class="member-edit-row" style="align-items:start;">
                              <input type="text" class="form-input" data-mfield="role" data-tidx="${tIdx}" data-midx="${mIdx}" value="${escapeHtml(m.role)}" placeholder="职位（如 会长）">
                              <textarea class="form-textarea" rows="2" style="min-height:42px;padding:7px 10px;" data-mfield="name" data-tidx="${tIdx}" data-midx="${mIdx}" placeholder="姓名（多人换行或顿号分隔）">${escapeHtml(m.name)}</textarea>
                              <div class="reorder-actions" style="padding-top:3px;">
                                <button type="button" class="btn btn-outline btn-sm" data-m-up="${tIdx}:${mIdx}" ${mIdx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
                                <button type="button" class="btn btn-outline btn-sm" data-m-down="${tIdx}:${mIdx}" ${mIdx === t.members.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
                                <button type="button" class="btn btn-danger-outline btn-sm" data-m-del="${tIdx}:${mIdx}" style="padding:4px 8px;">删除</button>
                              </div>
                            </div>
                          `
                              )
                              .join('')
                          : '<div style="font-size:13px;color:var(--text-muted);padding:8px 0;">暂无职位成员</div>'
                      }
                    </div>
                  </div>
                </div>
              `;
                })
                .join('')
            : '<div class="panel-card"><div class="panel-body"><div class="empty-state"><div class="empty-state-title">暂无届次记录</div><p style="margin:0;font-size:13px;">点击右上角「+ 新增届次」开始录入</p></div></div></div>'
        }
      `;

      const expAllBtn = document.getElementById('expandAllTermsBtn');
      if (expAllBtn) {
        expAllBtn.addEventListener('click', () => {
          terms.forEach((t) => expandedTerms.add(t));
          renderTermsUI();
        });
      }
      const colAllBtn = document.getElementById('collapseAllTermsBtn');
      if (colAllBtn) {
        colAllBtn.addEventListener('click', () => {
          expandedTerms = new WeakSet();
          renderTermsUI();
        });
      }

      adminContent.querySelectorAll('[data-term-toggle]').forEach((head) => {
        head.addEventListener('click', (e) => {
          if (e.target.closest('.admin-accordion-actions')) return;
          const idx = Number(head.getAttribute('data-term-toggle'));
          const item = terms[idx];
          if (!item) return;
          const acc = head.closest('.admin-accordion');
          if (expandedTerms.has(item)) {
            expandedTerms.delete(item);
            if (acc) acc.classList.remove('is-open');
          } else {
            expandedTerms.add(item);
            if (acc) acc.classList.add('is-open');
          }
        });
      });

      document.getElementById('addTermBtn').addEventListener('click', () => {
        const sel = document.getElementById('newTermTemplateSelect');
        const hasTpl = sel && sel.value !== '';
        let newMembers = [{ role: '会长', name: '' }];
        let tplName = '';
        if (hasTpl) {
          const srcIdx = Number(sel.value);
          if (!Number.isNaN(srcIdx) && terms[srcIdx]) {
            tplName = terms[srcIdx].term || `第${srcIdx + 1}届`;
            const copied = copyRolesFromTerm(srcIdx);
            if (copied.length) newMembers = copied;
          }
        }
        const created = {
          term: '新一届',
          year_range: '',
          note: '',
          members: newMembers,
        };
        terms.unshift(created);
        expandedTerms.add(created);
        renderTermsUI();
        showToast(
          tplName ? `已按「${tplName}」模板新建一届（共 ${newMembers.length} 个职位）` : '已新增届次并展开',
          'success',
          2200
        );
      });

      adminContent.querySelectorAll('[data-apply-tpl-btn]').forEach((b) => {
        b.addEventListener('click', () => {
          const targetIdx = Number(b.getAttribute('data-apply-tpl-btn'));
          const sel = adminContent.querySelector(`[data-apply-tpl-select="${targetIdx}"]`);
          if (!sel || sel.value === '') {
            return showToast('请先选择模板届次', 'warning');
          }
          const srcIdx = Number(sel.value);
          if (!terms[srcIdx]) return;
          if (!window.confirm(`确定将「${terms[srcIdx].term}」的全部职位套用到「${terms[targetIdx].term || '当前届次'}」吗？（原有成员列表将被替换且姓名置空）`)) {
            return;
          }
          terms[targetIdx].members = copyRolesFromTerm(srcIdx);
          renderTermsUI();
          showToast(`已套用「${terms[srcIdx].term}」职位模板`, 'success');
        });
      });

      adminContent.querySelectorAll('[data-term-field]').forEach((inp) => {
        const evName = inp.tagName === 'SELECT' ? 'change' : 'input';
        inp.addEventListener(evName, () => {
          const i = Number(inp.getAttribute('data-tidx'));
          const field = inp.getAttribute('data-term-field');
          terms[i][field] = inp.value;
          const acc = inp.closest('.admin-accordion');
          if (!acc) return;
          if (field === 'term') {
            const titleEl = acc.querySelector('.accordion-live-title');
            if (titleEl) {
              const v = inp.value || '未命名届次';
              titleEl.textContent = `${v}${v.includes('主席团') ? '' : '主席团部长团'}`;
            }
          } else if (field === 'year_range') {
            const yrEl = acc.querySelector('.accordion-live-year');
            if (yrEl) {
              yrEl.textContent = inp.value;
              yrEl.classList.toggle('hidden', !inp.value);
            }
          }
        });
      });

      adminContent.querySelectorAll('[data-mfield]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const ti = Number(inp.getAttribute('data-tidx'));
          const mi = Number(inp.getAttribute('data-midx'));
          terms[ti].members[mi][inp.getAttribute('data-mfield')] = inp.value;
        });
      });

      adminContent.querySelectorAll('[data-term-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!reorderArray(terms, Number(b.getAttribute('data-term-up')), 'up', e.shiftKey)) return;
          renderTermsUI();
          if (e.shiftKey) showToast('已置顶为现任', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-term-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!reorderArray(terms, Number(b.getAttribute('data-term-down')), 'down', e.shiftKey)) return;
          renderTermsUI();
          if (e.shiftKey) showToast('已置底', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-term-del]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const i = Number(b.getAttribute('data-term-del'));
          if (!window.confirm(`确定要删除「${terms[i].term || '该届'}」吗？`)) return;
          terms.splice(i, 1);
          renderTermsUI();
        });
      });

      adminContent.querySelectorAll('[data-add-member]').forEach((b) => {
        b.addEventListener('click', () => {
          const ti = Number(b.getAttribute('data-add-member'));
          terms[ti].members.push({ role: '', name: '' });
          renderTermsUI();
        });
      });
      adminContent.querySelectorAll('[data-m-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          const [ti, mi] = b.getAttribute('data-m-up').split(':').map(Number);
          if (!reorderArray(terms[ti].members, mi, 'up', e.shiftKey)) return;
          renderTermsUI();
          if (e.shiftKey) showToast('职位已置顶', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-m-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          const [ti, mi] = b.getAttribute('data-m-down').split(':').map(Number);
          if (!reorderArray(terms[ti].members, mi, 'down', e.shiftKey)) return;
          renderTermsUI();
          if (e.shiftKey) showToast('职位已置底', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-m-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const [ti, mi] = b.getAttribute('data-m-del').split(':').map(Number);
          terms[ti].members.splice(mi, 1);
          renderTermsUI();
        });
      });

      async function saveTerms() {
        try {
          const openIdxSet = new Set();
          terms.forEach((t, idx) => {
            if (expandedTerms.has(t)) openIdxSet.add(idx);
          });
          const res = await apiFetch('/api/admin/system/leadership', {
            method: 'PUT',
            body: { terms },
          });
          terms = res.terms || terms;
          expandedTerms = new WeakSet();
          terms.forEach((t, idx) => {
            if (openIdxSet.has(idx)) expandedTerms.add(t);
          });
          showToast(res.message || '保存成功', 'success');
          renderTermsUI();
        } catch (err) {
          showToast(err.message || '保存失败', 'error');
        }
      }

      document.getElementById('saveLeadershipBtn').addEventListener('click', saveTerms);
    }

    renderTermsUI();
  }

  /* ==================== 5.3 协会标识（会徽 / 组合规范 / 其他标识）独立管理 ==================== */
  async function renderIdentityPanel() {
    const data = await apiFetch('/api/admin/system/identity');
    const raw = data.config || {};
    const cfg = {
      emblem_desc: raw.emblem_desc || '',
      emblem_files: Array.isArray(raw.emblem_files) ? raw.emblem_files.map((f) => ({ ...f })) : [],
      combo_desc: raw.combo_desc || '',
      combo_files: Array.isArray(raw.combo_files) ? raw.combo_files.map((f) => ({ ...f })) : [],
      anniversaries: Array.isArray(raw.anniversaries)
        ? raw.anniversaries.map((a) => ({
            sub_category: a.sub_category || '周年标识',
            label: a.label || '',
            title: a.title || '',
            desc: a.desc || '',
            files: Array.isArray(a.files) ? a.files.map((f) => ({ ...f })) : [],
          }))
        : [],
    };

    const OTHER_SUBCATS = ['周年标识', '赛事标识', '赛季标识', '标语'];
    let otherCatFilter = '全部';
    let openEmblem = false;
    let openCombo = false;
    let expandedOther = new WeakSet();

    function getOtherSubCatBadge(cat) {
      if (cat === '赛事标识') return 'badge-cat-zhanbao';
      if (cat === '赛季标识') return 'badge-cat-renwu';
      if (cat === '标语') return 'badge-cat-jiaoliu';
      return 'badge-cat-yaowen';
    }

    function renderFileListHtml(list, scopeKey) {
      if (!list.length) {
        return '<div style="font-size:13px;color:var(--text-muted);padding:10px;border:1px dashed var(--border-strong);border-radius:var(--radius-sm);text-align:center;">暂无文件</div>';
      }
      return list
        .map(
          (f, idx) => `
        <div class="identity-edit-file-row">
          ${
            f.image_url
              ? `<img src="${escapeHtml(f.image_url)}" alt="预览" class="identity-edit-thumb">`
              : `<div class="identity-edit-thumb">${escapeHtml(f.file_ext || 'FILE')}</div>`
          }
          <div style="display:flex;flex-direction:column;gap:6px;min-width:0;">
            <input type="text" class="form-input" data-idfile-field="title" data-scope="${scopeKey}" data-idx="${idx}" value="${escapeHtml(f.title || '')}" placeholder="展示名称">
            <input type="text" class="form-input" data-idfile-field="desc" data-scope="${scopeKey}" data-idx="${idx}" value="${escapeHtml(f.desc || '')}" placeholder="说明备注（可选）" style="font-size:13px;">
            <div style="font-size:12px;color:var(--text-muted);">
              ${f.file_name ? escapeHtml(f.file_name) : ''} ${f.file_size ? `· ${formatBytes(f.file_size)}` : ''}
            </div>
          </div>
          <div class="reorder-actions">
            <button type="button" class="btn btn-outline btn-sm" data-idfile-up="${scopeKey}:${idx}" ${idx === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
            <button type="button" class="btn btn-outline btn-sm" data-idfile-down="${scopeKey}:${idx}" ${idx === list.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-idfile-del="${scopeKey}:${idx}" style="padding:4px 8px;">删除</button>
          </div>
        </div>
      `
        )
        .join('');
    }

    function getTargetFilesArray(scopeKey) {
      if (scopeKey === 'emblem') return cfg.emblem_files;
      if (scopeKey === 'combo') return cfg.combo_files;
      if (scopeKey.startsWith('ann-')) {
        const idx = Number(scopeKey.slice(4));
        return cfg.anniversaries[idx] ? cfg.anniversaries[idx].files : [];
      }
      return [];
    }

    async function handleBatchUpload(files, scopeKey) {
      const arr = getTargetFilesArray(scopeKey);
      const list = Array.from(files || []);
      if (!list.length) return;
      let uploaded = 0;
      for (const file of list) {
        try {
          const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name || '');
          if (isImg) {
            const res = await uploadImageWithCompress(file, 1920, { aspect: null, title: `裁剪协会标识：${file.name}` });
            const cleanName = (res.originalName || file.name || '标识图片').replace(/\.[^.]+$/, '');
            arr.push({
              title: cleanName,
              desc: '',
              image_url: res.url,
              file_url: res.url,
              file_name: res.originalName || file.name,
              file_ext: (file.name.split('.').pop() || 'IMG').toUpperCase(),
              file_size: res.size || 0,
            });
            uploaded += 1;
          } else {
            const res = await uploadRawFile(file);
            arr.push({
              title: (res.originalName || file.name || '标识文件').replace(/\.[^.]+$/, ''),
              desc: '',
              image_url: '',
              file_url: res.url,
              file_name: res.originalName || file.name,
              file_ext: res.ext || 'FILE',
              file_size: res.size || 0,
            });
            uploaded += 1;
          }
        } catch (err) {
          if (err && err.cancelled) continue;
          showToast(`${file.name} 上传失败：${err.message}`, 'error');
        }
      }
      if (uploaded > 0) showToast(`已上传 ${uploaded} 个文件，请点击顶部「保存全部」生效`, 'success');
      renderIdentityUI();
    }

    function renderIdentityUI() {
      const indexedList = cfg.anniversaries
        .map((ann, aIdx) => ({ ann, aIdx }))
        .filter(({ ann }) => otherCatFilter === '全部' || (ann.sub_category || '周年标识') === otherCatFilter);
      const visibleIndices = indexedList.map((item) => item.aIdx);

      adminContent.innerHTML = `
        <div class="sticky-action-bar">
          <div class="sticky-bar-group">
            <strong style="font-size:14.5px;color:var(--xjtu-blue-dark);">协会标识（共 ${cfg.anniversaries.length + 2} 个子模块）</strong>
            <button type="button" class="btn btn-outline btn-sm" id="expandAllIdentityBtn">全部展开</button>
            <button type="button" class="btn btn-outline btn-sm" id="collapseAllIdentityBtn">全部收起</button>
          </div>
          <div class="sticky-bar-group">
            <button type="button" class="btn btn-primary" id="saveIdentityBtn">保存全部</button>
          </div>
        </div>

        <!-- 子模块 1：会徽 -->
        <div class="admin-accordion ${openEmblem ? 'is-open' : ''}" data-fixed-acc="emblem">
          <div class="admin-accordion-head" data-fixed-toggle="emblem">
            <div class="admin-accordion-title-area">
              <span class="admin-accordion-chevron">▸</span>
              <span class="badge badge-blue">会徽</span>
              <strong style="font-size:15px;color:var(--xjtu-blue);">协会会徽</strong>
              <span class="accordion-meta-count">${cfg.emblem_files.length} 份文件</span>
            </div>
          </div>
          <div class="admin-accordion-body">
            <div class="form-group">
              <label class="form-label" for="idEmblemDesc">会徽说明</label>
              <textarea class="form-textarea" id="idEmblemDesc" placeholder="设计理念、色值与使用规范">${escapeHtml(cfg.emblem_desc)}</textarea>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <label class="form-label" style="margin:0;">文件列表（${cfg.emblem_files.length}）</label>
                <div>
                  <input type="file" id="idEmblemUploadInput" multiple class="hidden">
                  <button type="button" class="btn btn-outline btn-sm" id="idEmblemUploadBtn">+ 批量上传文件</button>
                </div>
              </div>
              ${renderFileListHtml(cfg.emblem_files, 'emblem')}
            </div>
          </div>
        </div>

        <!-- 子模块 2：会徽组合规范 -->
        <div class="admin-accordion ${openCombo ? 'is-open' : ''}" data-fixed-acc="combo">
          <div class="admin-accordion-head" data-fixed-toggle="combo">
            <div class="admin-accordion-title-area">
              <span class="admin-accordion-chevron">▸</span>
              <span class="badge badge-blue">组合规范</span>
              <strong style="font-size:15px;color:var(--xjtu-blue);">会徽组合规范</strong>
              <span class="accordion-meta-count">${cfg.combo_files.length} 份文件</span>
            </div>
          </div>
          <div class="admin-accordion-body">
            <div class="form-group">
              <label class="form-label" for="idComboDesc">组合规范说明</label>
              <textarea class="form-textarea" id="idComboDesc" placeholder="横排、竖排与最小安全留白规范">${escapeHtml(cfg.combo_desc)}</textarea>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <label class="form-label" style="margin:0;">文件列表（${cfg.combo_files.length}）</label>
                <div>
                  <input type="file" id="idComboUploadInput" multiple class="hidden">
                  <button type="button" class="btn btn-outline btn-sm" id="idComboUploadBtn">+ 批量上传文件</button>
                </div>
              </div>
              ${renderFileListHtml(cfg.combo_files, 'combo')}
            </div>
          </div>
        </div>

        <!-- 子模块 3：其他标识（可展开子列表） -->
        <div class="panel-card" style="margin-top:16px;">
          <div class="panel-header">
            <div class="toolbar-inline">
              <h2 class="panel-title">其他标识（${cfg.anniversaries.length}）</h2>
              <select class="form-select" id="idOtherCatFilter" style="width:140px;">
                <option value="全部" ${otherCatFilter === '全部' ? 'selected' : ''}>全部子分类</option>
                ${OTHER_SUBCATS.map((c) => `<option value="${c}" ${otherCatFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="btn btn-green btn-sm" id="addAnniversaryBtn">+ 新增标识</button>
          </div>
          <div class="panel-body">
            ${
              indexedList.length
                ? indexedList
                    .map(({ ann, aIdx }, vPos) => {
                      const isOpen = expandedOther.has(ann);
                      return `
                  <div class="admin-accordion ${isOpen ? 'is-open' : ''}" data-ann-acc="${aIdx}">
                    <div class="admin-accordion-head" data-ann-toggle="${aIdx}">
                      <div class="admin-accordion-title-area">
                        <span class="admin-accordion-chevron">▸</span>
                        <span class="badge ${getOtherSubCatBadge(ann.sub_category || '周年标识')}">${escapeHtml(ann.sub_category || '周年标识')}</span>
                        <strong class="accordion-live-title" style="font-size:15px;color:var(--text-primary);">${escapeHtml(ann.title || ann.label || '未命名标识')}</strong>
                        <span class="badge badge-gray accordion-live-label ${ann.label ? '' : 'hidden'}">${escapeHtml(ann.label || '')}</span>
                        <span class="accordion-meta-count">${ann.files.length} 份文件</span>
                      </div>
                      <div class="admin-accordion-actions">
                        <button type="button" class="btn btn-outline btn-sm" data-ann-up="${vPos}" ${vPos === 0 ? 'disabled' : ''} title="上移（Shift+点击置顶）" style="padding:4px 8px;">↑</button>
                        <button type="button" class="btn btn-outline btn-sm" data-ann-down="${vPos}" ${vPos === indexedList.length - 1 ? 'disabled' : ''} title="下移（Shift+点击置底）" style="padding:4px 8px;">↓</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" data-ann-del="${aIdx}" style="padding:4px 8px;">删除</button>
                      </div>
                    </div>

                    <div class="admin-accordion-body">
                      <div class="form-row-3">
                        <div class="form-group">
                          <label class="form-label">子分类 *</label>
                          <select class="form-select" data-ann-field="sub_category" data-aidx="${aIdx}">
                            ${OTHER_SUBCATS.map((c) => `<option value="${c}" ${(ann.sub_category || '周年标识') === c ? 'selected' : ''}>${c}</option>`).join('')}
                          </select>
                        </div>
                        <div class="form-group">
                          <label class="form-label">标题 *</label>
                          <input type="text" class="form-input" data-ann-field="title" data-aidx="${aIdx}" value="${escapeHtml(ann.title)}" placeholder="如：30周年纪念标识">
                        </div>
                        <div class="form-group">
                          <label class="form-label">短标注</label>
                          <input type="text" class="form-input" data-ann-field="label" data-aidx="${aIdx}" value="${escapeHtml(ann.label)}" placeholder="可选，如：30周年">
                        </div>
                      </div>

                      <div class="form-group">
                        <label class="form-label">设计说明</label>
                        <textarea class="form-textarea" data-ann-field="desc" data-aidx="${aIdx}" style="min-height:66px;" placeholder="设计释义与使用场景">${escapeHtml(ann.desc)}</textarea>
                      </div>

                      <div class="form-group" style="margin-bottom:0;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                          <label class="form-label" style="margin:0;">标识文件（${ann.files.length}）</label>
                          <div>
                            <input type="file" data-ann-upload-input="${aIdx}" multiple class="hidden">
                            <button type="button" class="btn btn-outline btn-sm" data-ann-upload-btn="${aIdx}">+ 批量上传文件</button>
                          </div>
                        </div>
                        ${renderFileListHtml(ann.files, `ann-${aIdx}`)}
                      </div>
                    </div>
                  </div>
                `;
                    })
                    .join('')
                : '<div class="empty-state"><div class="empty-state-title">暂无匹配的标识项目</div></div>'
            }
          </div>
        </div>
      `;

      document.getElementById('expandAllIdentityBtn').addEventListener('click', () => {
        openEmblem = true;
        openCombo = true;
        cfg.anniversaries.forEach((a) => expandedOther.add(a));
        renderIdentityUI();
      });
      document.getElementById('collapseAllIdentityBtn').addEventListener('click', () => {
        openEmblem = false;
        openCombo = false;
        expandedOther = new WeakSet();
        renderIdentityUI();
      });

      adminContent.querySelectorAll('[data-fixed-toggle]').forEach((head) => {
        head.addEventListener('click', () => {
          const key = head.getAttribute('data-fixed-toggle');
          const acc = head.closest('.admin-accordion');
          if (key === 'emblem') {
            openEmblem = !openEmblem;
            if (acc) acc.classList.toggle('is-open', openEmblem);
          } else if (key === 'combo') {
            openCombo = !openCombo;
            if (acc) acc.classList.toggle('is-open', openCombo);
          }
        });
      });

      adminContent.querySelectorAll('[data-ann-toggle]').forEach((head) => {
        head.addEventListener('click', (e) => {
          if (e.target.closest('.admin-accordion-actions')) return;
          const idx = Number(head.getAttribute('data-ann-toggle'));
          const item = cfg.anniversaries[idx];
          if (!item) return;
          const acc = head.closest('.admin-accordion');
          if (expandedOther.has(item)) {
            expandedOther.delete(item);
            if (acc) acc.classList.remove('is-open');
          } else {
            expandedOther.add(item);
            if (acc) acc.classList.add('is-open');
          }
        });
      });

      document.getElementById('idOtherCatFilter').addEventListener('change', (e) => {
        otherCatFilter = e.target.value;
        renderIdentityUI();
      });

      const embDesc = document.getElementById('idEmblemDesc');
      if (embDesc) embDesc.addEventListener('input', () => { cfg.emblem_desc = embDesc.value; });
      const cmbDesc = document.getElementById('idComboDesc');
      if (cmbDesc) cmbDesc.addEventListener('input', () => { cfg.combo_desc = cmbDesc.value; });

      const bindSingleUploader = (btnId, inpId, scopeKey) => {
        const btn = document.getElementById(btnId);
        const inp = document.getElementById(inpId);
        if (!btn || !inp) return;
        btn.addEventListener('click', () => { inp.value = ''; inp.click(); });
        inp.addEventListener('change', () => handleBatchUpload(inp.files, scopeKey));
      };
      bindSingleUploader('idEmblemUploadBtn', 'idEmblemUploadInput', 'emblem');
      bindSingleUploader('idComboUploadBtn', 'idComboUploadInput', 'combo');

      document.getElementById('addAnniversaryBtn').addEventListener('click', () => {
        const defaultCat = otherCatFilter !== '全部' ? otherCatFilter : '周年标识';
        const created = {
          sub_category: defaultCat,
          label: '',
          title: '',
          desc: '',
          files: [],
        };
        cfg.anniversaries.unshift(created);
        expandedOther.add(created);
        renderIdentityUI();
      });

      adminContent.querySelectorAll('[data-ann-field]').forEach((el) => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          const i = Number(el.getAttribute('data-aidx'));
          const field = el.getAttribute('data-ann-field');
          cfg.anniversaries[i][field] = el.value;
          if (el.tagName === 'SELECT') {
            renderIdentityUI();
            return;
          }
          const acc = el.closest('.admin-accordion');
          if (!acc) return;
          if (field === 'title' || field === 'label') {
            const tEl = acc.querySelector('.accordion-live-title');
            if (tEl) tEl.textContent = cfg.anniversaries[i].title || cfg.anniversaries[i].label || '未命名标识';
            const lEl = acc.querySelector('.accordion-live-label');
            if (lEl) {
              lEl.textContent = cfg.anniversaries[i].label || '';
              lEl.classList.toggle('hidden', !cfg.anniversaries[i].label);
            }
          }
        });
      });

      adminContent.querySelectorAll('[data-ann-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const vPos = Number(b.getAttribute('data-ann-up'));
          if (!reorderFilteredArray(cfg.anniversaries, visibleIndices, vPos, 'up', e.shiftKey)) return;
          renderIdentityUI();
          if (e.shiftKey) showToast('已置顶', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-ann-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const vPos = Number(b.getAttribute('data-ann-down'));
          if (!reorderFilteredArray(cfg.anniversaries, visibleIndices, vPos, 'down', e.shiftKey)) return;
          renderIdentityUI();
          if (e.shiftKey) showToast('已置底', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-ann-del]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const i = Number(b.getAttribute('data-ann-del'));
          if (!window.confirm(`确定要删除「${cfg.anniversaries[i].title || cfg.anniversaries[i].label || '该项目'}」吗？`)) return;
          cfg.anniversaries.splice(i, 1);
          renderIdentityUI();
        });
      });

      adminContent.querySelectorAll('[data-ann-upload-btn]').forEach((b) => {
        const idx = b.getAttribute('data-ann-upload-btn');
        const inp = adminContent.querySelector(`[data-ann-upload-input="${idx}"]`);
        b.addEventListener('click', () => { inp.value = ''; inp.click(); });
        inp.addEventListener('change', () => handleBatchUpload(inp.files, `ann-${idx}`));
      });

      adminContent.querySelectorAll('[data-idfile-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const scope = inp.getAttribute('data-scope');
          const idx = Number(inp.getAttribute('data-idx'));
          const arr = getTargetFilesArray(scope);
          if (arr[idx]) arr[idx][inp.getAttribute('data-idfile-field')] = inp.value;
        });
      });
      adminContent.querySelectorAll('[data-idfile-up]').forEach((b) => {
        b.addEventListener('click', (e) => {
          const [scope, idxStr] = b.getAttribute('data-idfile-up').split(':');
          const arr = getTargetFilesArray(scope);
          if (!reorderArray(arr, Number(idxStr), 'up', e.shiftKey)) return;
          renderIdentityUI();
          if (e.shiftKey) showToast('文件已置顶', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-idfile-down]').forEach((b) => {
        b.addEventListener('click', (e) => {
          const [scope, idxStr] = b.getAttribute('data-idfile-down').split(':');
          const arr = getTargetFilesArray(scope);
          if (!reorderArray(arr, Number(idxStr), 'down', e.shiftKey)) return;
          renderIdentityUI();
          if (e.shiftKey) showToast('文件已置底', 'info', 1400);
        });
      });
      adminContent.querySelectorAll('[data-idfile-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const [scope, idxStr] = b.getAttribute('data-idfile-del').split(':');
          const arr = getTargetFilesArray(scope);
          arr.splice(Number(idxStr), 1);
          renderIdentityUI();
        });
      });

      document.getElementById('saveIdentityBtn').addEventListener('click', async () => {
        try {
          const res = await apiFetch('/api/admin/system/identity', {
            method: 'PUT',
            body: { config: cfg },
          });
          showToast(res.message || '协会标识已保存', 'success');
        } catch (err) {
          showToast(err.message || '保存失败', 'error');
        }
      });
    }

    renderIdentityUI();
  }

  /* ==================== 5.5 后台一级页面名称设置（高级管理员） ==================== */
  async function renderMenuLabelsPanel() {
    const data = await apiFetch('/api/admin/system/nav-labels');
    const labels = data.labels || { ...DEFAULT_TAB_TITLES };
    const defaults = data.defaults || { ...DEFAULT_TAB_TITLES };
    applyAdminNavLabels(labels);

    const itemsMeta = [
      { key: 'dashboard', group: '内容维护' },
      { key: 'news', group: '内容维护' },
      { key: 'notices', group: '内容维护' },
      { key: 'archives', group: '内容维护' },
      { key: 'teams', group: '内容维护' },
      { key: 'players', group: '内容维护' },
      { key: 'referees', group: '内容维护' },
      { key: 'resources', group: '内容维护' },
      { key: 'settings', group: '协会与系统' },
      { key: 'leadership', group: '协会与系统' },
      { key: 'identity', group: '协会与系统' },
      { key: 'menu_labels', group: '协会与系统' },
      { key: 'users', group: '协会与系统' },
      { key: 'backup', group: '协会与系统' },
      { key: 'logs', group: '协会与系统' },
    ];

    adminContent.innerHTML = `
      <div class="sticky-action-bar">
        <div class="sticky-bar-group">
          <strong style="font-size:14.5px;color:var(--xjtu-blue-dark);">后台一级页面名称</strong>
        </div>
        <div class="sticky-bar-group">
          <button type="button" class="btn btn-outline btn-sm" id="resetNavLabelsBtn">恢复默认</button>
          <button type="button" class="btn btn-primary" id="saveNavLabelsBtn">保存名称</button>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-body">
          <div class="nav-label-grid">
            ${itemsMeta
              .map(
                (m) => `
              <div class="nav-label-item">
                <div class="nav-label-meta">
                  <span><span class="badge badge-gray">${escapeHtml(m.group)}</span> 默认：<strong>${escapeHtml(defaults[m.key])}</strong></span>
                </div>
                <input type="text" class="form-input" data-nav-label-key="${m.key}" value="${escapeHtml(labels[m.key] || defaults[m.key])}" maxlength="24" placeholder="${escapeHtml(defaults[m.key])}">
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    async function doSaveLabels(customMap) {
      try {
        const res = await apiFetch('/api/admin/system/nav-labels', {
          method: 'PUT',
          body: { labels: customMap },
        });
        applyAdminNavLabels(res.labels);
        showToast(res.message || '页面名称已更新', 'success');
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    }

    function collectLabelsFromInputs() {
      const result = {};
      adminContent.querySelectorAll('[data-nav-label-key]').forEach((inp) => {
        result[inp.getAttribute('data-nav-label-key')] = inp.value.trim();
      });
      return result;
    }

    document.getElementById('saveNavLabelsBtn').addEventListener('click', () => doSaveLabels(collectLabelsFromInputs()));
    document.getElementById('resetNavLabelsBtn').addEventListener('click', async () => {
      if (!window.confirm('确定恢复全部默认页面名称吗？')) return;
      await doSaveLabels({ ...defaults });
      renderMenuLabelsPanel();
    });
  }

  /* ==================== 6. 管理员账号与权限（高级管理员） ==================== */
  async function renderUsersPanel() {
    const data = await apiFetch('/api/admin/system/users');
    state.users = data.items || [];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">管理员账号（${state.users.length}）</h2>
          <button type="button" class="btn btn-primary" id="addUserBtn">+ 新增账号</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th style="text-align:center;">唯一 ID</th>
                <th style="text-align:center;">用户名</th>
                <th style="text-align:center;">所有人</th>
                <th style="text-align:center;">所属部门</th>
                <th style="text-align:center;">权限</th>
                <th style="text-align:center;">状态</th>
                <th style="text-align:center;">最近登录</th>
                <th style="text-align:center;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${state.users
                .map(
                  (u) => `
                <tr>
                  <td style="text-align:center;white-space:nowrap;">${
                    u.account_uid
                      ? `<span class="badge badge-gray" style="font-family:monospace;">${escapeHtml(u.account_uid)}</span>`
                      : '<span style="color:var(--text-muted);font-size:12.5px;">待首次登录设置</span>'
                  }</td>
                  <td style="text-align:center;"><strong>${escapeHtml(u.username)}</strong>${u.id === state.user.id ? ' <span class="badge badge-gold">当前</span>' : ''}</td>
                  <td style="text-align:center;">${escapeHtml(u.owner_name || '—')}</td>
                  <td style="text-align:center;">${escapeHtml(u.department || '—')}</td>
                  <td style="text-align:center;">${
                    u.role === 'superadmin'
                      ? '<span class="badge badge-blue">高级管理员</span>'
                      : u.role === 'match_admin'
                      ? '<span class="badge badge-green">赛务管理员</span>'
                      : '<span class="badge badge-gray">中级管理员</span>'
                  }</td>
                  <td style="text-align:center;">${u.is_active ? '<span class="badge badge-green">启用</span>' : '<span class="badge badge-red">已停用</span>'}</td>
                  <td style="white-space:nowrap;text-align:center;">${u.last_login_at ? formatDateTime(u.last_login_at) : '从未登录'}</td>
                  <td style="text-align:center;">
                    <div class="table-actions">
                      <button type="button" class="btn btn-outline btn-sm" data-edit-user="${u.id}">编辑</button>
                      ${
                        u.id !== state.user.id
                          ? `<button type="button" class="btn btn-danger-outline btn-sm" data-del-user="${u.id}">删除</button>`
                          : ''
                      }
                    </div>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('addUserBtn').addEventListener('click', () => openUserModal(null));
    adminContent.querySelectorAll('[data-edit-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-edit-user'));
        const found = state.users.find((u) => u.id === id);
        if (found) openUserModal(found);
      });
    });
    adminContent.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-user');
        if (!window.confirm('确定要永久删除该账号吗？（离任成员建议选择停用）')) return;
        try {
          await apiFetch(`/api/admin/system/users/${id}`, { method: 'DELETE' });
          showToast('账号已删除', 'success');
          renderUsersPanel();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function openUserModal(existing) {
    const isEdit = Boolean(existing);

    openModal({
      title: isEdit ? `编辑账号：${existing.username}` : '新增管理员账号',
      size: 'sm',
      bodyHtml: `
        ${
          isEdit
            ? `<div class="form-group">
                <label class="form-label">唯一 ID（永久不可更改）</label>
                <div style="padding:8px 12px;border:1px solid var(--border-color);border-radius:var(--radius-sm);background:#f8fafc;font-size:13.5px;color:var(--text-secondary);">
                  ${
                    existing.account_uid
                      ? `<strong style="font-family:monospace;color:var(--text-primary);">${escapeHtml(existing.account_uid)}</strong>`
                      : '<span style="color:var(--text-muted);">尚未设置（首次登录后台时由本人填写）</span>'
                  }
                </div>
              </div>`
            : ''
        }
        <div class="form-group">
          <label class="form-label" for="uUsername">用户名 *</label>
          <input type="text" class="form-input" id="uUsername" value="${escapeHtml(existing ? existing.username : '')}" placeholder="3~32位英文/数字/下划线">
        </div>
        <div class="form-group">
          <label class="form-label" for="uOwnerName">所有人</label>
          <input type="text" class="form-input" id="uOwnerName" maxlength="40" value="${escapeHtml(existing ? existing.owner_name || '' : '')}" placeholder="可输入中文姓名，用于实名管理">
        </div>
        <div class="form-group">
          <label class="form-label" for="uDept">所属部门</label>
          <input type="text" class="form-input" id="uDept" value="${escapeHtml(existing ? existing.department : '')}" placeholder="如：主席团、竞赛部、宣传部">
        </div>
        <div class="form-group">
          <label class="form-label" for="uRole">权限</label>
          <select class="form-select" id="uRole">
            <option value="superadmin" ${existing && existing.role === 'superadmin' ? 'selected' : ''}>高级管理员</option>
            <option value="admin" ${!existing || existing.role === 'admin' ? 'selected' : ''}>中级管理员</option>
            <option value="match_admin" ${existing && existing.role === 'match_admin' ? 'selected' : ''}>赛务管理员</option>
          </select>
        </div>
        ${
          isEdit
            ? `<div class="form-group">
                <label class="checkbox-inline">
                  <input type="checkbox" id="uActive" ${existing.is_active ? 'checked' : ''}> 启用账号
                </label>
              </div>`
            : ''
        }
        <div class="form-group">
          <label class="form-label" for="uPassword">${isEdit ? '重置密码' : '初始密码 *'}</label>
          <input type="password" class="form-input" id="uPassword" placeholder="${isEdit ? '留空表示不修改' : '请设置至少 6 位初始密码'}">
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="uCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="uSaveBtn">${isEdit ? '保存更改' : '创建账号'}</button>
      `,
    });

    document.getElementById('uCancelBtn').addEventListener('click', closeModal);
    document.getElementById('uSaveBtn').addEventListener('click', async () => {
      const payload = {
        username: document.getElementById('uUsername').value.trim(),
        owner_name: document.getElementById('uOwnerName').value.trim(),
        department: document.getElementById('uDept').value.trim(),
        role: document.getElementById('uRole').value,
      };
      const pwd = document.getElementById('uPassword').value;
      if (pwd) payload.password = pwd;
      if (isEdit) {
        payload.is_active = document.getElementById('uActive').checked;
      }

      try {
        if (isEdit) {
          const res = await apiFetch(`/api/admin/system/users/${existing.id}`, { method: 'PUT', body: payload });
          if (existing.id === state.user.id && res && res.user) {
            state.user.username = res.user.username;
            state.user.owner_name = res.user.owner_name;
            state.user.department = res.user.department;
            updateSidebarUserDisplay();
          }
          showToast('账号信息已更新', 'success');
        } else {
          await apiFetch('/api/admin/system/users', { method: 'POST', body: payload });
          showToast('账号创建成功', 'success');
        }
        closeModal();
        renderUsersPanel();
      } catch (err) {
        showToast(err.message || '操作失败', 'error');
      }
    });
  }

  /* ==================== 7. 整站备份与恢复 + 定时自动备份 + 媒体空间清理（高级管理员） ==================== */
  async function renderBackupPanel() {
    const [autoRes, mediaRes] = await Promise.all([
      apiFetch('/api/admin/system/auto-backup').catch(() => ({ config: { enabled: false, interval_days: 7, keep_count: 5, last_run: '' }, snapshots: [] })),
      apiFetch('/api/admin/system/media/scan').catch(() => null),
    ]);
    const autoCfg = (autoRes && autoRes.config) || { enabled: false, interval_days: 7, keep_count: 5, last_run: '' };
    const snapshots = (autoRes && Array.isArray(autoRes.snapshots)) ? autoRes.snapshots : [];
    const mediaReport = mediaRes || { totalFiles: 0, totalBytes: 0, usedFiles: 0, usedBytes: 0, orphanCount: 0, orphanBytes: 0, orphanFiles: [] };

    adminContent.innerHTML = `
      <div class="backup-grid">
        <div class="backup-box">
          <h2 style="margin:0 0 8px;font-size:18px;color:var(--xjtu-blue-dark);">导出整站备份 (.zip)</h2>
          <p style="margin:0 0 18px;font-size:13.5px;color:var(--text-secondary);line-height:1.7;">
            打包下载完整数据库与全部上传文件。
          </p>
          <a href="/api/admin/system/backup" class="btn btn-primary btn-lg" id="exportBackupBtn">下载整站备份 (.zip)</a>
        </div>

        <div class="backup-box danger-box">
          <h2 style="margin:0 0 8px;font-size:18px;color:#991b1b;">导入恢复备份</h2>
          <p style="margin:0 0 16px;font-size:13.5px;color:var(--text-secondary);line-height:1.7;">
            上传 <code>.zip</code> 备份包覆盖还原当前数据（恢复前自动快照）。
          </p>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <input type="file" id="restoreZipInput" accept=".zip" class="form-input" style="max-width:280px;">
            <button type="button" class="btn btn-danger" id="restoreBackupBtn">校验并恢复</button>
          </div>
          <div id="restoreResultMsg" style="margin-top:12px;font-size:13px;"></div>
        </div>
      </div>

      <div class="panel-card" style="margin-top:20px;">
        <div class="panel-header">
          <h2 class="panel-title">定时自动备份（服务器本地快照）</h2>
          <div class="toolbar-inline">
            <button type="button" class="btn btn-green btn-sm" id="runAutoBackupNowBtn">立即生成快照</button>
            <button type="button" class="btn btn-primary btn-sm" id="saveAutoBackupCfgBtn">保存配置</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="form-row-3" style="align-items:end;margin-bottom:14px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="checkbox-inline" style="font-weight:700;">
                <input type="checkbox" id="autoBkEnabled" ${autoCfg.enabled ? 'checked' : ''}> 启用定时自动备份
              </label>
              <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
                上次快照：${autoCfg.last_run ? formatDateTime(autoCfg.last_run) : '尚未执行'}
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="autoBkDays">备份周期（天）</label>
              <input type="number" min="1" max="90" class="form-input" id="autoBkDays" value="${autoCfg.interval_days || 7}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="autoBkKeep">最多保留份数</label>
              <input type="number" min="1" max="20" class="form-input" id="autoBkKeep" value="${autoCfg.keep_count || 5}">
            </div>
          </div>

          <div class="table-responsive">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>快照文件名</th>
                  <th style="text-align:center;">体积</th>
                  <th style="text-align:center;">生成时间</th>
                  <th style="text-align:center;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${
                  snapshots.length
                    ? snapshots
                        .map(
                          (sn) => `
                      <tr>
                        <td style="font-family:monospace;font-size:13px;">${escapeHtml(sn.filename)}</td>
                        <td style="text-align:center;white-space:nowrap;">${formatBytes(sn.size)}</td>
                        <td style="text-align:center;white-space:nowrap;">${formatDateTime(sn.created_at)}</td>
                        <td style="text-align:center;">
                          <div class="table-actions">
                            <a href="/api/admin/system/auto-backup/download/${encodeURIComponent(sn.filename)}" class="btn btn-outline btn-sm">下载</a>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-del-snapshot="${escapeHtml(sn.filename)}">删除</button>
                          </div>
                        </td>
                      </tr>
                    `
                        )
                        .join('')
                    : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:20px;">暂无自动备份快照</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="panel-card" style="margin-top:20px;">
        <div class="panel-header">
          <h2 class="panel-title">媒体空间统计与孤立文件清理</h2>
          <div class="toolbar-inline">
            <button type="button" class="btn btn-outline btn-sm" id="rescanMediaBtn">重新扫描</button>
            <button type="button" class="btn btn-danger-outline btn-sm" id="cleanAllOrphanMediaBtn" ${mediaReport.orphanCount > 0 ? '' : 'disabled'}>一键清理全部未引用文件（${mediaReport.orphanCount}）</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="stat-cards-grid" style="margin-bottom:16px;">
            <div class="stat-card">
              <div class="stat-card-label">上传文件总数</div>
              <div class="stat-card-value" style="font-size:24px;">${mediaReport.totalFiles}</div>
              <div class="stat-card-sub">总占用 ${formatBytes(mediaReport.totalBytes)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-card-label">正常引用文件</div>
              <div class="stat-card-value" style="font-size:24px;color:var(--success);">${mediaReport.usedFiles}</div>
              <div class="stat-card-sub">占用 ${formatBytes(mediaReport.usedBytes)}</div>
            </div>
            <div class="stat-card">
              <div class="stat-card-label">未引用孤立文件</div>
              <div class="stat-card-value" style="font-size:24px;color:${mediaReport.orphanCount > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${mediaReport.orphanCount}</div>
              <div class="stat-card-sub">可释放 ${formatBytes(mediaReport.orphanBytes)}</div>
            </div>
          </div>

          ${
            mediaReport.orphanFiles && mediaReport.orphanFiles.length
              ? `
                <details open>
                  <summary style="cursor:pointer;font-weight:700;color:var(--xjtu-blue);font-size:13.5px;margin-bottom:10px;">展开查看 ${mediaReport.orphanFiles.length} 个未引用文件清单（点击缩略图或「查看详情」可预览原图与详细信息）</summary>
                  <div class="table-responsive" style="margin-top:8px;">
                    <table class="admin-table">
                      <thead>
                        <tr>
                          <th>内容预览</th>
                          <th>文件名 / 路径</th>
                          <th>目录</th>
                          <th>大小</th>
                          <th>更新时间</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${mediaReport.orphanFiles
                          .slice(0, 100)
                          .map((f, idx) => {
                            const isImg =
                              f.folder === 'images' ||
                              /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(f.filename || f.url || '');
                            return `
                          <tr>
                            <td>
                              ${
                                isImg
                                  ? `<button type="button" class="orphan-thumb-btn" data-view-orphan="${idx}" title="点击查看高清预览与详情"><img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.filename || '')}" loading="lazy"></button>`
                                  : `<button type="button" class="orphan-file-icon-btn" data-view-orphan="${idx}" title="点击查看文件详情">${escapeHtml(((f.filename || '').split('.').pop() || 'FILE').toUpperCase())}</button>`
                              }
                            </td>
                            <td>
                              <div style="font-weight:700;font-size:13px;word-break:break-all;">${escapeHtml(f.filename || f.url)}</div>
                              <div style="font-family:monospace;font-size:11.5px;color:var(--text-muted);word-break:break-all;">${escapeHtml(f.url)}</div>
                            </td>
                            <td><span class="badge ${f.folder === 'images' ? 'badge-blue' : 'badge-gray'}">${f.folder === 'images' ? '图片目录' : '附件目录'}</span></td>
                            <td style="white-space:nowrap;">${formatBytes(f.size)}</td>
                            <td style="white-space:nowrap;">${formatDateTime(f.mtime)}</td>
                            <td>
                              <div class="table-actions">
                                <button type="button" class="btn btn-outline btn-sm" data-view-orphan="${idx}">查看详情</button>
                                <button type="button" class="btn btn-danger-outline btn-sm" data-del-orphan="${escapeHtml(f.url)}">清理</button>
                              </div>
                            </td>
                          </tr>
                        `;
                          })
                          .join('')}
                      </tbody>
                    </table>
                  </div>
                </details>
              `
              : '<div style="font-size:13px;color:var(--success);font-weight:600;">当前所有上传图片与附件均被正常引用，无需清理。</div>'
          }
        </div>
      </div>
    `;

    document.getElementById('saveAutoBackupCfgBtn').addEventListener('click', async () => {
      try {
        const res = await apiFetch('/api/admin/system/auto-backup', {
          method: 'PUT',
          body: {
            enabled: document.getElementById('autoBkEnabled').checked,
            interval_days: Number(document.getElementById('autoBkDays').value || 7),
            keep_count: Number(document.getElementById('autoBkKeep').value || 5),
          },
        });
        showToast(res.message || '配置已保存', 'success');
        renderBackupPanel();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    });

    document.getElementById('runAutoBackupNowBtn').addEventListener('click', async () => {
      const btn = document.getElementById('runAutoBackupNowBtn');
      btn.disabled = true;
      btn.textContent = '正在生成...';
      try {
        const res = await apiFetch('/api/admin/system/auto-backup/run', { method: 'POST' });
        showToast(res.message || '快照已生成', 'success');
        renderBackupPanel();
      } catch (err) {
        showToast(err.message || '生成失败', 'error');
        btn.disabled = false;
        btn.textContent = '立即生成快照';
      }
    });

    adminContent.querySelectorAll('[data-del-snapshot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const fn = btn.getAttribute('data-del-snapshot');
        if (!window.confirm(`确定删除快照 ${fn} 吗？`)) return;
        try {
          await apiFetch(`/api/admin/system/auto-backup/${encodeURIComponent(fn)}`, { method: 'DELETE' });
          showToast('快照已删除', 'success');
          renderBackupPanel();
        } catch (err) {
          showToast(err.message || '删除失败', 'error');
        }
      });
    });

    document.getElementById('rescanMediaBtn').addEventListener('click', () => renderBackupPanel());
    document.getElementById('cleanAllOrphanMediaBtn').addEventListener('click', async () => {
      if (!window.confirm(`确定永久清理全部 ${mediaReport.orphanCount} 个未引用文件（预计释放 ${formatBytes(mediaReport.orphanBytes)}）吗？`)) return;
      try {
        const res = await apiFetch('/api/admin/system/media/cleanup', { method: 'POST', body: { clean_all: true } });
        showToast(`${res.message}（释放 ${formatBytes(res.freedBytes)}）`, 'success');
        renderBackupPanel();
      } catch (err) {
        showToast(err.message || '清理失败', 'error');
      }
    });
    const orphanItems = Array.isArray(mediaReport.orphanFiles) ? mediaReport.orphanFiles.slice(0, 100) : [];

    function openOrphanDetailModal(startIdx) {
      if (!orphanItems.length) return;
      let curIdx = Math.max(0, Math.min(orphanItems.length - 1, Number(startIdx) || 0));

      function renderDetailView() {
        const f = orphanItems[curIdx];
        if (!f) return;
        const isImg =
          f.folder === 'images' || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(f.filename || f.url || '');
        const ext = ((f.filename || '').split('.').pop() || 'FILE').toUpperCase();

        openModal({
          title: `未引用文件详情（${curIdx + 1} / ${orphanItems.length}）`,
          bodyHtml: `
            <div class="orphan-detail-stage">
              ${
                isImg
                  ? `<img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.filename || '')}" id="orphanDetailImg">`
                  : `<div style="padding:36px 20px;text-align:center;">
                      <div class="badge badge-blue" style="font-size:15px;padding:6px 14px;margin-bottom:10px;">${escapeHtml(ext)} 附件</div>
                      <div style="font-size:13.5px;color:var(--text-secondary);">非图片文件暂不支持直接预览，可点击下方在新窗口打开或下载查看</div>
                    </div>`
              }
            </div>
            <div class="orphan-meta-grid">
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">文件名</div>
                <div class="orphan-meta-val" style="word-break:break-all;">${escapeHtml(f.filename || '—')}</div>
              </div>
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">所属目录 / 格式</div>
                <div class="orphan-meta-val">${f.folder === 'images' ? '图片目录 (images)' : '附件目录 (files)'} · ${escapeHtml(ext)}</div>
              </div>
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">文件大小</div>
                <div class="orphan-meta-val">${formatBytes(f.size)}（${Number(f.size || 0).toLocaleString()} B）</div>
              </div>
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">${isImg ? '图片分辨率' : '引用状态'}</div>
                <div class="orphan-meta-val" id="orphanDetailDim">${isImg ? '正在读取尺寸...' : '未被数据库任何页面引用'}</div>
              </div>
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">最后修改时间</div>
                <div class="orphan-meta-val">${formatDateTime(f.mtime)}</div>
              </div>
              <div class="orphan-meta-item">
                <div class="orphan-meta-label">引用状态</div>
                <div class="orphan-meta-val" style="color:#b91c1c;font-weight:700;">未引用（可安全清理）</div>
              </div>
              <div class="orphan-meta-item" style="grid-column:1/-1;">
                <div class="orphan-meta-label">相对访问路径</div>
                <div class="orphan-meta-val" style="font-family:monospace;font-size:12.5px;word-break:break-all;">${escapeHtml(f.url)}</div>
              </div>
            </div>
          `,
          footerHtml: `
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" id="orphanPrevBtn" ${curIdx <= 0 ? 'disabled' : ''}>← 上一个</button>
                <button type="button" class="btn btn-outline btn-sm" id="orphanNextBtn" ${curIdx >= orphanItems.length - 1 ? 'disabled' : ''}>下一个 →</button>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" id="orphanCopyUrlBtn">复制路径</button>
                <a href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">新窗口打开 ↗</a>
                <button type="button" class="btn btn-danger-outline btn-sm" id="orphanDeleteOneBtn">清理此文件</button>
                <button type="button" class="btn btn-primary btn-sm" id="orphanCloseBtn">关闭</button>
              </div>
            </div>
          `,
        });

        const imgEl = document.getElementById('orphanDetailImg');
        const dimEl = document.getElementById('orphanDetailDim');
        if (imgEl && dimEl) {
          const updateDim = () => {
            if (imgEl.naturalWidth && imgEl.naturalHeight) {
              dimEl.textContent = `${imgEl.naturalWidth} × ${imgEl.naturalHeight} px`;
            }
          };
          if (imgEl.complete) updateDim();
          imgEl.addEventListener('load', updateDim);
          imgEl.addEventListener('error', () => {
            dimEl.textContent = '图片加载失败';
          });
        }

        document.getElementById('orphanPrevBtn').addEventListener('click', () => {
          if (curIdx > 0) {
            curIdx -= 1;
            renderDetailView();
          }
        });
        document.getElementById('orphanNextBtn').addEventListener('click', () => {
          if (curIdx < orphanItems.length - 1) {
            curIdx += 1;
            renderDetailView();
          }
        });
        document.getElementById('orphanCopyUrlBtn').addEventListener('click', async () => {
          const ok = await copyText(f.url);
          showToast(ok ? '相对路径已复制' : '复制失败，请手动复制', ok ? 'success' : 'warning');
        });
        document.getElementById('orphanDeleteOneBtn').addEventListener('click', async () => {
          if (!window.confirm(`确定永久清理未引用文件 ${f.filename || f.url} 吗？`)) return;
          try {
            const res = await apiFetch('/api/admin/system/media/cleanup', { method: 'POST', body: { urls: [f.url] } });
            showToast(`${res.message}（释放 ${formatBytes(res.freedBytes)}）`, 'success');
            closeModal();
            renderBackupPanel();
          } catch (err) {
            showToast(err.message || '清理失败', 'error');
          }
        });
        document.getElementById('orphanCloseBtn').addEventListener('click', closeModal);
      }

      renderDetailView();
    }

    adminContent.querySelectorAll('[data-view-orphan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-view-orphan'), 10) || 0;
        openOrphanDetailModal(idx);
      });
    });

    adminContent.querySelectorAll('[data-del-orphan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = btn.getAttribute('data-del-orphan');
        if (!window.confirm(`确定清理未引用文件 ${u} 吗？`)) return;
        try {
          const res = await apiFetch('/api/admin/system/media/cleanup', { method: 'POST', body: { urls: [u] } });
          showToast(`${res.message}（释放 ${formatBytes(res.freedBytes)}）`, 'success');
          renderBackupPanel();
        } catch (err) {
          showToast(err.message || '清理失败', 'error');
        }
      });
    });

    document.getElementById('restoreBackupBtn').addEventListener('click', async () => {
      const fileInput = document.getElementById('restoreZipInput');
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        return showToast('请先选择 .zip 备份包', 'warning');
      }
      if (!window.confirm('警告：恢复将用备份包替换当前全站数据与上传文件（系统会先自动快照当前状态）。确认继续吗？')) {
        return;
      }

      const btn = document.getElementById('restoreBackupBtn');
      const msgEl = document.getElementById('restoreResultMsg');
      btn.disabled = true;
      btn.textContent = '正在校验并恢复...';
      msgEl.innerHTML = '';

      try {
        const fd = new FormData();
        fd.append('backup', file);
        const res = await apiFetch('/api/admin/system/restore', { method: 'POST', body: fd });
        showToast('整站备份恢复成功！', 'success', 4500);
        msgEl.innerHTML = `<div style="color:var(--success);font-weight:600;">${escapeHtml(res.message)}</div>`;
        fileInput.value = '';
      } catch (err) {
        showToast(err.message || '恢复失败', 'error', 4500);
        msgEl.innerHTML = `<div style="color:var(--danger);font-weight:600;">恢复失败：${escapeHtml(err.message)}</div>`;
      } finally {
        btn.disabled = false;
        btn.textContent = '校验并恢复';
      }
    });
  }

  /* ==================== 8. 操作留痕日志（高级管理员：每账号保留 1000 条、按账号/类型筛选、删除日志） ==================== */
  async function renderLogsPanel(action = '全部', account = '全部', page = 1) {
    const params = new URLSearchParams({ pageSize: '100', page: String(page) });
    if (action && action !== '全部') params.set('action', action);
    if (account && account !== '全部') params.set('account', account);
    const data = await apiFetch(`/api/admin/system/logs?${params.toString()}`);
    const logs = Array.isArray(data.items) ? data.items : [];
    const actions = ['全部', ...(data.actions || [])];
    const accounts = Array.isArray(data.accounts) ? data.accounts : [];
    const total = Number(data.total || 0);
    const curPage = Number(data.page || 1);
    const totalPages = Number(data.totalPages || 1);
    const isSuper = state.user && state.user.role === 'superadmin';
    const colCount = isSuper ? 6 : 4;

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">操作日志（共 ${total} 条）</h2>
            <select class="form-select" id="adminLogUserFilter" style="width:220px;">
              <option value="全部" ${account === '全部' ? 'selected' : ''}>全部账号</option>
              ${accounts
                .map(
                  (acc) =>
                    `<option value="${escapeHtml(acc.filter_key)}" ${acc.filter_key === account ? 'selected' : ''}>${escapeHtml(acc.username)}${acc.account_uid ? ` [ID: ${escapeHtml(acc.account_uid)}]` : ''} · ${acc.count}</option>`
                )
                .join('')}
            </select>
            <select class="form-select" id="adminLogActionFilter" style="width:190px;">
              ${actions
                .map((act) => `<option value="${escapeHtml(act)}" ${act === action ? 'selected' : ''}>${act === '全部' ? '全部操作类型' : escapeHtml(act)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="toolbar-inline">
            ${
              isSuper
                ? `<button type="button" class="btn btn-danger-outline btn-sm" id="delSelectedLogsBtn" disabled>删除所选</button>
                   <button type="button" class="btn btn-danger-outline btn-sm" id="clearFilteredLogsBtn" ${total ? '' : 'disabled'}>清空当前筛选</button>`
                : ''
            }
            <button type="button" class="btn btn-outline btn-sm" id="refreshLogsBtn">刷新</button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                ${isSuper ? '<th style="width:42px;text-align:center;"><input type="checkbox" id="logsCheckAll" aria-label="全选"></th>' : ''}
                <th style="text-align:center;">时间</th>
                <th style="text-align:center;">操作账号</th>
                <th style="text-align:center;">动作类型</th>
                <th>操作详情</th>
                ${isSuper ? '<th style="text-align:center;">操作</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${
                logs.length
                  ? logs
                      .map(
                        (l) => `
                    <tr>
                      ${isSuper ? `<td style="text-align:center;"><input type="checkbox" data-log-chk="${l.id}"></td>` : ''}
                      <td style="white-space:nowrap;text-align:center;">${formatDateTime(l.created_at)}</td>
                      <td style="white-space:nowrap;text-align:center;"><strong>${escapeHtml(l.username)}</strong>${l.account_uid ? ` <span class="badge badge-gray" style="font-family:monospace;">${escapeHtml(l.account_uid)}</span>` : ''}</td>
                      <td style="text-align:center;"><span class="badge badge-blue">${escapeHtml(l.action)}</span></td>
                      <td>${escapeHtml(l.target)}</td>
                      ${
                        isSuper
                          ? `<td style="text-align:center;">
                              <div class="table-actions">
                                <button type="button" class="btn btn-danger-outline btn-sm" data-del-log="${l.id}">删除</button>
                              </div>
                            </td>`
                          : ''
                      }
                    </tr>
                  `
                      )
                      .join('')
                  : `<tr><td colspan="${colCount}" style="text-align:center;color:var(--text-muted);padding:32px;">暂无日志记录</td></tr>`
              }
            </tbody>
          </table>
        </div>
        ${
          totalPages > 1
            ? `<div style="display:flex;align-items:center;justify-content:center;gap:12px;padding:14px 16px;border-top:1px solid var(--border-color);">
                <button type="button" class="btn btn-outline btn-sm" id="logsPrevPageBtn" ${curPage <= 1 ? 'disabled' : ''}>上一页</button>
                <span style="font-size:13px;color:var(--text-secondary);">第 ${curPage} / ${totalPages} 页（共 ${total} 条）</span>
                <button type="button" class="btn btn-outline btn-sm" id="logsNextPageBtn" ${curPage >= totalPages ? 'disabled' : ''}>下一页</button>
              </div>`
            : ''
        }
      </div>
    `;

    const reloadLogs = (targetPage = 1) =>
      renderLogsPanel(
        document.getElementById('adminLogActionFilter').value,
        document.getElementById('adminLogUserFilter').value,
        targetPage
      );

    document.getElementById('adminLogUserFilter').addEventListener('change', () => reloadLogs(1));
    document.getElementById('adminLogActionFilter').addEventListener('change', () => reloadLogs(1));
    document.getElementById('refreshLogsBtn').addEventListener('click', () => reloadLogs(curPage));

    const prevBtn = document.getElementById('logsPrevPageBtn');
    const nextBtn = document.getElementById('logsNextPageBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => reloadLogs(Math.max(1, curPage - 1)));
    if (nextBtn) nextBtn.addEventListener('click', () => reloadLogs(Math.min(totalPages, curPage + 1)));

    if (isSuper) {
      const checkAll = document.getElementById('logsCheckAll');
      const delSelBtn = document.getElementById('delSelectedLogsBtn');
      const clearBtn = document.getElementById('clearFilteredLogsBtn');
      const getCheckedIds = () =>
        Array.from(adminContent.querySelectorAll('[data-log-chk]:checked'))
          .map((el) => Number(el.getAttribute('data-log-chk')))
          .filter((n) => n > 0);

      const syncBatchBtn = () => {
        const chks = Array.from(adminContent.querySelectorAll('[data-log-chk]'));
        const checkedCnt = chks.filter((c) => c.checked).length;
        if (delSelBtn) {
          delSelBtn.disabled = checkedCnt === 0;
          delSelBtn.textContent = checkedCnt > 0 ? `删除所选（${checkedCnt}）` : '删除所选';
        }
        if (checkAll && chks.length > 0) {
          checkAll.checked = checkedCnt === chks.length;
        }
      };

      if (checkAll) {
        checkAll.addEventListener('change', () => {
          adminContent.querySelectorAll('[data-log-chk]').forEach((c) => {
            c.checked = checkAll.checked;
          });
          syncBatchBtn();
        });
      }
      adminContent.querySelectorAll('[data-log-chk]').forEach((c) => {
        c.addEventListener('change', syncBatchBtn);
      });

      adminContent.querySelectorAll('[data-del-log]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = Number(btn.getAttribute('data-del-log'));
          if (!window.confirm('确定要删除这条操作日志吗？')) return;
          try {
            await apiFetch(`/api/admin/system/logs/${id}`, { method: 'DELETE' });
            showToast('日志已删除', 'success');
            reloadLogs(curPage);
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      });

      if (delSelBtn) {
        delSelBtn.addEventListener('click', async () => {
          const ids = getCheckedIds();
          if (!ids.length) return;
          if (!window.confirm(`确定要删除选中的 ${ids.length} 条操作日志吗？`)) return;
          try {
            const res = await apiFetch('/api/admin/system/logs', { method: 'DELETE', body: { ids } });
            showToast(res.message || '日志已删除', 'success');
            reloadLogs(curPage);
          } catch (err) {
            showToast(err.message || '删除失败', 'error');
          }
        });
      }

      if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
          const curAct = document.getElementById('adminLogActionFilter').value;
          const curAcc = document.getElementById('adminLogUserFilter').value;
          const scopeDesc =
            curAct === '全部' && curAcc === '全部'
              ? `全部 ${total} 条操作日志`
              : `当前筛选下的 ${total} 条操作日志`;
          if (!window.confirm(`确定要永久清空${scopeDesc}吗？此操作不可恢复。`)) return;
          try {
            const body = { action: curAct, account: curAcc };
            if (curAct === '全部' && curAcc === '全部') body.clear_all = true;
            const res = await apiFetch('/api/admin/system/logs', { method: 'DELETE', body });
            showToast(res.message || '日志已清空', 'success');
            reloadLogs(1);
          } catch (err) {
            showToast(err.message || '清空失败', 'error');
          }
        });
      }
    }
  }

  if (window.AdminFootball && typeof window.AdminFootball.init === 'function') {
    window.AdminFootball.init({
      adminContent,
      openModal,
      closeModal,
      reorderArray,
      showToast,
      switchTab,
    });
  }

  // 启动认证检查
  checkSession();
})();
