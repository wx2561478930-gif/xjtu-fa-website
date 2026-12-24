/* =========================================================
   轻量所见即所得富文本编辑器（零外部 CDN 依赖）
   支持：标题、加粗、斜体、下划线、列表、引用、链接、本地图片自动压缩上传、清格式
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
      { label: '无序列表', cmd: 'insertUnorderedList', title: '插入无序列表' },
      { label: '有序列表', cmd: 'insertOrderedList', title: '插入有序列表' },
      { label: '引用', cmd: 'formatBlock', val: 'BLOCKQUOTE', title: '插入引用说明块' },
      { sep: true },
      { label: '插入链接', action: 'link', title: '插入超链接' },
      { label: '插入图片', action: 'image', title: '上传本地图片（自动压缩节省空间）' },
      { sep: true },
      { label: '清除格式', cmd: 'removeFormat', title: '清除选中文字的多余格式' },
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
      showToast('正在压缩并上传图片...', 'info', 2000);
      try {
        const res = await uploadImageWithCompress(file, 1600);
        restoreSelection();
        const safeUrl = res.url.replace(/"/g, '&quot;');
        document.execCommand('insertHTML', false, `<p><img src="${safeUrl}" alt="配图"></p>`);
        showToast('图片已上传并插入正文', 'success');
      } catch (err) {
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
      focus() {
        editor.focus();
      },
    };
  }

  global.RichEditor = { create };
})(window);
