/* =========================================================
   西交大足协官网 - 极简高级版 Canvas 赛果战报图 / 赛事预告海报生成器
   （纯客户端 Canvas 合成，长姓名自动换行完整展示，零外部依赖，兼容严格 CSP）
   ========================================================= */
(function (global) {
  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (/^https?:\/\//i.test(src) && !src.startsWith(global.location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      const timer = setTimeout(() => resolve(null), 5000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawClippedImage(ctx, img, x, y, w, h, mode = 'contain') {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = mode === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
    const sw = iw * scale;
    const sh = ih * scale;
    ctx.drawImage(img, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
  }

  // 自动换行拆行（永不截断人名或队名）
  function wrapTextLines(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const lines = [];
    let current = '';
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\n') {
        if (current) lines.push(current);
        current = '';
        continue;
      }
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current.length > 0) {
        lines.push(current.trimEnd());
        current = ch === ' ' ? '' : ch;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current.trimEnd());
    return lines;
  }

  function drawCrestBadge(ctx, img, cx, cy, radius, fallbackText = '队') {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 14, 34, 0.34)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.stroke();
    ctx.clip();
    if (img) {
      const pad = Math.round(radius * 0.16);
      drawClippedImage(ctx, img, cx - radius + pad, cy - radius + pad, (radius - pad) * 2, (radius - pad) * 2, 'contain');
    } else {
      ctx.fillStyle = '#004e97';
      ctx.font = 'bold 46px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(fallbackText || '队').slice(0, 1), cx, cy);
    }
    ctx.restore();
  }

  function showPosterModal(canvas, filename, titleText) {
    const existing = document.querySelector('.poster-modal-overlay');
    if (existing) existing.remove();

    const dataUrl = canvas.toDataURL('image/png');
    const overlay = document.createElement('div');
    overlay.className = 'poster-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="poster-modal-dialog">
        <div class="poster-modal-head">
          <h3 class="poster-modal-title"></h3>
          <button type="button" class="poster-modal-close" aria-label="关闭">&times;</button>
        </div>
        <div class="poster-modal-body">
          <img class="poster-modal-img" alt="海报预览">
        </div>
        <div class="poster-modal-foot">
          <span style="font-size:12.5px;color:var(--text-muted);">手机端可长按图片或点击下载保存分享</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm poster-cancel-btn">关闭</button>
            <a class="btn btn-primary btn-sm poster-download-link">下载高清 PNG</a>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('.poster-modal-title').textContent = titleText || '图片预览';
    overlay.querySelector('.poster-modal-img').src = dataUrl;
    const dlLink = overlay.querySelector('.poster-download-link');
    dlLink.href = dataUrl;
    dlLink.download = filename;

    const closeFn = () => overlay.remove();
    overlay.querySelector('.poster-modal-close').addEventListener('click', closeFn);
    overlay.querySelector('.poster-cancel-btn').addEventListener('click', closeFn);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeFn();
    });
  }

  function getDefaultSiteLogoUrl() {
    const logo = document.querySelector('#siteLogo, #adminSidebarLogo');
    return (logo && logo.getAttribute('src')) || '/assets/logo-default.svg';
  }

  /* ==================== 极简高颜值比赛赛果战报图 / 赛事预告海报 ==================== */
  async function openMatchPoster(matchData, customLogoUrl) {
    if (!matchData) return;
    const isCompleted = matchData.status === 'completed';
    const W = 1080;

    // 预测量文本换行行数，动态调整高度，确保过长队名与全部进球球员姓名完整展示
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');

    const homeName = matchData.home_team_name || '主队';
    const awayName = matchData.away_team_name || '客队';
    mctx.font = '700 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    const homeNameLines = wrapTextLines(mctx, homeName, 310);
    const awayNameLines = wrapTextLines(mctx, awayName, 310);
    const maxNameLines = Math.max(homeNameLines.length, awayNameLines.length, 1);

    const events = Array.isArray(matchData.events) ? matchData.events : [];
    const goalTypes = new Set(['goal', 'penalty_goal', 'own_goal']);
    const homeGoals = [];
    const awayGoals = [];

    const GOAL_FONT = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    const GOAL_LINE_H = 34;
    const GOAL_ITEM_GAP = 14;
    const GOAL_COL_W = 415;

    mctx.font = GOAL_FONT;
    for (const ev of events) {
      if (!goalTypes.has(ev.event_type)) continue;
      const isHomeCredit =
        (ev.event_type === 'own_goal' && Number(ev.team_id) === Number(matchData.away_team_id)) ||
        (ev.event_type !== 'own_goal' && Number(ev.team_id) === Number(matchData.home_team_id));
      const minLabel = ev.minute_label || `${ev.minute || 0}'`;
      const numStr = ev.player_jersey ? `${ev.player_jersey} ` : '';
      const suffix = ev.event_type === 'penalty_goal' ? ' (点)' : ev.event_type === 'own_goal' ? ' (乌龙)' : '';
      const fullText = `${minLabel}  ${numStr}${ev.player_name || '球员'}${suffix}`;
      const wrapped = wrapTextLines(mctx, fullText, GOAL_COL_W);
      if (isHomeCredit) homeGoals.push(wrapped);
      else awayGoals.push(wrapped);
    }

    const calcGoalsH = (entries) => {
      if (!entries.length) return 0;
      let total = 0;
      entries.forEach((lines, idx) => {
        total += lines.length * GOAL_LINE_H;
        if (idx < entries.length - 1) total += GOAL_ITEM_GAP;
      });
      return total;
    };

    const hasPen =
      isCompleted &&
      matchData.home_penalty_score !== null &&
      matchData.home_penalty_score !== undefined &&
      matchData.away_penalty_score !== null &&
      matchData.away_penalty_score !== undefined;

    const headerTopY = 112;
    const crestCenterY = 398;
    const nameStartY = crestCenterY + 132;
    const metaY = nameStartY + (maxNameLines - 1) * 38 + 64;

    const hasGoals = isCompleted && (homeGoals.length > 0 || awayGoals.length > 0);
    const dividerY = metaY + 54;
    const goalsStartY = dividerY + 46;
    const maxGoalsH = Math.max(calcGoalsH(homeGoals), calcGoalsH(awayGoals));

    const contentBottomY = hasGoals ? goalsStartY + maxGoalsH + 66 : metaY + 96;
    const H = Math.max(960, contentBottomY + 118);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const [siteLogo, homeLogo, awayLogo] = await Promise.all([
      loadImageSafe(customLogoUrl || getDefaultSiteLogoUrl()),
      loadImageSafe(matchData.home_team_logo || '/assets/logo-default.svg'),
      loadImageSafe(matchData.away_team_logo || '/assets/logo-default.svg'),
    ]);

    // 层次感深交大蓝渐变背景 + 中央柔光
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#001e3c');
    bgGrad.addColorStop(0.45, '#004e97');
    bgGrad.addColorStop(1, '#051f3e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, crestCenterY, 30, W / 2, crestCenterY, 460);
    glow.addColorStop(0, 'rgba(96, 165, 250, 0.22)');
    glow.addColorStop(1, 'rgba(0, 78, 151, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 极淡几何球场底纹（不喧宾夺主）
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, crestCenterY, 270, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(72, crestCenterY);
    ctx.lineTo(W - 72, crestCenterY);
    ctx.stroke();
    ctx.restore();

    // 顶部细金边
    ctx.fillStyle = '#e5c46a';
    ctx.fillRect(0, 0, W, 6);

    // 顶部赛事标题与轮次（精简留白）
    const archiveLine = [matchData.academic_year, matchData.archive_title].filter(Boolean).join(' · ') || '校园足球赛事';
    const roundLine = [matchData.stage, matchData.round_name].filter(Boolean).join(' · ');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3d88b';
    ctx.font = '700 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    const archLines = wrapTextLines(ctx, archiveLine, 920).slice(0, 2);
    archLines.forEach((ln, idx) => {
      ctx.fillText(ln, W / 2, headerTopY + idx * 42);
    });

    if (roundLine) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = '600 23px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(roundLine, W / 2, headerTopY + archLines.length * 42 + 12);
    }

    // 视觉主体：主客队队徽 + 超大比分 / VS
    const homeX = 228;
    const awayX = W - 228;
    drawCrestBadge(ctx, homeLogo, homeX, crestCenterY, 92, homeName);
    drawCrestBadge(ctx, awayLogo, awayX, crestCenterY, 92, awayName);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    homeNameLines.forEach((ln, idx) => {
      ctx.fillText(ln, homeX, nameStartY + idx * 38);
    });
    awayNameLines.forEach((ln, idx) => {
      ctx.fillText(ln, awayX, nameStartY + idx * 38);
    });

    if (isCompleted) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 116px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${matchData.home_score ?? 0} - ${matchData.away_score ?? 0}`, W / 2, crestCenterY - (hasPen ? 12 : 0));

      if (hasPen) {
        roundRectPath(ctx, W / 2 - 110, crestCenterY + 62, 220, 40, 20);
        ctx.fillStyle = 'rgba(229, 196, 106, 0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(229, 196, 106, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#f8e29a';
        ctx.font = '700 22px "Microsoft YaHei", sans-serif';
        ctx.fillText(`点球 ${matchData.home_penalty_score} - ${matchData.away_penalty_score}`, W / 2, crestCenterY + 83);
      }
    } else {
      ctx.fillStyle = '#f3d88b';
      ctx.font = '900 88px "Segoe UI", sans-serif';
      ctx.fillText('VS', W / 2, crestCenterY);
    }

    // 精简时间与场地单行
    const metaText = [matchData.match_time, matchData.venue].filter(Boolean).join('  ·  ');
    if (metaText) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.font = '500 22px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(metaText, W / 2, metaY);
    }

    // 极简透明分栏进球记录（仅在完赛且有进球时绘制，长姓名自动多行完整显示）
    if (hasGoals) {
      const lineGrad = ctx.createLinearGradient(88, 0, W - 88, 0);
      lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(88, dividerY);
      ctx.lineTo(W - 88, dividerY);
      ctx.stroke();

      // 中央极细竖线
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, goalsStartY - 8);
      ctx.lineTo(W / 2, goalsStartY + maxGoalsH + 4);
      ctx.stroke();

      ctx.font = GOAL_FONT;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.textBaseline = 'top';

      // 主队进球（靠中线右对齐，视觉对称高级）
      ctx.textAlign = 'right';
      let hy = goalsStartY;
      homeGoals.forEach((lines) => {
        lines.forEach((ln) => {
          ctx.fillText(ln, W / 2 - 36, hy);
          hy += GOAL_LINE_H;
        });
        hy += GOAL_ITEM_GAP;
      });

      // 客队进球（靠中线左对齐）
      ctx.textAlign = 'left';
      let ay = goalsStartY;
      awayGoals.forEach((lines) => {
        lines.forEach((ln) => {
          ctx.fillText(ln, W / 2 + 36, ay);
          ay += GOAL_LINE_H;
        });
        ay += GOAL_ITEM_GAP;
      });
    }

    // 底部低调精致品牌水印
    const footY = H - 56;
    ctx.textBaseline = 'middle';
    if (siteLogo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2 - 142, footY, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();
      drawClippedImage(ctx, siteLogo, W / 2 - 157, footY - 15, 30, 30, 'contain');
      ctx.restore();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = '600 20px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('西安交通大学学生足球协会', W / 2 - 114, footY);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.font = '600 20px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('西安交通大学学生足球协会', W / 2, footY);
    }

    const safeName = `${homeName}vs${awayName}`.replace(/[\\/:*?"<>|]+/g, '_');
    showPosterModal(
      canvas,
      `${safeName}-${isCompleted ? '战报' : '预告'}.png`,
      isCompleted ? '赛果战报图' : '赛事预告海报'
    );
  }

  global.PosterGenerator = {
    openMatchPoster,
  };
})(window);
