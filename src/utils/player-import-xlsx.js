const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const config = require('../config');

/* ==================== 1. 生成原生 Excel (.xlsx) 球员批量导入模板 ==================== */
// 规范要求：
// - 学号列（C列）与球衣号码列（B列）数字格式强制为 Excel 文本格式 "@" (numFmtId="49")，避免长学号变成科学计数法
// - 加入「照片」列（E列），支持在单元格中直接嵌入照片（Excel/WPS）或填写照片链接
// - 「生涯状态」（F列：现役/退役）和「足球特长生」（G列：否/是）设为 Excel 原生下拉选择（Data Validation）
// - 删除「个人简介」列

function escapeXml(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str) {
  return String(str || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#([0-9]+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function colIndexToLetter(idx0) {
  let n = idx0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function colLetterToIndex(letters) {
  const s = String(letters || '').toUpperCase();
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      n = n * 26 + (code - 64);
    }
  }
  return n - 1;
}

function buildInlineStrCell(ref, value, styleIdx) {
  const sAttr = styleIdx !== undefined && styleIdx !== null ? ` s="${styleIdx}"` : '';
  return `<c r="${ref}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function buildPlayerImportTemplateXlsx() {
  const headers = [
    '姓名',
    '球衣号码',
    '学号',
    '班级',
    '照片',
    '生涯状态',
    '足球特长生',
    '书院足球队',
    '老乡杯足球队',
  ];

  const sampleRows = [
    ['张三', '10', '2231234567', '电类2301', '', '现役', '否', '彭康书院足球队', '陕西队'],
    ['李四', '1', '2247654321', '计试2401', '', '现役', '是', '仲英书院足球队', '江苏队/上海队'],
  ];

  const colWidths = [14, 12, 22, 16, 18, 12, 14, 22, 24];
  const colsXml = colWidths
    .map((w, i) => {
      const colNum = i + 1;
      // B列（球衣号码）和 C列（学号）默认整列设为文本样式 s="2" (numFmtId="49" "@")
      const styleAttr = colNum === 2 || colNum === 3 ? ' style="2"' : '';
      return `<col min="${colNum}" max="${colNum}" width="${w}" customWidth="1"${styleAttr}/>`;
    })
    .join('');

  const rowsXml = [];
  // Row 1: 表头
  rowsXml.push(
    `<row r="1" ht="28" customHeight="1">${headers
      .map((h, i) => buildInlineStrCell(`${colIndexToLetter(i)}1`, h, 1))
      .join('')}</row>`
  );

  // Row 2..3: 示例数据
  sampleRows.forEach((vals, idx) => {
    const rNum = idx + 2;
    const cells = vals
      .map((v, i) => {
        const ref = `${colIndexToLetter(i)}${rNum}`;
        // B列与C列使用文本格式样式 2，其余数据列使用普通边框样式 3
        const styleIdx = i === 1 || i === 2 ? 2 : 3;
        return buildInlineStrCell(ref, v, styleIdx);
      })
      .join('');
    rowsXml.push(`<row r="${rNum}" ht="24" customHeight="1">${cells}</row>`);
  });

  // Row 4..500: 预先将 B/C 列设为文本格式 s="2"（同时覆盖 Excel 与 WPS），确保录入任意长学号均保持文本格式
  for (let rNum = 4; rNum <= 500; rNum++) {
    rowsXml.push(`<row r="${rNum}"><c r="B${rNum}" s="2"/><c r="C${rNum}" s="2"/></row>`);
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="球员导入模板" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  // numFmtId="49" 为 Excel 内置文本格式 "@"
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF1E293B"/><name val="Microsoft YaHei"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF004E97"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9E2EC"/></left>
      <right style="thin"><color rgb="FFD9E2EC"/></right>
      <top style="thin"><color rgb="FFD9E2EC"/></top>
      <bottom style="thin"><color rgb="FFD9E2EC"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment vertical="center"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join('')}</sheetData>
  <dataValidations count="2">
    <dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="生涯状态" prompt="请从下拉列表选择：现役 或 退役" errorTitle="无效选项" error="请从下拉列表选择「现役」或「退役」" sqref="F2:F500">
      <formula1>"现役,退役"</formula1>
    </dataValidation>
    <dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="足球特长生" prompt="请从下拉列表选择：否 或 是" errorTitle="无效选项" error="请从下拉列表选择「否」或「是」" sqref="G2:G500">
      <formula1>"否,是"</formula1>
    </dataValidation>
  </dataValidations>
</worksheet>`;

  const zip = new AdmZip();
  zip.addFile('[Content_Types].xml', Buffer.from(contentTypesXml, 'utf8'));
  zip.addFile('_rels/.rels', Buffer.from(rootRelsXml, 'utf8'));
  zip.addFile('xl/workbook.xml', Buffer.from(workbookXml, 'utf8'));
  zip.addFile('xl/_rels/workbook.xml.rels', Buffer.from(workbookRelsXml, 'utf8'));
  zip.addFile('xl/styles.xml', Buffer.from(stylesXml, 'utf8'));
  zip.addFile('xl/worksheets/sheet1.xml', Buffer.from(sheet1Xml, 'utf8'));
  return zip.toBuffer();
}

