/* ════════════════════════════════════════════════════════════
   流明 / LUMEN —— 全站光引擎
   光标 = 一颗小光点 + 一圈更小的光粒（速度越大越散，停下聚拢）
   所有响应只走 transform / opacity；指针停手即熄灯，空闲不跑帧。
   ════════════════════════════════════════════════════════════ */
(() => {
  "use strict";

  /* ───────── 站点外壳 ───────── */
  const NAV = [
    ["项目", "work/"],
    ["文章", "writing/"],
    ["荣誉", "honors/"],
    ["关于", "about/"]
  ];
  const root = document.documentElement.dataset.root || "./";

  function mountShell() {
    const header = document.querySelector("header.site");
    if (header && !header.dataset.built) {
      const here = document.documentElement.dataset.here || "";
      header.dataset.built = "1";
      header.innerHTML =
        `<a class="mark" href="${root}"><b>MXSTER</b><i>流明 / LUMEN</i></a>` +
        `<nav class="nav" aria-label="主导航">` +
        NAV.map(([label, href]) =>
          `<a href="${root}${href}"${href === here ? ' aria-current="page"' : ""}>${label}</a>`
        ).join("") +
        `</nav>` +
        `<span class="sig">IV · 2026</span>`;
    }
  }

  function mountFooter() {
    const f = document.querySelector("footer.site-foot");
    if (f && !f.dataset.built) {
      f.dataset.built = "1";
      f.innerHTML =
        `<span>© 2026 MXSTER · 流明 / LUMEN</span>` +
        `<span class="lamp-out"><i></i> 手写单文件 · 没有框架</span>` +
        `<span>PERSONAL SITE</span>`;
    }
  }

  /* ───────── 光场 DOM ───────── */
  function mountField() {
    if (document.getElementById("lamp")) return;
    const frag = document.createDocumentFragment();
    const add = (tag, id, cls) => {
      const el = document.createElement(tag);
      if (id) el.id = id;
      if (cls) el.className = cls;
      el.setAttribute("aria-hidden", "true");
      frag.appendChild(el);
      return el;
    };
    add("div", "lamp");
    add("div", "core");
    add("div", null, "vignette");
    add("div", "grain");
    document.body.prepend(frag);
  }

  mountShell();
  mountFooter();
  document.querySelectorAll("header.site").forEach(h => h.setAttribute("data-built", "1"));

  /* ───────── 能力检测 ───────── */
  const fine   = matchMedia("(hover: hover) and (pointer: fine)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const canLight = fine.matches && !reduce.matches;

  mountField();

  const lamp  = document.getElementById("lamp");
  const core  = document.getElementById("core");
  const hud   = document.getElementById("hud");
  const hudBar = document.getElementById("hudBar");
  const hudLux = document.getElementById("hudLux");
  const sitebar = document.querySelector("header.site");

  /* ───────── 单一点光源 ───────── */
  // 只有一个光点（#core）。靠近卡片时被吸进去，光点自己消失，由卡片承接亮度。
  const SNAP_IN   = 88;    // 进入吸附的距离
  const SNAP_OUT  = 1.7;   // 离开距离 = SNAP_IN * 1.7，做出迟滞，避免边界抖动
  const SNAP_PULL = 0.30;  // 吸附点从卡片边缘再往中心收的比例
  const snapRects = [];

  function collectSnapTargets() {
    snapRects.length = 0;
    document.querySelectorAll(".plate[data-light]").forEach(el => snapRects.push(el));
  }
  collectSnapTargets();

  /* ───────── 受光元件 ───────── */
  const targets = [];
  function collectTargets() {
    targets.length = 0;
    document.querySelectorAll("[data-light]").forEach(el => {
      targets.push({
        el, g: 0, shown: -1,
        radius: parseFloat(el.dataset.radius || 240),
        left: 0, right: 0, top: 0, bottom: 0,
        visible: false, isPlate: el.classList.contains("plate")
      });
    });
  }
  collectTargets();

  /* ───────── 状态 ───────── */
  const S = {
    px: innerWidth * .5, py: innerHeight * .42,
    x: innerWidth * .5,  y: innerHeight * .42,
    alive: false, down: false, lastMove: 0, frame: 0,
    snap: null, snapT: 0, born: 0
  };
  let raf = 0, idle = 0, needMeasure = true;
  const M = { gw: null, lr: null, gwx: 0, gwy: 0, lx: 0, ly: 0 };

  const glowWrap = document.getElementById("glowWrap") || document.querySelector(".glow-wrap");
  const glow = document.getElementById("glow");
  const latent = document.getElementById("latent");
  let gwVisible = true;

  function measure() {
    const sy = scrollY;
    for (const t of targets) {
      const b = t.el.getBoundingClientRect();
      t.left = b.left; t.right = b.right;
      t.top = b.top + sy; t.bottom = b.bottom + sy;
      t.visible = b.bottom > -80 && b.top < innerHeight + 80 && b.right > -140 && b.left < innerWidth + 140;
    }
    if (glowWrap) {
      M.gw = glowWrap.getBoundingClientRect();
      M.gwx = M.gw.left + scrollX; M.gwy = M.gw.top + sy;
      gwVisible = M.gw.bottom > -260 && M.gw.top < innerHeight + 260;
    }
    if (latent) {
      M.lr = latent.getBoundingClientRect();
      M.lx = M.lr.left + scrollX; M.ly = M.lr.top + sy;
    }
    for (const el of snapRects) {
      const b = el.getBoundingClientRect();
      el._r = {
        left: b.left, right: b.right, top: b.top, bottom: b.bottom,
        cx: b.left + b.width * .5, cy: b.top + b.height * .5
      };
    }
    needMeasure = false;
  }

  /* ───────── 主循环 ───────── */
  function paint(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (S.frame || now)) / 1000);
    S.frame = now;
    if (needMeasure) measure();

    // ── 磁吸判定：找离指针最近的卡片 ──
    let best = null, bestD = Infinity;
    for (const el of snapRects) {
      const r = el._r;
      if (!r) continue;
      const dx = S.px < r.left ? r.left - S.px : (S.px > r.right ? S.px - r.right : 0);
      const dy = S.py < r.top  ? r.top  - S.py : (S.py > r.bottom ? S.py - r.bottom : 0);
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = r; }
    }
    // 一旦吸住就放宽半径（迟滞），否则边界上会反复吸/脱
    const reach = (S.snap ? SNAP_IN * SNAP_OUT : SNAP_IN);
    const held = best && bestD <= reach ? best : null;

    // 光的目标点：没吸住就跟指针，吸住了滑进卡片（靠边缘的点再往中心收一点）
    let tx = S.px, ty = S.py;
    if (held) {
      const px2 = Math.min(held.right,  Math.max(held.left, S.px));
      const py2 = Math.min(held.bottom, Math.max(held.top,  S.py));
      tx = px2 + (held.cx - px2) * SNAP_PULL;
      ty = py2 + (held.cy - py2) * SNAP_PULL;
    }
    S.snap = held;

    // 光的惯性：被吸住时拉得更快，像被拽进去
    const ddx = tx - S.x, ddy = ty - S.y;
    const dist = Math.hypot(ddx, ddy);
    const follow = held ? 0.26 : 0.34;
    if (dist > 0.35) { S.x += ddx * follow; S.y += ddy * follow; }
    else { S.x = tx; S.y = ty; }

    // 吸附进度：进去稍快，出来稍慢
    const target = held ? 1 : 0;
    S.snapT += (target - S.snapT) * (held ? 0.18 : 0.12);
    if (S.snapT < 0.002) S.snapT = 0;

    const speed = Math.min(1, dist / 40);
    const iy = S.y + scrollY;

    lamp.style.transform = `translate3d(${S.x}px,${S.y}px,0)`;
    core.style.transform = `translate3d(${S.x}px,${S.y}px,0)`;

    // 吸附时光点消失，亮度交给卡片；脱离时原样回来
    const born = Math.min(1, (now - S.born) / 380);
    const k = S.snapT;
    core.style.opacity = (born * (1 - k)).toFixed(3);
    lamp.style.opacity = (born * (1 - k * 0.78)).toFixed(3);

    if (sitebar) {
      const qg = Math.round(S.x / 3) * 3;
      if (qg !== S._sgx) { S._sgx = qg; sitebar.style.setProperty("--gx", qg + "px"); }
    }

    // 受光元件
    let busy = false;
    for (const t of targets) {
      if (!t.visible) {
        if (t.g > 0.004) { t.g *= 0.55; busy = true; writeTarget(t, Math.round(t.g * 20) / 20); }
        continue;
      }
      const rx = S.x < t.left ? t.left : (S.x > t.right ? t.right : S.x);
      const ry = iy < t.top ? t.top : (iy > t.bottom ? t.bottom : iy);
      const dd = Math.hypot(S.x - rx, iy - ry);
      let near = 1 - dd / t.radius;
      near = near <= 0 ? 0 : near * near * (3 - 2 * near);

      t.g += (near - t.g) * (near > t.g ? 0.40 : 0.10);   // 快起慢落
      if (near > 0 || t.g > 0.004) busy = true;

      const q = Math.round(t.g * 20) / 20;
      if (q !== t.shown) { t.shown = q; writeTarget(t, q); }
    }

    // 大标题被点亮
    if (S.alive && glow && gwVisible && M.gw) {
      const gx = S.x + scrollX - M.gwx, gy = iy - M.gwy;
      const q2 = Math.round(gx / 8) * 8, q5 = Math.round(gy / 8) * 8;
      if (q2 !== S._gx || q5 !== S._gy) {
        S._gx = q2; S._gy = q5;
        const near = q2 > -240 && q2 < M.gw.width + 240 && q5 > -220 && q5 < M.gw.height + 220;
        if (near) {
          glow.style.setProperty("--lx", q2 + "px");
          glow.style.setProperty("--ly", q5 + "px");
        }
        if (near !== S._glowOn) {
          glow.style.setProperty("--lit", near ? "1" : "0");
          S._glowOn = near;
        }
      }
    }

    // 隐藏字显影
    if (S.alive && latent) {
      const sx = S.x + scrollX - M.lx, sy2 = iy - M.ly;
      const q3 = Math.round(sx / 12) * 12, q4 = Math.round(sy2 / 12) * 12;
      if (q3 !== S._lx || q4 !== S._ly) {
        S._lx = q3; S._ly = q4;
        const near = q3 >= -70 && q3 <= M.lr.width + 70 && q4 >= -70 && q4 <= M.lr.height + 70;
        if (near) {
          latent.style.setProperty("--lx", q3 + "px");
          latent.style.setProperty("--ly", q4 + "px");
        }
        latent.style.setProperty("--lit", near ? "1" : "0");
        if (near) exposureStep(dt);
      }
    }

    // 正文段落：被阅读光带起温度
    if (S.alive && proseParas.length) {
      const q6 = Math.round(iy / 24) * 24;
      if (q6 !== S._py) { S._py = q6; markProse(iy); }
    }

    if (hudLux) {
      const lux = 0.02 + speed * 2.2;
      hudLux.textContent = lux.toFixed(3) + " lx";
      if (hudBar) hudBar.style.width = Math.min(100, (lux / 2.4) * 100) + "%";
    }

    const moving = Math.hypot(S.px - S.x, S.py - S.y) > 0.45;
    if (moving || busy || now - S.lastMove < 400) {
      idle = 0; wake();
    } else if (++idle > 2) {
      S.alive = false;
      // 熄灭时把元素归到微环境光
      for (const t of targets) {
        if (t.g > 0) { t.g = 0; writeTarget(t, 0); }
      }
    }
  }

  const proseParas = Array.prototype.slice.call(document.querySelectorAll(".prose > p, .prose > h2, .prose > blockquote"));
  let lastLit = -1;
  function markProse(iy) {
    let best = -1, bestD = 260;
    for (let i = 0; i < proseParas.length; i++) {
      const r = proseParas[i].getBoundingClientRect();
      if (r.bottom < -60 || r.top > innerHeight + 60) continue;
      const d = Math.abs(r.top + r.height / 2 - S.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best === lastLit) return;
    if (lastLit >= 0) proseParas[lastLit] && proseParas[lastLit].classList.remove("lit");
    if (best >= 0) proseParas[best].classList.add("lit");
    lastLit = best;
  }

  function writeTarget(t, q) {
    const s = t.el.style;
    s.setProperty("--g", q);
    if (t.isPlate) {
      s.setProperty("--gx", (S.x - t.left) + "px");
      s.setProperty("--gy", (S.y + scrollY - t.top) + "px");
    }
  }

  /* ───────── 显影计量 ───────── */
  const expoBar = document.getElementById("expoBar");
  const expoLabel = document.getElementById("expoLabel");
  let exposure = 0, found = false, lastLabel = "";
  function exposureStep(dt) {
    if (found || !expoBar) return;
    exposure += dt;
    expoBar.style.width = Math.min(100, (exposure / 1.2) * 100) + "%";
    const l = exposure >= 1.2 ? "已显影" : (exposure < .01 ? "未显影" : "显影中 " + Math.round((exposure / 1.2) * 100) + "%");
    if (l !== lastLabel) { lastLabel = l; expoLabel.textContent = l; }
    if (exposure >= 1.2) {
      found = true;
      latent.classList.add("found");
      const cap = document.getElementById("latentCap");
      if (cap) cap.textContent = "你找到了这行字。它会一直留一点光。";
    }
  }

  /* ───────── 唤醒 ───────── */
  function wake() { if (!raf && canLight) raf = requestAnimationFrame(paint); }

  /* ───────── 事件 ───────── */
  function activate(x, y) {
    S.x = S.px = x; S.y = S.py = y;
    S.snap = null; S.snapT = 0; S.born = performance.now();
    core.style.transform = `translate3d(${x}px,${y}px,0)`;
    lamp.style.transform = `translate3d(${x}px,${y}px,0)`;
    core.style.opacity = 0; lamp.style.opacity = 0;   // 交给首帧的淡入，避免闪一下
    document.body.classList.add("has-light");
    lamp.classList.add("on"); core.classList.add("on");
    hud && hud.classList.add("on");
    S.alive = true;
    measure();
  }

  addEventListener("pointermove", e => {
    if (!canLight || e.pointerType === "touch") return;
    if (!S.alive) activate(e.clientX, e.clientY);
    S.px = e.clientX; S.py = e.clientY;
    S.lastMove = performance.now();
    if (needMeasure) measure();
    wake();
  }, { passive: true });

  addEventListener("pointerdown", () => {
    if (!S.alive) return;
    core.animate(
      [{ transform: core.style.transform + " scale(1)", opacity: 1 },
       { transform: core.style.transform + " scale(2.6)", opacity: .85 },
       { transform: core.style.transform + " scale(1)", opacity: 1 }],
      { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" }
    );
    S.lastMove = performance.now();
    wake();
  }, { passive: true });

  document.addEventListener("pointerleave", () => { S.alive = false; }, { passive: true });
  addEventListener("scroll", () => { needMeasure = true; if (S.alive) wake(); }, { passive: true });
  addEventListener("resize", () => { needMeasure = true; if (S.alive) wake(); }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) S.alive = false; });

  /* 初始：不要一进来全黑 */
  document.querySelectorAll(".plate").forEach(el => {
    el.style.setProperty("--g", "0.07");
    el.style.setProperty("--gx", "90px");
    el.style.setProperty("--gy", "110px");
  });
  document.querySelectorAll(".row,.hcol li").forEach(el => el.style.setProperty("--g", "0.10"));

  measure();

  /* ───────── 阅读进度 ───────── */
  const bar = document.getElementById("progress");
  if (bar) {
    const tick = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%";
    };
    addEventListener("scroll", tick, { passive: true });
    tick();
  }
})();
