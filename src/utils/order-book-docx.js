const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const config = require('../config');

const PUBLIC_ROOT = path.resolve(__dirname, '../../public');
const EMU_PER_PX = 9525;

function xmlEscape(val) {
  return String(val === null || val === undefined ? '' : val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveLocalImagePath(urlPath) {
  const raw = String(urlPath || '').trim();
  if (!raw || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:')) {
    return null;
  }
  const cleanUrl = raw.split('?')[0].split('#')[0];
  let abs = null;
  if (cleanUrl.startsWith('/uploads/')) {
    const rel = cleanUrl.slice('/uploads/'.length);
    const root = path.resolve(config.UPLOAD_DIR);
    const candidate = path.resolve(root, rel);
    if (candidate.startsWith(root + path.sep)) abs = candidate;
  } else if (cleanUrl.startsWith('/assets/')) {
    const rel = cleanUrl.slice('/'.length);
    const candidate = path.resolve(PUBLIC_ROOT, rel);
    if (candidate.startsWith(PUBLIC_ROOT + path.sep)) abs = candidate;
  }
  if (!abs || !fs.existsSync(abs)) return null;
  return abs;
}

function detectImageTypeAndSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;

  // PNG
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { ext: 'png', width, height };
  }

  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    if (width > 0 && height > 0) return { ext: 'gif', width, height };
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < buf.length && buf[offset] === 0xff) offset += 1;
      if (offset >= buf.length) break;
      const marker = buf[offset];
      offset += 1;
      if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.length) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < buf.length) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        if (width > 0 && height > 0) return { ext: 'jpg', width, height };
      }
      offset += segLen;
    }
    return { ext: 'jpg', width: 200, height: 240 };
  }

  return null;
}

