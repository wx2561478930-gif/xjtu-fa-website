/* =========================================================
   首屏同步预引导脚本（<head> 中执行，严格遵循 CSP script-src 'self'）
   在页面首次绘制前同步恢复夜间模式与已缓存的页首背景反色状态，
   彻底消除夜间模式闪烁及协会名称图由黑跳白的视觉跳变。
   ========================================================= */
(function () {
  try {
    var root = document.documentElement;
    var savedTheme = localStorage.getItem('xjtufa_theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
      root.setAttribute('data-theme', savedTheme);
    }

    var meta = document.querySelector('meta[name="x-hdr-bg"]');
    var bgKey = meta ? meta.getAttribute('content') || '' : '';
    var rawCache = localStorage.getItem('xjtufa_header_dark_cache');
    if (bgKey && rawCache) {
      var parsed = JSON.parse(rawCache);
      if (parsed && parsed.key === bgKey && typeof parsed.dark === 'boolean') {
        root.setAttribute('data-header-dark', parsed.dark ? '1' : '0');
        root.setAttribute('data-header-ready', '1');
      }
    }
  } catch (_) {
    // 隐私模式或禁用 storage 时静默跳过
  }
})();
