/* bookkit 站点扩展：让 docsify 与 PDF 的排版规则一致
   1. `::: {.tabcap}` / `{.keypoint}` 围栏块 → 原生 HTML 容器
      （docsify 不认 Pandoc 的 fenced div，原样输出会把 `:::` 当正文显示）
   2. 表格、公式、代码、列表的统一样式
   加载方式：index.html 里在 docsify 之前引入本文件。 */
(function () {
  'use strict';

  var css = [
    /* 公式：与 PDF 相同的上下间距 */
    '.katex-display{margin:.55em 0!important}',
    '.markdown-section .katex{font-size:1.02em}',
    /* 表格 */
    '.markdown-section table{display:table;width:100%;font-size:.9rem;margin:1em 0}',
    '.markdown-section th{background:#eef3f8;font-family:"Microsoft YaHei",sans-serif;font-weight:600}',
    '.markdown-section th,.markdown-section td{border-color:#c9d2dc;padding:.45em .7em}',
    '.markdown-section tbody tr:nth-child(even){background:#fafbfd}',
    /* 表题 / 强调块 */
    '.markdown-section .tabcap{margin:1.4em 0 .35em;text-align:center;font-size:.82rem;color:#333;font-family:"Microsoft YaHei",sans-serif}',
    '.markdown-section .tabcap p{margin:0}',
    '.markdown-section .keypoint,.markdown-section .note,.markdown-section .box,.markdown-section .partintro{margin:1em 0;padding:.7em 1em;border-left:3px solid #1f4e79;background:#f3f6fa;border-radius:2px}',
    '.markdown-section .keypoint p:last-child,.markdown-section .note p:last-child,.markdown-section .box p:last-child{margin-bottom:0}',
    '.markdown-section .partintro{background:#f7f5ef;border-left-color:#a4742a}',
    /* 代码块 */
    '.markdown-section pre{border-radius:4px;background:#f7f8fa}',
    '.markdown-section code{font-family:"Cascadia Mono",Consolas,monospace}',
    /* 图注 */
    '.markdown-section figure{margin:1.2em 0}',
    '.markdown-section figcaption{font-size:.8rem;color:#666;text-align:center;margin-top:.4em}'
  ].join('\n');

  function injectCSS() {
    var st = document.createElement('style');
    st.setAttribute('data-bookkit', '1');
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* 围栏块里的行内 Markdown：只处理常见几种，公式留给 KaTeX 在 DOM 上渲染 */
  function inlineMd(s) {
    return s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  }

  function blockMd(inner, cls) {
    var paras = inner.replace(/^\s*\n/, '').replace(/\s+$/, '').split(/\n\s*\n/);
    var body = [];
    for (var i = 0; i < paras.length; i++) {
      var p = paras[i].replace(/\s*\n\s*/g, ' ').trim();
      if (p) { body.push('<p>' + inlineMd(p) + '</p>'); }
    }
    return '<div class="' + cls + '">' + body.join('') + '</div>';
  }

  function fencedDivs(md) {
    return md.replace(
      /^:::[ \t]*(?:\{\.([\w-]+)\}|([\w-]+))[ \t]*\r?\n([\s\S]*?)^:::[ \t]*$/gm,
      function (_, c1, c2, inner) {
        return blockMd(inner, c1 || c2 || 'box') + '\n\n';
      });
  }

  /* docsify 自带的 marked 在 `**A+**。` 这种「闭括号前是符号、后面跟中文标点」时
     不会加粗（如 **HDR10+**。），与 PDF 不一致。先把代码/公式存起来，
     再把剩下的 **…** 换成 <strong>，让站点与 PDF 表现一致。 */
  function fixStrong(md) {
    var stash = [];
    function save(s) { stash.push(s); return '\u0000' + (stash.length - 1) + '\u0000'; }
    var text = md
      .replace(/^```[\s\S]*?^```[ \t]*$/gm, save)
      .replace(/`[^`\n]*`/g, save)
      .replace(/\$\$[\s\S]*?\$\$/g, save)
      .replace(/\$[^$\n]+\$/g, save);
    text = text.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    return text.replace(/\u0000(\d+)\u0000/g, function (_, i) { return stash[+i]; });
  }

  injectCSS();

  var plugin = function (hook) {
    hook.beforeEach(function (md) {
      return fixStrong(fencedDivs(md));
    });
  };

  // 页面里的 window.$docsify = {...} 在本文件之后执行，用 setter 把插件挂上去
  var cfg = window.$docsify || {};
  cfg.plugins = (cfg.plugins || []).concat([plugin]);
  try {
    Object.defineProperty(window, '$docsify', {
      configurable: true,
      get: function () { return cfg; },
      set: function (v) {
        v = v || {};
        v.plugins = (v.plugins || []).concat([plugin]);
        cfg = v;
      }
    });
  } catch (e) {
    window.$docsify = cfg;
  }
})();
