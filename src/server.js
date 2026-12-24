const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');

const config = require('./config');
const db = require('./db/database');
const { seedInitialDataIfNeeded } = require('./db/seed');

const publicRoutes = require('./routes/public');
const authRoutes = require('./routes/auth');
const adminContentRoutes = require('./routes/admin-content');
const adminSystemRoutes = require('./routes/admin-system');

async function bootstrap() {
  config.ensureDirectories();
  await db.initDatabase();
  seedInitialDataIfNeeded();

  const app = express();

  // 适配 Cloudflare / Nginx / Altare 反向代理
  app.set('trust proxy', 1);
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
  app.use('/api/auth', authRoutes);
  app.use('/api/admin/system', adminSystemRoutes);
  app.use('/api/admin', adminContentRoutes);

  // 静态托管上传目录（图片与附件），防止浏览器 MIME 嗅探
  app.use(
    '/uploads',
    (req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.path.startsWith('/files/')) {
        res.setHeader('Content-Disposition', 'attachment');
      }
      next();
    },
    express.static(config.UPLOAD_DIR, {
      maxAge: '7d',
      index: false,
      dotfiles: 'deny',
    })
  );

  // 静态托管前端文件（对 html/css/js 禁止 Cloudflare CDN 缓存旧版本，防止代码更新后出现新旧文件错配）
  const publicDir = path.join(config.ROOT_DIR, 'public');
  app.use(
    express.static(publicDir, {
      index: 'index.html',
      setHeaders: (res, filePath) => {
        if (/\.(html|js|css)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('CDN-Cache-Control', 'no-store');
          res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800');
        }
      },
    })
  );

  // 便捷入口：/admin 直接打开管理后台页面
  app.get(['/admin', '/admin/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  // 未匹配的 API 路径统一返回 JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '请求的接口不存在' });
  });

  // 其余前端路径回退到官网首页
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    res.sendFile(path.join(publicDir, 'index.html'));
  });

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
