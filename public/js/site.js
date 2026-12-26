/* =========================================================
   西安交通大学学生足球协会官方网站 - 访客端交互控制器
   ========================================================= */
(function () {
  const { apiFetch, escapeHtml, formatDate, formatBytes, showToast, copyText } = window.AppApi;

  const state = {
    settings: null,
    stats: null,
    newsFilter: { category: '全部', q: '', page: 1 },
    noticeFilter: { category: '全部', q: '', page: 1 },
    resourceFilter: { category: '全部', q: '', page: 1 },
    archiveFilter: { year: '全部', eventType: '全部', q: '', page: 1 },
    teamFilter: { category: '书院足球队', q: '' },
    playerFilter: { category: '全部', teamId: 0, q: '', showRetired: false },
    refereeFilter: { status: '全部', level: '全部', q: '' },
    calendarFilter: { month: new Date().toISOString().slice(0, 7), venue: '全部', status: 'all', day: '' },
    lastRouteSection: '',
    navStack: [],
    lightboxImages: [],
    lightboxIndex: 0,
    carouselTimer: null,
  };

  const NAV_STACK_KEY = 'xjtufa_nav_stack_v1';
  try {
    const savedStack = JSON.parse(sessionStorage.getItem(NAV_STACK_KEY) || '[]');
    if (Array.isArray(savedStack)) {
      state.navStack = savedStack.filter((h) => typeof h === 'string' && h.startsWith('#')).slice(-30);
    }
  } catch (_) {
    state.navStack = [];
  }

  function persistNavStack() {
    try {
      sessionStorage.setItem(NAV_STACK_KEY, JSON.stringify(state.navStack.slice(-30)));
    } catch (_) {
      // 隐私模式可能禁用 sessionStorage
    }
  }

  function isPrimaryRootHash(hash) {
    const clean = String(hash || '#/').replace(/^#/, '');
    const pathname = (clean.split('?')[0] || '/').replace(/\/+$/, '') || '/';
    if (
      pathname === '/' ||
      pathname === '/about' ||
      pathname.startsWith('/about/') ||
      pathname === '/news' ||
      pathname === '/notices' ||
      pathname === '/archives' ||
      pathname === '/calendar' ||
      pathname === '/teams' ||
      pathname === '/players' ||
      pathname === '/referees' ||
      pathname === '/resources' ||
      pathname === '/search'
    ) {
      return true;
    }
    return false;
  }

  function syncNavStack(normalizedHash) {
    if (isPrimaryRootHash(normalizedHash)) {
      state.navStack = [normalizedHash];
      persistNavStack();
      return;
    }
    const len = state.navStack.length;
    if (len > 0 && state.navStack[len - 1] === normalizedHash) {
      return;
    }
    // 同一赛事下切换不同榜单页签时替换栈顶，避免返回时在同赛事榜单间反复横跳
    if (len > 0) {
      const lbRe = /^#\/archives\/(\d+)\/leaderboards\//;
      const mPrev = state.navStack[len - 1].match(lbRe);
      const mCur = normalizedHash.match(lbRe);
      if (mPrev && mCur && mPrev[1] === mCur[1]) {
        state.navStack[len - 1] = normalizedHash;
        persistNavStack();
        return;
      }
    }
    const existingIdx = state.navStack.lastIndexOf(normalizedHash);
    if (existingIdx >= 0) {
      state.navStack = state.navStack.slice(0, existingIdx + 1);
    } else {
      state.navStack.push(normalizedHash);
      if (state.navStack.length > 30) {
        state.navStack = state.navStack.slice(-30);
      }
    }
    persistNavStack();
  }

  function describeReturnHash(prevHash) {
    const raw = String(prevHash || '').trim();
    if (!raw || raw === '#/' || raw === '#') return '← 返回首页';
    const pathPart = raw.replace(/^#/, '').split('?')[0] || '/';
    if (pathPart === '/about' || pathPart.startsWith('/about/')) return '← 返回协会概况';
    if (pathPart === '/news') return '← 返回新闻动态列表';
    if (/^\/news\/\d+$/.test(pathPart)) return '← 返回新闻详情';
    if (pathPart === '/notices') return '← 返回通知公告列表';
    if (/^\/notices\/\d+$/.test(pathPart)) return '← 返回公告详情';
    if (pathPart === '/archives') return '← 返回赛事列表';
    if (pathPart === '/calendar') return '← 返回赛程日历';
    if (/^\/archives\/\d+\/matches$/.test(pathPart)) return '← 返回全部赛程';
    if (/^\/archives\/\d+\/leaderboards\//.test(pathPart)) return '← 返回完整榜单';
    if (/^\/archives\/\d+\/teams\/\d+$/.test(pathPart)) return '← 返回参赛球队名单';
    if (/^\/archives\/\d+$/.test(pathPart)) return '← 返回赛事详情';
    if (/^\/matches\/\d+$/.test(pathPart)) return '← 返回比赛详情';
    if (pathPart === '/teams') return '← 返回球队列表';
    if (/^\/teams\/\d+\/ranking$/.test(pathPart)) return '← 返回积分详情';
    if (/^\/teams\/\d+\/honors$/.test(pathPart)) return '← 返回历史荣誉';
    if (/^\/teams\/\d+$/.test(pathPart)) return '← 返回球队详情';
    if (pathPart === '/players') return '← 返回球员列表';
    if (/^\/players\/\d+$/.test(pathPart)) return '← 返回球员档案';
    if (pathPart === '/referees') return '← 返回裁判员列表';
    if (/^\/referees\/\d+$/.test(pathPart)) return '← 返回裁判员档案';
    if (pathPart === '/resources') return '← 返回资料下载';
    if (pathPart === '/search') return '← 返回搜索结果';
    return '← 返回上一页';
  }

  function getStackReturnInfo() {
    if (state.navStack.length >= 2) {
      const prev = state.navStack[state.navStack.length - 2];
      return { href: prev, label: describeReturnHash(prev) };
    }
    return null;
  }

  function stopCarouselTimer() {
    if (state.carouselTimer) {
      clearInterval(state.carouselTimer);
      state.carouselTimer = null;
    }
  }

  const mainEl = document.getElementById('appMain');
  const homeCarouselHost = document.getElementById('homeCarouselHost');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');

  function clearHomeCarouselHost() {
    if (homeCarouselHost) {
      homeCarouselHost.innerHTML = '';
      homeCarouselHost.classList.add('hidden');
    }
  }

  function parseHexRgb(hex) {
    let raw = String(hex || '').trim().replace(/^#/, '');
    if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return { r: 255, g: 255, b: 255 };
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
    };
  }

  function isHexColorDark(hex) {
    const { r, g, b } = parseHexRgb(hex);
    return 0.299 * r + 0.587 * g + 0.114 * b < 150;
  }

  // 根据页首背景色及（如有）背景图左侧品牌区平均亮度，自动判断黑色名称图是否需要反白并写入本地缓存供首屏 0ms 复用
  const headerContrastCache = new Map();
  function applyAdaptiveHeaderContrast(siteHeader, bgColor, bgImage) {
    const colorDark = isHexColorDark(bgColor);
    const cacheKey = `${bgColor}|${bgImage || ''}`;

    const commitContrast = (isDark, persistCache) => {
      siteHeader.classList.toggle('header-is-dark', isDark);
      siteHeader.classList.remove('header-contrast-pending');
      document.documentElement.setAttribute('data-header-dark', isDark ? '1' : '0');
      document.documentElement.setAttribute('data-header-ready', '1');
      headerContrastCache.set(cacheKey, isDark);
      if (persistCache) {
        try {
          localStorage.setItem('xjtufa_header_dark_cache', JSON.stringify({ key: cacheKey, dark: isDark }));
        } catch (_) {
          // 忽略存储不可用
        }
      }
    };

    if (!bgImage) {
      commitContrast(colorDark, true);
      return;
    }

    if (headerContrastCache.has(cacheKey)) {
      commitContrast(headerContrastCache.get(cacheKey), false);
      return;
    }

    // 兜底定时释放，防止异常网络下名称图长时间透明
    let settled = false;
    const fallbackTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        const curDark = siteHeader.classList.contains('header-is-dark') || colorDark;
        commitContrast(curDark, false);
      }
    }, 650);

    try {
      const probe = new Image();
      if (/^https?:\/\//i.test(bgImage) && !bgImage.startsWith(window.location.origin)) {
        probe.crossOrigin = 'anonymous';
      }
      probe.onload = () => {
        clearTimeout(fallbackTimer);
        let finalDark = colorDark;
        try {
          const canvas = document.createElement('canvas');
          const cw = 32;
          const ch = 16;
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const bgRgb = parseHexRgb(bgColor);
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
            if (count > 0) {
              finalDark = sum / count < 150;
            }
          }
        } catch (_) {
          // 跨域图片无法采样时保持背景色亮度判定结果
        }
        settled = true;
        commitContrast(finalDark, true);
      };
      probe.onerror = () => {
        clearTimeout(fallbackTimer);
        if (!settled) {
          settled = true;
          commitContrast(colorDark, false);
        }
      };
      probe.src = bgImage;
    } catch (_) {
      clearTimeout(fallbackTimer);
      commitContrast(colorDark, false);
    }
  }

  function applySiteBranding(settings) {
    if (!settings) return;
    state.settings = settings;
    const siteName = settings.site_name || '西安交通大学学生足球协会';
    const logoUrl = settings.logo_url || '/assets/logo-default.svg';
    const nameImgUrl = settings.name_image_url || '/assets/name-default.svg';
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
    const appleIconEl = document.getElementById('siteAppleIcon');
    if (appleIconEl && logoUrl) appleIconEl.href = logoUrl;

    setText('topSlogan', subtitle);
    setText('footerSubtitle', subtitle);
    setText('footerAddress', `地址：${settings.contact_address || '西安交通大学'}`);
    setText('footerEmail', `邮箱：${settings.contact_email || '待补充'}`);
    const extraText = (settings.contact_extra || '').trim();
    const footerExtraEl = document.getElementById('footerExtra');
    if (footerExtraEl) {
      footerExtraEl.textContent = extraText;
      footerExtraEl.classList.toggle('hidden', !extraText);
    }
    setText('footerCopyright', settings.footer_copyright || `© ${siteName}`);
    setImg('siteLogo', logoUrl);
    setImg('footerLogo', logoUrl);
    setImg('siteNameImg', nameImgUrl);
    setImg('footerNameImg', nameImgUrl);

    // 页首品牌横幅背景（按背景色与背景图亮度自动自适应反色）与右侧其他标识
    const siteHeader = document.getElementById('siteHeader');
    if (siteHeader) {
      const bgColor = (settings.header_bg_color || '').trim() || '#ffffff';
      const bgImage = (settings.header_bg_image || '').trim();
      siteHeader.style.backgroundColor = bgColor;
      if (bgImage) {
        siteHeader.style.backgroundImage = `url('${bgImage.replace(/'/g, '')}')`;
        siteHeader.style.backgroundSize = 'cover';
        siteHeader.style.backgroundPosition = 'center';
      } else {
        siteHeader.style.backgroundImage = '';
      }
      applyAdaptiveHeaderContrast(siteHeader, bgColor, bgImage);
    }

    const extraLogosEl = document.getElementById('headerExtraLogos');
    if (extraLogosEl) {
      const list = Array.isArray(settings.header_extra_logos_list) ? settings.header_extra_logos_list : [];
      extraLogosEl.innerHTML = list
        .filter((it) => it && it.image_url)
        .map((it) => {
          const img = `<img src="${escapeHtml(it.image_url)}" alt="${escapeHtml(it.title || '标识')}" title="${escapeHtml(it.title || '')}" class="header-extra-logo-img">`;
          if (it.link_url) {
            return `<a href="${escapeHtml(it.link_url)}" target="_blank" rel="noopener noreferrer" class="header-extra-logo-link">${img}</a>`;
          }
          return `<span class="header-extra-logo-item">${img}</span>`;
        })
        .join('');
    }

    // 页脚固定为深色交大蓝背景，默认上传黑色文字名称图时始终自动反白
    const footerNameImg = document.getElementById('footerNameImg');
    if (footerNameImg) {
      footerNameImg.classList.add('invert-on-dark');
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

    const socialEl = document.getElementById('footerSocialLinks');
    if (socialEl) {
      const biliIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.813 4.653h.854c1.51.054 2.769.578 3.773 1.574 1.004.995 1.524 2.249 1.56 3.76v7.36c-.036 1.51-.556 2.769-1.56 3.773s-2.262 1.524-3.773 1.56H5.333c-1.51-.036-2.769-.556-3.773-1.56S.036 18.858 0 17.347v-7.36c.036-1.511.556-2.765 1.56-3.76 1.004-.996 2.262-1.52 3.773-1.574h.774l-1.174-1.12a1.234 1.234 0 0 1-.373-.906c0-.356.124-.658.373-.907l.027-.027c.267-.249.573-.373.92-.373.347 0 .653.124.92.373L9.653 4.44c.071.071.134.142.187.213h4.267a.836.836 0 0 1 .16-.213l2.853-2.747c.267-.249.573-.373.92-.373.347 0 .662.151.929.4.267.249.391.551.391.907 0 .355-.124.657-.373.906zM5.333 7.24c-.746.018-1.373.276-1.88.773-.506.498-.769 1.13-.786 1.894v7.52c.017.764.28 1.395.786 1.893.507.498 1.134.756 1.88.773h13.334c.746-.017 1.373-.275 1.88-.773.506-.498.769-1.129.786-1.893v-7.52c-.017-.765-.28-1.396-.786-1.894-.507-.497-1.134-.755-1.88-.773zM8 11.107c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c0-.373.129-.689.386-.947.258-.257.574-.386.947-.386zm8 0c.373 0 .684.124.933.373.25.249.383.569.4.96v1.173c-.017.391-.15.711-.4.96-.249.25-.56.374-.933.374s-.684-.125-.933-.374c-.25-.249-.383-.569-.4-.96V12.44c.017-.391.15-.711.4-.96.249-.249.56-.373.933-.373z"/></svg>`;
      const douyinIcon = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" fill="#25F4EE" transform="translate(-0.8, -0.6)"/><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" fill="#FE2C55" transform="translate(0.7, 0.5)"/><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" fill="#FFFFFF"/></svg>`;

      const biliBtn = settings.social_bilibili_url
        ? `<a class="btn-social btn-bilibili" href="${escapeHtml(settings.social_bilibili_url)}" target="_blank" rel="noopener noreferrer">${biliIcon}<span>哔哩哔哩</span></a>`
        : `<button type="button" class="btn-social btn-bilibili" data-social-unconfigured="哔哩哔哩">${biliIcon}<span>哔哩哔哩</span></button>`;

      const douyinBtn = settings.social_douyin_url
        ? `<a class="btn-social btn-douyin" href="${escapeHtml(settings.social_douyin_url)}" target="_blank" rel="noopener noreferrer">${douyinIcon}<span>抖音</span></a>`
        : `<button type="button" class="btn-social btn-douyin" data-social-unconfigured="抖音">${douyinIcon}<span>抖音</span></button>`;

      socialEl.innerHTML = `${biliBtn}${douyinBtn}`;
    }

    const githubEl = document.getElementById('footerGithubLink');
    if (githubEl) {
      const ghUrl = (settings.social_github_url || '').trim();
      if (ghUrl) {
        githubEl.href = ghUrl;
        githubEl.classList.remove('hidden');
      } else {
        githubEl.classList.add('hidden');
      }
    }
  }

  async function ensureSiteSettings() {
    if (state.settings) return state.settings;
    const data = await apiFetch('/api/public/site');
    state.stats = data.stats;
    if (data.i18n_names && window.SiteI18n && typeof window.SiteI18n.setEntityNames === 'function') {
      window.SiteI18n.setEntityNames(data.i18n_names);
    }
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

  function getNewsCatClass(cat) {
    if (cat === '协会要闻') return 'news-cat-yaowen';
    if (cat === '赛事战报') return 'news-cat-zhanbao';
    if (cat === '绿茵人物') return 'news-cat-renwu';
    if (cat === '校园交流') return 'news-cat-jiaoliu';
    return 'news-cat-other';
  }

  function renderNewsCard(item) {
    const cover = item.cover_image || '/assets/hero-default.svg';
    return `
      <a class="news-card" href="#/news/${item.id}">
        <div class="news-card-cover">
          <img src="${escapeHtml(cover)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">
          <span class="news-card-cat-badge ${getNewsCatClass(item.category)}">${escapeHtml(item.category)}</span>
        </div>
        <div class="news-card-body">
          <h3 class="news-card-title">${escapeHtml(item.title)}</h3>
          ${item.summary ? `<p class="news-card-summary">${escapeHtml(item.summary)}</p>` : ''}
          <div class="news-card-footer">
            <span>${formatDate(item.published_at)}</span>
            <span>阅读 ${Number(item.views || 0)}</span>
          </div>
        </div>
      </a>
    `;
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
          <span>发布部门：${escapeHtml(n.author_name || '西交大足协')}</span>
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
    return window.SiteFootball.renderArchiveRowCard(a);
  }

  function renderJoinUsSection(s) {
    const linkBtn = s.recruit_link_url
      ? `<div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a class="btn btn-green" href="${escapeHtml(s.recruit_link_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.recruit_link_label || '前往招新问卷')}</a>
        </div>`
      : '';

    return `
      <section class="section-block">
        <div class="recruit-banner">
          <div>
            <h2 class="recruit-title">${escapeHtml(s.recruit_title || '加入我们')}</h2>
            <p class="recruit-desc">${escapeHtml(s.recruit_desc || '')}</p>
            ${linkBtn}
          </div>
          <div class="qr-group">
            <div class="qr-card">
              <img src="${escapeHtml(s.qr_wechat_url || '/assets/qr-placeholder.svg')}" alt="微信公众号二维码" loading="lazy">
              <div class="qr-card-label">${escapeHtml(s.qr_wechat_label || '西交大足协官方微信公众号')}</div>
            </div>
            <div class="qr-card">
              <img src="${escapeHtml(s.qr_group_url || '/assets/qr-placeholder.svg')}" alt="招新交流群二维码" loading="lazy">
              <div class="qr-card-label">${escapeHtml(s.qr_group_label || '西交大足协招新交流群')}</div>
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

  function initNewsCarousel(slidesCount) {
    stopCarouselTimer();
    const viewport = document.getElementById('newsCarouselViewport');
    if (!viewport || slidesCount <= 1) return;

    let current = 0;
    const slides = viewport.querySelectorAll('.news-carousel-slide');
    const dots = viewport.querySelectorAll('.carousel-dot');

    function hydrateSlide(idx) {
      const slide = slides[idx];
      if (!slide) return;
      slide.querySelectorAll('img[data-slide-src]').forEach((img) => {
        const realSrc = img.getAttribute('data-slide-src');
        if (realSrc) {
          img.setAttribute('src', realSrc);
          img.removeAttribute('data-slide-src');
        }
      });
    }

    function goTo(idx) {
      current = (idx + slidesCount) % slidesCount;
      hydrateSlide(current);
      hydrateSlide((current + 1) % slidesCount);
      slides.forEach((el, i) => el.classList.toggle('active', i === current));
      dots.forEach((el, i) => el.classList.toggle('active', i === current));
    }

    // 首屏渲染稳定后再后台静默预热第 2 张轮播图，不抢占首屏带宽
    setTimeout(() => hydrateSlide(1), 1200);

    const prevBtn = document.getElementById('carouselPrevBtn');
    const nextBtn = document.getElementById('carouselNextBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => { goTo(current - 1); restartAuto(); });
    if (nextBtn) nextBtn.addEventListener('click', () => { goTo(current + 1); restartAuto(); });

    dots.forEach((dot) => {
      dot.addEventListener('click', () => {
        goTo(parseInt(dot.getAttribute('data-slide-idx'), 10) || 0);
        restartAuto();
      });
    });

    // 移动端左右滑动支持
    let touchStartX = 0;
    viewport.addEventListener('touchstart', (e) => {
      touchStartX = e.touches && e.touches[0] ? e.touches[0].clientX : 0;
    }, { passive: true });
    viewport.addEventListener('touchend', (e) => {
      const endX = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : 0;
      const diff = endX - touchStartX;
      if (Math.abs(diff) > 45) {
        goTo(diff > 0 ? current - 1 : current + 1);
        restartAuto();
      }
    }, { passive: true });

    function restartAuto() {
      stopCarouselTimer();
      state.carouselTimer = setInterval(() => goTo(current + 1), 5000);
    }

    viewport.addEventListener('mouseenter', stopCarouselTimer);
    viewport.addEventListener('mouseleave', restartAuto);
    restartAuto();
  }

  /* ==================== 各页面视图渲染 ==================== */
  async function renderHome() {
    updateActiveNav('home');
    mainEl.innerHTML = '<div class="loading-box">正在加载首页内容...</div>';
    const data = await apiFetch('/api/public/home');
    if (data.i18n_names && window.SiteI18n && typeof window.SiteI18n.setEntityNames === 'function') {
      window.SiteI18n.setEntityNames(data.i18n_names);
    }
    applySiteBranding(data.settings);
    state.stats = data.stats;

    const s = data.settings;
    const heroImg = s.hero_image_url || '/assets/hero-default.svg';
    const carouselList = Array.isArray(data.carouselNews) ? data.carouselNews : [];
    const latestNews = Array.isArray(data.latestNews) ? data.latestNews : [];

    const EMPTY_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    let carouselHtml = '';
    if (carouselList.length > 0) {
      carouselHtml = `
        <section class="news-carousel-section" aria-label="焦点新闻滚动栏">
          <div class="news-carousel-viewport" id="newsCarouselViewport">
            ${carouselList
              .map((item, idx) => {
                const cover = item.cover_image || heroImg;
                const isFirst = idx === 0;
                const ambientAttr = isFirst
                  ? `src="${escapeHtml(cover)}" decoding="async"`
                  : `src="${EMPTY_PIXEL}" data-slide-src="${escapeHtml(cover)}" decoding="async"`;
                const mainAttr = isFirst
                  ? `src="${escapeHtml(cover)}" fetchpriority="high" decoding="async"`
                  : `src="${EMPTY_PIXEL}" data-slide-src="${escapeHtml(cover)}" decoding="async"`;
                return `
              <div class="news-carousel-slide ${isFirst ? 'active' : ''}">
                <img ${ambientAttr} alt="" aria-hidden="true" class="news-carousel-ambient">
                <div class="news-carousel-scrim"></div>
                <div class="container news-carousel-stage">
                  <a href="#/news/${item.id}" class="news-carousel-media-frame">
                    <img ${mainAttr} alt="${escapeHtml(item.title)}" class="news-carousel-media-img">
                  </a>
                  <div class="news-carousel-info">
                    <div class="news-carousel-meta">
                      <span class="news-carousel-cat ${getNewsCatClass(item.category)}">${escapeHtml(item.category)}</span>
                      <span class="news-carousel-date">${formatDate(item.published_at)}</span>
                    </div>
                    <h1 class="news-carousel-title">${escapeHtml(item.title)}</h1>
                    ${item.summary ? `<p class="news-carousel-summary">${escapeHtml(item.summary)}</p>` : ''}
                    <div>
                      <a href="#/news/${item.id}" class="btn btn-primary btn-lg news-carousel-cta">阅读全文 →</a>
                    </div>
                  </div>
                </div>
              </div>
            `;
              })
              .join('')}
            ${
              carouselList.length > 1
                ? `
              <button type="button" class="carousel-arrow carousel-prev" id="carouselPrevBtn" aria-label="上一条">&#8249;</button>
              <button type="button" class="carousel-arrow carousel-next" id="carouselNextBtn" aria-label="下一条">&#8250;</button>
              <div class="carousel-dots">
                ${carouselList
                  .map(
                    (_item, idx) =>
                      `<button type="button" class="carousel-dot ${idx === 0 ? 'active' : ''}" data-slide-idx="${idx}" aria-label="第 ${idx + 1} 条新闻"></button>`
                  )
                  .join('')}
              </div>
            `
                : ''
            }
          </div>
        </section>
      `;
    } else {
      carouselHtml = `
        <section class="news-carousel-section">
          <div class="news-carousel-viewport">
            <div class="news-carousel-slide active">
              <img src="${escapeHtml(heroImg)}" alt="" aria-hidden="true" class="news-carousel-ambient">
              <div class="news-carousel-scrim"></div>
              <div class="container news-carousel-stage">
                <a href="#/news" class="news-carousel-media-frame">
                  <img src="${escapeHtml(heroImg)}" alt="西交大足协" class="news-carousel-media-img">
                </a>
                <div class="news-carousel-info">
                  <h1 class="news-carousel-title">${escapeHtml(s.hero_title || '西安交通大学学生足球协会')}</h1>
                  <p class="news-carousel-summary">${escapeHtml(s.hero_desc || '')}</p>
                  <div>
                    <a href="#/news" class="btn btn-primary btn-lg news-carousel-cta">浏览新闻动态 →</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;
    }

    if (homeCarouselHost) {
      homeCarouselHost.innerHTML = carouselHtml;
      homeCarouselHost.classList.remove('hidden');
    }

    mainEl.innerHTML = `
      <div class="container">
        <!-- 0. 赛程滚动栏（自动检测现有赛程与赛果，默认定位最近完赛） -->
        ${window.SiteFootball.renderHomeMatchTicker(data.matchTicker)}

        <!-- 1. 最首先显示：新闻动态 -->
        <section class="section-block">
          <div class="section-header">
            <div class="section-title-wrap">
              <h2 class="section-title">新闻动态</h2>
            </div>
            <a href="#/news" class="section-more">查看更多 →</a>
          </div>
          ${
            latestNews.length
              ? `<div class="news-grid">${latestNews.map(renderNewsCard).join('')}</div>`
              : `<div class="card empty-state"><div class="empty-state-title">暂无新闻动态</div></div>`
          }
        </section>

        <!-- 2. 通知公告 -->
        <section class="section-block">
          <div class="section-header">
            <div class="section-title-wrap">
              <h2 class="section-title">通知公告</h2>
            </div>
            <a href="#/notices" class="section-more">查看更多 →</a>
          </div>
          ${
            data.latestNotices.length
              ? `<div class="notice-list">${data.latestNotices.map(renderNoticeCard).join('')}</div>`
              : `<div class="card empty-state"><div class="empty-state-title">暂无公开公告</div></div>`
          }
        </section>

        <!-- 3. 赛事（纵向横栏分布） -->
        <section class="section-block">
          <div class="section-header">
            <div class="section-title-wrap">
              <h2 class="section-title">赛事</h2>
            </div>
            <a href="#/archives" class="section-more">查看更多 →</a>
          </div>
          ${
            data.featuredArchives.length
              ? `<div class="archive-vertical-list">${data.featuredArchives.map(renderArchiveCard).join('')}</div>`
              : `<div class="card empty-state"><div class="empty-state-title">暂无赛事</div></div>`
          }
        </section>

        <!-- 4. 资料下载（往后排） -->
        <section class="section-block">
          <div class="section-header">
            <div class="section-title-wrap">
              <h2 class="section-title">资料下载</h2>
            </div>
            <a href="#/resources" class="section-more">查看更多 →</a>
          </div>
          ${
            data.featuredResources.length
              ? `<div class="resource-grid">${data.featuredResources.map(renderResourceCard).join('')}</div>`
              : `<div class="card empty-state"><div class="empty-state-title">暂无公开资料</div></div>`
          }
        </section>

        <!-- 5. 加入我们（仅在主页最下方显示，不含任何赛事报名元素） -->
        ${renderJoinUsSection(s)}
      </div>
    `;

    initNewsCarousel(carouselList.length);
    window.SiteFootball.bindHomeMatchTicker(data.matchTicker);
  }

  function formatTermHeading(termStr) {
    const t = String(termStr || '').trim();
    if (!t) return '主席团部长团';
    return t.includes('主席团') ? t : `${t}主席团部长团`;
  }

  function splitLeaderNames(rawName) {
    return String(rawName || '')
      .split(/[\r\n、，,;；]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function renderLeaderMembersGrid(members) {
    const list = Array.isArray(members) ? members : [];
    if (!list.length) {
      return '<p style="color:var(--text-muted);font-size:14px;margin:8px 0 0;">暂未录入该届成员名单。</p>';
    }
    return `
      <div class="leadership-table-wrap">
        <div class="leadership-list">
          ${list
            .map((m) => {
              const names = splitLeaderNames(m.name);
              return `
                <div class="leader-row">
                  <div class="leader-role-col">
                    <span class="leader-role">${escapeHtml(m.role || '成员')}</span>
                  </div>
                  <div class="leader-names-col">
                    ${
                      names.length
                        ? names.map((nm) => `<div class="leader-person-name">${escapeHtml(nm)}</div>`).join('')
                        : '<div class="leader-person-name" style="color:var(--text-muted);font-weight:500;">待更新</div>'
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  function getOtherIdentityCatClass(subCat) {
    if (subCat === '赛事标识') return 'id-cat-event';
    if (subCat === '赛季标识') return 'id-cat-season';
    if (subCat === '标语') return 'id-cat-slogan';
    return 'id-cat-anniversary';
  }

  function renderIdentityFileCards(files, previewBucket) {
    const list = Array.isArray(files) ? files : [];
    if (!list.length) {
      return '<div style="padding:18px;border:1px dashed var(--border-strong);border-radius:var(--radius-md);color:var(--text-muted);font-size:13.5px;text-align:center;margin-top:12px;">暂未上传相关标识文件</div>';
    }
    return `
      <div class="identity-files-grid">
        ${list
          .map((f) => {
            const hasImg = Boolean(f.image_url);
            const downloadHref = f.file_url || f.image_url;
            const extLabel = f.file_ext || (hasImg ? 'IMG' : 'FILE');
            let previewIdx = -1;
            if (hasImg) {
              previewIdx = previewBucket.length;
              previewBucket.push({ url: f.image_url, caption: f.title || '' });
            }
            return `
              <div class="identity-file-card">
                ${
                  hasImg
                    ? `<div class="identity-file-preview" data-lightbox-idx="${previewIdx}" title="点击查看大图">
                        <img src="${escapeHtml(f.image_url)}" alt="${escapeHtml(f.title)}" loading="lazy">
                      </div>`
                    : `<div class="identity-file-preview" style="cursor:default;">
                        <div class="identity-file-doc-icon">${escapeHtml(extLabel)}</div>
                      </div>`
                }
                <div class="identity-file-body">
                  <h4 class="identity-file-title">${escapeHtml(f.title || '标识文件')}</h4>
                  ${f.desc ? `<p class="identity-file-desc">${escapeHtml(f.desc)}</p>` : ''}
                  <div style="margin-top:auto;padding-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    ${
                      downloadHref
                        ? `<a href="${escapeHtml(downloadHref)}" class="btn btn-primary btn-sm" download="${escapeHtml(f.file_name || f.title || 'identity-file')}" target="_blank" rel="noopener noreferrer">下载 / 查看文件</a>`
                        : ''
                    }
                    ${f.file_size ? `<span style="font-size:12px;color:var(--text-muted);">${formatBytes(f.file_size)}</span>` : ''}
                  </div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  async function renderAbout(subTab = 'intro', identitySubTab = 'emblem') {
    updateActiveNav('about');
    if (!state.settings) {
      mainEl.innerHTML = '<div class="loading-box">正在加载协会概况...</div>';
    }
    const s = await ensureSiteSettings();
    const depts = Array.isArray(s.about_departments_list) ? s.about_departments_list : [];

    const tabs = [
      { key: 'intro', label: '协会简介', hash: '#/about/intro' },
      { key: 'leadership', label: '协会领导', hash: '#/about/leadership' },
      { key: 'history', label: '会史沿革', hash: '#/about/history' },
      { key: 'identity', label: '协会标识', hash: '#/about/identity/emblem' },
    ];
    const activeKey = tabs.some((t) => t.key === subTab) ? subTab : 'intro';

    const identityTabs = [
      { key: 'emblem', label: '会徽', hash: '#/about/identity/emblem' },
      { key: 'combo', label: '会徽组合规范', hash: '#/about/identity/combo' },
      { key: 'other', label: '其他标识', hash: '#/about/identity/other' },
    ];
    const normalizedIdSub = identitySubTab === 'anniversary' ? 'other' : identitySubTab;
    const activeIdTab = identityTabs.some((t) => t.key === normalizedIdSub) ? normalizedIdSub : 'emblem';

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
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">活动地点</div>
              <div style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(s.contact_address || '西安交通大学')}</div>
            </div>
            <div style="background:var(--bg-page);padding:14px 16px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">联系邮箱</div>
              <div style="font-weight:700;color:var(--xjtu-blue-dark);">${escapeHtml(s.contact_email || '待补充')}</div>
            </div>
            ${
              (s.contact_extra || '').trim()
                ? `<div style="background:var(--bg-page);padding:14px 16px;border-radius:var(--radius-md);border:1px solid var(--border-color);">
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">其他渠道说明</div>
                    <div style="font-weight:600;color:var(--text-primary);">${escapeHtml(s.contact_extra.trim())}</div>
                  </div>`
                : ''
            }
          </div>
        </section>
      `;
    } else if (activeKey === 'leadership') {
      const terms = Array.isArray(s.leadership_terms_list) ? s.leadership_terms_list : [];
      if (terms.length > 0) {
        const currentTerm = terms[0];
        const pastTerms = terms.slice(1);
        panelHtml = `
          <section class="about-card">
            <h2>${escapeHtml(formatTermHeading(currentTerm.term))}</h2>
            ${currentTerm.year_range ? `<div style="margin-bottom:10px;"><span class="badge badge-blue">${escapeHtml(currentTerm.year_range)}</span></div>` : ''}
            ${currentTerm.note ? `<p style="font-size:13.5px;color:var(--text-secondary);margin:0 0 12px;">${escapeHtml(currentTerm.note)}</p>` : ''}
            ${renderLeaderMembersGrid(currentTerm.members)}

            ${
              pastTerms.length
                ? `<div class="past-terms-section">
                    <h3 class="past-terms-heading">过往历届主席团部长团</h3>
                    ${pastTerms
                      .map(
                        (pt) => `
                      <details class="term-accordion">
                        <summary>
                          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <span>${escapeHtml(formatTermHeading(pt.term))}</span>
                            ${pt.year_range ? `<span class="badge badge-gray" style="font-weight:600;">${escapeHtml(pt.year_range)}</span>` : ''}
                          </div>
                          <span class="term-accordion-arrow">▼</span>
                        </summary>
                        <div class="term-accordion-body">
                          ${pt.note ? `<p style="font-size:13.5px;color:var(--text-secondary);margin:0 0 10px;">${escapeHtml(pt.note)}</p>` : ''}
                          ${renderLeaderMembersGrid(pt.members)}
                        </div>
                      </details>
                    `
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </section>
        `;
      } else {
        panelHtml = `
          <section class="about-card">
            <h2>主席团部长团</h2>
            <div class="prose">${s.about_leadership || '<p>暂无协会领导信息</p>'}</div>
          </section>
        `;
      }
    } else if (activeKey === 'history') {
      panelHtml = `
        <section class="about-card">
          <h2>会史沿革</h2>
          <div class="prose">${s.about_history || '<p>暂无会史沿革内容</p>'}</div>
        </section>
      `;
    } else if (activeKey === 'identity') {
      const idCfg = (s.identity_config_obj && typeof s.identity_config_obj === 'object') ? s.identity_config_obj : {};
      const previewBucket = [];

      let subContentHtml = '';
      if (activeIdTab === 'emblem') {
        subContentHtml = `
          ${idCfg.emblem_desc ? `<p style="font-size:15px;line-height:1.8;color:var(--text-secondary);white-space:pre-line;margin:0 0 16px;">${escapeHtml(idCfg.emblem_desc)}</p>` : ''}
          ${renderIdentityFileCards(idCfg.emblem_files, previewBucket)}
        `;
      } else if (activeIdTab === 'combo') {
        subContentHtml = `
          ${idCfg.combo_desc ? `<p style="font-size:15px;line-height:1.8;color:var(--text-secondary);white-space:pre-line;margin:0 0 16px;">${escapeHtml(idCfg.combo_desc)}</p>` : ''}
          ${renderIdentityFileCards(idCfg.combo_files, previewBucket)}
        `;
      } else if (activeIdTab === 'other') {
        const otherItems = Array.isArray(idCfg.anniversaries) ? idCfg.anniversaries : [];
        subContentHtml = otherItems.length
          ? otherItems
              .map((item) => {
                const subCat = item.sub_category || '周年标识';
                const headingText = item.title || item.label || '标识项目';
                const showExtraLabel = item.label && !headingText.includes(item.label);
                const filesCount = Array.isArray(item.files) ? item.files.length : 0;
                return `
                  <details class="term-accordion">
                    <summary>
                      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <span class="id-cat-badge ${getOtherIdentityCatClass(subCat)}">${escapeHtml(subCat)}</span>
                        <span>${escapeHtml(headingText)}</span>
                        ${showExtraLabel ? `<span class="badge badge-gray" style="font-weight:600;">${escapeHtml(item.label)}</span>` : ''}
                      </div>
                      <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
                        ${filesCount > 0 ? `<span style="font-size:12.5px;color:var(--text-muted);font-weight:600;">${filesCount} 份文件</span>` : ''}
                        <span class="term-accordion-arrow">▼</span>
                      </div>
                    </summary>
                    <div class="term-accordion-body">
                      ${item.desc ? `<p style="font-size:14.5px;line-height:1.75;color:var(--text-secondary);white-space:pre-line;margin:0 0 12px;">${escapeHtml(item.desc)}</p>` : ''}
                      ${renderIdentityFileCards(item.files, previewBucket)}
                    </div>
                  </details>
                `;
              })
              .join('')
          : '<div class="empty-state"><div class="empty-state-title">暂未添加其他标识</div></div>';
      }

      state.lightboxImages = previewBucket;

      panelHtml = `
        <section class="about-card">
          <h2>协会标识 · ${escapeHtml(identityTabs.find((t) => t.key === activeIdTab).label)}</h2>
          <div class="identity-subtabs">
            ${identityTabs
              .map(
                (it) =>
                  `<a href="${it.hash}" class="identity-subtab ${it.key === activeIdTab ? 'active' : ''}">${escapeHtml(it.label)}</a>`
              )
              .join('')}
          </div>
          ${subContentHtml}
        </section>
      `;
    }

    const sidebarNavHtml = tabs
      .map(
        (t) => `
      <a href="${t.hash}" class="about-nav-item ${t.key === activeKey ? 'active' : ''}">
        <span>${escapeHtml(t.label)}</span>
        <span class="about-nav-arrow">›</span>
      </a>
      ${
        t.key === 'identity' && activeKey === 'identity'
          ? `<div class="about-subnav">
              ${identityTabs
                .map(
                  (it) =>
                    `<a href="${it.hash}" class="about-subnav-item ${it.key === activeIdTab ? 'active' : ''}">${escapeHtml(it.label)}</a>`
                )
                .join('')}
            </div>`
          : ''
      }
    `
      )
      .join('');

    const existingSideNav = document.getElementById('aboutSidebarNav');
    const existingPanel = document.getElementById('aboutMainPanel');
    if (existingSideNav && existingPanel) {
      existingSideNav.innerHTML = sidebarNavHtml;
      existingPanel.innerHTML = panelHtml;
      return;
    }

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>协会概况</h1>
        </div>
      </div>

      <div class="container">
        <div class="about-layout">
          <aside class="about-sidebar" aria-label="协会概况子栏目">
            <div class="about-sidebar-header">协会概况</div>
            <nav class="about-sidebar-nav" id="aboutSidebarNav">
              ${sidebarNavHtml}
            </nav>
          </aside>

          <div class="about-main-panel" id="aboutMainPanel">
            ${panelHtml}
          </div>
        </div>
      </div>
    `;
  }

  async function renderNews() {
    updateActiveNav('news');
    await ensureSiteSettings();
    const { category, q, page } = state.newsFilter;
    const defaultCats = ['协会要闻', '赛事战报', '绿茵人物', '校园交流'];
    const existingMount = document.getElementById('newsListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-news-cat]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-news-cat') === category);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>新闻动态</h1>
          </div>
        </div>

        <div class="container">
          <div class="filter-toolbar">
            <div class="filter-pills" id="newsCatPills">
              ${['全部', ...defaultCats]
                .map(
                  (cat) =>
                    `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-news-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
                )
                .join('')}
            </div>
            <form class="filter-search" id="newsSearchForm">
              <input type="search" class="form-input" id="newsSearchInput" value="${escapeHtml(q)}" placeholder="搜索新闻标题或正文...">
              <button type="submit" class="btn btn-primary btn-sm">筛选</button>
            </form>
          </div>
          <div id="newsListMount"><div class="loading-box">正在加载新闻动态...</div></div>
        </div>
      `;
      const form = document.getElementById('newsSearchForm');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          state.newsFilter.q = document.getElementById('newsSearchInput').value.trim();
          state.newsFilter.page = 1;
          renderNews();
        });
      }
    }

    const params = new URLSearchParams({ page: String(page), pageSize: '9' });
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/news?${params.toString()}`);
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];
    const pillsEl = document.getElementById('newsCatPills');
    if (pillsEl) {
      pillsEl.innerHTML = allCats
        .map(
          (cat) =>
            `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-news-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        )
        .join('');
    }
    const mount = document.getElementById('newsListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = `
      ${
        data.items.length
          ? `<div class="news-grid">${data.items.map(renderNewsCard).join('')}</div>`
          : `<div class="card empty-state"><div class="empty-state-title">没有找到符合条件的新闻动态</div><p style="margin:0;font-size:13px;">请尝试切换分类或清空搜索词</p></div>`
      }
      ${renderPagination(data.page, data.pageSize, data.total, 'news')}
    `;
  }

  async function renderNewsDetail(id) {
    updateActiveNav('news');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载新闻详情...</div>';

    const data = await apiFetch(`/api/public/news/${id}`);
    const item = data.item;
    const ret = getStackReturnInfo() || { href: '#/news', label: '← 返回新闻动态列表' };

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(ret.href)}" class="btn btn-outline btn-sm">${escapeHtml(ret.label)}</a>
          <button type="button" class="btn btn-ghost btn-sm" id="copyNewsShareBtn">复制本页分享链接</button>
        </div>

        <article class="detail-card">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge ${getNewsCatClass(item.category)}">${escapeHtml(item.category)}</span>
          </div>
          <h1 class="detail-title">${escapeHtml(item.title)}</h1>
          <div class="detail-meta-bar">
            <span>发布时间：${formatDate(item.published_at)}</span>
            <span>作者：${escapeHtml(item.author_name || '西交大足协')}</span>
            <span>浏览次数：${Number(item.views || 0)}</span>
          </div>

          <div class="prose">${item.content_html || ''}</div>
        </article>
      </div>
    `;

    const shareBtn = document.getElementById('copyNewsShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const shareUrl = `${window.location.origin}/share/news/${id}`;
        const ok = await copyText(shareUrl);
        showToast(ok ? '已复制分享链接（发到微信/QQ自动显示新闻预览卡片）' : '复制失败，请手动复制浏览器地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  async function renderNotices() {
    updateActiveNav('notices');
    await ensureSiteSettings();
    const { category, q, page } = state.noticeFilter;
    const defaultCats = ['赛事通知', '招新公告', '训练安排', '常规通知'];
    const existingMount = document.getElementById('noticeListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-notice-cat]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-notice-cat') === category);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>通知公告</h1>
          </div>
        </div>

        <div class="container">
          <div class="filter-toolbar">
            <div class="filter-pills" id="noticeCatPills">
              ${['全部', ...defaultCats]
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
          <div id="noticeListMount"><div class="loading-box">正在加载通知公告...</div></div>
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

    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/notices?${params.toString()}`);
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];
    const pillsEl = document.getElementById('noticeCatPills');
    if (pillsEl) {
      pillsEl.innerHTML = allCats
        .map(
          (cat) =>
            `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-notice-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        )
        .join('');
    }
    const mount = document.getElementById('noticeListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = `
      ${
        data.items.length
          ? `<div class="notice-list">${data.items.map(renderNoticeCard).join('')}</div>`
          : `<div class="card empty-state"><div class="empty-state-title">没有找到符合条件的通知公告</div><p style="margin:0;font-size:13px;">请尝试切换分类或清空搜索词</p></div>`
      }
      ${renderPagination(data.page, data.pageSize, data.total, 'notices')}
    `;
  }

  async function renderNoticeDetail(id) {
    updateActiveNav('notices');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载公告详情...</div>';

    const data = await apiFetch(`/api/public/notices/${id}`);
    const n = data.item;
    const attachments = Array.isArray(n.attachments) ? n.attachments : [];
    const ret = getStackReturnInfo() || { href: '#/notices', label: '← 返回通知公告列表' };

    mainEl.innerHTML = `
      <div class="container detail-container">
        <div class="detail-breadcrumb">
          <a href="${escapeHtml(ret.href)}" class="btn btn-outline btn-sm">${escapeHtml(ret.label)}</a>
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
            <span>发布部门：${escapeHtml(n.author_name || '西交大足协')}</span>
            <span>浏览次数：${Number(n.views || 0)}</span>
          </div>

          <div class="prose">${n.content_html || ''}</div>

          ${
            attachments.length
              ? `<div class="detail-attachments">
                  <h3>公告附件</h3>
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
        const shareUrl = `${window.location.origin}/share/notices/${id}`;
        const ok = await copyText(shareUrl);
        showToast(ok ? '已复制分享链接（发到微信/QQ自动显示公告预览卡片）' : '复制失败，请手动复制浏览器地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  async function renderResources() {
    updateActiveNav('resources');
    await ensureSiteSettings();
    const { category, q, page } = state.resourceFilter;
    const defaultCats = ['章程制度', '竞赛规程', '报名表格', '裁判资料', '宣传与其他'];
    const existingMount = document.getElementById('resourceListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-resource-cat]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-resource-cat') === category);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container">
            <h1>资料下载</h1>
          </div>
        </div>

        <div class="container">
          <div class="filter-toolbar">
            <div class="filter-pills" id="resourceCatPills">
              ${['全部', ...defaultCats]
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
          <div id="resourceListMount"><div class="loading-box">正在加载资料下载库...</div></div>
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

    const params = new URLSearchParams({ page: String(page), pageSize: '12' });
    if (category && category !== '全部') params.set('category', category);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/resources?${params.toString()}`);
    const allCats = ['全部', ...Array.from(new Set([...defaultCats, ...(data.categories || [])]))];
    const pillsEl = document.getElementById('resourceCatPills');
    if (pillsEl) {
      pillsEl.innerHTML = allCats
        .map(
          (cat) =>
            `<button type="button" class="filter-pill ${cat === category ? 'active' : ''}" data-resource-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
        )
        .join('');
    }
    const mount = document.getElementById('resourceListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = `
      ${
        data.items.length
          ? `<div class="resource-grid">${data.items.map(renderResourceCard).join('')}</div>`
          : `<div class="card empty-state"><div class="empty-state-title">暂无匹配的资料文件</div><p style="margin:0;font-size:13px;">请切换分类或调整搜索词</p></div>`
      }
      ${renderPagination(data.page, data.pageSize, data.total, 'resources')}
    `;
  }

  async function renderArchives() {
    updateActiveNav('archives');
    await ensureSiteSettings();
    const { year, eventType, q, page } = state.archiveFilter;
    const defaultTypes = ['新生杯', '春季联赛', '秋季联赛', '老乡杯', '女足赛事', '其他赛事'];
    const existingMount = document.getElementById('archiveListMount');

    if (existingMount) {
      existingMount.classList.add('soft-loading');
      mainEl.querySelectorAll('[data-archive-year]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-archive-year') === year);
      });
      mainEl.querySelectorAll('[data-archive-type]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-archive-type') === eventType);
      });
    } else {
      mainEl.innerHTML = `
        <div class="page-banner">
          <div class="container" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <h1>赛事</h1>
            <a href="#/calendar" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,.14);color:#fff;border-color:rgba(255,255,255,.35);">赛程日历 →</a>
          </div>
        </div>

        <div class="container">
          <div class="filter-toolbar" style="flex-direction:column;align-items:stretch;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div class="filter-pills" id="archiveYearPills">
                <span style="font-size:13px;font-weight:700;color:var(--text-muted);">学年：</span>
                <button type="button" class="filter-pill ${year === '全部' ? 'active' : ''}" data-archive-year="全部">全部</button>
              </div>
              <form class="filter-search" id="archiveSearchForm">
                <input type="search" class="form-input" id="archiveSearchInput" value="${escapeHtml(q)}" placeholder="搜索赛事名称、冠军或奖项...">
                <button type="submit" class="btn btn-primary btn-sm">筛选</button>
              </form>
            </div>
            <div class="filter-pills" id="archiveTypePills">
              <span style="font-size:13px;font-weight:700;color:var(--text-muted);">类别：</span>
              ${['全部', ...defaultTypes]
                .map(
                  (t) =>
                    `<button type="button" class="filter-pill ${t === eventType ? 'active' : ''}" data-archive-type="${escapeHtml(t)}">${escapeHtml(t)}</button>`
                )
                .join('')}
            </div>
          </div>
          <div id="archiveListMount"><div class="loading-box">正在加载赛事...</div></div>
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

    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (year && year !== '全部') params.set('year', year);
    if (eventType && eventType !== '全部') params.set('event_type', eventType);
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/public/archives?${params.toString()}`);
    const years = ['全部', ...(data.years || [])];
    const types = ['全部', ...Array.from(new Set([...defaultTypes, ...(data.eventTypes || [])]))];

    const yPills = document.getElementById('archiveYearPills');
    if (yPills) {
      yPills.innerHTML =
        '<span style="font-size:13px;font-weight:700;color:var(--text-muted);">学年：</span>' +
        years
          .map(
            (y) =>
              `<button type="button" class="filter-pill ${y === year ? 'active' : ''}" data-archive-year="${escapeHtml(y)}">${escapeHtml(y)}</button>`
          )
          .join('');
    }
    const tPills = document.getElementById('archiveTypePills');
    if (tPills) {
      tPills.innerHTML =
        '<span style="font-size:13px;font-weight:700;color:var(--text-muted);">类别：</span>' +
        types
          .map(
            (t) =>
              `<button type="button" class="filter-pill ${t === eventType ? 'active' : ''}" data-archive-type="${escapeHtml(t)}">${escapeHtml(t)}</button>`
          )
          .join('');
    }

    const mount = document.getElementById('archiveListMount');
    if (!mount) return;
    mount.classList.remove('soft-loading');
    mount.innerHTML = `
      ${
        data.items.length
          ? `<div class="archive-vertical-list">${data.items.map(renderArchiveCard).join('')}</div>`
          : `<div class="card empty-state"><div class="empty-state-title">暂无符合条件的赛事</div><p style="margin:0;font-size:13px;">请切换学年/类别或搜索其他关键词</p></div>`
      }
      ${renderPagination(data.page, data.pageSize, data.total, 'archives')}
    `;
  }

  async function renderArchiveDetail(id) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    mainEl.innerHTML = '<div class="loading-box">正在加载存档详情...</div>';

    const data = await apiFetch(`/api/public/archives/${id}`);
    const a = data.item;
    const gallery = Array.isArray(a.gallery) ? a.gallery : [];
    state.lightboxImages = gallery;

    const personalAwards = (a.competition && a.competition.personal_awards) || {};
    const gb = personalAwards.golden_boot || null;
    const fmvp = personalAwards.fmvp || null;
    const hasPodium = a.champion || a.runner_up || a.third_place || gb || fmvp || a.awards_summary;
    const compHtml = window.SiteFootball.renderArchiveCompetitionSection(a.competition, a.id);
    const leftRankingsCardHtml = window.SiteFootball.renderArchiveTeamRankingsCard(a.competition);
    const ret = getStackReturnInfo() || { href: '#/archives', label: '← 返回赛事列表' };

    const overviewCardHtml = `
      <article class="detail-card">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${window.SiteFootball.renderArchiveStatusBadge(a.event_status || '已结束')}
          <span class="badge badge-blue">${escapeHtml(a.academic_year)}</span>
          <span class="badge badge-green">${escapeHtml(a.event_type)}</span>
          ${a.campus ? `<span class="badge badge-gray">${escapeHtml(a.campus)}</span>` : ''}
        </div>
        <h1 class="detail-title">${escapeHtml(a.title)}</h1>
        <div class="detail-meta-bar">
          <span>起止日期：${escapeHtml(window.SiteFootball.formatDateRange(a.event_date, a.end_date))}</span>
        </div>

        ${
          a.cover_image
            ? `<div style="margin-bottom:20px;border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border-color);">
                <img src="${escapeHtml(a.cover_image)}" alt="${escapeHtml(a.title)}" style="width:100%;max-height:320px;object-fit:cover;">
              </div>`
            : ''
        }

        ${
          hasPodium
            ? `<div class="honor-summary-box">
                <div style="font-size:14px;font-weight:800;color:var(--xjtu-blue-dark);margin-bottom:12px;">赛事结果</div>
                <div class="honor-grid">
                  ${
                    a.champion
                      ? `<div class="honor-medal-card" style="border-top:3px solid #d97706;">
                          <div class="honor-medal-rank">冠军</div>
                          <div class="honor-medal-team team-name-text">${
                            a.champion_team_id
                              ? `<a href="#/teams/${a.champion_team_id}" class="team-name-text">${escapeHtml(a.champion)}</a>`
                              : escapeHtml(a.champion)
                          }</div>
                        </div>`
                      : ''
                  }
                  ${
                    a.runner_up
                      ? `<div class="honor-medal-card" style="border-top:3px solid #64748b;">
                          <div class="honor-medal-rank">亚军</div>
                          <div class="honor-medal-team team-name-text">${
                            a.runner_up_team_id
                              ? `<a href="#/teams/${a.runner_up_team_id}" class="team-name-text">${escapeHtml(a.runner_up)}</a>`
                              : escapeHtml(a.runner_up)
                          }</div>
                        </div>`
                      : ''
                  }
                  ${
                    a.third_place
                      ? `<div class="honor-medal-card" style="border-top:3px solid #c2410c;">
                          <div class="honor-medal-rank">季军</div>
                          <div class="honor-medal-team team-name-text">${
                            a.third_place_team_id
                              ? `<a href="#/teams/${a.third_place_team_id}" class="team-name-text">${escapeHtml(a.third_place)}</a>`
                              : escapeHtml(a.third_place)
                          }</div>
                        </div>`
                      : ''
                  }
                </div>
                ${
                  gb || fmvp
                    ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:8px;">
                        ${
                          gb
                            ? `<div class="honor-medal-card" style="border-top:3px solid #d97706;">
                                <div class="honor-medal-rank honor-rank-with-icon">${window.SiteFootball.renderGoldenBootIcon(20)}<span>金靴奖</span></div>
                                <div class="honor-medal-team" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                  ${window.SiteFootball.renderJerseyBadge(gb.jersey_number, true)}
                                  <a href="#/players/${gb.player_id}" class="player-name-text">${escapeHtml(gb.player_name)}</a>${window.SiteFootball.renderPlayerRoleBadges({ isSpecial: gb.is_special_athlete })}
                                  ${gb.team_name ? `<span style="font-size:12px;font-weight:600;">(${gb.team_id ? `<a href="#/teams/${gb.team_id}" class="team-name-text">${escapeHtml(gb.team_name)}</a>` : `<span class="team-name-text">${escapeHtml(gb.team_name)}</span>`})</span>` : ''}
                                </div>
                              </div>`
                            : ''
                        }
                        ${
                          fmvp
                            ? `<div class="honor-medal-card" style="border-top:3px solid #ca8a04;">
                                <div class="honor-medal-rank honor-rank-with-icon">${window.SiteFootball.renderGoldenBallIcon(20)}<span>FMVP</span></div>
                                <div class="honor-medal-team" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                  ${window.SiteFootball.renderJerseyBadge(fmvp.jersey_number, true)}
                                  <a href="#/players/${fmvp.player_id}" class="player-name-text">${escapeHtml(fmvp.player_name)}</a>${window.SiteFootball.renderPlayerRoleBadges({ isSpecial: fmvp.is_special_athlete })}
                                  ${fmvp.team_name ? `<span style="font-size:12px;font-weight:600;">(${fmvp.team_id ? `<a href="#/teams/${fmvp.team_id}" class="team-name-text">${escapeHtml(fmvp.team_name)}</a>` : `<span class="team-name-text">${escapeHtml(fmvp.team_name)}</span>`})</span>` : ''}
                                </div>
                              </div>`
                            : ''
                        }
                      </div>`
                    : a.awards_summary
                    ? `<div style="font-size:13.5px;color:var(--text-secondary);padding-top:4px;"><strong>个人奖项：</strong>${escapeHtml(a.awards_summary)}</div>`
                    : ''
                }
              </div>`
            : ''
        }

        <div class="prose">${a.content_html || '<p>暂无详细图文回顾。</p>'}</div>

        ${
          a.external_media_url
            ? `<div class="archive-ext-media-box">
                <div class="archive-ext-media-title">${escapeHtml(a.external_media_label || '查看全套高清原图 / 视频集锦（外部链接）')}</div>
                <a href="${escapeHtml(a.external_media_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-green btn-sm">前往查看 →</a>
              </div>`
            : ''
        }

        ${
          gallery.length
            ? `<div class="gallery-section">
                <h3>精选影像图集（${gallery.length} 张）</h3>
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
    `;

    const breadcrumbHtml = `
      <div class="detail-breadcrumb">
        <a href="${escapeHtml(ret.href)}" class="btn btn-outline btn-sm">${escapeHtml(ret.label)}</a>
        <button type="button" class="btn btn-ghost btn-sm" id="copyArchiveShareBtn">复制本页分享链接</button>
      </div>
    `;

    if (compHtml) {
      mainEl.innerHTML = `
        <div class="container archive-detail-shell">
          ${breadcrumbHtml}
          <div class="archive-detail-layout">
            <div class="archive-overview-col">${overviewCardHtml}${leftRankingsCardHtml}</div>
            <div class="archive-comp-col">${compHtml}</div>
          </div>
        </div>
      `;
    } else {
      mainEl.innerHTML = `
        <div class="container detail-container">
          ${breadcrumbHtml}
          ${overviewCardHtml}
          ${leftRankingsCardHtml}
        </div>
      `;
    }

    window.SiteFootball.bindArchiveCompetitionEvents(a.competition);

    const shareBtn = document.getElementById('copyArchiveShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const shareUrl = `${window.location.origin}/share/archives/${id}`;
        const ok = await copyText(shareUrl);
        showToast(ok ? '已复制分享链接（发到微信/QQ自动显示赛事预览卡片）' : '复制失败，请手动复制地址栏', ok ? 'success' : 'warning');
      });
    }
  }

  async function renderCalendar() {
    updateActiveNav('archives');
    await ensureSiteSettings();
    await window.SiteFootball.renderCalendarPage(mainEl, state.calendarFilter, () => renderCalendar());
  }

  async function renderArchiveTeamRoster(archiveId, teamId) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    await window.SiteFootball.renderArchiveTeamRosterPage(mainEl, archiveId, teamId, getStackReturnInfo());
  }

  async function renderArchiveMatches(archiveId) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    await window.SiteFootball.renderArchiveMatchesPage(mainEl, archiveId, getStackReturnInfo());
  }

  async function renderArchiveLeaderboard(archiveId, boardKey) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    await window.SiteFootball.renderArchiveLeaderboardPage(mainEl, archiveId, boardKey, getStackReturnInfo());
  }

  async function renderMatchDetail(matchId) {
    updateActiveNav('archives');
    await ensureSiteSettings();
    await window.SiteFootball.renderMatchDetailPage(mainEl, matchId, getStackReturnInfo());
  }

  async function renderTeams() {
    updateActiveNav('teams');
    await ensureSiteSettings();
    await window.SiteFootball.renderTeamsPage(mainEl, state.teamFilter, renderTeams);
  }

  async function renderTeamDetail(id) {
    updateActiveNav('teams');
    await ensureSiteSettings();
    await window.SiteFootball.renderTeamDetailPage(mainEl, id, getStackReturnInfo());
  }

  async function renderTeamRankingDetail(id) {
    updateActiveNav('teams');
    await ensureSiteSettings();
    await window.SiteFootball.renderTeamRankingDetailPage(mainEl, id, getStackReturnInfo());
  }

  async function renderTeamHonors(id) {
    updateActiveNav('teams');
    await ensureSiteSettings();
    await window.SiteFootball.renderTeamHonorsPage(mainEl, id, getStackReturnInfo());
  }

  async function renderPlayers() {
    updateActiveNav('players');
    await ensureSiteSettings();
    await window.SiteFootball.renderPlayersPage(mainEl, state.playerFilter, renderPlayers);
  }

  async function renderPlayerDetail(id) {
    updateActiveNav('players');
    await ensureSiteSettings();
    await window.SiteFootball.renderPlayerDetailPage(mainEl, id, getStackReturnInfo());
  }

  async function renderReferees() {
    updateActiveNav('referees');
    await ensureSiteSettings();
    await window.SiteFootball.renderRefereesPage(mainEl, state.refereeFilter, renderReferees);
  }

  async function renderRefereeDetail(id) {
    updateActiveNav('referees');
    await ensureSiteSettings();
    await window.SiteFootball.renderRefereeDetailPage(mainEl, id, getStackReturnInfo());
  }

  async function renderSearch(q) {
    updateActiveNav('');
    await ensureSiteSettings();
    const keyword = (q || '').trim();
    mainEl.innerHTML = '<div class="loading-box">正在全站检索...</div>';
    const data = await apiFetch(`/api/public/search?q=${encodeURIComponent(keyword)}`);
    const newsList = Array.isArray(data.news) ? data.news : [];
    const teamsList = Array.isArray(data.teams) ? data.teams : [];
    const playersList = Array.isArray(data.players) ? data.players : [];
    const refereesList = Array.isArray(data.referees) ? data.referees : [];
    const totalCount =
      newsList.length +
      data.notices.length +
      data.resources.length +
      data.archives.length +
      teamsList.length +
      playersList.length +
      refereesList.length;

    mainEl.innerHTML = `
      <div class="page-banner">
        <div class="container">
          <h1>全站检索结果</h1>
          <p>${keyword ? `关键词「${escapeHtml(keyword)}」共找到 ${totalCount} 条相关记录` : '请输入关键词搜索新闻、公告、赛事、球队、球员与资料'}</p>
        </div>
      </div>

      <div class="container">
        <form class="filter-toolbar" id="pageGlobalSearchForm">
          <input type="search" class="form-input" id="pageGlobalSearchInput" value="${escapeHtml(keyword)}" placeholder="输入关键词搜索新闻、公告、赛事、球队、球员与资料..." style="flex:1;min-width:200px;">
          <button type="submit" class="btn btn-primary">重新搜索</button>
        </form>

        ${
          !keyword
            ? '<div class="card empty-state"><div class="empty-state-title">请输入关键词开始搜索</div></div>'
            : totalCount === 0
            ? '<div class="card empty-state"><div class="empty-state-title">未找到相关内容</div><p style="margin:0;font-size:13px;">建议尝试更简短的关键词，如“交大杯”“书院”“裁判”</p></div>'
            : `
              ${
                newsList.length
                  ? `<section class="section-block" style="padding-top:12px;">
                      <div class="section-header"><h2 class="section-title">相关新闻动态（${newsList.length}）</h2></div>
                      <div class="news-grid">${newsList.map(renderNewsCard).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                data.notices.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关通知公告（${data.notices.length}）</h2></div>
                      <div class="notice-list">${data.notices.map(renderNoticeCard).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                data.archives.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关赛事（${data.archives.length}）</h2></div>
                      <div class="archive-vertical-list">${data.archives.map(renderArchiveCard).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                teamsList.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关球队（${teamsList.length}）</h2></div>
                      <div class="team-crest-grid">${teamsList
                        .map(
                          (t) => `<a href="#/teams/${t.id}" class="team-crest-card"><div class="team-crest-logo-wrap"><img src="${escapeHtml(t.logo_url || '/assets/logo-default.svg')}" alt="${escapeHtml(t.name)}" class="team-crest-logo" loading="lazy"></div><h3 class="team-crest-name team-name-text">${escapeHtml(t.name)}</h3></a>`
                        )
                        .join('')}</div>
                    </section>`
                  : ''
              }
              ${
                playersList.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关球员（${playersList.length}）</h2></div>
                      <div class="player-grid">${playersList.map((p) => window.SiteFootball.renderPlayerCard(p)).join('')}</div>
                    </section>`
                  : ''
              }
              ${
                refereesList.length
                  ? `<section class="section-block">
                      <div class="section-header"><h2 class="section-title">相关裁判员（${refereesList.length}）</h2></div>
                      <div class="referee-list-grid">${refereesList.map((r) => window.SiteFootball.renderRefereeSimpleCard(r)).join('')}</div>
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

  const footerEl = document.querySelector('.site-footer');
  if (footerEl) {
    footerEl.addEventListener('click', (e) => {
      const socialUnconf = e.target.closest('[data-social-unconfigured]');
      if (socialUnconf) {
        const plat = socialUnconf.getAttribute('data-social-unconfigured');
        showToast(`暂未配置${plat}官方账号链接，请管理员在后台「协会与站点设置」中添加`, 'info', 3500);
      }
    });
  }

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

    const newsCatBtn = e.target.closest('[data-news-cat]');
    if (newsCatBtn) {
      state.newsFilter.category = newsCatBtn.getAttribute('data-news-cat');
      state.newsFilter.page = 1;
      renderNews();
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

    const teamCatBtn = e.target.closest('[data-team-cat]');
    if (teamCatBtn) {
      state.teamFilter.category = teamCatBtn.getAttribute('data-team-cat');
      renderTeams();
      return;
    }

    const playerCatBtn = e.target.closest('[data-player-cat]');
    if (playerCatBtn) {
      state.playerFilter.category = playerCatBtn.getAttribute('data-player-cat');
      state.playerFilter.teamId = 0;
      renderPlayers();
      return;
    }

    const pageBtn = e.target.closest('[data-page-type]');
    if (pageBtn && !pageBtn.disabled) {
      const type = pageBtn.getAttribute('data-page-type');
      const targetPage = parseInt(pageBtn.getAttribute('data-page'), 10) || 1;
      if (type === 'news') {
        state.newsFilter.page = targetPage;
        renderNews();
      } else if (type === 'notices') {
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
    stopCarouselTimer();
    clearHomeCarouselHost();
    const rawHash = window.location.hash || '#/';
    const normalizedHash = rawHash.startsWith('#') ? rawHash : `#${rawHash}`;
    syncNavStack(normalizedHash);

    const clean = normalizedHash.slice(1);
    const [pathPart, queryPart] = clean.split('?');
    const pathname = pathPart || '/';
    const query = new URLSearchParams(queryPart || '');

    const nextSection = pathname.startsWith('/about') ? 'about' : pathname;
    const stayingInAbout = nextSection === 'about' && state.lastRouteSection === 'about';
    state.lastRouteSection = nextSection;

    if (!stayingInAbout) {
      window.scrollTo({ top: 0 });
    }

    try {
      if (pathname === '/' || pathname === '') {
        await renderHome();
      } else if (pathname === '/about' || pathname === '/about/') {
        await renderAbout('intro');
      } else if (/^\/about\/identity\/(emblem|combo|other|anniversary)$/.test(pathname)) {
        const idSub = pathname.match(/^\/about\/identity\/(emblem|combo|other|anniversary)$/)[1];
        await renderAbout('identity', idSub);
      } else if (/^\/about\/(intro|leadership|history|identity)$/.test(pathname)) {
        const subTab = pathname.match(/^\/about\/(intro|leadership|history|identity)$/)[1];
        await renderAbout(subTab, 'emblem');
      } else if (pathname === '/news') {
        await renderNews();
      } else if (/^\/news\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/news\/(\d+)$/)[1];
        await renderNewsDetail(id);
      } else if (pathname === '/notices') {
        await renderNotices();
      } else if (/^\/notices\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/notices\/(\d+)$/)[1];
        await renderNoticeDetail(id);
      } else if (pathname === '/resources') {
        await renderResources();
      } else if (pathname === '/archives') {
        await renderArchives();
      } else if (pathname === '/calendar') {
        await renderCalendar();
      } else if (/^\/archives\/(\d+)\/matches$/.test(pathname)) {
        const m = pathname.match(/^\/archives\/(\d+)\/matches$/);
        await renderArchiveMatches(m[1]);
      } else if (/^\/archives\/(\d+)\/leaderboards\/(scorers|assists|player_cards|team_cards)$/.test(pathname)) {
        const m = pathname.match(/^\/archives\/(\d+)\/leaderboards\/(scorers|assists|player_cards|team_cards)$/);
        await renderArchiveLeaderboard(m[1], m[2]);
      } else if (/^\/archives\/(\d+)\/teams\/(\d+)$/.test(pathname)) {
        const m = pathname.match(/^\/archives\/(\d+)\/teams\/(\d+)$/);
        await renderArchiveTeamRoster(m[1], m[2]);
      } else if (/^\/archives\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/archives\/(\d+)$/)[1];
        await renderArchiveDetail(id);
      } else if (/^\/matches\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/matches\/(\d+)$/)[1];
        await renderMatchDetail(id);
      } else if (pathname === '/teams') {
        await renderTeams();
      } else if (/^\/teams\/(\d+)\/ranking$/.test(pathname)) {
        const id = pathname.match(/^\/teams\/(\d+)\/ranking$/)[1];
        await renderTeamRankingDetail(id);
      } else if (/^\/teams\/(\d+)\/honors$/.test(pathname)) {
        const id = pathname.match(/^\/teams\/(\d+)\/honors$/)[1];
        await renderTeamHonors(id);
      } else if (/^\/teams\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/teams\/(\d+)$/)[1];
        await renderTeamDetail(id);
      } else if (pathname === '/players') {
        await renderPlayers();
      } else if (/^\/players\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/players\/(\d+)$/)[1];
        await renderPlayerDetail(id);
      } else if (pathname === '/referees') {
        await renderReferees();
      } else if (/^\/referees\/(\d+)$/.test(pathname)) {
        const id = pathname.match(/^\/referees\/(\d+)$/)[1];
        await renderRefereeDetail(id);
      } else if (pathname === '/search') {
        await renderSearch(query.get('q') || '');
      } else {
        await renderHome();
      }
      if (window.SiteI18n) {
        window.SiteI18n.applyLanguageToDom();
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

  if (window.SiteI18n) {
    window.SiteI18n.init(() => {
      handleRoute();
    });
  }

  window.addEventListener('hashchange', handleRoute);
  handleRoute();
})();
