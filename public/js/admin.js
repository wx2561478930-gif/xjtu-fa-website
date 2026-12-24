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
    uploadImageWithCompress,
    uploadRawFile,
  } = window.AppApi;

  const DEFAULT_TAB_TITLES = {
    dashboard: '工作台概览',
    news: '新闻动态与轮播',
    notices: '通知公告管理',
    archives: '赛事记录管理',
    resources: '资料下载管理',
    settings: '协会与站点设置',
    leadership: '协会领导管理',
    identity: '协会标识管理',
    menu_labels: '页面名称设置',
    users: '干事账号与换届',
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
  function openModal({ title, bodyHtml, footerHtml, size = 'normal' }) {
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalFooter.innerHTML = footerHtml || '';
    modalDialog.classList.toggle('modal-sm', size === 'sm');
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalBody.innerHTML = '';
    modalFooter.innerHTML = '';
  }

  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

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

  function enterDashboard(user) {
    state.user = user;
    loginView.classList.add('hidden');
    adminShell.classList.remove('hidden');

    document.getElementById('currentUserName').textContent = `${user.display_name} (${user.username})`;
    document.getElementById('currentUserRole').textContent =
      user.role === 'superadmin'
        ? `超级管理员${user.department ? ` · ${user.department}` : ''}`
        : `普通干事${user.department ? ` · ${user.department}` : ''}`;

    pwdWarningBanner.classList.toggle('hidden', !user.must_change_password);

    const isSuper = user.role === 'superadmin';
    document.querySelectorAll('.superadmin-only').forEach((el) => {
      el.classList.toggle('hidden', !isSuper);
    });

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
      showToast(`欢迎回来，${res.user.display_name}`, 'success');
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
    openModal({
      title: '修改个人登录密码',
      size: 'sm',
      bodyHtml: `
        <form id="changePwdForm">
          <div class="form-group">
            <label class="form-label" for="cpCurrent">当前密码</label>
            <input type="password" class="form-input" id="cpCurrent" required autocomplete="current-password">
          </div>
          <div class="form-group">
            <label class="form-label" for="cpNew">新密码（至少 6 位，建议字母+数字+符号）</label>
            <input type="password" class="form-input" id="cpNew" required minlength="6" maxlength="64" autocomplete="new-password">
          </div>
          <div class="form-group">
            <label class="form-label" for="cpConfirm">再次确认新密码</label>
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
      else if (tab === 'settings') await renderSettingsPanel();
      else if (tab === 'leadership') await renderLeadershipPanel();
      else if (tab === 'identity') await renderIdentityPanel();
      else if (tab === 'menu_labels') await renderMenuLabelsPanel();
      else if (tab === 'users') await renderUsersPanel();
      else if (tab === 'backup') renderBackupPanel();
      else if (tab === 'logs') await renderLogsPanel('全部');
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
    const isSuper = state.user.role === 'superadmin';

    adminContent.innerHTML = `
      <div class="stat-cards-grid">
        <div class="stat-card">
          <div class="stat-card-label">新闻动态</div>
          <div class="stat-card-value">${st.publishedNews || 0}</div>
          <div class="stat-card-sub">首页大展板滚动 ${st.carouselNews || 0} 篇 · 草稿 ${st.draftNews || 0} 篇</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">通知公告</div>
          <div class="stat-card-value">${st.publishedNotices}</div>
          <div class="stat-card-sub">已公开发布（另含草稿 ${st.draftNotices} 篇）</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">赛事记录 / 公开资料</div>
          <div class="stat-card-value">${st.totalArchives} / ${st.totalResources}</div>
          <div class="stat-card-sub">资料累计下载 ${st.totalDownloads} 次</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">本地数据与附件占用</div>
          <div class="stat-card-value" style="font-size:22px;">${formatBytes(st.dbSizeBytes + st.uploadsSizeBytes)}</div>
          <div class="stat-card-sub">数据库 ${formatBytes(st.dbSizeBytes)} · 附件 ${formatBytes(st.uploadsSizeBytes)}</div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">快捷操作</h2>
          <span style="font-size:12.5px;color:var(--text-muted);">活跃管理员账号：${st.activeUsers} 个</span>
        </div>
        <div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="dashNewNewsBtn">+ 发布新闻动态</button>
          <button type="button" class="btn btn-outline" id="dashNewNoticeBtn">+ 发布通知公告</button>
          <button type="button" class="btn btn-outline" id="dashNewArchiveBtn">+ 录入赛事记录</button>
          <button type="button" class="btn btn-green" id="dashNewResourceBtn">+ 上传/新增资料</button>
          ${isSuper ? '<button type="button" class="btn btn-outline" id="dashGoBackupBtn">导出整站防丢备份 (.zip)</button>' : ''}
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">最近后台操作留痕</h2>
        </div>
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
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
                      <td>${escapeHtml(log.display_name)} <span style="color:var(--text-muted);">(${escapeHtml(log.username)})</span></td>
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
    const bkBtn = document.getElementById('dashGoBackupBtn');
    if (bkBtn) bkBtn.addEventListener('click', () => switchTab('backup'));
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
          <div>
            <h2 class="panel-title">首页新闻滚动大展板 · 卡片拖拽排序（当前 ${carouselItems.length} 篇）</h2>
            <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">直接按住下方卡片左右拖动即可调整主页大展板的播放顺序，松手自动保存（手机端可用「← / →」按钮调序）。</div>
          </div>
          <button type="button" class="btn btn-primary" id="addNewsBtn">+ 发布新闻动态</button>
        </div>
        <div class="panel-body">
          <div id="carouselSortMount"></div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">全部新闻动态（${state.news.length}）</h2>
            <select class="form-select" id="adminNewsCatFilter" style="width:140px;">
              ${allCats
                .map((c) => `<option value="${escapeHtml(c)}" ${c === category ? 'selected' : ''}>${c === '全部' ? '全部分类' : escapeHtml(c)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminNewsSearch" value="${escapeHtml(q)}" placeholder="搜索新闻标题..." style="width:210px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminNewsSearchBtn">筛选</button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>封面</th>
                <th>新闻标题</th>
                <th>分类</th>
                <th>首页滚动大展板</th>
                <th>状态</th>
                <th>发布日期</th>
                <th>浏览</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.news.length
                  ? state.news
                      .map(
                        (item) => `
                    <tr>
                      <td>
                        <img src="${escapeHtml(item.cover_image || '/assets/hero-default.svg')}" alt="封面" style="width:68px;height:42px;object-fit:cover;border-radius:4px;border:1px solid var(--border-color);">
                      </td>
                      <td style="max-width:290px;">
                        <strong>${escapeHtml(item.title)}</strong>
                      </td>
                      <td><span class="badge ${getNewsBadgeClass(item.category)}">${escapeHtml(item.category)}</span></td>
                      <td style="white-space:nowrap;">
                        ${item.is_carousel ? '<span class="badge badge-gold">首页滚动</span>' : '<span class="badge badge-gray">未滚动</span>'}
                        <button type="button" class="btn btn-ghost btn-sm" data-toggle-carousel="${item.id}" style="margin-left:4px;padding:3px 7px;font-size:12px;">
                          ${item.is_carousel ? '移出' : '加入滚动'}
                        </button>
                      </td>
                      <td>${item.is_published ? '<span class="badge badge-green">已发布</span>' : '<span class="badge badge-gray">草稿</span>'}</td>
                      <td style="white-space:nowrap;">${formatDate(item.published_at)}</td>
                      <td>${item.views}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-news="${item.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-news="${item.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的新闻动态</td></tr>'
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

    async function persistCarouselOrder() {
      const ids = carouselItems.map((it) => it.id);
      if (!ids.length) return;
      try {
        await apiFetch('/api/admin/news/carousel-order', {
          method: 'PUT',
          body: { ids },
        });
        showToast('首页新闻滚动顺序已保存', 'success', 2200);
      } catch (err) {
        showToast(err.message || '保存排序失败', 'error');
      }
    }

    function renderCarouselSortCards() {
      const mount = document.getElementById('carouselSortMount');
      if (!mount) return;
      if (!carouselItems.length) {
        mount.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:13.5px;border:1px dashed var(--border-strong);border-radius:var(--radius-md);">暂无正在首页滚动的新闻，可在下方表格点击「加入滚动」添加到此处后自由拖动排序。</div>';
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
                    <button type="button" class="btn btn-outline btn-sm" data-move-prev="${idx}" ${idx === 0 ? 'disabled' : ''} title="向前移动" style="padding:3px 7px;">←</button>
                    <button type="button" class="btn btn-outline btn-sm" data-move-next="${idx}" ${idx === carouselItems.length - 1 ? 'disabled' : ''} title="向后移动" style="padding:3px 7px;">→</button>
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
        b.addEventListener('click', async () => {
          const i = Number(b.getAttribute('data-move-prev'));
          if (i <= 0) return;
          [carouselItems[i - 1], carouselItems[i]] = [carouselItems[i], carouselItems[i - 1]];
          renderCarouselSortCards();
          await persistCarouselOrder();
        });
      });
      mount.querySelectorAll('[data-move-next]').forEach((b) => {
        b.addEventListener('click', async () => {
          const i = Number(b.getAttribute('data-move-next'));
          if (i >= carouselItems.length - 1) return;
          [carouselItems[i], carouselItems[i + 1]] = [carouselItems[i + 1], carouselItems[i]];
          renderCarouselSortCards();
          await persistCarouselOrder();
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

  function openNewsModal(existing) {
    const isEdit = Boolean(existing);

    openModal({
      title: isEdit ? '编辑新闻动态' : '发布新闻动态',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="nwTitle">新闻标题 *</label>
          <input type="text" class="form-input" id="nwTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年「交大杯」校园足球联赛精彩落幕" required>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="nwCategory">新闻分类</label>
            <select class="form-select" id="nwCategory">
              ${['协会要闻', '赛事战报', '绿茵人物', '校园交流']
                .map((c) => `<option value="${c}" ${existing && existing.category === c ? 'selected' : ''}>${c}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="nwDate">发布日期</label>
            <input type="date" class="form-input" id="nwDate" value="${formatDate(existing ? existing.published_at : new Date().toISOString())}">
          </div>
        </div>

        <div class="form-group" style="display:flex;gap:22px;flex-wrap:wrap;padding:10px 14px;background:#f8fbff;border:1px solid #d4e3f8;border-radius:var(--radius-sm);">
          <label class="checkbox-inline">
            <input type="checkbox" id="nwCarousel" ${existing && existing.is_carousel ? 'checked' : ''}> 在主页上方「新闻滚动栏」大展板展示（保存后可在列表页直接拖动卡片调顺序）
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="nwPublished" ${!existing || existing.is_published ? 'checked' : ''}> 立即公开发布（取消则存为草稿）
          </label>
        </div>

        <div class="form-group">
          <label class="form-label">新闻封面大图（强烈建议横向高清图，自动压缩，用于主页滚动大展板与新闻卡片）</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.cover_image) || '/assets/hero-default.svg')}" alt="新闻封面预览" class="upload-thumb upload-thumb-wide" id="nwCoverPreview">
            <input type="file" id="nwCoverInput" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="nwCoverUrl" value="${escapeHtml(existing ? existing.cover_image : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="nwCoverUploadBtn">上传封面图</button>
              <button type="button" class="btn btn-ghost btn-sm" id="nwCoverClearBtn">清除封面</button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="nwSummary">新闻摘要（可选，留空自动从正文提取）</label>
          <textarea class="form-textarea" id="nwSummary" style="min-height:60px;" placeholder="显示在首页轮播栏和新闻卡片的简短导语">${escapeHtml(existing ? existing.summary : '')}</textarea>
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

    const coverInput = document.getElementById('nwCoverInput');
    document.getElementById('nwCoverUploadBtn').addEventListener('click', () => {
      coverInput.value = '';
      coverInput.click();
    });
    document.getElementById('nwCoverClearBtn').addEventListener('click', () => {
      document.getElementById('nwCoverUrl').value = '';
      document.getElementById('nwCoverPreview').src = '/assets/hero-default.svg';
    });
    coverInput.addEventListener('change', async () => {
      const file = coverInput.files && coverInput.files[0];
      if (!file) return;
      showToast('正在压缩并上传封面...', 'info', 2000);
      try {
        const res = await uploadImageWithCompress(file, 1920);
        document.getElementById('nwCoverUrl').value = res.url;
        document.getElementById('nwCoverPreview').src = res.url;
        showToast('新闻封面上传成功', 'success');
      } catch (err) {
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
        if (state.activeTab === 'news') renderNewsPanel('', '全部');
        else renderDashboard();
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
          <button type="button" class="btn btn-primary" id="addNoticeBtn">+ 发布新公告</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>标题</th>
                <th>分类</th>
                <th>状态</th>
                <th>发布人</th>
                <th>发布日期</th>
                <th>浏览</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.notices.length
                  ? state.notices
                      .map(
                        (n) => `
                    <tr>
                      <td style="max-width:340px;">
                        ${n.is_pinned ? '<span class="badge badge-gold" style="margin-right:4px;">置顶</span>' : ''}
                        <strong>${escapeHtml(n.title)}</strong>
                      </td>
                      <td><span class="badge badge-blue">${escapeHtml(n.category)}</span></td>
                      <td>${n.is_published ? '<span class="badge badge-green">已发布</span>' : '<span class="badge badge-gray">草稿</span>'}</td>
                      <td>${escapeHtml(n.author_name)}</td>
                      <td style="white-space:nowrap;">${formatDate(n.published_at)}</td>
                      <td>${n.views}</td>
                      <td>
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

  function openNoticeModal(existing) {
    const isEdit = Boolean(existing);
    let attachments = existing && Array.isArray(existing.attachments) ? [...existing.attachments] : [];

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
            <label class="form-label" for="ntDate">发布日期</label>
            <input type="date" class="form-input" id="ntDate" value="${formatDate(existing ? existing.published_at : new Date().toISOString())}">
          </div>
          <div class="form-group" style="display:flex;flex-direction:column;justify-content:flex-end;gap:8px;padding-bottom:6px;">
            <label class="checkbox-inline">
              <input type="checkbox" id="ntPinned" ${existing && existing.is_pinned ? 'checked' : ''}> 首页及列表置顶
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" id="ntPublished" ${!existing || existing.is_published ? 'checked' : ''}> 立即公开发布（取消则存为草稿）
            </label>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="ntSummary">内容摘要（可选，留空将自动从正文提取）</label>
          <textarea class="form-textarea" id="ntSummary" style="min-height:60px;" placeholder="简短概括公告核心内容，显示在列表卡片中">${escapeHtml(existing ? existing.summary : '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">公告正文 *</label>
          <div id="ntEditorMount"></div>
        </div>

        <div class="form-group">
          <label class="form-label">公告附件（可选，支持 PDF/Word/Excel/压缩包）</label>
          <div>
            <input type="file" id="ntAttachInput" class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="ntAttachUploadBtn">+ 上传公告附件</button>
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
        if (state.activeTab === 'notices') renderNoticesPanel();
        else renderDashboard();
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
          <button type="button" class="btn btn-green" id="addResBtn">+ 上传 / 新增资料</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>资料名称</th>
                <th>分类</th>
                <th>存储方式</th>
                <th>格式/大小</th>
                <th>下载次数</th>
                <th>发布人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.resources.length
                  ? state.resources
                      .map(
                        (r) => `
                    <tr>
                      <td style="max-width:300px;">
                        ${r.is_featured ? '<span class="badge badge-gold" style="margin-right:4px;">首页推荐</span>' : ''}
                        <strong>${escapeHtml(r.title)}</strong>
                      </td>
                      <td><span class="badge badge-blue">${escapeHtml(r.category)}</span></td>
                      <td>${r.storage_type === 'external' ? '<span class="badge badge-gray">外部链接</span>' : '<span class="badge badge-green">本地文件</span>'}</td>
                      <td style="white-space:nowrap;">${escapeHtml(r.file_ext || 'FILE')} · ${r.storage_type === 'external' ? (r.external_code ? `码:${escapeHtml(r.external_code)}` : '外链') : formatBytes(r.file_size)}</td>
                      <td>${r.download_count}</td>
                      <td>${escapeHtml(r.author_name)}</td>
                      <td>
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

  function openResourceModal(existing) {
    const isEdit = Boolean(existing);
    const initialMode = existing ? existing.storage_type : 'local';

    openModal({
      title: isEdit ? '编辑资料文件' : '上传 / 新增资料文件',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label" for="rsTitle">资料名称 *</label>
          <input type="text" class="form-input" id="rsTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年「交大杯」足球联赛球队报名表" required>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="rsCategory">资料分类</label>
            <select class="form-select" id="rsCategory">
              ${['章程制度', '竞赛规程', '报名表格', '裁判资料', '宣传与其他']
                .map((c) => `<option value="${c}" ${existing && existing.category === c ? 'selected' : ''}>${c}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="rsStorageType">存储方式</label>
            <select class="form-select" id="rsStorageType">
              <option value="local" ${initialMode === 'local' ? 'selected' : ''}>本地直接上传（推荐：常规 PDF/Word/Excel ≤25MB）</option>
              <option value="external" ${initialMode === 'external' ? 'selected' : ''}>外部网盘链接（推荐：超大文件/视频/压缩包）</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="rsDesc">资料简介 / 使用说明</label>
          <textarea class="form-textarea" id="rsDesc" style="min-height:68px;" placeholder="简要说明文件适用对象、填写要求或版本信息">${escapeHtml(existing ? existing.description : '')}</textarea>
        </div>

        <!-- 本地上传区 -->
        <div id="rsLocalBox" class="${initialMode === 'local' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">上传本地文件</label>
            <div class="upload-preview-box">
              <input type="file" id="rsFileInput" class="hidden">
              <button type="button" class="btn btn-primary btn-sm" id="rsFileUploadBtn">选择文件并上传</button>
              <div style="font-size:13px;color:var(--text-secondary);" id="rsFileInfo">
                ${
                  existing && existing.storage_type === 'local'
                    ? `当前文件：${escapeHtml(existing.file_name || existing.file_url)} (${formatBytes(existing.file_size)})`
                    : '尚未选择文件（支持 PDF / Word / Excel / PPT / ZIP 等）'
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
              <label class="form-label" for="rsExternalUrl">外部下载链接（网盘/云文档等）*</label>
              <input type="url" class="form-input" id="rsExternalUrl" value="${escapeHtml(existing && existing.storage_type === 'external' ? existing.file_url : '')}" placeholder="https://pan.baidu.com/s/...">
            </div>
            <div class="form-group">
              <label class="form-label" for="rsExternalCode">提取码（可选）</label>
              <input type="text" class="form-input" id="rsExternalCode" value="${escapeHtml(existing ? existing.external_code : '')}" placeholder="如无提取码留空即可">
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="checkbox-inline">
            <input type="checkbox" id="rsFeatured" ${existing && existing.is_featured ? 'checked' : ''}> 设为首页「常用资料下载」推荐展示
          </label>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="rsCancelBtn">取消</button>
        <button type="button" class="btn btn-green" id="rsSaveBtn">${isEdit ? '保存修改' : '发布资料'}</button>
      `,
    });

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
        if (state.activeTab === 'resources') renderResourcesPanel();
        else renderDashboard();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 4. 赛事记录管理 ==================== */
  async function renderArchivesPanel(q = '', eventType = '全部', year = '全部') {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (eventType && eventType !== '全部') params.set('event_type', eventType);
    if (year && year !== '全部') params.set('year', year);
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await apiFetch(`/api/admin/archives${query}`);
    state.archives = data.items || [];

    const defaultTypes = ['校内杯赛', '校外交流赛', '协会活动', '荣誉记录'];
    const allTypes = ['全部', ...Array.from(new Set([...defaultTypes, ...(data.eventTypes || [])]))];
    const allYears = ['全部', ...(data.years || [])];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">历届赛事记录列表（${state.archives.length}）</h2>
            <select class="form-select" id="adminArchTypeFilter" style="width:136px;">
              ${allTypes
                .map((t) => `<option value="${escapeHtml(t)}" ${t === eventType ? 'selected' : ''}>${t === '全部' ? '全部类别' : escapeHtml(t)}</option>`)
                .join('')}
            </select>
            <select class="form-select" id="adminArchYearFilter" style="width:142px;">
              ${allYears
                .map((y) => `<option value="${escapeHtml(y)}" ${y === year ? 'selected' : ''}>${y === '全部' ? '全部学年' : escapeHtml(y)}</option>`)
                .join('')}
            </select>
            <input type="search" class="form-input" id="adminArchSearch" value="${escapeHtml(q)}" placeholder="搜索赛事名称或冠军..." style="width:200px;">
            <button type="button" class="btn btn-outline btn-sm" id="adminArchSearchBtn">筛选</button>
          </div>
          <button type="button" class="btn btn-primary" id="addArchBtn">+ 录入新赛事记录</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>学年</th>
                <th>赛事/活动名称</th>
                <th>类别</th>
                <th>冠军 / 核心荣誉</th>
                <th>图集</th>
                <th>日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.archives.length
                  ? state.archives
                      .map(
                        (a) => `
                    <tr>
                      <td style="white-space:nowrap;"><span class="badge badge-blue">${escapeHtml(a.academic_year)}</span></td>
                      <td style="max-width:260px;">
                        ${a.is_featured ? '<span class="badge badge-gold" style="margin-right:4px;">精选</span>' : ''}
                        <strong>${escapeHtml(a.title)}</strong>
                      </td>
                      <td>${escapeHtml(a.event_type)}</td>
                      <td style="max-width:180px;">${escapeHtml(a.champion || '—')}</td>
                      <td>${Array.isArray(a.gallery) ? a.gallery.length : 0} 张</td>
                      <td style="white-space:nowrap;">${escapeHtml(a.event_date)}</td>
                      <td>
                        <div class="table-actions">
                          <button type="button" class="btn btn-outline btn-sm" data-edit-arch="${a.id}">编辑</button>
                          <button type="button" class="btn btn-danger-outline btn-sm" data-del-arch="${a.id}">删除</button>
                        </div>
                      </td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:32px;">没有符合筛选条件的赛事记录</td></tr>'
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
        document.getElementById('adminArchYearFilter').value
      );
    };

    document.getElementById('addArchBtn').addEventListener('click', () => openArchiveModal(null));
    document.getElementById('adminArchTypeFilter').addEventListener('change', reloadArch);
    document.getElementById('adminArchYearFilter').addEventListener('change', reloadArch);
    document.getElementById('adminArchSearchBtn').addEventListener('click', reloadArch);
    document.getElementById('adminArchSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') reloadArch();
    });

    adminContent.querySelectorAll('[data-edit-arch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-edit-arch');
        try {
          const res = await apiFetch(`/api/admin/archives/${id}`);
          openArchiveModal(res.item);
        } catch (err) {
          showToast(err.message || '获取赛事记录详情失败', 'error');
        }
      });
    });

    adminContent.querySelectorAll('[data-del-arch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-arch');
        if (!window.confirm('确定要删除这条赛事记录吗？')) return;
        try {
          await apiFetch(`/api/admin/archives/${id}`, { method: 'DELETE' });
          showToast('赛事记录已删除', 'success');
          reloadArch();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function openArchiveModal(existing) {
    const isEdit = Boolean(existing);
    let gallery = existing && Array.isArray(existing.gallery) ? existing.gallery.map((g) => ({ ...g })) : [];

    openModal({
      title: isEdit ? '编辑赛事记录' : '录入新赛事记录',
      bodyHtml: `
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="arYear">学年 *</label>
            <input type="text" class="form-input" id="arYear" value="${escapeHtml(existing ? existing.academic_year : '2025-2026学年')}" placeholder="例如：2025-2026学年" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="arType">档案类别</label>
            <select class="form-select" id="arType">
              ${['校内杯赛', '校外交流赛', '协会活动', '荣誉记录']
                .map((t) => `<option value="${t}" ${existing && existing.event_type === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="arDate">赛事/活动日期 *</label>
            <input type="text" class="form-input" id="arDate" value="${escapeHtml(existing ? existing.event_date : new Date().toISOString().slice(0, 10))}" placeholder="例如：2026-05-20">
          </div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="arTitle">赛事 / 活动名称 *</label>
            <input type="text" class="form-input" id="arTitle" value="${escapeHtml(existing ? existing.title : '')}" placeholder="例如：2026年西安交通大学「交大杯」足球联赛" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="arCampus">举办校区 / 场地</label>
            <input type="text" class="form-input" id="arCampus" value="${escapeHtml(existing ? existing.campus : '兴庆校区 / 创新港校区')}">
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="arChamp">冠军 / 核心荣誉</label>
            <input type="text" class="form-input" id="arChamp" value="${escapeHtml(existing ? existing.champion : '')}" placeholder="例如：仲英书院足球队">
          </div>
          <div class="form-group">
            <label class="form-label" for="arRunner">亚军</label>
            <input type="text" class="form-input" id="arRunner" value="${escapeHtml(existing ? existing.runner_up : '')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="arThird">季军</label>
            <input type="text" class="form-input" id="arThird" value="${escapeHtml(existing ? existing.third_place : '')}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="arAwards">个人奖项及其他荣誉摘要</label>
          <input type="text" class="form-input" id="arAwards" value="${escapeHtml(existing ? existing.awards_summary : '')}" placeholder="例如：最佳射手：张三（8球）| 最佳门将：李四 | 体育道德风尚奖：XX学院">
        </div>

        <div class="form-group">
          <label class="form-label">封面图片（上传时将自动压缩，省流量省空间）</label>
          <div class="upload-preview-box">
            <img src="${escapeHtml((existing && existing.cover_image) || '/assets/hero-default.svg')}" alt="封面预览" class="upload-thumb upload-thumb-wide" id="arCoverPreview">
            <input type="file" id="arCoverInput" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
            <input type="hidden" id="arCoverUrl" value="${escapeHtml(existing ? existing.cover_image : '')}">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="arCoverUploadBtn">上传封面图</button>
              <button type="button" class="btn btn-ghost btn-sm" id="arCoverClearBtn">清除封面</button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">图文回顾正文</label>
          <div id="arEditorMount"></div>
        </div>

        <div class="form-group">
          <label class="form-label">精选比赛照片集（支持一次多选上传，自动压缩）</label>
          <div>
            <input type="file" id="arGalleryInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="hidden">
            <button type="button" class="btn btn-outline btn-sm" id="arGalleryAddBtn">+ 添加精选照片</button>
          </div>
          <div class="gallery-edit-list" id="arGalleryList"></div>
        </div>

        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="arExtLabel">高清原图/视频外链按钮文案（可选）</label>
            <input type="text" class="form-input" id="arExtLabel" value="${escapeHtml(existing ? existing.external_media_label : '')}" placeholder="例如：查看比赛全套高清原图（网盘）或B站集锦">
          </div>
          <div class="form-group">
            <label class="form-label" for="arExtUrl">外链地址（可选）</label>
            <input type="url" class="form-input" id="arExtUrl" value="${escapeHtml(existing ? existing.external_media_url : '')}" placeholder="https://...">
          </div>
        </div>

        <div class="form-group">
          <label class="checkbox-inline">
            <input type="checkbox" id="arFeatured" ${existing && existing.is_featured ? 'checked' : ''}> 设为首页「赛事记录」精选推荐展示
          </label>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" id="arCancelBtn">取消</button>
        <button type="button" class="btn btn-primary" id="arSaveBtn">${isEdit ? '保存修改' : '保存存档'}</button>
      `,
    });

    const editor = window.RichEditor.create(
      document.getElementById('arEditorMount'),
      existing ? existing.content_html : '<p></p>'
    );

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
      showToast('正在压缩并上传封面...', 'info', 2000);
      try {
        const res = await uploadImageWithCompress(file, 1600);
        document.getElementById('arCoverUrl').value = res.url;
        document.getElementById('arCoverPreview').src = res.url;
        showToast('封面上传成功', 'success');
      } catch (err) {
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
      showToast(`正在压缩并上传 ${files.length} 张照片...`, 'info', 2500);
      for (const file of files) {
        try {
          const res = await uploadImageWithCompress(file, 1600);
          gallery.push({ url: res.url, caption: '' });
        } catch (err) {
          showToast(`${file.name} 上传失败：${err.message}`, 'error');
        }
      }
      renderGalleryEditor();
      showToast('照片上传处理完成', 'success');
    });

    document.getElementById('arCancelBtn').addEventListener('click', closeModal);
    document.getElementById('arSaveBtn').addEventListener('click', async () => {
      const btn = document.getElementById('arSaveBtn');
      const payload = {
        academic_year: document.getElementById('arYear').value.trim(),
        event_type: document.getElementById('arType').value,
        title: document.getElementById('arTitle').value.trim(),
        event_date: document.getElementById('arDate').value.trim(),
        campus: document.getElementById('arCampus').value.trim(),
        champion: document.getElementById('arChamp').value.trim(),
        runner_up: document.getElementById('arRunner').value.trim(),
        third_place: document.getElementById('arThird').value.trim(),
        awards_summary: document.getElementById('arAwards').value.trim(),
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
          showToast('赛事记录已更新', 'success');
        } else {
          await apiFetch('/api/admin/archives', { method: 'POST', body: payload });
          showToast('赛事记录已保存', 'success');
        }
        closeModal();
        if (state.activeTab === 'archives') renderArchivesPanel();
        else renderDashboard();
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ==================== 5. 协会与站点设置（超管） ==================== */
  async function renderSettingsPanel() {
    const data = await apiFetch('/api/admin/system/settings');
    const s = data.settings || {};
    state.settings = s;
    if (s.logo_url) applyAdminLogo(s.logo_url);

    let depts = Array.isArray(s.about_departments_list) ? s.about_departments_list.map((d) => ({ ...d })) : [];
    let friendlyLinks = Array.isArray(s.friendly_links_list) ? s.friendly_links_list.map((l) => ({ ...l })) : [];
    const invertFooterName = s.footer_name_invert !== 'false';

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">品牌标识、协会名称图片与首页头图</h2>
          <button type="button" class="btn btn-primary" id="saveSettingsTopBtn">保存全部设置</button>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">足协会徽 Logo（同步用于官网顶栏、底栏与管理后台）</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.logo_url || '/assets/logo-default.svg')}" alt="Logo" class="upload-thumb" id="stLogoPrev">
                <input type="hidden" id="stLogoUrl" value="${escapeHtml(s.logo_url || '/assets/logo-default.svg')}">
                <input type="file" id="stLogoFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" id="stLogoBtn">上传新会徽</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="stLogoReset">恢复默认会徽</button>
                </div>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">协会名称图片（上传正式多字体名称，同步用于顶栏与底栏）</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.name_image_url || '/assets/name-default.svg')}" alt="协会名称图" class="upload-thumb-name" id="stNameImgPrev">
                <input type="hidden" id="stNameImgUrl" value="${escapeHtml(s.name_image_url || '/assets/name-default.svg')}">
                <input type="file" id="stNameImgFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="display:flex;flex-direction:column;gap:6px;">
                  <button type="button" class="btn btn-outline btn-sm" id="stNameImgBtn">上传名称图片</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="stNameImgReset">恢复默认名称图</button>
                </div>
              </div>
              <div style="margin-top:8px;">
                <label class="checkbox-inline" style="font-size:13px;font-weight:500;color:var(--text-secondary);">
                  <input type="checkbox" id="stFooterNameInvert" ${invertFooterName ? 'checked' : ''}> 页脚深蓝底自动反白显示名称图（透明底深色字体推荐勾选；彩色或自带白底请取消）
                </label>
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="stSubtitle">顶部标语 / 协会口号</label>
            <input type="text" class="form-input" id="stSubtitle" value="${escapeHtml(s.site_subtitle || '')}">
          </div>

          <div class="form-group">
            <label class="form-label">首页默认兜底背景图（仅当后台未勾选任何新闻进入主页大展板滚动时展示）</label>
            <div class="upload-preview-box">
              <img src="${escapeHtml(s.hero_image_url || '/assets/hero-default.svg')}" alt="Hero" class="upload-thumb upload-thumb-wide" id="stHeroPrev">
              <input type="hidden" id="stHeroUrl" value="${escapeHtml(s.hero_image_url || '/assets/hero-default.svg')}">
              <input type="file" id="stHeroFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
              <div style="display:flex;flex-direction:column;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" id="stHeroBtn">上传默认背景图</button>
                <button type="button" class="btn btn-ghost btn-sm" id="stHeroReset">恢复默认绿茵图</button>
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="stHeroTitle">默认兜底展板标题（无滚动新闻时展示）</label>
            <input type="text" class="form-input" id="stHeroTitle" value="${escapeHtml(s.hero_title || '')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="stHeroDesc">默认兜底展板简介（无滚动新闻时展示）</label>
            <textarea class="form-textarea" id="stHeroDesc">${escapeHtml(s.hero_desc || '')}</textarea>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">「协会概况」文本与部门架构配置</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="jumpLeadershipBtn">管理历届协会领导 →</button>
            <button type="button" class="btn btn-outline btn-sm" id="jumpIdentityBtn">管理协会标识（会徽/组合/其他） →</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="form-group">
            <label class="form-label">1. 协会简介（侧边栏第一项）</label>
            <div id="stIntroEditor"></div>
          </div>
          <div class="form-group">
            <label class="form-label">2. 会史沿革（侧边栏第三项）</label>
            <div id="stHistoryEditor"></div>
          </div>
          <div class="form-hint" style="margin-bottom:14px;">注：「协会领导（历届主席团部长团）」与「协会标识（会徽 / 会徽组合规范 / 其他标识）」已设为左侧独立管理页面，可点击右上角快捷按钮直接进入配置。</div>

          <div class="form-group" style="margin-top:22px;padding-top:16px;border-top:1px dashed var(--border-color);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <label class="form-label" style="margin:0;">组织与部门架构列表（显示在「协会简介」下方）</label>
              <button type="button" class="btn btn-outline btn-sm" id="addDeptBtn">+ 新增部门</button>
            </div>
            <div id="deptEditorList" style="display:flex;flex-direction:column;gap:10px;"></div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">网站底部「友情链接」配置</h2>
          <button type="button" class="btn btn-outline btn-sm" id="addFriendLinkBtn">+ 新增友情链接</button>
        </div>
        <div class="panel-body">
          <p class="form-hint" style="margin-top:0;margin-bottom:12px;">配置后将显示在官网底部中间「友情链接」栏目中，访客点击即可在新窗口跳转（网址请以 https:// 或 http:// 开头）。</p>
          <div id="friendLinkEditorList" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">主页底部「加入我们」配置（仅在主页最下方显示）</h2>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stRecruitTitle">「加入我们」模块标题</label>
              <input type="text" class="form-input" id="stRecruitTitle" value="${escapeHtml(s.recruit_title || '加入我们')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stRecruitUrl">招新问卷外链（可选，留空则不显示跳转按钮）</label>
              <input type="url" class="form-input" id="stRecruitUrl" value="${escapeHtml(s.recruit_link_url || '')}" placeholder="如：https://...（可选，留空仅展示文字与二维码）">
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stRecruitLabel">招新问卷按钮文字（填写了上方链接时显示）</label>
              <input type="text" class="form-input" id="stRecruitLabel" value="${escapeHtml(s.recruit_link_label || '前往招新问卷')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stRecruitDesc">「加入我们」引导说明文字</label>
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
                  <button type="button" class="btn btn-outline btn-sm" id="stQrWxBtn">上传公众号二维码</button>
                </div>
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">足协招新交流群二维码</label>
              <div class="upload-preview-box">
                <img src="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}" alt="招新群二维码" class="upload-thumb" id="stQrGrpPrev">
                <input type="hidden" id="stQrGrpUrl" value="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}">
                <input type="file" id="stQrGrpFile" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden">
                <div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" class="form-input" id="stQrGrpLabel" value="${escapeHtml(s.qr_group_label || '')}" placeholder="二维码标题">
                  <button type="button" class="btn btn-outline btn-sm" id="stQrGrpBtn">上传招新群二维码</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">网站底部「联系我们」、官方平台与 GitHub 配置</h2>
        </div>
        <div class="panel-body">
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stAddress">活动与办公地点</label>
              <input type="text" class="form-input" id="stAddress" value="${escapeHtml(s.contact_address || '')}">
            </div>
            <div class="form-group">
              <label class="form-label" for="stEmail">官方联系邮箱</label>
              <input type="text" class="form-input" id="stEmail" value="${escapeHtml(s.contact_email || '')}">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stBilibiliUrl">哔哩哔哩（B站）官方账号链接（显示在底部「联系我们」旁）</label>
              <input type="url" class="form-input" id="stBilibiliUrl" value="${escapeHtml(s.social_bilibili_url || '')}" placeholder="https://space.bilibili.com/...">
            </div>
            <div class="form-group">
              <label class="form-label" for="stDouyinUrl">抖音官方账号链接（显示在底部「联系我们」旁）</label>
              <input type="url" class="form-input" id="stDouyinUrl" value="${escapeHtml(s.social_douyin_url || '')}" placeholder="https://www.douyin.com/user/...">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="stGithubUrl">网站 GitHub 仓库链接（显示在底部版权及技术支持右侧）</label>
              <input type="url" class="form-input" id="stGithubUrl" value="${escapeHtml(s.social_github_url || '')}" placeholder="https://github.com/你的用户名/仓库名">
            </div>
            <div class="form-group">
              <label class="form-label" for="stExtra">补充联系信息（如 QQ 群号等）</label>
              <input type="text" class="form-input" id="stExtra" value="${escapeHtml(s.contact_extra || '')}">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="stCopyright">页脚版权文字</label>
            <input type="text" class="form-input" id="stCopyright" value="${escapeHtml(s.footer_copyright || '')}">
          </div>

          <div style="text-align:right;margin-top:12px;">
            <button type="button" class="btn btn-primary btn-lg" id="saveSettingsBottomBtn">保存全部协会与站点设置</button>
          </div>
        </div>
      </div>
    `;

    const introEditor = window.RichEditor.create(document.getElementById('stIntroEditor'), s.about_intro || '');
    const historyEditor = window.RichEditor.create(document.getElementById('stHistoryEditor'), s.about_history || '');

    document.getElementById('jumpLeadershipBtn').addEventListener('click', () => switchTab('leadership'));
    document.getElementById('jumpIdentityBtn').addEventListener('click', () => switchTab('identity'));

    function bindImgUploader(btnId, fileId, urlId, prevId, maxEdge, onSuccess) {
      const fileEl = document.getElementById(fileId);
      document.getElementById(btnId).addEventListener('click', () => {
        fileEl.value = '';
        fileEl.click();
      });
      fileEl.addEventListener('change', async () => {
        const file = fileEl.files && fileEl.files[0];
        if (!file) return;
        showToast('正在上传图片...', 'info', 1800);
        try {
          const res = await uploadImageWithCompress(file, maxEdge);
          document.getElementById(urlId).value = res.url;
          document.getElementById(prevId).src = res.url;
          if (typeof onSuccess === 'function') onSuccess(res.url);
          showToast('图片上传成功，别忘了点击「保存全部设置」', 'success');
        } catch (err) {
          showToast(err.message || '上传失败', 'error');
        }
      });
    }

    bindImgUploader('stLogoBtn', 'stLogoFile', 'stLogoUrl', 'stLogoPrev', 512, (url) => applyAdminLogo(url));
    bindImgUploader('stNameImgBtn', 'stNameImgFile', 'stNameImgUrl', 'stNameImgPrev', 1600);
    bindImgUploader('stHeroBtn', 'stHeroFile', 'stHeroUrl', 'stHeroPrev', 1920);
    bindImgUploader('stQrWxBtn', 'stQrWxFile', 'stQrWxUrl', 'stQrWxPrev', 800);
    bindImgUploader('stQrGrpBtn', 'stQrGrpFile', 'stQrGrpUrl', 'stQrGrpPrev', 800);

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
      container.innerHTML = depts
        .map(
          (d, idx) => `
        <div style="border:1px solid var(--border-color);border-radius:var(--radius-sm);padding:12px;background:#fafcff;">
          <div class="form-row-2" style="margin-bottom:8px;">
            <input type="text" class="form-input" data-dept-field="name" data-idx="${idx}" value="${escapeHtml(d.name || '')}" placeholder="部门名称（如 竞赛部）">
            <input type="text" class="form-input" data-dept-field="duty" data-idx="${idx}" value="${escapeHtml(d.duty || '')}" placeholder="核心职责一句话">
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" class="form-input" data-dept-field="desc" data-idx="${idx}" value="${escapeHtml(d.desc || '')}" placeholder="部门详细工作说明">
            <button type="button" class="btn btn-danger-outline btn-sm" data-dept-del="${idx}">删除</button>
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
        container.innerHTML = '<div style="font-size:13px;color:var(--text-muted);">暂未添加友情链接，点击右上角「+ 新增友情链接」添加。</div>';
        return;
      }
      container.innerHTML = friendlyLinks
        .map(
          (lk, idx) => `
        <div class="friend-link-row">
          <input type="text" class="form-input" data-fl-field="name" data-idx="${idx}" value="${escapeHtml(lk.name || '')}" placeholder="链接名称（如 西安交通大学官网）">
          <input type="url" class="form-input" data-fl-field="url" data-idx="${idx}" value="${escapeHtml(lk.url || '')}" placeholder="网站链接（https://...）">
          <button type="button" class="btn btn-danger-outline btn-sm" data-fl-del="${idx}">删除</button>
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
      const payload = {
        site_subtitle: document.getElementById('stSubtitle').value.trim(),
        logo_url: logoUrl,
        name_image_url: document.getElementById('stNameImgUrl').value.trim(),
        footer_name_invert: document.getElementById('stFooterNameInvert').checked ? 'true' : 'false',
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
        showToast('协会与站点设置已保存并立即生效', 'success');
      } catch (err) {
        showToast(err.message || '保存失败', 'error');
      }
    }

    document.getElementById('saveSettingsTopBtn').addEventListener('click', saveAllSettings);
    document.getElementById('saveSettingsBottomBtn').addEventListener('click', saveAllSettings);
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

    function copyRolesFromTerm(sourceIdx) {
      const src = terms[sourceIdx];
      if (!src || !Array.isArray(src.members)) return [];
      return src.members.map((m) => ({ role: m.role || '', name: '' }));
    }

    function renderTermsUI() {
      const templateOptionsHtml = terms
        .map((t, idx) => `<option value="${idx}">${escapeHtml(t.term || `第${idx + 1}条`)}（${t.members.length} 个职位）</option>`)
        .join('');

      adminContent.innerHTML = `
        <div class="panel-card">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">历届主席团部长团管理（共 ${terms.length} 届）</h2>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">排在第 1 位的届次为页面主标题展示；其余自动归为下方可展开折叠栏。单个职位可填多人（每行一人或用顿号、分隔）。</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button type="button" class="btn btn-outline" id="addTermBtn">+ 添加空白届次</button>
              <button type="button" class="btn btn-primary" id="saveLeadershipTopBtn">保存全部届次</button>
            </div>
          </div>

          ${
            terms.length
              ? `<div style="padding:12px 20px;background:#f2f7fc;border-bottom:1px solid var(--border-color);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                  <span style="font-size:13.5px;font-weight:700;color:var(--xjtu-blue);">使用模板快速添加新一届：</span>
                  <select class="form-select" id="newTermTemplateSelect" style="width:220px;">
                    ${templateOptionsHtml}
                  </select>
                  <button type="button" class="btn btn-green btn-sm" id="addTermFromTemplateBtn">使用模板新建一届（复制全部职位）</button>
                </div>`
              : ''
          }

          <div class="panel-body">
            ${
              terms.length
                ? terms
                    .map(
                      (t, tIdx) => `
                  <div class="term-edit-card">
                    <div class="term-edit-header">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="badge ${tIdx === 0 ? 'badge-blue' : 'badge-gray'}">${tIdx === 0 ? '现任（页面主标题展示）' : `过往第 ${tIdx} 个展开栏`}</span>
                        <strong style="font-size:15.5px;color:var(--xjtu-blue);">${escapeHtml(t.term || '未命名届次')}${String(t.term || '').includes('主席团') ? '' : '主席团部长团'}</strong>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        ${
                          terms.length > 1
                            ? `<select class="form-select" data-apply-tpl-select="${tIdx}" style="width:170px;padding:5px 8px;font-size:12.5px;">
                                <option value="">选择模板届次...</option>
                                ${terms
                                  .map((ot, oi) => (oi === tIdx ? '' : `<option value="${oi}">${escapeHtml(ot.term || `第${oi + 1}条`)}</option>`))
                                  .join('')}
                              </select>
                              <button type="button" class="btn btn-outline btn-sm" data-apply-tpl-btn="${tIdx}">使用模板</button>`
                            : ''
                        }
                        <button type="button" class="btn btn-outline btn-sm" data-term-up="${tIdx}" ${tIdx === 0 ? 'disabled' : ''}>↑ 上移</button>
                        <button type="button" class="btn btn-outline btn-sm" data-term-down="${tIdx}" ${tIdx === terms.length - 1 ? 'disabled' : ''}>↓ 下移</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" data-term-del="${tIdx}">删除该届</button>
                      </div>
                    </div>

                    <div class="form-row-3">
                      <div class="form-group">
                        <label class="form-label">届次（例如：第26届）*</label>
                        <input type="text" class="form-input" data-term-field="term" data-tidx="${tIdx}" value="${escapeHtml(t.term)}" placeholder="如：第26届">
                      </div>
                      <div class="form-group">
                        <label class="form-label">任期学年（可选）</label>
                        <input type="text" class="form-input" data-term-field="year_range" data-tidx="${tIdx}" value="${escapeHtml(t.year_range)}" placeholder="如：2025-2026学年">
                      </div>
                      <div class="form-group">
                        <label class="form-label">届次说明（可选）</label>
                        <input type="text" class="form-input" data-term-field="note" data-tidx="${tIdx}" value="${escapeHtml(t.note)}" placeholder="可留空">
                      </div>
                    </div>

                    <div style="display:flex;align-items:center;justify-content:space-between;margin:6px 0 10px;gap:8px;flex-wrap:wrap;">
                      <span style="font-size:13.5px;font-weight:700;color:var(--text-primary);">成员列表（单职位支持填多人：每行填一个名字或用顿号、隔开）</span>
                      <button type="button" class="btn btn-outline btn-sm" data-add-member="${tIdx}">+ 添加职位/成员</button>
                    </div>

                    <div>
                      ${
                        t.members.length
                          ? t.members
                              .map(
                                (m, mIdx) => `
                            <div class="member-edit-row" style="align-items:start;">
                              <input type="text" class="form-input" data-mfield="role" data-tidx="${tIdx}" data-midx="${mIdx}" value="${escapeHtml(m.role)}" placeholder="职位（如 会长 / 副会长 / 竞赛部部长）">
                              <textarea class="form-textarea" rows="2" style="min-height:42px;padding:7px 10px;" data-mfield="name" data-tidx="${tIdx}" data-midx="${mIdx}" placeholder="姓名（多人请换行或用顿号、分隔，如：&#10;张同学&#10;李同学）">${escapeHtml(m.name)}</textarea>
                              <div style="display:flex;gap:4px;padding-top:3px;">
                                <button type="button" class="btn btn-outline btn-sm" data-m-up="${tIdx}:${mIdx}" ${mIdx === 0 ? 'disabled' : ''} style="padding:4px 8px;">↑</button>
                                <button type="button" class="btn btn-outline btn-sm" data-m-down="${tIdx}:${mIdx}" ${mIdx === t.members.length - 1 ? 'disabled' : ''} style="padding:4px 8px;">↓</button>
                                <button type="button" class="btn btn-danger-outline btn-sm" data-m-del="${tIdx}:${mIdx}" style="padding:4px 8px;">删除</button>
                              </div>
                            </div>
                          `
                              )
                              .join('')
                          : '<div style="font-size:13px;color:var(--text-muted);padding:8px 0;">暂无成员，点击右侧「+ 添加职位/成员」或使用上方「使用模板」复制往届职位。</div>'
                      }
                    </div>
                  </div>
                `
                    )
                    .join('')
                : '<div class="empty-state"><div class="empty-state-title">暂未添加任何届次</div><p style="margin:0;font-size:13px;">点击右上角「+ 添加空白届次」开始录入</p></div>'
            }

            <div style="text-align:right;margin-top:12px;">
              <button type="button" class="btn btn-primary btn-lg" id="saveLeadershipBottomBtn">保存全部历届名单</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById('addTermBtn').addEventListener('click', () => {
        terms.unshift({
          term: '新一届',
          year_range: '',
          note: '',
          members: [{ role: '会长', name: '' }],
        });
        renderTermsUI();
        showToast('已添加空白新届次到最上方，请填写届次与成员', 'info');
      });

      const addFromTplBtn = document.getElementById('addTermFromTemplateBtn');
      if (addFromTplBtn) {
        addFromTplBtn.addEventListener('click', () => {
          const sel = document.getElementById('newTermTemplateSelect');
          const srcIdx = Number(sel.value);
          if (Number.isNaN(srcIdx) || !terms[srcIdx]) return;
          const copied = copyRolesFromTerm(srcIdx);
          terms.unshift({
            term: '新一届',
            year_range: '',
            note: '',
            members: copied.length ? copied : [{ role: '会长', name: '' }],
          });
          renderTermsUI();
          showToast(`已复制「${terms[srcIdx + 1].term}」的全部 ${copied.length} 个职位到新一届`, 'success');
        });
      }

      adminContent.querySelectorAll('[data-apply-tpl-btn]').forEach((b) => {
        b.addEventListener('click', () => {
          const targetIdx = Number(b.getAttribute('data-apply-tpl-btn'));
          const sel = adminContent.querySelector(`[data-apply-tpl-select="${targetIdx}"]`);
          if (!sel || sel.value === '') {
            return showToast('请先在左侧下拉框选择要复制的模板届次', 'warning');
          }
          const srcIdx = Number(sel.value);
          if (!terms[srcIdx]) return;
          if (!window.confirm(`确定将「${terms[srcIdx].term}」的全部职位复制到「${terms[targetIdx].term || '当前届次'}」吗？（当前届次原有成员列表将被模板职位替换，姓名置空）`)) {
            return;
          }
          terms[targetIdx].members = copyRolesFromTerm(srcIdx);
          renderTermsUI();
          showToast(`已将「${terms[srcIdx].term}」的全部职位复制到当前届次`, 'success');
        });
      });

      adminContent.querySelectorAll('[data-term-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const i = Number(inp.getAttribute('data-tidx'));
          terms[i][inp.getAttribute('data-term-field')] = inp.value;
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
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-term-up'));
          if (i <= 0) return;
          [terms[i - 1], terms[i]] = [terms[i], terms[i - 1]];
          renderTermsUI();
        });
      });
      adminContent.querySelectorAll('[data-term-down]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-term-down'));
          if (i >= terms.length - 1) return;
          [terms[i], terms[i + 1]] = [terms[i + 1], terms[i]];
          renderTermsUI();
        });
      });
      adminContent.querySelectorAll('[data-term-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-term-del'));
          if (!window.confirm(`确定要删除「${terms[i].term || '该届'}」的名单吗？`)) return;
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
        b.addEventListener('click', () => {
          const [ti, mi] = b.getAttribute('data-m-up').split(':').map(Number);
          if (mi <= 0) return;
          const list = terms[ti].members;
          [list[mi - 1], list[mi]] = [list[mi], list[mi - 1]];
          renderTermsUI();
        });
      });
      adminContent.querySelectorAll('[data-m-down]').forEach((b) => {
        b.addEventListener('click', () => {
          const [ti, mi] = b.getAttribute('data-m-down').split(':').map(Number);
          const list = terms[ti].members;
          if (mi >= list.length - 1) return;
          [list[mi], list[mi + 1]] = [list[mi + 1], list[mi]];
          renderTermsUI();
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
          const res = await apiFetch('/api/admin/system/leadership', {
            method: 'PUT',
            body: { terms },
          });
          terms = res.terms || terms;
          showToast(res.message || '保存成功', 'success');
          renderTermsUI();
        } catch (err) {
          showToast(err.message || '保存失败', 'error');
        }
      }

      document.getElementById('saveLeadershipTopBtn').addEventListener('click', saveTerms);
      document.getElementById('saveLeadershipBottomBtn').addEventListener('click', saveTerms);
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
    let activeSub = 'emblem';
    let otherCatFilter = '全部';

    function getOtherSubCatBadge(cat) {
      if (cat === '赛事标识') return 'badge-cat-zhanbao';
      if (cat === '赛季标识') return 'badge-cat-renwu';
      if (cat === '标语') return 'badge-cat-jiaoliu';
      return 'badge-cat-yaowen';
    }

    function renderFileListHtml(list, scopeKey) {
      if (!list.length) {
        return '<div style="font-size:13px;color:var(--text-muted);padding:12px;border:1px dashed var(--border-strong);border-radius:var(--radius-sm);text-align:center;">暂未上传文件，支持一次多选批量上传多张图片或源文件（PDF/ZIP/文档等）。</div>';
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
            <input type="text" class="form-input" data-idfile-field="title" data-scope="${scopeKey}" data-idx="${idx}" value="${escapeHtml(f.title || '')}" placeholder="文件展示名称">
            <input type="text" class="form-input" data-idfile-field="desc" data-scope="${scopeKey}" data-idx="${idx}" value="${escapeHtml(f.desc || '')}" placeholder="使用说明或备注（可选）" style="font-size:13px;">
            <div style="font-size:12px;color:var(--text-muted);">
              ${f.file_name ? `文件名：${escapeHtml(f.file_name)}` : ''} ${f.file_size ? `· ${formatBytes(f.file_size)}` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-danger-outline btn-sm" data-idfile-del="${scopeKey}:${idx}">删除</button>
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

    async function handleBatchUpload(files, scopeKey, isImageMode) {
      const arr = getTargetFilesArray(scopeKey);
      const list = Array.from(files || []);
      if (!list.length) return;
      showToast(`正在上传 ${list.length} 个文件...`, 'info', 2500);
      for (const file of list) {
        try {
          if (isImageMode) {
            const res = await uploadImageWithCompress(file, 1920);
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
          } else {
            const res = await uploadRawFile(file);
            const isImg = /\.(jpg|jpeg|png|webp|gif)$/i.test(res.originalName || '');
            arr.push({
              title: (res.originalName || file.name || '标识文件').replace(/\.[^.]+$/, ''),
              desc: '',
              image_url: isImg ? res.url : '',
              file_url: res.url,
              file_name: res.originalName || file.name,
              file_ext: res.ext || 'FILE',
              file_size: res.size || 0,
            });
          }
        } catch (err) {
          showToast(`${file.name} 上传失败：${err.message}`, 'error');
        }
      }
      showToast('批量上传完成，别忘了点击「保存全部标识配置」', 'success');
      renderIdentityUI();
    }

    function renderIdentityUI() {
      let bodyHtml = '';
      if (activeSub === 'emblem') {
        bodyHtml = `
          <div class="form-group">
            <label class="form-label" for="idEmblemDesc">会徽释义与使用说明</label>
            <textarea class="form-textarea" id="idEmblemDesc" placeholder="说明会徽的设计理念、标准色值（交大蓝 RGB 0/78/151）与使用要求">${escapeHtml(cfg.emblem_desc)}</textarea>
          </div>
          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
              <label class="form-label" style="margin:0;">会徽多文件列表（共 ${cfg.emblem_files.length} 份）</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input type="file" id="idEmblemImgInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="hidden">
                <input type="file" id="idEmblemDocInput" multiple class="hidden">
                <button type="button" class="btn btn-primary btn-sm" id="idEmblemImgBtn">+ 批量上传会徽图片</button>
                <button type="button" class="btn btn-outline btn-sm" id="idEmblemDocBtn">+ 批量上传源文件/PDF/ZIP</button>
              </div>
            </div>
            ${renderFileListHtml(cfg.emblem_files, 'emblem')}
          </div>
        `;
      } else if (activeSub === 'combo') {
        bodyHtml = `
          <div class="form-group">
            <label class="form-label" for="idComboDesc">会徽组合规范说明</label>
            <textarea class="form-textarea" id="idComboDesc" placeholder="说明会徽与多字体名称横排、竖排、最小安全留白等使用规范">${escapeHtml(cfg.combo_desc)}</textarea>
          </div>
          <div class="form-group">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
              <label class="form-label" style="margin:0;">会徽组合规范文件列表（共 ${cfg.combo_files.length} 份）</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input type="file" id="idComboImgInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="hidden">
                <input type="file" id="idComboDocInput" multiple class="hidden">
                <button type="button" class="btn btn-primary btn-sm" id="idComboImgBtn">+ 批量上传规范图样</button>
                <button type="button" class="btn btn-outline btn-sm" id="idComboDocBtn">+ 批量上传规范文档/ZIP</button>
              </div>
            </div>
            ${renderFileListHtml(cfg.combo_files, 'combo')}
          </div>
        `;
      } else if (activeSub === 'other') {
        const indexedList = cfg.anniversaries
          .map((ann, aIdx) => ({ ann, aIdx }))
          .filter(({ ann }) => otherCatFilter === '全部' || (ann.sub_category || '周年标识') === otherCatFilter);

        bodyHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
            <div class="toolbar-inline">
              <span style="font-size:13.5px;color:var(--text-secondary);">按子分类筛选：</span>
              <select class="form-select" id="idOtherCatFilter" style="width:150px;">
                <option value="全部" ${otherCatFilter === '全部' ? 'selected' : ''}>全部子分类</option>
                ${OTHER_SUBCATS.map((c) => `<option value="${c}" ${otherCatFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="btn btn-green btn-sm" id="addAnniversaryBtn">+ 新增其他标识项目</button>
          </div>

          ${
            indexedList.length
              ? indexedList
                  .map(
                    ({ ann, aIdx }) => `
                <div class="term-edit-card">
                  <div class="term-edit-header">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="badge ${getOtherSubCatBadge(ann.sub_category || '周年标识')}">${escapeHtml(ann.sub_category || '周年标识')}</span>
                      <strong>${escapeHtml(ann.title || ann.label || '未命名标识项目')}</strong>
                      ${ann.label ? `<span class="badge badge-gray">${escapeHtml(ann.label)}</span>` : ''}
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-outline btn-sm" data-ann-up="${aIdx}" ${aIdx === 0 ? 'disabled' : ''}>↑ 上移</button>
                      <button type="button" class="btn btn-outline btn-sm" data-ann-down="${aIdx}" ${aIdx === cfg.anniversaries.length - 1 ? 'disabled' : ''}>↓ 下移</button>
                      <button type="button" class="btn btn-danger-outline btn-sm" data-ann-del="${aIdx}">删除该项</button>
                    </div>
                  </div>

                  <div class="form-row-3">
                    <div class="form-group">
                      <label class="form-label">子分类（前台不同颜色区分）*</label>
                      <select class="form-select" data-ann-field="sub_category" data-aidx="${aIdx}">
                        ${OTHER_SUBCATS.map((c) => `<option value="${c}" ${(ann.sub_category || '周年标识') === c ? 'selected' : ''}>${c}</option>`).join('')}
                      </select>
                    </div>
                    <div class="form-group">
                      <label class="form-label">标题 *</label>
                      <input type="text" class="form-input" data-ann-field="title" data-aidx="${aIdx}" value="${escapeHtml(ann.title)}" placeholder="如：30周年纪念标识 / 2026交大杯赛事标识">
                    </div>
                    <div class="form-group">
                      <label class="form-label">补充短标注（可选，如 30周年）</label>
                      <input type="text" class="form-input" data-ann-field="label" data-aidx="${aIdx}" value="${escapeHtml(ann.label)}" placeholder="可留空，如：30周年 / 2026赛季">
                    </div>
                  </div>

                  <div class="form-group">
                    <label class="form-label">设计理念与说明</label>
                    <textarea class="form-textarea" data-ann-field="desc" data-aidx="${aIdx}" style="min-height:66px;" placeholder="填写该标识或标语的设计释义与使用场景">${escapeHtml(ann.desc)}</textarea>
                  </div>

                  <div class="form-group" style="margin-bottom:0;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                      <label class="form-label" style="margin:0;">该项目标识文件（共 ${ann.files.length} 份）</label>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <input type="file" data-ann-img-input="${aIdx}" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="hidden">
                        <input type="file" data-ann-doc-input="${aIdx}" multiple class="hidden">
                        <button type="button" class="btn btn-primary btn-sm" data-ann-img-btn="${aIdx}">+ 批量上传图片</button>
                        <button type="button" class="btn btn-outline btn-sm" data-ann-doc-btn="${aIdx}">+ 批量上传文件/ZIP</button>
                      </div>
                    </div>
                    ${renderFileListHtml(ann.files, `ann-${aIdx}`)}
                  </div>
                </div>
              `
                  )
                  .join('')
              : '<div class="empty-state"><div class="empty-state-title">当前筛选下暂无其他标识项目</div><p style="margin:0;font-size:13px;">点击右上角「+ 新增其他标识项目」即可添加周年标识、赛事标识、赛季标识或标语</p></div>'
          }
        `;
      }

      adminContent.innerHTML = `
        <div class="panel-card">
          <div class="panel-header">
            <div>
              <h2 class="panel-title">协会标识独立管理（对应前台「协会概况 → 协会标识」三子页）</h2>
              <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">分别管理「会徽」「会徽组合规范」「其他标识（周年/赛事/赛季/标语，前台默认折叠点击展开）」的说明与文件。</div>
            </div>
            <button type="button" class="btn btn-primary" id="saveIdentityTopBtn">保存全部标识配置</button>
          </div>
          <div class="panel-body">
            <div class="admin-subtabs">
              <button type="button" class="admin-subtab ${activeSub === 'emblem' ? 'active' : ''}" data-id-sub="emblem">① 会徽（${cfg.emblem_files.length}）</button>
              <button type="button" class="admin-subtab ${activeSub === 'combo' ? 'active' : ''}" data-id-sub="combo">② 会徽组合规范（${cfg.combo_files.length}）</button>
              <button type="button" class="admin-subtab ${activeSub === 'other' ? 'active' : ''}" data-id-sub="other">③ 其他标识（${cfg.anniversaries.length} 项）</button>
            </div>

            ${bodyHtml}

            <div style="text-align:right;margin-top:18px;padding-top:14px;border-top:1px solid var(--border-color);">
              <button type="button" class="btn btn-primary btn-lg" id="saveIdentityBottomBtn">保存全部标识配置</button>
            </div>
          </div>
        </div>
      `;

      adminContent.querySelectorAll('[data-id-sub]').forEach((b) => {
        b.addEventListener('click', () => {
          activeSub = b.getAttribute('data-id-sub');
          renderIdentityUI();
        });
      });

      const otherFilterSel = document.getElementById('idOtherCatFilter');
      if (otherFilterSel) {
        otherFilterSel.addEventListener('change', () => {
          otherCatFilter = otherFilterSel.value;
          renderIdentityUI();
        });
      }

      const embDesc = document.getElementById('idEmblemDesc');
      if (embDesc) embDesc.addEventListener('input', () => { cfg.emblem_desc = embDesc.value; });
      const cmbDesc = document.getElementById('idComboDesc');
      if (cmbDesc) cmbDesc.addEventListener('input', () => { cfg.combo_desc = cmbDesc.value; });

      const bindPair = (btnId, inpId, scopeKey, isImg) => {
        const btn = document.getElementById(btnId);
        const inp = document.getElementById(inpId);
        if (!btn || !inp) return;
        btn.addEventListener('click', () => { inp.value = ''; inp.click(); });
        inp.addEventListener('change', () => handleBatchUpload(inp.files, scopeKey, isImg));
      };
      bindPair('idEmblemImgBtn', 'idEmblemImgInput', 'emblem', true);
      bindPair('idEmblemDocBtn', 'idEmblemDocInput', 'emblem', false);
      bindPair('idComboImgBtn', 'idComboImgInput', 'combo', true);
      bindPair('idComboDocBtn', 'idComboDocInput', 'combo', false);

      const addAnnBtn = document.getElementById('addAnniversaryBtn');
      if (addAnnBtn) {
        addAnnBtn.addEventListener('click', () => {
          const defaultCat = otherCatFilter !== '全部' ? otherCatFilter : '周年标识';
          cfg.anniversaries.unshift({
            sub_category: defaultCat,
            label: '',
            title: '',
            desc: '',
            files: [],
          });
          renderIdentityUI();
        });
      }

      adminContent.querySelectorAll('[data-ann-field]').forEach((el) => {
        const ev = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(ev, () => {
          const i = Number(el.getAttribute('data-aidx'));
          cfg.anniversaries[i][el.getAttribute('data-ann-field')] = el.value;
          if (el.tagName === 'SELECT') renderIdentityUI();
        });
      });
      adminContent.querySelectorAll('[data-ann-up]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-ann-up'));
          if (i <= 0) return;
          [cfg.anniversaries[i - 1], cfg.anniversaries[i]] = [cfg.anniversaries[i], cfg.anniversaries[i - 1]];
          renderIdentityUI();
        });
      });
      adminContent.querySelectorAll('[data-ann-down]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-ann-down'));
          if (i >= cfg.anniversaries.length - 1) return;
          [cfg.anniversaries[i], cfg.anniversaries[i + 1]] = [cfg.anniversaries[i + 1], cfg.anniversaries[i]];
          renderIdentityUI();
        });
      });
      adminContent.querySelectorAll('[data-ann-del]').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.getAttribute('data-ann-del'));
          if (!window.confirm(`确定要删除「${cfg.anniversaries[i].title || cfg.anniversaries[i].label || '该项目'}」吗？`)) return;
          cfg.anniversaries.splice(i, 1);
          renderIdentityUI();
        });
      });
      adminContent.querySelectorAll('[data-ann-img-btn]').forEach((b) => {
        const idx = b.getAttribute('data-ann-img-btn');
        const inp = adminContent.querySelector(`[data-ann-img-input="${idx}"]`);
        b.addEventListener('click', () => { inp.value = ''; inp.click(); });
        inp.addEventListener('change', () => handleBatchUpload(inp.files, `ann-${idx}`, true));
      });
      adminContent.querySelectorAll('[data-ann-doc-btn]').forEach((b) => {
        const idx = b.getAttribute('data-ann-doc-btn');
        const inp = adminContent.querySelector(`[data-ann-doc-input="${idx}"]`);
        b.addEventListener('click', () => { inp.value = ''; inp.click(); });
        inp.addEventListener('change', () => handleBatchUpload(inp.files, `ann-${idx}`, false));
      });

      adminContent.querySelectorAll('[data-idfile-field]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const scope = inp.getAttribute('data-scope');
          const idx = Number(inp.getAttribute('data-idx'));
          const arr = getTargetFilesArray(scope);
          if (arr[idx]) arr[idx][inp.getAttribute('data-idfile-field')] = inp.value;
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

      async function saveIdentity() {
        try {
          const res = await apiFetch('/api/admin/system/identity', {
            method: 'PUT',
            body: { config: cfg },
          });
          showToast(res.message || '协会标识已保存', 'success');
        } catch (err) {
          showToast(err.message || '保存失败', 'error');
        }
      }

      document.getElementById('saveIdentityTopBtn').addEventListener('click', saveIdentity);
      document.getElementById('saveIdentityBottomBtn').addEventListener('click', saveIdentity);
    }

    renderIdentityUI();
  }

  /* ==================== 5.5 后台一级页面名称设置（超管） ==================== */
  async function renderMenuLabelsPanel() {
    const data = await apiFetch('/api/admin/system/nav-labels');
    const labels = data.labels || { ...DEFAULT_TAB_TITLES };
    const defaults = data.defaults || { ...DEFAULT_TAB_TITLES };
    applyAdminNavLabels(labels);

    const itemsMeta = [
      { key: 'dashboard', group: '内容维护', desc: '后台登录后的默认总览首页' },
      { key: 'news', group: '内容维护', desc: '发布新闻与首页滚动大展板拖拽排序' },
      { key: 'notices', group: '内容维护', desc: '发布与管理协会通知公告' },
      { key: 'archives', group: '内容维护', desc: '历届赛事成绩、图文与精选照片记录' },
      { key: 'resources', group: '内容维护', desc: '章程、规程、表格及网盘资料管理' },
      { key: 'settings', group: '协会与系统', desc: '会徽、名称图、协会简介、友情链接、加入我们与联系我们/GitHub' },
      { key: 'leadership', group: '协会与系统', desc: '历届主席团部长团独立管理（支持多人与使用模板）' },
      { key: 'identity', group: '协会与系统', desc: '会徽、会徽组合规范与其他标识（周年/赛事/赛季/标语）多文件管理' },
      { key: 'menu_labels', group: '协会与系统', desc: '当前正在查看的后台页面名称设置页' },
      { key: 'users', group: '协会与系统', desc: '管理干事账号、权限与换届停用' },
      { key: 'backup', group: '协会与系统', desc: '整站数据与上传附件一键备份恢复' },
      { key: 'logs', group: '协会与系统', desc: '查看管理员与干事的历史操作记录' },
    ];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">后台一级页面显示名称自定义</h2>
            <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">随时修改左侧菜单与顶部标题栏中各个一级页面的名称（留空则自动使用默认名称），保存后所有管理员账号即时生效。</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="resetNavLabelsBtn">恢复全部默认名称</button>
            <button type="button" class="btn btn-primary" id="saveNavLabelsBtn">保存页面名称</button>
          </div>
        </div>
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
                <div class="form-hint">${escapeHtml(m.desc)}</div>
              </div>
            `
              )
              .join('')}
          </div>
          <div style="text-align:right;margin-top:18px;">
            <button type="button" class="btn btn-primary btn-lg" id="saveNavLabelsBottomBtn">保存全部页面名称</button>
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
        showToast(res.message || '后台页面名称已更新', 'success');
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
    document.getElementById('saveNavLabelsBottomBtn').addEventListener('click', () => doSaveLabels(collectLabelsFromInputs()));
    document.getElementById('resetNavLabelsBtn').addEventListener('click', async () => {
      if (!window.confirm('确定要把后台所有一级页面名称恢复为系统默认名称吗？')) return;
      await doSaveLabels({ ...defaults });
      renderMenuLabelsPanel();
    });
  }

  /* ==================== 6. 管理员与干事账号（超管） ==================== */
  async function renderUsersPanel() {
    const data = await apiFetch('/api/admin/system/users');
    state.users = data.items || [];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">管理员与部门干事账号（${state.users.length}）</h2>
            <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">换届交接建议：为新会长创建超级管理员账号，对离任干事点击「编辑 → 停用账号」（停用后立刻踢出登录，但历史发布人名字完整保留）。</div>
          </div>
          <button type="button" class="btn btn-primary" id="addUserBtn">+ 新增管理员/干事</button>
        </div>

        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>用户名</th>
                <th>显示名称</th>
                <th>所属部门</th>
                <th>角色</th>
                <th>状态</th>
                <th>最近登录</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${state.users
                .map(
                  (u) => `
                <tr>
                  <td><strong>${escapeHtml(u.username)}</strong>${u.id === state.user.id ? ' <span class="badge badge-gold">当前</span>' : ''}</td>
                  <td>${escapeHtml(u.display_name)}</td>
                  <td>${escapeHtml(u.department || '—')}</td>
                  <td>${u.role === 'superadmin' ? '<span class="badge badge-blue">超级管理员</span>' : '<span class="badge badge-gray">普通干事</span>'}</td>
                  <td>${u.is_active ? '<span class="badge badge-green">正常启用</span>' : '<span class="badge badge-red">已停用</span>'}</td>
                  <td style="white-space:nowrap;">${u.last_login_at ? formatDateTime(u.last_login_at) : '从未登录'}</td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-outline btn-sm" data-edit-user="${u.id}">编辑 / 改密</button>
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
        if (!window.confirm('确定要永久删除该账号吗？（建议离任干事优先选择「停用」而非删除）')) return;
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
      title: isEdit ? `编辑账号：${existing.username}` : '新增管理员 / 干事账号',
      size: 'sm',
      bodyHtml: `
        ${
          !isEdit
            ? `<div class="form-group">
                <label class="form-label" for="uUsername">登录用户名 *</label>
                <input type="text" class="form-input" id="uUsername" placeholder="3~32位英文/数字/下划线，如 jingsai_li">
              </div>`
            : ''
        }
        <div class="form-group">
          <label class="form-label" for="uDisplay">显示名称 *</label>
          <input type="text" class="form-input" id="uDisplay" value="${escapeHtml(existing ? existing.display_name : '')}" placeholder="例如：竞赛部-李同学（将显示在公告发布人处）">
        </div>
        <div class="form-group">
          <label class="form-label" for="uDept">所属部门</label>
          <input type="text" class="form-input" id="uDept" value="${escapeHtml(existing ? existing.department : '')}" placeholder="如：主席团、竞赛部、宣传部、秘书处、裁判委员会">
        </div>
        <div class="form-group">
          <label class="form-label" for="uRole">权限角色</label>
          <select class="form-select" id="uRole">
            <option value="admin" ${!existing || existing.role === 'admin' ? 'selected' : ''}>普通干事（可发公告、传资料、录存档）</option>
            <option value="superadmin" ${existing && existing.role === 'superadmin' ? 'selected' : ''}>超级管理员（全部权限 + 站点设置 + 账号管理 + 整站备份）</option>
          </select>
        </div>
        ${
          isEdit
            ? `<div class="form-group">
                <label class="checkbox-inline">
                  <input type="checkbox" id="uActive" ${existing.is_active ? 'checked' : ''}> 账号启用状态（取消勾选则立即停用）
                </label>
              </div>`
            : ''
        }
        <div class="form-group">
          <label class="form-label" for="uPassword">${isEdit ? '重置密码（留空表示不修改密码）' : '初始密码（至少 6 位）*'}</label>
          <input type="password" class="form-input" id="uPassword" placeholder="${isEdit ? '如需重置请输入新密码' : '请设置初始密码'}">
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
        display_name: document.getElementById('uDisplay').value.trim(),
        department: document.getElementById('uDept').value.trim(),
        role: document.getElementById('uRole').value,
      };
      const pwd = document.getElementById('uPassword').value;
      if (pwd) payload.password = pwd;
      if (!isEdit) {
        payload.username = document.getElementById('uUsername').value.trim();
      } else {
        payload.is_active = document.getElementById('uActive').checked;
      }

      try {
        if (isEdit) {
          await apiFetch(`/api/admin/system/users/${existing.id}`, { method: 'PUT', body: payload });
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

  /* ==================== 7. 整站备份与恢复（超管） ==================== */
  function renderBackupPanel() {
    adminContent.innerHTML = `
      <div class="backup-grid">
        <div class="backup-box">
          <span class="badge badge-green" style="margin-bottom:10px;">防丢与换服务器必备</span>
          <h2 style="margin:0 0 8px;font-size:18px;color:var(--xjtu-blue-dark);">一键导出整站备份 (.zip)</h2>
          <p style="margin:0 0 18px;font-size:13.5px;color:var(--text-secondary);line-height:1.7;">
            打包下载完整的 <strong>SQLite 数据库（全部新闻动态、通知公告、赛事记录、资料清单、协会配置、账号与日志）</strong> 以及 <strong>所有本地上传的文档与照片</strong>。
            <br>建议每学期重大赛事结束、换届交接前或每月定期导出一次存到协会网盘/本地电脑。
          </p>
          <a href="/api/admin/system/backup" class="btn btn-primary btn-lg" id="exportBackupBtn">立即下载整站备份包 (.zip)</a>
        </div>

        <div class="backup-box danger-box">
          <span class="badge badge-red" style="margin-bottom:10px;">高风险操作 · 搬家还原</span>
          <h2 style="margin:0 0 8px;font-size:18px;color:#991b1b;">一键导入恢复整站备份</h2>
          <p style="margin:0 0 16px;font-size:13.5px;color:var(--text-secondary);line-height:1.7;">
            选择此前由本系统导出的 <code>.zip</code> 备份包，将自动校验数据完整性、为当前数据创建恢复前快照，并一键还原全部数据库与上传文件（无需重启服务器）。
          </p>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            <input type="file" id="restoreZipInput" accept=".zip" class="form-input" style="max-width:280px;">
            <button type="button" class="btn btn-danger" id="restoreBackupBtn">开始校验并恢复</button>
          </div>
          <div id="restoreResultMsg" style="margin-top:12px;font-size:13px;"></div>
        </div>
      </div>
    `;

    document.getElementById('restoreBackupBtn').addEventListener('click', async () => {
      const fileInput = document.getElementById('restoreZipInput');
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        return showToast('请先选择一个由本系统导出的 .zip 备份包', 'warning');
      }
      if (!window.confirm('警告：恢复操作将用备份包中的内容替换当前全站数据与上传文件（系统会自动先快照当前状态）。确认继续吗？')) {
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
        btn.textContent = '开始校验并恢复';
      }
    });
  }

  /* ==================== 8. 操作留痕日志（超管） ==================== */
  async function renderLogsPanel(action = '全部') {
    const params = new URLSearchParams({ limit: '100' });
    if (action && action !== '全部') params.set('action', action);
    const data = await apiFetch(`/api/admin/system/logs?${params.toString()}`);
    const logs = data.items || [];
    const actions = ['全部', ...(data.actions || [])];

    adminContent.innerHTML = `
      <div class="panel-card">
        <div class="panel-header">
          <div class="toolbar-inline">
            <h2 class="panel-title">后台操作留痕日志（最近 ${logs.length} 条）</h2>
            <select class="form-select" id="adminLogActionFilter" style="width:190px;">
              ${actions
                .map((act) => `<option value="${escapeHtml(act)}" ${act === action ? 'selected' : ''}>${act === '全部' ? '全部操作类型' : escapeHtml(act)}</option>`)
                .join('')}
            </select>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="refreshLogsBtn">刷新日志</button>
        </div>
        <div class="table-responsive">
          <table class="admin-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>操作人</th>
                <th>动作类型</th>
                <th>操作详情</th>
              </tr>
            </thead>
            <tbody>
              ${
                logs.length
                  ? logs
                      .map(
                        (l) => `
                    <tr>
                      <td style="white-space:nowrap;">${formatDateTime(l.created_at)}</td>
                      <td>${escapeHtml(l.display_name)} <span style="color:var(--text-muted);">(${escapeHtml(l.username)})</span></td>
                      <td><span class="badge badge-blue">${escapeHtml(l.action)}</span></td>
                      <td>${escapeHtml(l.target)}</td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:32px;">暂无匹配的日志记录</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const reloadLogs = () => renderLogsPanel(document.getElementById('adminLogActionFilter').value);
    document.getElementById('adminLogActionFilter').addEventListener('change', reloadLogs);
    document.getElementById('refreshLogsBtn').addEventListener('click', reloadLogs);
  }

  // 启动认证检查
  checkSession();
})();