/* ==================== 2. 解析上传的 Excel (.xlsx) 并提取内嵌照片 ==================== */

function parseRelsXml(xmlText) {
  const map = new Map();
  if (!xmlText) return map;
  const tagRe = /<Relationship\b([^>]+)\/?>/g;
  let m;
  while ((m = tagRe.exec(xmlText)) !== null) {
    const attrs = m[1];
    const idM = attrs.match(/\bId="([^"]+)"/);
    const targetM = attrs.match(/\bTarget="([^"]+)"/);
    const typeM = attrs.match(/\bType="([^"]+)"/);
    if (idM && targetM) {
      map.set(idM[1], {
        target: unescapeXml(targetM[1]),
        type: typeM ? unescapeXml(typeM[1]) : '',
      });
    }
  }
  return map;
}

function resolveZipPath(baseFile, relTarget) {
  if (!relTarget) return '';
  if (relTarget.startsWith('/')) return relTarget.replace(/^\/+/, '');
  const baseDir = path.posix.dirname(baseFile);
  return path.posix.normalize(path.posix.join(baseDir, relTarget)).replace(/^\/+/, '');
}

function detectImageExtFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return '.gif';
  // WebP
  if (
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

function saveExtractedPhotoBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > config.MAX_IMAGE_SIZE) return '';
  const ext = detectImageExtFromBuffer(buf);
  if (!ext) return '';
  config.ensureDirectories();
  const stamp = Date.now().toString(36);
  const rand = crypto.randomBytes(6).toString('hex');
  const filename = `imp-${stamp}-${rand}${ext}`;
  fs.writeFileSync(path.join(config.UPLOAD_IMAGES_DIR, filename), buf);
  return `/uploads/images/${filename}`;
}

function parseSharedStrings(zip) {
  const entry = zip.getEntry('xl/sharedStrings.xml');
  if (!entry) return [];
  const xml = entry.getData().toString('utf8');
  const out = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    const parts = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(inner)) !== null) {
      parts.push(unescapeXml(tm[1]));
    }
    out.push(parts.join(''));
  }
  return out;
}

