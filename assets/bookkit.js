/* bookkit 站点扩展：让 docsify 与 PDF 的排版规则一致
   1. `::: {.tabcap}` / `{.keypoint}` / `{.partintro}` 围栏块 → 原生 HTML 容器
      （docsify 不认 Pandoc 的 fenced div，原样输出会把 `:::` 当正文显示）
   2. 数学公式在 marked 之前换成占位符，marked 之后再交给 KaTeX 渲染
      —— 否则 CommonMark 的转义 / 强调规则会把 TeX 改坏（`\,`→`,`、`_` 被当强调）
   3. 表格、公式、代码、图与 PDF 统一的样式
   加载方式：index.html 里在 docsify 之前引入本文件。 */
(function () {
  'use strict';

  var css = [
    '.katex-display{margin:.55em 0!important}',
    '.markdown-section .katex{font-size:1.02em}',
    '.markdown-section table{display:table;width:100%;font-size:.9rem;margin:1em 0}',
    '.markdown-section th{background:#eef3f8;font-family:"Microsoft YaHei",sans-serif;font-weight:600}',
    '.markdown-section th,.markdown-section td{border-color:#c9d2dc;padding:.45em .7em}',
    '.markdown-section tbody tr:nth-child(even){background:#fafbfd}',
    '.markdown-section .tabcap{margin:1.4em 0 .35em;text-align:center;font-size:.82rem;color:#333;font-family:"Microsoft YaHei",sans-serif}',
    '.markdown-section .tabcap p{margin:0}',
    '.markdown-section .keypoint,.markdown-section .note,.markdown-section .box,.markdown-section .partintro{margin:1em 0;padding:.7em 1em;border-left:3px solid #1f4e79;background:#f3f6fa;border-radius:2px}',
    '.markdown-section .keypoint p:last-child,.markdown-section .note p:last-child,.markdown-section .box p:last-child{margin-bottom:0}',
    '.markdown-section .partintro{background:#f7f5ef;border-left-color:#a4742a}',
    '.markdown-section pre{border-radius:4px;background:#f7f8fa}',
    '.markdown-section code{font-family:"Cascadia Mono",Consolas,monospace}',
    '.markdown-section figure{margin:1.2em 0}',
    '.markdown-section figcaption{font-size:.8rem;color:#666;text-align:center;margin-top:.4em}',
    '.markdown-section .katex-error{color:#b00020}'
  ].join('\n');

  function injectCSS() {
    var st = document.createElement('style');
    st.setAttribute('data-bookkit', '1');
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- 围栏块 ---------- */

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

  /* ---------- 公式保护 ----------
     marked 会把公式里的 `\,` `\{` `\\` `\_` `\%` 当转义吃掉，也会把两个 `_` / `*`
     当强调。这里在 marked 之前把 `$...$` / `$$...$$` 换成 @@MATHn@@ 占位符，
     marked 之后再交给 KaTeX 渲染，源文件怎么写都不会被改。 */

  var mathStore = [];

  function placeMath(tex, display) {
    mathStore.push({ tex: tex.replace(/&#92;/g, '\\'), display: display });
    return '@@MATH' + (mathStore.length - 1) + '@@';
  }

  function protectMath(md) {
    // 先把代码块/行内代码换成占位符，避免把代码里的 $ 当公式
    var codes = [];
    var text = md
      .replace(/^```[\s\S]*?^```[ \t]*$/gm, function (m) { codes.push(m); return '@@CODE' + (codes.length - 1) + '@@'; })
      .replace(/`[^`\n]*`/g, function (m) { codes.push(m); return '@@CODE' + (codes.length - 1) + '@@'; });

    text = text.replace(/\$\$([\s\S]+?)\$\$/g, function (_, tex) { return placeMath(tex, true); });
    text = text.replace(/(^|[^\\])\$(?!\$)([^\n$]+?)\$/g, function (_, pre, tex) {
      return pre + placeMath(tex, false);
    });

    return text.replace(/@@CODE(\d+)@@/g, function (_, i) { return codes[+i]; });
  }

  function renderMath(html) {
    return html.replace(/@@MATH(\d+)@@/g, function (m, i) {
      var item = mathStore[+i];
      if (!item) { return m; }
      try {
        return katex.renderToString(item.tex, {
          displayMode: item.display, throwOnError: false, strict: false,
          output: 'html',
          macros: { '\\R': '\\mathbb{R}', '\\C': '\\mathbb{C}', '\\E': '\\mathbb{E}', '\\dd': '\\mathrm{d}' }
        });
      } catch (e) {
        return '<span class="katex-error">' + item.tex + '</span>';
      }
    });
  }

  /* ---------- 加粗（marked 对 `**A+**。` 这类不加粗） ---------- */

  function fixStrong(md) {
    return md.replace(/\*\*([^*\n<>]+?)\*\*/g, '<strong>$1</strong>');
  }

  injectCSS();

  var plugin = function (hook) {
    hook.beforeEach(function (md) {
      // 不要清空 mathStore：docsify 会对侧栏/封面也跑一遍 beforeEach，
      // 清空会让上一批占位符找不到公式
      return fixStrong(protectMath(fencedDivs(md)));
    });
    hook.afterEach(function (html) {
      return renderMath(html);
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
