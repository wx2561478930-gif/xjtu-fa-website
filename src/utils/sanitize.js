const sanitizeHtmlLib = require('sanitize-html');

function sanitizeRichHtml(dirtyHtml) {
  if (typeof dirtyHtml !== 'string') return '';
  return sanitizeHtmlLib(dirtyHtml, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'hr',
      'strong', 'b', 'em', 'i', 'u', 's', 'del',
      'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
      'a', 'img', 'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'div', 'span',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      '*': ['class'],
    },
    allowedClasses: {
      '*': ['text-center', 'text-right', 'img-caption', 'callout'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['http', 'https'],
    },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = (attribs.href || '').trim();
        const isExternal = /^https?:\/\//i.test(href);
        return {
          tagName: 'a',
          attribs: {
            href,
            ...(attribs.title ? { title: attribs.title } : {}),
            ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
          },
        };
      },
      img: (tagName, attribs) => {
        const src = (attribs.src || '').trim();
        const safeSrc = isSafeAssetOrHttpUrl(src) ? src : '';
        return {
          tagName: 'img',
          attribs: {
            src: safeSrc,
            alt: attribs.alt || '',
            ...(attribs.title ? { title: attribs.title } : {}),
            loading: 'lazy',
          },
        };
      },
    },
    exclusiveFilter: (frame) => {
      // 移除空 src 的图片标签
      if (frame.tag === 'img' && !frame.attribs.src) return true;
      return false;
    },
  }).trim();
}

function isSafeAssetOrHttpUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
    return !trimmed.includes('..');
  }
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

function sanitizeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
    return trimmed.includes('..') ? '' : trimmed;
  }
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function stripHtmlToText(html, maxLen = 140) {
  if (typeof html !== 'string') return '';
  const text = sanitizeHtmlLib(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen)}…`;
}

module.exports = {
  sanitizeRichHtml,
  sanitizeUrl,
  isSafeAssetOrHttpUrl,
  stripHtmlToText,
};
