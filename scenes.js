/* ==========================================================================
   Focus Timer – scenes.js
   "Living Scenes": original, procedurally drawn animated backgrounds.
   Pure Canvas 2D — no image files, no network — so it works offline and when
   index.html is opened straight from disk (file://).

   Each scene draws three layers:
     back  (static, pre-rendered once per resize)  – sky, moon, far details
     mid   (animated, drawn every frame)            – stars, aurora, clouds…
     front (static, pre-rendered once per resize)  – mountains, city, water
     top   (animated, drawn every frame)            – mist, shimmer, lights…

   Public API (window.FocusScenes):
     list                     [{ id, name, grade }]  grade: 'paper' (bright) | 'ink' (dark)
     create(canvas)           → controller { show(id), hide(), current() }
     thumbnail(id)            → data: URL preview (cached)
     thumbnailAsync(id, cb)   → same, generated without blocking first paint
   ========================================================================== */
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  /* ---------- Small helpers ---------- */

  /** Deterministic pseudo-random generator, so a scene looks the same every time. */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /** Stable 0..1 value for an integer (used for timed events like shooting stars). */
  function hash1(n) {
    let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function vGrad(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach((s) => g.addColorStop(s[0], s[1]));
    return g;
  }

  function softGlow(ctx, x, y, r, rgb, alpha) {
    if (r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(0.4, 'rgba(' + rgb + ',' + (alpha * 0.35) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** Relative screen area vs. 1080p, used to scale particle counts. */
  function areaScale(w, h) {
    return Math.max(0.12, (w * h) / (1920 * 1080));
  }

  /** Soft elliptical blob sprite (mist, clouds, streaks). */
  function ellipseSprite(w, h, rgb, alpha) {
    const c = makeCanvas(w, h);
    const g = c.getContext('2d');
    g.translate(w / 2, h / 2);
    g.scale(w / 2, h / 2);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    gr.addColorStop(0.55, 'rgba(' + rgb + ',' + (alpha * 0.45) + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    return c;
  }

  /** Natural mountain silhouette: smooth octaves blended with "ridged" octaves for peaks. */
  function ridge(rand, w, baseY, amp, freq, rough) {
    const step = Math.max(2, w / 360);
    const oct = 5;
    const ph = [];
    for (let o = 0; o < oct; o++) ph.push(rand() * TAU);
    const pts = [];
    for (let x = -step; x <= w + step * 2; x += step) {
      let smooth = 0;
      let ridged = 0;
      let a = 1;
      let f = (freq * TAU) / w;
      let norm = 0;
      for (let o = 0; o < oct; o++) {
        const s = Math.sin(x * f + ph[o]);
        smooth += s * a;
        ridged += (1 - Math.abs(s)) * a;
        norm += a;
        a *= rough;
        f *= 2.03;
      }
      smooth /= norm;
      ridged /= norm;
      const v = smooth * 0.55 + (ridged * 2 - 1) * 0.45;
      pts.push([x, baseY - v * amp]);
    }
    return pts;
  }

  function ridgeY(pts, x) {
    const step = pts[1][0] - pts[0][0];
    let i = Math.round((x - pts[0][0]) / step);
    i = Math.max(0, Math.min(pts.length - 1, i));
    return pts[i][1];
  }

  function fillRidge(ctx, pts, bottom, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], bottom);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[pts.length - 1][0], bottom);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function strokeRidge(ctx, pts, color, lw) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  /** Layered pine tree silhouette. */
  function pine(ctx, x, yBase, hgt, color) {
    const w = hgt * 0.44;
    ctx.fillStyle = color;
    ctx.fillRect(x - hgt * 0.025, yBase - hgt * 0.14, hgt * 0.05, hgt * 0.15);
    ctx.beginPath();
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const bottomY = yBase - hgt * (0.1 + i * 0.21);
      const topY = Math.max(yBase - hgt, bottomY - hgt * 0.42);
      const tw = w * (1 - i * 0.21);
      ctx.moveTo(x - tw / 2, bottomY);
      ctx.lineTo(x, topY);
      ctx.lineTo(x + tw / 2, bottomY);
      ctx.closePath();
    }
    ctx.fill();
  }

  let STAR_SPRITE = null;
  function starSprite() {
    if (STAR_SPRITE) return STAR_SPRITE;
    const c = makeCanvas(32, 32);
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.42, 'rgba(205,218,255,0.22)');
    gr.addColorStop(1, 'rgba(205,218,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    STAR_SPRITE = c;
    return c;
  }

  function makeStars(rand, w, yMax, count, k) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const big = rand() < 0.08;
      list.push({
        x: rand() * w,
        y: Math.pow(rand(), 1.25) * yMax,
        r: (big ? 1.5 + rand() * 1.6 : 0.5 + rand() * 0.9) * k,
        a: big ? 0.75 + rand() * 0.25 : 0.25 + rand() * 0.55,
        tw: 0.4 + rand() * 1.8,
        ph: rand() * TAU
      });
    }
    return list;
  }

  function drawStars(ctx, stars, t) {
    const spr = starSprite();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const a = s.a * (0.6 + 0.4 * Math.sin(t * s.tw + s.ph));
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      const d = s.r * 5;
      ctx.drawImage(spr, s.x - d / 2, s.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  /** Moon with soft halo; `crescent` (0..1) carves the shadow side out. */
  function drawMoon(ctx, x, y, r, crescent) {
    softGlow(ctx, x, y, r * 11, '180,190,255', 0.07);
    softGlow(ctx, x, y, r * 3.4, '225,228,255', 0.14);
    const s = Math.ceil(r * 2 + 6);
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    const cx = s / 2;
    const gr = g.createRadialGradient(cx - r * 0.3, cx - r * 0.3, r * 0.1, cx, cx, r);
    gr.addColorStop(0, '#fffdf4');
    gr.addColorStop(1, '#e4e0f4');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cx, r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(160,160,200,0.18)';
    [[-0.3, 0.2, 0.22], [0.25, -0.1, 0.15], [0.05, 0.42, 0.12]].forEach((p) => {
      g.beginPath();
      g.arc(cx + p[0] * r, cx + p[1] * r, p[2] * r, 0, TAU);
      g.fill();
    });
    if (crescent) {
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(cx + r * crescent, cx - r * 0.18, r * 0.96, 0, TAU);
      g.fill();
    }
    ctx.drawImage(c, x - cx, y - cx);
  }

  /** Two copies per row so the band always covers the screen while drifting. */
  function drawDrifting(ctx, list, spr, t, w, h) {
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const mw = w * m.wk;
      const mh = h * m.hk;
      ctx.globalAlpha = m.a;
      for (let j = 0; j < 2; j++) {
        const p = (((m.x0 + j * 0.5 + t * m.sp) % 1) + 1) % 1;
        const x = p * (w + mw) - mw;
        ctx.drawImage(spr, x, m.y - mh / 2, mw, mh);
      }
    }
    ctx.globalAlpha = 1;
  }

  function shootingStar(ctx, t, w, h, k, period) {
    const n = Math.floor(t / period);
    const local = t - n * period;
    const start = hash1(n * 7 + 1) * (period - 1.5);
    const dur = 0.9;
    if (local < start || local > start + dur) return;
    const p = (local - start) / dur;
    const x0 = w * (0.15 + hash1(n * 7 + 2) * 0.6);
    const y0 = h * (0.06 + hash1(n * 7 + 3) * 0.22);
    const len = Math.min(w, h) * 0.32;
    const ang = 0.38 + hash1(n * 7 + 4) * 0.35;
    const dir = hash1(n * 7 + 5) < 0.5 ? -1 : 1;
    const dx = Math.cos(ang) * dir;
    const dy = Math.sin(ang);
    const hx = x0 + dx * len * p;
    const hy = y0 + dy * len * p;
    const tail = len * 0.35 * Math.min(1, p * 3);
    const a = Math.min(1, p * 6) * (1 - p);
    const g = ctx.createLinearGradient(hx, hy, hx - dx * tail, hy - dy * tail);
    g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(1, 1.6 * k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - dx * tail, hy - dy * tail);
    ctx.stroke();
  }

  function drawBird(ctx, x, y, s, flap, color, lw) {
    const wy = s * (0.12 + 0.48 * (flap * 0.5 + 0.5));
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s, y - wy);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.08, x, y + s * 0.12);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.08, x + s, y - wy);
    ctx.stroke();
  }

  /* ---------- Scene definitions ---------- */

  const SCENES = {};
  function defineScene(id, name, def) {
    def.id = id;
    def.name = name;
    SCENES[id] = def;
  }

  /* 1. Midnight Peaks — starry ridges, crescent moon, drifting valley mist. */
  defineScene('peaks', 'Midnight Peaks', {
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.45, u / 1080);
      b.fillStyle = vGrad(b, 0, h, [[0, '#050818'], [0.42, '#0f1838'], [0.66, '#262c5e'], [0.8, '#433a74'], [1, '#433a74']]);
      b.fillRect(0, 0, w, h);

      // Milky way: soft haze plus fine dust along a diagonal band
      for (let i = 0; i < 7; i++) {
        const tt = i / 6;
        softGlow(b, w * (0.05 + tt * 0.9), h * (0.62 - tt * 0.5), u * (0.22 + rand() * 0.12), i % 2 ? '150,140,230' : '120,160,240', 0.05);
      }
      const dust = Math.round(700 * areaScale(w, h));
      b.fillStyle = '#dfe6ff';
      for (let i = 0; i < dust; i++) {
        const tt = rand();
        const off = (rand() + rand() + rand() - 1.5) * h * 0.09;
        const s = (0.6 + rand() * 0.9) * k;
        b.globalAlpha = 0.06 + rand() * 0.2;
        b.fillRect(tt * w, h * (0.62 - tt * 0.5) + off, s, s);
      }
      b.globalAlpha = 1;
      drawMoon(b, w * 0.78, h * 0.19, u * 0.034, 0.42);

      const ranges = [
        { base: 0.58, amp: 0.15, freq: 1.4, rough: 0.5, color: '#383c70', rim: 'rgba(190,190,255,0.10)', haze: 'rgba(130,120,200,0.22)' },
        { base: 0.67, amp: 0.14, freq: 1.9, rough: 0.48, color: '#272a56', rim: 'rgba(170,170,240,0.08)', haze: 'rgba(95,90,170,0.2)' },
        { base: 0.77, amp: 0.12, freq: 1.2, rough: 0.52, color: '#191a3b', rim: 'rgba(150,150,220,0.06)', haze: 'rgba(60,58,125,0.18)' },
        { base: 0.9, amp: 0.09, freq: 1.6, rough: 0.5, color: '#0a0b1f', rim: null, haze: null }
      ];
      ranges.forEach((r) => {
        const pts = ridge(rand, w, h * r.base, h * r.amp, r.freq, r.rough);
        fillRidge(f, pts, h, r.color);
        if (r.rim) strokeRidge(f, pts, r.rim, Math.max(1, k * 1.4));
        if (r.haze) {
          f.fillStyle = vGrad(f, h * r.base, h * (r.base + 0.14), [[0, 'rgba(0,0,0,0)'], [1, r.haze]]);
          f.fillRect(0, h * r.base, w, h * 0.14);
        }
      });

      return {
        k,
        stars: makeStars(rand, w, h * 0.72, Math.round(260 * areaScale(w, h)) + 30, k),
        mistSpr: ellipseSprite(512, 80, '175,170,235', 0.9),
        mist: [
          { y: h * 0.64, sp: 0.006, a: 0.11, x0: rand(), wk: 1.1, hk: 0.13 },
          { y: h * 0.74, sp: -0.004, a: 0.09, x0: rand(), wk: 0.9, hk: 0.12 },
          { y: h * 0.85, sp: 0.008, a: 0.08, x0: rand(), wk: 1.3, hk: 0.14 }
        ]
      };
    },
    mid(ctx, s, t, w, h) {
      drawStars(ctx, s.stars, t);
      shootingStar(ctx, t, w, h, s.k, 11);
    },
    top(ctx, s, t, w, h) {
      drawDrifting(ctx, s.mist, s.mistSpr, t, w, h);
    }
  });

  /* 2. Northern Lights — rippling aurora curtains above snowy pine hills. */
  defineScene('aurora', 'Northern Lights', {
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.45, u / 1080);
      b.fillStyle = vGrad(b, 0, h, [[0, '#020510'], [0.38, '#041726'], [0.62, '#0a2a35'], [0.78, '#14404a'], [1, '#14404a']]);
      b.fillRect(0, 0, w, h);
      softGlow(b, w * 0.5, h * 0.75, u * 0.9, '40,180,160', 0.1);

      // Aurora is rendered at quarter resolution and scaled up: soft and cheap
      const aw = Math.max(32, Math.round(w / 4));
      const ah = Math.max(20, Math.round(h / 4));
      const buf = makeCanvas(aw, ah);
      const curtain = (rgb, topRgb) => {
        const c = makeCanvas(2, 128);
        const g = c.getContext('2d');
        const gr = g.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0, 'rgba(' + topRgb + ',0)');
        gr.addColorStop(0.45, 'rgba(' + topRgb + ',0.22)');
        gr.addColorStop(0.82, 'rgba(' + rgb + ',0.85)');
        gr.addColorStop(0.92, 'rgba(' + rgb + ',0.95)');
        gr.addColorStop(1, 'rgba(' + rgb + ',0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 2, 128);
        return c;
      };
      const ribbons = [
        { spr: curtain('90,255,170', '120,140,255'), base: 0.34, amp: 0.07, hgt: 0.26, k1: 0.9, k2: 2.3, s1: 0.018, s2: -0.031, a: 0.85 },
        { spr: curtain('70,235,220', '160,120,255'), base: 0.27, amp: 0.05, hgt: 0.2, k1: 1.4, k2: 3.1, s1: -0.022, s2: 0.027, a: 0.55 },
        { spr: curtain('190,120,255', '255,120,200'), base: 0.21, amp: 0.04, hgt: 0.15, k1: 1.1, k2: 2.7, s1: 0.012, s2: 0.02, a: 0.35 }
      ];
      ribbons.forEach((r) => {
        r.p1 = rand() * TAU;
        r.p2 = rand() * TAU;
        r.p3 = rand() * TAU;
        r.p4 = rand() * TAU;
      });

      // Far snowy ridge with small pines
      const far = ridge(rand, w, h * 0.74, h * 0.035, 1.3, 0.45);
      fillRidge(f, far, h, '#16303a');
      strokeRidge(f, far, 'rgba(180,230,240,0.12)', Math.max(1, k * 1.4));
      const farTrees = Math.round(w / (u * 0.016));
      for (let i = 0; i < farTrees; i++) {
        const x = rand() * w;
        if (rand() < 0.35) continue;
        const th = h * (0.018 + rand() * 0.03);
        pine(f, x, ridgeY(far, x) + th * 0.15, th, '#0b1d25');
      }

      // Near snow hill and big pines framing the sides
      const near = ridge(rand, w, h * 0.86, h * 0.04, 0.9, 0.4);
      fillRidge(f, near, h, vGrad(f, h * 0.8, h, [[0, '#1f3d48'], [1, '#0d1c24']]));
      strokeRidge(f, near, 'rgba(200,240,250,0.16)', Math.max(1, k * 1.6));
      const nearCount = Math.round(w / (u * 0.045));
      for (let i = 0; i < nearCount; i++) {
        const side = rand() < 0.5 ? rand() * 0.3 : 0.7 + rand() * 0.3;
        const x = side * w;
        const th = h * (0.08 + rand() * 0.15);
        pine(f, x, ridgeY(near, x) + th * 0.08, th, '#040b10');
      }

      return {
        k,
        stars: makeStars(rand, w, h * 0.7, Math.round(200 * areaScale(w, h)) + 25, k),
        buf,
        bctx: buf.getContext('2d'),
        aw,
        ah,
        ribbons,
        snowGlow: null
      };
    },
    mid(ctx, s, t, w, h) {
      drawStars(ctx, s.stars, t);
      const g = s.bctx;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.clearRect(0, 0, s.aw, s.ah);
      g.globalCompositeOperation = 'lighter';
      const step = 2;
      for (let ri = 0; ri < s.ribbons.length; ri++) {
        const r = s.ribbons[ri];
        for (let x = 0; x < s.aw; x += step) {
          const X = x / s.aw;
          const yb = (r.base + r.amp * (0.6 * Math.sin(X * r.k1 * TAU + t * r.s1 * TAU + r.p1) +
            0.4 * Math.sin(X * r.k2 * TAU + t * r.s2 * TAU + r.p2))) * s.ah;
          const H = r.hgt * s.ah * (0.65 + 0.35 * Math.sin(X * 5.3 + t * 0.21 + r.p3));
          const ray = 0.5 + 0.5 * Math.sin(X * 41 + t * 0.7 + r.p4) * Math.sin(X * 17 - t * 0.33);
          const env = 0.55 + 0.45 * Math.sin(X * TAU * 0.8 + r.p3 + t * 0.02);
          const a = r.a * (0.3 + 0.7 * ray * ray) * env;
          if (a < 0.02) continue;
          g.globalAlpha = Math.min(1, a);
          g.drawImage(r.spr, x, yb - H, step + 0.6, H * 1.08);
        }
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(s.buf, 0, 0, w, h);
      ctx.restore();
    },
    top(ctx, s, t, w, h) {
      // Aurora light softly reflected on the snow
      if (!s.snowGlow || s.snowGlowCtx !== ctx || s.snowGlowH !== h) {
        s.snowGlow = vGrad(ctx, h * 0.72, h, [[0, 'rgba(80,255,190,0)'], [0.5, 'rgba(80,255,190,1)'], [1, 'rgba(80,255,190,0.4)']]);
        s.snowGlowCtx = ctx;
        s.snowGlowH = h;
      }
      ctx.globalAlpha = 0.05 + 0.03 * Math.sin(t * 0.25);
      ctx.fillStyle = s.snowGlow;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.globalAlpha = 1;
    }
  });

  /* 3. Golden Lake — sunset over still water, shimmering reflection, gliding birds. */
  defineScene('lake', 'Golden Lake', {
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.45, u / 1080);
      const H = h * 0.6;
      b.fillStyle = vGrad(b, 0, H, [[0, '#1a1f4d'], [0.32, '#47306a'], [0.6, '#9a4569'], [0.82, '#df735d'], [1, '#f7b267']]);
      b.fillRect(0, 0, w, H + 2);
      b.fillStyle = '#f7b267';
      b.fillRect(0, H, w, h - H);

      const sx = w * 0.56;
      const sy = H - u * 0.015;
      const sr = u * 0.055;
      softGlow(b, sx, sy, u * 0.75, '255,150,90', 0.28);
      softGlow(b, sx, sy, u * 0.25, '255,205,140', 0.55);
      b.fillStyle = '#ffe6b8';
      b.beginPath();
      b.arc(sx, sy, sr, 0, TAU);
      b.fill();

      const streak = ellipseSprite(256, 24, '255,190,170', 1);
      for (let i = 0; i < 6; i++) {
        const cy = H * (0.25 + rand() * 0.55);
        const cw = w * (0.2 + rand() * 0.35);
        b.globalAlpha = 0.16 + rand() * 0.2;
        b.drawImage(streak, rand() * w - cw / 2, cy, cw, u * (0.006 + rand() * 0.012));
      }
      b.globalAlpha = 1;

      // Hills on the horizon
      fillRidge(f, ridge(rand, w, H - h * 0.012, h * 0.03, 1.1, 0.45), H + 1, '#6a3456');
      fillRidge(f, ridge(rand, w, H - h * 0.004, h * 0.016, 2.2, 0.5), H + 1, '#4a2446');

      // Water
      f.fillStyle = vGrad(f, H, h, [[0, '#d2836a'], [0.06, '#9c5468'], [0.35, '#4a2a50'], [1, '#140e26']]);
      f.fillRect(0, H, w, h - H);
      f.save();
      f.translate(sx, H);
      f.scale(3.2, 1);
      softGlow(f, 0, 0, u * 0.18, '255,180,120', 0.35);
      f.restore();
      f.fillStyle = 'rgba(255,210,170,0.55)';
      f.fillRect(0, H - 0.5, w, Math.max(1, k));

      // Foreground shores and reeds
      f.fillStyle = '#0b0714';
      f.beginPath();
      f.moveTo(0, h * 0.84);
      f.quadraticCurveTo(w * 0.16, h * 0.86, w * 0.34, h);
      f.lineTo(0, h);
      f.closePath();
      f.fill();
      f.beginPath();
      f.moveTo(w, h * 0.9);
      f.quadraticCurveTo(w * 0.9, h * 0.93, w * 0.82, h);
      f.lineTo(w, h);
      f.closePath();
      f.fill();
      f.strokeStyle = '#0b0714';
      f.lineCap = 'round';
      for (let i = 0; i < 40; i++) {
        const left = rand() < 0.75;
        const x = left ? rand() * w * 0.26 : w * (0.86 + rand() * 0.14);
        const rh = h * (0.07 + rand() * 0.16);
        const lean = (rand() - 0.5) * u * 0.06;
        f.lineWidth = Math.max(1, k * (1.2 + rand() * 1.8));
        f.beginPath();
        f.moveTo(x, h + 2);
        f.quadraticCurveTo(x + lean * 0.3, h - rh * 0.6, x + lean, h - rh);
        f.stroke();
        if (rand() < 0.22) {
          f.fillStyle = '#0b0714';
          f.beginPath();
          f.ellipse(x + lean, h - rh - u * 0.012, Math.max(1.5, k * 2.6), u * 0.016, 0, 0, TAU);
          f.fill();
        }
      }

      const shimmer = [];
      for (let i = 0; i < 70; i++) {
        const p = i / 70;
        shimmer.push({
          y: H + Math.pow(p, 1.5) * (h - H) * 0.75 + 2,
          w0: u * (0.02 + p * 0.16) * (0.5 + rand()),
          ox: (rand() - 0.5) * u * 0.05 * (1 + p * 2),
          ph: rand() * TAU,
          sp: 1 + rand() * 1.6,
          a: (1 - p) * 0.6 + 0.08
        });
      }
      const ripples = [];
      for (let i = 0; i < 26; i++) {
        ripples.push({ y: H + Math.pow(rand(), 1.4) * (h - H), x0: rand(), len: 0.05 + rand() * 0.18, sp: 0.004 + rand() * 0.008, a: 0.04 + rand() * 0.07 });
      }
      const clouds = [];
      for (let i = 0; i < 4; i++) {
        clouds.push({ y: H * (0.18 + rand() * 0.45), x0: rand(), sp: 0.0025 + rand() * 0.004, wk: 0.35 + rand() * 0.4, hk: 0.05 + rand() * 0.05, a: 0.35 + rand() * 0.3 });
      }
      const birds = [];
      for (let i = 0; i < 3; i++) {
        birds.push({ off: rand() * 60, per: 46 + rand() * 20, y: H * (0.25 + rand() * 0.35), s: u * (0.008 + rand() * 0.006), ph: rand() * TAU });
      }
      return { k, u, H, sx, shimmer, ripples, clouds, birds, cloudSpr: ellipseSprite(512, 110, '255,175,165', 0.55) };
    },
    mid(ctx, s, t, w, h) {
      drawDrifting(ctx, s.clouds, s.cloudSpr, t, w, h);
      for (let i = 0; i < s.birds.length; i++) {
        const bd = s.birds[i];
        const p = ((t + bd.off) % bd.per) / bd.per;
        const x = -0.1 * w + p * 1.2 * w;
        const y = bd.y + Math.sin(t * 0.4 + bd.ph) * s.u * 0.012;
        drawBird(ctx, x, y, bd.s, Math.sin(t * 7 + bd.ph), 'rgba(40,18,40,0.75)', Math.max(1, s.k * 1.5));
      }
    },
    top(ctx, s, t, w) {
      ctx.fillStyle = 'rgb(255,214,165)';
      for (let i = 0; i < s.shimmer.length; i++) {
        const l = s.shimmer[i];
        ctx.globalAlpha = l.a * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * l.sp + l.ph)));
        const ww = l.w0 * (0.75 + 0.25 * Math.sin(t * 0.9 + l.ph * 2));
        ctx.fillRect(s.sx - ww / 2 + l.ox * Math.sin(t * 0.5 + l.ph), l.y, ww, Math.max(1, s.k * 1.6));
      }
      ctx.fillStyle = 'rgb(255,220,200)';
      for (let i = 0; i < s.ripples.length; i++) {
        const r = s.ripples[i];
        const x = ((r.x0 + t * r.sp) % 1) * (w * 1.2) - w * 0.1;
        ctx.globalAlpha = r.a;
        ctx.fillRect(x, r.y, r.len * w, Math.max(1, s.k));
      }
      ctx.globalAlpha = 1;
    }
  });

  /* 4. Lo-fi City — dusk skyline, windows switching on and off, blinking antennas. */
  defineScene('city', 'Lo-fi City', {
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.45, u / 1080);
      b.fillStyle = vGrad(b, 0, h, [[0, '#0a0820'], [0.38, '#1f1746'], [0.62, '#45286a'], [0.8, '#9b4479'], [0.92, '#d9687e'], [1, '#e88a7f']]);
      b.fillRect(0, 0, w, h);
      softGlow(b, w * 0.5, h * 0.95, u, '255,120,140', 0.18);
      drawMoon(b, w * 0.17, h * 0.17, u * 0.028, 0.5);

      const flick = [];
      const antennas = [];
      const layers = [
        { hMin: 0.16, hMax: 0.34, wMin: 0.035, wMax: 0.08, color: '#352a5c', win: 0, haze: 'rgba(230,110,140,0.2)' },
        { hMin: 0.22, hMax: 0.48, wMin: 0.04, wMax: 0.09, color: '#1f183f', win: 0.16, haze: 'rgba(200,90,130,0.12)' },
        { hMin: 0.28, hMax: 0.62, wMin: 0.05, wMax: 0.11, color: '#0d0a1f', win: 0.24, haze: null }
      ];
      layers.forEach((ly, li) => {
        let x = -rand() * u * 0.05;
        while (x < w) {
          const bw = u * (ly.wMin + rand() * (ly.wMax - ly.wMin));
          // Keep the nearest towers lower in the middle, behind the timer
          const calm = li === 2 && Math.abs((x + bw / 2) / w - 0.5) < 0.18 ? 0.62 : 1;
          const bh = h * (ly.hMin + rand() * (ly.hMax - ly.hMin)) * calm;
          const top = h - bh;
          f.fillStyle = ly.color;
          f.fillRect(x, top, bw, bh + 1);

          const roof = rand();
          if (roof < 0.25) {
            f.fillRect(x + bw * 0.2, top - bh * 0.05, bw * 0.6, bh * 0.05 + 1);
          } else if (roof < 0.45 && li > 0) {
            const ax = x + bw * (0.3 + rand() * 0.4);
            const ahh = u * (0.03 + rand() * 0.05);
            f.fillRect(ax - Math.max(0.75, k), top - ahh, Math.max(1.5, k * 2), ahh);
            antennas.push({ x: ax, y: top - ahh, ph: rand() * TAU, sp: 1.2 + rand() * 1.2 });
          } else if (roof < 0.6 && li > 0) {
            const tw = bw * 0.28;
            const th = tw * 0.8;
            const tx = x + bw * (0.15 + rand() * 0.5);
            const legH = tw * 0.35;
            f.fillRect(tx, top - th - legH, tw, th);
            f.fillRect(tx + tw * 0.1, top - legH, Math.max(1, k * 1.5), legH);
            f.fillRect(tx + tw * 0.85, top - legH, Math.max(1, k * 1.5), legH);
            f.beginPath();
            f.moveTo(tx - tw * 0.05, top - th - legH);
            f.lineTo(tx + tw / 2, top - th - legH - tw * 0.3);
            f.lineTo(tx + tw * 1.05, top - th - legH);
            f.closePath();
            f.fill();
          }

          if (ly.win > 0) {
            const ww = Math.max(1.5, u * 0.0065);
            const wh = Math.max(2, u * 0.009);
            const gx = ww * 1.25;
            const gy = wh;
            const padX = bw * 0.12;
            const cols = Math.max(1, Math.floor((bw - padX * 2 + gx) / (ww + gx)));
            const startX = x + (bw - (cols * ww + (cols - 1) * gx)) / 2;
            for (let wy = top + wh * 1.6; wy < h - wh; wy += wh + gy) {
              for (let c = 0; c < cols; c++) {
                const wx = startX + c * (ww + gx);
                const roll = rand();
                const warm = rand() < 0.8;
                const color = warm ? (rand() < 0.3 ? '255,170,90' : '255,206,130') : '150,205,255';
                if (roll < 0.03) {
                  flick.push({ x: wx, y: wy, w: ww, h: wh, color, per: 8 + rand() * 30, ph: rand() * TAU, thr: -0.2 + rand() * 0.8 });
                } else if (roll < ly.win) {
                  f.fillStyle = 'rgba(' + color + ',' + (0.45 + rand() * 0.5).toFixed(2) + ')';
                  f.fillRect(wx, wy, ww, wh);
                }
              }
            }
          }
          x += bw + (rand() < 0.3 ? rand() * u * 0.012 : 0);
        }
        if (ly.haze) {
          const y0 = h * (1 - ly.hMax);
          f.fillStyle = vGrad(f, y0, h, [[0, 'rgba(0,0,0,0)'], [0.6, ly.haze], [1, ly.haze]]);
          f.fillRect(0, y0, w, h - y0);
        }
      });
      f.fillStyle = vGrad(f, h * 0.85, h, [[0, 'rgba(255,160,110,0)'], [1, 'rgba(255,160,110,0.16)']]);
      f.fillRect(0, h * 0.85, w, h * 0.15);

      return { k, flick, antennas, stars: makeStars(rand, w, h * 0.55, Math.round(140 * areaScale(w, h)) + 20, k) };
    },
    mid(ctx, s, t, w, h) {
      drawStars(ctx, s.stars, t);
      // A slow plane crossing the sky now and then
      const per = 55;
      const p = (t % per) / per;
      if (p < 0.6) {
        const q = p / 0.6;
        const x = -0.05 * w + q * 1.1 * w;
        const y = h * (0.12 + 0.05 * q);
        const d = Math.max(1, s.k * 1.8);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(x, y, d, d);
        if ((t * 1.3) % 1 < 0.14) softGlow(ctx, x + d * 3, y, d * 6, '255,90,90', 0.7);
      }
    },
    top(ctx, s, t) {
      for (let i = 0; i < s.flick.length; i++) {
        const win = s.flick[i];
        const v = Math.sin((t * TAU) / win.per + win.ph);
        const a = Math.max(0, Math.min(1, (v - win.thr) * 3));
        if (a <= 0.01) continue;
        ctx.fillStyle = 'rgba(' + win.color + ',' + (a * 0.9).toFixed(3) + ')';
        ctx.fillRect(win.x, win.y, win.w, win.h);
      }
      const r = Math.max(1.5, s.k * 2.4);
      for (let i = 0; i < s.antennas.length; i++) {
        const an = s.antennas[i];
        const on = Math.sin(t * an.sp + an.ph) > 0.55;
        if (on) softGlow(ctx, an.x, an.y, r * 5, '255,70,80', 0.55);
        ctx.fillStyle = on ? '#ff5a64' : 'rgba(255,90,100,0.35)';
        ctx.beginPath();
        ctx.arc(an.x, an.y, r * 0.7, 0, TAU);
        ctx.fill();
      }
    }
  });

  /* 5. Cloud Sea — pastel dawn above layered, drifting clouds. */
  defineScene('clouds', 'Cloud Sea', {
    front: false,
    grade: 'paper',
    build(L) {
      const { w, h, u, rand, b } = L;
      b.fillStyle = vGrad(b, 0, h, [[0, '#4f63b8'], [0.3, '#8d86d0'], [0.55, '#e0a9c8'], [0.72, '#ffc9b0'], [1, '#ffe1c2']]);
      b.fillRect(0, 0, w, h);
      softGlow(b, w * 0.3, h * 0.5, u * 0.9, '255,235,210', 0.45);
      softGlow(b, w * 0.3, h * 0.5, u * 0.12, '255,250,235', 0.8);
      fillRidge(b, ridge(rand, w, h * 0.56, h * 0.1, 0.8, 0.5), h, 'rgba(118,108,178,0.55)');
      fillRidge(b, ridge(rand, w, h * 0.6, h * 0.07, 1.4, 0.5), h, 'rgba(150,130,190,0.5)');

      const layers = [
        { y: 0.55, sp: 0.004, col: '238,196,214', shade: '190,150,200', n: 26, rk: 0.06 },
        { y: 0.63, sp: 0.007, col: '248,214,222', shade: '205,165,205', n: 22, rk: 0.075 },
        { y: 0.73, sp: 0.011, col: '255,232,236', shade: '220,180,210', n: 18, rk: 0.09 },
        { y: 0.84, sp: 0.017, col: '255,248,248', shade: '230,195,220', n: 14, rk: 0.11 }
      ];
      layers.forEach((ly) => {
        const W = Math.ceil(w);
        const R = u * ly.rk;
        const top = h * ly.y;
        const Hs = Math.ceil(h - top + R * 1.2);
        const c = makeCanvas(W, Hs);
        const g = c.getContext('2d');
        g.fillStyle = 'rgb(' + ly.col + ')';
        g.fillRect(0, R * 1.1, W, Hs);
        const count = Math.round(ly.n * (w / u) * 0.6) + 6;
        for (let i = 0; i < count; i++) {
          const px = rand() * W;
          const pr = R * (0.6 + rand() * 0.8);
          const cy = R * 1.2 + pr * (0.2 + rand() * 0.5);
          [px - W, px, px + W].forEach((xx) => {
            g.beginPath();
            g.arc(xx, cy, pr, 0, TAU);
            g.fill();
          });
        }
        // Lighter tops, softly shaded undersides
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = vGrad(g, 0, Hs, [[0, 'rgba(255,255,255,0.55)'], [0.25, 'rgba(255,255,255,0)'], [0.6, 'rgba(' + ly.shade + ',0.25)'], [1, 'rgba(' + ly.shade + ',0.45)']]);
        g.fillRect(0, 0, W, Hs);
        g.globalCompositeOperation = 'source-over';

        // One soft blur pass so the puffs read as clouds, not circles
        let strip = c;
        try {
          const soft = makeCanvas(W, Hs);
          const sg = soft.getContext('2d');
          if ('filter' in sg) {
            sg.filter = 'blur(' + Math.max(1, u * 0.004).toFixed(1) + 'px)';
            sg.drawImage(c, 0, 0);
            sg.filter = 'none';
            strip = soft;
          }
        } catch (_) {
          strip = c;
        }
        ly.canvas = strip;
        ly.drawY = top - R * 1.1;
      });
      return { layers };
    },
    mid(ctx, s, t, w) {
      for (let i = 0; i < s.layers.length; i++) {
        const ly = s.layers[i];
        const W = ly.canvas.width;
        const off = (((t * ly.sp * w) % W) + W) % W;
        ctx.drawImage(ly.canvas, -off, ly.drawY);
        ctx.drawImage(ly.canvas, W - off - 1, ly.drawY);
      }
    }
  });

  /* ---------- Storybook painting helpers ----------
     Hand-painted anime-inspired look, all original: cel-shaded cumulus and
     foliage (a crisp sunlit side over a cool shaded base), rolling hills laid in
     with short brush strokes, and a watercolour-paper grain over the result. */

  function rgba(rgb, a) {
    return 'rgba(' + rgb + ',' + a + ')';
  }

  /** Watercolour paper tile: soft blotches and fibre flecks; tiles seamlessly. */
  let PAPER_TILE = null;
  function paperTile() {
    if (PAPER_TILE) return PAPER_TILE;
    const s = 256;
    const c = makeCanvas(s, s);
    const g = c.getContext('2d');
    const rand = rng(9157);
    for (let i = 0; i < 46; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 14 + rand() * 46;
      const col = rand() < 0.5 ? '255,248,230' : '70,52,30';
      const a = 0.03 + rand() * 0.04;
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const cx = x + ox * s;
          const cy = y + oy * s;
          if (cx + r < 0 || cx - r > s || cy + r < 0 || cy - r > s) continue;
          const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          gr.addColorStop(0, rgba(col, a));
          gr.addColorStop(1, rgba(col, 0));
          g.fillStyle = gr;
          g.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
      }
    }
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(255,250,236,0.07)' : 'rgba(60,44,26,0.06)';
      g.fillRect(rand() * s, rand() * s, 1 + rand() * 1.6, 0.6 + rand() * 0.8);
    }
    PAPER_TILE = c;
    return c;
  }

  /** Lay the paper grain over a finished static layer. */
  function paperGrain(ctx, w, h) {
    if (typeof ctx.createPattern !== 'function') return;
    const pat = ctx.createPattern(paperTile(), 'repeat');
    if (!pat) return;
    ctx.save();
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /** One gentle blur pass (gouache softness) where the browser supports canvas filters. */
  function softPass(c, px) {
    try {
      const s = makeCanvas(c.width, c.height);
      const g = s.getContext('2d');
      if (!('filter' in g)) return c;
      g.filter = 'blur(' + Math.max(0.3, px).toFixed(2) + 'px)';
      g.drawImage(c, 0, 0);
      g.filter = 'none';
      return s;
    } catch (_) {
      return c;
    }
  }

  /**
   * Cel-shaded billows: the union of round puffs in the shade colour, then a
   * mid tone and a sunlit tone, each shifted toward the light and clipped to
   * the shape. lx/ly push the lit side (negative = up/left).
   */
  function celBlob(g, puffs, opt) {
    const lx = opt.lx == null ? -0.22 : opt.lx;
    const ly = opt.ly == null ? -0.3 : opt.ly;
    const blob = (sx, sy, sk) => {
      g.beginPath();
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const r = p[2] * sk;
        const x = p[0] + p[2] * sx;
        const y = p[1] + p[2] * sy;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, TAU);
      }
      g.fill();
    };
    g.fillStyle = 'rgb(' + opt.shade + ')';
    blob(0, 0, 1);
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgb(' + opt.mid + ')';
    blob(lx * 0.45, ly * 0.45, 0.94);
    g.fillStyle = 'rgb(' + opt.light + ')';
    blob(lx, ly, 0.8);
    if (opt.glint) {
      g.fillStyle = rgba(opt.glint, 0.55);
      blob(lx * 1.5, ly * 1.5, 0.48);
    }
    g.restore();
  }

  function blobSprite(W, H, puffs, opt) {
    const c = makeCanvas(W, H);
    celBlob(c.getContext('2d'), puffs, opt);
    return c;
  }

  /** Anime-style cumulus sprite with a flat, cool base. tower 0 = low bank, 1 = tall tower. */
  function cumulus(rand, W, H, opt) {
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    const tower = opt.tower == null ? 0.7 : opt.tower;
    const baseY = H * 0.86;
    const puffs = [];
    const n = opt.n || 6 + Math.floor(rand() * 4);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const r = H * (0.1 + rand() * 0.06) * (0.7 + 0.5 * Math.sin(Math.PI * t)) * (opt.n ? 1.25 : 1);
      puffs.push([W * (0.12 + 0.76 * t) + (rand() - 0.5) * W * 0.04, baseY - r * 0.45, r]);
    }
    const rows = Math.max(1, Math.round(tower * 5));
    for (let row = 1; row <= rows; row++) {
      const yk = row / (rows + 0.5);
      const span = 0.7 * (1 - yk * 0.62);
      const cnt = Math.max(1, Math.round(5 * (1 - yk * 0.55)));
      for (let i = 0; i < cnt; i++) {
        const off = cnt === 1 ? 0 : (i / (cnt - 1) - 0.5) * span;
        const r = H * (0.11 + rand() * 0.07) * (1 - yk * 0.3);
        const x = W * (0.5 + off + (rand() - 0.5) * 0.06);
        const y = baseY - H * 0.08 - yk * H * 0.68 * tower + (rand() - 0.5) * H * 0.04;
        puffs.push([x, y, r]);
      }
    }
    celBlob(g, puffs, opt);
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = vGrad(g, 0, H, [[0, rgba(opt.shade, 0)], [0.55, rgba(opt.shade, 0)], [0.92, rgba(opt.shade, 0.4)]]);
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = vGrad(g, baseY - H * 0.04, baseY + H * 0.05, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,1)']]);
    g.fillRect(0, baseY - H * 0.04, W, H);
    g.restore();
    return opt.soft ? softPass(c, opt.soft) : c;
  }

  /** Round tree crown in the same cel-shaded style, with leafy flecks. */
  function canopy(rand, R, opt) {
    const S = Math.ceil(R * 2.8);
    const c = makeCanvas(S, S);
    const g = c.getContext('2d');
    const cx = S / 2;
    const cy = S * 0.5;
    const puffs = [];
    const n = opt.n || 30;
    for (let i = 0; i < n; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand()) * R * 0.8;
      puffs.push([cx + Math.cos(a) * d * 1.2, cy + Math.sin(a) * d * 0.72 - R * 0.05, R * (0.2 + rand() * 0.15)]);
    }
    for (let i = 0; i < 7; i++) {
      const tt = i / 6;
      puffs.push([cx + (tt - 0.5) * R * 1.9, cy + R * 0.42 + Math.sin(tt * Math.PI) * R * 0.12, R * (0.16 + rand() * 0.08)]);
    }
    celBlob(g, puffs, opt);
    g.save();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n * 7; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand()) * R * 1.1;
      const x = cx + Math.cos(a) * d * 1.2;
      const y = cy + Math.sin(a) * d * 0.8;
      const lit = (cx - x) + (cy - y) > R * 0.1;
      g.fillStyle = rgba(lit ? opt.light : opt.shade, 0.45);
      g.beginPath();
      g.arc(x, y, R * (0.025 + rand() * 0.035), 0, TAU);
      g.fill();
    }
    g.restore();
    return c;
  }

  function treeTrunk(ctx, x, yBase, hgt, wid, col, lit) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x - wid * 0.9, yBase);
    ctx.quadraticCurveTo(x - wid * 0.45, yBase - hgt * 0.5, x - wid * 0.32, yBase - hgt);
    ctx.lineTo(x + wid * 0.32, yBase - hgt);
    ctx.quadraticCurveTo(x + wid * 0.5, yBase - hgt * 0.5, x + wid * 0.95, yBase);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    [[-1, 0.62, 0.9], [1, 0.72, 0.8], [-1, 0.86, 0.6], [1, 0.92, 0.55]].forEach((br) => {
      ctx.lineWidth = wid * 0.42 * br[2];
      const y0 = yBase - hgt * br[1];
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.quadraticCurveTo(x + br[0] * hgt * 0.18, y0 - hgt * 0.12, x + br[0] * hgt * 0.32 * br[2], y0 - hgt * 0.28);
      ctx.stroke();
    });
    ctx.strokeStyle = lit;
    ctx.lineWidth = Math.max(1, wid * 0.18);
    ctx.beginPath();
    ctx.moveTo(x - wid * 0.78, yBase - 2);
    ctx.quadraticCurveTo(x - wid * 0.42, yBase - hgt * 0.5, x - wid * 0.3, yBase - hgt);
    ctx.stroke();
  }

  /** Smooth rolling hill line; tilt lifts the left side. Same point spacing as ridge(). */
  function rollLine(rand, w, baseY, amp, waves, tilt) {
    const ph = [rand() * TAU, rand() * TAU, rand() * TAU];
    const pts = [];
    const step = Math.max(2, w / 240);
    for (let x = -step; x <= w + step * 2; x += step) {
      const p = x / w;
      const v = Math.sin(p * TAU * waves * 0.5 + ph[0]) +
        0.35 * Math.sin(p * TAU * waves * 1.1 + ph[1]) +
        0.12 * Math.sin(p * TAU * waves * 2.7 + ph[2]);
      pts.push([x, baseY - (v / 1.47) * amp - (tilt || 0) * (0.5 - p)]);
    }
    return pts;
  }

  /** Hill line from a shape function y = fn(x / w). */
  function shapeLine(w, fn) {
    const pts = [];
    const step = Math.max(2, w / 240);
    for (let x = -step; x <= w + step * 2; x += step) pts.push([x, fn(x / w)]);
    return pts;
  }

  function pathPts(ctx, pts, bottom) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], bottom);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[pts.length - 1][0], bottom);
    ctx.closePath();
  }

  /** Short painted strokes of grass inside a hill, longer toward the viewer. */
  function grassStrokes(ctx, rand, pts, bottom, x0, x1, cols, count, k) {
    ctx.save();
    pathPts(ctx, pts, bottom);
    ctx.clip();
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * (x1 - x0);
      const top = ridgeY(pts, x);
      if (top >= bottom) continue;
      const d = rand();
      const y = top + d * (bottom - top);
      const len = (2.5 + rand() * 6) * k * (0.6 + d * 1.4);
      ctx.globalAlpha = 0.18 + rand() * 0.3;
      ctx.strokeStyle = cols[Math.floor(rand() * cols.length)];
      ctx.lineWidth = Math.max(0.7, (0.8 + rand() * 1.4) * k);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.35) * len * 0.6, y - len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function flowers(ctx, rand, pts, bottom, x0, x1, count, k, cols) {
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * (x1 - x0);
      const top = ridgeY(pts, x);
      if (top >= bottom) continue;
      const d = Math.pow(rand(), 0.6);
      const y = top + d * (bottom - top) + 2 * k;
      const r = (0.8 + d * 2.2) * k * (0.7 + rand() * 0.6);
      ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
      ctx.globalAlpha = 0.75 + rand() * 0.25;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Grass blades that bend under travelling gusts (drawn live, grouped by colour). */
  function makeBlades(rand, x0, x1, pts, bottom, count, k, nCols) {
    const blades = [];
    for (let i = 0; i < count; i++) {
      const x = x0 + rand() * (x1 - x0);
      const top = ridgeY(pts, x);
      if (top >= bottom) continue;
      const d = Math.pow(rand(), 0.7);
      blades.push({
        x,
        y: top + d * (bottom - top) + 2 * k,
        h: (10 + rand() * 18) * k * (0.6 + d * 1.1),
        c: Math.floor(rand() * nCols),
        ph: rand() * TAU,
        lean: (rand() - 0.3) * 0.4
      });
    }
    return blades;
  }

  function drawBlades(ctx, blades, cols, t, k) {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 1.6 * k);
    for (let c = 0; c < cols.length; c++) {
      ctx.strokeStyle = cols[c];
      ctx.beginPath();
      for (let i = 0; i < blades.length; i++) {
        const b = blades[i];
        if (b.c !== c) continue;
        const gust = 0.5 + 0.5 * Math.sin(t * 0.8 - b.x * 0.0035);
        const sway = (Math.sin(t * 1.7 + b.ph) * 0.16 + gust * 0.5 + b.lean) * b.h;
        ctx.moveTo(b.x, b.y);
        ctx.quadraticCurveTo(b.x + sway * 0.3, b.y - b.h * 0.6, b.x + sway, b.y - b.h);
      }
      ctx.stroke();
    }
  }

  /** A band of light that rolls across a field as the wind presses the grass flat. */
  function fieldSheen(ctx, pts, bottom, t, w, k) {
    ctx.save();
    pathPts(ctx, pts, bottom);
    ctx.clip();
    const span = w * 1.8;
    const x = ((t * 26 * k) % span) - w * 0.4;
    const top = ridgeY(pts, Math.max(0, Math.min(w, x)));
    ctx.translate(x, top + (bottom - top) * 0.45);
    ctx.scale(1, 0.32);
    const r = w * 0.3;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(236,250,180,0.2)');
    g.addColorStop(1, 'rgba(236,250,180,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  const GLOW_CACHE = {};
  function glowSprite(rgb) {
    if (GLOW_CACHE[rgb]) return GLOW_CACHE[rgb];
    const c = makeCanvas(32, 32);
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, rgba(rgb, 1));
    gr.addColorStop(0.22, rgba(rgb, 0.75));
    gr.addColorStop(0.5, rgba(rgb, 0.18));
    gr.addColorStop(1, rgba(rgb, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    GLOW_CACHE[rgb] = c;
    return c;
  }

  /** Slow drifting motes (seed fluff, spores, fireflies) that wrap around their band. */
  function makeFloaters(rand, n, o) {
    const list = [];
    for (let i = 0; i < n; i++) {
      list.push({
        x: rand(),
        y: o.y0 + rand() * (o.y1 - o.y0),
        y0: o.y0,
        y1: o.y1,
        x0: o.x0 == null ? 0 : o.x0,
        x1: o.x1 == null ? 1 : o.x1,
        vx: o.vx[0] + rand() * (o.vx[1] - o.vx[0]),
        vy: o.vy[0] + rand() * (o.vy[1] - o.vy[0]),
        s: o.s[0] + rand() * (o.s[1] - o.s[0]),
        a: o.a[0] + rand() * (o.a[1] - o.a[0]),
        f: 0.3 + rand() * 0.5,
        amp: 6 + rand() * 14,
        ph: rand() * TAU,
        tw: 0.4 + rand() * 0.8
      });
    }
    return list;
  }

  function drawFloaters(ctx, list, spr, t, w, h, k) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const W = (p.x1 - p.x0) * w + 60 * k;
      const H = Math.max(1, (p.y1 - p.y0) * h);
      const x = p.x0 * w + ((((p.x * W + t * p.vx * k + Math.sin(t * p.f + p.ph) * p.amp * k) % W) + W) % W) - 30 * k;
      const y = p.y0 * h + (((((p.y - p.y0) * h + t * p.vy * k + Math.cos(t * p.f * 0.8 + p.ph) * p.amp * k) % H) + H) % H);
      const a = p.a * (0.6 + 0.4 * Math.sin(t * p.tw + p.ph));
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      const d = p.s * k;
      ctx.drawImage(spr, x - d / 2, y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  /** A cloud that drifts across and wraps around (low banks, small wisps). */
  function cloudItem(spr, xAtStart, y, sp, w, a) {
    const span = w + spr.width;
    return { c: spr, x0: (xAtStart + spr.width) / span, y, sp, a: a == null ? 1 : a };
  }

  /**
   * A big framing cloud that stays where it was composed and only leans back and
   * forth, so a bright tower never parks behind the timer for minutes at a time.
   */
  function anchoredCloud(spr, x, y, sway, period, ph, a) {
    return { c: spr, x, y, sway, f: TAU / period, ph, a: a == null ? 1 : a };
  }

  function drawClouds(ctx, list, t, w) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      let x;
      if (s.sway != null) {
        x = s.x + Math.sin(t * s.f + s.ph) * s.sway;
      } else {
        const span = w + s.c.width;
        x = ((((s.x0 * span + t * s.sp) % span) + span) % span) - s.c.width;
      }
      ctx.globalAlpha = s.a;
      ctx.drawImage(s.c, x, s.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Horizontal sun glints on water; alpha breathes smoothly, never blinks. */
  function makeGlints(rand, n, cx, spreadNear, yTop, yBot, k) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const d = Math.pow(rand(), 1.2);
      list.push({
        x: cx + (rand() - 0.5) * (0.12 + d * spreadNear),
        y: yTop + 3 * k + d * (yBot - yTop) * 0.95,
        len: (5 + rand() * 16) * k * (0.5 + d),
        a: 0.38 * (1 - d * 0.55),
        f: 0.5 + rand() * 1.1,
        ph: rand() * TAU
      });
    }
    return list;
  }

  function drawGlints(ctx, list, t, w, k, rgb) {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 1.4 * k);
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const a = g.a * (0.5 + 0.5 * Math.sin(t * g.f + g.ph));
      if (a < 0.03) continue;
      const x = g.x * w + Math.sin(t * 0.3 + g.ph) * 4 * k;
      ctx.strokeStyle = rgba(rgb, a.toFixed(3));
      ctx.beginPath();
      ctx.moveTo(x - g.len / 2, g.y);
      ctx.lineTo(x + g.len / 2, g.y);
      ctx.stroke();
    }
  }

  const BLADE_GREENS = ['#4f7d33', '#6e9e40', '#8dbd52', '#a9d06c'];

  /* 6. Summer Hill — towering clouds, a lone tree, wind rolling through the grass. */
  defineScene('summerHill', 'Summer Hill', {
    storybook: true,
    grade: 'paper',
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.3, u / 1080);
      const wide = Math.min(2.4, w / u);

      // Deep summer sky easing into a pale, hazy horizon, with faint brush washes
      b.fillStyle = vGrad(b, 0, h, [[0, '#2a6fbe'], [0.3, '#3f88cc'], [0.5, '#7db5df'], [0.62, '#cfe5ee'], [1, '#e2efe6']]);
      b.fillRect(0, 0, w, h);
      softGlow(b, w * 0.1, h * 0.04, u * 0.9, '255,248,226', 0.26);
      for (let i = 0; i < 7; i++) {
        b.save();
        b.translate(rand() * w, h * (0.08 + rand() * 0.4));
        b.scale(1, 0.18);
        const r = u * (0.3 + rand() * 0.4);
        const gr = b.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.06)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        b.fillStyle = gr;
        b.fillRect(-r, -r, r * 2, r * 2);
        b.restore();
      }

      // Clouds drift between the sky and the hills
      const day = { light: '255,253,246', mid: '231,238,246', shade: '160,181,210', soft: 0.7 * k };
      const clouds = [];
      const big = cumulus(rand, Math.round(u * 0.78), Math.round(u * 0.66), Object.assign({ tower: 1 }, day));
      // The tower frames the right edge (on a tall screen it leans in from the side)
      const bigX = w > h ? w * 0.66 : w - big.width * 0.4;
      clouds.push(anchoredCloud(big, bigX, h * 0.6 - big.height * 0.86, w * 0.035, 300, rand() * TAU, 1));
      const mid = cumulus(rand, Math.round(u * 0.5), Math.round(u * 0.36), Object.assign({ tower: 0.55 }, day));
      const midX = w > h ? -w * 0.08 : -mid.width * 0.45;
      clouds.push(anchoredCloud(mid, midX, h * 0.585 - mid.height * 0.86, w * 0.03, 240, rand() * TAU, 1));
      for (let i = 0; i < 3; i++) {
        const bank = cumulus(rand, Math.round(u * 0.34), Math.round(u * 0.15), {
          tower: 0.15, n: 9, light: '250,251,248', mid: '226,236,242', shade: '184,202,222', soft: 0.9 * k
        });
        clouds.push(cloudItem(bank, w * (0.12 + i * 0.32), h * 0.6 - bank.height * 0.86, 1.3 * k, w, 0.92));
      }
      const wisp = cumulus(rand, Math.round(u * 0.2), Math.round(u * 0.1), {
        tower: 0.3, light: '255,255,252', mid: '236,242,248', shade: '196,212,232', soft: 0.6 * k
      });
      clouds.push(cloudItem(wisp, w * 0.4, h * 0.08, 5 * k, w, 0.9));

      // Far hills with a fringe of tiny trees
      const far = rollLine(rand, w, h * 0.6, h * 0.025, 2.2, 0);
      fillRidge(f, far, h, vGrad(f, h * 0.56, h * 0.7, [[0, '#9cc3a6'], [1, '#7fae8c']]));
      f.fillStyle = 'rgba(78,122,92,0.8)';
      for (let i = 0; i < Math.round(26 * wide); i++) {
        const x = rand() * w;
        const y = ridgeY(far, x) + 2 * k;
        const r = (3 + rand() * 4) * k;
        f.beginPath();
        f.arc(x, y - r * 0.6, r, 0, TAU);
        f.arc(x + r * 0.8, y - r * 0.3, r * 0.7, 0, TAU);
        f.fill();
      }

      // Middle hills
      const midH = rollLine(rand, w, h * 0.67, h * 0.04, 1.3, h * 0.02);
      fillRidge(f, midH, h, vGrad(f, h * 0.6, h * 0.8, [[0, '#86b663'], [1, '#5f9148']]));
      grassStrokes(f, rand, midH, h, 0, w, ['#a7cf7a', '#5b8a43', '#9bc56c'], Math.round(900 * wide), k);
      strokeRidge(f, midH, 'rgba(214,236,160,0.55)', 1.6 * k);

      // Front field, rising to the left where the tree stands
      const front = rollLine(rand, w, h * 0.79, h * 0.05, 0.8, h * 0.12);
      fillRidge(f, front, h, vGrad(f, h * 0.66, h, [[0, '#9ccb5e'], [0.35, '#7aae48'], [1, '#4c7a32']]));
      grassStrokes(f, rand, front, h, 0, w, ['#b7dc7c', '#6e9e40', '#4f7d33', '#a5d070'], Math.round(2400 * wide), k);
      strokeRidge(f, front, 'rgba(226,244,170,0.7)', 2 * k);

      // A worn path winding up toward the tree
      const tx = w * (w > h ? 0.2 : 0.26);
      const ty = ridgeY(front, tx);
      const pathAt = (tt) => {
        const x0 = w * 0.66;
        const y0 = h + 4 * k;
        const cx = w * 0.42;
        const cy = h * 0.88;
        const x1 = tx + w * 0.06;
        const y1 = ty + h * 0.012;
        const m = 1 - tt;
        return [m * m * x0 + 2 * m * tt * cx + tt * tt * x1, m * m * y0 + 2 * m * tt * cy + tt * tt * y1];
      };
      f.lineCap = 'round';
      f.strokeStyle = 'rgba(226,206,160,0.9)';
      for (let i = 0; i < 24; i++) {
        const a = pathAt(i / 24);
        const c2 = pathAt((i + 1) / 24);
        f.lineWidth = (30 - 26 * (i / 24)) * k;
        f.beginPath();
        f.moveTo(a[0], a[1]);
        f.lineTo(c2[0], c2[1]);
        f.stroke();
      }
      flowers(f, rand, front, h, 0, w, Math.round(320 * wide), k, ['#fffaf0', '#f6d65e', '#f7c6d0', '#ffffff']);

      // The tree: soft shadow, trunk now; the crown sways in the top layer
      f.save();
      f.translate(tx + u * 0.04, ty + 4 * k);
      f.scale(1, 0.18);
      const sg = f.createRadialGradient(0, 0, 0, 0, 0, u * 0.2);
      sg.addColorStop(0, 'rgba(40,70,30,0.45)');
      sg.addColorStop(1, 'rgba(40,70,30,0)');
      f.fillStyle = sg;
      f.fillRect(-u * 0.2, -u * 0.2, u * 0.4, u * 0.4);
      f.restore();
      const trunkH = h * 0.2;
      treeTrunk(f, tx, ty + 3 * k, trunkH, u * 0.024, '#5a4632', 'rgba(214,190,140,0.55)');
      paperGrain(f, w, h);

      const R = u * 0.17;
      const crown = canopy(rand, R, { light: '168,206,96', mid: '104,150,70', shade: '52,94,58', glint: '214,236,150' });
      const blades = makeBlades(rand, 0, w, front, h, Math.round(300 * wide), k, BLADE_GREENS.length);
      const seeds = makeFloaters(rand, 22, { y0: 0.22, y1: 0.8, vx: [12, 26], vy: [-4, 3], s: [7, 12], a: [0.5, 0.9] });
      return { clouds, front, blades, crown, cx: tx, cy: ty - trunkH + R * 0.15, seeds, k };
    },
    mid(ctx, s, t, w) {
      drawClouds(ctx, s.clouds, t, w);
    },
    top(ctx, s, t, w, h) {
      ctx.save();
      ctx.translate(s.cx, s.cy);
      ctx.rotate(Math.sin(t * 0.55) * 0.008 + Math.sin(t * 1.3) * 0.003);
      ctx.drawImage(s.crown, -s.crown.width / 2, -s.crown.height * 0.62);
      ctx.restore();
      fieldSheen(ctx, s.front, h, t, w, s.k);
      drawBlades(ctx, s.blades, BLADE_GREENS, t, s.k);
      drawFloaters(ctx, s.seeds, glowSprite('255,255,250'), t, w, h, s.k);
    }
  });

  /* 7. Harbour Town — red roofs stacked on a hill above a calm bay. */
  const WALLS = ['#f4ead8', '#efe0c4', '#f6efe2', '#e9d3b4', '#f1e6d0', '#e6dccb'];
  const ROOFS = ['#c4573a', '#d06a43', '#b54b34', '#c9613f', '#a94a36'];

  function house(ctx, x, base, s, tall, wall, roof) {
    const ww = s;
    const wh = s * (tall ? 1.15 : 0.75);
    const left = x - ww / 2;
    const top = base - wh;
    ctx.fillStyle = wall;
    ctx.fillRect(left, top, ww, wh);
    ctx.fillStyle = 'rgba(90,70,60,0.2)';
    ctx.fillRect(left + ww * 0.62, top, ww * 0.38, wh);
    ctx.fillStyle = '#35505e';
    const rows = tall ? 2 : 1;
    for (let r = 0; r < rows; r++) {
      const wy = top + wh * (0.22 + r * 0.42);
      const wn = wh * (tall ? 0.18 : 0.26);
      ctx.fillRect(left + ww * 0.18, wy, ww * 0.16, wn);
      ctx.fillRect(left + ww * 0.54, wy, ww * 0.16, wn);
    }
    const rh = s * 0.36;
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(left - ww * 0.08, top + 1);
    ctx.lineTo(left + ww * 0.2, top - rh);
    ctx.lineTo(left + ww * 0.8, top - rh);
    ctx.lineTo(left + ww * 1.08, top + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,200,0.22)';
    ctx.beginPath();
    ctx.moveTo(left - ww * 0.08, top + 1);
    ctx.lineTo(left + ww * 0.2, top - rh);
    ctx.lineTo(left + ww * 0.5, top - rh);
    ctx.lineTo(left + ww * 0.42, top + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(60,30,20,0.25)';
    ctx.fillRect(left - ww * 0.08, top, ww * 1.16, Math.max(1, s * 0.05));
  }

  defineScene('harbourTown', 'Harbour Town', {
    storybook: true,
    grade: 'paper',
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.3, u / 1080);
      const hz = h * 0.62;
      const shore = h * 0.7;

      // Sky and sea
      b.fillStyle = vGrad(b, 0, hz, [[0, '#2f74b8'], [0.55, '#5f9fd0'], [0.86, '#a9cde0'], [1, '#f0d8b4']]);
      b.fillRect(0, 0, w, hz + 1);
      softGlow(b, w * 0.3, hz * 0.94, u * 0.7, '255,232,190', 0.38);
      b.fillStyle = vGrad(b, hz, h, [[0, '#86b4c8'], [0.04, '#4a93b6'], [0.45, '#2f7399'], [1, '#215c80']]);
      b.fillRect(0, hz, w, h - hz);
      b.lineCap = 'round';
      for (let i = 0; i < 160; i++) {
        const d = Math.pow(rand(), 1.4);
        const y = hz + 2 + d * (h - hz) * 0.9;
        const x = w * 0.3 + (rand() - 0.5) * (0.08 + d * 0.32) * w;
        const len = (6 + rand() * 18) * k * (0.6 + d);
        b.strokeStyle = rgba('255,236,200', (0.22 * (1 - d) + 0.05).toFixed(3));
        b.lineWidth = Math.max(1, (1 + d * 2) * k);
        b.beginPath();
        b.moveTo(x - len / 2, y);
        b.lineTo(x + len / 2, y);
        b.stroke();
      }

      // Golden-lit clouds; banks sit on the horizon
      const warm = { light: '255,247,230', mid: '244,226,210', shade: '170,178,204', soft: 0.7 * k };
      const clouds = [];
      const c1 = cumulus(rand, Math.round(u * 0.62), Math.round(u * 0.5), Object.assign({ tower: 0.85 }, warm));
      clouds.push(anchoredCloud(c1, -w * 0.04, hz - h * 0.004 - c1.height * 0.86, w * 0.03, 280, rand() * TAU, 1));
      const c2 = cumulus(rand, Math.round(u * 0.34), Math.round(u * 0.24), Object.assign({ tower: 0.5 }, warm));
      clouds.push(anchoredCloud(c2, Math.max(w * 0.6, w - c2.width * 0.9), h * 0.06, w * 0.025, 220, rand() * TAU, 0.95));
      for (let i = 0; i < 3; i++) {
        const bank = cumulus(rand, Math.round(u * 0.32), Math.round(u * 0.13), {
          tower: 0.12, n: 9, light: '255,240,222', mid: '238,222,212', shade: '196,198,214', soft: 0.9 * k
        });
        clouds.push(cloudItem(bank, w * (0.25 + i * 0.3), hz - h * 0.004 - bank.height * 0.86, 1.2 * k, w, 0.9));
      }
      const glints = makeGlints(rand, 110, 0.3, 0.5, hz, h, k);
      const boats = [];
      for (let i = 0; i < 3; i++) {
        const y = hz + (0.015 + rand() * 0.12) * h;
        boats.push({ x: rand(), y, s: (9 + rand() * 7) * k * (0.6 + (y - hz) / (h - hz)), sp: (3 + rand() * 4) * k, ph: rand() * TAU });
      }

      // A hazy headland with a little lighthouse
      f.fillStyle = '#7f9fae';
      f.beginPath();
      f.moveTo(-10, hz + 1);
      f.quadraticCurveTo(w * 0.07, hz - h * 0.05, w * 0.15, hz - h * 0.044);
      f.quadraticCurveTo(w * 0.24, hz - h * 0.038, w * 0.31, hz + 1);
      f.closePath();
      f.fill();
      const lhx = w * 0.15;
      const lhy = hz - h * 0.045;
      f.fillStyle = '#f4efe4';
      f.fillRect(lhx - u * 0.005, lhy - u * 0.045, u * 0.01, u * 0.045);
      f.fillStyle = '#c4573a';
      f.fillRect(lhx - u * 0.0065, lhy - u * 0.052, u * 0.013, u * 0.008);
      f.fillRect(lhx - u * 0.005, lhy - u * 0.026, u * 0.01, u * 0.006);

      // The town hill
      const x0 = w * (w > h ? 0.47 : 0.3);
      const topAt = (x) => {
        const tt = Math.max(0, Math.min(1, (x - x0) / (w - x0)));
        return shore - (shore - h * 0.3) * (1 - Math.pow(1 - tt, 1.7));
      };
      f.beginPath();
      f.moveTo(x0 - w * 0.04, shore + 2);
      for (let x = x0 - w * 0.04; x <= w + 6; x += 6) f.lineTo(x, topAt(x));
      f.lineTo(w + 6, shore + 2);
      f.closePath();
      f.fillStyle = vGrad(f, h * 0.3, shore, [[0, '#a3b56c'], [1, '#748c4c']]);
      f.fill();

      const houses = [];
      const nH = Math.round(150 * Math.min(2, (w - x0) / (u * 0.6)));
      for (let i = 0; i < nH; i++) {
        const x = x0 + rand() * (w - x0) * 1.04;
        const top = topAt(x);
        const room = shore - top;
        if (room < h * 0.035) continue;
        const base = top + h * 0.02 + rand() * (room - h * 0.02);
        const depth = (base - h * 0.3) / (shore - h * 0.3);
        houses.push({
          x,
          base,
          s: (12 + rand() * 12) * k * (0.75 + 0.5 * depth),
          tall: rand() < 0.3,
          wall: WALLS[Math.floor(rand() * WALLS.length)],
          roof: ROOFS[Math.floor(rand() * ROOFS.length)],
          tree: rand()
        });
      }
      houses.sort((a, c) => a.base - c.base);
      const towerX = x0 + (w - x0) * 0.55;
      const towerBase = topAt(towerX) + h * 0.1;
      let towerDrawn = false;
      const bellTower = () => {
        towerDrawn = true;
        const tw = u * 0.024;
        const th = u * 0.14;
        f.fillStyle = '#f2e8d4';
        f.fillRect(towerX - tw / 2, towerBase - th, tw, th);
        f.fillStyle = 'rgba(90,70,60,0.2)';
        f.fillRect(towerX + tw * 0.1, towerBase - th, tw * 0.4, th);
        f.fillStyle = '#35505e';
        f.fillRect(towerX - tw * 0.22, towerBase - th * 0.86, tw * 0.44, th * 0.12);
        f.fillStyle = '#b54b34';
        f.beginPath();
        f.moveTo(towerX - tw * 0.7, towerBase - th);
        f.lineTo(towerX, towerBase - th - tw * 1.6);
        f.lineTo(towerX + tw * 0.7, towerBase - th);
        f.closePath();
        f.fill();
      };
      houses.forEach((hs) => {
        if (!towerDrawn && hs.base > towerBase) bellTower();
        if (hs.tree < 0.22) {
          const r = hs.s * 0.55;
          f.fillStyle = '#557a3f';
          f.beginPath();
          f.arc(hs.x - hs.s * 0.7, hs.base - r * 0.8, r, 0, TAU);
          f.fill();
          f.fillStyle = 'rgba(150,186,96,0.7)';
          f.beginPath();
          f.arc(hs.x - hs.s * 0.8, hs.base - r * 1.05, r * 0.55, 0, TAU);
          f.fill();
        } else if (hs.tree > 0.94) {
          f.save();
          f.translate(hs.x + hs.s * 0.7, hs.base - hs.s * 0.9);
          f.scale(0.32, 1);
          f.fillStyle = '#3f5f36';
          f.beginPath();
          f.arc(0, 0, hs.s, 0, TAU);
          f.fill();
          f.restore();
        }
        house(f, hs.x, hs.base, hs.s, hs.tall, hs.wall, hs.roof);
      });
      if (!towerDrawn) bellTower();

      // Quay and the town's reflection
      f.fillStyle = '#cdbb9c';
      f.fillRect(x0 - w * 0.04, shore - 1.5 * k, w, 7 * k);
      f.fillStyle = 'rgba(80,70,60,0.35)';
      f.fillRect(x0 - w * 0.04, shore + 5 * k, w, 2 * k);
      const refl = ['244,234,216', '196,87,58', '116,140,76', '239,224,196'];
      for (let i = 0; i < 160; i++) {
        const x = x0 - w * 0.02 + rand() * (w - x0);
        const len = (8 + rand() * 34) * k;
        f.strokeStyle = rgba(refl[Math.floor(rand() * refl.length)], (0.14 + rand() * 0.14).toFixed(3));
        f.lineWidth = (2 + rand() * 4) * k;
        f.beginPath();
        f.moveTo(x, shore + 8 * k);
        f.lineTo(x, shore + 8 * k + len);
        f.stroke();
      }

      // Grassy slope in the near left corner
      const fg = shapeLine(w, (p) => (p < 0.5 ? h * 0.76 + h * 0.3 * Math.pow(Math.max(0, p) / 0.5, 1.6) + Math.sin(p * 40) * h * 0.003 : h + 60));
      fillRidge(f, fg, h, vGrad(f, h * 0.74, h, [[0, '#9cc65e'], [1, '#55803a']]));
      grassStrokes(f, rand, fg, h, 0, w * 0.5, ['#b7dc7c', '#6e9e40', '#4f7d33'], Math.round(1100 * k * k + 300), k);
      strokeRidge(f, fg, 'rgba(230,246,180,0.7)', 2 * k);
      flowers(f, rand, fg, h, 0, w * 0.5, 160, k, ['#fffaf0', '#f6d65e', '#9cc4e8', '#f7c6d0']);
      paperGrain(f, w, h);

      const blades = makeBlades(rand, 0, w * 0.5, fg, h, 200, k, BLADE_GREENS.length);
      const gulls = [];
      for (let i = 0; i < 4; i++) {
        gulls.push({ x: rand(), y: h * (0.12 + rand() * 0.25), s: (7 + rand() * 6) * k, sp: (14 + rand() * 12) * k, ph: rand() * TAU, amp: (6 + rand() * 10) * k });
      }
      return { clouds, glints, boats, blades, gulls, k };
    },
    mid(ctx, s, t, w) {
      drawClouds(ctx, s.clouds, t, w);
      drawGlints(ctx, s.glints, t, w, s.k, '255,246,222');
      const k = s.k;
      for (let i = 0; i < s.boats.length; i++) {
        const bt = s.boats[i];
        const span = w + 80 * k;
        const x = ((((bt.x * span + t * bt.sp) % span) + span) % span) - 40 * k;
        const y = bt.y + Math.sin(t * 1.1 + bt.ph) * 1.2 * k;
        const sz = bt.s;
        ctx.fillStyle = 'rgba(255,250,240,0.16)';
        ctx.fillRect(x - sz * 0.6, y + sz * 0.32, sz * 1.2, sz * 0.5);
        ctx.fillStyle = '#5a4a40';
        ctx.beginPath();
        ctx.moveTo(x - sz, y);
        ctx.lineTo(x + sz, y);
        ctx.lineTo(x + sz * 0.7, y + sz * 0.28);
        ctx.lineTo(x - sz * 0.7, y + sz * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fbf7ee';
        ctx.beginPath();
        ctx.moveTo(x - sz * 0.1, y - 1);
        ctx.lineTo(x - sz * 0.1, y - sz * 1.6);
        ctx.lineTo(x + sz * 0.75, y - 1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e4dccb';
        ctx.beginPath();
        ctx.moveTo(x - sz * 0.18, y - 1);
        ctx.lineTo(x - sz * 0.18, y - sz * 1.3);
        ctx.lineTo(x - sz * 0.8, y - 1);
        ctx.closePath();
        ctx.fill();
      }
    },
    top(ctx, s, t, w) {
      drawBlades(ctx, s.blades, BLADE_GREENS, t, s.k);
      for (let i = 0; i < s.gulls.length; i++) {
        const g = s.gulls[i];
        const span = w + 120 * s.k;
        const x = ((((g.x * span + t * g.sp) % span) + span) % span) - 60 * s.k;
        const y = g.y + Math.sin(t * 0.4 + g.ph) * g.amp;
        drawBird(ctx, x, y, g.s, Math.sin(t * 2.6 + g.ph) * 0.7, 'rgba(58,70,82,0.78)', Math.max(1, 1.5 * s.k));
      }
    }
  });

  /* 8. Mossy Forest — sunbeams through tall trunks, ferns, a bright stream. */
  function fern(ctx, x, y, len, ang, col, lit, k) {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const cx = x + Math.cos(ang - 0.5) * len * 0.5;
    const cy = y + Math.sin(ang - 0.5) * len * 0.5 - len * 0.15;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, 1.6 * k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    const n = 14;
    for (let i = 1; i < n; i++) {
      const tt = i / n;
      const m = 1 - tt;
      const px = m * m * x + 2 * m * tt * cx + tt * tt * ex;
      const py = m * m * y + 2 * m * tt * cy + tt * tt * ey;
      const dx = 2 * m * (cx - x) + 2 * tt * (ex - cx);
      const dy = 2 * m * (cy - y) + 2 * tt * (ey - cy);
      const a = Math.atan2(dy, dx);
      const ll = len * 0.22 * (1 - tt * 0.8);
      for (let sd = -1; sd <= 1; sd += 2) {
        ctx.fillStyle = sd < 0 ? lit : col;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(a + sd * 1.1);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(ll * 0.5, -ll * 0.2, ll, 0);
        ctx.quadraticCurveTo(ll * 0.5, ll * 0.2, 0, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  defineScene('mossyForest', 'Mossy Forest', {
    storybook: true,
    grade: 'paper',
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.3, u / 1080);
      const wide = Math.min(2.4, w / u);

      b.fillStyle = vGrad(b, 0, h, [[0, '#1f3828'], [0.35, '#3f6448'], [0.55, '#5d8462'], [0.8, '#3a5a3c'], [1, '#22382a']]);
      b.fillRect(0, 0, w, h);
      softGlow(b, w * 0.2, h * 0.16, u * 0.85, '236,240,196', 0.34);

      const trunks = (ctx, n, col, wMin, wMax, ground, alpha, avoidCentre) => {
        ctx.fillStyle = col;
        ctx.globalAlpha = alpha;
        for (let i = 0; i < n; i++) {
          let x = rand() * w;
          if (avoidCentre && Math.abs(x - w / 2) < w * 0.22) x = x < w / 2 ? x - w * 0.22 : x + w * 0.22;
          const tw = (wMin + rand() * (wMax - wMin)) * k;
          const lean = (rand() - 0.5) * tw * 1.2;
          ctx.beginPath();
          ctx.moveTo(x - tw * 0.5 + lean, -10);
          ctx.lineTo(x + tw * 0.5 + lean, -10);
          ctx.quadraticCurveTo(x + tw * 0.55, ground * 0.6, x + tw * 0.85, ground);
          ctx.lineTo(x - tw * 0.85, ground);
          ctx.quadraticCurveTo(x - tw * 0.55, ground * 0.6, x - tw * 0.5 + lean, -10);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };
      trunks(b, Math.round(16 * wide), '#a9c3a4', 8, 16, h * 0.7, 0.4, false);
      trunks(b, Math.round(10 * wide), '#6f9273', 14, 28, h * 0.76, 0.65, false);
      b.fillStyle = vGrad(b, h * 0.55, h * 0.8, [[0, 'rgba(220,232,200,0)'], [0.5, 'rgba(220,232,200,0.3)'], [1, 'rgba(220,232,200,0)']]);
      b.fillRect(0, h * 0.55, w, h * 0.25);
      const mist = [];
      for (let i = 0; i < 4; i++) {
        mist.push({ x0: rand(), y: h * (0.55 + rand() * 0.16), wk: 0.7 + rand() * 0.5, hk: 0.08 + rand() * 0.05, sp: 0.004 + rand() * 0.006, a: 0.18 + rand() * 0.14 });
      }

      // Near trunks keep to the sides; moss catches the light on their left edges
      const near = Math.max(2, Math.round(2.5 * wide));
      for (let i = 0; i < near; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side < 0 ? w * (0.02 + rand() * 0.16) : w * (0.82 + rand() * 0.16);
        const tw = (46 + rand() * 40) * k;
        const ground = h * (0.84 + rand() * 0.06);
        f.fillStyle = '#2f4434';
        f.beginPath();
        f.moveTo(x - tw * 0.5, -10);
        f.lineTo(x + tw * 0.5, -10);
        f.quadraticCurveTo(x + tw * 0.55, ground * 0.7, x + tw * 0.95, ground);
        f.lineTo(x - tw * 0.95, ground);
        f.quadraticCurveTo(x - tw * 0.55, ground * 0.7, x - tw * 0.5, -10);
        f.fill();
        f.fillStyle = 'rgba(132,168,92,0.75)';
        f.beginPath();
        f.moveTo(x - tw * 0.5, -10);
        f.lineTo(x - tw * 0.22, -10);
        f.quadraticCurveTo(x - tw * 0.3, ground * 0.7, x - tw * 0.6, ground);
        f.lineTo(x - tw * 0.95, ground);
        f.quadraticCurveTo(x - tw * 0.55, ground * 0.7, x - tw * 0.5, -10);
        f.fill();
        f.strokeStyle = 'rgba(20,30,22,0.35)';
        f.lineWidth = Math.max(1, 1.4 * k);
        for (let j = 0; j < 6; j++) {
          const bx = x + (rand() - 0.3) * tw * 0.6;
          f.beginPath();
          f.moveTo(bx, rand() * ground * 0.4);
          f.lineTo(bx + (rand() - 0.5) * 4 * k, ground * (0.5 + rand() * 0.4));
          f.stroke();
        }
      }

      // Leaf canopy across the top edge
      const leafPuffs = [];
      for (let i = 0; i < Math.round(34 * wide); i++) {
        leafPuffs.push([rand() * w, -h * 0.03 + Math.pow(rand(), 1.6) * h * 0.13, u * (0.04 + rand() * 0.05)]);
      }
      f.drawImage(blobSprite(w, Math.ceil(h * 0.25), leafPuffs, { light: '96,132,66', mid: '50,82,50', shade: '26,46,32', glint: '170,200,110' }), 0, 0);

      // The stream, banks, moss mounds, rocks and ferns
      const sTop = h * 0.72;
      f.fillStyle = vGrad(f, sTop, h, [[0, '#b7dcd0'], [0.4, '#7fb9b0'], [1, '#4f8f8a']]);
      f.beginPath();
      f.moveTo(w * 0.56, sTop);
      f.quadraticCurveTo(w * 0.47, h * 0.86, w * 0.34, h + 2);
      f.lineTo(w * 0.78, h + 2);
      f.quadraticCurveTo(w * 0.68, h * 0.85, w * 0.64, sTop);
      f.closePath();
      f.fill();
      f.strokeStyle = 'rgba(240,252,240,0.35)';
      f.lineWidth = Math.max(1, 1.5 * k);
      for (let i = 0; i < 18; i++) {
        const tt = rand();
        const y = sTop + tt * (h - sTop);
        const cx = w * (0.6 - 0.04 * tt);
        const hw = w * (0.04 + 0.18 * tt);
        const x = cx + (rand() - 0.5) * hw;
        const len = (8 + rand() * 18) * k * (0.5 + tt);
        f.beginPath();
        f.moveTo(x - len / 2, y);
        f.lineTo(x + len / 2, y);
        f.stroke();
      }
      const moss = { light: '152,186,86', mid: '84,124,56', shade: '40,70,40', glint: '200,226,130' };
      const moundPuffs = (xa, xb, n) => {
        const list = [];
        for (let i = 0; i < n; i++) list.push([xa + rand() * (xb - xa), h * (0.86 + rand() * 0.16), u * (0.06 + rand() * 0.07)]);
        return list;
      };
      const mounds = moundPuffs(-w * 0.05, w * 0.38, Math.round(12 * wide)).concat(moundPuffs(w * 0.72, w * 1.05, Math.round(10 * wide)));
      f.drawImage(blobSprite(w, h, mounds, moss), 0, 0);
      const rocks = [];
      for (let i = 0; i < 5; i++) {
        const tt = 0.3 + rand() * 0.7;
        const side = rand() < 0.5 ? -1 : 1;
        rocks.push([w * (0.6 - 0.04 * tt) + side * w * (0.04 + 0.18 * tt) * 0.95, sTop + tt * (h - sTop), u * (0.015 + rand() * 0.02) * (0.6 + tt)]);
      }
      f.drawImage(blobSprite(w, h, rocks, { light: '172,186,150', mid: '116,130,112', shade: '70,84,80', glint: '150,190,100' }), 0, 0);
      for (let i = 0; i < Math.round(10 * wide); i++) {
        const left = i % 2 === 0;
        const x = left ? w * (0.02 + rand() * 0.3) : w * (0.74 + rand() * 0.24);
        const y = h * (0.9 + rand() * 0.1);
        const len = u * (0.1 + rand() * 0.08);
        const ang = -Math.PI / 2 + (left ? 1 : -1) * (0.35 + rand() * 0.5);
        fern(f, x, y, len, ang, '#3f6a34', '#86b25a', k);
      }
      paperGrain(f, w, h);

      const rays = [];
      for (let i = 0; i < 5; i++) {
        rays.push({ x: w * (0.04 + i * 0.1 + rand() * 0.06), wTop: (0.015 + rand() * 0.03) * w, spread: (0.06 + rand() * 0.06) * w, a: 0.08 + rand() * 0.06, ph: rand() * TAU });
      }
      const flows = [];
      for (let i = 0; i < 28; i++) {
        flows.push({ u: rand(), off: rand() - 0.5, sp: 0.03 + rand() * 0.03, ph: rand() * TAU, len: (6 + rand() * 12) * k });
      }
      const spores = makeFloaters(rand, 40, { y0: 0.15, y1: 0.95, vx: [-3, 5], vy: [-10, -4], s: [6, 12], a: [0.35, 0.8] });
      return { mist, mistSpr: ellipseSprite(256, 64, '226,236,206', 1), rays, flows, spores, sTop, k };
    },
    mid(ctx, s, t, w, h) {
      drawDrifting(ctx, s.mist, s.mistSpr, t, w, h);
    },
    top(ctx, s, t, w, h) {
      const k = s.k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const dx = h * 0.42;
      for (let i = 0; i < s.rays.length; i++) {
        const r = s.rays[i];
        const a = r.a * (0.7 + 0.3 * Math.sin(t * 0.22 + r.ph));
        const g = ctx.createLinearGradient(r.x, 0, r.x + dx, h * 0.95);
        g.addColorStop(0, rgba('255,244,200', a.toFixed(3)));
        g.addColorStop(1, 'rgba(255,244,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(r.x - r.wTop / 2, -5);
        ctx.lineTo(r.x + r.wTop / 2, -5);
        ctx.lineTo(r.x + dx + r.spread / 2, h * 0.95);
        ctx.lineTo(r.x + dx - r.spread / 2, h * 0.95);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, 1.5 * k);
      for (let i = 0; i < s.flows.length; i++) {
        const fl = s.flows[i];
        const uu = (fl.u + t * fl.sp) % 1;
        const cx = w * (0.6 - 0.04 * uu);
        const hw = w * (0.04 + 0.18 * uu);
        const x = cx + fl.off * hw * 1.3;
        const y = s.sTop + uu * (h - s.sTop);
        const a = 0.55 * (0.5 + 0.5 * Math.sin(t * 1.5 + fl.ph)) * Math.min(1, uu * 8);
        if (a < 0.03) continue;
        const len = fl.len * (0.5 + uu);
        ctx.strokeStyle = rgba('255,255,248', a.toFixed(3));
        ctx.beginPath();
        ctx.moveTo(x - len / 2, y);
        ctx.lineTo(x + len / 2, y);
        ctx.stroke();
      }
      drawFloaters(ctx, s.spores, glowSprite('236,255,190'), t, w, h, k);
    }
  });

  /* 9. Paddy Fields — rice terraces mirror the last light; wires hum toward the hills. */
  defineScene('paddyDusk', 'Paddy Fields', {
    storybook: true,
    grade: 'ink',
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.3, u / 1080);
      const hz = h * 0.62;

      b.fillStyle = vGrad(b, 0, hz, [[0, '#1d3357'], [0.48, '#34507c'], [0.72, '#5a6c92'], [0.84, '#c98b7a'], [0.93, '#f0b47e'], [1, '#f7d394']]);
      b.fillRect(0, 0, w, hz + 2);
      softGlow(b, w * 0.64, hz, u * 0.8, '255,196,140', 0.42);
      softGlow(b, w * 0.64, hz, u * 0.22, '255,226,170', 0.5);
      drawMoon(b, w * 0.82, h * 0.13, u * 0.022, 0.62);
      const stars = makeStars(rand, w, h * 0.3, Math.round(50 * areaScale(w, h) + 16), k);

      const dusk = { light: '255,198,150', mid: '206,150,146', shade: '88,98,136', lx: 0.12, ly: 0.32, soft: 0.8 * k };
      const clouds = [];
      for (let i = 0; i < 4; i++) {
        const c = cumulus(rand, Math.round(u * (0.3 + rand() * 0.2)), Math.round(u * (0.12 + rand() * 0.06)), Object.assign({ tower: 0.2 + rand() * 0.25, n: 9 }, dusk));
        clouds.push(cloudItem(c, w * (rand() * 0.9 - 0.1), h * (0.06 + i * 0.085), (1.2 + rand() * 1.6) * k, w, 0.9));
      }

      // Hills on the horizon
      fillRidge(f, ridge(rand, w, hz - h * 0.035, h * 0.06, 1.4, 0.5), hz + 4, '#55678c');
      f.fillStyle = vGrad(f, hz - h * 0.1, hz, [[0, 'rgba(240,180,140,0)'], [1, 'rgba(240,180,140,0.28)']]);
      f.fillRect(0, hz - h * 0.1, w, h * 0.1 + 4);
      fillRidge(f, ridge(rand, w, hz - h * 0.008, h * 0.035, 2.2, 0.5), hz + 4, '#3d4e6e');

      // Terraces: each pane of water mirrors a band of the sky
      const K = 7;
      const lines = [];
      for (let i = 0; i <= K; i++) {
        const base = hz + (h - hz) * Math.pow(i / K, 1.55) + (i === 0 ? 0 : 0);
        const bow = (h - hz) * 0.03 * (i / K);
        const ph = rand() * TAU;
        lines.push(shapeLine(w, (p) => base + Math.sin(p * Math.PI * 1.2 + ph) * bow + Math.sin(p * 9 + ph) * bow * 0.15));
      }
      lines[K] = shapeLine(w, () => h + 6);
      const mirror = ['#f2c98e', '#e3a986', '#b78b88', '#7c8296', '#5d6c92', '#43577f', '#30466b'];
      for (let i = 0; i < K; i++) {
        const a = lines[i];
        const c = lines[i + 1];
        f.beginPath();
        f.moveTo(a[0][0], a[0][1]);
        for (let j = 1; j < a.length; j++) f.lineTo(a[j][0], a[j][1]);
        for (let j = c.length - 1; j >= 0; j--) f.lineTo(c[j][0], c[j][1]);
        f.closePath();
        const yA = ridgeY(a, w / 2);
        const yC = Math.min(h, ridgeY(c, w / 2));
        f.fillStyle = vGrad(f, yA, yC, [[0, mirror[i]], [1, mirror[Math.min(K - 1, i + 1)]]]);
        f.fill();
      }
      f.save();
      f.globalCompositeOperation = 'lighter';
      softGlow(f, w * 0.64, hz + (h - hz) * 0.12, u * 0.35, '255,190,130', 0.22);
      f.restore();
      for (let i = 1; i < K; i++) {
        const pts = lines[i];
        const depth = i / K;
        strokeRidge(f, pts, '#26382a', (1.5 + 6 * depth) * k);
        strokeRidge(f, pts.map((p) => [p[0], p[1] - (1 + 3 * depth) * k]), 'rgba(86,112,70,0.8)', (1 + 2 * depth) * k);
        f.strokeStyle = 'rgba(38,58,40,0.9)';
        f.lineWidth = Math.max(1, (0.8 + 1.6 * depth) * k);
        f.beginPath();
        const gap = (10 + 22 * depth) * k;
        for (let x = rand() * gap; x < w; x += gap * (0.7 + rand() * 0.6)) {
          const y = ridgeY(pts, x) - (1 + 3 * depth) * k;
          const th = (3 + 9 * depth) * k;
          f.moveTo(x, y);
          f.lineTo(x - th * 0.25, y - th);
          f.moveTo(x, y);
          f.lineTo(x + th * 0.2, y - th * 0.9);
        }
        f.stroke();
      }

      // Farmhouse with a lit window, and a clump of trees
      const hx = w * 0.18;
      const hy = ridgeY(lines[1], hx) - 1;
      const hsz = u * 0.05;
      f.drawImage(blobSprite(Math.ceil(hsz * 4), Math.ceil(hsz * 2.4), [[hsz * 0.8, hsz * 1.4, hsz * 0.6], [hsz * 1.4, hsz * 1.1, hsz * 0.7], [hsz * 2.1, hsz * 1.5, hsz * 0.55]], { light: '52,68,70', mid: '36,50,54', shade: '24,34,40' }), hx - hsz * 2.6, hy - hsz * 2.2);
      f.fillStyle = '#1d2834';
      f.fillRect(hx - hsz * 0.6, hy - hsz * 0.55, hsz * 1.2, hsz * 0.55);
      f.beginPath();
      f.moveTo(hx - hsz * 0.8, hy - hsz * 0.55);
      f.lineTo(hx - hsz * 0.35, hy - hsz * 0.95);
      f.lineTo(hx + hsz * 0.35, hy - hsz * 0.95);
      f.lineTo(hx + hsz * 0.8, hy - hsz * 0.55);
      f.closePath();
      f.fill();
      softGlow(f, hx + hsz * 0.15, hy - hsz * 0.3, hsz * 1.4, '255,200,120', 0.4);
      f.fillStyle = '#ffd27a';
      f.fillRect(hx + hsz * 0.02, hy - hsz * 0.4, hsz * 0.26, hsz * 0.18);

      // Utility poles walking away toward the hills, wires sagging between them
      const N = 6;
      const poles = [];
      for (let i = 0; i < N; i++) {
        const tt = Math.pow(i / (N - 1), 0.62);
        const sc = 1 - tt * 0.93;
        const x = w * (0.9 - tt * 0.56);
        const yb = h * 1.02 - tt * (h * 1.02 - hz - h * 0.02);
        poles.push({ x, yb, top: yb - h * 0.5 * sc, sc });
      }
      f.strokeStyle = '#141c26';
      f.fillStyle = '#141c26';
      f.lineCap = 'round';
      poles.forEach((p) => {
        f.lineWidth = Math.max(1, 7 * k * p.sc);
        f.beginPath();
        f.moveTo(p.x, p.yb);
        f.lineTo(p.x, p.top);
        f.stroke();
        f.lineWidth = Math.max(1, 4 * k * p.sc);
        f.beginPath();
        f.moveTo(p.x - u * 0.05 * p.sc, p.top + u * 0.02 * p.sc);
        f.lineTo(p.x + u * 0.05 * p.sc, p.top + u * 0.02 * p.sc);
        f.stroke();
      });
      f.lineWidth = Math.max(0.8, 1.3 * k);
      for (let i = 0; i < N; i++) {
        const a = poles[i];
        const c = i + 1 < N ? poles[i + 1] : null;
        [-1, 1].forEach((sd) => {
          const ax = a.x + sd * u * 0.045 * a.sc;
          const ay = a.top + u * 0.02 * a.sc;
          const bx = c ? c.x + sd * u * 0.045 * c.sc : w * 0.2;
          const by = c ? c.top + u * 0.02 * c.sc : hz - h * 0.01;
          const sag = Math.abs(bx - ax) * 0.06 + 4 * k;
          f.beginPath();
          f.moveTo(ax, ay);
          f.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
          f.stroke();
          if (i === 0) {
            f.beginPath();
            f.moveTo(ax, ay);
            f.quadraticCurveTo(ax + w * 0.08, ay + h * 0.01, w + 20, ay - h * 0.06);
            f.stroke();
          }
        });
      }
      paperGrain(f, w, h);

      const glints = [];
      for (let i = 0; i < 90; i++) {
        const tt = Math.pow(rand(), 1.3);
        glints.push({ x: rand(), y: hz + 4 * k + tt * (h - hz) * 0.95, len: (6 + rand() * 16) * k * (0.5 + tt), a: 0.3 * (1 - tt * 0.5), f: 0.4 + rand() * 0.9, ph: rand() * TAU });
      }
      const flies = makeFloaters(rand, 26, { y0: 0.66, y1: 0.96, vx: [-6, 6], vy: [-5, 5], s: [10, 18], a: [0.4, 0.95] });
      const birds = [];
      for (let i = 0; i < 3; i++) birds.push({ y: h * (0.2 + rand() * 0.25), s: (5 + rand() * 4) * k, sp: (60 + rand() * 40) * k, off: rand() * 30, ph: rand() * TAU });
      return { stars, clouds, glints, flies, birds, k };
    },
    mid(ctx, s, t, w) {
      drawStars(ctx, s.stars, t);
      drawClouds(ctx, s.clouds, t, w);
    },
    top(ctx, s, t, w, h) {
      drawGlints(ctx, s.glints, t, w, s.k, '255,226,190');
      drawFloaters(ctx, s.flies, glowSprite('255,226,130'), t, w, h, s.k);
      for (let i = 0; i < s.birds.length; i++) {
        const bd = s.birds[i];
        const x = ((t + bd.off) * bd.sp) % (w * 3) - w * 0.2;
        if (x > w + 20) continue;
        const y = bd.y + Math.sin(t * 0.8 + bd.ph) * 10 * s.k;
        drawBird(ctx, x, y, bd.s, Math.sin(t * 9 + bd.ph), 'rgba(20,28,40,0.85)', Math.max(1, 1.3 * s.k));
      }
    }
  });

  /* 10. Rainy Window — a desk by the window on a wet night; the lamp is warm. */
  defineScene('rainyWindow', 'Rainy Window', {
    storybook: true,
    grade: 'ink',
    build(L) {
      const { w, h, u, rand, b, f } = L;
      const k = Math.max(0.3, u / 1080);
      const portrait = h > w * 1.1;
      const gx0 = w * (portrait ? 0.06 : 0.17);
      const gx1 = w * (portrait ? 0.94 : 0.83);
      const gy0 = h * 0.07;
      const gy1 = h * 0.71;
      const deskY = h * 0.78;

      // Outside: hills and houses at night, lights blurred by the rain
      b.fillStyle = vGrad(b, 0, h, [[0, '#0d1826'], [0.45, '#18293b'], [0.7, '#24394b'], [1, '#2b3f4d']]);
      b.fillRect(0, 0, w, h);
      const hill = rollLine(rand, w, h * 0.55, h * 0.04, 1.4, 0);
      fillRidge(b, hill, h, '#142231');
      const town = rollLine(rand, w, h * 0.61, h * 0.02, 2.4, 0);
      fillRidge(b, town, h, '#192a38');
      for (let i = 0; i < Math.round(44 * Math.min(2.4, w / u)); i++) {
        const x = rand() * w;
        const y = ridgeY(town, x) + rand() * h * 0.12;
        const s = (10 + rand() * 16) * k;
        b.fillStyle = '#1d2f3d';
        b.fillRect(x - s / 2, y - s * 0.7, s, s * 0.7 + h * 0.1);
        b.beginPath();
        b.moveTo(x - s * 0.6, y - s * 0.7);
        b.lineTo(x, y - s * 1.1);
        b.lineTo(x + s * 0.6, y - s * 0.7);
        b.closePath();
        b.fill();
        if (rand() < 0.55) {
          b.fillStyle = rand() < 0.8 ? '#ffc979' : '#9fd8e0';
          b.fillRect(x - s * 0.22, y - s * 0.48, s * 0.18, s * 0.2);
        }
      }
      for (let i = 0; i < 26; i++) {
        const warmLight = rand() < 0.7;
        softGlow(b, rand() * w, h * (0.45 + rand() * 0.3), u * (0.02 + rand() * 0.04), warmLight ? '255,196,120' : '140,210,220', 0.3 + rand() * 0.25);
      }
      b.fillStyle = vGrad(b, h * 0.4, h * 0.75, [[0, 'rgba(120,150,170,0)'], [1, 'rgba(120,150,170,0.18)']]);
      b.fillRect(0, h * 0.4, w, h * 0.35);

      // The room: wall with the window cut out
      f.fillStyle = vGrad(f, 0, h, [[0, '#2a2420'], [0.6, '#352c25'], [1, '#2a221d']]);
      f.fillRect(0, 0, w, h);
      softGlow(f, w * 0.1, h * 0.62, u * 0.9, '255,190,120', 0.2);
      f.save();
      f.globalCompositeOperation = 'destination-out';
      f.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      f.restore();
      f.fillStyle = 'rgba(120,160,190,0.05)';
      f.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      for (let i = 0; i < 160; i++) {
        f.fillStyle = 'rgba(200,225,240,' + (0.08 + rand() * 0.14).toFixed(3) + ')';
        f.beginPath();
        f.arc(gx0 + rand() * (gx1 - gx0), gy0 + rand() * (gy1 - gy0), (0.6 + rand() * 1.4) * k, 0, TAU);
        f.fill();
      }

      // Window frame with a row of small panes at the top
      const fw = Math.max(6, 16 * k);
      f.fillStyle = '#4a3a2e';
      f.fillRect(gx0 - fw, gy0 - fw, gx1 - gx0 + fw * 2, fw);
      f.fillRect(gx0 - fw, gy1, gx1 - gx0 + fw * 2, fw * 1.6);
      f.fillRect(gx0 - fw, gy0 - fw, fw, gy1 - gy0 + fw * 2);
      f.fillRect(gx1, gy0 - fw, fw, gy1 - gy0 + fw * 2);
      const transom = gy0 + (gy1 - gy0) * 0.2;
      f.fillRect(gx0, transom, gx1 - gx0, fw * 0.6);
      for (let i = 1; i < 4; i++) f.fillRect(gx0 + ((gx1 - gx0) * i) / 4 - fw * 0.3, gy0, fw * 0.6, transom - gy0);
      f.fillStyle = 'rgba(255,200,140,0.22)';
      f.fillRect(gx0 - fw, gy1, gx1 - gx0 + fw * 2, 2 * k);
      f.fillRect(gx0 - fw, gy0 - fw, 2 * k, gy1 - gy0 + fw * 2);

      // Curtains, tied back at the sides
      f.fillStyle = '#211b17';
      f.fillRect(gx0 - w * 0.1, gy0 - fw * 2.4, gx1 - gx0 + w * 0.2, fw * 0.6);
      const curtain = (outer, inner) => {
        const g = f.createLinearGradient(outer, 0, inner, 0);
        for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? '#3c5a5c' : '#4f7173');
        f.fillStyle = g;
        f.beginPath();
        f.moveTo(outer, gy0 - fw * 2);
        f.lineTo(inner, gy0 - fw * 2);
        f.quadraticCurveTo(inner + (outer - inner) * 0.55, h * 0.5, outer + (inner - outer) * 0.2, deskY);
        f.lineTo(outer, deskY);
        f.closePath();
        f.fill();
      };
      curtain(gx0 - w * 0.09, gx0 + w * 0.035);
      curtain(gx1 + w * 0.09, gx1 - w * 0.035);

      // Desk
      f.fillStyle = vGrad(f, deskY, h, [[0, '#6b4a33'], [0.08, '#5a3e2b'], [1, '#3a281c']]);
      f.fillRect(0, deskY, w, h - deskY);
      f.fillStyle = 'rgba(255,210,150,0.35)';
      f.fillRect(0, deskY, w, 2 * k);
      f.strokeStyle = 'rgba(30,18,10,0.18)';
      f.lineWidth = Math.max(1, k);
      for (let i = 0; i < 36; i++) {
        const y = deskY + 4 * k + rand() * (h - deskY);
        f.beginPath();
        f.moveTo(0, y);
        f.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 8 * k, w * 0.6, y + (rand() - 0.5) * 8 * k, w, y + (rand() - 0.5) * 6 * k);
        f.stroke();
      }

      // Desk lamp on the left, its warm pool on the desk
      const lx = w * (portrait ? 0.12 : 0.1);
      const sx = lx + u * 0.12;
      const sy = deskY - u * 0.2;
      softGlow(f, sx + u * 0.03, deskY + h * 0.05, u * 0.42, '255,200,130', 0.34);
      f.fillStyle = '#2b3a3a';
      f.save();
      f.translate(lx, deskY + u * 0.012);
      f.scale(1, 0.3);
      f.beginPath();
      f.arc(0, 0, u * 0.04, 0, TAU);
      f.fill();
      f.restore();
      f.strokeStyle = '#2b3a3a';
      f.lineWidth = Math.max(2, 6 * k);
      f.beginPath();
      f.moveTo(lx, deskY + u * 0.005);
      f.lineTo(lx + u * 0.03, deskY - u * 0.14);
      f.lineTo(sx, sy);
      f.stroke();
      f.fillStyle = '#3d5452';
      f.beginPath();
      f.moveTo(sx - u * 0.035, sy - u * 0.015);
      f.lineTo(sx + u * 0.015, sy - u * 0.05);
      f.lineTo(sx + u * 0.075, sy + u * 0.03);
      f.lineTo(sx + u * 0.005, sy + u * 0.06);
      f.closePath();
      f.fill();
      softGlow(f, sx + u * 0.04, sy + u * 0.05, u * 0.1, '255,214,150', 0.65);

      // Mug of tea, a notebook, a stack of books and a plant
      const mx = w * (portrait ? 0.36 : 0.3);
      const mw = u * 0.045;
      const mh = u * 0.05;
      f.fillStyle = '#e9dfcc';
      f.fillRect(mx - mw / 2, deskY - mh, mw, mh);
      f.strokeStyle = '#e9dfcc';
      f.lineWidth = Math.max(2, 5 * k);
      f.beginPath();
      f.arc(mx + mw / 2, deskY - mh * 0.55, mh * 0.22, -Math.PI / 2, Math.PI / 2);
      f.stroke();
      f.fillStyle = 'rgba(120,80,50,0.35)';
      f.fillRect(mx + mw * 0.1, deskY - mh, mw * 0.4, mh);
      f.fillStyle = '#5a3a24';
      f.fillRect(mx - mw / 2 + 2 * k, deskY - mh, mw - 4 * k, 3 * k);
      const nbx = w * 0.46;
      f.fillStyle = '#efe6d2';
      f.beginPath();
      f.moveTo(nbx, deskY + h * 0.03);
      f.lineTo(nbx + u * 0.2, deskY + h * 0.03);
      f.lineTo(nbx + u * 0.23, deskY + h * 0.11);
      f.lineTo(nbx - u * 0.02, deskY + h * 0.11);
      f.closePath();
      f.fill();
      f.strokeStyle = 'rgba(80,100,120,0.35)';
      f.lineWidth = Math.max(1, k);
      for (let i = 1; i < 6; i++) {
        const yy = deskY + h * (0.03 + 0.08 * (i / 6));
        f.beginPath();
        f.moveTo(nbx - u * 0.02 * (i / 6) + u * 0.01, yy);
        f.lineTo(nbx + u * 0.2 + u * 0.03 * (i / 6) - u * 0.01, yy);
        f.stroke();
      }
      f.strokeStyle = '#d9a441';
      f.lineWidth = Math.max(2, 4 * k);
      f.beginPath();
      f.moveTo(nbx + u * 0.05, deskY + h * 0.1);
      f.lineTo(nbx + u * 0.16, deskY + h * 0.045);
      f.stroke();
      const bx = w * (portrait ? 0.7 : 0.74);
      const spines = ['#7a3b2e', '#2f5d62', '#c49a4a', '#45607a'];
      let by = deskY;
      for (let i = 0; i < 4; i++) {
        const bw = u * (0.17 - i * 0.018);
        const bh = u * (0.024 + rand() * 0.01);
        const off = (rand() - 0.5) * u * 0.02;
        f.fillStyle = spines[i];
        f.fillRect(bx - bw / 2 + off, by - bh, bw, bh);
        f.fillStyle = 'rgba(240,230,210,0.85)';
        f.fillRect(bx + bw / 2 + off - u * 0.006, by - bh + 2 * k, u * 0.004, bh - 4 * k);
        by -= bh;
      }
      const px = w * (portrait ? 0.86 : 0.88);
      const pw = u * 0.07;
      const ph = u * 0.07;
      for (let i = 0; i < 9; i++) {
        const ang = -Math.PI / 2 + (i / 8 - 0.5) * 2.2;
        const len = u * (0.09 + rand() * 0.07);
        const ex = px + Math.cos(ang) * len;
        const ey = deskY - ph + Math.sin(ang) * len;
        f.fillStyle = i % 2 ? '#4f7a43' : '#6c9a55';
        f.beginPath();
        f.moveTo(px, deskY - ph);
        f.quadraticCurveTo((px + ex) / 2 + Math.cos(ang + 1.2) * len * 0.25, (deskY - ph + ey) / 2 + Math.sin(ang + 1.2) * len * 0.25, ex, ey);
        f.quadraticCurveTo((px + ex) / 2 + Math.cos(ang - 1.2) * len * 0.25, (deskY - ph + ey) / 2 + Math.sin(ang - 1.2) * len * 0.25, px, deskY - ph);
        f.fill();
      }
      f.fillStyle = '#b0613f';
      f.beginPath();
      f.moveTo(px - pw / 2, deskY - ph);
      f.lineTo(px + pw / 2, deskY - ph);
      f.lineTo(px + pw * 0.38, deskY);
      f.lineTo(px - pw * 0.38, deskY);
      f.closePath();
      f.fill();
      f.fillStyle = 'rgba(255,220,180,0.18)';
      f.fillRect(px - pw / 2, deskY - ph, pw * 0.3, ph);
      paperGrain(f, w, h);

      const drops = [];
      const nDrops = Math.round(70 * Math.min(2.4, w / u));
      for (let i = 0; i < nDrops; i++) {
        drops.push({ x: gx0 + rand() * (gx1 - gx0), y: rand(), r: (1.5 + rand() * 3) * k, sp: (5 + rand() * 12) * k, ph: rand() * TAU, trail: (10 + rand() * 30) * k });
      }
      const streaks = [];
      for (let i = 0; i < 90; i++) streaks.push({ x: rand(), y: rand(), len: (14 + rand() * 22) * k, sp: (380 + rand() * 220) * k });
      return { gx0, gx1, gy0, gy1, drops, streaks, mx, mTop: deskY - mh, k };
    },
    mid(ctx, s, t, w, h) {
      ctx.strokeStyle = 'rgba(190,215,235,0.22)';
      ctx.lineWidth = Math.max(1, 1.1 * s.k);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < s.streaks.length; i++) {
        const st = s.streaks[i];
        const H = h + st.len;
        const y = ((((st.y * H + t * st.sp) % H) + H) % H) - st.len;
        const x = st.x * w + y * 0.08;
        ctx.moveTo(x, y);
        ctx.lineTo(x + st.len * 0.08, y + st.len);
      }
      ctx.stroke();
    },
    top(ctx, s, t) {
      const k = s.k;
      const H = s.gy1 - s.gy0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(s.gx0, s.gy0, s.gx1 - s.gx0, H);
      ctx.clip();
      for (let i = 0; i < s.drops.length; i++) {
        const d = s.drops[i];
        const y = s.gy0 + ((((d.y * H + t * d.sp) % H) + H) % H);
        const x = d.x + Math.sin(t * 0.8 + d.ph) * 0.6 * k;
        ctx.strokeStyle = 'rgba(200,225,240,0.12)';
        ctx.lineWidth = d.r * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, Math.max(s.gy0, y - d.trail));
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(180,210,230,0.35)';
        ctx.beginPath();
        ctx.arc(x, y, d.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(x - d.r * 0.3, y - d.r * 0.3, d.r * 0.35, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, 3 * k);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = 'rgba(255,246,230,' + (0.12 + 0.04 * i).toFixed(2) + ')';
        ctx.beginPath();
        for (let j = 0; j <= 12; j++) {
          const yy = j / 12;
          const x = s.mx + (i - 1) * 6 * k + Math.sin(t * 0.9 + i * 2 + yy * 5) * 6 * k * (0.4 + yy);
          const y = s.mTop - 4 * k - yy * 70 * k;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  });

  /* ---------- Engine ---------- */

  function buildInstance(def, w, h) {
    const back = makeCanvas(w, h);
    const front = def.front === false ? null : makeCanvas(w, h);
    const L = {
      w,
      h,
      u: Math.min(w, h),
      rand: rng(hashStr(def.id) ^ 0x5bd1e995),
      b: back.getContext('2d'),
      f: front ? front.getContext('2d') : null
    };
    const state = def.build(L) || {};
    return { def, w, h, u: L.u, back, front, state };
  }

  function drawInstance(ctx, inst, t) {
    const def = inst.def;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(inst.back, 0, 0);
    if (def.mid) def.mid(ctx, inst.state, t, inst.w, inst.h, inst.u);
    if (inst.front) ctx.drawImage(inst.front, 0, 0);
    if (def.top) def.top(ctx, inst.state, t, inst.w, inst.h, inst.u);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  const thumbCache = {};
  function thumbnail(id) {
    if (thumbCache[id] !== undefined) return thumbCache[id];
    const def = SCENES[id];
    if (!def) return '';
    try {
      const w = 384;
      const h = 240;
      const inst = buildInstance(def, w, h);
      const c = makeCanvas(w, h);
      drawInstance(c.getContext('2d'), inst, 24);
      thumbCache[id] = c.toDataURL('image/jpeg', 0.84);
    } catch (e) {
      thumbCache[id] = '';
    }
    return thumbCache[id];
  }

  const thumbQueue = [];
  let thumbPumping = false;
  function pumpThumbs() {
    const job = thumbQueue.shift();
    if (!job) {
      thumbPumping = false;
      return;
    }
    try { job[1](thumbnail(job[0])); } catch (_) {}
    setTimeout(pumpThumbs, 16);
  }
  function thumbnailAsync(id, cb) {
    if (thumbCache[id] !== undefined) {
      cb(thumbCache[id]);
      return;
    }
    thumbQueue.push([id, cb]);
    if (!thumbPumping) {
      thumbPumping = true;
      setTimeout(pumpThumbs, 60);
    }
  }

  function create(canvas) {
    if (!canvas || !canvas.getContext) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const reduced = () => Boolean(mq && mq.matches);
    const FRAME_MS = 1000 / 30; // 30 fps is plenty for slow ambient motion
    const t0 = performance.now();
    let inst = null;
    let currentId = null;
    let shown = false;
    let raf = 0;
    let last = 0;
    let fade = null;
    let resizeTimer = 0;

    function targetSize() {
      const scale = Math.min(window.devicePixelRatio || 1, 1.25);
      return {
        w: Math.max(1, Math.round((window.innerWidth || 1280) * scale)),
        h: Math.max(1, Math.round((window.innerHeight || 720) * scale))
      };
    }

    function rebuild() {
      if (!currentId) return;
      const sz = targetSize();
      if (canvas.width !== sz.w || canvas.height !== sz.h) {
        canvas.width = sz.w;
        canvas.height = sz.h;
      }
      inst = buildInstance(SCENES[currentId], sz.w, sz.h);
    }

    function paint(now) {
      if (!inst) return;
      drawInstance(ctx, inst, (now - t0) / 1000);
      if (fade) {
        const a = 1 - (now - fade.start) / 1100;
        if (a <= 0) {
          fade = null;
        } else {
          ctx.globalAlpha = a;
          ctx.drawImage(fade.img, 0, 0, canvas.width, canvas.height);
          ctx.globalAlpha = 1;
        }
      }
    }

    function loop(now) {
      raf = 0;
      if (!shown || document.hidden || !inst) return;
      if (now - last >= FRAME_MS - 3) {
        last = now;
        paint(now);
      }
      raf = requestAnimationFrame(loop);
    }

    function start() {
      if (raf || !shown || document.hidden || !inst) return;
      if (reduced()) {
        paint(performance.now());
        return;
      }
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!shown) return;
        rebuild();
        fade = null;
        paint(performance.now());
      }, 180);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });
    if (mq) {
      const onMotionPref = () => {
        stop();
        if (shown) {
          paint(performance.now());
          start();
        }
      };
      if (mq.addEventListener) mq.addEventListener('change', onMotionPref);
      else if (mq.addListener) mq.addListener(onMotionPref);
    }

    return {
      show(id) {
        if (!SCENES[id]) return false;
        if (shown && inst && currentId === id) return true;
        if (shown && inst && !reduced()) {
          // Crossfade from the previous scene inside the same canvas
          const snap = makeCanvas(canvas.width, canvas.height);
          snap.getContext('2d').drawImage(canvas, 0, 0);
          fade = { img: snap, start: performance.now() };
        } else {
          fade = null;
        }
        currentId = id;
        try {
          rebuild();
        } catch (e) {
          console.warn('Scene failed to build:', e);
          return false;
        }
        shown = true;
        paint(performance.now());
        canvas.classList.add('visible');
        start();
        return true;
      },
      hide() {
        if (!shown) return;
        shown = false;
        stop();
        canvas.classList.remove('visible');
      },
      current() {
        return shown ? currentId : null;
      }
    };
  }

  // Storybook scenes first: new users start on the first one in the list.
  const SCENE_IDS = Object.keys(SCENES);
  const SCENE_ORDER = SCENE_IDS.filter((id) => SCENES[id].storybook)
    .concat(SCENE_IDS.filter((id) => !SCENES[id].storybook));

  window.FocusScenes = {
    list: SCENE_ORDER.map((id) => ({ id, name: SCENES[id].name, grade: SCENES[id].grade === 'paper' ? 'paper' : 'ink' })),
    create,
    thumbnail,
    thumbnailAsync
  };
})();
