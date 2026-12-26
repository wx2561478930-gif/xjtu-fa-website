/* =========================================================
   西交大足协官网 - 通用交互式照片裁剪器（零依赖、兼容鼠标与触屏、严格 CSP）
   ========================================================= */
(function (global) {
  const ASPECT_PRESETS = [
    { key: 'free', label: '自由裁剪', value: null },
    { key: '1:1', label: '1 : 1', value: 1 },
    { key: '3:4', label: '3 : 4', value: 3 / 4 },
    { key: '4:3', label: '4 : 3', value: 4 / 3 },
    { key: '16:9', label: '16 : 9', value: 16 / 9 },
  ];

  function createCancelError() {
    const err = new Error('已取消照片裁剪');
    err.cancelled = true;
    return err;
  }

  function pickPresetKey(aspect) {
    if (!aspect || !Number.isFinite(aspect) || aspect <= 0) return 'free';
    for (const p of ASPECT_PRESETS) {
      if (p.value && Math.abs(p.value - aspect) < 0.03) return p.key;
    }
    return 'free';
  }

  function open(file, options = {}) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        return resolve(file);
      }
      if (file.type === 'image/gif') {
        // GIF 保留动图完整性，直接放行
        return resolve(file);
      }

      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };

      img.onload = () => {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (!natW || !natH) {
          URL.revokeObjectURL(objectUrl);
          return resolve(file);
        }

        const existing = document.querySelector('.cropper-modal-overlay');
        if (existing) existing.remove();

        const titleText = options.title || '选择照片裁剪区域';
        let activeAspect =
          typeof options.aspect === 'number' && Number.isFinite(options.aspect) && options.aspect > 0
            ? options.aspect
            : null;
        let activeKey = pickPresetKey(activeAspect);

        const overlay = document.createElement('div');
        overlay.className = 'cropper-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.innerHTML = `
          <div class="cropper-modal-dialog">
            <div class="cropper-modal-head">
              <div class="cropper-modal-title-wrap">
                <h3 class="cropper-modal-title"></h3>
                <span class="cropper-dim-badge"></span>
              </div>
              <button type="button" class="cropper-modal-close" aria-label="关闭">&times;</button>
            </div>
            <div class="cropper-ratio-bar">
              ${ASPECT_PRESETS.map(
                (p) =>
                  `<button type="button" class="cropper-ratio-btn ${p.key === activeKey ? 'active' : ''}" data-crop-ratio="${p.key}">${p.label}</button>`
              ).join('')}
              <button type="button" class="cropper-ratio-btn cropper-reset-btn">重置选区</button>
            </div>
            <div class="cropper-stage-wrap">
              <canvas class="cropper-canvas"></canvas>
            </div>
            <div class="cropper-modal-foot">
              <span class="cropper-hint">拖动框内移动选区，拖动四角或边缘调整裁剪范围</span>
              <div class="cropper-actions">
                <button type="button" class="btn btn-outline btn-sm cropper-cancel-btn">取消</button>
                <button type="button" class="btn btn-outline btn-sm cropper-skip-btn">直接上传原图</button>
                <button type="button" class="btn btn-primary btn-sm cropper-confirm-btn">确认裁剪并上传</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelector('.cropper-modal-title').textContent = titleText;
        const dimBadge = overlay.querySelector('.cropper-dim-badge');
        const stageWrap = overlay.querySelector('.cropper-stage-wrap');
        const canvas = overlay.querySelector('.cropper-canvas');
        const ctx = canvas.getContext('2d');

        // 显示参数（逻辑 CSS 像素）与裁剪选区（相对原图的自然像素）
        let dispW = 560;
        let dispH = 420;
        let scale = 1;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        const crop = { x: 0, y: 0, w: natW, h: natH };
        const MIN_NAT = Math.min(32, Math.floor(Math.min(natW, natH) * 0.25));

        function initCropBox(aspect) {
          if (!aspect) {
            crop.x = 0;
            crop.y = 0;
            crop.w = natW;
            crop.h = natH;
            return;
          }
          const imgRatio = natW / natH;
          if (imgRatio > aspect) {
            crop.h = natH;
            crop.w = Math.round(natH * aspect);
            crop.x = Math.round((natW - crop.w) / 2);
            crop.y = 0;
          } else {
            crop.w = natW;
            crop.h = Math.round(natW / aspect);
            crop.x = 0;
            crop.y = Math.round((natH - crop.h) / 2);
          }
        }

        function clampCrop() {
          crop.w = Math.max(MIN_NAT, Math.min(natW, crop.w));
          crop.h = Math.max(MIN_NAT, Math.min(natH, crop.h));
          crop.x = Math.max(0, Math.min(natW - crop.w, crop.x));
          crop.y = Math.max(0, Math.min(natH - crop.h, crop.y));
        }

        function computeLayout() {
          const maxW = Math.max(260, Math.min(720, (stageWrap.clientWidth || window.innerWidth - 64) - 24));
          const maxH = Math.max(220, Math.min(460, Math.floor(window.innerHeight * 0.56)));
          scale = Math.min(maxW / natW, maxH / natH, 1);
          dispW = Math.max(120, Math.round(natW * scale));
          dispH = Math.max(120, Math.round(natH * scale));
          dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.style.width = `${dispW}px`;
          canvas.style.height = `${dispH}px`;
          canvas.width = Math.round(dispW * dpr);
          canvas.height = Math.round(dispH * dpr);
        }

        function drawCheckerboard(c, w, h) {
          const sz = 12;
          c.fillStyle = '#e2e8f0';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#f8fafc';
          for (let y = 0; y < h; y += sz) {
            for (let x = ((y / sz) % 2) * sz; x < w; x += sz * 2) {
              c.fillRect(x, y, sz, sz);
            }
          }
        }

        function render() {
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawCheckerboard(ctx, dispW, dispH);
          ctx.drawImage(img, 0, 0, dispW, dispH);

          const rx = crop.x * scale;
          const ry = crop.y * scale;
          const rw = crop.w * scale;
          const rh = crop.h * scale;

          // 半透明暗遮罩（保留选区高亮）
          ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
          ctx.fillRect(0, 0, dispW, ry);
          ctx.fillRect(0, ry + rh, dispW, Math.max(0, dispH - (ry + rh)));
          ctx.fillRect(0, ry, rx, rh);
          ctx.fillRect(rx + rw, ry, Math.max(0, dispW - (rx + rw)), rh);

          // 三分构图辅助线
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx + rw / 3, ry);
          ctx.lineTo(rx + rw / 3, ry + rh);
          ctx.moveTo(rx + (rw * 2) / 3, ry);
          ctx.lineTo(rx + (rw * 2) / 3, ry + rh);
          ctx.moveTo(rx, ry + rh / 3);
          ctx.lineTo(rx + rw, ry + rh / 3);
          ctx.moveTo(rx, ry + (rh * 2) / 3);
          ctx.lineTo(rx + rw, ry + (rh * 2) / 3);
          ctx.stroke();

          // 选区边框
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

          // 8 个拖拽手柄（4 角 + 4 边中点）
          const handles = [
            [rx, ry],
            [rx + rw / 2, ry],
            [rx + rw, ry],
            [rx + rw, ry + rh / 2],
            [rx + rw, ry + rh],
            [rx + rw / 2, ry + rh],
            [rx, ry + rh],
            [rx, ry + rh / 2],
          ];
          handles.forEach(([hx, hy], idx) => {
            const isCorner = idx % 2 === 0;
            const sz = isCorner ? 11 : 8;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#004e97';
            ctx.lineWidth = 2;
            ctx.fillRect(hx - sz / 2, hy - sz / 2, sz, sz);
            ctx.strokeRect(hx - sz / 2, hy - sz / 2, sz, sz);
          });

          ctx.restore();
          dimBadge.textContent = `选区 ${Math.round(crop.w)} × ${Math.round(crop.h)} px`;
        }

        function hitTest(px, py) {
          const rx = crop.x * scale;
          const ry = crop.y * scale;
          const rw = crop.w * scale;
          const rh = crop.h * scale;
          const tol = 14;
          const pts = [
            { mode: 'nw', x: rx, y: ry },
            { mode: 'ne', x: rx + rw, y: ry },
            { mode: 'sw', x: rx, y: ry + rh },
            { mode: 'se', x: rx + rw, y: ry + rh },
            { mode: 'n', x: rx + rw / 2, y: ry },
            { mode: 's', x: rx + rw / 2, y: ry + rh },
            { mode: 'w', x: rx, y: ry + rh / 2 },
            { mode: 'e', x: rx + rw, y: ry + rh / 2 },
          ];
          for (const p of pts) {
            if (Math.abs(px - p.x) <= tol && Math.abs(py - p.y) <= tol) return p.mode;
          }
          if (px >= rx && px <= rx + rw && py >= ry && py <= ry + rh) return 'move';
          return '';
        }

        function modeToCursor(mode) {
          if (mode === 'move') return 'move';
          if (mode === 'nw' || mode === 'se') return 'nwse-resize';
          if (mode === 'ne' || mode === 'sw') return 'nesw-resize';
          if (mode === 'n' || mode === 's') return 'ns-resize';
          if (mode === 'w' || mode === 'e') return 'ew-resize';
          return 'crosshair';
        }

        let dragState = null;

        function getCanvasPoint(evt) {
          const rect = canvas.getBoundingClientRect();
          return {
            px: evt.clientX - rect.left,
            py: evt.clientY - rect.top,
          };
        }

        canvas.addEventListener('pointerdown', (e) => {
          const { px, py } = getCanvasPoint(e);
          const mode = hitTest(px, py);
          if (!mode) return;
          e.preventDefault();
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_) {
            // 忽略
          }
          dragState = {
            mode,
            startPx: px,
            startPy: py,
            orig: { ...crop },
          };
        });

        canvas.addEventListener('pointermove', (e) => {
          const { px, py } = getCanvasPoint(e);
          if (!dragState) {
            canvas.style.cursor = modeToCursor(hitTest(px, py));
            return;
          }
          e.preventDefault();
          const dx = (px - dragState.startPx) / scale;
          const dy = (py - dragState.startPy) / scale;
          const o = dragState.orig;
          const m = dragState.mode;

          if (m === 'move') {
            crop.x = Math.max(0, Math.min(natW - o.w, o.x + dx));
            crop.y = Math.max(0, Math.min(natH - o.h, o.y + dy));
            render();
            return;
          }

          let left = o.x;
          let top = o.y;
          let right = o.x + o.w;
          let bottom = o.y + o.h;

          if (m.includes('w')) left = Math.max(0, Math.min(right - MIN_NAT, o.x + dx));
          if (m.includes('e')) right = Math.min(natW, Math.max(left + MIN_NAT, o.x + o.w + dx));
          if (m.includes('n')) top = Math.max(0, Math.min(bottom - MIN_NAT, o.y + dy));
          if (m.includes('s')) bottom = Math.min(natH, Math.max(top + MIN_NAT, o.y + o.h + dy));

          if (activeAspect) {
            let w = right - left;
            let h = bottom - top;
            if (m === 'n' || m === 's') {
              w = h * activeAspect;
              const cx = (o.x + o.x + o.w) / 2;
              left = cx - w / 2;
              right = cx + w / 2;
              if (left < 0) {
                left = 0;
                right = Math.min(natW, w);
                h = (right - left) / activeAspect;
                if (m === 'n') top = bottom - h;
                else bottom = top + h;
              } else if (right > natW) {
                right = natW;
                left = Math.max(0, natW - w);
                h = (right - left) / activeAspect;
                if (m === 'n') top = bottom - h;
                else bottom = top + h;
              }
            } else if (m === 'w' || m === 'e') {
              h = w / activeAspect;
              const cy = (o.y + o.y + o.h) / 2;
              top = cy - h / 2;
              bottom = cy + h / 2;
              if (top < 0) {
                top = 0;
                bottom = Math.min(natH, h);
                w = (bottom - top) * activeAspect;
                if (m === 'w') left = right - w;
                else right = left + w;
              } else if (bottom > natH) {
                bottom = natH;
                top = Math.max(0, natH - h);
                w = (bottom - top) * activeAspect;
                if (m === 'w') left = right - w;
                else right = left + w;
              }
            } else {
              // 四角等比缩放：固定对角点
              const anchorX = m.includes('w') ? o.x + o.w : o.x;
              const anchorY = m.includes('n') ? o.y + o.h : o.y;
              const maxW = m.includes('w') ? anchorX : natW - anchorX;
              const maxH = m.includes('n') ? anchorY : natH - anchorY;
              let nextW = Math.max(MIN_NAT, Math.min(maxW, w));
              let nextH = nextW / activeAspect;
              if (nextH > maxH) {
                nextH = maxH;
                nextW = nextH * activeAspect;
              }
              if (nextW < MIN_NAT) {
                nextW = MIN_NAT;
                nextH = nextW / activeAspect;
              }
              left = m.includes('w') ? anchorX - nextW : anchorX;
              right = m.includes('w') ? anchorX : anchorX + nextW;
              top = m.includes('n') ? anchorY - nextH : anchorY;
              bottom = m.includes('n') ? anchorY : anchorY + nextH;
            }
          }

          crop.x = left;
          crop.y = top;
          crop.w = right - left;
          crop.h = bottom - top;
          clampCrop();
          render();
        });

        const endDrag = () => {
          dragState = null;
        };
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);

        overlay.querySelectorAll('[data-crop-ratio]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-crop-ratio');
            const found = ASPECT_PRESETS.find((p) => p.key === key);
            activeKey = key;
            activeAspect = found ? found.value : null;
            overlay.querySelectorAll('[data-crop-ratio]').forEach((b) => {
              b.classList.toggle('active', b.getAttribute('data-crop-ratio') === activeKey);
            });
            initCropBox(activeAspect);
            render();
          });
        });

        overlay.querySelector('.cropper-reset-btn').addEventListener('click', () => {
          initCropBox(activeAspect);
          render();
        });

        const onResize = () => {
          computeLayout();
          render();
        };
        window.addEventListener('resize', onResize);

        function cleanup() {
          window.removeEventListener('resize', onResize);
          URL.revokeObjectURL(objectUrl);
          overlay.remove();
        }

        const handleCancel = () => {
          cleanup();
          reject(createCancelError());
        };
        overlay.querySelector('.cropper-modal-close').addEventListener('click', handleCancel);
        overlay.querySelector('.cropper-cancel-btn').addEventListener('click', handleCancel);

        overlay.querySelector('.cropper-skip-btn').addEventListener('click', () => {
          cleanup();
          resolve(file);
        });

        overlay.querySelector('.cropper-confirm-btn').addEventListener('click', () => {
          const sx = Math.max(0, Math.round(crop.x));
          const sy = Math.max(0, Math.round(crop.y));
          const sw = Math.max(1, Math.min(natW - sx, Math.round(crop.w)));
          const sh = Math.max(1, Math.min(natH - sy, Math.round(crop.h)));

          const outCanvas = document.createElement('canvas');
          outCanvas.width = sw;
          outCanvas.height = sh;
          const outCtx = outCanvas.getContext('2d');
          if (!outCtx) {
            cleanup();
            return resolve(file);
          }
          outCtx.imageSmoothingEnabled = true;
          outCtx.imageSmoothingQuality = 'high';
          outCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

          const isAlphaType = file.type === 'image/png' || file.type === 'image/webp';
          const outMime = isAlphaType ? 'image/png' : 'image/jpeg';
          const outExt = isAlphaType ? '.png' : '.jpg';

          outCanvas.toBlob(
            (blob) => {
              cleanup();
              if (!blob) return resolve(file);
              const base = (file.name || 'cropped').replace(/\.[^.]+$/, '');
              const croppedFile = new File([blob], `${base}${outExt}`, { type: outMime });
              resolve(croppedFile);
            },
            outMime,
            0.94
          );
        });

        computeLayout();
        initCropBox(activeAspect);
        render();
      };

      img.src = objectUrl;
    });
  }

  global.ImageCropper = { open };
})(window);