function extractEmbeddedMediaMaps(zip, sheetPath) {
  // 1) 标准 Excel 锚定图片：rowNumber(1-based) -> mediaZipPath
  const rowToMedia = new Map();
  // 2) WPS 嵌入单元格图片（DISPIMG("ID_xxx",1)）：imgId -> mediaZipPath
  const dispImgToMedia = new Map();
  // 3) Excel 365 Place-in-Cell（vm -> richValueRel）：1-based index -> mediaZipPath
  const richValToMedia = new Map();

  // 解析工作表关联的 drawing 文件
  const sheetRelsPath = path.posix.join(
    path.posix.dirname(sheetPath),
    '_rels',
    `${path.posix.basename(sheetPath)}.rels`
  );
  const sheetRelsEntry = zip.getEntry(sheetRelsPath);
  if (sheetRelsEntry) {
    const rels = parseRelsXml(sheetRelsEntry.getData().toString('utf8'));
    for (const rel of rels.values()) {
      if (!/drawing/i.test(rel.type) && !/drawing/i.test(rel.target)) continue;
      const drawingPath = resolveZipPath(sheetPath, rel.target);
      const drawingEntry = zip.getEntry(drawingPath);
      if (!drawingEntry) continue;

      const drawingRelsPath = path.posix.join(
        path.posix.dirname(drawingPath),
        '_rels',
        `${path.posix.basename(drawingPath)}.rels`
      );
      const drawingRelsEntry = zip.getEntry(drawingRelsPath);
      const drawingRels = drawingRelsEntry
        ? parseRelsXml(drawingRelsEntry.getData().toString('utf8'))
        : new Map();

      const drawingXml = drawingEntry.getData().toString('utf8');
      const anchorRe = /<(?:xdr:)?(?:twoCellAnchor|oneCellAnchor)\b[^>]*>([\s\S]*?)<\/(?:xdr:)?(?:twoCellAnchor|oneCellAnchor)>/g;
      let am;
      while ((am = anchorRe.exec(drawingXml)) !== null) {
        const block = am[1];
        const fromMatch = block.match(/<(?:xdr:)?from>([\s\S]*?)<\/(?:xdr:)?from>/);
        const rowMatch = fromMatch && fromMatch[1].match(/<(?:xdr:)?row>(\d+)<\/(?:xdr:)?row>/);
        const embedMatch = block.match(/\br:embed="([^"]+)"/);
        if (rowMatch && embedMatch) {
          const rowNumber = parseInt(rowMatch[1], 10) + 1;
          const imgRel = drawingRels.get(embedMatch[1]);
          if (imgRel && imgRel.target) {
            const mediaPath = resolveZipPath(drawingPath, imgRel.target);
            if (!rowToMedia.has(rowNumber)) {
              rowToMedia.set(rowNumber, mediaPath);
            }
          }
        }
      }
    }
  }

  // 解析 WPS cellimages.xml (DISPIMG)
  const cellImgEntry = zip.getEntry('xl/cellimages.xml');
  if (cellImgEntry) {
    const cellImgRelsEntry =
      zip.getEntry('xl/_rels/cellimages.xml.rels') ||
      zip.getEntry('xl/cellimages/_rels/cellimages.xml.rels');
    const cellImgRels = cellImgRelsEntry
      ? parseRelsXml(cellImgRelsEntry.getData().toString('utf8'))
      : new Map();
    const xml = cellImgEntry.getData().toString('utf8');
    const itemRe = /<(?:[a-z0-9]+:)?cellImage\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9]+:)?cellImage>/gi;
    let cm;
    while ((cm = itemRe.exec(xml)) !== null) {
      const block = cm[1];
      const nameM = block.match(/\bname="([^"]+)"/);
      const embedM = block.match(/\br:embed="([^"]+)"/);
      if (nameM && embedM) {
        const imgRel = cellImgRels.get(embedM[1]);
        if (imgRel && imgRel.target) {
          const mediaPath = resolveZipPath('xl/cellimages.xml', imgRel.target);
          dispImgToMedia.set(unescapeXml(nameM[1]), mediaPath);
        }
      }
    }
  }

  // 解析 Excel 365 RichValue 图片
  const rvRelEntry = zip.getEntry('xl/richData/richValueRel.xml');
  const rvRelsEntry = zip.getEntry('xl/richData/_rels/richValueRel.xml.rels');
  if (rvRelEntry && rvRelsEntry) {
    const rvRels = parseRelsXml(rvRelsEntry.getData().toString('utf8'));
    const rvXml = rvRelEntry.getData().toString('utf8');
    const relRe = /<rel\b[^>]*\br:id="([^"]+)"/g;
    let rm;
    let idx = 1;
    while ((rm = relRe.exec(rvXml)) !== null) {
      const targetRel = rvRels.get(rm[1]);
      if (targetRel && targetRel.target) {
        richValToMedia.set(idx, resolveZipPath('xl/richData/richValueRel.xml', targetRel.target));
      }
      idx += 1;
    }
  }

  return { rowToMedia, dispImgToMedia, richValToMedia };
}

function normalizeNumericText(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // 修复被 Excel 自动转成科学计数法的纯数字学号（如 2.231234567E+9）
  if (/^\d+(?:\.\d+)?[eE]\+?\d+$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num) && Math.abs(num) < 1e16) {
      return Math.round(num).toString();
    }
  }
  return s;
}

