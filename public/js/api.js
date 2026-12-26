/* =========================================================
   前后端共享通信与实用工具模块（零外部依赖）
   ========================================================= */
(function (global) {
  async function apiFetch(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: {},
      ...options,
    };

    if (opts.body && !(opts.body instanceof FormData) && typeof opts.body === 'object') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }

    let response;
    try {
      response = await fetch(url, opts);
    } catch (_networkErr) {
      throw new Error('网络连接失败，请检查服务器是否正常运行');
    }

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      data = await response.json().catch(() => null);
    } else {
      data = await response.text().catch(() => '');
    }

    if (!response.ok) {
      const errMsg = (data && typeof data === 'object' && data.error) || `请求失败（状态码 ${response.status}）`;
      const err = new Error(errMsg);
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!n || n <= 0) return '—';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // 回退到传统复制
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  let _webpSupported = null;
  function supportsWebpEncode() {
    if (_webpSupported !== null) return _webpSupported;
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      _webpSupported = c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (_) {
      _webpSupported = false;
    }
    return _webpSupported;
  }

  function canvasHasTransparency(ctx, width, height) {
    try {
      const data = ctx.getImageData(0, 0, width, height).data;
      const totalPixels = width * height;
      const step = Math.max(1, Math.floor(totalPixels / 4096));
      for (let p = 0; p < totalPixels; p += step) {
        if (data[p * 4 + 3] < 250) return true;
      }
      return false;
    } catch (_) {
      return true;
    }
  }

  /**
   * 浏览器端高质量智能压缩：
   * - 保留基本清晰画质（WebP/JPEG 质量 0.88~0.92），彻底解决大尺寸 PNG 海报动辄 2~4MB 拖慢首页的问题；
   * - maxEdge <= 800 的队徽/头像类图片保持 PNG/JPEG 格式以兼容 Word 秩序册导出；
   * - maxEdge > 800 的封面/图集/横幅图片优先转为高质量 WebP（兼容透明通道，体积可缩小 5~15 倍）；
   * - GIF 动图和本身小于 200KB 且未超尺寸的图片原样保留。
   */
  function compressImageFile(file, maxEdge = 1600, quality = 0.88) {
    return new Promise((resolve) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        return resolve(file);
      }
      if (file.type === 'image/gif') {
        return resolve(file);
      }

      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;
        const withinBounds = width <= maxEdge && height <= maxEdge;
        if (withinBounds && file.size < 200 * 1024) {
          return resolve(file);
        }
        if (width > maxEdge || height > maxEdge) {
          const ratio = Math.min(maxEdge / width, maxEdge / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const isPngOrWebp = file.type === 'image/png' || file.type === 'image/webp';
        ctx.drawImage(img, 0, 0, width, height);
        const hasAlpha = isPngOrWebp ? canvasHasTransparency(ctx, width, height) : false;

        // maxEdge <= 800（队徽、球员/官员头像、二维码）保留 Word (.docx) 兼容格式 PNG/JPEG
        const keepWordCompat = maxEdge <= 800;
        let outType = 'image/jpeg';
        let outExt = '.jpg';
        let outQuality = quality;

        if (!keepWordCompat && supportsWebpEncode()) {
          outType = 'image/webp';
          outExt = '.webp';
          outQuality = hasAlpha ? Math.max(quality, 0.92) : quality;
        } else if (hasAlpha) {
          outType = 'image/png';
          outExt = '.png';
        } else {
          outType = 'image/jpeg';
          outExt = '.jpg';
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }

        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              return resolve(file);
            }
            const base = (file.name || 'image').replace(/\.[^.]+$/, '');
            const compressed = new File([blob], `${base}${outExt}`, { type: outType });
            resolve(compressed);
          },
          outType,
          outQuality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  }

  async function uploadImageWithCompress(file, maxEdge = 1600, cropOptions = null) {
    let targetFile = file;
    const shouldCrop =
      !(cropOptions && cropOptions.skipCrop) &&
      global.ImageCropper &&
      typeof global.ImageCropper.open === 'function' &&
      file &&
      file.type &&
      file.type.startsWith('image/') &&
      file.type !== 'image/gif';
    if (shouldCrop) {
      targetFile = await global.ImageCropper.open(file, cropOptions || {});
    }
    const processed = await compressImageFile(targetFile, maxEdge, 0.88);
    const fd = new FormData();
    fd.append('file', processed);
    return apiFetch('/api/admin/upload/image', {
      method: 'POST',
      body: fd,
    });
  }

  async function uploadRawFile(file) {
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch('/api/admin/upload/file', {
      method: 'POST',
      body: fd,
    });
  }

  global.AppApi = {
    apiFetch,
    escapeHtml,
    formatDate,
    formatDateTime,
    formatBytes,
    showToast,
    copyText,
    compressImageFile,
    uploadImageWithCompress,
    uploadRawFile,
  };
})(window);
