/* =========================================================
   西交大足协官网 - Canvas 赛果战报图 & 球员生涯荣誉卡生成器
   （纯客户端 Canvas 合成，零外部依赖，兼容严格 CSP）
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
    if (mode === 'cover') {
      const scale = Math.max(w / iw, h / ih);
      const sw = iw * scale;
      const sh = ih * scale;
      ctx.drawImage(img, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
    } else {
      const scale = Math.min(w / iw, h / ih);
      const sw = iw * scale;
      const sh = ih * scale;
      ctx.drawImage(img, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
    }
  }

  function truncateText(ctx, text, maxWidth) {
    const s = String(text || '');
    if (ctx.measureText(s).width <= maxWidth) return s;
    let out = s;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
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

  /* ==================== 1. 生成比赛赛果战报图 / 赛前海报 ==================== */
  async function openMatchPoster(matchData, customLogoUrl) {
    if (!matchData) return;
    const isCompleted = matchData.status === 'completed';
    const W = 1080;
    const H = 1440;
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

    // 装饰几何光晕与球场中圈线
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W / 2, 560, 290, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.lineTo(W, 560);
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

    // 赛事标签胶囊
    const archiveLine = [matchData.academic_year, matchData.archive_title].filter(Boolean).join(' · ') || '校园足球赛事';
    const roundLine = [matchData.stage, matchData.round_name, matchData.match_no ? `第 ${matchData.match_no} 场` : ''].filter(Boolean).join(' · ');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8e29a';
    ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(truncateText(ctx, archiveLine, 940), W / 2, 224);

    if (roundLine) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = '600 25px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(truncateText(ctx, roundLine, 920), W / 2, 272);
    }

    // 中央主比分卡片
    ctx.save();
    roundRectPath(ctx, 64, 326, W - 128, 396, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.stroke();
    ctx.restore();

    // 主客队队徽与队名
    drawCircleBadgeImage(ctx, homeLogo, 240, 480, 92, matchData.home_team_name);
    drawCircleBadgeImage(ctx, awayLogo, W - 240, 480, 92, matchData.away_team_name);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, matchData.home_team_name || '主队', 300), 240, 622);
    ctx.fillText(truncateText(ctx, matchData.away_team_name || '客队', 300), W - 240, 622);

    // 比分或 VS
    if (isCompleted) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 112px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${matchData.home_score ?? 0} : ${matchData.away_score ?? 0}`, W / 2, 492);

      const hasPen =
        matchData.home_penalty_score !== null &&
        matchData.home_penalty_score !== undefined &&
        matchData.away_penalty_score !== null &&
        matchData.away_penalty_score !== undefined;

      if (hasPen) {
        roundRectPath(ctx, W / 2 - 135, 568, 270, 44, 22);
        ctx.fillStyle = 'rgba(243, 211, 122, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#f3d37a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
        ctx.fillText(`点球大战 ${matchData.home_penalty_score} : ${matchData.away_penalty_score}`, W / 2, 591);
      } else {
        roundRectPath(ctx, W / 2 - 74, 568, 148, 38, 19);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
        ctx.fill();
        ctx.fillStyle = '#bbf7d0';
        ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
        ctx.fillText('FULL TIME', W / 2, 588);
      }
    } else {
      ctx.fillStyle = '#f8e29a';
      ctx.font = '900 84px "Segoe UI", sans-serif';
      ctx.fillText('VS', W / 2, 488);
      roundRectPath(ctx, W / 2 - 86, 568, 172, 40, 20);
      ctx.fillStyle = 'rgba(243, 211, 122, 0.24)';
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
      ctx.fillText('即将开赛', W / 2, 589);
    }

    // 比赛时间、场地、裁判组信息
    const metaParts = [matchData.match_time, matchData.venue].filter(Boolean);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 23px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(truncateText(ctx, metaParts.join('  |  ') || '时间场地待定', 920), W / 2, 684);

    // 下方进球榜单 / 赛况焦点卡片
    ctx.save();
    roundRectPath(ctx, 64, 760, W - 128, 520, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
    ctx.restore();

    const events = Array.isArray(matchData.events) ? matchData.events : [];
    const goalTypes = new Set(['goal', 'penalty_goal', 'own_goal']);
    const homeGoals = [];
    const awayGoals = [];
    for (const ev of events) {
      if (!goalTypes.has(ev.event_type)) continue;
      const isHomeCredit =
        (ev.event_type === 'own_goal' && Number(ev.team_id) === Number(matchData.away_team_id)) ||
        (ev.event_type !== 'own_goal' && Number(ev.team_id) === Number(matchData.home_team_id));
      const suffix = ev.event_type === 'penalty_goal' ? ' (点)' : ev.event_type === 'own_goal' ? ' (乌龙)' : '';
      const numStr = ev.player_jersey ? `${ev.player_jersey} ` : '';
      const line = `${ev.minute_label || `${ev.minute}'`}  ${numStr}${ev.player_name || '球员'}${suffix}`;
      if (isHomeCredit) homeGoals.push(line);
      else awayGoals.push(line);
    }

    ctx.fillStyle = '#004e97';
    ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isCompleted ? '本场进球记录' : '比赛信息概览', W / 2, 814);

    // 分割线
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(104, 846);
    ctx.lineTo(W - 104, 846);
    ctx.stroke();

    if (isCompleted) {
      if (!homeGoals.length && !awayGoals.length) {
        ctx.fillStyle = '#64748b';
        ctx.font = '600 26px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('本场比赛暂无详细进球时间记录', W / 2, 1020);
      } else {
        // 中轴虚线
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(W / 2, 870);
        ctx.lineTo(W / 2, 1210);
        ctx.stroke();
        ctx.restore();

        ctx.font = 'bold 25px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'right';
        homeGoals.slice(0, 8).forEach((line, idx) => {
          ctx.fillText(truncateText(ctx, line, 400), W / 2 - 36, 902 + idx * 42);
        });
        ctx.textAlign = 'left';
        awayGoals.slice(0, 8).forEach((line, idx) => {
          ctx.fillText(truncateText(ctx, line, 400), W / 2 + 36, 902 + idx * 42);
        });
      }
    } else {
      const infoLines = [
        `对阵双方：${matchData.home_team_name} vs ${matchData.away_team_name}`,
        matchData.match_time ? `开球时间：${matchData.match_time}` : '',
        matchData.venue ? `比赛场地：${matchData.venue}` : '',
        matchData.referee_name ? `主裁判：${matchData.referee_name}` : '',
        matchData.notes ? `赛事备注：${matchData.notes}` : '',
      ].filter(Boolean);
      ctx.fillStyle = '#1e293b';
      ctx.font = '600 27px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      infoLines.forEach((ln, idx) => {
        ctx.fillText(truncateText(ctx, ln, 840), W / 2, 924 + idx * 58);
      });
    }

    if (matchData.referee_name && isCompleted) {
      const refText = [
        `主裁：${matchData.referee_name}`,
        matchData.assistant_referee_1_name || matchData.assistant_referee_2_name
          ? `助理：${[matchData.assistant_referee_1_name, matchData.assistant_referee_2_name].filter(Boolean).join(' / ')}`
          : '',
      ]
        .filter(Boolean)
        .join('  ·  ');
      ctx.fillStyle = '#64748b';
      ctx.font = '600 21px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(truncateText(ctx, refText, 860), W / 2, 1246);
    }

    // 底部官方落款
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('西安交通大学学生足球协会官方网站 · xjtufa.org', W / 2, 1362);
    ctx.fillStyle = 'rgba(248, 226, 154, 0.72)';
    ctx.font = '500 19px "Segoe UI", sans-serif';
    ctx.fillText('XJTU STUDENT FOOTBALL ASSOCIATION OFFICIAL MATCH REPORT', W / 2, 1398);

    const safeFile = `战报_${matchData.home_team_name || '主队'}_vs_${matchData.away_team_name || '客队'}.png`.replace(/[\\/:*?"<>|]/g, '_');
    showPosterModal(canvas, safeFile, isCompleted ? '赛果战报图预览' : '赛事预告海报预览');
  }

  /* ==================== 2. 生成球员生涯荣誉卡 ==================== */
  async function openPlayerCardPoster(playerData, customLogoUrl) {
    if (!playerData) return;
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const st = playerData.stats || {};
    const teamLogoSrc =
      (playerData.college_team && playerData.college_team.logo_url) ||
      (playerData.hometown_team && playerData.hometown_team.logo_url) ||
      '';

    const [siteLogo, photoImg, teamLogo] = await Promise.all([
      loadImageSafe(customLogoUrl || getDefaultSiteLogoUrl()),
      loadImageSafe(playerData.photo_url || '/assets/player-default.svg'),
      loadImageSafe(teamLogoSrc),
    ]);

    // 皇家交大蓝 + 荣誉金卡面渐变
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#071d3b');
    bgGrad.addColorStop(0.45, '#004e97');
    bgGrad.addColorStop(1, '#0b2242');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 外框金边
    ctx.save();
    roundRectPath(ctx, 36, 36, W - 72, H - 72, 34);
    ctx.strokeStyle = 'rgba(243, 211, 122, 0.65)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // 顶栏标识
    if (siteLogo) {
      drawCircleBadgeImage(ctx, siteLogo, 118, 114, 36, '足');
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('西交大足协 · 球员生涯档案', 172, 102);
    ctx.fillStyle = '#f8e29a';
    ctx.font = 'bold 19px "Segoe UI", sans-serif';
    ctx.fillText('XJTUFA OFFICIAL PLAYER CAREER CARD', 172, 134);

    if (teamLogo) {
      drawCircleBadgeImage(ctx, teamLogo, W - 118, 114, 40, '队');
    }

    // 球员圆形头像（居中 + 金环）
    const photoCx = W / 2;
    const photoCy = 340;
    const photoR = 136;
    ctx.save();
    ctx.beginPath();
    ctx.arc(photoCx, photoCy, photoR + 8, 0, Math.PI * 2);
    const ringGrad = ctx.createLinearGradient(photoCx - photoR, photoCy - photoR, photoCx + photoR, photoCy + photoR);
    ringGrad.addColorStop(0, '#fde047');
    ringGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = ringGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(photoCx, photoCy, photoR, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.clip();
    if (photoImg) {
      drawClippedImage(ctx, photoImg, photoCx - photoR, photoCy - photoR, photoR * 2, photoR * 2, 'cover');
    }
    ctx.restore();

    // 球衣号码胶囊 + 姓名 + 特长生标记
    const nameStr = `${playerData.jersey_number ? `${playerData.jersey_number}  ` : ''}${playerData.name || '球员'}${playerData.is_special_athlete ? '  [T]' : ''}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, nameStr, 860), W / 2, 540);

    const teamNames = [];
    if (playerData.college_team && playerData.college_team.name) teamNames.push(playerData.college_team.name);
    const hts = Array.isArray(playerData.hometown_teams) ? playerData.hometown_teams : [];
    hts.forEach((ht) => { if (ht && ht.name) teamNames.push(ht.name); });
    const subLine = [playerData.career_status || '现役', teamNames.join(' · '), playerData.class_name].filter(Boolean).join('  |  ');

    ctx.fillStyle = '#f8e29a';
    ctx.font = '600 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(truncateText(ctx, subLine, 880), W / 2, 598);

    // 4 格核心数据
    const statItems = [
      { label: '出场 / 首发', val: `${st.appearances || 0} / ${st.starts || 0}`, accent: '#38bdf8' },
      { label: '生涯进球', val: `${st.goals || 0}`, accent: '#4ade80' },
      { label: '生涯助攻', val: `${st.assists || 0}`, accent: '#a78bfa' },
      { label: '荣誉数量', val: `${st.honors_count || 0}`, accent: '#fbbf24' },
    ];
    const cardW = 216;
    const cardH = 148;
    const gap = 20;
    const startX = (W - (cardW * 4 + gap * 3)) / 2;
    const statY = 656;
    statItems.forEach((item, idx) => {
      const x = startX + idx * (cardW + gap);
      ctx.save();
      roundRectPath(ctx, x, statY, cardW, cardH, 20);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = item.accent;
      ctx.fillRect(x + 48, statY, cardW - 96, 5);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(item.val, x + cardW / 2, statY + 62);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = '600 22px "Microsoft YaHei", sans-serif';
      ctx.fillText(item.label, x + cardW / 2, statY + 114);
    });

    // 荣誉展示面板
    ctx.save();
    roundRectPath(ctx, 76, 844, W - 152, 366, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#004e97';
    ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('生涯荣誉墙', W / 2, 896);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(116, 926);
    ctx.lineTo(W - 116, 926);
    ctx.stroke();

    const allHonors = [
      ...(Array.isArray(playerData.auto_honors_list) ? playerData.auto_honors_list : []),
      ...(Array.isArray(playerData.honors_list) ? playerData.honors_list : []),
    ];

    if (!allHonors.length) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 26px "Microsoft YaHei", sans-serif';
      ctx.fillText('绿茵征程正当时 · 期待更多精彩荣誉', W / 2, 1068);
    } else {
      const shown = allHonors.slice(0, 6);
      shown.forEach((h, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = 112 + col * 440;
        const by = 954 + row * 78;
        const bw = 416;
        const bh = 60;
        ctx.save();
        roundRectPath(ctx, bx, by, bw, bh, 14);
        const isPersonal = h.kind === 'personal' || /(金靴|FMVP|MVP|最佳)/i.test(h.title || '');
        ctx.fillStyle = isPersonal ? '#eff6ff' : '#fffbeb';
        ctx.fill();
        ctx.strokeStyle = isPersonal ? '#93c5fd' : '#fcd34d';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = isPersonal ? '#1e40af' : '#92400e';
        ctx.font = 'bold 22px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        const label = `${h.year ? `${h.year} ` : ''}${h.title || ''}`;
        ctx.fillText(truncateText(ctx, label, bw - 28), bx + bw / 2, by + bh / 2 + 1);
      });
    }

    // 底部官方落款
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '600 23px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('西安交通大学学生足球协会官方网站 · xjtufa.org', W / 2, 1266);

    const safeFile = `球员生涯卡_${playerData.name || '球员'}.png`.replace(/[\\/:*?"<>|]/g, '_');
    showPosterModal(canvas, safeFile, '球员生涯荣誉卡预览');
  }

  global.PosterGenerator = {
    openMatchPoster,
    openPlayerCardPoster,
  };
})(window);
