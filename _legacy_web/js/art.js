/* =========================================================
   深淵討伐 — 場景美術與離屏素材（純 Canvas 2D 程序化繪製）
   ---------------------------------------------------------
   - 1600×900 邏輯座標、1.5× 內部解析度
   - buildFloor()：暗黑石造祭壇、緋紅七芒星法陣、六座小法陣、
     外圈石階與哥德尖冠、四角火盆
   - buildSprites()：加色光暈 / 沙塵煙霧貼圖
   ========================================================= */
(function () {
  'use strict';

  const W = 1600;
  const H = 900;
  const K = 1.5;
  const TAU = Math.PI * 2;
  const PI = Math.PI;

  const ARENA = { x: 800, y: 448, r: 386 };
  const OUTER_R = 424;

  const BRAZIERS = [45, 135, 225, 315].map((deg, i) => {
    const a = (deg * PI) / 180;
    return {
      x: ARENA.x + Math.cos(a) * 468,
      y: ARENA.y + Math.sin(a) * 468,
      seed: i * 1.73 + 0.4,
      angle: a
    };
  });

  /* 供粒子 / 光暈使用的色調 */
  const TINTS = {
    gold: [246, 198, 104],
    goldHi: [255, 236, 178],
    white: [255, 248, 232],
    crimson: [242, 88, 102],
    red: [255, 96, 86],
    teal: [116, 218, 228],
    cyan: [144, 234, 244],
    violet: [183, 130, 240],
    amber: [245, 178, 86],
    steel: [198, 219, 238],
    smoke: [188, 164, 130]
  };

  const RGB = {
    gold: '245,198,106',
    goldHi: '255,236,180',
    white: '255,247,228',
    crimson: '240,88,102',
    red: '255,96,88',
    teal: '117,218,228',
    cyan: '142,232,240',
    violet: '183,128,241',
    amber: '244,178,88',
    steel: '193,215,236'
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  }

  /* =====================================================
     發光 / 煙霧貼圖
     ===================================================== */
  function makeGlowSprite(rgb) {
    const c = makeCanvas(128, 128);
    const g = c.getContext('2d');
    const [r, gr, b] = rgb;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${r},${gr},${b},1)`);
    grad.addColorStop(0.18, `rgba(${r},${gr},${b},0.82)`);
    grad.addColorStop(0.42, `rgba(${r},${gr},${b},0.36)`);
    grad.addColorStop(0.72, `rgba(${r},${gr},${b},0.09)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return c;
  }

  function makeSmokeSprite(rgb) {
    const c = makeCanvas(128, 128);
    const g = c.getContext('2d');
    const [r, gr, b] = rgb;
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, `rgba(${r},${gr},${b},0.55)`);
    grad.addColorStop(0.38, `rgba(${r},${gr},${b},0.34)`);
    grad.addColorStop(0.72, `rgba(${r},${gr},${b},0.11)`);
    grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    /* 內部不規則雲團，避免看起來像單調圓形 */
    const rnd = mulberry32(r + gr * 3 + b * 7);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU;
      const d = rnd() * 26;
      const rr = 16 + rnd() * 22;
      const x = 64 + Math.cos(a) * d;
      const y = 64 + Math.sin(a) * d;
      const sg = g.createRadialGradient(x, y, 0, x, y, rr);
      sg.addColorStop(0, `rgba(${r},${gr},${b},0.14)`);
      sg.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      g.fillStyle = sg;
      g.beginPath();
      g.arc(x, y, rr, 0, TAU);
      g.fill();
    }
    return c;
  }

  function buildSprites() {
    const glow = {};
    for (const key of Object.keys(TINTS)) glow[key] = makeGlowSprite(TINTS[key]);
    const smoke = {
      warm: makeSmokeSprite([182, 154, 118]),
      pale: makeSmokeSprite([214, 192, 158]),
      red: makeSmokeSprite([186, 68, 74]),
      violet: makeSmokeSprite([118, 82, 152]),
      dark: makeSmokeSprite([72, 61, 58])
    };
    return { glow, smoke };
  }

  /* =====================================================
     法陣繪製工具
     ===================================================== */
  function addCircleSub(P, x, y, r) {
    P.moveTo(x + r, y);
    P.arc(x, y, r, 0, TAU);
  }

  function addDiamondSub(P, x, y, s) {
    P.moveTo(x, y - s);
    P.lineTo(x + s, y);
    P.lineTo(x, y + s);
    P.lineTo(x - s, y);
    P.closePath();
  }

  function addPolySub(P, pts) {
    P.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) P.lineTo(pts[i][0], pts[i][1]);
    P.closePath();
  }

  /*
    三層筆觸：暗紅寬底 → 緋紅主線 → 亮粉細線
    在離屏畫布上疊出「發光法陣」的霓虹層次，執行期不需 shadowBlur。
  */
  function sigilStroke(g, P, strength, w, thin) {
    strength = strength === undefined ? 1 : strength;
    w = w === undefined ? 1 : w;
    thin = thin === undefined ? 1 : thin;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = `rgba(96,14,36,${0.34 * strength})`;
    g.lineWidth = 5.6 * w;
    g.stroke(P);
    g.strokeStyle = `rgba(201,45,79,${0.58 * strength * thin})`;
    g.lineWidth = 2.15 * w;
    g.stroke(P);
    g.strokeStyle = `rgba(255,132,155,${0.5 * strength * thin})`;
    g.lineWidth = 0.78 * w;
    g.stroke(P);
    g.restore();
  }

  const RUNE_TYPES = [
    [[0, -1, 0, 1], [-0.62, -0.48, 0, -1], [0, -1, 0.62, -0.48], [-0.55, 0.42, 0.55, 0.42]],
    [[0, -1, 0.75, 0], [0.75, 0, 0, 1], [0, 1, -0.75, 0], [-0.75, 0, 0, -1]],
    [[-0.5, -1, -0.5, 0.9], [-0.5, -1, 0.58, -0.58], [-0.5, 0.05, 0.36, 0.45]],
    [[-0.7, -0.8, 0.7, 0.8], [0.7, -0.8, -0.7, 0.8], [-0.8, 0.88, 0.8, 0.88]],
    [[0, 1, 0, 0.25], [0, 0.25, -0.7, -0.68], [0, 0.25, 0.7, -0.68], [0, 0.25, 0, -1]],
    [[0, 1, 0, -1], [-0.65, -0.25, 0, -1], [0, -1, 0.65, -0.25]],
    [[-0.55, -0.9, 0.48, -0.35], [-0.48, 0.35, 0.52, -0.35], [-0.55, 0.9, 0.48, 0.35]],
    [[0, -1, 0.82, 0.8], [0.82, 0.8, -0.82, 0.8], [-0.82, 0.8, 0, -1]],
    [[-0.6, -0.8, 0.6, -0.8], [-0.6, 0.8, 0.6, 0.8], [-0.42, -0.8, 0.5, 0.8]]
  ];

  function addRuneSub(P, angle, radius, size, type) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = cos * radius;
    const ty = sin * radius;
    const ux = -sin;
    const uy = cos;
    const segs = RUNE_TYPES[type % RUNE_TYPES.length];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const x1 = tx + (s[0] * ux + s[1] * cos) * size;
      const y1 = ty + (s[0] * uy + s[1] * sin) * size;
      const x2 = tx + (s[2] * ux + s[3] * cos) * size;
      const y2 = ty + (s[2] * uy + s[3] * sin) * size;
      P.moveTo(x1, y1);
      P.lineTo(x2, y2);
    }
  }

  function drawRitualSigil(g, rnd) {
    /* ---- 外圈多重圓環 ---- */
    let P = new Path2D();
    [372, 361.2, 345, 337].forEach((r) => addCircleSub(P, 0, 0, r));
    sigilStroke(g, P, 0.9, 1.1, 0.9);

    P = new Path2D();
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48 + TAU / 96;
      addDiamondSub(P, Math.cos(a) * 366.4, Math.sin(a) * 366.4, i % 4 === 0 ? 4.4 : 2.8);
    }
    sigilStroke(g, P, 0.82, 0.82, 0.82);

    /* 外圈符文帶 */
    P = new Path2D();
    for (let i = 0; i < 48; i++) {
      addRuneSub(P, (i * TAU) / 48 + 0.02, 353.2, 9.2, Math.floor(rnd() * 9));
    }
    sigilStroke(g, P, 0.94, 0.98, 0.86);

    /* ---- 外層七芒星 {7/3} ---- */
    const outerPts = [];
    for (let k = 0; k < 7; k++) {
      const a = -PI / 2 + (k * TAU) / 7;
      outerPts.push({ x: Math.cos(a) * 332, y: Math.sin(a) * 332 });
    }
    P = new Path2D();
    for (let k = 0; k < 7; k++) {
      P.moveTo(outerPts[k].x, outerPts[k].y);
      const q = outerPts[(k + 3) % 7];
      P.lineTo(q.x, q.y);
    }
    sigilStroke(g, P, 1.0, 1.24, 1);

    P = new Path2D();
    for (let k = 0; k < 7; k++) {
      addCircleSub(P, outerPts[k].x, outerPts[k].y, 10.5);
      addDiamondSub(P, outerPts[k].x, outerPts[k].y, 4.6);
    }
    sigilStroke(g, P, 0.86, 0.9, 0.95);

    P = new Path2D();
    for (let k = 0; k < 7; k++) addCircleSub(P, outerPts[k].x, outerPts[k].y, 2.4);
    sigilStroke(g, P, 1, 0.9, 1);

    /* ---- 內層七芒星 {7/2} ---- */
    const innerPts = [];
    for (let k = 0; k < 7; k++) {
      const a = -PI / 2 + PI / 7 + (k * TAU) / 7;
      innerPts.push({ x: Math.cos(a) * 180, y: Math.sin(a) * 180 });
    }
    P = new Path2D();
    for (let k = 0; k < 7; k++) {
      P.moveTo(innerPts[k].x, innerPts[k].y);
      const q = innerPts[(k + 2) % 7];
      P.lineTo(q.x, q.y);
    }
    sigilStroke(g, P, 0.74, 0.95, 0.86);

    /* ---- 中央圓環組 ---- */
    P = new Path2D();
    [128, 114, 86, 64, 43].forEach((r) => addCircleSub(P, 0, 0, r));
    sigilStroke(g, P, 0.95, 1.1, 1);

    P = new Path2D();
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48;
      const r1 = 131;
      const r2 = i % 4 === 0 ? 142 : 137;
      P.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      P.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    }
    sigilStroke(g, P, 0.82, 0.9, 0.86);

    P = new Path2D();
    for (let i = 0; i < 7; i++) {
      const a = -PI / 2 + (i * TAU) / 7;
      addDiamondSub(P, Math.cos(a) * 198, Math.sin(a) * 198, 5);
    }
    sigilStroke(g, P, 0.8, 0.85, 0.86);

    /* ---- 六座環繞小法陣 ---- */
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      const ox = Math.cos(a) * 296;
      const oy = Math.sin(a) * 296;

      P = new Path2D();
      [68, 58, 42, 12].forEach((r) => addCircleSub(P, ox, oy, r));
      sigilStroke(g, P, 0.86, 1.0, 0.9);

      P = new Path2D();
      for (let k = 0; k < 12; k++) {
        const ang = a + (k * TAU) / 12;
        const r1 = 60.5;
        const r2 = 66;
        P.moveTo(ox + Math.cos(ang) * r1, oy + Math.sin(ang) * r1);
        P.lineTo(ox + Math.cos(ang) * r2, oy + Math.sin(ang) * r2);
      }
      sigilStroke(g, P, 0.72, 0.8, 0.82);

      /* 兩個交疊正方形 = 八角星 */
      P = new Path2D();
      const sq1 = [];
      const sq2 = [];
      for (let k = 0; k < 4; k++) {
        const a1 = a + (k * PI) / 2;
        const a2 = a + PI / 4 + (k * PI) / 2;
        sq1.push([ox + Math.cos(a1) * 57.5, oy + Math.sin(a1) * 57.5]);
        sq2.push([ox + Math.cos(a2) * 57.5, oy + Math.sin(a2) * 57.5]);
      }
      addPolySub(P, sq1);
      addPolySub(P, sq2);
      sigilStroke(g, P, 0.8, 0.9, 0.86);

      P = new Path2D();
      for (let k = 0; k < 4; k++) {
        const ang = a + PI / 4 + (k * PI) / 2;
        P.moveTo(ox + Math.cos(ang) * 15, oy + Math.sin(ang) * 15);
        P.lineTo(ox + Math.cos(ang) * 39, oy + Math.sin(ang) * 39);
      }
      sigilStroke(g, P, 0.72, 0.8, 0.82);

      P = new Path2D();
      for (let k = 0; k < 4; k++) {
        const ang = a + (k * PI) / 2;
        addDiamondSub(P, ox + Math.cos(ang) * 73, oy + Math.sin(ang) * 73, 3.5);
      }
      sigilStroke(g, P, 0.86, 0.8, 0.86);
    }

    /* ---- 最外圍小符文 ---- */
    P = new Path2D();
    for (let i = 0; i < 32; i++) {
      addRuneSub(P, (i * TAU) / 32 + 0.06, 379.2, 5.2, Math.floor(rnd() * 9));
    }
    sigilStroke(g, P, 0.7, 0.78, 0.8);
  }

  /* =====================================================
     裂縫與紅光地裂（局部座標：原點 = 場地中心）
     ===================================================== */
  function drawCracks(g, rnd) {
    for (let c = 0; c < 14; c++) {
      const a0 = rnd() * TAU;
      const r0 = 300 + rnd() * 84;
      let x = Math.cos(a0) * r0;
      let y = Math.sin(a0) * r0;
      let ang = a0 + PI + (rnd() - 0.5) * 1.1;
      const pts = [[x, y]];
      const steps = 5 + Math.floor(rnd() * 7);
      for (let i = 0; i < steps; i++) {
        const len = 13 + rnd() * 20;
        ang += (rnd() - 0.5) * 1.2;
        let nx = x + Math.cos(ang) * len;
        let ny = y + Math.sin(ang) * len;
        const d = Math.hypot(nx, ny);
        if (d > 380) {
          nx *= 380 / d;
          ny *= 380 / d;
        }
        if (d < 110) break;
        x = nx;
        y = ny;
        pts.push([x, y]);
      }
      if (pts.length < 3) continue;
      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.strokeStyle = 'rgba(4,3,4,0.58)';
      g.lineWidth = 2.4;
      g.stroke();
      g.beginPath();
      g.moveTo(pts[0][0] + 1.4, pts[0][1] + 1.4);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + 1.4, pts[i][1] + 1.4);
      g.strokeStyle = 'rgba(154,112,74,0.14)';
      g.lineWidth = 0.9;
      g.stroke();
      /* 分支 */
      if (rnd() < 0.4 && pts.length > 4) {
        const p = pts[2 + Math.floor(rnd() * (pts.length - 3))];
        const bAng = ang + (rnd() < 0.5 ? 1 : -1) * (0.7 + rnd() * 0.5);
        const bLen = 14 + rnd() * 18;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(p[0] + Math.cos(bAng) * bLen, p[1] + Math.sin(bAng) * bLen);
        g.strokeStyle = 'rgba(4,3,4,0.5)';
        g.lineWidth = 1.6;
        g.stroke();
      }
      g.restore();
    }
  }

  function drawFissures(g, rnd) {
    const bases = [0.36, 1.32, 2.22, 3.34, 4.55, 5.28];
    for (let f = 0; f < bases.length; f++) {
      const base = bases[f];
      const targetR = 150 + rnd() * 80;
      const pts = [];
      const n = 9;
      let theta = base;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const r = 386 - (386 - targetR) * t;
        theta = base + Math.sin(t * 8 + f * 1.7) * 0.022 + (rnd() - 0.5) * 0.012;
        pts.push([Math.cos(theta) * r, Math.sin(theta) * r]);
      }
      const trace = (points) => {
        g.beginPath();
        g.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
      };
      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';
      trace(pts);
      g.strokeStyle = 'rgba(104,12,32,0.42)';
      g.lineWidth = 9.5;
      g.stroke();
      trace(pts);
      g.strokeStyle = 'rgba(202,42,74,0.45)';
      g.lineWidth = 3.2;
      g.stroke();
      trace(pts);
      g.strokeStyle = 'rgba(255,146,160,0.7)';
      g.lineWidth = 1.0;
      g.stroke();
      /* 小分支 */
      for (let b = 0; b < 2; b++) {
        const k = 2 + Math.floor(rnd() * (pts.length - 4));
        const p = pts[k];
        const ba = Math.atan2(p[1], p[0]) + (rnd() < 0.5 ? 1 : -1) * (0.55 + rnd() * 0.4);
        const bl = 12 + rnd() * 16;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(p[0] + Math.cos(ba) * bl, p[1] + Math.sin(ba) * bl);
        g.strokeStyle = 'rgba(210,52,82,0.42)';
        g.lineWidth = 2;
        g.stroke();
      }
      g.restore();
    }
  }

  /* =====================================================
     外圈：石階、城垛尖冠、火盆
     ===================================================== */
  function annularSector(P, r1, r2, a0, a1) {
    P.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1);
    P.lineTo(Math.cos(a0) * r2, Math.sin(a0) * r2);
    P.arc(0, 0, r2, a0, a1);
    P.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
    P.arc(0, 0, r1, a1, a0, true);
    P.closePath();
  }

  function drawStaticBrazier(g, b) {
    g.save();
    g.translate(b.x, b.y);
    /* 陰影 */
    let sh = g.createRadialGradient(4, 6, 4, 4, 6, 44);
    sh.addColorStop(0, 'rgba(0,0,0,0.7)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath();
    g.arc(4, 6, 44, 0, TAU);
    g.fill();
    /* 基座 */
    let base = g.createRadialGradient(-8, -10, 2, 0, 0, 31);
    base.addColorStop(0, '#4a3a2f');
    base.addColorStop(0.55, '#241b19');
    base.addColorStop(1, '#0b090b');
    g.fillStyle = base;
    g.beginPath();
    g.arc(0, 0, 30, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(214,174,108,0.58)';
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(0, 0, 24.5, 0, TAU);
    g.stroke();
    /* 八個爪座 */
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8 + PI / 8;
      g.save();
      g.rotate(a);
      g.fillStyle = '#2e221e';
      g.strokeStyle = 'rgba(198,158,98,0.38)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(23, -5);
      g.lineTo(32, 0);
      g.lineTo(23, 5);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
    /* 火缽 */
    let bowl = g.createRadialGradient(-3, -4, 1, 0, 0, 21);
    bowl.addColorStop(0, '#ffe09a');
    bowl.addColorStop(0.32, '#e8892d');
    bowl.addColorStop(0.65, '#8e2c14');
    bowl.addColorStop(1, '#260d0b');
    g.fillStyle = bowl;
    g.beginPath();
    g.arc(0, 0, 21, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(247,196,118,0.72)';
    g.lineWidth = 1.6;
    g.stroke();
    /* 炭火亮點 */
    const rnd = mulberry32(990 + Math.round(b.angle * 100));
    for (let i = 0; i < 8; i++) {
      const a = rnd() * TAU;
      const d = rnd() * 13;
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,238,190,0.7)' : 'rgba(255,168,80,0.62)';
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 1.2 + rnd() * 1.8, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function drawOuterRing(g, rnd) {
    g.save();
    g.translate(ARENA.x, ARENA.y);

    /* --- 376..386：內側符文檻 --- */
    let band = new Path2D();
    annularSector(band, 376, 386, 0, TAU);
    g.fillStyle = 'rgba(8,6,8,0.5)';
    g.fill(band);

    /* --- 386..424：石階步道 --- */
    const N = 48;
    for (let i = 0; i < N; i++) {
      const a0 = (i * TAU) / N + 0.006;
      const a1 = ((i + 1) * TAU) / N - 0.006;
      const p = new Path2D();
      annularSector(p, 386, 424, a0, a1);
      const v = 16 + Math.floor(rnd() * 10);
      const warm = rnd() < 0.35 ? 8 : 0;
      g.fillStyle = `rgb(${v + warm + 8},${v + 4},${v + 2})`;
      g.fill(p);
      g.strokeStyle = 'rgba(4,3,4,0.75)';
      g.lineWidth = 1.6;
      g.stroke(p);
      /* 石階內側反光 */
      g.beginPath();
      g.arc(0, 0, 389.2, a0 + 0.015, a1 - 0.015);
      g.strokeStyle = 'rgba(238,196,130,0.14)';
      g.lineWidth = 1.2;
      g.stroke();
    }

    /* --- 424..449：外牆帶與鉚釘 --- */
    for (let i = 0; i < 36; i++) {
      const a0 = (i * TAU) / 36 + 0.006;
      const a1 = ((i + 1) * TAU) / 36 - 0.006;
      const p = new Path2D();
      annularSector(p, 424, 449, a0, a1);
      const v = 12 + Math.floor(rnd() * 9);
      g.fillStyle = `rgb(${v + 6},${v + 1},${v})`;
      g.fill(p);
      g.strokeStyle = 'rgba(0,0,0,0.68)';
      g.lineWidth = 1.4;
      g.stroke(p);
    }
    /* 鉚釘菱形 */
    for (let i = 0; i < 36; i++) {
      const a = ((i + 0.5) * TAU) / 36;
      const x = Math.cos(a) * 436.5;
      const y = Math.sin(a) * 436.5;
      g.save();
      g.translate(x, y);
      g.rotate(a + PI / 4);
      g.fillStyle = '#3d2d22';
      g.strokeStyle = 'rgba(218,174,104,0.32)';
      g.lineWidth = 1;
      g.fillRect(-4, -4, 8, 8);
      g.strokeRect(-4, -4, 8, 8);
      g.restore();
    }

    /* --- 同心框線 --- */
    const circles = [
      [376, 2.2, 'rgba(6,5,6,0.9)'],
      [386.5, 2.6, 'rgba(8,6,7,0.92)'],
      [388.4, 1.2, 'rgba(242,205,142,0.5)'],
      [423.8, 2.4, 'rgba(6,4,6,0.94)'],
      [425.6, 1.5, 'rgba(226,184,112,0.4)'],
      [448.6, 2.2, 'rgba(4,3,5,0.95)'],
      [450.8, 1.4, 'rgba(190,150,92,0.28)']
    ];
    for (const [r, w, col] of circles) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = col;
      g.lineWidth = w;
      g.stroke();
    }
    /* 內圈小刻度 */
    for (let i = 0; i < 96; i++) {
      const a = (i * TAU) / 96;
      const r1 = 386.5;
      const r2 = i % 4 === 0 ? 394 : 391.5;
      g.beginPath();
      g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      g.strokeStyle = `rgba(226,188,124,${i % 4 === 0 ? 0.3 : 0.15})`;
      g.lineWidth = i % 4 === 0 ? 1.3 : 0.9;
      g.stroke();
    }

    /* --- 哥德尖冠 / 扶壁 --- */
    const count = 20;
    for (let k = 0; k < count; k++) {
      const a = 0.11 + (k * TAU) / count;
      let skip = false;
      for (const b of BRAZIERS) {
        let d = Math.abs(a - b.angle);
        if (d > PI) d = TAU - d;
        if (d < 0.17) skip = true;
      }
      if (skip) continue;
      const half = 0.062;
      const p1 = [Math.cos(a - half) * 448, Math.sin(a - half) * 448];
      const p2 = [Math.cos(a) * 486, Math.sin(a) * 486];
      const p3 = [Math.cos(a + half) * 448, Math.sin(a + half) * 448];
      const grad = g.createLinearGradient(p1[0], p1[1], p2[0], p2[1]);
      grad.addColorStop(0, '#221917');
      grad.addColorStop(0.55, '#120d10');
      grad.addColorStop(1, '#070609');
      g.beginPath();
      g.moveTo(p1[0], p1[1]);
      g.lineTo(p2[0], p2[1]);
      g.lineTo(p3[0], p3[1]);
      g.closePath();
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = 'rgba(196,154,94,0.22)';
      g.lineWidth = 1.2;
      g.stroke();
      g.beginPath();
      g.moveTo(Math.cos(a) * 448, Math.sin(a) * 448);
      g.lineTo(p2[0], p2[1]);
      g.strokeStyle = 'rgba(214,172,104,0.16)';
      g.lineWidth = 1;
      g.stroke();
      /* 尖冠小寶石 */
      g.save();
      g.translate(Math.cos(a) * 458, Math.sin(a) * 458);
      addDiamondSub(g, 0, 0, 2.4);
      g.fillStyle = 'rgba(200,58,82,0.7)';
      g.fill();
      g.restore();
    }

    g.restore();

    /* --- 靜態火盆 --- */
    for (const b of BRAZIERS) drawStaticBrazier(g, b);
  }

  /* =====================================================
     地面主畫布
     ===================================================== */
  function buildFloor() {
    const c = makeCanvas(W * K, H * K);
    const g = c.getContext('2d');
    g.setTransform(K, 0, 0, K, 0, 0);
    const rnd = mulberry32(0x51a7d3);
    const cx = ARENA.x;
    const cy = ARENA.y;

    /* 底色 */
    g.fillStyle = '#050409';
    g.fillRect(0, 0, W, H);

    /* 場外暗紅／暖色氛圍 */
    const amb = [
      [250, 460, 420, 'rgba(120,24,34,0.22)'],
      [1350, 460, 420, 'rgba(112,22,34,0.2)'],
      [800, 820, 500, 'rgba(94,36,26,0.13)'],
      [800, 80, 430, 'rgba(84,34,28,0.14)']
    ];
    for (const [x, y, r, col] of amb) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    /* 場外巨大同心石紋（非常淡） */
    g.save();
    g.strokeStyle = 'rgba(192,152,98,0.055)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.arc(cx, cy, 500 + i * 46, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24 + 0.13;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 500, cy + Math.sin(a) * 500);
      g.lineTo(cx + Math.cos(a) * 980, cy + Math.sin(a) * 980);
      g.strokeStyle = `rgba(170,130,86,${i % 2 ? 0.024 : 0.04})`;
      g.stroke();
    }
    g.restore();

    /* 場外散落暗色石板接縫 */
    g.save();
    const vr = mulberry32(7331);
    for (let i = 0; i < 38; i++) {
      const x = vr() * W;
      const y = vr() * H;
      const d = Math.hypot(x - cx, y - cy);
      if (d < 510) continue;
      g.strokeStyle = 'rgba(0,0,0,0.36)';
      g.lineWidth = 2 + vr() * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (vr() - 0.5) * 150, y + (vr() - 0.5) * 150);
      g.stroke();
    }
    g.restore();

    /* 祭壇外圍大圓盤 */
    let dg = g.createRadialGradient(cx - 40, cy - 60, 50, cx, cy, 456);
    dg.addColorStop(0, '#3a2a1e');
    dg.addColorStop(0.3, '#281c17');
    dg.addColorStop(0.64, '#181211');
    dg.addColorStop(0.9, '#0c090b');
    dg.addColorStop(1, 'rgba(5,4,6,0)');
    g.fillStyle = dg;
    g.beginPath();
    g.arc(cx, cy, 452, 0, TAU);
    g.fill();

    /* ============ 可遊玩地面（r < 386） ============ */
    g.save();
    g.beginPath();
    g.arc(cx, cy, ARENA.r, 0, TAU);
    g.clip();

    let fg = g.createRadialGradient(cx - 30, cy - 50, 30, cx, cy, 392);
    fg.addColorStop(0, '#3d2c20');
    fg.addColorStop(0.36, '#2c2019');
    fg.addColorStop(0.7, '#1a1312');
    fg.addColorStop(1, '#0c090b');
    g.fillStyle = fg;
    g.fillRect(cx - 400, cy - 400, 800, 800);

    /* 大塊色斑（風化石面） */
    for (let i = 0; i < 140; i++) {
      const a = rnd() * TAU;
      const d = Math.sqrt(rnd()) * 380;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const rx = 18 + rnd() * 72;
      const ry = 10 + rnd() * 44;
      const warm = rnd() < 0.48;
      g.save();
      g.translate(x, y);
      g.rotate(rnd() * PI);
      g.fillStyle = warm
        ? `rgba(116,84,54,${0.018 + rnd() * 0.036})`
        : `rgba(5,4,5,${0.05 + rnd() * 0.1})`;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      g.fill();
      g.restore();
    }

    /* 細砂粒與石屑 */
    for (let i = 0; i < 700; i++) {
      const a = rnd() * TAU;
      const d = Math.sqrt(rnd()) * 380;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const s = 0.6 + rnd() * 1.9;
      const bright = rnd() < 0.44;
      g.fillStyle = bright
        ? `rgba(214,178,128,${0.05 + rnd() * 0.11})`
        : `rgba(4,3,4,${0.15 + rnd() * 0.26})`;
      g.beginPath();
      g.ellipse(x, y, s * 1.8, s, rnd() * PI, 0, TAU);
      g.fill();
    }

    /* 石板弧形拼縫 */
    g.save();
    g.lineCap = 'round';
    const arcs = [126, 238, 330];
    for (const r of arcs) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.strokeStyle = 'rgba(5,4,4,0.32)';
      g.lineWidth = 2.2;
      g.stroke();
      g.beginPath();
      g.arc(0, 0, r + 2, 0, TAU);
      g.strokeStyle = 'rgba(155,118,80,0.06)';
      g.lineWidth = 1;
      g.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24 + 0.13;
      g.beginPath();
      g.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
      g.lineTo(Math.cos(a) * 384, Math.sin(a) * 384);
      g.strokeStyle = 'rgba(4,3,4,0.2)';
      g.lineWidth = 1.5;
      g.stroke();
      g.beginPath();
      g.moveTo(Math.cos(a + 0.012) * 60, Math.sin(a + 0.012) * 60);
      g.lineTo(Math.cos(a + 0.012) * 384, Math.sin(a + 0.012) * 384);
      g.strokeStyle = 'rgba(168,130,90,0.045)';
      g.lineWidth = 0.9;
      g.stroke();
    }
    g.restore();

    /* 裂縫 */
    drawCracks(g, rnd);

    /* 發光地裂（法陣底下透出紅光） */
    drawFissures(g, rnd);

    g.restore(); /* 先解除 clip，再進法陣（法陣自身再 clip） */

    /* ============ 緋紅魔法陣 ============ */
    g.save();
    g.beginPath();
    g.arc(cx, cy, 385, 0, TAU);
    g.clip();
    g.translate(cx, cy);
    drawRitualSigil(g, rnd);
    g.restore();

    /* 地面邊緣暗角（保存中央亮度） */
    g.save();
    g.beginPath();
    g.arc(cx, cy, ARENA.r, 0, TAU);
    g.clip();
    const edge = g.createRadialGradient(cx, cy, 232, cx, cy, 390);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(0.72, 'rgba(4,3,5,0.16)');
    edge.addColorStop(1, 'rgba(3,2,4,0.62)');
    g.fillStyle = edge;
    g.fillRect(cx - 400, cy - 400, 800, 800);
    g.restore();

    /* 外圈石階、尖冠、火盆 */
    drawOuterRing(g, rnd);

    /* 場地最外圍暗角融合 */
    let out = g.createRadialGradient(cx, cy, 480, cx, cy, 720);
    out.addColorStop(0, 'rgba(0,0,0,0)');
    out.addColorStop(1, 'rgba(2,1,4,0.72)');
    g.fillStyle = out;
    g.fillRect(0, 0, W, H);

    /* 頂部、底部按壓暗影，讓 HUD 更清楚 */
    let top = g.createLinearGradient(0, 0, 0, 140);
    top.addColorStop(0, 'rgba(2,1,4,0.58)');
    top.addColorStop(1, 'rgba(2,1,4,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, W, 140);
    let bot = g.createLinearGradient(0, H - 130, 0, H);
    bot.addColorStop(0, 'rgba(2,1,4,0)');
    bot.addColorStop(1, 'rgba(2,1,4,0.6)');
    g.fillStyle = bot;
    g.fillRect(0, H - 130, W, 130);

    return c;
  }

  /* =====================================================
     全畫面暗角遮罩
     ===================================================== */
  function buildVignette() {
    const c = makeCanvas(W * K, H * K);
    const g = c.getContext('2d');
    g.setTransform(K, 0, 0, K, 0, 0);
    const grad = g.createRadialGradient(800, 452, 180, 800, 470, 960);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.48, 'rgba(2,1,4,0.06)');
    grad.addColorStop(0.7, 'rgba(2,1,4,0.34)');
    grad.addColorStop(0.88, 'rgba(1,1,3,0.7)');
    grad.addColorStop(1, 'rgba(0,0,2,0.9)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    return c;
  }

  /* =====================================================
     盾牌形狀（HUD / 場景共用；由 game.js 以 transform 縮放）
     ===================================================== */
  function traceShield(g, s) {
    g.beginPath();
    g.moveTo(0, -s);
    g.bezierCurveTo(s * 0.46, -s, s * 0.82, -s * 0.78, s * 0.86, -s * 0.55);
    g.lineTo(s * 0.86, s * 0.04);
    g.bezierCurveTo(s * 0.82, s * 0.54, s * 0.46, s * 0.9, 0, s * 1.08);
    g.bezierCurveTo(-s * 0.46, s * 0.9, -s * 0.82, s * 0.54, -s * 0.86, s * 0.04);
    g.lineTo(-s * 0.86, -s * 0.55);
    g.bezierCurveTo(-s * 0.82, -s * 0.78, -s * 0.46, -s, 0, -s);
    g.closePath();
  }

  function drawShieldShape(g, s) {
    /* 外框暗邊 */
    traceShield(g, s * 1.1);
    g.fillStyle = 'rgba(24,13,5,0.96)';
    g.fill();
    /* 主體金 */
    let grad = g.createLinearGradient(-s, -s, s, s);
    grad.addColorStop(0, '#fff3c0');
    grad.addColorStop(0.32, '#edba56');
    grad.addColorStop(0.68, '#b97a24');
    grad.addColorStop(1, '#6a3e0e');
    traceShield(g, s);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(255,239,188,0.86)';
    g.lineWidth = Math.max(1, s * 0.075);
    g.stroke();
    /* 內嵌暗金面板 */
    traceShield(g, s * 0.72);
    let inner = g.createLinearGradient(-s, -s, s, s);
    inner.addColorStop(0, '#79511d');
    inner.addColorStop(1, '#2a1707');
    g.fillStyle = inner;
    g.fill();
    g.strokeStyle = 'rgba(255,225,160,0.78)';
    g.lineWidth = Math.max(0.8, s * 0.05);
    g.stroke();
    /* 頂部兩側翼狀裝甲 */
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(sx * s * 0.7, -s * 0.64);
      g.quadraticCurveTo(sx * s * 1.28, -s * 0.84, sx * s * 1.04, -s * 0.32);
      g.quadraticCurveTo(sx * s * 0.96, -s * 0.44, sx * s * 0.7, -s * 0.46);
      g.closePath();
      let wg = g.createLinearGradient(sx * s * 0.7, -s * 0.8, sx * s * 1.2, -s * 0.3);
      wg.addColorStop(0, '#ffe7a2');
      wg.addColorStop(1, '#a66a1d');
      g.fillStyle = wg;
      g.fill();
      g.strokeStyle = 'rgba(255,238,186,0.72)';
      g.lineWidth = Math.max(0.8, s * 0.045);
      g.stroke();
    }
    /* 中央菱形寶石 */
    g.save();
    g.rotate(PI / 4);
    let gem = g.createLinearGradient(-s * 0.25, -s * 0.25, s * 0.25, s * 0.25);
    gem.addColorStop(0, '#fff8dc');
    gem.addColorStop(0.5, '#ffc85a');
    gem.addColorStop(1, '#a35c0b');
    g.fillStyle = gem;
    g.fillRect(-s * 0.22, -s * 0.22, s * 0.44, s * 0.44);
    g.strokeStyle = 'rgba(70,36,6,0.85)';
    g.lineWidth = Math.max(0.8, s * 0.05);
    g.strokeRect(-s * 0.22, -s * 0.22, s * 0.44, s * 0.44);
    g.fillStyle = 'rgba(255,250,232,0.9)';
    g.fillRect(-s * 0.09, -s * 0.09, s * 0.18, s * 0.18);
    g.restore();
    /* 高光弧 */
    g.beginPath();
    g.moveTo(-s * 0.58, -s * 0.58);
    g.quadraticCurveTo(-s * 0.24, -s * 0.86, 0, -s * 0.86);
    g.strokeStyle = 'rgba(255,251,224,0.65)';
    g.lineWidth = Math.max(1, s * 0.065);
    g.lineCap = 'round';
    g.stroke();
  }

  /* =====================================================
     手裡劍形狀（本地置中，r = 外緣半徑）
     ===================================================== */
  function drawShurikenShape(g, r, golden) {
    const a8 = PI / 4;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2;
      const v0 = { x: Math.cos(a - a8) * r * 0.33, y: Math.sin(a - a8) * r * 0.33 };
      const c1 = { x: Math.cos(a - 0.36) * r * 0.93, y: Math.sin(a - 0.36) * r * 0.93 };
      const tip = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      const c2 = { x: Math.cos(a + 0.36) * r * 0.93, y: Math.sin(a + 0.36) * r * 0.93 };
      const v1 = { x: Math.cos(a + a8) * r * 0.33, y: Math.sin(a + a8) * r * 0.33 };
      if (k === 0) g.moveTo(v0.x, v0.y);
      else g.lineTo(v0.x, v0.y);
      g.quadraticCurveTo(c1.x, c1.y, tip.x, tip.y);
      g.quadraticCurveTo(c2.x, c2.y, v1.x, v1.y);
    }
    g.closePath();
    let grad = g.createLinearGradient(-r, -r, r, r);
    if (golden) {
      grad.addColorStop(0, '#fffbe6');
      grad.addColorStop(0.32, '#ffe17a');
      grad.addColorStop(0.68, '#e9a42a');
      grad.addColorStop(1, '#8a4d08');
    } else {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.36, '#d5e1ed');
      grad.addColorStop(0.7, '#8d9db7');
      grad.addColorStop(1, '#485871');
    }
    g.fillStyle = grad;
    g.fill();
    g.lineJoin = 'round';
    g.strokeStyle = golden ? '#6d3f06' : '#222e42';
    g.lineWidth = Math.max(1.1, r * 0.085);
    g.stroke();
    /* 刃面脊線 */
    g.strokeStyle = golden ? 'rgba(255,247,208,0.72)' : 'rgba(255,255,255,0.6)';
    g.lineWidth = Math.max(0.8, r * 0.055);
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.18) * r * 0.36, Math.sin(a - 0.18) * r * 0.36);
      g.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
      g.stroke();
    }
    /* 中心輪 */
    g.beginPath();
    g.arc(0, 0, r * 0.31, 0, TAU);
    g.fillStyle = golden ? '#5d3606' : '#182131';
    g.fill();
    g.lineWidth = Math.max(1, r * 0.09);
    g.strokeStyle = golden ? '#ffe9a0' : '#d9e4ef';
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r * 0.12, 0, TAU);
    g.fillStyle = golden ? '#fff6ce' : '#b9c8da';
    g.fill();
  }

  /* 初始化（只做一次） */
  const sprites = buildSprites();
  const ART = {
    W, H, K, ARENA, OUTER_R, BRAZIERS, RGB, TINTS,
    glow: sprites.glow,
    smoke: sprites.smoke,
    floorCanvas: buildFloor(),
    vignetteCanvas: buildVignette(),
    drawShieldShape,
    drawShurikenShape,
    mulberry32
  };

  window.AbyssArt = ART;
})();
