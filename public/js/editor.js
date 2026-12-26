/* =========================================================
   轻量所见即所得富文本编辑器（零外部 CDN 依赖）
   支持：标题、加粗、斜体、下划线、对齐、首行缩进、列表、引用、分割线、链接、图片上传、清格式
   ========================================================= */
(function (global) {
  const { uploadImageWithCompress, showToast } = global.AppApi;

  function create(containerEl, initialHtml = '') {
    if (!containerEl) throw new Error('编辑器容器不存在');

    containerEl.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'wysiwyg-wrap';

    const toolbar = document.createElement('div');
    toolbar.className = 'wysiwyg-toolbar';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif';
    fileInput.className = 'hidden';

    const buttons = [
      { label: '正文', cmd: 'formatBlock', val: 'P', title: '设为正文段落' },
      { label: 'H2', cmd: 'formatBlock', val: 'H2', title: '设为二级标题' },
      { label: 'H3', cmd: 'formatBlock', val: 'H3', title: '设为三级标题' },
      { sep: true },
      { label: 'B', cmd: 'bold', title: '加粗', style: 'font-weight:800;' },
      { label: 'I', cmd: 'italic', title: '斜体', style: 'font-style:italic;' },
      { label: 'U', cmd: 'underline', title: '下划线', style: 'text-decoration:underline;' },
      { sep: true },
      { label: '左对齐', action: 'align', val: 'left', title: '段落左对齐' },
      { label: '居中', action: 'align', val: 'center', title: '段落居中对齐' },
      { label: '右对齐', action: 'align', val: 'right', title: '段落右对齐' },
      { label: '两端对齐', action: 'align', val: 'justify', title: '段落两端对齐' },
      { label: '首行缩进', action: 'indentFirst', title: '切换选中段落首行缩进 2 字符（可多选段落）' },
      { sep: true },
      { label: '无序列表', cmd: 'insertUnorderedList', title: '插入无序列表' },
      { label: '有序列表', cmd: 'insertOrderedList', title: '插入有序列表' },
      { label: '引用', cmd: 'formatBlock', val: 'BLOCKQUOTE', title: '插入引用说明块' },
      { label: '分割线', cmd: 'insertHorizontalRule', title: '插入水平分割线' },
      { sep: true },
      { label: '插入链接', action: 'link', title: '插入超链接' },
      { label: '插入图片', action: 'image', title: '上传本地图片（自动压缩节省空间）' },
      { sep: true },
      { label: '清除格式', action: 'clearFormat', title: '清除选中文字的多余格式、对齐与缩进' },
    ];

    const editor = document.createElement('div');
    editor.className = 'wysiwyg-editor prose';
    editor.contentEditable = 'true';
    editor.innerHTML = initialHtml || '<p></p>';

    let savedRange = null;

    function saveSelection() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (editor.contains(range.commonAncestorContainer)) {
          savedRange = range.cloneRange();
        }
      }
    }

    function restoreSelection() {
      editor.focus();
      if (savedRange) {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
    }

    const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'LI']);

    function findClosestBlock(node) {
      let cur = node && node.nodeType === 3 ? node.parentElement : node;
      while (cur && cur !== editor) {
        if (BLOCK_TAGS.has(cur.tagName)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }

    function getSelectedBlocks() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return [];
      const range = sel.getRangeAt(0);
      if (!editor.contains(range.commonAncestorContainer)) return [];

      const allBlocks = Array.from(editor.querySelectorAll('p, div, h1, h2, h3, h4, blockquote, li')).filter(
        (el) => el !== editor && !el.querySelector('p, div, h1, h2, h3, h4, blockquote, li')
      );
      const matched = allBlocks.filter((el) => {
        try {
          return range.intersectsNode(el);
        } catch (_) {
          return false;
        }
      });
      if (matched.length > 0) return matched;

      const single = findClosestBlock(range.startContainer);
      if (single) return [single];

      // 光标位于裸文本节点时自动包一层 <p>
      document.execCommand('formatBlock', false, 'P');
      const wrapped = findClosestBlock(window.getSelection().anchorNode);
      return wrapped ? [wrapped] : [];
    }

    function applyAlignment(alignVal) {
      const blocks = getSelectedBlocks();
      if (blocks.length > 0) {
        blocks.forEach((b) => {
          b.style.textAlign = alignVal === 'left' ? '' : alignVal;
          b.removeAttribute('align');
        });
        return;
      }
      const cmdMap = {
        left: 'justifyLeft',
        center: 'justifyCenter',
        right: 'justifyRight',
        justify: 'justifyFull',
      };
      if (cmdMap[alignVal]) document.execCommand(cmdMap[alignVal], false, null);
    }

    function toggleFirstLineIndent() {
      const blocks = getSelectedBlocks();
      if (!blocks.length) {
        showToast('请先点击需要缩进的段落', 'info', 1600);
        return;
      }
      const allIndented = blocks.every((b) => b.style.textIndent === '2em' || b.classList.contains('text-indent-2'));
      blocks.forEach((b) => {
        if (allIndented) {
          b.style.textIndent = '';
          b.classList.remove('text-indent-2');
        } else {
          b.style.textIndent = '2em';
          b.classList.add('text-indent-2');
        }
      });
    }

    editor.addEventListener('keyup', saveSelection);
    editor.addEventListener('mouseup', saveSelection);
    editor.addEventListener('blur', saveSelection);

    // 粘贴净化：自动以纯文本分段落粘贴，杜绝 Word/微信公众号脏样式破坏官网排版
    editor.addEventListener('paste', (e) => {
      const clipboard = e.clipboardData || window.clipboardData;
      if (!clipboard) return;
      const text = clipboard.getData('text/plain');
      if (text) {
        e.preventDefault();
        const lines = text.split(/\r?\n/);
        const htmlFrag = lines
          .map((line) => {
            const escaped = line
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
            return escaped ? `<p>${escaped}</p>` : '';
          })
          .filter(Boolean)
          .join('');
        document.execCommand('insertHTML', false, htmlFrag || text);
      }
    });

    for (const item of buttons) {
      if (item.sep) {
        const sep = document.createElement('span');
        sep.className = 'wysiwyg-sep';
        toolbar.appendChild(sep);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wysiwyg-btn';
      btn.textContent = item.label;
      btn.title = item.title || item.label;
      if (item.style) btn.setAttribute('style', item.style);

      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        saveSelection();
      });

      btn.addEventListener('click', () => {
        restoreSelection();
        if (item.action === 'link') {
          const url = window.prompt('请输入链接地址（需以 https:// 或 http:// 开头）：', 'https://');
          if (!url) return;
          const trimmed = url.trim();
          if (!/^https?:\/\//i.test(trimmed)) {
            showToast('链接必须以 http:// 或 https:// 开头', 'warning');
            return;
          }
          document.execCommand('createLink', false, trimmed);
        } else if (item.action === 'image') {
          fileInput.value = '';
          fileInput.click();
        } else if (item.action === 'align') {
          applyAlignment(item.val);
        } else if (item.action === 'indentFirst') {
          toggleFirstLineIndent();
        } else if (item.action === 'clearFormat') {
          document.execCommand('removeFormat', false, null);
          getSelectedBlocks().forEach((b) => {
            b.style.textAlign = '';
            b.style.textIndent = '';
            b.classList.remove('text-indent-2', 'text-left', 'text-center', 'text-right', 'text-justify');
            b.removeAttribute('align');
          });
        } else if (item.cmd) {
          document.execCommand(item.cmd, false, item.val || null);
        }
        saveSelection();
      });

      toolbar.appendChild(btn);
    }

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      try {
        const res = await uploadImageWithCompress(file, 1600, { aspect: null, title: '裁剪正文插图' });
        restoreSelection();
        const safeUrl = res.url.replace(/"/g, '&quot;');
        document.execCommand('insertHTML', false, `<p><img src="${safeUrl}" alt="配图"></p>`);
        showToast('图片已上传并插入正文', 'success');
      } catch (err) {
        if (err && err.cancelled) return;
        showToast(err.message || '图片上传失败', 'error');
      }
    });

    wrap.appendChild(toolbar);
    wrap.appendChild(editor);
    wrap.appendChild(fileInput);
    containerEl.appendChild(wrap);

    return {
      getHtml() {
        return editor.innerHTML.trim();
      },
      setHtml(html) {
        editor.innerHTML = html || '<p></p>';
      },
      getImages() {
        const urls = [];
        const seen = new Set();
        editor.querySelectorAll('img[src]').forEach((img) => {
          const src = (img.getAttribute('src') || '').trim();
          if (src && !seen.has(src)) {
            seen.add(src);
            urls.push(src);
          }
        });
        return urls;
      },
      focus() {
        editor.focus();
      },
    };
  }

  global.RichEditor = { create };
})(window);
