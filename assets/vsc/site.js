/*
 * site.js — 页面交互（原生 JS，无依赖）
 * 主题切换 / 逐字入场 / 滚动出现 / 导航高亮 / 阅读进度 / 数字滚动 / 控制台彩蛋。
 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ?static：截图 / 演示时直接把所有入场动画定格到终态 */
  if (/(?:^|[?&])static(?:[=&]|$)/.test(location.search)) {
    document.documentElement.classList.add('no-anim');
    reduce = true;
  }
  /* static 模式：DOM 解析完就直接把数字写入终态 */
  if (reduce) {
    document.addEventListener('DOMContentLoaded', function () {
      $$("[data-count]").forEach(function (el) {
        el.textContent = String(parseInt(el.getAttribute('data-count'), 10)).padStart(2, '0');
      });
    });
  }

  /* ── 主题 ─────────────────────────────────────────────────────────── */

  var KEY = 'mxster-theme';
  var light = document.documentElement.classList.contains('theme-light');

  function applyTheme(isLight, persist) {
    light = isLight;
    document.documentElement.classList.toggle('theme-light', isLight);
    var meta = $('meta[name="theme-color"]');
    if (meta) { meta.setAttribute('content', isLight ? '#f8f8f8' : '#181818'); }
    if (window.__vscHero) { window.__vscHero.setTheme(!isLight); }
    if (persist) {
      try { localStorage.setItem(KEY, isLight ? 'light' : 'dark'); } catch (e) { /* 隐私模式 */ }
    }
  }

  var themeBtn = $('#themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () { applyTheme(!light, true); });
  }
  applyTheme(light, false);

  /* ── 首屏逐字入场 ─────────────────────────────────────────────────── */

  $$('[data-split]').forEach(function (node) {
    var text = node.textContent;
    node.textContent = '';
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = document.createElement('span');
      s.className = 'ch';
      s.textContent = ch;
      s.style.setProperty('--d', i);
      node.appendChild(s);
    });
  });

  function playTitle() {
    if (reduce) {
      $$('[data-split]').forEach(function (n) { n.classList.add('is-in'); });
      var m0 = $('.mark');
      if (m0) { m0.classList.add('is-in'); }
      return;
    }
    $$('[data-split]').forEach(function (node, idx) {
      var mark = node.closest('.mark');
      node.classList.add('is-in');
      if (mark) {
        setTimeout(function () { mark.classList.add('is-in'); }, 240);
      }
      /* 第二行整体晚 260ms，读起来有先后 */
      if (idx > 0 && !mark) {
        Array.prototype.forEach.call(node.children, function (ch, i) {
          ch.style.transitionDelay = (260 + i * 34) + 'ms';
        });
      }
    });
    var mark = $('.mark');
    if (mark && !mark.classList.contains('is-in')) {
      setTimeout(function () { mark.classList.add('is-in'); }, 240);
    }
  }

  /* ── 首屏那行代码：解码动画（只在 ASCII 上跑，宽度稳定） ────────────── */

  var heroCode = $('#heroCode');
  var FINAL = 'const Mxster = () => "make it run";';
  var GLYPHS = '.:;01=%*#@';

  function decode() {
    if (!heroCode) { return; }
    if (reduce) { heroCode.textContent = FINAL; return; }
    var start = performance.now();
    var dur = 1100;
    function frame(now) {
      var p = Math.min(1, (now - start) / dur);
      var settled = Math.floor(p * FINAL.length);
      var out = '';
      for (var i = 0; i < FINAL.length; i++) {
        var ch = FINAL[i];
        out += (i < settled || ch === ' ') ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      heroCode.textContent = out;
      if (p < 1) { requestAnimationFrame(frame); } else { heroCode.textContent = FINAL; }
    }
    requestAnimationFrame(frame);
  }

  /* ── 代码卡片逐行 ─────────────────────────────────────────────────── */

  function typeCode() {
    var lines = $$('#profileCode li').filter(function (li) { return !li.classList.contains('caret-line'); });
    if (reduce) {
      lines.forEach(function (li) { li.classList.add('on'); });
      return;
    }
    lines.forEach(function (li, i) {
      setTimeout(function () { li.classList.add('on'); }, 380 + i * 65);
    });
  }

  /* ── 滚动：出现 / 导航高亮 / 进度条 ───────────────────────────────── */

  var revealIO = null;
  if ('IntersectionObserver' in window) {
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) { return; }
        en.target.classList.add('is-in');
        revealIO.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    $$('[data-reveal]').forEach(function (el) { revealIO.observe(el); });

    var heroIO = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        playTitle();
        decode();
        typeCode();
        heroIO.disconnect();
      }
    }, { threshold: 0.25 });
    var hero = $('.hero');
    if (hero) { heroIO.observe(hero); } else { playTitle(); }
  } else {
    $$('[data-reveal]').forEach(function (el) { el.classList.add('is-in'); });
    playTitle();
    decode();
    typeCode();
  }

  var scrim = $('.bg-scrim');
  var navLinks = $$('.nav a[data-spy]');
  var secs = $$('main section[id]');
  var bar = $('#scrollBar');
  var ticking = false;

  function onScroll() {
    if (ticking) { return; }
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || document.documentElement.scrollTop;
      if (scrim) {
        /* 0 → 0.94，用一个视口的高度走完；再往下保持 */
        var vh = window.innerHeight || 800;
        var k = Math.min(1, Math.max(0, y / (vh * 0.9)));
        scrim.style.opacity = (k * k * (3 - 2 * k) * 0.94).toFixed(3);
      }
      if (bar) {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.width = (max > 0 ? Math.min(100, (y / max) * 100) : 0) + '%';
      }
      var current = '';
      for (var i = 0; i < secs.length; i++) {
        if (secs[i].offsetTop - 140 <= y) { current = secs[i].id; }
      }
      navLinks.forEach(function (a) {
        a.classList.toggle('is-current', a.getAttribute('data-spy') === current);
      });
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();

  /* 平滑滚动：reduce 或 static 模式直接落位 */
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href').slice(1);
      var target = id ? document.getElementById(id) : null;
      if (!target) { return; }
      e.preventDefault();
      var top = target.getBoundingClientRect().top + window.scrollY - 56;
      window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
      if (history.replaceState) { history.replaceState(null, '', '#' + id); }
    });
  });

  /* ── 数字滚动 ─────────────────────────────────────────────────────── */

  var counted = false;
  function countUp() {
    if (counted) { return; }
    counted = true;
    $$('[data-count]').forEach(function (el) {
      var target = parseInt(el.getAttribute('data-count'), 10) || 0;
      if (reduce) { el.textContent = String(target).padStart(2, '0'); return; }
      var start = performance.now();
      var dur = 820;
      function step(now) {
        var p = Math.min(1, (now - start) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * e)).padStart(2, '0');
        if (p < 1) { requestAnimationFrame(step); }
      }
      requestAnimationFrame(step);
    });
  }
  if ('IntersectionObserver' in window) {
    var cIO = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { countUp(); cIO.disconnect(); }
    }, { threshold: 0.35 });
    var stats = $('.hero-stats') || $('.hstats');
    if (stats) { cIO.observe(stats); }
  } else {
    countUp();
  }

  /* ── 荣誉条：复制一份接成无缝循环 ─────────────────────────────────── */

  $$('.ribbon-track').forEach(function (track) {
    track.innerHTML += track.innerHTML;
  });

  /* ── 控制台 ───────────────────────────────────────────────────────── */

  try {
    console.log(
      '%c</> Mxster%c  让想法跑起来\n%c静态站点 · 无框架 · 无构建 · 背景取自 VS Code 官网首页\n',
      'color:#0078D4;font-weight:600', 'color:#9D9D9D',
      'color:#6E7681'
    );
  } catch (e) { /* 忽略 */ }
})();
