/* =========================================================
   西安交通大学学生足球协会官方网站 - 访客端交互控制器
   ========================================================= */
(function () {
  const { apiFetch, escapeHtml, formatDate, formatBytes, showToast, copyText } = window.AppApi;

  const state = {
    settings: null,
    stats: null,
    noticeFilter: { category: '全部', q: '', page: 1 },
    resourceFilter: { category: '全部', q: '', page: 1 },
    archiveFilter: { year: '全部', eventType: '全部', q: '', page: 1 },
    lightboxImages: [],
    lightboxIndex: 0,
  };

  const mainEl = document.getElementById('appMain');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');

  function applySiteBranding(settings) {
    if (!settings) return;
    state.settings = settings;
    const siteName = settings.site_name || '西安交通大学学生足球协会';
    const logoUrl = settings.logo_url || '/assets/logo-default.svg';
    const nameImgUrl = settings.name_image_url || '/assets/name-default.svg';
    const invertFooterName = settings.footer_name_invert !== 'false';
    const subtitle = settings.site_subtitle || '';

    document.title = `${siteName}官方网站`;
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const setImg = (id, src) => {
      const el = document.getElementById(id);
      if (el && src) el.src = src;
    };

    const faviconEl = document.getElementById('siteFavicon');
    if (faviconEl && logoUrl) faviconEl.href = logoUrl;

    setText('topSlogan', subtitle);
    setText('footerSubtitle', subtitle);
    setText('footerAddress', `地址：${settings.contact_address || '西安交通大学'}`);
    setText('footerEmail', `邮箱：${settings.contact_email || '待补充'}`);
    setText('footerExtra', settings.contact_extra || '');
    setText('footerCopyright', settings.footer_copyright || `© ${siteName}`);
    setImg('siteLogo', logoUrl);
    setImg('footerLogo', logoUrl);
    setImg('siteNameImg', nameImgUrl);
    setImg('footerNameImg', nameImgUrl);

    const footerNameImg = document.getElementById('footerNameImg');
    if (footerNameImg) {
      footerNameImg.classList.toggle('invert-on-dark', invertFooterName);
    }

    const linksEl = document.getElementById('footerFriendlyLinks');
    if (linksEl) {
      const links = Array.isArray(settings.friendly_links_list) ? settings.friendly_links_list : [];
      if (links.length) {
        linksEl.innerHTML = links
          .map(
            (lk) =>
              `<li><a href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(lk.name)}</a></li>`
          )
          .join('');
      } else {
        linksEl.innerHTML = '<li style="opacity:.65;">暂未配置友情链接</li>';
      }
    }
  }

  async function ensureSiteSettings() {
    if (state.settings) return state.settings;
    const data = await apiFetch('/api/public/site');
    state.stats = data.stats;
    applySiteBranding(data.settings);
    return data.settings;
  }

  function updateActiveNav(section) {
    document.querySelectorAll('.nav-link[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-nav') === section);
    });
  }

  function closeMobileDrawer() {
    mobileDrawer.classList.remove('open');
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function getCategoryBadgeClass(cat) {
    if (cat === '赛事通知') return 'badge-green';
    if (cat === '招新公告') return 'badge-gold';
    if (cat === '训练安排') return 'badge-blue';
    return 'badge-gray';
  }

  function renderNoticeCard(n) {
    const pinnedHtml = n.is_pinned ? '<span class="badge badge-gold">置顶</span>' : '';
    const attachHtml =
      Array.isArray(n.attachments) && n.attachments.length > 0
        ? `<span>含 ${n.attachments.length} 个附件</span>`
        : '';

    return `
      <a class="notice-card ${n.is_pinned ? 'pinned' : ''}" href="#/notices/${n.id}">
        <div class="notice-meta-top">
          ${pinnedHtml}
          <span class="badge ${getCategoryBadgeClass(n.category)}">${escapeHtml(n.category)}</span>
          <span style="font-size:12.5px;color:var(--text-muted);margin-left:auto;">${formatDate(n.published_at)}</span>
        </div>
        <h3 class="notice-title">${escapeHtml(n.title)}</h3>
        ${n.summary ? `<p class="notice-summary">${escapeHtml(n.summary)}</p>` : ''}
        <div class="notice-meta-bottom">
          <span>发布人：${escapeHtml(n.author_name || '西交大足协')}</span>
          <span>阅读 ${Number(n.views || 0)}</span>
          ${attachHtml}
        </div>
      </a>
    `;
  }

  function renderResourceCard(r) {
    const extRaw = (r.file_ext || (r.storage_type === 'external' ? 'LINK' : 'FILE')).toUpperCase();
    const extCls = `ext-${extRaw.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const isExt = r.storage_type === 'external';
    const sizeText = isExt ? '外链资源' : formatBytes(r.file_size);

    return `
      <div class="resource-card">
        <div class="file-type-pill ${extCls}">${escapeHtml(extRaw.slice(0, 5))}</div>
        <div class="resource-body">
          <h3 class="resource-title">${escapeHtml(r.title)}</h3>
          ${r.description ? `<p class="resource-desc">${escapeHtml(r.description)}</p>` : ''}
          <div class="resource-footer">
            <div class="resource-meta">
              <span class="badge badge-blue">${escapeHtml(r.category)}</span>
              <span>${escapeHtml(sizeText)}</span>
              <span>下载 ${Number(r.download_count || 0)} 次</span>
              <span>${formatDate(r.created_at)}</span>
            </div>
            <div class="resource-actions">
              ${
                isExt && r.external_code
                  ? `<button type="button" class="btn btn-outline btn-sm" data-copy-code="${escapeHtml(r.external_code)}">提取码：${escapeHtml(r.external_code)}</button>`
                  : ''
              }
              <a class="btn btn-primary btn-sm" href="/api/public/resources/${r.id}/download" ${
                isExt ? 'target="_blank" rel="noopener noreferrer"' : ''
              }>${isExt ? '前往外链下载' : '直接下载'}</a>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderArchiveCard(a) {
    const cover = a.cover_image || '/assets/hero-default.svg';
    const podiumRows = [];
    if (a.champion) {
      podiumRows.push(`<div class="podium-row"><span class="podium-label podium-gold">冠军/荣誉</span><span>${escapeHtml(a.champion)}</span></div>`);
    }
    if (a.runner_up) {
      podiumRows.push(`<div class="podium-row"><span class="podium-label podium-silver">亚军</span><span>${escapeHtml(a.runner_up)}</span></div>`);
    }
    if (a.third_place) {
      podiumRows.push(`<div class="podium-row"><span class="podium-label podium-bronze">季军</span><span>${escapeHtml(a.third_place)}</span></div>`);
    }

    return `
      <a class="archive-card" href="#/archives/${a.id}">
        <div class="archive-cover-wrap">
          <img src="${escapeHtml(cover)}" alt="${escapeHtml(a.title)}" class="archive-cover-img" loading="lazy">
          <span class="archive-year-ribbon">${escapeHtml(a.academic_year)}</span>
          <span class="archive-type-tag">${escapeHtml(a.event_type)}</span>
        </div>
        <div class="archive-body">
          <h3 class="archive-title">${escapeHtml(a.title)}</h3>
          ${podiumRows.length ? `<div class="archive-podium">${podiumRows.join('')}</div>` : ''}
          ${
            a.awards_summary
              ? `<div style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">${escapeHtml(a.awards_summary)}</div>`
              : ''
          }
          <div class="archive-footer-meta">
            <span>日期：${escapeHtml(a.event_date)}</span>
            <span>${escapeHtml(a.campus || '西交大校区')}</span>
            ${a.gallery_count > 0 ? `<span class="badge badge-blue">图集 ${a.gallery_count} 张</span>` : ''}
          </div>
        </div>
      </a>
    `;
  }

  function renderRecruitSection(s) {
    const linkBtn = s.recruit_link_url
      ? `<a class="btn btn-green" href="${escapeHtml(s.recruit_link_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.recruit_link_label || '前往报名问卷')}</a>`
      : `<a class="btn btn-green" href="#/notices">查看最新招新与赛事通知</a>`;

    return `
      <section class="section-block">
        <div class="recruit-banner">
          <div>
            <span class="badge badge-green" style="margin-bottom:10px;">加入我们 · 参与赛事</span>
            <h2 class="recruit-title">${escapeHtml(s.recruit_title || '加入西交大足协')}</h2>
            <p class="recruit-desc">${escapeHtml(s.recruit_desc || '')}</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${linkBtn}
              <a class="btn btn-outline" href="#/resources">下载招新与比赛报名表</a>
            </div>
          </div>
          <div class="qr-group">
            <div class="qr-card">
              <img src="${escapeHtml(s.qr_wechat_url || '/assets/qr-placeholder.svg')}" alt="微信公众号二维码" loading="lazy">
              <div class="qr-card-label">${escapeHtml(s.qr_wechat_label || '官方微信公众号')}</div>
            </div>
            <div class="qr-card">
              <img src="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}" alt="官方交流群二维码" loading="lazy">
              <div class="qr-card-label">${escapeHtml(s.qr_group_label || '招新与赛事交流群')}</div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function renderPagination(page, pageSize, total, type) {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (totalPages <= 1) return '';
    return `
      <div class="pagination">
        <button type="button" class="btn btn-outline btn-sm" data-page-type="${type}" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>上一页</button>
        <span class="pagination-info">第 ${page} / ${totalPages} 页（共 ${total} 条）</span>
        <button type="button" class="btn btn-outline btn-sm" data-page-type="${type}" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>下一页</button>
      </div>
    `;
  }

  /* ==================== 各页面视图渲染 ==================== */
  async function renderHome() {
    updateActiveNav('home');
    mainEl.innerHTML = '<div class="loading-box">正在加载首页内容...</div>';
    const data = await apiFetch('/api/public/home');
    applySiteBranding(data.settings);
    state.stats = data.stats;

    const s = data.settings;
    const st = data.stats;
    const heroImg = s.hero_image_url || '/assets/hero-default.svg';

    mainEl.innerHTML = `
      <section class="hero-section">
        <img src="${escapeHtml(heroImg)}" alt="交大绿茵横幅" class="hero-bg-img">
        <div class="hero-overlay"></div>
        <div class="container hero-content">
          <div>
            <div class="hero-eyebrow">
              <span>●</span>
              <span>${escapeHtml(s.site_en_name || 'XJTUFA OFFICIAL WEBSITE')}</span>
            </div>
            <h1 class="hero-title">${escapeHtml(s.hero_title || s.site_name)}</h1>
            <p class="hero-desc">${escapeHtml(s.hero_desc || '')}</p>
            <div class="hero-actions">
              <a href="#/notices" class="btn btn-hero-gold btn-lg">查看通知公告</a>
              <a href="#/resources" class="btn btn-hero-glass btn-lg">下载规程与报名表</a>
              <a href="#/archives" class="btn btn-hero-glass btn-lg">历届赛事存档</a>
            </div>
          </div>

          <div class="hero-stats-panel" aria-label="协会数据概览">
            <div class="hero-stat-box">
              <div class="hero-stat-num">${st.notices}</div>
              <div class="hero-stat-label">官方通知公告</div>
            </div>
            <div class="hero-stat-box">
              <div class="hero-stat-num">${st.resources}</div>
              <div class="hero-stat-label">公开资料文件</div>
            </div>
            <div class="hero-stat-box">
              <div class="hero-stat-num">${st.archives}</div>
              <div class="hero-stat-label">历届赛事存档</div>
            </div>
            <div class="hero-stat-box">
              <div class="hero-stat-num">${st.downloads}</div>
              <div class="hero-stat-label">资料累计下载</div>
            </div>
          </div>
        </div>
      </section>

      <div class="container">
        <div class="section-block home-split">
          <section>
            <div class="section-header">
              <div class="section-title-wrap">
                <h2 class="section-title">最新通知公告</h2>
                <span class="section-sub">赛事安排、招新通知与裁判培训动态</span>
              </div>
              <a href="#/notices" class="section-more">全部公告 →</a>
            </div>
            ${
              data.latestNotices.length
                ? `<div class="notice-list">${data.latestNotices.map(renderNoticeCard).join('')}</div>`
                : `<div class="card empty-state"><div class="empty-state-title">暂无公开公告</div></div>`
            }
          </section>

          <section>
            <div class="section-header">
              <div class="section-title-wrap">
                <h2 class="section-title">常用资料下载</h2>
                <span class="section-sub">协会章程、竞赛规程与报名表格</span>
              </div>
              <a href="#/resources" class="section-more">资料库 →</a>
            </div>
            ${
              data.featuredResources.length
                ? `<div class="resource-list">${data.featuredResources.map(renderResourceCard).join('')}</div>`
                : `<div class="card empty-state"><div class="empty-state-title">暂无公开资料</div></div>`
            }
          </section>
        </div>

        <section class="section-block">
          <div class="section-header">
            <div class="section-title-wrap">
              <h2 class="section-title">精选赛事与记录存档</h2>
              <span class="section-sub">定格交大绿茵荣耀，留存历届杯赛战绩与青春记忆</span>
            </div>
            <a href="#/archives" class="section-more">进入存档馆 →</a>
          </div>
          ${
            data.featuredArchives.length
              ? `<div class="archive-grid">${data.featuredArchives.map(renderArchiveCard).join('')}</div>`
              : `<div class="card empty-state"><div class="empty-state-title">暂无赛事存档</div></div>`
          }
        </section>

        ${renderRecruitSection(s)}
      </div>
    `;
  }

  async function renderAbout(subTab = 'intro') {
    updateActiveNav('about');
    mainEl.innerHTML = '<div class="loading-box">正在加载协会概况...</div>';
    const s = await ensureSiteSettings();
    const depts = Array.isArray(s.about_departments_list) ? s.about_departments_list : [];

    const tabs = [
      { key: 'intro', label: '协会简介', hash: '#/about/intro' },
      { key: 'leadership', label: '协会领导', hash: '#/about/leadership' },
      { key: 'history', label: '会史沿革', hash: '#/about/history' },
      { key: 'identity', label: '协会标识', hash: '#/about/identity' },
    ];
    const activeKey = tabs.some((t) => t.key === subTab) ? subTab : 'intro';

    let panelHtml = '';
    if (activeKey === 'intro') {
      panelHtml = `
        <section class="about-card">
          <h2>协会简介</h2>
          <div class="prose">${s.about_intro || '<p>暂无简介内容</p>'}</div>
        </section>

        ${
          depts.length
            ? `<section class="about-card">
                <h2>组织与部门架构</h2>
                <div class="dept-grid">
                  ${depts
                    .map(
                      (d) => `
                    <div class="dept-card">
                      <h3 class="dept-name">${escapeHtml(d.name)}</h3>
                      ${d.duty ? `<div class="dept-duty">${escapeHtml(d.duty)}</div>` : ''}
                      <p class="dept-desc">${escapeHtml(d.desc || '')}</p>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              </section>`
            : ''
        }

        <section class="about-card">
          <h2>联络方式</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div style="background:var(--bg-page);padding:14px 16px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">办公与活动地点</div>
              <div style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(s.contact_address || '西安交通大学')}</div>
            </div>
            <div style="background:var(--bg-page);padding:14px 16px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">官方联系邮箱</div>
              <div style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(s.contact_email || '待补充')}</div>
            </div>
            <div style="background:var(--bg-page);padding:14px 16px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">其他渠道说明</div>
              <div style="font-weight:600;color:var(--text-primary);">${escapeHtml(s.contact_extra || '待补充')}</div>
            </div>
          </div>
        </section>
      `;
    } else if (activeKey === 'leadership') {
      panelHtml = `
        <section class="about-card">
          <h2>协会领导</h2>
          <div class="prose">${s.about_leadership || '<p>暂无协会领导信息，请在后台「协会与站点设置」中更新。</p>'}</div>
        </section>
      `;
    } else if (activeKey === 'history') {
      panelHtml = `
        <section class="about-card">
          <h2>会史沿革</h2>
          <div class="prose">${s.about_history || '<p>暂无会史沿革内容，请在后台「协会与站点设置」中更新。</p>'}</div>
        </section>
      `;
    } else if (activeKey === 'identity') {
      const logoUrl = s.logo_url || '/assets/logo-default.svg';
      const nameImgUrl = s.name_image_url || '/assets/name-default.svg';
      panelHtml = `
        <section class="about-card">
          <h2>协会标识</h2>
          <div class="identity-showcase-grid">
            <div class="identity-box">
              <img src="${escapeHtml(logoUrl)}" alt="协会会徽" class="identity-logo-img">
              <div class="identity-box-label">协会标准会徽（Logo）</div>
              <a href="${escapeHtml(logoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">查看原图</a>
            </div>
            <div class="identity-box">
              <img src="${escapeHtml(nameImgUrl)}" alt="协会正式名称" class="identity-name-img">
              <div class="identity-box-label">协会正式多字体名称</div>
              <a href="${escapeHtml(nameImgUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">查看原图</a>
            </div>
          </div>
          <div class="prose">${s.about_identity || '<p>暂无协会标识释义内容，请在后台「协会与站点设置」中更新。</p>'}</div>
        </section>
      `;
    }

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>协会概况</h1>
          <p>${escapeHtml(s.site_subtitle || '了解西安交通大学学生足球协会的简介、领导成员、会史沿革与视觉标识')}</p>
        </div>
      </div>

      <div class="container">
        <div class="about-layout">
          <aside class="about-sidebar" aria-label="协会概况子栏目">
            <div class="about-sidebar-header">协会概况</div>
            <nav class="about-sidebar-nav">
              ${tabs
                .map(
                  (t) => `
                <a href="${t.hash}" class="about-nav-item ${t.key === activeKey ? 'active' : ''}">
                  <span>${escapeHtml(t.label)}</span>
                  <span class="about-nav-arrow">›</span>
                </a>
              `
                )
                .join('')}
            </nav>
          </aside>

          <div class="about-main-panel">
            ${panelHtml}
          </div>
        </div>

        ${renderRecruitSection(s)}
      </div>
    `;
  }

  async function renderNotices() {
    updateActiveNav('notices');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载通知公告...</div>';

    const { category, q, page } = state.noticeFilter;
    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/notices?${params.toString()}`);
    const defaultCats = ['赛事通知', '招新公告', '训练安排', '常规通知'];
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>通知公告</h1>
          <p>发布校内足球联赛通知、协会招新、裁判培训与重要公示</p>
        </div>
      </div>

      <div class="container">
        <div class="filter-toolbar">
          <div class="filter-pills">
            ${allCats
              .map(
                (cat) =>
                  `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-notice-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
              )
              .join('')}
          </div>
          <form class="filter-search" id="noticeSearchForm">
            <input type="search" class="form-input" id="noticeSearchInput" value="${escapeHtml(q)}" placeholder="搜索公告标题或正文...">
            <button type="submit" class="btn btn-primary btn-sm">筛选</button>
          </form>
        </div>

        ${
          data.items.length
            ? `<div class="notice-list">${data.items.map(renderNoticeCard).join('')}</div>`
            : `<div class="card empty-state"><div class="empty-state-title">没有找到符合条件的通知公告</div><p style="margin:0;font-size:13px;">请尝试切换分类或清空搜索词</p></div>`
        }

        ${renderPagination(data.page, data.pageSize, data.total, 'notices')}
      </div>
    `;

    const form = document.getElementById('noticeSearchForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        state.noticeFilter.q = document.getElementById('noticeSearchInput').value.trim();
        state.noticeFilter.page = 1;
        renderNotices();
      });
    }
  }

  async function renderNoticeDetail(id) {
    updateActiveNav('notices');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载公告详情...</div>';

    const data = await apiFetch(`/api/public/notices/${id}`);
    const n = data.item;
    const attachments = Array.isArray(n.attachments) ? n.attachments : [];

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="#/notices" class="btn btn-outline btn-sm">← 返回通知公告列表</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyShareLinkBtn">复制本页分享链接</button>
        </div>

        <article class="detail-card">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${n.is_pinned ? '<span class="badge badge-gold">置顶公告</span>' : ''}
            <span class="badge ${getCategoryBadgeClass(n.category)}">${escapeHtml(n.category)}</span>
          </div>
          <h1 class="detail-title">${escapeHtml(n.title)}</h1>
          <div class="detail-meta-bar">
            <span>发布时间：${formatDate(n.published_at)}</span>
            <span>发布人：${escapeHtml(n.author_name || '西交大足协')}</span>
            <span>浏览次数：${Number(n.views || 0)}</span>
          </div>

          <div class="prose">${n.content_html || ''}</div>

          ${
            attachments.length
              ? `<div class="detail-attachments">
                  <h3>公告附件（点击下载）</h3>
                  ${attachments
                    .map(
                      (att) => `
                    <div class="attachment-item">
                      <div>
                        <div style="font-weight:600;font-size:14px;">${escapeHtml(att.name)}</div>
                        ${att.size ? `<div style="font-size:12px;color:var(--text-muted);">${formatBytes(att.size)}</div>` : ''}
                      </div>
                      <a href="${escapeHtml(att.url)}" class="btn btn-primary btn-sm" download="${escapeHtml(att.name)}" target="_blank" rel="noopener noreferrer">下载附件</a>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : ''
          }
        </article>
      </div>
    `;

    const shareBtn = document.getElementById('copyShareLinkBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const ok = await copyText(window.location.href);
        showToast(ok ? '已复制分享链接，可直接发到微信/QQ群' : '复制失败，请手动复制浏览器地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  async function renderResources() {
    updateActiveNav('resources');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载资料下载库...</div>';

    const { category, q, page } = state.resourceFilter;
    const params = new URLSearchParams({ page: String(page), pageSize: '12' });
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/resources?${params.toString()}`);
    const defaultCats = ['章程制度', '竞赛规程', '报名表格', '裁判资料', '宣传与其他'];
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>资料下载</h1>
          <p>协会章程、校内足球联赛规程、报名表格、裁判手册及常用文档一站式获取</p>
        </div>
      </div>

      <div class="container">
        <div class="filter-toolbar">
          <div class="filter-pills">
            ${allCats
              .map(
                (cat) =>
                  `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-resource-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
              )
              .join('')}
          </div>
          <form class="filter-search" id="resourceSearchForm">
            <input type="search" class="form-input" id="resourceSearchInput" value="${escapeHtml(q)}" placeholder="搜索资料名称或说明...">
            <button type="submit" class="btn btn-primary btn-sm">筛选</button>
          </form>
        </div>

        ${
          data.items.length
            ? `<div class="resource-grid">${data.items.map(renderResourceCard).join('')}</div>`
            : `<div class="card empty-state"><div class="empty-state-title">暂无匹配的资料文件</div><p style="margin:0;font-size:13px;">请切换分类或调整搜索词</p></div>`
        }

        ${renderPagination(data.page, data.pageSize, data.total, 'resources')}
      </div>
    `;

    const form = document.getElementById('resourceSearchForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        state.resourceFilter.q = document.getElementById('resourceSearchInput').value.trim();
        state.resourceFilter.page = 1;
        renderResources();
      });
    }
  }

  async function renderArchives() {
    updateActiveNav('archives');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载历届记录存档...</div>';

    const { year, eventType, q, page } = state.archiveFilter;
    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (year && year !== '全部') params.set('year', year);
    if (eventType && eventType !== '全部') params.set('event_type', eventType);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/archives?${params.toString()}`);
    const years = ['全部', ...(data.years || [])];
    const defaultTypes = ['校内杯赛', '校外交流赛', '协会活动', '荣誉记录'];
    const types = ['全部', ...Array.from(new Set([...defaultTypes, ...(data.eventTypes || [])]))];

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>记录存档</h1>
          <p>按学年与赛事归档西交大历届足球比赛战绩、荣誉榜与精彩绿茵图文回顾</p>
        </div>
      </div>

      <div class="container">
        <div class="filter-toolbar" style="flex-direction:column;align-items:stretch;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div class="filter-pills">
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">学年：</span>
              ${years
                .map(
                  (y) =>
                    `<button type="button" class="filter-pill ${y === year ? 'active' : ''}" data-archive-year="${escapeHtml(y)}">${escapeHtml(y)}</button>`
                )
                .join('')}
            </div>
            <form class="filter-search" id="archiveSearchForm">
              <input type="search" class="form-input" id="archiveSearchInput" value="${escapeHtml(q)}" placeholder="搜索赛事名称、冠军或奖项...">
              <button type="submit" class="btn btn-primary btn-sm">筛选</button>
            </form>
          </div>
          <div class="filter-pills">
            <span style="font-size:13px;font-weight:700;color:var(--text-muted);">类别：</span>
            ${types
              .map(
                (t) =>
                  `<button type="button" class="filter-pill ${t === eventType ? 'active' : ''}" data-archive-type="${escapeHtml(t)}">${escapeHtml(t)}</button>`
              )
              .join('')}
          </div>
        </div>

        ${
          data.items.length
            ? `<div class="archive-grid">${data.items.map(renderArchiveCard).join('')}</div>`
            : `<div class="card empty-state"><div class="empty-state-title">暂无符合条件的记录存档</div><p style="margin:0;font-size:13px;">请切换学年/类别或搜索其他关键词</p></div>`
        }

        ${renderPagination(data.page, data.pageSize, data.total, 'archives')}
      </div>
    `;

    const form = document.getElementById('archiveSearchForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        state.archiveFilter.q = document.getElementById('archiveSearchInput').value.trim();
        state.archiveFilter.page = 1;
        renderArchives();
      });
    }
  }

  async function renderArchiveDetail(id) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载存档详情...</div>';

    const data = await apiFetch(`/api/public/archives/${id}`);
    const a = data.item;
    const gallery = Array.isArray(a.gallery) ? a.gallery : [];
    state.lightboxImages = gallery;

    const hasPodium = a.champion || a.runner_up || a.third_place || a.awards_summary;

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="#/archives" class="btn btn-outline btn-sm">← 返回记录存档列表</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyArchiveShareBtn">复制本页分享链接</button>
        </div>

        <article class="detail-card">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
            <span class="badge badge-green">${escapeHtml(a.event_type)}</span>
            ${a.campus ? `<span class="badge badge-gray">${escapeHtml(a.campus)}</span>` : ''}
          </div>
          <h1 class="detail-title">${escapeHtml(a.title)}</h1>
          <div class="detail-meta-bar">
            <span>赛事/活动日期：${escapeHtml(a.event_date)}</span>
            <span>归档人：${escapeHtml(a.author_name || '西交大足协')}</span>
            <span>更新时间：${formatDate(a.updated_at)}</span>
          </div>

          ${
            a.cover_image
              ? `<div style="margin-bottom:22px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border-color);">
                  <img src="${escapeHtml(a.cover_image)}" alt="${escapeHtml(a.title)}" style="width:100%;max-height:380px;object-fit:cover;">
                </div>`
              : ''
          }

          ${
            hasPodium
              ? `<div class="honor-summary-box">
                  <div style="font-size:14px;font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:12px;">荣誉与名次摘要</div>
                  <div class="honor-grid">
                    ${
                      a.champion
                        ? `<div class="honor-medal-card" style="border-top:3px solid #d97706;">
                            <div class="honor-medal-rank">冠军 / 核心荣誉</div>
                            <div class="honor-medal-team">${escapeHtml(a.champion)}</div>
                          </div>`
                        : ''
                    }
                    ${
                      a.runner_up
                        ? `<div class="honor-medal-card" style="border-top:3px solid #64748b;">
                            <div class="honor-medal-rank">亚军</div>
                            <div class="honor-medal-team">${escapeHtml(a.runner_up)}</div>
                          </div>`
                        : ''
                    }
                    ${
                      a.third_place
                        ? `<div class="honor-medal-card" style="border-top:3px solid #c2410c;">
                            <div class="honor-medal-rank">季军</div>
                            <div class="honor-medal-team">${escapeHtml(a.third_place)}</div>
                          </div>`
                        : ''
                    }
                  </div>
                  ${
                    a.awards_summary
                      ? `<div style="font-size:13.5px;color:var(--text-secondary);padding-top:4px;"><strong>个人及单项荣誉：</strong>${escapeHtml(a.awards_summary)}</div>`
                      : ''
                  }
                </div>`
              : ''
          }

          <div class="prose">${a.content_html || '<p>暂无详细图文回顾。</p>'}</div>

          ${
            a.external_media_url
              ? `<div style="margin-top:22px;padding:14px 16px;background:var(--pitch-green-soft);border:1px solid #bbf7d0;border-radius:var(--radius-md);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                  <div style="font-size:14px;font-weight:700;color:#14532d;">${escapeHtml(a.external_media_label || '查看全套高清原图 / 视频集锦（外部链接）')}</div>
                  <a href="${escapeHtml(a.external_media_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-green btn-sm">前往查看 →</a>
                </div>`
              : ''
          }

          ${
            gallery.length
              ? `<div class="gallery-section">
                  <h3>精选影像图集（点击查看大图，共 ${gallery.length} 张）</h3>
                  <div class="gallery-grid">
                    ${gallery
                      .map(
                        (img, idx) => `
                      <div class="gallery-item" data-lightbox-idx="${idx}">
                        <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.caption || `精选照片 ${idx + 1}`)}" loading="lazy">
                        <div class="gallery-caption">${escapeHtml(img.caption || `赛场瞬间 #${idx + 1}`)}</div>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </article>
      </div>
    `;

    const shareBtn = document.getElementById('copyArchiveShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const ok = await copyText(window.location.href);
        showToast(ok ? '已复制该存档链接' : '复制失败，请手动复制地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  async function renderSearch(q) {
    updateActiveNav('');
    await ensureSiteSettings();
    const keyword = (q || '').trim();
    mainEl.innerHTML = '<div class="loading-box">正在全站检索...</div>';
    const data = await apiFetch(`/api/public/search?q=${encodeURIComponent(keyword)}`);

    const totalCount = data.notices.length + data.resources.length + data.archives.length;

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>全站检索结果</h1>
          <p>${keyword ? `关键词「${escapeHtml(keyword)}」共找到 ${totalCount} 条相关记录` : '请输入关键词搜索公告、资料与赛事存档'}</p>
        </div>
      </div>

      <div class="container">
        <form class="filter-toolbar" id="pageGlobalSearchForm">
          <input type="search" class="form-input" id="pageGlobalSearchInput" value="${escapeHtml(keyword)}" placeholder="输入关键词搜索全站公告、资料与历届存档..." style="flex:1;min-width:200px;">
          <button type="submit" class="btn btn-primary">重新搜索</button>
        </form>

        ${
          !keyword
            ? '<div class="card empty-state"><div class="empty-state-title">请输入关键词开始搜索</div></div>'
            : totalCount === 0
            ? '<div class="card empty-state"><div class="empty-state-title">未找到相关内容</div><p style="margin:0;font-size:13px;">建议尝试更简短的关键词，如“交大杯”“报名表”“裁判”</p></div>'
            : `
              ${
                data.notices.length
                  ? `<section class="section-block" style="padding-top:12px;">
                      <div class="section-header"><h2 class="section-title">相关通知公告（${data.notices.length}）</h2></div>
                      <div class="notice-list">${data.notices.map(renderNoticeCard).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                data.resources.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关资料下载（${data.resources.length}）</h2></div>
                      <div class="resource-grid">${data.resources.map(renderResourceCard).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                data.archives.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关记录存档（${data.archives.length}）</h2></div>
                      <div class="archive-grid">${data.archives.map(renderArchiveCard).join('')}</div>
                    </section>`
                  : ''
              }
            `
        }
      </div>
    `;

    const form = document.getElementById('pageGlobalSearchForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = document.getElementById('pageGlobalSearchInput').value.trim();
        window.location.hash = `#/search?q=${encodeURIComponent(val)}`;
      });
    }
  }

  /* ==================== 灯箱控制 ==================== */
  const lightboxEl = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');

  function openLightbox(index) {
    if (!state.lightboxImages.length) return;
    state.lightboxIndex = (index + state.lightboxImages.length) % state.lightboxImages.length;
    const item = state.lightboxImages[state.lightboxIndex];
    lightboxImg.src = item.url;
    lightboxImg.alt = item.caption || '';
    lightboxCaption.textContent = `${state.lightboxIndex + 1} / ${state.lightboxImages.length}${item.caption ? ` — ${item.caption}` : ''}`;
    lightboxEl.classList.remove('hidden');
  }

  function closeLightbox() {
    lightboxEl.classList.add('hidden');
    lightboxImg.src = '';
  }

  document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
  document.getElementById('lightboxPrev').addEventListener('click', () => openLightbox(state.lightboxIndex - 1));
  document.getElementById('lightboxNext').addEventListener('click', () => openLightbox(state.lightboxIndex + 1));
  lightboxEl.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (lightboxEl.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') openLightbox(state.lightboxIndex - 1);
    if (e.key === 'ArrowRight') openLightbox(state.lightboxIndex + 1);
  });

  /* ==================== 全局事件委托 ==================== */
  mainEl.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-copy-code]');
    if (copyBtn) {
      e.preventDefault();
      const code = copyBtn.getAttribute('data-copy-code');
      const ok = await copyText(code);
      showToast(ok ? `已复制提取码：${code}` : `提取码：${code}`, 'success');
      return;
    }

    const noticeCatBtn = e.target.closest('[data-notice-cat]');
    if (noticeCatBtn) {
      state.noticeFilter.category = noticeCatBtn.getAttribute('data-notice-cat');
      state.noticeFilter.page = 1;
      renderNotices();
      return;
    }

    const resCatBtn = e.target.closest('[data-resource-cat]');
    if (resCatBtn) {
      state.resourceFilter.category = resCatBtn.getAttribute('data-resource-cat');
      state.resourceFilter.page = 1;
      renderResources();
      return;
    }

    const archYearBtn = e.target.closest('[data-archive-year]');
    if (archYearBtn) {
      state.archiveFilter.year = archYearBtn.getAttribute('data-archive-year');
      state.archiveFilter.page = 1;
      renderArchives();
      return;
    }

    const archTypeBtn = e.target.closest('[data-archive-type]');
    if (archTypeBtn) {
      state.archiveFilter.eventType = archTypeBtn.getAttribute('data-archive-type');
      state.archiveFilter.page = 1;
      renderArchives();
      return;
    }

    const pageBtn = e.target.closest('[data-page-type]');
    if (pageBtn && !pageBtn.disabled) {
      const type = pageBtn.getAttribute('data-page-type');
      const targetPage = parseInt(pageBtn.getAttribute('data-page'), 10) || 1;
      if (type === 'notices') {
        state.noticeFilter.page = targetPage;
        renderNotices();
      } else if (type === 'resources') {
        state.resourceFilter.page = targetPage;
        renderResources();
      } else if (type === 'archives') {
        state.archiveFilter.page = targetPage;
        renderArchives();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const galleryCard = e.target.closest('[data-lightbox-idx]');
    if (galleryCard) {
      openLightbox(parseInt(galleryCard.getAttribute('data-lightbox-idx'), 10) || 0);
    }
  });

  /* ==================== 顶部搜索与移动端菜单 ==================== */
  mobileMenuBtn.addEventListener('click', () => {
    const isOpen = mobileDrawer.classList.toggle('open');
    mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  function bindGlobalSearch(formId, inputId) {
    const form = document.getElementById(formId);
    const input = document.getElementById(inputId);
    if (!form || !input) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      closeMobileDrawer();
      window.location.hash = `#/search?q=${encodeURIComponent(q)}`;
    });
  }
  bindGlobalSearch('desktopSearchForm', 'desktopSearchInput');
  bindGlobalSearch('mobileSearchForm', 'mobileSearchInput');

  /* ==================== Hash 路由器 ==================== */
  async function handleRoute() {
    closeMobileDrawer();
    const rawHash = window.location.hash || '#/';
    const clean = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
    const [pathPart, queryPart] = clean.split('?');
    const pathname = pathPart || '/';
    const query = new URLSearchParams(queryPart || '');

    window.scrollTo({ top: 0 });

    try {
      if (pathname === '/' || pathname === '') {
        await renderHome();
      } else if (pathname === '/about' || pathname === '/about/') {
        await renderAbout('intro');
      } else if (/^\/about\/(intro|leadership|history|identity)$/.test(pathname)) {
        const subTab = pathname.match(/^\/about\/(intro|leadership|history|identity)$/)[1];
        await renderAbout(subTab);
      } else if (pathname === '/notices') {
        await renderNotices();
      } else if (/^\/notices\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/notices\/(\d+)$/)[1];
        await renderNoticeDetail(id);
      } else if (pathname === '/resources') {
        await renderResources();
      } else if (pathname === '/archives') {
        await renderArchives();
      } else if (/^\/archives\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/archives\/(\d+)$/)[1];
        await renderArchiveDetail(id);
      } else if (pathname === '/search') {
        await renderSearch(query.get('q') || '');
      } else {
        await renderHome();
      }
    } catch (err) {
      mainEl.innerHTML = `
        <div class="container" style="padding-top:40px;">
          <div class="card empty-state">
            <div class="empty-state-title">页面加载失败</div>
            <p style="margin:0 0 16px;font-size:13.5px;">${escapeHtml(err.message || '请稍后重试')}</p>
            <a href="#/" class="btn btn-primary">返回首页</a>
          </div>
        </div>
      `;
    }
  }

  window.addEventListener('hashchange', handleRoute);
  handleRoute();
})();
