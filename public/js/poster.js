/* =========================================================
   西交大足协官网 - Canvas 赛果战报图 / 赛事预告海报生成器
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

  function drawCircleBadgeImage(ctx, img, cx, cy, radius, fallbackText = '队') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(243, 211, 122, 0.9)';
    ctx.stroke();
    ctx.clip();
    if (img) {
      drawClippedImage(ctx, img, cx - radius + 14, cy - radius + 14, (radius - 14) * 2, (radius - 14) * 2, 'contain');
    } else {
      ctx.fillStyle = '#004e97';
      ctx.font = 'bold 48px "Microsoft YaHei", "PingFang SC", sans-serif';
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
          <button type="button" class="poster-modal-close" id="posterModalCloseBtn" aria-label="关闭">&times;</button>
        </div>
        <div class="poster-modal-body">
          <img class="poster-modal-img" id="posterPreviewImg" alt="海报预览">
        </div>
        <div class="poster-modal-foot">
          <span style="font-size:12.5px;color:var(--text-muted);">手机端可长按图片或点击下载保存分享</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="posterModalCancelBtn">关闭</button>
            <a class="btn btn-primary btn-sm" id="posterDownloadLink">下载高清 PNG</a>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('.poster-modal-title').textContent = titleText || '图片预览';
    const imgEl = overlay.querySelector('#posterPreviewImg');
    imgEl.src = dataUrl;
    const dlLink = overlay.querySelector('#posterDownloadLink');
    dlLink.href = dataUrl;
    dlLink.download = filename;

    const closeFn = () => overlay.remove();
    overlay.querySelector('#posterModalCloseBtn').addEventListener('click', closeFn);
    overlay.querySelector('#posterModalCancelBtn').addEventListener('click', closeFn);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeFn();
    });
  }

  function getDefaultSiteLogoUrl() {
    const logo = document.querySelector('#siteLogo, #adminSidebarLogo');
    return (logo && logo.getAttribute('src')) || '/assets/logo-default.svg';
  }

  /* ==================== 生成比赛赛果战报图 / 赛事预告海报 ==================== */
  async function openMatchPoster(matchData, customLogoUrl) {
    if (!matchData) return;
    const isCompleted = matchData.status === 'completed';
    const W = 1080;

    // 预测量文本换行行数，动态扩展画布高度，确保所有队名与长姓名进球者完整显示不截断
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');

    const homeName = matchData.home_team_name || '主队';
    const awayName = matchData.away_team_name || '客队';
    mctx.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
    const homeNameLines = wrapTextLines(mctx, homeName, 310);
    const awayNameLines = wrapTextLines(mctx, awayName, 310);
    const teamNameExtraH = Math.max(0, Math.max(homeNameLines.length, awayNameLines.length) - 1) * 38;

    const events = Array.isArray(matchData.events) ? matchData.events : [];
    const goalTypes = new Set(['goal', 'penalty_goal', 'own_goal']);
    const homeGoalEntries = [];
    const awayGoalEntries = [];

    const GOAL_FONT = 'bold 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    const GOAL_LINE_H = 34;
    const GOAL_ITEM_GAP = 14;
    const GOAL_COL_W = 408;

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
      if (isHomeCredit) homeGoalEntries.push(wrapped);
      else awayGoalEntries.push(wrapped);
    }

    const calcColHeight = (entries) => {
      if (!entries.length) return 0;
      let h = 0;
      entries.forEach((lines, idx) => {
        h += lines.length * GOAL_LINE_H;
        if (idx < entries.length - 1) h += GOAL_ITEM_GAP;
      });
      return h;
    };

    const scoreCardY = 326;
    const scoreCardH = 396 + teamNameExtraH;
    const goalsCardY = scoreCardY + scoreCardH + 34;
    const maxGoalsColH = Math.max(calcColHeight(homeGoalEntries), calcColHeight(awayGoalEntries));
    const goalsCardH = isCompleted ? Math.max(400, 128 + maxGoalsColH + 46) : 420;
    const H = Math.max(1440, goalsCardY + goalsCardH + 150);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const [siteLogo, homeLogo, awayLogo] = await Promise.all([
      loadImageSafe(customLogoUrl || getDefaultSiteLogoUrl()),
      loadImageSafe(matchData.home_team_logo || '/assets/logo-default.svg'),
      loadImageSafe(matchData.away_team_logo || '/assets/logo-default.svg'),
    ]);

    // 深交大蓝渐变背景
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#002c57');
    bgGrad.addColorStop(0.5, '#004e97');
    bgGrad.addColorStop(1, '#08203c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 装饰球场中圈线
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, scoreCardY + 210, 290, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, scoreCardY + 210);
    ctx.lineTo(W, scoreCardY + 210);
    ctx.stroke();
    ctx.restore();

    // 顶部金色细线
    ctx.fillStyle = '#f3d37a';
    ctx.fillRect(0, 0, W, 10);

    // 顶部协会品牌栏
    if (siteLogo) {
      drawCircleBadgeImage(ctx, siteLogo, 110, 96, 40, '足');
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('西安交通大学学生足球协会', 170, 82);
    ctx.fillStyle = 'rgba(248, 226, 154, 0.92)';
    ctx.font = 'bold 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(isCompleted ? 'OFFICIAL MATCH RESULT · 赛事战报' : 'MATCHDAY PREVIEW · 赛事预告', 170, 120);

    // 赛事名称与轮次（自动换行不截断）
    const archiveLine = [matchData.academic_year, matchData.archive_title].filter(Boolean).join(' · ') || '校园足球赛事';
    const roundLine = [matchData.stage, matchData.round_name, matchData.match_no ? `第 ${matchData.match_no} 场` : ''].filter(Boolean).join(' · ');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8e29a';
    ctx.font = 'bold 33px "Microsoft YaHei", "PingFang SC", sans-serif';
    const archLines = wrapTextLines(ctx, archiveLine, 940).slice(0, 2);
    archLines.forEach((ln, idx) => {
      ctx.fillText(ln, W / 2, (archLines.length > 1 ? 204 : 222) + idx * 40);
    });

    if (roundLine) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(roundLine, W / 2, 286);
    }

    // 中央主比分卡片
    ctx.save();
    roundRectPath(ctx, 64, scoreCardY, W - 128, scoreCardH, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();
    ctx.restore();

    // 主客队队徽与完整换行队名
    drawCircleBadgeImage(ctx, homeLogo, 240, scoreCardY + 150, 90, homeName);
    drawCircleBadgeImage(ctx, awayLogo, W - 240, scoreCardY + 150, 90, awayName);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 31px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    homeNameLines.forEach((ln, idx) => {
      ctx.fillText(ln, 240, scoreCardY + 286 + idx * 38);
    });
    awayNameLines.forEach((ln, idx) => {
      ctx.fillText(ln, W - 240, scoreCardY + 286 + idx * 38);
    });

    // 比分或 VS
    if (isCompleted) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 110px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${matchData.home_score ?? 0} : ${matchData.away_score ?? 0}`, W / 2, scoreCardY + 162);

      const hasPen =
        matchData.home_penalty_score !== null &&
        matchData.home_penalty_score !== undefined &&
        matchData.away_penalty_score !== null &&
        matchData.away_penalty_score !== undefined;

      if (hasPen) {
        roundRectPath(ctx, W / 2 - 135, scoreCardY + 236, 270, 44, 22);
        ctx.fillStyle = 'rgba(243, 211, 122, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#f3d37a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
        ctx.fillText(`点球大战 ${matchData.home_penalty_score} : ${matchData.away_penalty_score}`, W / 2, scoreCardY + 259);
      } else {
        roundRectPath(ctx, W / 2 - 74, scoreCardY + 236, 148, 38, 19);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
        ctx.fill();
        ctx.fillStyle = '#bbf7d0';
        ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
        ctx.fillText('FULL TIME', W / 2, scoreCardY + 256);
      }
    } else {
      ctx.fillStyle = '#f8e29a';
      ctx.font = '900 84px "Segoe UI", sans-serif';
      ctx.fillText('VS', W / 2, scoreCardY + 158);
      roundRectPath(ctx, W / 2 - 86, scoreCardY + 236, 172, 40, 20);
      ctx.fillStyle = 'rgba(243, 211, 122, 0.24)';
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
      ctx.fillText('即将开赛', W / 2, scoreCardY + 257);
    }

    // 比赛时间、场地
    const metaParts = [matchData.match_time, matchData.venue].filter(Boolean);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(metaParts.join('  |  ') || '时间场地待定', W / 2, scoreCardY + scoreCardH - 36);

    // 下方进球榜单 / 比赛信息卡片（高度自适应，过长姓名自动换行完整展示）
    ctx.save();
    roundRectPath(ctx, 64, goalsCardY, W - 128, goalsCardH, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#004e97';
    ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isCompleted ? '本场进球记录' : '比赛信息概览', W / 2, goalsCardY + 52);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(104, goalsCardY + 84);
    ctx.lineTo(W - 104, goalsCardY + 84);
    ctx.stroke();

    if (isCompleted) {
      if (!homeGoalEntries.length && !awayGoalEntries.length) {
        ctx.fillStyle = '#64748b';
        ctx.font = '600 26px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('本场比赛暂无详细进球时间记录', W / 2, goalsCardY + goalsCardH / 2 + 24);
      } else {
        const listStartY = goalsCardY + 124;
        const dividerEndY = Math.max(listStartY + 160, listStartY + maxGoalsColH - 8);
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(W / 2, listStartY - 14);
        ctx.lineTo(W / 2, dividerEndY);
        ctx.stroke();
        ctx.restore();

        ctx.font = GOAL_FONT;
        ctx.fillStyle = '#0f172a';

        // 左侧主队进球（右对齐，自动多行完整显示人名）
        ctx.textAlign = 'right';
        let hy = listStartY;
        homeGoalEntries.forEach((lines) => {
          lines.forEach((ln) => {
            ctx.fillText(ln, W / 2 - 32, hy);
            hy += GOAL_LINE_H;
          });
          hy += GOAL_ITEM_GAP;
        });

        // 右侧客队进球（左对齐，自动多行完整显示人名）
        ctx.textAlign = 'left';
        let ay = listStartY;
        awayGoalEntries.forEach((lines) => {
          lines.forEach((ln) => {
            ctx.fillText(ln, W / 2 + 32, ay);
            ay += GOAL_LINE_H;
          });
          ay += GOAL_ITEM_GAP;
        });
      }
    } else {
      const infoItems = [
        `对阵双方：${homeName} vs ${awayName}`,
        matchData.match_time ? `开球时间：${matchData.match_time}` : '',
        matchData.venue ? `比赛场地：${matchData.venue}` : '',
        matchData.notes ? `赛事备注：${matchData.notes}` : '',
      ].filter(Boolean);
      ctx.fillStyle = '#1e293b';
      ctx.font = '600 26px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      let iy = goalsCardY + 144;
      infoItems.forEach((txt) => {
        wrapTextLines(ctx, txt, 860).forEach((ln) => {
          ctx.fillText(ln, W / 2, iy);
          iy += 42;
        });
        iy += 14;
      });
    }

    // 底部官方落款
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('西安交通大学学生足球协会官方网站 · xjtufa.org', W / 2, H - 82);
    ctx.fillStyle = 'rgba(248, 226, 154, 0.72)';
    ctx.font = '500 19px "Segoe UI", sans-serif';
    ctx.fillText('XJTU STUDENT FOOTBALL ASSOCIATION OFFICIAL MATCH REPORT', W / 2, H - 46);

    const safeFile = `战报_${homeName}_vs_${awayName}.png`.replace(/[\\/:*?"<>|]/g, '_');
    showPosterModal(canvas, safeFile, isCompleted ? '赛果战报图预览' : '赛事预告海报预览');
  }

  global.PosterGenerator = {
    openMatchPoster,
  };
})(window);