function parsePlayerImportXlsx(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('上传的 Excel 文件为空');
  }
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch (_) {
    throw new Error('无法解析该 Excel 文件，请确认是有效的 .xlsx 文件');
  }

  // 定位第一个工作表路径
  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wbEntry = zip.getEntry('xl/workbook.xml');
  const wbRelsEntry = zip.getEntry('xl/_rels/workbook.xml.rels');
  if (wbEntry && wbRelsEntry) {
    const wbXml = wbEntry.getData().toString('utf8');
    const firstSheetM = wbXml.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
    if (firstSheetM) {
      const wbRels = parseRelsXml(wbRelsEntry.getData().toString('utf8'));
      const targetRel = wbRels.get(firstSheetM[1]);
      if (targetRel && targetRel.target) {
        const candidate = resolveZipPath('xl/workbook.xml', targetRel.target);
        if (zip.getEntry(candidate)) sheetPath = candidate;
      }
    }
  }

  const sheetEntry = zip.getEntry(sheetPath);
  if (!sheetEntry) {
    throw new Error('Excel 文件中未找到有效的工作表数据');
  }

  const sharedStrings = parseSharedStrings(zip);
  const { rowToMedia, dispImgToMedia, richValToMedia } = extractEmbeddedMediaMaps(zip, sheetPath);
  const sheetXml = sheetEntry.getData().toString('utf8');

  // 解析所有行单元格：rowNumber -> { cells: Map<colIdx, string>, formulas: Map<colIdx, string>, vms: Map<colIdx, number> }
  const parsedRowMap = new Map();
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rm;
  let autoRowNum = 0;
  while ((rm = rowRe.exec(sheetXml)) !== null) {
    const rAttrM = rm[1].match(/\br="(\d+)"/);
    const rowNum = rAttrM ? parseInt(rAttrM[1], 10) : autoRowNum + 1;
    autoRowNum = rowNum;

    const rowObj = { cells: new Map(), formulas: new Map(), vms: new Map() };
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    let autoCol = 0;
    while ((cm = cellRe.exec(rm[2])) !== null) {
      const attrs = cm[1] || '';
      const inner = cm[2] || '';
      const refM = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refM ? colLetterToIndex(refM[1]) : autoCol;
      autoCol = colIdx + 1;

      const tM = attrs.match(/\bt="([^"]+)"/);
      const cellType = tM ? tM[1] : '';
      const vmM = attrs.match(/\bvm="(\d+)"/);
      if (vmM) {
        rowObj.vms.set(colIdx, parseInt(vmM[1], 10));
      }

      const fM = inner.match(/<f\b[^>]*>([\s\S]*?)<\/f>/);
      if (fM) {
        rowObj.formulas.set(colIdx, unescapeXml(fM[1]));
      }

      let val = '';
      if (cellType === 'inlineStr') {
        const parts = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(inner)) !== null) parts.push(unescapeXml(tm[1]));
        val = parts.join('');
      } else {
        const vM = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawV = vM ? unescapeXml(vM[1]) : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          val = Number.isInteger(sIdx) && sIdx >= 0 && sIdx < sharedStrings.length ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          val = rawV === '1' ? '是' : '否';
        } else {
          val = rawV;
        }
      }

      val = String(val || '').trim();
      if (val !== '') {
        rowObj.cells.set(colIdx, val);
      }
    }

    if (rowObj.cells.size > 0 || rowObj.formulas.size > 0 || rowToMedia.has(rowNum)) {
      parsedRowMap.set(rowNum, rowObj);
    }
  }

  const sortedRowNums = Array.from(parsedRowMap.keys()).sort((a, b) => a - b);
  if (!sortedRowNums.length) {
    return { rows: [], extractedPhotosCount: 0 };
  }

  // 判断首行是否为表头
  const firstRowObj = parsedRowMap.get(sortedRowNums[0]);
  const maxCol = Math.max(8, ...Array.from(firstRowObj.cells.keys()));
  const headerArr = [];
  for (let c = 0; c <= maxCol; c++) {
    headerArr.push(String(firstRowObj.cells.get(c) || '').trim().toLowerCase());
  }
  const looksLikeHeader = headerArr.some((h) =>
    ['姓名', 'name', '学号', '球衣号码', '号码', '照片', '书院足球队'].includes(h)
  );
  const dataRowNums = looksLikeHeader ? sortedRowNums.slice(1) : sortedRowNums;

  const findCol = (aliases, fallbackIdx) => {
    if (!looksLikeHeader) return fallbackIdx;
    for (let i = 0; i < headerArr.length; i++) {
      if (aliases.some((a) => headerArr[i].includes(a))) return i;
    }
    return -1;
  };

  const idxName = findCol(['姓名', 'name'], 0);
  const idxJersey = findCol(['号码', 'jersey', '号'], 1);
  const idxSid = findCol(['学号', 'student'], 2);
  const idxClass = findCol(['班级', 'class'], 3);
  const idxPhoto = findCol(['照片', '头像', 'photo', 'avatar', '图片'], 4);
  const idxStatus = findCol(['状态', 'career', '现役'], 5);
  const idxSpecial = findCol(['特长生', 'special'], 6);
  const idxCollege = findCol(['书院', 'college'], 7);
  const idxHometown = findCol(['老乡', 'hometown'], 8);

  const savedMediaCache = new Map();
  let extractedPhotosCount = 0;

  const persistMediaPath = (mediaZipPath) => {
    if (!mediaZipPath) return '';
    if (savedMediaCache.has(mediaZipPath)) return savedMediaCache.get(mediaZipPath);
    const mediaEntry = zip.getEntry(mediaZipPath);
    if (!mediaEntry) return '';
    const url = saveExtractedPhotoBuffer(mediaEntry.getData());
    if (url) {
      savedMediaCache.set(mediaZipPath, url);
      extractedPhotosCount += 1;
    }
    return url;
  };

  const rows = [];
  for (const rNum of dataRowNums) {
    const rObj = parsedRowMap.get(rNum);
    const getCell = (colIdx) => (colIdx >= 0 ? String(rObj.cells.get(colIdx) || '').trim() : '');
    const name = getCell(idxName);
    if (!name) continue;

    // 解析照片：优先 WPS DISPIMG -> Excel 365 Place-in-Cell -> 标准 Excel 锚定图 -> 单元格内 URL
    let photoUrl = '';
    const rawPhotoText = getCell(idxPhoto);
    const rawPhotoFormula = idxPhoto >= 0 ? String(rObj.formulas.get(idxPhoto) || '') : '';
    const dispMatch =
      rawPhotoFormula.match(/DISPIMG\(\s*"([^"]+)"/i) ||
      rawPhotoText.match(/DISPIMG\(\s*"([^"]+)"/i);
    if (dispMatch && dispImgToMedia.has(dispMatch[1])) {
      photoUrl = persistMediaPath(dispImgToMedia.get(dispMatch[1]));
    }
    if (!photoUrl && idxPhoto >= 0 && rObj.vms.has(idxPhoto)) {
      const vmIdx = rObj.vms.get(idxPhoto);
      if (richValToMedia.has(vmIdx)) {
        photoUrl = persistMediaPath(richValToMedia.get(vmIdx));
      }
    }
    if (!photoUrl && rowToMedia.has(rNum)) {
      photoUrl = persistMediaPath(rowToMedia.get(rNum));
    }
    if (!photoUrl && /^(\/uploads\/|https?:\/\/)/i.test(rawPhotoText)) {
      photoUrl = rawPhotoText;
    }

    rows.push({
      name,
      jersey_number: normalizeNumericText(getCell(idxJersey)),
      student_id: normalizeNumericText(getCell(idxSid)),
      class_name: getCell(idxClass),
      photo_url: photoUrl,
      career_status: getCell(idxStatus) === '退役' ? '退役' : '现役',
      is_special_athlete: getCell(idxSpecial),
      college_team: getCell(idxCollege),
      hometown_teams: getCell(idxHometown),
    });
  }

  return { rows, extractedPhotosCount };
}

module.exports = {
  buildPlayerImportTemplateXlsx,
  parsePlayerImportXlsx,
};
