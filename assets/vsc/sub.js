/*
 * sub.js — 子页面交互
 * 顶栏注入 / 主题 / 阅读进度 / 个人信息清理
 */
(function () {
  'use strict';

  /* ── 主题 ─────────────────────────────────────────────────────────── */

  var KEY = 'mxster-theme';
  function getLight() {
    try { var t = localStorage.getItem(KEY); return t ? t === 'light' : (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches); } catch (e) { return false; }
  }
  function applyTheme(light, persist) {
    document.documentElement.classList.toggle('theme-light', light);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) { meta.setAttribute('content', light ? '#ebebeb' : '#181818'); }
    if (persist) { try { localStorage.setItem(KEY, light ? 'light' : 'dark'); } catch (e) {} }
  }
  var light = getLight();
  applyTheme(light, false);

  /* ── 顶栏注入 ─────────────────────────────────────────────────────── */

  function buildHeader() {
    var root = (document.documentElement.getAttribute('data-root') || '../');
    var h = document.querySelector('header.site');
    if (!h) { return; }
    h.classList.add('subbar');
    h.innerHTML =
      '<div style="display:flex;align-items:center;gap:14px;width:100%;max-width:1180px;margin:0 auto;padding-inline:clamp(20px,4.4vw,52px)">' +
        '<a href="' + root + '" style="display:flex;align-items:center;gap:7px;text-decoration:none;flex:0 0 auto">' +
          '<span style="font-family:\'Cascadia Code\',Consolas,monospace;font-size:13px;font-weight:600;color:#0078D4;letter-spacing:-0.06em">&lt;/&gt;</span>' +
          '<span style="font-size:13px;font-weight:600;color:inherit">Mxster</span>' +
        '</a>' +
        '<nav style="display:flex;align-items:center;gap:2px;margin-left:auto">' +
          '<a href="' + root + 'work/" class="__nh">项目</a>' +
          '<a href="' + root + 'writing/" class="__nh">文章</a>' +
          '<a href="' + root + 'honors/" class="__nh">荣誉</a>' +
          '<a href="' + root + 'about/" class="__nh">关于</a>' +
        '</nav>' +
        '<button id="__themeBtn" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;background:none;cursor:pointer;border-radius:4px;color:inherit;opacity:0.82" title="切换深色/浅色" aria-label="切换主题"><span class="codicon codicon-color-mode" style="font-family:codicon;font-style:normal;font-size:14px"></span></button>' +
        '<a href="https://github.com/Mxster-dll" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:4px;text-decoration:none;color:inherit;opacity:0.82" aria-label="GitHub"><span class="codicon codicon-github-inverted" style="font-family:codicon;font-style:normal;font-size:14px"></span></a>' +
      '</div>';

    /* nav link style */
    var style = document.createElement('style');
    style.textContent = '.__nh{padding:5px 10px;border-radius:4px;font-size:12px;color:inherit;text-decoration:none;opacity:0.75;transition:opacity 120ms}.__nh:hover{opacity:1;text-decoration:none}';
    document.head.appendChild(style);

    var btn = document.getElementById('__themeBtn');
    if (btn) {
      btn.addEventListener('click', function () { light = !light; applyTheme(light, true); });
    }
    applyTheme(light, false);
  }

  /* ── 阅读进度 ─────────────────────────────────────────────────────── */

  function initProgress() {
    var bar = document.getElementById('progress');
    if (!bar) { return; }
    function update() {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      bar.style.width = pct + '%';
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }


  /* ── 顶栏宽度色块修复 ─────────────────────────────────────────────── */
  function bodySidePad() {
    /* lumen.js 有时把 body padding 置为 0，把顶栏高度补回去 */
    if (parseInt(getComputedStyle(document.body).paddingTop, 10) < 44) {
      document.body.style.paddingTop = '48px';
    }
  }

  /* ── 页脚注入 ─────────────────────────────────────────────────────── */

  function buildFooter() {
    var root = (document.documentElement.getAttribute('data-root') || '../');
    var f = document.querySelector('footer.site-foot');
    if (!f) { return; }
    f.innerHTML =
      '<div style="max-width:1180px;margin:0 auto;padding-inline:clamp(20px,4.4vw,52px);display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding-block:20px;font-size:11px;color:#6e7681">' +
        '<span style="font-family:\'Cascadia Code\',Consolas,monospace;color:#0078D4">&lt;/&gt;</span>' +
        '<span>写下去，比写得好更重要。</span>' +
        '<span style="margin-left:auto;font-family:\'Cascadia Code\',Consolas,monospace;font-size:9px;letter-spacing:0.14em">© 2026 MXSTER</span>' +
        '<a href="' + root + '" style="font-family:\'Cascadia Code\',Consolas,monospace;font-size:9px;letter-spacing:0.16em;color:#6e7681;text-decoration:none">TOP ↑</a>' +
      '</div>';
  }

  /* ── 执行 ─────────────────────────────────────────────────────────── */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      buildHeader();
      buildFooter();
      initProgress();
      bodySidePad();
    });
  } else {
    buildHeader();
    buildFooter();
    initProgress();
    bodySidePad();
  }
})();
