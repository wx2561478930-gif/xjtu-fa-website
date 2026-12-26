const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');

const config = require('./config');
const db = require('./db/database');
const { seedInitialDataIfNeeded } = require('./db/seed');

const publicRoutes = require('./routes/public');
const shareRoutes = require('./routes/share');
const authRoutes = require('./routes/auth');
const adminContentRoutes = require('./routes/admin-content');
const adminFootballRoutes = require('./routes/admin-football');
const adminSystemRoutes = require('./routes/admin-system');
const { startAutoBackupScheduler } = require('./utils/backup');

async function bootstrap() {
  config.ensureDirectories();
  await db.initDatabase();
  seedInitialDataIfNeeded();
  startAutoBackupScheduler();

  const app = express();

  // 适配 Cloudflare / Nginx / Altare 多层反向代理，确保 HTTPS 与真实来源正确识别
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // 兼容 Altare 默认 HTTP 端口访问；启用独立域名 + Cloudflare 后由 Cloudflare 统一处理 HTTPS
      hsts: false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:', 'blob:', 'https:', 'http:'],
          'font-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'frame-ancestors': ["'self'"],
          'upgrade-insecure-requests': null,
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(compression());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // 健康检查接口
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'xjtu-fa-website',
      time: new Date().toISOString(),
    });
  });

  // API 路由（更具体的 /api/admin/system 优先挂载）
  app.use('/api/public', publicRoutes);
  app.use('/share', shareRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin/system', adminSystemRoutes);
  app.use('/api/admin', adminFootballRoutes);
  app.use('/api/admin', adminContentRoutes);

  // 静态托管上传目录（图片文件名含随机哈希可永久强缓存，附件 7 天缓存），防止浏览器 MIME 嗅探
  app.use(
    '/uploads',
    (req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.path.startsWith('/files/')) {
        res.setHeader('Content-Disposition', 'attachment');
      } else if (req.path.startsWith('/images/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('CDN-Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Cloudflare-CDN-Cache-Control', 'public, max-age=31536000, immutable');
      }
      next();
    },
    express.static(config.UPLOAD_DIR, {
      maxAge: '7d',
      index: false,
      dotfiles: 'deny',
    })
  );

  // 静态托管前端文件：
  // 1) HTML 页面始终 no-store 并走内存模板 + dataVersion 缓存实时注入最新品牌与首屏预加载；
  // 2) 带 ?v= 版本参数的 CSS/JS 永久强缓存（浏览器与 Cloudflare 边缘均直接命中），更新版本号即秒级失效！
  const publicDir = path.join(config.ROOT_DIR, 'public');
  const rawHtmlTemplates = new Map();
  let brandedCacheVersion = -1;
  const brandedHtmlCache = new Map();

  function getRawHtmlTemplate(fileName) {
    if (!rawHtmlTemplates.has(fileName)) {
      rawHtmlTemplates.set(fileName, fs.readFileSync(path.join(publicDir, fileName), 'utf8'));
    }
    return rawHtmlTemplates.get(fileName);
  }

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function isHexColorDark(hex) {
    let raw = String(hex || '').trim().replace(/^#/, '');
    if (raw.length === 3) raw = raw.split('').map((c) => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return false;
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b < 150;
  }

  function getRequestOrigin(req) {
    let proto = String((req && req.headers['x-forwarded-proto']) || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (!proto && req && req.headers['cf-visitor']) {
      try {
        const parsed = JSON.parse(String(req.headers['cf-visitor']));
        if (parsed && parsed.scheme) proto = String(parsed.scheme).toLowerCase();
      } catch (_) {
        // ignore
      }
    }
    if (proto !== 'https' && proto !== 'http') {
      proto = req && (req.secure || req.protocol === 'https') ? 'https' : 'http';
    }
    const host = String((req && (req.headers['x-forwarded-host'] || req.get('host'))) || 'localhost')
      .split(',')[0]
      .trim();
    return `${proto}://${host}`;
  }

  function isRasterUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return false;
    const clean = raw.split(/[?#]/)[0].toLowerCase();
    if (clean.endsWith('.svg')) return false;
    return /^(\/uploads\/|\/assets\/|https?:\/\/)/i.test(raw);
  }

  function sendBrandedHtml(req, res, fileName) {
    const ver = db.getDataVersion();
    if (ver !== brandedCacheVersion) {
      brandedHtmlCache.clear();
      brandedCacheVersion = ver;
    }

    const origin = getRequestOrigin(req);
    const cacheKey = `${fileName}|${origin}`;
    let html = brandedHtmlCache.get(cacheKey);
    if (!html) {
      html = getRawHtmlTemplate(fileName);
      const rows = db.all(
        `SELECT key, value FROM site_settings
         WHERE key IN (
           'site_name', 'logo_url', 'name_image_url', 'hero_image_url', 'site_subtitle', 'footer_copyright',
           'header_bg_color', 'header_bg_image', 'header_bg_dark', 'header_bg_dark_key', 'header_extra_logos', 'contact_extra'
         )`
      );
      const map = {};
      for (const r of rows) map[r.key] = r.value;

      const siteName = map.site_name || '西安交通大学学生足球协会官方网站';
      const logoUrl = escapeAttr(map.logo_url || '/assets/logo-default.svg');
      const nameImgUrl = escapeAttr(map.name_image_url || '/assets/name-default.svg');
      const slogan = map.site_subtitle !== undefined ? String(map.site_subtitle) : '精勤求学 · 敦笃励志 · 绿茵筑梦 · 以球会友';
      const copyright = map.footer_copyright !== undefined ? String(map.footer_copyright) : '© 西安交通大学学生足球协会（XJTUFA）';

      html = html
        .replace(/\/assets\/logo-default\.svg/g, logoUrl)
        .replace(/\/assets\/name-default\.svg/g, nameImgUrl);

      // 服务端首字节实时注入页首标语、页脚标语与版权，彻底消除弱网闪现默认文案
      const safeSlogan = escapeAttr(slogan);
      const safeCopyright = escapeAttr(copyright);
      html = html.replace(
        /(<div class="top-accent-slogan" id="topSlogan">)[\s\S]*?(<\/div>)/,
        (_m, p1, p2) => `${p1}${safeSlogan}${p2}`
      );
      html = html.replace(
        /(<p[^>]*id="footerSubtitle"[^>]*>)[\s\S]*?(<\/p>)/,
        (_m, p1, p2) => `${p1}${safeSlogan}${p2}`
      );
      html = html.replace(
        /(<span id="footerCopyright">)[\s\S]*?(<\/span>)/,
        (_m, p1, p2) => `${p1}${safeCopyright}${p2}`
      );

      const contactExtra = String(map.contact_extra || '').trim();
      html = html.replace(
        /<li[^>]*id="footerExtra"[^>]*>[\s\S]*?<\/li>/,
        () =>
          contactExtra
            ? `<li id="footerExtra">${escapeAttr(contactExtra)}</li>`
            : '<li id="footerExtra" class="hidden"></li>'
      );

      // 注入页首品牌横栏背景设置（根据背景色与已采样入库的背景图亮度在首字节直接决定反白状态）与右侧其他标识
      if (fileName === 'index.html') {
        // 微信 / QQ 分享首页直链卡片元信息（强制使用绝对 HTTPS 位图 URL，绝不输出 SVG）
        const shareImgCandidate = [map.logo_url, map.hero_image_url, '/assets/share-default.png'].find((u) => isRasterUrl(u)) || '/assets/share-default.png';
        const absShareImg = /^https?:\/\//i.test(shareImgCandidate)
          ? shareImgCandidate
          : `${origin}${shareImgCandidate.startsWith('/') ? shareImgCandidate : `/${shareImgCandidate}`}`;
        const safeSiteName = escapeAttr(siteName);
        const safeAbsShareImg = escapeAttr(absShareImg);
        const safeOrigin = escapeAttr(`${origin}/`);
        const shareMetaBlock = [
          `<meta itemprop="name" content="${safeSiteName}">`,
          `<meta itemprop="description" content="${safeSlogan}">`,
          `<meta itemprop="image" content="${safeAbsShareImg}">`,
          `<meta property="og:type" content="website">`,
          `<meta property="og:site_name" content="${safeSiteName}">`,
          `<meta property="og:title" content="${safeSiteName}">`,
          `<meta property="og:description" content="${safeSlogan}">`,
          `<meta property="og:image" content="${safeAbsShareImg}">`,
          `<meta property="og:image:width" content="400">`,
          `<meta property="og:image:height" content="400">`,
          `<meta property="og:url" content="${safeOrigin}">`,
          `<meta name="twitter:card" content="summary_large_image">`,
          `<meta name="twitter:title" content="${safeSiteName}">`,
          `<meta name="twitter:description" content="${safeSlogan}">`,
          `<meta name="twitter:image" content="${safeAbsShareImg}">`,
        ].join('\n  ');
        html = html.replace(
          /<meta property="og:title"[^>]*>\s*<meta property="og:image"[^>]*>/,
          shareMetaBlock
        );
        html = html.replace(
          '<body>',
          `<body>\n  <div aria-hidden="true" style="position:absolute;left:-9999px;top:-9999px;width:400px;height:400px;overflow:hidden;pointer-events:none;"><img id="wechatShareThumb" src="${safeAbsShareImg}" alt="" width="400" height="400"></div>`
        );

        const bgColorRaw = String(map.header_bg_color || '').trim();
        const safeBgColor = /^#[0-9a-fA-F]{3,8}$/.test(bgColorRaw) ? bgColorRaw : '#ffffff';
        const bgImgRaw = String(map.header_bg_image || '').trim();
        const safeBgImg = (/^(\/uploads\/|\/assets\/|https?:\/\/)/i.test(bgImgRaw) && !/["'()<>]/.test(bgImgRaw)) ? bgImgRaw : '';
        const currentBgKey = `${safeBgColor}|${safeBgImg}`;
        const hasVerifiedBgDark = Boolean(safeBgImg) && String(map.header_bg_dark_key || '') === currentBgKey;
        const isHeaderDark = !safeBgImg
          ? isHexColorDark(safeBgColor)
          : hasVerifiedBgDark
          ? map.header_bg_dark === 'true'
          : map.header_bg_dark === 'true' || isHexColorDark(safeBgColor);
        const isContrastPending = Boolean(safeBgImg) && !hasVerifiedBgDark;

        html = html.replace(
          '<meta name="x-hdr-bg" content="">',
          `<meta name="x-hdr-bg" content="${escapeAttr(currentBgKey)}">`
        );

        const styleParts = [`background-color:${safeBgColor}`];
        if (safeBgImg) {
          styleParts.push(`background-image:url('${safeBgImg}')`, 'background-size:cover', 'background-position:center');
        }
        const headerClasses = ['site-header'];
        if (isHeaderDark) headerClasses.push('header-is-dark');
        if (isContrastPending) headerClasses.push('header-contrast-pending');
        html = html.replace(
          '<header class="site-header" id="siteHeader">',
          `<header class="${headerClasses.join(' ')}" id="siteHeader" style="${styleParts.join(';')}">`
        );

        let extraLogos = [];
        try {
          const parsed = JSON.parse(map.header_extra_logos || '[]');
          if (Array.isArray(parsed)) extraLogos = parsed;
        } catch (_) {
          extraLogos = [];
        }
        if (extraLogos.length > 0) {
          const badgesHtml = extraLogos
            .filter((it) => it && it.image_url)
            .map((it) => {
              const imgTag = `<img src="${escapeAttr(it.image_url)}" alt="${escapeAttr(it.title || '标识')}" title="${escapeAttr(it.title || '')}" class="header-extra-logo-img">`;
              if (it.link_url) {
                return `<a href="${escapeAttr(it.link_url)}" target="_blank" rel="noopener noreferrer" class="header-extra-logo-link">${imgTag}</a>`;
              }
              return `<span class="header-extra-logo-item">${imgTag}</span>`;
            })
            .join('');
          html = html.replace(
            '<div class="header-extra-logos" id="headerExtraLogos"></div>',
            `<div class="header-extra-logos" id="headerExtraLogos">${badgesHtml}</div>`
          );
        }

        // 注入首屏 /api/public/home、页首背景图与首张焦点轮播图预加载，消除串行等待
        const firstSlide = db.get(
          `SELECT cover_image FROM news
           WHERE is_published = 1 AND is_carousel = 1
           ORDER BY carousel_order DESC, published_at DESC, id DESC
           LIMIT 1`
        );
        const preloadHeroRaw = (firstSlide && firstSlide.cover_image) || map.hero_image_url || '';
        const preloadTags = ['<link rel="preload" as="fetch" href="/api/public/home" crossorigin="anonymous">'];
        if (safeBgImg) {
          preloadTags.push(`<link rel="preload" as="image" href="${escapeAttr(safeBgImg)}" fetchpriority="high">`);
        }
        if (preloadHeroRaw && /^(\/uploads\/|\/assets\/|https?:\/\/)/i.test(preloadHeroRaw)) {
          preloadTags.push(`<link rel="preload" as="image" href="${escapeAttr(preloadHeroRaw)}" fetchpriority="high">`);
        }
        html = html.replace('</head>', `  ${preloadTags.join('\n  ')}\n</head>`);
      }

      if (brandedHtmlCache.size > 16) brandedHtmlCache.clear();
      brandedHtmlCache.set(cacheKey, html);
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    return res.send(html);
  }

  // 动态映射 /favicon.ico 到当前正式会徽，防止浏览器标签页和书签缩略图显示默认图标
  app.get('/favicon.ico', (_req, res) => {
    const row = db.get("SELECT value FROM site_settings WHERE key = 'logo_url'");
    const logoUrl = (row && row.value) || '/assets/logo-default.svg';
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    return res.redirect(302, logoUrl);
  });

  // 官网与后台 HTML 均走实时品牌注入，确保首屏与标签页缩略图直接渲染正式会徽与名称图
  app.get(['/', '/index.html'], (req, res) => sendBrandedHtml(req, res, 'index.html'));
  app.get(['/admin', '/admin/', '/admin.html'], (req, res) => sendBrandedHtml(req, res, 'admin.html'));

  // 带 ?v= 版本参数的 CSS / JS 放开强缓存（浏览器本地 0ms 命中 + Cloudflare 边缘 HIT），更新版本号即自动刷新
  app.use((req, res, next) => {
    if (/\.(js|css)$/i.test(req.path) && req.query && req.query.v) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('CDN-Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cloudflare-CDN-Cache-Control', 'public, max-age=31536000, immutable');
    }
    next();
  });

  app.use(
    express.static(publicDir, {
      index: false,
      setHeaders: (res, filePath) => {
        if (res.getHeader('Cache-Control')) return;
        if (/\.(html|js|css)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('CDN-Cache-Control', 'no-store');
          res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800');
          res.setHeader('CDN-Cache-Control', 'public, max-age=604800');
          res.setHeader('Cloudflare-CDN-Cache-Control', 'public, max-age=604800');
        }
      },
    })
  );

  // 未匹配的 API 路径统一返回 JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '请求的接口不存在' });
  });

  // 其余前端路径回退到带实时品牌注入的官网首页
  app.get('*', (req, res) => sendBrandedHtml(req, res, 'index.html'));

  // 统一错误处理中间件（含 Multer 上传超限/格式拦截）
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: '上传文件体积超出服务器限制，超大文件请改用「外链模式」' });
      }
      return res.status(400).json({ error: `文件上传出错：${err.message}` });
    }
    if (err && err.message) {
      const status = err.status || 400;
      if (status >= 500) console.error('[Server Error]', err);
      return res.status(status).json({ error: err.message });
    }
    console.error('[Unhandled Error]', err);
    return res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  });

  const server = app.listen(config.PORT, config.HOST, () => {
    console.log('======================================================');
    console.log(' 西安交通大学学生足球协会官方网站 (XJTUFA) 已启动');
    console.log(` 监听地址: http://${config.HOST}:${config.PORT}`);
    console.log(` 访客官网: http://localhost:${config.PORT}/`);
    console.log(` 管理后台: http://localhost:${config.PORT}/admin`);
    console.log('======================================================');
  });

  const gracefulShutdown = (signal) => {
    console.log(`\n[Server] 收到 ${signal} 信号，正在保存数据并优雅关闭...`);
    try {
      db.saveToDisk();
    } catch (e) {
      console.error('[Server] 保存数据库失败:', e.message);
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 3000).unref();
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Bootstrap Error] 启动失败:', err);
  process.exit(1);
});