function createImageRegistry() {
  const pathToMeta = new Map();
  const entries = [];
  let nextRelNum = 2; // rId1 reserved for styles.xml
  let nextDrawingId = 1;

  function register(urlPath) {
    const abs = resolveLocalImagePath(urlPath);
    if (!abs) return null;
    if (pathToMeta.has(abs)) return pathToMeta.get(abs);

    try {
      const buf = fs.readFileSync(abs);
      const info = detectImageTypeAndSize(buf);
      if (!info) return null; // 跳过 SVG / 非兼容位图，避免 Word 报错
      const rId = `rId${nextRelNum++}`;
      const mediaName = `img_${entries.length + 1}.${info.ext}`;
      const meta = {
        rId,
        mediaName,
        ext: info.ext,
        width: info.width,
        height: info.height,
        buffer: buf,
      };
      pathToMeta.set(abs, meta);
      entries.push(meta);
      return meta;
    } catch (_) {
      return null;
    }
  }

  function makeDrawingXml(meta, maxWidthPx, maxHeightPx) {
    if (!meta) return '';
    const scale = Math.min(maxWidthPx / meta.width, maxHeightPx / meta.height, 1);
    const wPx = Math.max(16, Math.round(meta.width * scale));
    const hPx = Math.max(16, Math.round(meta.height * scale));
    const cx = wPx * EMU_PER_PX;
    const cy = hPx * EMU_PER_PX;
    const did = nextDrawingId++;

    return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${did}" name="Pic ${did}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${did}" name="${xmlEscape(meta.mediaName)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${meta.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
  }

  return { register, makeDrawingXml, entries };
}

function makeRun(text, opts = {}) {
  const size = opts.size ? Math.round(opts.size * 2) : 18; // half-points (9pt = 18)
  const color = opts.color || '0F172A';
  const bold = opts.bold ? '<w:b/><w:bCs/>' : '';
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑" w:cs="微软雅黑"/>';
  return `<w:r><w:rPr>${font}${bold}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
}

function makePara(runsXml, opts = {}) {
  const align = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const before = opts.before !== undefined ? opts.before : 20;
  const after = opts.after !== undefined ? opts.after : 20;
  const line = opts.line ? ` w:line="${opts.line}" w:lineRule="auto"` : '';
  const shading = opts.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : '';
  const pBdr = opts.bottomBorder
    ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${opts.bottomBorder}"/></w:pBdr>`
    : '';
  return `<w:p><w:pPr>${align}<w:spacing w:before="${before}" w:after="${after}"${line}/>${shading}${pBdr}</w:pPr>${runsXml}</w:p>`;
}

function makeCell(contentXml, widthDxa, opts = {}) {
  const fill = opts.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : '';
  const vAlign = `<w:vAlign w:val="${opts.vAlign || 'center'}"/>`;
  const margins =
    opts.pad === 'tight'
      ? '<w:tcMar><w:top w:w="36" w:type="dxa"/><w:bottom w:w="36" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tcMar>'
      : '<w:tcMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:left w:w="95" w:type="dxa"/><w:right w:w="95" w:type="dxa"/></w:tcMar>';
  const borders = opts.noBorder
    ? '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>'
    : '';
  const gridSpan = opts.span && opts.span > 1 ? `<w:gridSpan w:val="${opts.span}"/>` : '';
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${gridSpan}${borders}${fill}${margins}${vAlign}</w:tcPr>${contentXml || '<w:p/>'}</w:tc>`;
}

function makeTable(colWidths, rowsXml, opts = {}) {
  const totalW = colWidths.reduce((s, w) => s + w, 0);
  const borderColor = opts.borderColor || 'CBD5E1';
  const bordersXml = opts.noBorders
    ? '<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>'
    : `<w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/><w:left w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/><w:right w:val="single" w:sz="6" w:space="0" w:color="${borderColor}"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/></w:tblBorders>`;
  const gridCols = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${bordersXml}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml}</w:tbl>`;
}

function makeRow(cellsXml, opts = {}) {
  const cantSplit = '<w:cantSplit/>';
  const tblHeader = opts.isHeader ? '<w:tblHeader/>' : '';
  return `<w:tr><w:trPr>${cantSplit}${tblHeader}</w:trPr>${cellsXml}</w:tr>`;
}

function buildPhotoCell(images, url, widthDxa, maxW, maxH, placeholderText = '无照片', pad = 'normal') {
  const meta = images.register(url);
  if (meta) {
    const drawing = images.makeDrawingXml(meta, maxW, maxH);
    return makeCell(makePara(`<w:r>${drawing}</w:r>`, { align: 'center', before: 10, after: 10 }), widthDxa, { pad });
  }
  return makeCell(
    makePara(makeRun(placeholderText, { size: 7.5, color: '94A3B8' }), { align: 'center', before: 10, after: 10 }),
    widthDxa,
    { fill: 'F8FAFC', pad }
  );
}

function buildTeamPageXml(archive, team, images) {
  const officials = Array.isArray(team.officials) ? team.officials : [];
  const players = Array.isArray(team.players) ? team.players : [];
  const blocks = [];

  // 顶部赛事页眉文字
  const datePart = archive.end_date && archive.end_date !== archive.event_date
    ? `${archive.event_date} 至 ${archive.end_date}`
    : (archive.event_date || '');
  blocks.push(
    makePara(
      makeRun(`西安交通大学学生足球协会  ·  ${archive.academic_year || ''}  ${archive.title || ''}  参赛秩序册${datePart ? `（${datePart}）` : ''}`, {
        size: 8.5,
        color: '64748B',
      }),
      { align: 'right', before: 0, after: 80, bottomBorder: '004E97' }
    )
  );

  // 球队横幅（左队徽 + 右队名与分组概览）
  const logoMeta = images.register(team.logo_url);
  const logoCellContent = logoMeta
    ? makePara(`<w:r>${images.makeDrawingXml(logoMeta, 54, 54)}</w:r>`, { align: 'center', before: 20, after: 20 })
    : makePara(makeRun('队徽', { size: 9, bold: true, color: '004E97' }), { align: 'center', before: 20, after: 20 });

  const metaDesc = [
    team.category || '',
    team.group_name ? `分组：${team.group_name}` : '未分组',
    `球队官员 ${officials.length} 人`,
    `参赛球员 ${players.length} 人`,
  ]
    .filter(Boolean)
    .join('   |   ');

  const teamBannerRow = makeRow(
    makeCell(logoCellContent, 1300, { fill: 'F2F7FC' }) +
      makeCell(
        makePara(makeRun(team.name || '参赛球队', { size: 17, bold: true, color: '004E97' }), { before: 20, after: 40 }) +
          makePara(makeRun(metaDesc, { size: 9.5, color: '475569' }), { before: 0, after: 20 }),
        8966,
        { fill: 'F2F7FC' }
      )
  );
  blocks.push(makeTable([1300, 8966], teamBannerRow, { borderColor: '93C5FD' }));

  // 一、比赛官员（教练 / 领队）
  blocks.push(
    makePara(makeRun(`一、比赛官员（共 ${officials.length} 人）`, { size: 11, bold: true, color: '004E97' }), {
      before: 140,
      after: 60,
    })
  );

  const offWidths = [1000, 1200, 1500, 1900, 2100, 2566]; // sum = 10266
  const offHeader = makeRow(
    makeCell(makePara(makeRun('照片', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[0], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('职务', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[1], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('姓名', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[2], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('学号', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[3], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('班级', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[4], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('联系方式', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[5], { fill: 'E6F0FA', pad: 'tight' }),
    { isHeader: true }
  );

  let offBodyRows = '';
  if (officials.length) {
    offBodyRows = officials
      .map((o) =>
        makeRow(
          buildPhotoCell(images, o.photo_url, offWidths[0], 32, 40, '无照片', 'tight') +
            makeCell(makePara(makeRun(o.role || '领队', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), offWidths[1], { pad: 'tight' }) +
            makeCell(makePara(makeRun(o.name || '', { size: 9.5, bold: true }), { align: 'center' }), offWidths[2], { pad: 'tight' }) +
            makeCell(makePara(makeRun(o.student_id || '—', { size: 8.5, color: '334155' }), { align: 'center' }), offWidths[3], { pad: 'tight' }) +
            makeCell(makePara(makeRun(o.class_name || '—', { size: 8.5, color: '334155' }), { align: 'center' }), offWidths[4], { pad: 'tight' }) +
            makeCell(makePara(makeRun(o.contact || '—', { size: 9, color: '0F172A' }), { align: 'center' }), offWidths[5], { pad: 'tight' })
        )
      )
      .join('');
  } else {
    offBodyRows = makeRow(
      makeCell(
        makePara(makeRun('暂未登记球队官员信息', { size: 9, color: '94A3B8' }), { align: 'center', before: 40, after: 40 }),
        10266,
        { span: 6, pad: 'tight' }
      )
    );
  }
  blocks.push(makeTable(offWidths, offHeader + offBodyRows));

  // 二、参赛球员名单（<=10人用单列宽表，>10人自动切换双列紧凑卡片表，确保整支球队稳稳落在一页 A4 内）
  blocks.push(
    makePara(makeRun(`二、参赛球员名单（共 ${players.length} 人）`, { size: 11, bold: true, color: '004E97' }), {
      before: 140,
      after: 60,
    })
  );

  if (!players.length) {
    const emptyWidths = [10266];
    blocks.push(
      makeTable(
        emptyWidths,
        makeRow(
          makeCell(
            makePara(makeRun('暂未录入本届赛事球员名单', { size: 9.5, color: '94A3B8' }), { align: 'center', before: 80, after: 80 }),
            10266
          )
        )
      )
    );
  } else if (players.length <= 10) {
    const pWidths = [1100, 1000, 2100, 2766, 3300]; // sum = 10266
    const pHeader = makeRow(
      makeCell(makePara(makeRun('照片', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), pWidths[0], { fill: 'E6F0FA', pad: 'tight' }) +
        makeCell(makePara(makeRun('号码', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), pWidths[1], { fill: 'E6F0FA', pad: 'tight' }) +
        makeCell(makePara(makeRun('姓名', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), pWidths[2], { fill: 'E6F0FA', pad: 'tight' }) +
        makeCell(makePara(makeRun('学号', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), pWidths[3], { fill: 'E6F0FA', pad: 'tight' }) +
        makeCell(makePara(makeRun('班级', { size: 9, bold: true, color: '004E97' }), { align: 'center' }), pWidths[4], { fill: 'E6F0FA', pad: 'tight' }),
      { isHeader: true }
    );
    const pRows = players
      .map((p) =>
        makeRow(
          buildPhotoCell(images, p.photo_url, pWidths[0], 36, 44, '无照片', 'tight') +
            makeCell(
              makePara(makeRun(p.jersey_number ? `#${p.jersey_number}` : '—', { size: 10.5, bold: true, color: '004E97' }), { align: 'center' }),
              pWidths[1],
              { pad: 'tight' }
            ) +
            makeCell(
              makePara(
                makeRun(p.player_name || '', { size: 10, bold: true }) +
                  (p.position ? makeRun(`  (${p.position})`, { size: 8.5, color: '64748B' }) : ''),
                { align: 'center' }
              ),
              pWidths[2],
              { pad: 'tight' }
            ) +
            makeCell(makePara(makeRun(p.student_id || '—', { size: 9, color: '334155' }), { align: 'center' }), pWidths[3], { pad: 'tight' }) +
            makeCell(makePara(makeRun(p.class_name || '—', { size: 9, color: '334155' }), { align: 'center' }), pWidths[4], { pad: 'tight' })
        )
      )
      .join('');
    blocks.push(makeTable(pWidths, pHeader + pRows));
  } else {
    // 超过 10 名球员：左右双栏排布（每行 2 名球员），可容纳 26~28 名球员完整落在一页 A4 内
    const pairWidths = [860, 720, 3500, 106, 860, 720, 3500]; // sum = 10266
    const halfHdr = (offset) =>
      makeCell(makePara(makeRun('照片', { size: 8.5, bold: true, color: '004E97' }), { align: 'center' }), pairWidths[offset], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('号码', { size: 8.5, bold: true, color: '004E97' }), { align: 'center' }), pairWidths[offset + 1], { fill: 'E6F0FA', pad: 'tight' }) +
      makeCell(makePara(makeRun('姓名 / 学号 / 班级', { size: 8.5, bold: true, color: '004E97' }), { align: 'left' }), pairWidths[offset + 2], { fill: 'E6F0FA', pad: 'tight' });

    const pHeader = makeRow(
      halfHdr(0) + makeCell('<w:p/>', pairWidths[3], { noBorder: true, pad: 'tight' }) + halfHdr(4),
      { isHeader: true }
    );

    const makePlayerTriple = (p, offset) => {
      if (!p) {
        return (
          makeCell('<w:p/>', pairWidths[offset], { fill: 'FAFAFA', pad: 'tight' }) +
          makeCell('<w:p/>', pairWidths[offset + 1], { fill: 'FAFAFA', pad: 'tight' }) +
          makeCell('<w:p/>', pairWidths[offset + 2], { fill: 'FAFAFA', pad: 'tight' })
        );
      }
      const infoXml =
        makePara(
          makeRun(p.player_name || '', { size: 9.5, bold: true, color: '0F172A' }) +
            (p.position ? makeRun(`  ${p.position}`, { size: 8, color: '64748B' }) : ''),
          { before: 10, after: 15 }
        ) +
        makePara(
          makeRun(`学号：${p.student_id || '—'}   班级：${p.class_name || '—'}`, { size: 8, color: '475569' }),
          { before: 0, after: 10 }
        );
      return (
        buildPhotoCell(images, p.photo_url, pairWidths[offset], 30, 38, '无图', 'tight') +
        makeCell(
          makePara(makeRun(p.jersey_number ? `#${p.jersey_number}` : '—', { size: 10, bold: true, color: '004E97' }), { align: 'center', before: 10, after: 10 }),
          pairWidths[offset + 1],
          { pad: 'tight' }
        ) +
        makeCell(infoXml, pairWidths[offset + 2], { pad: 'tight' })
      );
    };

    const rowCount = Math.ceil(players.length / 2);
    let pairRows = '';
    for (let i = 0; i < rowCount; i++) {
      const leftPlayer = players[i * 2] || null;
      const rightPlayer = players[i * 2 + 1] || null;
      pairRows += makeRow(
        makePlayerTriple(leftPlayer, 0) +
          makeCell('<w:p/>', pairWidths[3], { noBorder: true, pad: 'tight' }) +
          makePlayerTriple(rightPlayer, 4)
      );
    }
    blocks.push(makeTable(pairWidths, pHeader + pairRows));
  }

  return blocks.join('');
}

function generateOrderBookDocxBuffer(archive, compData) {
  const teams = Array.isArray(compData && compData.teams) ? compData.teams : [];
  const images = createImageRegistry();

  const bodyParts = [];
  if (!teams.length) {
    bodyParts.push(
      makePara(makeRun(`${archive.title || '赛事'} 秩序册`, { size: 18, bold: true, color: '004E97' }), { align: 'center', before: 400, after: 200 })
    );
    bodyParts.push(
      makePara(makeRun('当前赛事尚未添加参赛球队，请先在后台添加参赛球队后再导出。', { size: 11, color: '64748B' }), { align: 'center' })
    );
  } else {
    teams.forEach((team, idx) => {
      bodyParts.push(buildTeamPageXml(archive, team, images));
      if (idx < teams.length - 1) {
        // 显式分页符，确保每支球队独立占据一页
        bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      }
    });
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="680" w:right="820" w:bottom="680" w:left="820" w:header="400" w:footer="400" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑" w:cs="微软雅黑"/>
        <w:sz w:val="18"/>
        <w:szCs w:val="18"/>
        <w:lang w:val="en-US" w:eastAsia="zh-CN"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

  const relItems = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    ...images.entries.map(
      (img) =>
        `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${img.mediaName}"/>`
    ),
  ];

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relItems.join('\n  ')}
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Default Extension="gif" ContentType="image/gif"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const zip = new AdmZip();
  zip.addFile('[Content_Types].xml', Buffer.from(contentTypesXml, 'utf8'));
  zip.addFile('_rels/.rels', Buffer.from(rootRelsXml, 'utf8'));
  zip.addFile('word/document.xml', Buffer.from(documentXml, 'utf8'));
  zip.addFile('word/styles.xml', Buffer.from(stylesXml, 'utf8'));
  zip.addFile('word/_rels/document.xml.rels', Buffer.from(docRelsXml, 'utf8'));
  for (const img of images.entries) {
    zip.addFile(`word/media/${img.mediaName}`, img.buffer);
  }

  return zip.toBuffer();
}

module.exports = {
  generateOrderBookDocxBuffer,
};
