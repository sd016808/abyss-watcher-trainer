/* =========================================================================
   第四幕：毀滅城堡 — 深淵守望者 · 阿爾莫切（單人討伐試煉）
   -------------------------------------------------------------------------
   操作：
     ・滑鼠左鍵或右鍵（可設定）：按住朝游標行走，放開停止
     ・Space：短距衝刺（6 秒冷卻）
     ・G：格擋黃金手裡劍（在它逼近時按下）
     ・Q：撿起盾牌後按住集氣 1.2 秒，集滿瞬間自動朝游標射出
   規則：
     ・碰到 BOSS 即死；被手裡劍命中 5 次死亡
     ・深淵守衛：太靠近會被往內戳，擊飛＋暈眩
     ・上下左右不定期飛來長槍，命中擊飛＋暈眩
     ・普通手裡劍飛行中隨機變成金黃色；格擋成功掉盾
     ・盾牌命中 BOSS 兩次通關；擊中或落空都掉在命中點／撞牆點，須撿回再射
     ・盾牌擊中 BOSS 後，BOSS 原地失衡約 2.6 秒（參考影片 1:18〜1:20.5 的停頓）
     ・Q 集氣時不能移動，但可移動滑鼠調整方向；被守衛或長槍擊暈會中斷集氣
   ========================================================================= */
(function () {
  'use strict';

  const ART = window.AbyssArt;
  const { ARENA, BRAZIERS, RGB, glow, smoke } = ART;
  const W = ART.W;
  const H = ART.H;
  const K = ART.K;
  const TAU = Math.PI * 2;
  const PI = Math.PI;
  const DEBUG = new URLSearchParams(location.search).has('debug');

  /* =========================================================
     遊戲數值
     ========================================================= */
  const PLAYER_SPEED = 272;
  const PLAYER_R = 12;
  const PLAYER_START = { x: ARENA.x + 318, y: ARENA.y + 6 };
  const DASH_COOLDOWN = 6.0;
  const DASH_TIME = 0.16;
  const DASH_DIST = 156;

  const CHARGE_TIME = 1.2;
  const SHIELD_SPEED = 730;
  const SHIELD_R = 13;

  const BOSS_R = 57;
  const BOSS_R_SPIN = 64;
  const BOSS_HIT_KNOCK = 82;
  const BOSS_STAGGER_TIME = 2.6; /* 影片命中後約停 2.5 秒，取 2.6 秒 */
  const BOSS_MAX_CENTER_R = 150;

  const SHURIKEN_R = 13.5;
  const GOLD_R = 18;
  const GOLD_BLOCK_RADIUS = 112;
  const BLOCK_STANCE = 0.36;
  const BLOCK_LOCK = 0.22;
  const GOLD_TURN_TRAVEL = 32;
  const GOLD_MIN_DIST = 92;
  const HIT_INVULN = 1.0;
  const STUN_AFTER_INVULN = 0.45;
  const CC_IMMUNE_TIME = 1.0;

  const GUARD_COUNT = 6;
  const GUARD_START = -PI / 2;
  const GUARD_RADIUS = 256;
  const GUARD_DETECT = 136;
  const GUARD_REACH = 238;
  const GUARD_LANE_HALF = 32;
  const GUARD_HIT_HALF = 25;
  const GUARD_THRUST_TIME = 0.2;
  const GUARD_RECOVER = 0.95;
  const GUARD_KNOCK = 205;
  const GUARD_STUN = 1.25;
  const GUARD_SEP = 31;

  const SPEAR_LANE_HALF = 33;
  const SPEAR_HIT_HALF = 20;
  const SPEAR_SPEED = 900;
  const SPEAR_LEN = 112;
  const SPEAR_COUNT = 3;
  const SPEAR_SPACING = 146;

  const PATTERNS = ['fan', 'ring', 'spiral'];

  const CFG = {
    1: {
      bossDrift: 34, bossHome: 78, bossFirstCd: 2.0, bossAttackCd: 1.85,
      teleThrow: 0.52, teleSpin: 1.0, spinDur: 3.25, spinSpeed: 106, spinHome: 120,
      spinEmit: 0.56, spinBulletSpeed: 196, recover: 1.15, spinEvery: 2,
      bulletScale: 1.0, fanCount: 3, ringCount: 10, spiralCount: 4,
      goldSpeed: 150, goldCooldownFail: 3.2, goldCooldownAfterBlock: 4.0,
      guardWindup: 0.62, spearFirst: 4.2, spearMin: 2.9, spearMax: 4.3, spearWarn: 1.2
    },
    2: {
      bossDrift: 46, bossHome: 90, bossFirstCd: 2.0, bossAttackCd: 1.35,
      teleThrow: 0.45, teleSpin: 0.88, spinDur: 3.3, spinSpeed: 128, spinHome: 136,
      spinEmit: 0.49, spinBulletSpeed: 216, recover: 1.0, spinEvery: 2,
      bulletScale: 1.11, fanCount: 5, ringCount: 12, spiralCount: 6,
      goldSpeed: 162, goldCooldownFail: 2.6, goldCooldownAfterBlock: 4.0,
      guardWindup: 0.55, spearFirst: 2.1, spearMin: 2.25, spearMax: 3.35, spearWarn: 1.06
    }
  };

  /* =========================================================
     小工具
     ========================================================= */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => (b === undefined ? Math.random() * (a === undefined ? 1 : a) : a + Math.random() * (b - a));
  const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const pickOne = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smoothOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const smoothInOut = (t) => {
    t = clamp01(t);
    return t * t * (3 - 2 * t);
  };
  function randDir() {
    const a = Math.random() * TAU;
    return { x: Math.cos(a), y: Math.sin(a) };
  }
  function fmtTime(sec) {
    const tenths = Math.floor(Math.max(0, sec) * 10 + 1e-6);
    const m = Math.floor(tenths / 600);
    const rem = tenths % 600;
    const s = Math.floor(rem / 10);
    const d = rem % 10;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
  }
  /* 長方形石廳：可遊玩區域（四邊由石牆包圍，不再使用圓形舞台） */
  function clampToArena(x, y, pad) {
    pad = pad === undefined ? 0 : pad;
    return [clamp(x, ARENA.x0 + pad, ARENA.x1 - pad), clamp(y, ARENA.y0 + pad, ARENA.y1 - pad)];
  }
  /* 以 BOSS 為中心的圓形活動範圍（僅 BOSS 走位使用） */
  function clampPoint(x, y, maxR, cx, cy) {
    cx = cx === undefined ? ARENA.x : cx;
    cy = cy === undefined ? ARENA.y : cy;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d <= maxR || d === 0) return [x, y];
    return [cx + (dx / d) * maxR, cy + (dy / d) * maxR];
  }
  /* 射線飛到長方形場地邊界（內縮 pad）的距離 */
  function rayArenaExit(x, y, dx, dy, pad) {
    pad = pad === undefined ? 0 : pad;
    const minX = ARENA.x0 + pad;
    const maxX = ARENA.x1 - pad;
    const minY = ARENA.y0 + pad;
    const maxY = ARENA.y1 - pad;
    let t = Infinity;
    if (dx > 1e-7) t = Math.min(t, (maxX - x) / dx);
    else if (dx < -1e-7) t = Math.min(t, (minX - x) / dx);
    if (dy > 1e-7) t = Math.min(t, (maxY - y) / dy);
    else if (dy < -1e-7) t = Math.min(t, (minY - y) / dy);
    if (!isFinite(t) || t < 0) return 0;
    return t;
  }
  function insideArena(x, y, margin) {
    margin = margin || 0;
    return x >= ARENA.x0 - margin && x <= ARENA.x1 + margin && y >= ARENA.y0 - margin && y <= ARENA.y1 + margin;
  }
  function arenaBounds(pad) {
    pad = pad || 0;
    return { x0: ARENA.x0 + pad, y0: ARENA.y0 + pad, x1: ARENA.x1 - pad, y1: ARENA.y1 - pad, w: ARENA.w - pad * 2, h: ARENA.h - pad * 2 };
  }
  function closestOnSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    return { t, x, y, d: Math.hypot(px - x, py - y) };
  }
  function angleDelta(a, b) {
    let d = a - b;
    while (d > PI) d -= TAU;
    while (d < -PI) d += TAU;
    return d;
  }

  /* =========================================================
     DOM 參照
     ========================================================= */
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const hud = $('hud');
  const minimapCanvas = $('minimap');
  const mm = minimapCanvas.getContext('2d');
  const menuOverlay = $('menu-overlay');
  const pauseOverlay = $('pause-overlay');
  const resultOverlay = $('result-overlay');
  const calloutEl = $('callout');
  const calloutTextEl = $('callout-text');
  const markPipEls = Array.from(document.querySelectorAll('#mark-pips i'));

  const UI = {
    timer: $('timer'),
    phaseLabel: $('phase-label'),
    bossFrame: document.querySelector('.boss-frame'),
    bossHits: $('boss-hits'),
    bossHitCount: $('boss-hit-count'),
    bossFill: $('boss-bar-fill'),
    markCount: $('mark-count'),
    markNote: $('mark-note'),
    stunBanner: $('stun-banner'),
    stunTime: $('stun-time'),
    shieldState: $('shield-state'),
    objProgress: $('obj-progress'),
    objBox: document.querySelector('.obj-progress'),
    objStep: $('obj-step-text'),
    slotDash: $('slot-dash'),
    dashSweep: $('dash-cd-sweep'),
    dashCdText: $('dash-cd-text'),
    dashStatus: $('dash-status'),
    slotQ: $('slot-q'),
    qRing: $('q-charge-ring'),
    qCdText: $('q-cd-text'),
    qStatus: $('q-status'),
    slotG: $('slot-g'),
    gStatus: $('g-status'),
    gIconUse: document.querySelector('#g-icon use'),
    bulwarkCore: $('bulwark-core'),
    menuBest: $('menu-best'),
    menuSound: $('menu-sound-toggle'),
    pauseSound: $('pause-sound-toggle'),
    resultIconUse: $('result-icon-use'),
    resultKicker: $('result-kicker'),
    resultTitle: $('result-title'),
    resultDesc: $('result-desc'),
    statTime: $('stat-time'),
    statHits: $('stat-hits'),
    statMarks: $('stat-marks'),
    statBlocks: $('stat-blocks'),
    resultBest: $('result-best')
  };

  /* =========================================================
     設定 / 最佳紀錄（localStorage）
     ========================================================= */
  const STORE_SETTINGS = 'abyss_armoche_settings_v1';
  const STORE_BEST = 'abyss_armoche_best_v1';

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const v = JSON.parse(raw);
      return v && typeof v === 'object' ? v : fallback;
    } catch (err) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* 無痕模式等情況忽略 */
    }
  }

  const settings = Object.assign({ walkButton: 0, muted: false }, readJSON(STORE_SETTINGS, {}));
  if (settings.walkButton !== 0 && settings.walkButton !== 2) settings.walkButton = 0;
  settings.muted = !!settings.muted;

  const best = Object.assign({ time: null, clears: 0 }, readJSON(STORE_BEST, {}));
  if (typeof best.time !== 'number' || !isFinite(best.time) || best.time <= 0) best.time = null;
  if (typeof best.clears !== 'number') best.clears = 0;

  const sfx = new window.AbyssAudio();
  sfx.muted = settings.muted;

  /* =========================================================
     遊戲狀態
     ========================================================= */
  const mouse = { x: ARENA.x + 60, y: ARENA.y - 140, inside: false };
  let walking = false;

  const game = {
    state: 'menu', /* menu | playing | paused | ending | over */
    clock: 0,
    elapsed: 0,
    boss: null,
    player: null,
    shield: null,
    guards: [],
    shurikens: [],
    spearWarns: [],
    lances: [],
    particles: [],
    rings: [],
    texts: [],
    gold: { active: false, cooldown: 0, shurikenId: null },
    spearTimer: 4,
    lastSpearSide: null,
    stats: { blocks: 0, hits: 0, shots: 0, guardHits: 0, spearHits: 0, shurikenHits: 0, interrupts: 0, cancels: 0 },
    flags: {},
    shake: 0,
    flashRed: 0,
    flashWhite: 0,
    flashGold: 0,
    hitstop: 0,
    ending: null,
    endingKind: null,
    bestInfo: null,
    ids: 0,
    ambientAcc: 0,
    dustAcc: 0,
    trailAcc: 0,
    lastFrame: 0
  };

  function makeBoss() {
    return {
      x: ARENA.x,
      y: ARENA.y,
      hp: 2,
      phase: 1,
      state: 'idle',
      stateT: 0,
      angle: -0.42,
      spinDir: 1,
      spinEmitT: 0,
      spinEmitCount: 0,
      spiralAngle: 0,
      hitFlash: 0,
      attackCd: 999,
      volleysSinceSpin: 0,
      nextPattern: 0
    };
  }

  function makePlayer() {
    return {
      x: PLAYER_START.x,
      y: PLAYER_START.y,
      r: PLAYER_R,
      facing: PI,
      marks: 0,
      invuln: 0,
      ccImmune: 0,
      stun: 0,
      stunMax: 0,
      blockingT: 0,
      blockLock: 0,
      blockDenyCd: 0,
      charging: false,
      charge: 0,
      chargeStep: 0,
      dashCd: 0,
      dashT: 0,
      dashDur: DASH_TIME,
      dashSx: 0,
      dashSy: 0,
      dashEx: 0,
      dashEy: 0,
      dashFxT: 0,
      dashDenyCd: 0,
      walkPhase: 0,
      hitFlash: 0,
      knockT: 0,
      knockDur: 0,
      knockSx: 0,
      knockSy: 0,
      knockEx: 0,
      knockEy: 0,
      isMoving: false,
      dead: false,
      deadT: 0
    };
  }

  function makeShield() {
    return {
      state: 'none', /* none | ground | carried | flying */
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      age: 0,
      flightAge: 0,
      dropT: 0,
      prevX: 0,
      prevY: 0,
      bob: 0
    };
  }

  function makeGuards() {
    const arr = [];
    for (let i = 0; i < GUARD_COUNT; i++) {
      const a = GUARD_START + (i * TAU) / GUARD_COUNT;
      const x = ARENA.x + Math.cos(a) * GUARD_RADIUS;
      const y = ARENA.y + Math.sin(a) * GUARD_RADIUS;
      const inward = Math.atan2(ARENA.y - y, ARENA.x - x);
      arr.push({
        i,
        x,
        y,
        angle: inward,
        ix: Math.cos(inward),
        iy: Math.sin(inward),
        lx: -Math.sin(inward),
        ly: Math.cos(inward),
        state: 'idle', /* idle | windup | thrust | recover */
        stateT: 0,
        stateMax: 1,
        hitDone: false,
        flash: 0,
        idlePhase: i * 1.37
      });
    }
    return arr;
  }

  function getCfg() {
    return CFG[game.boss && game.boss.phase === 2 ? 2 : 1];
  }

  function bossHitRadius() {
    return game.boss && game.boss.state === 'spin' ? BOSS_R_SPIN : BOSS_R;
  }

  function resetRun() {
    game.clock = 0;
    game.elapsed = 0;
    game.boss = makeBoss();
    game.player = makePlayer();
    game.shield = makeShield();
    game.guards = makeGuards();
    game.shurikens = [];
    game.spearWarns = [];
    game.lances = [];
    game.particles = [];
    game.rings = [];
    game.texts = [];
    game.gold = { active: false, cooldown: 0.8, shurikenId: null };
    game.spearTimer = CFG[1].spearFirst;
    game.lastSpearSide = null;
    game.lastGuardAlert = -9;
    game.stats = { blocks: 0, hits: 0, shots: 0, guardHits: 0, spearHits: 0, shurikenHits: 0, interrupts: 0, cancels: 0 };
    game.flags = {};
    game.shake = 0;
    game.flashRed = 0;
    game.flashWhite = 0;
    game.flashGold = 0;
    game.hitstop = 0;
    game.ending = null;
    game.endingKind = null;
    game.bestInfo = null;
    game.ids = 0;
    game.ambientAcc = 0;
    game.dustAcc = 0;
    game.trailAcc = 0;
    for (const pip of markPipEls) pip.classList.remove('pop', 'filled');
    for (const el of document.querySelectorAll('.slot')) el.classList.remove('slot-jolt');
  }

  /* =========================================================
     UI：提示 / 設定 / 暫停 / 結算
     ========================================================= */
  let calloutTimer = null;
  let calloutTextCache = '';

  function showCallout(text, tone, duration) {
    if (game.state !== 'playing' && game.state !== 'ending') return;
    if (game.state === 'ending') return;
    tone = tone || 'gold';
    duration = duration || 2600;
    if (calloutTextCache !== text) {
      calloutTextEl.textContent = text;
      calloutTextCache = text;
    }
    calloutEl.className = 'callout show ' + tone;
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => {
      calloutEl.classList.remove('show');
      calloutTimer = null;
    }, duration);
  }

  function clearCallout() {
    clearTimeout(calloutTimer);
    calloutTimer = null;
    calloutTextCache = '';
    calloutEl.className = 'callout';
    calloutTextEl.textContent = '';
  }

  const textCache = new WeakMap();
  function setText(el, text) {
    if (!el) return;
    if (textCache.get(el) !== text) {
      el.textContent = text;
      textCache.set(el, text);
    }
  }
  function setClass(el, cls, on) {
    if (!el) return;
    if (el.classList.contains(cls) !== !!on) el.classList.toggle(cls, on);
  }
  function setClassName(el, name) {
    if (el.className !== name) el.className = name;
  }
  function joltSlot(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('slot-jolt');
    void el.offsetWidth;
    el.classList.add('slot-jolt');
    setTimeout(() => el.classList.remove('slot-jolt'), 320);
  }

  function syncSettingsUI() {
    document.querySelectorAll('[data-walk]').forEach((btn) => {
      const on = Number(btn.dataset.walk) === settings.walkButton;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    [UI.menuSound, UI.pauseSound].forEach((btn) => {
      if (!btn) return;
      btn.textContent = settings.muted ? '關閉（靜音）' : '開啟';
      btn.classList.toggle('off', settings.muted);
      btn.setAttribute('aria-pressed', settings.muted ? 'true' : 'false');
    });
    setText(UI.menuBest, best.time === null ? '—' : fmtTime(best.time));
  }

  function setWalkButton(v) {
    if (v !== 0 && v !== 2) return;
    if (settings.walkButton === v) return;
    settings.walkButton = v;
    walking = false;
    writeJSON(STORE_SETTINGS, { walkButton: settings.walkButton, muted: settings.muted });
    syncSettingsUI();
    sfx.uiClick();
  }

  function toggleSound() {
    settings.muted = !settings.muted;
    sfx.setMuted(settings.muted);
    if (!settings.muted) sfx.ensure();
    writeJSON(STORE_SETTINGS, { walkButton: settings.walkButton, muted: settings.muted });
    syncSettingsUI();
    if (!settings.muted) sfx.uiClick();
  }

  function blurFocus() {
    const el = document.activeElement;
    if (el && el !== document.body && typeof el.blur === 'function') el.blur();
  }

  function setPlayCursor(on) {
    stage.classList.toggle('is-playing', !!on);
  }

  function hideOverlays() {
    menuOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
  }

  function seedAmbient(n) {
    for (let i = 0; i < n; i++) {
      const b = pickOne(BRAZIERS);
      addParticle({
        shape: 'ember',
        x: clamp(b.x + rand(-70, 70), 20, W - 20),
        y: clamp(b.y + rand(-55, 55), 20, H - 20),
        vx: rand(-12, 12),
        vy: rand(-24, -6),
        life: rand(1.2, 4.2),
        size: rand(1, 2.4),
        tint: Math.random() < 0.25 ? 'crimson' : Math.random() < 0.5 ? 'amber' : 'gold',
        drag: 0.18,
        sway: rand(0, TAU),
        swayAmp: rand(3, 12)
      });
    }
  }

  function enterMenu() {
    clearCallout();
    resetRun();
    game.state = 'menu';
    game.clock = 0;
    game.boss.attackCd = 999;
    game.spearTimer = 999;
    game.gold.cooldown = 999;
    walking = false;
    hideOverlays();
    menuOverlay.classList.remove('hidden');
    setPlayCursor(false);
    hud.classList.add('hidden');
    hud.setAttribute('aria-hidden', 'true');
    blurFocus();
    syncSettingsUI();
    seedAmbient(18);
  }

  function startGame() {
    sfx.setMuted(settings.muted);
    sfx.ensure();
    clearCallout();
    resetRun();
    game.state = 'playing';
    game.clock = 0;
    game.boss.attackCd = CFG[1].bossFirstCd;
    game.boss.phase = 1;
    game.boss.state = 'idle';
    game.boss.volleysSinceSpin = 0;
    game.gold.cooldown = 0.8;
    game.spearTimer = CFG[1].spearFirst;
    walking = false;
    hideOverlays();
    setPlayCursor(true);
    hud.classList.remove('hidden');
    hud.setAttribute('aria-hidden', 'false');
    /* 血條直接補滿，不從上一場的 0% 動畫爬升 */
    UI.bossFill.style.transition = 'none';
    UI.bossFill.style.width = '100%';
    void UI.bossFill.offsetWidth;
    UI.bossFill.style.transition = '';
    blurFocus();
    seedAmbient(16);
    if (DEBUG) game.lastFrame = performance.now();
    updateHudDom(true);
    sfx.battleStart();
    showCallout('討伐開始！避開 BOSS 與長槍，格擋黃金手裡劍取得深淵壁壘', 'gold', 3000);
  }

  function pauseGame() {
    if (game.state !== 'playing') return;
    game.state = 'paused';
    walking = false;
    const p = game.player;
    if (p.charging) {
      p.charging = false;
      p.charge = 0;
      p.chargeStep = 0;
    }
    p.blockingT = 0;
    p.blockLock = 0;
    setPlayCursor(false);
    syncSettingsUI();
    pauseOverlay.classList.remove('hidden');
    blurFocus();
    sfx.uiClick();
  }

  function resumeGame() {
    if (game.state !== 'paused') return;
    game.state = 'playing';
    walking = false;
    pauseOverlay.classList.add('hidden');
    setPlayCursor(true);
    blurFocus();
    game.lastFrame = performance.now();
    if (sfx.ctx) sfx.uiClick();
  }

  function getResultDesc(kind, cause) {
    if (kind === 'victory') {
      return '深淵守望者・阿爾莫切 被深淵壁壘接連命中兩次，護甲盡碎。毀滅城堡的祭壇，終於回歸寂靜。';
    }
    if (cause === 'boss') {
      return '你正面撞上了深淵守望者。那一瞬間，連祈禱都來不及。下次記得：再怎麼急著撿盾，也別貼近 BOSS。';
    }
    if (cause === 'shuriken') {
      return '第五道手裡劍印記亮起，深淵吞沒了你的身影。下次記得：印記越多越要拉開距離，必要時用 Space 衝刺脫離彈幕。';
    }
    return '深淵吞沒了討伐者的身影。調整步伐，再試一次。';
  }

  function finalizeResult(kind, cause) {
    game.state = 'over';
    setPlayCursor(false);
    walking = false;
    let isNew = false;
    let bestText = '';
    if (kind === 'victory') {
      if (best.time === null || game.elapsed < best.time) {
        best.time = game.elapsed;
        isNew = true;
      }
      best.clears = (best.clears || 0) + 1;
      writeJSON(STORE_BEST, { time: best.time, clears: best.clears });
      bestText = `最佳通關時間：${fmtTime(best.time)}${isNew ? '（新紀錄！）' : ''}`;
    } else {
      bestText = best.time === null ? '最佳通關時間：—（尚未通關）' : `最佳通關時間：${fmtTime(best.time)}`;
    }
    game.bestInfo = { isNew };
    syncSettingsUI();

    resultOverlay.classList.remove('hidden', 'victory', 'defeat');
    resultOverlay.classList.add(kind);
    setText(UI.resultKicker, kind === 'victory' ? '討伐成功' : '討伐失敗');
    UI.resultIconUse.setAttribute('href', kind === 'victory' ? '#i-shield' : '#i-skull');
    setText(UI.resultTitle, kind === 'victory' ? '深淵已封印' : '魂歸深淵');
    setText(UI.resultDesc, getResultDesc(kind, cause));
    setText(UI.statTime, fmtTime(game.elapsed));
    setText(UI.statHits, `${game.stats.hits} / 2`);
    setText(UI.statMarks, `${game.player.marks} / 5`);
    setText(UI.statBlocks, String(game.stats.blocks));
    setText(UI.resultBest, bestText);
    blurFocus();
    const retry = $('btn-retry');
    if (retry) retry.focus({ preventScroll: true });
  }

  /* =========================================================
     HUD 更新
     ========================================================= */
  function getObjectiveStep() {
    const p = game.player;
    const s = game.shield;
    const b = game.boss;
    if (game.state === 'ending') {
      return game.ending && game.ending.kind === 'victory' ? '深淵已封印！' : '討伐失敗…';
    }
    if (game.state === 'over') return b.hp <= 0 ? '深淵已封印！' : '討伐失敗…';
    if (b.hp <= 0) return '深淵已封印！';
    if (s.state === 'flying') return '盾牌飛行中…命中 BOSS 即可削減壁壘';
    if (s.state === 'ground') {
      return b.hp === 1 ? '撿回盾牌，準備射出最後一擊' : '走過去撿起掉落的深淵壁壘';
    }
    if (s.state === 'carried') {
      if (p.stun > 0) return '暈眩中…恢復後需重新按住 Q 集氣';
      if (p.charging) return `按住 Q 集氣中（${Math.min(p.charge, CHARGE_TIME).toFixed(1)} / 1.2 秒）— 可移動滑鼠調整方向`;
      return b.hp === 1
        ? '按住 Q 集氣 1.2 秒，集滿自動朝 BOSS 射出最後一擊'
        : '按住 Q 集氣 1.2 秒，集滿自動朝游標方向射出';
    }
    if (game.gold.active) return '擋在黃金手裡劍的路徑前方，逼近時按 G 格擋';
    return '等待普通手裡劍飛行時隨機變成金黃色';
  }

  function updateHudDom(force) {
    if (game.state === 'menu' || !game.boss || !game.player) return;
    const p = game.player;
    const b = game.boss;
    const s = game.shield;
    const cfg = getCfg();

    setText(UI.timer, fmtTime(game.elapsed));

    const phaseText = b.phase === 2 ? '第二階段' : '第一階段';
    setText(UI.phaseLabel, phaseText);
    setClass(UI.phaseLabel, 'phase-2', b.phase === 2);
    setClass(UI.phaseLabel, 'phase-1', b.phase !== 2);
    setClass(UI.bossFrame, 'enraged', b.phase === 2 && b.state !== 'dying');

    setText(UI.bossHits, String(b.hp));
    setText(UI.bossHitCount, `盾擊命中 ${game.stats.hits} / 2`);
    const fillW = `${b.hp * 50}%`;
    if (force || UI.bossFill.style.width !== fillW) UI.bossFill.style.width = fillW;

    setText(UI.markCount, `${p.marks} / 5`);
    const markNote = p.marks >= 5
      ? '印記已滿 — 討伐失敗'
      : p.marks >= 4
        ? '再中 1 次即死亡！'
        : p.marks === 3
          ? '已中 3 次，小心走位！'
          : '手裡劍命中 5 次即死亡';
    setText(UI.markNote, markNote);
    setClass(UI.markNote, 'warn', p.marks >= 4);
    for (let i = 0; i < markPipEls.length; i++) {
      setClass(markPipEls[i], 'filled', i < p.marks);
    }

    const showStun = p.stun > 0 && game.state === 'playing';
    setClass(UI.stunBanner, 'hidden', !showStun);
    if (showStun) setText(UI.stunTime, `${p.stun.toFixed(1)}s`);

    let shieldText = '尚未取得';
    let shieldCls = '';
    if (s.state === 'ground') {
      shieldText = '掉落地面・快撿起';
      shieldCls = 'gold';
    } else if (s.state === 'carried') {
      shieldText = p.charging ? '集氣中・不可移動' : '持有中・按住 Q 集氣';
      shieldCls = 'gold';
    } else if (s.state === 'flying') {
      shieldText = '飛行中…';
      shieldCls = 'teal';
    }
    setText(UI.shieldState, shieldText);
    setClass(UI.shieldState, 'gold', shieldCls === 'gold');
    setClass(UI.shieldState, 'teal', shieldCls === 'teal');

    const progHtml = `${game.stats.hits} <i>/ 2</i>`;
    if (force || UI.objProgress.dataset.html !== progHtml) {
      UI.objProgress.innerHTML = progHtml;
      UI.objProgress.dataset.html = progHtml;
    }
    setClass(UI.objBox, 'complete', b.hp <= 0);
    setText(UI.objStep, getObjectiveStep());

    /* 衝刺槽 */
    const dashCooling = p.dashCd > 0.001;
    setClass(UI.slotDash, 'cooling', dashCooling);
    setClass(UI.slotDash, 'ready', !dashCooling);
    const dashDeg = `${clamp(p.dashCd / DASH_COOLDOWN, 0, 1) * 360}deg`;
    if (UI.dashSweep.style.getPropertyValue('--deg') !== dashDeg) UI.dashSweep.style.setProperty('--deg', dashDeg);
    setText(UI.dashCdText, dashCooling ? p.dashCd.toFixed(1) : '');
    let dashStatus;
    if (p.stun > 0) dashStatus = '暈眩中無法使用';
    else if (p.charging) dashStatus = '集氣中無法移動';
    else if (dashCooling) dashStatus = `冷卻 ${p.dashCd.toFixed(1)} 秒`;
    else dashStatus = '就緒';
    setText(UI.dashStatus, dashStatus);

    /* Q 集氣射擊槽 */
    let qCls = 'slot slot-q';
    let qStatus = '需先取得深淵壁壘';
    let qShowCd = false;
    let qCd = '';
    if (s.state === 'carried') {
      if (p.stun > 0) {
        qCls += ' locked';
        qStatus = '暈眩中・恢復後重新按住';
      } else if (p.charging) {
        qCls += ' charging';
        qStatus = `集氣中 ${Math.min(p.charge, CHARGE_TIME).toFixed(1)} / 1.2 秒`;
        qShowCd = true;
        qCd = p.charge.toFixed(1);
      } else {
        qCls += ' available';
        qStatus = '按住 Q 集氣 1.2 秒';
      }
    } else if (s.state === 'flying') {
      qCls += ' locked';
      qStatus = '盾牌飛行中…';
    } else if (s.state === 'ground') {
      qCls += ' locked';
      qStatus = '先去撿回掉落的盾牌';
    }
    setClassName(UI.slotQ, qCls);
    setText(UI.qStatus, qStatus);
    const qDeg = `${clamp(p.charge / CHARGE_TIME, 0, 1) * 360}deg`;
    if (UI.qRing.style.getPropertyValue('--deg') !== qDeg) UI.qRing.style.setProperty('--deg', qDeg);
    setText(UI.qCdText, qShowCd ? qCd : '');

    /* G 格擋槽 */
    let gCls = 'slot slot-g';
    let gStatus = '擋下黃金手裡劍';
    if (p.blockingT > 0) {
      gCls += ' active-gold';
      gStatus = '格擋判定中…';
    } else if (p.blockLock > 0) {
      gStatus = '準備中…';
    } else if (game.gold.active) {
      gCls += ' alert';
      gStatus = '黃金手裡劍出現！按 G 格擋';
    }
    if (p.stun > 0) gStatus = '暈眩中無法格擋';
    setClassName(UI.slotG, gCls);
    setText(UI.gStatus, gStatus);

    /* 中央深淵壁壘核心 */
    let cCls = 'bulwark-core';
    if (s.state === 'ground') cCls += ' ground';
    else if (s.state === 'flying') cCls += ' flying';
    else if (s.state === 'carried') cCls += p.charging ? ' aiming' : ' has-shield';
    setClassName(UI.bulwarkCore, cCls);

    /* 讓小地圖 / 測試有時可讀 */
    void cfg;
  }

  /* =========================================================
     粒子 / 光環 / 浮動文字
     ========================================================= */
  function addParticle(p) {
    p.maxLife = p.life;
    p.drag = p.drag === undefined ? 1.2 : p.drag;
    p.under = !!p.under;
    game.particles.push(p);
    return p;
  }

  function spawnBurst(x, y, count, opts) {
    opts = opts || {};
    const speed = opts.speed || [60, 300];
    const size = opts.size || [1.2, 3];
    const life = opts.life || [0.2, 0.55];
    const tints = opts.tints || [opts.tint || 'gold'];
    for (let i = 0; i < count; i++) {
      let ang;
      if (opts.up) ang = -PI / 2 + (Math.random() - 0.5) * (opts.cone || PI);
      else if (opts.dir !== undefined) ang = opts.dir + (Math.random() * 2 - 1) * (opts.spread === undefined ? PI : opts.spread);
      else ang = Math.random() * TAU;
      const sp = rand(speed[0], speed[1]);
      addParticle({
        shape: opts.shape || 'spark',
        tint: pickOne(tints),
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - (opts.up ? rand(20, 70) : 0),
        life: rand(life[0], life[1]),
        size: rand(size[0], size[1]),
        drag: opts.drag === undefined ? 2.2 : opts.drag,
        under: !!opts.under,
        rot: rand(0, TAU),
        vr: opts.spin === undefined ? rand(-8, 8) : rand(-opts.spin, opts.spin)
      });
    }
  }

  function addRing(x, y, opts) {
    opts = opts || {};
    const o = {
      x,
      y,
      r0: opts.r0 === undefined ? 8 : opts.r0,
      r1: opts.r1 === undefined ? 70 : opts.r1,
      life: opts.life || 0.45,
      rgb: opts.rgb || RGB.gold,
      width: opts.width || 3,
      fill: opts.fill || 0,
      dash: opts.dash || null,
      delay: opts.delay || 0,
      under: !!opts.under
    };
    o.maxLife = o.life;
    game.rings.push(o);
    return o;
  }

  function addFloatText(text, x, y, color, size, opts) {
    opts = opts || {};
    const life = opts.life || 1.0;
    const t = {
      text,
      x: clamp(x, 90, W - 90),
      y: clamp(y, 20, H - 24),
      color: color || '#ffdf9e',
      size: size || 14,
      life,
      maxLife: life,
      vy: opts.vy === undefined ? -38 : opts.vy,
      weight: opts.weight || 700,
      delay: opts.delay || 0,
      font: opts.font || 'ui'
    };
    game.texts.push(t);
    return t;
  }

  function updateEffects(dt) {
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        game.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr;
      p.vy *= dr;
      if (p.grow) p.size += p.grow * dt;
      if (p.vr) p.rot += p.vr * dt;
      if (p.sway !== undefined) {
        p.x += Math.sin((p.maxLife - p.life) * 2.4 + p.sway) * p.swayAmp * dt;
      }
    }
    for (let i = game.rings.length - 1; i >= 0; i--) {
      const r = game.rings[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.life -= dt;
      if (r.life <= 0) game.rings.splice(i, 1);
    }
    for (let i = game.texts.length - 1; i >= 0; i--) {
      const t = game.texts[i];
      if (t.delay > 0) {
        t.delay -= dt;
        continue;
      }
      t.life -= dt;
      if (t.life <= 0) {
        game.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2.2 * dt);
    }
    game.shake *= Math.exp(-8.5 * dt);
    if (game.shake < 0.08) game.shake = 0;
    game.flashRed = Math.max(0, game.flashRed - dt * (1.7 + game.flashRed * 3.2));
    game.flashWhite = Math.max(0, game.flashWhite - dt * (2.2 + game.flashWhite * 4));
    game.flashGold = Math.max(0, game.flashGold - dt * (1.8 + game.flashGold * 3));
  }

  function updateAmbient(dt, rate) {
    if (dt <= 0) return;
    rate = rate === undefined ? 1 : rate;
    const phase2 = game.boss && game.boss.phase === 2 && game.state !== 'menu';
    game.ambientAcc += dt * rate * (1.4 + (phase2 ? 0.8 : 0));
    let guard = 0;
    while (game.ambientAcc >= 1 && game.particles.length < 560 && guard < 8) {
      guard++;
      game.ambientAcc -= 1;
      let x;
      let y;
      if (Math.random() < 0.62) {
        const b = pickOne(BRAZIERS);
        x = clamp(b.x + rand(-16, 16), 16, W - 16);
        y = clamp(b.y + rand(-16, 16), 16, H - 16);
      } else {
        const a = rand(0, TAU);
        const r = Math.sqrt(Math.random()) * ARENA.r * 0.95;
        x = ARENA.x + Math.cos(a) * r;
        y = ARENA.y + Math.sin(a) * r;
      }
      addParticle({
        shape: 'ember',
        x,
        y,
        vx: rand(-16, 16),
        vy: rand(-48, -14),
        life: rand(1.8, 4.8),
        size: rand(1.0, 2.5),
        tint: Math.random() < (phase2 ? 0.36 : 0.18) ? 'crimson' : Math.random() < 0.5 ? 'amber' : 'gold',
        drag: 0.18,
        sway: rand(0, TAU),
        swayAmp: rand(4, 15)
      });
    }
    if (game.ambientAcc > 3) game.ambientAcc = 0;

    /* BOSS 周圍沙塵（菜單 / 一般 / 旋轉時更濃） */
    const b = game.boss;
    if (!b) return;
    let dustRate = 0;
    if (game.state === 'menu') dustRate = 3.2;
    else if (game.state === 'playing') dustRate = b.state === 'spin' ? 26 : b.phase === 2 ? 6.5 : 3.5;
    else if (game.state === 'ending' && game.ending && game.ending.kind === 'victory') dustRate = 20;
    game.dustAcc += dt * dustRate;
    while (game.dustAcc >= 1 && game.particles.length < 580) {
      game.dustAcc -= 1;
      const a = rand(0, TAU);
      const rr = rand(26, b.state === 'spin' ? 98 : 66);
      const spin = b.state === 'spin' ? b.spinDir : 1;
      const tang = a + (Math.random() < 0.5 ? 1 : -1) * spin * rand(0.6, 1.3);
      addParticle({
        shape: 'dust',
        x: b.x + Math.cos(a) * rr,
        y: b.y + Math.sin(a) * rr,
        vx: Math.cos(tang) * rand(16, 58),
        vy: Math.sin(tang) * rand(16, 58) - 8,
        life: rand(0.7, 1.55),
        size: rand(18, 34),
        grow: rand(10, 24),
        alpha: b.state === 'spin' ? 0.2 : 0.115,
        sprite: b.phase === 2 && Math.random() < 0.35 ? 'red' : 'warm',
        drag: 0.9,
        under: true
      });
      if (game.dustAcc > 4) game.dustAcc = 0;
    }
  }

  /* =========================================================
     音效觸發（委派給 js/audio.js）
     ========================================================= */
  /* 直接呼叫 sfx 的具名方法；以下僅為可讀性包裝 */
  const sound = {
    uiClick: () => sfx.uiClick(),
    battleStart: () => sfx.battleStart(),
    dash: () => sfx.dash(),
    dashDeny: () => sfx.dashDeny(),
    throwNormal: () => sfx.throwNormal(),
    spinTele: () => sfx.spinTele(),
    spinStart: () => sfx.spinStart(),
    guardAlert: () => sfx.guardAlert(),
    guardThrust: () => sfx.guardThrust(),
    spearWarn: () => sfx.spearWarn(),
    spearFire: () => sfx.spearFire(),
    blockStance: () => sfx.blockStance(),
    blockDeny: () => sfx.blockDeny(),
    blockSuccess: () => sfx.blockSuccess(),
    goldAwaken: () => sfx.goldAwaken(),
    pickup: () => sfx.pickup(),
    fireShield: () => sfx.fireShield(),
    shieldLand: () => sfx.shieldLand(),
    bossHit: () => sfx.bossHit(),
    phaseRoar: () => sfx.phaseRoar(),
    hurt: () => sfx.hurt(),
    hitCC: (kind) => sfx.hitCC(kind),
    death: () => sfx.death(),
    victory: () => sfx.victory(),
    chargeStart: () => sfx.chargeStart(),
    chargeTick: (step) => sfx.chargeTick(step),
    chargeReady: () => sfx.chargeReady(),
    chargeCancel: () => sfx.chargeCancel(),
    chargeInterrupted: () => sfx.chargeInterrupted()
  };

  /* =========================================================
     輸入
     ========================================================= */
  function updateMouseFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    mouse.x = clamp(x, 0, W);
    mouse.y = clamp(y, 0, H);
    mouse.inside = x >= 0 && x <= W && y >= 0 && y <= H;
  }

  function getAimAngle() {
    const p = game.player;
    const dx = mouse.x - p.x;
    const dy = mouse.y - p.y;
    if (Math.hypot(dx, dy) < 8) return p.facing;
    return Math.atan2(dy, dx);
  }

  function onPointerMove(e) {
    updateMouseFromEvent(e);
  }

  function onPointerDown(e) {
    updateMouseFromEvent(e);
    if (game.state !== 'playing') return;
    if (e.pointerType === 'mouse') {
      if (e.button === settings.walkButton) {
        walking = true;
        e.preventDefault();
      }
    } else {
      walking = true;
      e.preventDefault();
    }
  }

  function onPointerUp(e) {
    if (game.state !== 'playing') {
      walking = false;
      return;
    }
    if (e.pointerType === 'mouse') {
      if (e.button === settings.walkButton) walking = false;
    } else {
      walking = false;
    }
  }

  function onQDown() {
    const p = game.player;
    const s = game.shield;
    if (game.state !== 'playing' || p.stun > 0 || p.charging) return;
    if (s.state !== 'carried') {
      if (p.chargeDenyCd === undefined) p.chargeDenyCd = 0;
      if (p.chargeDenyCd <= 0) {
        p.chargeDenyCd = 0.35;
        if (s.state === 'ground') addFloatText('先撿起掉落的盾牌！', p.x, p.y - 54, '#f3c97a', 14);
        else if (s.state === 'flying') addFloatText('盾牌飛行中…', p.x, p.y - 54, '#f3c97a', 14);
        else addFloatText('需要深淵壁壘才能集氣', p.x, p.y - 54, '#d6c4a6', 14);
      }
      sound.blockDeny();
      joltSlot('slot-q');
      return;
    }
    /* 開始按住 Q 集氣 */
    p.charging = true;
    p.charge = 0;
    p.chargeStep = 0;
    p.blockingT = 0;
    p.blockLock = 0;
    p.facing = getAimAngle();
    sound.chargeStart();
    addRing(p.x, p.y, { r0: 13, r1: 46, life: 0.3, width: 2.4, rgb: RGB.gold, fill: 0.08 });
  }

  function cancelCharge(silent) {
    const p = game.player;
    if (!p || !p.charging) return;
    p.charging = false;
    p.charge = 0;
    p.chargeStep = 0;
    if (!silent) {
      game.stats.cancels++;
      addFloatText('集氣取消', p.x, p.y - 56, '#d6c4a6', 14);
      sound.chargeCancel();
      addRing(p.x, p.y, { r0: 42, r1: 20, life: 0.22, width: 2, rgb: RGB.gold });
    }
  }

  function onQUp() {
    const p = game.player;
    if (game.state !== 'playing' || !p || !p.charging) return;
    /* 未集滿就放開 → 取消，不會發射 */
    cancelCharge(false);
  }

  function onGDown() {
    const p = game.player;
    if (game.state !== 'playing' || p.stun > 0) return;
    if (p.blockingT > 0) return; /* 已在格擋姿態 */
    if (p.blockLock > 0) {
      if (p.blockDenyCd <= 0) {
        p.blockDenyCd = 0.38;
        addFloatText('太早了！看準時機再按 G', p.x, p.y - 56, '#f3c97a', 14);
        sound.blockDeny();
        joltSlot('slot-g');
      }
      return;
    }
    p.blockingT = BLOCK_STANCE;
    p.blockLock = 0;
    p.blockDenyCd = 0;
    if (game.gold.active) {
      const sh = findGoldShuriken();
      if (sh) p.facing = Math.atan2(sh.y - p.y, sh.x - p.x);
    }
    sound.blockStance();
    addRing(p.x, p.y, { r0: 26, r1: GOLD_BLOCK_RADIUS, life: 0.32, width: 2, rgb: RGB.gold, fill: 0.025 });
  }

  function tryDash() {
    const p = game.player;
    if (game.state !== 'playing') return;
    if (p.stun > 0) {
      if (p.dashDenyCd <= 0) {
        p.dashDenyCd = 0.45;
        addFloatText('暈眩中無法衝刺！', p.x, p.y - 54, '#ffbd7a', 14);
      }
      joltSlot('slot-dash');
      sound.dashDeny();
      return;
    }
    if (p.charging) {
      if (p.dashDenyCd <= 0) {
        p.dashDenyCd = 0.45;
        addFloatText('集氣中不能移動！', p.x, p.y - 60, '#f3c97a', 14);
      }
      joltSlot('slot-dash');
      sound.dashDeny();
      return;
    }
    if (p.dashCd > 0 || p.dashT > 0) {
      joltSlot('slot-dash');
      sound.dashDeny();
      return;
    }
    const ang = getAimAngle();
    p.facing = ang;
    let ex = p.x + Math.cos(ang) * DASH_DIST;
    let ey = p.y + Math.sin(ang) * DASH_DIST;
    [ex, ey] = clampToArena(ex, ey, ARENA.r - p.r - 4);
    p.dashSx = p.x;
    p.dashSy = p.y;
    p.dashEx = ex;
    p.dashEy = ey;
    p.dashDur = DASH_TIME;
    p.dashT = DASH_TIME;
    p.dashCd = DASH_COOLDOWN;
    p.dashFxT = 0.3;
    p.blockingT = 0;
    p.blockLock = 0;
    sound.dash();
    addRing(p.x, p.y, { r0: 10, r1: 38, life: 0.26, width: 2.4, rgb: RGB.teal });
    spawnBurst(p.x, p.y, 9, { tint: 'teal', tints: ['teal', 'cyan'], speed: [50, 170], size: [1, 2.6], life: [0.15, 0.34], shape: 'spark', drag: 2.2 });
  }

  function onKeyDown(e) {
    const code = e.code;
    if (code === 'Space') {
      if (game.state === 'playing') {
        e.preventDefault();
        if (!e.repeat) tryDash();
      }
      return;
    }
    if (code === 'KeyQ') {
      if (game.state === 'playing') {
        e.preventDefault();
        if (!e.repeat) onQDown();
      }
      return;
    }
    if (code === 'KeyG') {
      if (game.state === 'playing') {
        e.preventDefault();
        if (!e.repeat) onGDown();
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (game.state === 'playing') {
        e.preventDefault();
        pauseGame();
      } else if (game.state === 'paused' && code === 'Escape') {
        e.preventDefault();
        resumeGame();
      }
      return;
    }
    if (code === 'Enter') {
      if (game.state === 'menu') {
        if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('btn')) return;
        e.preventDefault();
        startGame();
      } else if (game.state === 'over') {
        const retry = $('btn-retry');
        if (document.activeElement !== retry) {
          e.preventDefault();
          startGame();
        }
      }
    }
  }

  function onKeyUp(e) {
    if (e.code === 'KeyQ') {
      if (game.state === 'playing') e.preventDefault();
      onQUp();
    }
  }

  function onBlur() {
    walking = false;
    if (game.state === 'playing' && game.player && game.player.charging) {
      cancelCharge(true);
    }
  }

  /* =========================================================
     戰鬥邏輯：玩家
     ========================================================= */
  function chargeOrMove(dt) {
    /* 保留：實際流程寫在 updatePlayer */
    void dt;
  }

  function findGoldShuriken() {
    if (!game.gold.active) return null;
    for (let i = 0; i < game.shurikens.length; i++) {
      const sh = game.shurikens[i];
      if (sh.alive && sh.golden) return sh;
    }
    return null;
  }

  function fireShield() {
    const p = game.player;
    const s = game.shield;
    if (game.state !== 'playing' || s.state !== 'carried' || p.stun > 0) return;
    const ang = getAimAngle();
    p.facing = ang;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    s.state = 'flying';
    let sx = p.x + dx * (PLAYER_R + 18);
    let sy = p.y + dy * (PLAYER_R + 18);
    [sx, sy] = clampToArena(sx, sy, ARENA.r - SHIELD_R - 4);
    s.x = sx;
    s.y = sy;
    s.prevX = sx;
    s.prevY = sy;
    s.vx = dx * SHIELD_SPEED;
    s.vy = dy * SHIELD_SPEED;
    s.rot = ang;
    s.age = 0;
    s.flightAge = 0;
    s.dropT = 0;
    p.charging = false;
    p.charge = 0;
    p.chargeStep = 0;
    game.stats.shots++;
    sound.fireShield();
    game.shake = Math.max(game.shake, 5);
    game.flashGold = Math.max(game.flashGold, 0.12);
    addRing(p.x + dx * 18, p.y + dy * 18, { r0: 10, r1: 48, life: 0.28, width: 3, rgb: RGB.gold, fill: 0.12 });
    addRing(p.x, p.y, { r0: 22, r1: 64, life: 0.3, width: 2, rgb: RGB.white });
    spawnBurst(p.x + dx * 24, p.y + dy * 24, 10, {
      tints: ['gold', 'goldHi', 'white'], speed: [90, 300], size: [1.5, 3.2], life: [0.2, 0.45], shape: 'spark', dir: ang, spread: 0.55
    });
    addFloatText('發射！', p.x, p.y - 52, '#ffe7a6', 15);
    showCallout(
      game.boss.hp === 1
        ? '盾牌射出！這一擊命中即可封印 BOSS — 沒中也記得把盾牌撿回來'
        : '盾牌射出！命中 BOSS 可擊碎一層壁壘 — 無論命中或落空都要撿回再射',
      'gold',
      2000
    );
  }

  function cancelChargeByStun(wasCharging) {
    const p = game.player;
    if (!wasCharging) return;
    game.stats.interrupts++;
    addFloatText('集氣中斷！', p.x, p.y - 70, '#ffb37a', 17);
    sound.chargeInterrupted();
  }

  function updatePlayer(dt) {
    const p = game.player;
    const s = game.shield;

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.ccImmune > 0) p.ccImmune = Math.max(0, p.ccImmune - dt);
    if (p.blockDenyCd > 0) p.blockDenyCd = Math.max(0, p.blockDenyCd - dt);
    if (p.dashDenyCd > 0) p.dashDenyCd = Math.max(0, p.dashDenyCd - dt);
    if (p.chargeDenyCd > 0) p.chargeDenyCd = Math.max(0, p.chargeDenyCd - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 4.5);
    if (p.dashFxT > 0) p.dashFxT = Math.max(0, p.dashFxT - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);

    if (p.blockingT > 0) {
      p.blockingT -= dt;
      if (p.blockingT <= 0) {
        p.blockingT = 0;
        p.blockLock = BLOCK_LOCK;
      }
    } else if (p.blockLock > 0) {
      p.blockLock = Math.max(0, p.blockLock - dt);
    }

    /* ---- 暈眩 / 擊飛 ---- */
    if (p.stun > 0) {
      p.stun -= dt;
      if (p.knockDur > 0) {
        p.knockT = Math.min(p.knockDur, p.knockT + dt);
        const t = smoothOut(p.knockT / p.knockDur);
        p.x = lerp(p.knockSx, p.knockEx, t);
        p.y = lerp(p.knockSy, p.knockEy, t);
      }
      if (p.stun <= 0) {
        p.stun = 0;
        p.stunMax = 0;
        p.knockDur = 0;
        p.ccImmune = Math.max(p.ccImmune, CC_IMMUNE_TIME);
        p.invuln = Math.max(p.invuln, STUN_AFTER_INVULN);
        addFloatText('恢復行動', p.x, p.y - 56, '#c8f3f4', 13);
        addRing(p.x, p.y, { r0: 10, r1: 40, life: 0.28, width: 2, rgb: RGB.teal });
      }
      p.isMoving = false;
      return;
    }

    /* ---- 衝刺中 ---- */
    if (p.dashT > 0) {
      p.dashT = Math.max(0, p.dashT - dt);
      const t = 1 - p.dashT / p.dashDur;
      p.x = lerp(p.dashSx, p.dashEx, t);
      p.y = lerp(p.dashSy, p.dashEy, t);
      p.walkPhase += dt * 24;
      p.facing = Math.atan2(p.dashEy - p.dashSy, p.dashEx - p.dashSx);
      p.isMoving = false;
      if (Math.random() < dt * 60) {
        addParticle({
          shape: 'dot',
          x: p.x + rand(-8, 8),
          y: p.y + rand(-4, 12),
          vx: rand(-24, 24),
          vy: rand(-8, 28),
          life: rand(0.18, 0.36),
          size: rand(2, 4.6),
          tint: Math.random() < 0.5 ? 'cyan' : 'teal',
          drag: 1.6
        });
      }
      if (p.dashT <= 0) {
        p.x = p.dashEx;
        p.y = p.dashEy;
      }
      return;
    }

    /* ---- 按住 Q 集氣中：不能移動，但可調整方向 ---- */
    if (p.charging) {
      if (s.state !== 'carried') {
        p.charging = false;
        p.charge = 0;
        p.chargeStep = 0;
      } else {
        p.charge += dt;
        p.facing = getAimAngle();
        p.isMoving = false;
        /* 聚氣粒子 */
        if (Math.random() < dt * 46) {
          const a = rand(0, TAU);
          const r = rand(34, 80);
          addParticle({
            shape: 'spark',
            x: p.x + Math.cos(a) * r,
            y: p.y + Math.sin(a) * r,
            vx: -Math.cos(a) * r * 2.6,
            vy: -Math.sin(a) * r * 2.6,
            life: rand(0.2, 0.36),
            size: rand(1.2, 2.6),
            tint: Math.random() < 0.5 ? 'gold' : 'goldHi',
            drag: 0.2
          });
        }
        if (Math.random() < dt * 20) {
          addParticle({
            shape: 'dot',
            x: p.x + rand(-16, 16),
            y: p.y + rand(-18, 10),
            vx: rand(-14, 14),
            vy: rand(-44, -12),
            life: rand(0.25, 0.5),
            size: rand(1.4, 3.2),
            tint: 'goldHi',
            drag: 0.4
          });
        }
        /* 集氣音階 */
        if (p.chargeStep === 0 && p.charge >= 0.36) {
          p.chargeStep = 1;
          sound.chargeTick(1);
          addRing(p.x, p.y, { r0: 18, r1: 40, life: 0.24, width: 2, rgb: RGB.gold });
        } else if (p.chargeStep === 1 && p.charge >= 0.76) {
          p.chargeStep = 2;
          sound.chargeTick(2);
          addRing(p.x, p.y, { r0: 18, r1: 44, life: 0.24, width: 2, rgb: RGB.gold });
        } else if (p.chargeStep === 2 && p.charge >= 1.08) {
          p.chargeStep = 3;
          sound.chargeTick(3);
          addRing(p.x, p.y, { r0: 18, r1: 50, life: 0.24, width: 2.4, rgb: RGB.goldHi });
        }
        if (p.charge >= CHARGE_TIME) {
          p.charge = CHARGE_TIME;
          sound.chargeReady();
          p.charging = false;
          p.charge = 0;
          p.chargeStep = 0;
          p.chargeDenyCd = 0;
          fireShield();
        }
      }
      return;
    }

    /* ---- 普通移動 / 格擋（可邊走邊按 G） ---- */
    p.isMoving = false;
    if (walking && game.state === 'playing') {
      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 3) {
        const step = Math.min(d, PLAYER_SPEED * dt);
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
        if (p.blockingT <= 0) p.facing = Math.atan2(dy, dx);
        p.walkPhase += dt * 10.5;
        p.isMoving = true;
      } else if (p.blockingT <= 0) {
        p.facing = Math.atan2(dy, dx);
      }
    }
    if (p.blockingT > 0 && game.gold.active) {
      const sh = findGoldShuriken();
      if (sh) p.facing = Math.atan2(sh.y - p.y, sh.x - p.x);
    }

    [p.x, p.y] = clampToArena(p.x, p.y, ARENA.r - p.r - 2);

    /* 腳底塵土 */
    if (p.isMoving && !p.blockingT) {
      game.trailAcc += dt * 10;
      if (game.trailAcc >= 1) {
        game.trailAcc -= 1;
        addParticle({
          shape: 'dust',
          x: p.x + rand(-6, 6),
          y: p.y + rand(5, 12),
          vx: rand(-12, 12),
          vy: rand(2, 16),
          life: rand(0.35, 0.65),
          size: rand(7, 13),
          grow: 10,
          alpha: 0.12,
          sprite: 'warm',
          drag: 1.4,
          under: true
        });
      }
    }

    /* 與守衛的軟碰撞（不能直接穿過他們的身體；被擊飛除外） */
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      let dx = p.x - g.x;
      let dy = p.y - g.y;
      let d = Math.hypot(dx, dy);
      if (d < GUARD_SEP) {
        if (d < 0.001) {
          dx = -g.ix;
          dy = -g.iy;
          d = 1;
        }
        p.x += (dx / d) * (GUARD_SEP - d);
        p.y += (dy / d) * (GUARD_SEP - d);
      }
    }
    [p.x, p.y] = clampToArena(p.x, p.y, ARENA.r - p.r - 2);
  }

  /* =========================================================
     戰鬥邏輯：BOSS
     ========================================================= */
  function moveBossToward(tx, ty, speed, maxR, dt) {
    const b = game.boss;
    if (game.player.stun > 0) return; /* 玩家被暈眩時不趁人之危追擊 */
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) return;
    const step = Math.min(d, speed * dt);
    let nx = b.x + (dx / d) * step;
    let ny = b.y + (dy / d) * step;
    [nx, ny] = clampPoint(nx, ny, maxR, ARENA.x, ARENA.y);
    b.x = nx;
    b.y = ny;
  }

  function startThrowTele(cfg) {
    const b = game.boss;
    b.state = 'throwTele';
    b.stateT = cfg.teleThrow;
    b.volleysSinceSpin++;
  }

  function startSpinTele(cfg) {
    const b = game.boss;
    b.state = 'spinTele';
    b.stateT = cfg.teleSpin;
    b.spinDir = b.spinDir > 0 ? -1 : 1;
    b.volleysSinceSpin = 0;
    sound.spinTele();
    addRing(b.x, b.y, { r0: BOSS_R_SPIN + game.player.r + 8, r1: 130, life: 0.6, width: 3, rgb: RGB.crimson, fill: 0.04 });
    showCallout('深淵守望者正在蓄力旋刃 — 立刻遠離紅色範圍！', 'red', 1700);
  }

  function getVolleyAngles(pattern, aim, cfg, preview) {
    const angles = [];
    if (pattern === 'fan') {
      const n = cfg.fanCount;
      for (let i = 0; i < n; i++) angles.push(aim + (i - (n - 1) / 2) * 0.205);
    } else if (pattern === 'ring') {
      const n = cfg.ringCount;
      const off = preview ? 0 : rand(0, TAU / n);
      for (let i = 0; i < n; i++) angles.push(aim + off + (i * TAU) / n);
    } else {
      const n = cfg.spiralCount;
      for (let i = 0; i < n; i++) angles.push(aim + (i * TAU) / n);
    }
    return angles;
  }

  function makeShuriken(x, y, angle, speed, opts) {
    opts = opts || {};
    return {
      id: ++game.ids,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      r: SHURIKEN_R,
      rot: rand(0, TAU),
      spin: (Math.random() < 0.5 ? -1 : 1) * rand(13, 19),
      age: 0,
      traveled: 0,
      golden: false,
      candidate: !!opts.candidate,
      alive: true,
      origin: opts.origin || 'volley',
      pattern: opts.pattern || '',
      goldAge: 0,
      goldTurnX: 0,
      goldTurnY: 0
    };
  }

  function canSpawnGold() {
    return (
      game.state === 'playing' &&
      game.boss.hp > 0 &&
      !game.gold.active &&
      game.shield.state === 'none' &&
      game.gold.cooldown <= 0
    );
  }

  function executeVolley(cfg) {
    const b = game.boss;
    const p = game.player;
    const pattern = PATTERNS[b.nextPattern % PATTERNS.length];
    b.nextPattern++;
    const aim = Math.atan2(p.y - b.y, p.x - b.x);
    const angles = getVolleyAngles(pattern, aim, cfg, false);
    const speed = (pattern === 'fan' ? 285 : pattern === 'ring' ? 238 : 268) * cfg.bulletScale;
    let cand = -1;
    if (canSpawnGold()) cand = randInt(0, angles.length - 1);
    const rr = bossHitRadius() + 18;
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      game.shurikens.push(
        makeShuriken(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr, a, speed, { candidate: i === cand, pattern })
      );
    }
    sound.throwNormal();
    addRing(b.x, b.y, { r0: bossHitRadius() + 12, r1: bossHitRadius() + 38, life: 0.25, width: 2.4, rgb: RGB.steel });
  }

  function emitSpinPair(cfg) {
    const b = game.boss;
    const base = b.spiralAngle + b.spinDir * b.spinEmitCount * 0.72;
    b.spinEmitCount++;
    const rr = bossHitRadius() + 18;
    for (let k = 0; k < 2; k++) {
      const a = base + k * PI;
      game.shurikens.push(makeShuriken(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr, a, cfg.spinBulletSpeed, { origin: 'spin' }));
    }
  }

  function updateBoss(dt) {
    const b = game.boss;
    const p = game.player;
    const cfg = getCfg();
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 2.8);

    switch (b.state) {
      case 'idle': {
        b.angle += 0.36 * dt;
        moveBossToward(p.x, p.y, cfg.bossDrift, cfg.bossHome, dt);
        b.attackCd -= dt;
        if (b.attackCd <= 0) {
          if (b.volleysSinceSpin >= cfg.spinEvery) startSpinTele(cfg);
          else startThrowTele(cfg);
        }
        break;
      }
      case 'throwTele': {
        b.angle += 0.7 * dt;
        b.stateT -= dt;
        if (b.stateT <= 0) {
          executeVolley(cfg);
          b.state = 'idle';
          b.attackCd = cfg.bossAttackCd;
        }
        break;
      }
      case 'spinTele': {
        b.angle += 1.2 * b.spinDir * dt;
        b.stateT -= dt;
        if (b.stateT <= 0) {
          b.state = 'spin';
          b.stateT = cfg.spinDur;
          b.spinEmitT = 0.08;
          b.spiralAngle = rand(0, TAU);
          b.spinEmitCount = 0;
          sound.spinStart();
          game.shake = Math.max(game.shake, 10);
          addRing(b.x, b.y, { r0: bossHitRadius() + 20, r1: 152, life: 0.45, width: 5, rgb: RGB.crimson, fill: 0.08 });
          spawnBurst(b.x, b.y, 22, {
            tints: ['crimson', 'red', 'gold'], speed: [120, 360], size: [1.5, 3.2], life: [0.25, 0.55], shape: 'spark'
          });
          showCallout('旋刃風暴！BOSS 正在旋轉追擊 — 保持距離並避開螺旋手裡劍', 'red', 2300);
        }
        break;
      }
      case 'spin': {
        b.angle += (b.spinDir > 0 ? 1 : -1) * (15.5 + 2.5 * Math.sin(game.clock * 9)) * dt;
        moveBossToward(p.x, p.y, cfg.spinSpeed, cfg.spinHome, dt);
        b.stateT -= dt;
        b.spinEmitT -= dt;
        if (b.spinEmitT <= 0 && b.stateT > 0.2) {
          emitSpinPair(cfg);
          b.spinEmitT += cfg.spinEmit;
        }
        if (Math.random() < dt * 42) {
          const a = rand(0, TAU);
          const rr = rand(bossHitRadius() + 6, bossHitRadius() + 40);
          const tang = a + (PI / 2) * b.spinDir;
          addParticle({
            shape: 'spark',
            x: b.x + Math.cos(a) * rr,
            y: b.y + Math.sin(a) * rr,
            vx: Math.cos(tang) * rand(110, 270),
            vy: Math.sin(tang) * rand(110, 270),
            life: rand(0.2, 0.4),
            size: rand(1, 2.4),
            tint: Math.random() < 0.5 ? 'goldHi' : 'white',
            drag: 1.2
          });
        }
        if (b.stateT <= 0) {
          b.state = 'recover';
          b.stateT = cfg.recover;
          addRing(b.x, b.y, { r0: bossHitRadius() + 10, r1: 122, life: 0.35, width: 2.5, rgb: RGB.crimson });
        }
        break;
      }
      case 'recover': {
        b.angle += 0.22 * dt;
        b.stateT -= dt;
        if (b.stateT <= 0) {
          b.state = 'idle';
          b.attackCd = cfg.bossAttackCd * 0.55;
        }
        break;
      }
      case 'stagger': {
        b.stateT -= dt;
        b.angle += 0.16 * dt;
        if (b.stateT <= 0 && b.hp > 0) {
          b.state = 'idle';
          b.attackCd = 0.95;
          b.volleysSinceSpin = 0;
        }
        break;
      }
      default:
        break;
    }
  }

  /* =========================================================
     戰鬥邏輯：深淵守衛（NPC）
     ========================================================= */
  function updateGuards(dt) {
    const p = game.player;
    const cfg = getCfg();
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 3.5);
      switch (g.state) {
        case 'idle': {
          const dx = p.x - g.x;
          const dy = p.y - g.y;
          if (dx * dx + dy * dy <= GUARD_DETECT * GUARD_DETECT) {
            g.state = 'windup';
            g.stateT = cfg.guardWindup;
            g.stateMax = cfg.guardWindup;
            g.hitDone = false;
            g.flash = 1;
            if (game.clock - (game.lastGuardAlert || -9) > 0.32) {
              game.lastGuardAlert = game.clock;
              sound.guardAlert();
            }
          }
          break;
        }
        case 'windup': {
          g.stateT -= dt;
          if (g.stateT <= 0) {
            g.state = 'thrust';
            g.stateT = GUARD_THRUST_TIME;
            g.hitDone = false;
            sound.guardThrust();
            spawnBurst(g.x + g.ix * 34, g.y + g.iy * 34, 6, {
              tints: ['amber', 'gold'], speed: [40, 170], size: [1, 2.4], life: [0.14, 0.3], shape: 'spark', dir: g.angle, spread: 0.55
            });
          }
          break;
        }
        case 'thrust': {
          g.stateT -= dt;
          if (!g.hitDone && p.stun <= 0 && p.ccImmune <= 0) {
            const rx = p.x - g.x;
            const ry = p.y - g.y;
            const along = rx * g.ix + ry * g.iy;
            const lat = rx * g.lx + ry * g.ly;
            if (along >= 4 && along <= GUARD_REACH + 6 && Math.abs(lat) <= GUARD_HIT_HALF) {
              g.hitDone = true;
              g.flash = 1;
              applyStun('guard', g.ix, g.iy, GUARD_KNOCK, GUARD_STUN);
              if (game.state !== 'playing') break;
            }
          }
          if (g.stateT <= 0) {
            g.state = 'recover';
            g.stateT = GUARD_RECOVER;
          }
          break;
        }
        case 'recover': {
          g.stateT -= dt;
          if (g.stateT <= 0) {
            g.state = 'idle';
            g.stateT = 0;
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /* =========================================================
     戰鬥邏輯：場邊長槍
     ========================================================= */
  function spawnSpearWave() {
    const cfg = getCfg();
    const phase = game.boss.phase;
    const sides = ['top', 'bottom', 'left', 'right'];
    let pool = sides;
    if (game.lastSpearSide) {
      pool = sides.filter((s) => s !== game.lastSpearSide);
      if (Math.random() < 0.22) pool = sides; /* 偶爾連續同一邊 */
    }
    const side = pickOne(pool);
    game.lastSpearSide = side;

    /* 長槍數量：第一階段 1~2 支；第二階段 1~3 支 */
    let count;
    if (phase === 1) count = Math.random() < 0.52 ? 1 : 2;
    else {
      const r = Math.random();
      count = r < 0.28 ? 1 : r < 0.74 ? 2 : 3;
    }

    const vertical = side === 'top' || side === 'bottom';
    const halfRange = vertical ? 266 : 246;
    const minSep = 136;
    const lanes = [];
    const p = game.player;
    const playerLaneCoord = vertical ? p.x : p.y;
    const laneCenter = vertical ? ARENA.x : ARENA.y;
    /* 單支長槍有 45% 機率偏向玩家所在的軸線，讓「不定期」更有威脅 */
    if (count === 1 && Math.random() < 0.45) {
      lanes.push(clamp(playerLaneCoord + rand(-95, 95), laneCenter - halfRange, laneCenter + halfRange));
    } else if (count >= 2 && Math.random() < 0.4) {
      lanes.push(clamp(playerLaneCoord + rand(-80, 80), laneCenter - halfRange, laneCenter + halfRange));
    }
    let safety = 0;
    while (lanes.length < count && safety < 120) {
      safety++;
      const v = (vertical ? ARENA.x : ARENA.y) + rand(-halfRange, halfRange);
      let ok = true;
      for (let i = 0; i < lanes.length; i++) {
        if (Math.abs(lanes[i] - v) < minSep) {
          ok = false;
          break;
        }
      }
      if (ok) lanes.push(v);
    }
    lanes.sort((a, b) => a - b);

    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      const r = ARENA.r - 2;
      let entryX;
      let entryY;
      let exitX;
      let exitY;
      let dirx;
      let diry;
      if (vertical) {
        const x = lane;
        const dy = Math.sqrt(Math.max(1, r * r - (x - ARENA.x) * (x - ARENA.x)));
        if (side === 'top') {
          entryX = x;
          entryY = ARENA.y - dy;
          exitX = x;
          exitY = ARENA.y + dy;
          dirx = 0;
          diry = 1;
        } else {
          entryX = x;
          entryY = ARENA.y + dy;
          exitX = x;
          exitY = ARENA.y - dy;
          dirx = 0;
          diry = -1;
        }
      } else {
        const y = lane;
        const dx = Math.sqrt(Math.max(1, r * r - (y - ARENA.y) * (y - ARENA.y)));
        if (side === 'left') {
          entryX = ARENA.x - dx;
          entryY = y;
          exitX = ARENA.x + dx;
          exitY = y;
          dirx = 1;
          diry = 0;
        } else {
          entryX = ARENA.x + dx;
          entryY = y;
          exitX = ARENA.x - dx;
          exitY = y;
          dirx = -1;
          diry = 0;
        }
      }
      const chord = Math.hypot(exitX - entryX, exitY - entryY);
      game.spearWarns.push({
        id: ++game.ids,
        side,
        dirx,
        diry,
        entryX,
        entryY,
        exitX,
        exitY,
        chord,
        lane,
        timer: cfg.spearWarn,
        total: cfg.spearWarn,
        launched: false
      });
    }
    sound.spearWarn();
  }

  function launchSpearsFromWarn(w) {
    for (let i = 0; i < SPEAR_COUNT; i++) {
      const back = 72 + i * SPEAR_SPACING;
      game.lances.push({
        id: ++game.ids,
        x: w.entryX - w.dirx * back,
        y: w.entryY - w.diry * back,
        dirx: w.dirx,
        diry: w.diry,
        angle: Math.atan2(w.diry, w.dirx),
        traveled: 0,
        maxTravel: w.chord + 72 + (SPEAR_COUNT - 1) * SPEAR_SPACING + 190,
        age: 0,
        hitDone: false
      });
    }
    sound.spearFire();
    addRing(w.entryX, w.entryY, { r0: 12, r1: 58, life: 0.24, width: 2.4, rgb: RGB.amber });
  }

  function updateSpears(dt) {
    const cfg = getCfg();
    const p = game.player;

    game.spearTimer -= dt;
    if (game.spearTimer <= 0) {
      spawnSpearWave();
      game.spearTimer = rand(cfg.spearMin, cfg.spearMax);
    }

    for (let i = game.spearWarns.length - 1; i >= 0; i--) {
      const w = game.spearWarns[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        launchSpearsFromWarn(w);
        game.spearWarns.splice(i, 1);
      }
    }

    for (let i = game.lances.length - 1; i >= 0; i--) {
      const l = game.lances[i];
      const step = SPEAR_SPEED * dt;
      l.x += l.dirx * step;
      l.y += l.diry * step;
      l.traveled += step;
      l.age += dt;

      /* 命中判定：只在長槍越過場地內時 */
      if (!l.hitDone && game.state === 'playing' && p.stun <= 0 && p.ccImmune <= 0) {
        const rx = p.x - l.x;
        const ry = p.y - l.y;
        const along = rx * l.dirx + ry * l.diry;
        const lat = rx * -l.diry + ry * l.dirx;
        if (Math.abs(along) <= SPEAR_LEN * 0.5 + 2 && Math.abs(lat) <= SPEAR_HIT_HALF + 4) {
          const pd = Math.hypot(p.x - ARENA.x, p.y - ARENA.y);
          if (pd < ARENA.r + 12) {
            l.hitDone = true;
            applyStun('spear', l.dirx, l.diry, 238, 1.3);
          }
        }
      }
      /* 拖尾粒子 */
      if (Math.random() < dt * 26 && game.particles.length < 560) {
        addParticle({
          shape: 'dot',
          x: l.x - l.dirx * rand(30, 64) + rand(-5, 5),
          y: l.y - l.diry * rand(30, 64) + rand(-5, 5),
          vx: rand(-18, 18),
          vy: rand(-18, 18),
          life: rand(0.18, 0.36),
          size: rand(1.2, 2.6),
          tint: Math.random() < 0.5 ? 'goldHi' : 'teal',
          drag: 1.6
        });
      }
      if (l.traveled > l.maxTravel) game.lances.splice(i, 1);
    }
  }

  /* =========================================================
     戰鬥邏輯：受擊 / 暈眩 / 死亡
     ========================================================= */
  function computeKnockTarget(px, py, dx, dy, dist) {
    const b = game.boss;
    const p = game.player;
    const safe = bossHitRadius() + p.r + 18;
    let x = px;
    let y = py;
    const steps = 28;
    const stepLen = dist / steps;
    for (let i = 0; i < steps; i++) {
      x += dx * stepLen;
      y += dy * stepLen;
      [x, y] = clampToArena(x, y, ARENA.r - p.r - 4);
      for (let k = 0; k < 2; k++) {
        const ddx = x - b.x;
        const ddy = y - b.y;
        const d = Math.hypot(ddx, ddy);
        if (d < safe) {
          if (d < 0.001) {
            x = b.x - dx * safe;
            y = b.y - dy * safe;
          } else {
            x = b.x + (ddx / d) * safe;
            y = b.y + (ddy / d) * safe;
          }
          [x, y] = clampToArena(x, y, ARENA.r - p.r - 4);
        }
      }
    }
    return [x, y];
  }

  function applyStun(kind, dirx, diry, distance, stunDur) {
    const p = game.player;
    if (game.state !== 'playing' || p.stun > 0 || p.ccImmune > 0) return;
    const wasCharging = p.charging;
    p.charging = false;
    p.charge = 0;
    p.chargeStep = 0;
    p.blockingT = 0;
    p.blockLock = 0;
    p.dashT = 0;

    p.stun = stunDur;
    p.stunMax = stunDur;
    p.knockSx = p.x;
    p.knockSy = p.y;
    const [ex, ey] = computeKnockTarget(p.x, p.y, dirx, diry, distance);
    p.knockEx = ex;
    p.knockEy = ey;
    p.knockT = 0;
    p.knockDur = clamp(0.32 + Math.hypot(ex - p.x, ey - p.y) / 720, 0.34, 0.48);
    p.walkPhase = 0;
    p.isMoving = false;

    if (kind === 'guard') game.stats.guardHits++;
    else game.stats.spearHits++;

    game.shake = Math.max(game.shake, kind === 'guard' ? 12 : 14);
    game.flashRed = Math.max(game.flashRed, 0.26);
    game.flashWhite = Math.max(game.flashWhite, 0.07);
    sound.hitCC(kind);

    addRing(p.x, p.y, { r0: 10, r1: 68, life: 0.38, width: 3.5, rgb: RGB.amber, fill: 0.08 });
    spawnBurst(p.x, p.y, 18, {
      tints: ['amber', 'gold', 'white'], speed: [90, 360], size: [1.3, 3], life: [0.22, 0.5], shape: 'spark', drag: 2.1
    });
    addFloatText('擊飛！', p.x, p.y - 56, '#ffd08a', 18);

    const baseText =
      kind === 'guard' ? '被深淵守衛戳中！擊飛並暈眩 1.25 秒' : '被長槍貫穿！擊飛並暈眩 1.3 秒';
    showCallout(baseText + (wasCharging ? ' — 集氣已中斷！' : ''), 'amber', 2300);
    if (wasCharging) cancelChargeByStun(true);
  }

  function checkBossContact() {
    if (game.state !== 'playing') return;
    const p = game.player;
    const b = game.boss;
    if (b.state === 'dying') return;
    const th = bossHitRadius() + p.r - 3;
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d < th) startEnding('defeat', 'boss');
  }

  /* =========================================================
     戰鬥邏輯：手裡劍（普通 / 金黃）
     ========================================================= */
  function turnGolden(sh) {
    const cfg = getCfg();
    const sp = cfg.goldSpeed;
    const ang = Math.atan2(sh.vy, sh.vx);
    sh.vx = Math.cos(ang) * sp;
    sh.vy = Math.sin(ang) * sp;
    sh.speed = sp;
    sh.r = GOLD_R;
    sh.golden = true;
    sh.candidate = false;
    sh.spin = (Math.random() < 0.5 ? -1 : 1) * 10.5;
    sh.goldAge = 0;
    sh.goldTurnX = sh.x;
    sh.goldTurnY = sh.y;
    sh.rot = ang;

    game.gold.active = true;
    game.gold.shurikenId = sh.id;
    game.flashGold = Math.max(game.flashGold, 0.16);
    game.shake = Math.max(game.shake, 5);
    sound.goldAwaken();

    addRing(sh.x, sh.y, { r0: 10, r1: 104, life: 0.52, width: 4, rgb: RGB.goldHi, fill: 0.08 });
    addRing(sh.x, sh.y, { r0: 128, r1: 22, life: 0.4, width: 2.5, rgb: RGB.gold });
    spawnBurst(sh.x, sh.y, 28, {
      tints: ['goldHi', 'gold', 'white'], speed: [80, 330], size: [1.4, 3.4], life: [0.25, 0.6], shape: 'spark', drag: 2
    });
    for (let i = 0; i < 8; i++) {
      addParticle({
        shape: 'shard',
        x: sh.x + rand(-10, 10),
        y: sh.y + rand(-10, 10),
        vx: rand(-80, 80),
        vy: rand(-80, 80),
        life: rand(0.35, 0.65),
        size: rand(2.5, 4.5),
        tint: 'gold',
        drag: 2,
        rot: rand(0, TAU),
        vr: rand(-8, 8)
      });
    }
    showCallout('黃金手裡劍覺醒！擋在它的路徑前方，逼近時按 G 格擋', 'gold', 3600);
  }

  function resolveGoldLost(reason) {
    const cfg = getCfg();
    game.gold.active = false;
    game.gold.shurikenId = null;
    game.gold.cooldown = cfg.goldCooldownFail;
    if (reason === 'exit') {
      showCallout('黃金手裡劍飛出場外了…等待下一次機會', 'amber', 2300);
    }
  }

  function updateShurikens(dt) {
    const p = game.player;
    if (game.gold.cooldown > 0) game.gold.cooldown = Math.max(0, game.gold.cooldown - dt);

    for (let i = 0; i < game.shurikens.length; i++) {
      const sh = game.shurikens[i];
      if (!sh.alive) continue;

      sh.age += dt;

      /* 普通手裡劍飛行中隨機覺醒成金黃色（在飛行一小段後變色） */
      if (
        sh.candidate &&
        !sh.golden &&
        !game.gold.active &&
        game.shield.state === 'none' &&
        canSpawnGold() &&
        sh.traveled >= GOLD_TURN_TRAVEL &&
        Math.hypot(p.x - sh.x, p.y - sh.y) >= GOLD_MIN_DIST
      ) {
        turnGolden(sh);
      }

      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      const step = sh.speed * dt;
      sh.traveled += step;
      sh.rot += sh.spin * dt;
      if (sh.golden) sh.goldAge += dt;

      /* 飛出場外 */
      const dd = Math.hypot(sh.x - ARENA.x, sh.y - ARENA.y);
      if (dd > ARENA.r + 16) {
        sh.alive = false;
        if (sh.golden) {
          spawnBurst(ARENA.x + ((sh.x - ARENA.x) / dd) * ARENA.r, ARENA.y + ((sh.y - ARENA.y) / dd) * ARENA.r, 10, {
            tints: ['gold', 'goldHi'], speed: [40, 160], size: [1, 2.3], life: [0.2, 0.4], shape: 'spark'
          });
          if (game.gold.shurikenId === sh.id) resolveGoldLost('exit');
        } else if (sh.candidate) {
          sh.candidate = false;
          game.gold.cooldown = Math.min(game.gold.cooldown, 0.9);
        }
        continue;
      }

      /* 格擋判定：按住 G 的姿態期間內，黃金手裡劍進入 112px 範圍即格擋成功 */
      if (sh.golden && p.blockingT > 0 && Math.hypot(p.x - sh.x, p.y - sh.y) <= GOLD_BLOCK_RADIUS) {
        blockSuccess(sh);
        continue;
      }

      /* 命中玩家 */
      const rr = (sh.golden ? GOLD_R : SHURIKEN_R) + p.r - 4;
      if (Math.hypot(p.x - sh.x, p.y - sh.y) <= rr) {
        if (p.invuln <= 0) {
          hitPlayerWithShuriken(sh);
          if (game.state !== 'playing') break;
        }
      }
    }
    game.shurikens = game.shurikens.filter((s) => s.alive);
  }

  function hitPlayerWithShuriken(sh) {
    const p = game.player;
    const cfg = getCfg();
    const wasGolden = sh.golden;
    sh.alive = false;

    if (sh.candidate && !sh.golden) {
      sh.candidate = false;
      game.gold.cooldown = Math.min(game.gold.cooldown, 0.9);
    }
    if (wasGolden) {
      if (game.gold.shurikenId === sh.id) resolveGoldLost('hit');
    }

    p.marks = Math.min(5, p.marks + 1);
    game.stats.shurikenHits++;
    p.invuln = HIT_INVULN;
    p.hitFlash = 1;
    p.blockingT = 0;
    p.blockLock = 0;

    game.shake = Math.max(game.shake, 12);
    game.flashRed = Math.max(game.flashRed, 0.42);
    game.flashWhite = Math.max(game.flashWhite, 0.06);
    sound.hurt();

    spawnBurst(sh.x, sh.y, 24, {
      tints: wasGolden ? ['gold', 'goldHi', 'white'] : ['crimson', 'white', 'red'],
      speed: [100, 420], size: [1.5, 3.6], life: [0.22, 0.55], shape: 'spark', drag: 2
    });
    addRing(p.x, p.y, {
      r0: 14, r1: 74, life: 0.35, width: 4, rgb: wasGolden ? RGB.gold : RGB.crimson, fill: 0.1
    });
    addFloatText(wasGolden ? '黃金手裡劍命中！ -1 印記' : '手裡劍命中！ -1 印記', p.x, p.y - 58, '#ff9f96', 15);

    const pip = markPipEls[p.marks - 1];
    if (pip) {
      pip.classList.remove('pop');
      void pip.offsetWidth;
      pip.classList.add('pop');
    }

    if (p.marks >= 5) {
      /* 第五次命中：死亡（集氣必然中斷） */
      if (p.charging) {
        p.charging = false;
        p.charge = 0;
        p.chargeStep = 0;
      }
      startEnding('defeat', 'shuriken');
      return;
    }

    showCallout(
      wasGolden
        ? `沒擋到黃金手裡劍！印記 ${p.marks}/5 — 等待下一次機會`
        : `手裡劍命中！印記 ${p.marks}/5${p.marks >= 4 ? ' — 再中一次即死！' : ''}`,
      'red',
      1900
    );
  }

  function blockSuccess(sh) {
    const p = game.player;
    const s = game.shield;
    const cfg = getCfg();
    sh.alive = false;
    const sx = sh.x;
    const sy = sh.y;

    game.gold.active = false;
    game.gold.shurikenId = null;
    game.gold.cooldown = cfg.goldCooldownAfterBlock;
    game.stats.blocks++;

    p.blockingT = 0;
    p.blockLock = 0.18;
    p.facing = Math.atan2(sy - p.y, sx - p.x);

    /* 盾牌掉落在玩家與手裡劍之間（避開 BOSS 危險圈與場外） */
    const ax = sx - p.x;
    const ay = sy - p.y;
    const al = Math.hypot(ax, ay) || 1;
    const spos = findDropPos(p.x, p.y, ax / al, ay / al, 52);
    s.state = 'ground';
    s.x = spos[0];
    s.y = spos[1];
    s.vx = 0;
    s.vy = 0;
    s.rot = 0;
    s.dropT = 0;
    s.age = 0;
    s.bob = 0;
    s.flightAge = 0;

    game.hitstop = Math.max(game.hitstop, 0.075);
    game.shake = Math.max(game.shake, 9);
    game.flashGold = Math.max(game.flashGold, 0.26);
    sound.blockSuccess();

    addRing(p.x, p.y, { r0: GOLD_BLOCK_RADIUS - 4, r1: GOLD_BLOCK_RADIUS + 28, life: 0.45, width: 5, rgb: RGB.goldHi, fill: 0.05 });
    addRing(sx, sy, { r0: 12, r1: 84, life: 0.4, width: 4, rgb: RGB.gold });
    spawnBurst(sx, sy, 34, {
      tints: ['gold', 'goldHi', 'white'], speed: [120, 460], size: [1.5, 3.8], life: [0.25, 0.65], shape: 'spark', drag: 2.2
    });
    spawnBurst(sx, sy, 10, { tint: 'white', speed: [40, 160], size: [1.5, 3], life: [0.3, 0.7], shape: 'dot', drag: 1.6 });
    addFloatText('格擋成功！', p.x, p.y - 62, '#fff0b8', 19, { life: 1.1 });
    addFloatText('盾牌掉落', s.x, s.y - 38, '#ffe7a6', 14, { life: 1.1 });
    showCallout('格擋成功！深淵壁壘已掉落 — 走過去撿起盾牌', 'gold', 3200);
  }

  function findDropPos(px, py, dx, dy, dist) {
    const b = game.boss;
    const p = game.player;
    const cfg = getCfg();
    const minBossSep = bossHitRadius() + p.r + SHIELD_R + 26;
    const dirs = [
      [dx, dy],
      [dx * 0.707 - dy * 0.707, dy * 0.707 + dx * 0.707],
      [dx * 0.707 + dy * 0.707, dy * 0.707 - dx * 0.707],
      [-dx, -dy]
    ];
    for (let i = 0; i < dirs.length; i++) {
      let ux = dirs[i][0];
      let uy = dirs[i][1];
      const l = Math.hypot(ux, uy) || 1;
      ux /= l;
      uy /= l;
      let x = px + ux * dist;
      let y = py + uy * dist;
      [x, y] = clampToArena(x, y, ARENA.r - 28);
      if (Math.hypot(x - b.x, y - b.y) >= minBossSep && Math.hypot(x - p.x, y - p.y) >= 36) {
        return [x, y];
      }
    }
    let x = px + dx * 42;
    let y = py + dy * 42;
    [x, y] = clampToArena(x, y, ARENA.r - 28);
    return [x, y];
  }

  /* =========================================================
     戰鬥邏輯：深淵壁壘（盾牌）
     ========================================================= */
  function pickUpShield() {
    const s = game.shield;
    const p = game.player;
    s.state = 'carried';
    s.x = p.x;
    s.y = p.y;
    s.dropT = 0;
    s.age = 0;
    sound.pickup();
    game.flashGold = Math.max(game.flashGold, 0.1);
    game.shake = Math.max(game.shake, 4);
    addRing(p.x, p.y, { r0: 12, r1: 58, life: 0.35, width: 3, rgb: RGB.gold, fill: 0.1 });
    spawnBurst(p.x, p.y - 4, 16, {
      tints: ['gold', 'goldHi', 'white'], speed: [50, 220], size: [1.2, 3], life: [0.25, 0.5], shape: 'spark', drag: 2
    });
    addFloatText('深淵壁壘入手！', p.x, p.y - 62, '#ffe7a6', 17);
    showCallout('已撿起盾牌！按住 Q 集氣 1.2 秒，集滿瞬間自動朝游標射出（集氣時不能移動）', 'gold', 3600);
  }

  function landShieldAt(x, y, cause) {
    const s = game.shield;
    s.state = 'ground';
    s.x = x;
    s.y = y;
    s.vx = 0;
    s.vy = 0;
    s.dropT = 0;
    s.age = 0;
    s.flightAge = 0;
    s.rot = 0;
    s.bob = 0;
    sound.shieldLand();
    game.shake = Math.max(game.shake, 5);
    game.flashGold = Math.max(game.flashGold, 0.08);
    addRing(x, y, { r0: 8, r1: 56, life: 0.38, width: 3, rgb: RGB.gold, fill: 0.08 });
    spawnBurst(x, y, 16, { tints: ['gold', 'goldHi'], speed: [50, 220], size: [1.2, 3], life: [0.22, 0.5], shape: 'spark', drag: 2 });
    addFloatText(cause === 'wall' ? '盾牌撞牆落地！' : '盾牌掉落！', x, y - 40, '#ffe7a6', 15);
    if (cause === 'wall') {
      showCallout(
        game.stats.hits > 0 ? '盾牌撞牆落地了！走過去撿回來，再射最後一擊' : '盾牌撞牆落地了！走過去撿回來再射',
        'amber',
        3000
      );
    }
  }

  function bigBossHitFx(hx, hy, final) {
    const b = game.boss;
    game.shake = Math.max(game.shake, final ? 26 : 22);
    addRing(hx, hy, { r0: 20, r1: final ? 360 : 260, life: 0.62, width: final ? 8 : 6, rgb: RGB.goldHi, fill: 0.16 });
    addRing(hx, hy, { r0: 8, r1: final ? 230 : 170, life: 0.48, width: 4, rgb: RGB.white });
    addRing(b.x, b.y, { r0: 30, r1: final ? 260 : 200, life: 0.55, width: 4, rgb: RGB.crimson, fill: 0.08 });
    addRing(b.x, b.y, { r0: 60, r1: final ? 420 : 320, life: 0.8, width: 2.5, rgb: RGB.gold });
    spawnBurst(hx, hy, final ? 88 : 64, {
      tints: ['goldHi', 'gold', 'white'], speed: [140, final ? 820 : 620], size: [1.6, 4.6], life: [0.35, 1.0], shape: 'spark', drag: 1.8
    });
    spawnBurst(b.x, b.y, final ? 46 : 32, {
      tints: ['gold', 'goldHi', 'white'], speed: [80, final ? 420 : 320], size: [1.4, 3.4], life: [0.35, 0.85], shape: 'shard', drag: 1.2, spin: 12
    });
    spawnBurst(b.x, b.y, final ? 22 : 14, {
      tint: 'crimson', speed: [50, 220], size: [2, 4.2], life: [0.3, 0.6], shape: 'dot', drag: 1.5
    });
    if (final) {
      spawnBurst(b.x, b.y, 42, {
        tints: ['goldHi', 'white'], speed: [60, 520], size: [1.4, 4], life: [0.5, 1.3], shape: 'spark', drag: 1.0
      });
    }
  }

  function clearFieldForBossHit() {
    for (let i = 0; i < game.shurikens.length; i++) game.shurikens[i].alive = false;
    game.shurikens = [];
    game.spearWarns = [];
    game.lances = [];
    game.gold.active = false;
    game.gold.shurikenId = null;
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      if (g.state !== 'idle') {
        g.state = 'recover';
        g.stateT = 0.75;
      }
      g.hitDone = false;
    }
  }

  function handleShieldBossHit(dirx, diry) {
    const b = game.boss;
    const s = game.shield;
    const cfgBefore = getCfg();
    const geomR = bossHitRadius() + 4;
    let hitX = b.x - dirx * geomR;
    let hitY = b.y - diry * geomR;

    b.hp = Math.max(0, b.hp - 1);
    game.stats.hits++;
    const final = b.hp <= 0;

    clearFieldForBossHit();

    if (final) {
      s.state = 'none';
      s.x = hitX;
      s.y = hitY;
      s.vx = 0;
      s.vy = 0;
      s.flightAge = 0;
      b.hp = 0;
      bigBossHitFx(hitX, hitY, true);
      addFloatText('深淵壁壘擊碎！', b.x, b.y - 86, '#fff2c0', 22, { vy: -24, life: 1.6 });
      addFloatText('盾牌碎裂 — 討伐完成', b.x, b.y - 58, '#ffe7a6', 15, { vy: -18, life: 1.6 });
      startEnding('victory', null);
      return;
    }

    /* 第一擊：BOSS 原地失衡 2.6 秒（參考影片），盾牌掉在命中點附近 */
    let nbx = b.x + dirx * BOSS_HIT_KNOCK;
    let nby = b.y + diry * BOSS_HIT_KNOCK;
    [nbx, nby] = clampPoint(nbx, nby, BOSS_MAX_CENTER_R, ARENA.x, ARENA.y);
    b.x = nbx;
    b.y = nby;
    const minSep = BOSS_R + SHIELD_R + 46;
    let sep = Math.hypot(hitX - b.x, hitY - b.y);
    if (sep < minSep) {
      hitX = b.x - dirx * minSep;
      hitY = b.y - diry * minSep;
      [hitX, hitY] = clampToArena(hitX, hitY, ARENA.r - SHIELD_R - 16);
    }

    b.hitFlash = 1;
    b.phase = 2;
    b.state = 'stagger';
    b.stateT = BOSS_STAGGER_TIME;
    b.attackCd = 0.95;
    b.volleysSinceSpin = 0;
    b.nextPattern = (b.nextPattern + 1) % PATTERNS.length;
    b.spinEmitT = 0;

    s.state = 'ground';
    s.x = hitX;
    s.y = hitY;
    s.vx = 0;
    s.vy = 0;
    s.rot = 0;
    s.dropT = 0;
    s.age = 0;
    s.flightAge = 0;
    s.bob = 0;

    game.gold.cooldown = cfgBefore.goldCooldownAfterBlock;
    game.spearTimer = 1.9;
    game.lastSpearSide = null;

    game.hitstop = Math.max(game.hitstop, 0.13);
    game.flashGold = Math.max(game.flashGold, 0.44);
    game.flashWhite = Math.max(game.flashWhite, 0.14);
    sound.bossHit();
    setTimeout(() => sound.phaseRoar(), 140);
    bigBossHitFx(hitX, hitY, false);

    addFloatText('盾擊命中！', b.x, b.y - 86, '#fff0bc', 20, { vy: -26, life: 1.4 });
    addFloatText(`BOSS 原地失衡 ${BOSS_STAGGER_TIME.toFixed(1)} 秒`, b.x, b.y - 58, '#ffe7a6', 15, { vy: -18, life: 1.5 });
    addFloatText('盾牌掉落 — 撿回再射！', hitX, hitY - 40, '#ffe7a6', 14, { vy: -24, life: 1.4 });
    showCallout(
      `盾擊命中！BOSS 原地失衡 ${BOSS_STAGGER_TIME.toFixed(1)} 秒 — 盾牌掉在命中點，撿回再射最後一擊`,
      'gold',
      4200
    );
  }

  function updateShield(dt) {
    const s = game.shield;
    const p = game.player;
    const b = game.boss;
    if (s.state === 'none') return;
    s.age += dt;
    s.bob += dt;

    if (s.state === 'ground') {
      if (s.dropT < 1) s.dropT += dt;
      /* 走過去自動撿起；暈眩中或正在集氣（不可能）不撿 */
      if (p.stun <= 0 && !p.charging && Math.hypot(p.x - s.x, p.y - s.y) <= 35) {
        pickUpShield();
      }
      return;
    }

    if (s.state === 'carried') {
      s.x = p.x;
      s.y = p.y;
      return;
    }

    /* ---- 飛行中 ---- */
    s.prevX = s.x;
    s.prevY = s.y;
    s.rot += dt * 22;
    s.flightAge += dt;
    const nx = s.x + s.vx * dt;
    const ny = s.y + s.vy * dt;
    const dirx = s.vx / SHIELD_SPEED;
    const diry = s.vy / SHIELD_SPEED;

    /* 命中 BOSS 判定（線段 vs 圓） */
    if (b.state !== 'dying' && b.hp > 0) {
      const hitR = bossHitRadius() + SHIELD_R - 4;
      const cp = closestOnSegment(b.x, b.y, s.x, s.y, nx, ny);
      if (cp.d <= hitR) {
        s.x = lerp(s.x, nx, cp.t);
        s.y = lerp(s.y, ny, cp.t);
        handleShieldBossHit(dirx, diry);
        return;
      }
    }

    s.x = nx;
    s.y = ny;

    /* 金色拖尾 */
    if (Math.random() < dt * 64 && game.particles.length < 560) {
      addParticle({
        shape: 'dot',
        x: s.x + rand(-5, 5),
        y: s.y + rand(-5, 5),
        vx: rand(-24, 24) - dirx * 34,
        vy: rand(-24, 24) - diry * 34,
        life: rand(0.22, 0.45),
        size: rand(1.6, 3.4),
        tint: Math.random() < 0.5 ? 'goldHi' : 'gold',
        drag: 1.6
      });
    }

    /* 撞牆落地 */
    const dd = Math.hypot(s.x - ARENA.x, s.y - ARENA.y);
    if (dd >= ARENA.r - SHIELD_R - 3 || s.flightAge > 3.2) {
      const [lx, ly] = clampToArena(s.x, s.y, ARENA.r - SHIELD_R - 14);
      s.x = lx;
      s.y = ly;
      landShieldAt(lx, ly, 'wall');
    }
  }

  /* =========================================================
     結束（勝利 / 失敗）
     ========================================================= */
  function startEnding(kind, cause) {
    if (game.state !== 'playing') return;
    game.state = 'ending';
    game.endingKind = kind;
    game.ending = { kind, cause: cause || null, t: 0, dur: kind === 'victory' ? 2.35 : 1.6 };
    const p = game.player;
    const wasCharging = p.charging;

    walking = false;
    p.charging = false;
    p.charge = 0;
    p.chargeStep = 0;
    p.blockingT = 0;
    p.blockLock = 0;
    p.dashT = 0;
    setPlayCursor(false);

    if (kind === 'victory') {
      const b = game.boss;
      clearFieldForBossHit();
      b.state = 'dying';
      b.stateT = 2.35;
      b.attackCd = 999;
      b.hitFlash = 1;
      game.shield.state = 'none';
      game.shield.vx = 0;
      game.shield.vy = 0;
      game.gold.active = false;
      game.gold.shurikenId = null;
      game.shake = Math.max(game.shake, 26);
      game.flashGold = Math.max(game.flashGold, 0.55);
      game.flashWhite = Math.max(game.flashWhite, 0.3);
      game.hitstop = 0;
      clearCallout();
      sound.victory();
      return;
    }

    /* 失敗 */
    p.dead = true;
    p.deadT = 0;
    if (wasCharging) game.stats.interrupts++;
    clearCallout();
    if (cause === 'boss') {
      game.shake = Math.max(game.shake, 26);
      game.flashRed = Math.max(game.flashRed, 0.6);
      game.flashWhite = Math.max(game.flashWhite, 0.16);
      addRing(p.x, p.y, { r0: 16, r1: 180, life: 0.6, width: 6, rgb: RGB.crimson, fill: 0.12 });
      addRing(p.x, p.y, { r0: 8, r1: 110, life: 0.4, width: 3.5, rgb: RGB.white });
      spawnBurst(p.x, p.y, 46, {
        tints: ['crimson', 'red', 'white'], speed: [120, 520], size: [1.6, 4.2], life: [0.3, 0.8], shape: 'spark', drag: 1.8
      });
      addFloatText('碰到 BOSS！', p.x, p.y - 62, '#ff9b8e', 20, { life: 1.4 });
      sound.death();
    } else {
      addRing(p.x, p.y, { r0: 20, r1: 200, life: 0.65, width: 6, rgb: RGB.crimson, fill: 0.14 });
      addRing(p.x, p.y, { r0: 90, r1: 12, life: 0.45, width: 3, rgb: RGB.white });
      spawnBurst(p.x, p.y, 38, {
        tints: ['crimson', 'red', 'white'], speed: [100, 460], size: [1.5, 4], life: [0.3, 0.8], shape: 'spark', drag: 1.7
      });
      addFloatText('第五印記・死亡', p.x, p.y - 62, '#ff9b8e', 20, { life: 1.5 });
      sound.death();
    }
    game.shake = Math.max(game.shake, 24);
  }

  function updateEnding(dtReal) {
    const e = game.ending;
    if (!e) return;
    e.t += dtReal;
    const p = game.player;
    const b = game.boss;
    const sdt = dtReal * 0.55;

    if (e.kind === 'victory') {
      b.stateT = Math.max(0, b.stateT - dtReal);
      if (Math.random() < dtReal * 30) {
        addParticle({
          shape: 'dot',
          x: b.x + rand(-62, 62),
          y: b.y + rand(-62, 62),
          vx: rand(-40, 40),
          vy: rand(-130, -20),
          life: rand(0.5, 1.2),
          size: rand(1.5, 4.5),
          tint: Math.random() < 0.5 ? 'goldHi' : 'gold',
          drag: 0.8
        });
      }
      if (Math.random() < dtReal * 14) {
        addParticle({
          shape: 'spark',
          x: b.x + rand(-80, 80),
          y: b.y + rand(-70, 70),
          vx: rand(-160, 160),
          vy: rand(-220, -40),
          life: rand(0.4, 0.9),
          size: rand(1.2, 2.8),
          tint: Math.random() < 0.5 ? 'goldHi' : 'white',
          drag: 1.0
        });
      }
    } else {
      p.deadT += dtReal;
    }

    updateEffects(sdt);
    updateAmbient(sdt, 0.8);

    if (e.t >= e.dur) {
      const kind = e.kind;
      const cause = e.cause;
      game.ending = null;
      finalizeResult(kind, cause);
    }
  }

  function updateOver(dt) {
    if (game.boss && game.boss.state === 'dying') game.boss.stateT = 0;
    updateEffects(dt * 0.8);
    updateAmbient(dt * 0.55, 0.65);
  }

  function updateMenu(dt) {
    const b = game.boss;
    b.angle += 0.34 * dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 2.8);
    /* 選單待機時，玩家與守衛都靜止；只保留環境、法陣光暈與 BOSS 緩慢轉動 */
    game.player.dashCd = 0;
    updateEffects(dt);
    updateAmbient(dt * 0.85, 0.9);
  }

  /* =========================================================
     主更新入口
     ========================================================= */
  function updatePlaying(dt) {
    game.elapsed += dt;
    updatePlayer(dt);
    if (game.state !== 'playing') {
      updateEffects(dt);
      updateAmbient(dt, 1);
      return;
    }
    updateBoss(dt);
    updateGuards(dt);
    updateSpears(dt);
    updateShield(dt);
    if (game.state === 'playing') updateShurikens(dt);
    if (game.state === 'playing') checkBossContact();
    updateEffects(dt);
    updateAmbient(dt, 1);
  }

  /* =========================================================================
     渲染：共用工具
     ========================================================================= */
  const FONT_UI = '"Microsoft JhengHei", "Noto Sans TC", "PingFang TC", "Heiti TC", sans-serif';
  const FONT_SERIF = '"Noto Serif TC", "Source Han Serif TC", "PMingLiU", "MingLiU", Georgia, serif';
  const FONT_MONO = '"Consolas", "Cascadia Mono", "Courier New", monospace';
  const TINT_RGB = {};
  for (const k in ART.TINTS) TINT_RGB[k] = ART.TINTS[k].join(',');

  const PROMPT_TONES = {
    gold: { bg: 'rgba(17,12,9,0.92)', line: 'rgba(243,202,122,0.85)', text: '#fff0c9', key: '#ffe4a3', keyLine: 'rgba(243,202,122,0.72)' },
    teal: { bg: 'rgba(8,16,19,0.92)', line: 'rgba(125,222,232,0.8)', text: '#e4fbfd', key: '#c4f5fa', keyLine: 'rgba(125,222,232,0.65)' },
    amber: { bg: 'rgba(20,12,8,0.92)', line: 'rgba(246,174,90,0.85)', text: '#ffe3bb', key: '#ffd79b', keyLine: 'rgba(246,174,90,0.7)' },
    red: { bg: 'rgba(21,8,10,0.93)', line: 'rgba(242,104,108,0.85)', text: '#ffe1dc', key: '#ffc2ba', keyLine: 'rgba(242,104,108,0.7)' },
    muted: { bg: 'rgba(12,10,12,0.88)', line: 'rgba(170,150,124,0.5)', text: '#d2c3ab', key: '#d2c3ab', keyLine: 'rgba(170,150,124,0.4)' }
  };

  function starPath(g, x, y, outer, inner, rot, points) {
    points = points || 4;
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (rot || 0) + (i * PI) / points;
      const rr = i % 2 === 0 ? outer : inner;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  function roundRectPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.arcTo(x + w, y, x + w, y + rr, rr);
    g.lineTo(x + w, y + h - rr);
    g.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    g.lineTo(x + rr, y + h);
    g.arcTo(x, y + h, x, y + h - rr, rr);
    g.lineTo(x, y + rr);
    g.arcTo(x, y, x + rr, y, rr);
    g.closePath();
  }

  function drawWorldLabel(text, x, y, color, size, alpha, weight) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.font = `${weight || 700} ${size || 12}px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, (size || 12) * 0.3);
    ctx.strokeStyle = 'rgba(5,4,7,0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color || '#f0e2ca';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawKeyPrompt(text, x, y, opts) {
    opts = opts || {};
    const tone = PROMPT_TONES[opts.tone || 'gold'] || PROMPT_TONES.gold;
    const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
    if (alpha <= 0.01) return;
    const key = opts.key || '';
    const small = !!opts.small;
    const fs = small ? 11.5 : 12.5;
    const h = small ? 24 : 28;
    const padX = small ? 9 : 11;
    ctx.save();
    let keyW = 0;
    if (key) {
      ctx.font = `700 ${small ? 10 : 11}px ${FONT_MONO}`;
      keyW = Math.max(20, ctx.measureText(key).width + 12);
    }
    ctx.font = `700 ${fs}px ${FONT_UI}`;
    const tw = ctx.measureText(text).width;
    const gap = key ? 7 : 0;
    const w = padX * 2 + keyW + gap + tw;
    const bx = clamp(x - w / 2, 10, W - w - 10);
    const by = y - h / 2;
    ctx.globalAlpha = alpha;

    if (opts.pointer !== false) {
      ctx.fillStyle = 'rgba(12,9,11,0.92)';
      ctx.strokeStyle = tone.line;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 6, by + h - 0.8);
      ctx.lineTo(x, by + h + 7);
      ctx.lineTo(x + 6, by + h - 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    roundRectPath(ctx, bx, by, w, h, 4);
    ctx.fillStyle = tone.bg;
    ctx.fill();
    ctx.strokeStyle = tone.line;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    roundRectPath(ctx, bx + 1.5, by + 1.5, w - 3, h * 0.42, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fill();

    let tx = bx + padX;
    if (key) {
      const kh = small ? 17 : 20;
      roundRectPath(ctx, tx, by + (h - kh) / 2, keyW, kh, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fill();
      ctx.strokeStyle = tone.keyLine;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = tone.key;
      ctx.font = `700 ${small ? 10 : 11}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, tx + keyW / 2, by + h / 2 + 0.5);
      tx += keyW + gap;
    }
    ctx.fillStyle = tone.text;
    ctx.font = `700 ${fs}px ${FONT_UI}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx, by + h / 2 + 0.5);
    ctx.restore();
  }

  /* =========================================================================
     粒子 / 光環 / 浮動文字
     ========================================================================= */
  function drawParticles(under, t) {
    const arr = game.particles;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (!!p.under !== !!under) continue;
      const k = clamp01(p.life / p.maxLife);

      if (p.shape === 'dust') {
        const spr = smoke[p.sprite] || smoke.warm;
        const fade = clamp01((1 - k) * 7) * Math.pow(k, 0.62);
        const sz = p.size * 2.65;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = clamp01((p.alpha || 0.12) * fade);
        ctx.drawImage(spr, p.x - sz / 2, p.y - sz / 2, sz, sz);
        continue;
      }

      const tint = TINT_RGB[p.tint] || TINT_RGB.gold;
      if (p.shape === 'spark') {
        const tx = p.x - p.vx * 0.036;
        const ty = p.y - p.vy * 0.036;
        const a = Math.pow(k, 0.7);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp01(p.glow === undefined ? 1 : p.glow) * a;
        ctx.strokeStyle = `rgba(${tint},0.9)`;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        const gs = Math.max(5, p.size * 4.4);
        ctx.globalAlpha = a * 0.7;
        ctx.drawImage(glow[p.tint] || glow.gold, p.x - gs / 2, p.y - gs / 2, gs, gs);
      } else if (p.shape === 'shard') {
        const a = Math.pow(k, 0.8);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = `rgba(${tint},0.95)`;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.7);
        ctx.lineTo(p.size, 0);
        ctx.lineTo(0, p.size * 1.7);
        ctx.lineTo(-p.size, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.shape === 'ember') {
        const tw = 0.68 + 0.32 * Math.sin((p.maxLife - p.life) * 7.5 + (p.sway || 0));
        const a = k * tw;
        const gs = Math.max(6, p.size * 6);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.8;
        ctx.drawImage(glow[p.tint] || glow.amber, p.x - gs / 2, p.y - gs / 2, gs, gs);
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = `rgba(${tint},0.9)`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.7, p.size * 0.42), 0, TAU);
        ctx.fill();
      } else {
        /* dot */
        const a = Math.pow(k, 0.72);
        const gs = Math.max(6, p.size * 7);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.85;
        ctx.drawImage(glow[p.tint] || glow.gold, p.x - gs / 2, p.y - gs / 2, gs, gs);
        ctx.globalAlpha = a;
        ctx.fillStyle = `rgba(${tint},0.9)`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.7, p.size * 0.52), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawRings(t) {
    ctx.save();
    for (let i = 0; i < game.rings.length; i++) {
      const r = game.rings[i];
      if (r.delay > 0) continue;
      const prog = clamp01(1 - r.life / r.maxLife);
      const e = smoothOut(prog);
      const rr = Math.max(1, lerp(r.r0, r.r1, e));
      const a = Math.pow(clamp01(r.life / r.maxLife), 0.8);
      ctx.globalCompositeOperation = 'lighter';
      if (r.fill > 0) {
        ctx.fillStyle = `rgba(${r.rgb},${(r.fill * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rr, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(${r.rgb},${(0.86 * a).toFixed(3)})`;
      ctx.lineWidth = r.width * (0.38 + 0.62 * (1 - prog));
      if (r.dash) {
        ctx.setLineDash(r.dash);
        ctx.lineDashOffset = t * 30;
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(r.x, r.y, rr, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTexts(t) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < game.texts.length; i++) {
      const tx = game.texts[i];
      if (tx.delay > 0) continue;
      const k = clamp01(tx.life / tx.maxLife);
      const a = k < 0.28 ? k / 0.28 : 1;
      const pop = k > 0.82 ? 1 + (k - 0.82) * 1.4 : 1;
      ctx.globalAlpha = a;
      ctx.font = `${tx.weight} ${(tx.size * pop).toFixed(1)}px ${tx.font === 'serif' ? FONT_SERIF : FONT_UI}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3.2, tx.size * 0.28);
      ctx.strokeStyle = 'rgba(6,4,8,0.9)';
      ctx.strokeText(tx.text, tx.x, tx.y);
      ctx.fillStyle = tx.color;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
    ctx.restore();
  }

  /* =========================================================================
     地面動態光：火盆火焰、法陣脈動
     ========================================================================= */
  function drawDynamicFloor(t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.15);
    const phase2 = game.boss && game.boss.phase === 2 && game.state !== 'menu';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    /* 法陣中心緩慢呼吸光 */
    ctx.globalAlpha = 0.028 + 0.016 * pulse;
    ctx.drawImage(glow.gold, ARENA.x - 320, ARENA.y - 320, 640, 640);
    if (phase2) {
      ctx.globalAlpha = 0.038 + 0.022 * (0.5 + 0.5 * Math.sin(t * 2.9));
      ctx.drawImage(glow.crimson, ARENA.x - 330, ARENA.y - 330, 660, 660);
    }

    /* 四角火盆火焰 */
    for (let i = 0; i < BRAZIERS.length; i++) {
      const b = BRAZIERS[i];
      const s = b.seed;
      const fl = 0.72 + 0.18 * Math.sin(t * 8.7 + s * 3.1) + 0.07 * Math.sin(t * 17 + s);
      const fx = Math.sin(t * 9.2 + s * 2.3) * 2.2;
      ctx.globalAlpha = clamp01(0.42 * fl);
      ctx.drawImage(glow.amber, b.x - 88, b.y - 88, 176, 176);
      ctx.globalAlpha = clamp01(0.74 * fl);
      ctx.drawImage(glow.amber, b.x - 23 + fx, b.y - 30 - fl * 6, 46, 46);
      ctx.globalAlpha = clamp01(0.8 * fl);
      ctx.drawImage(glow.goldHi, b.x - 11 + fx * 0.6, b.y - 20 - fl * 4, 22, 22);
      ctx.globalAlpha = 0.86;
      ctx.drawImage(glow.white, b.x - 5 + fx * 0.3, b.y - 12, 10, 10);
    }
    ctx.restore();
  }

  /* =========================================================================
     地面預警：BOSS 危險圈 / 投擲預告 / 守衛戳刺 / 黃金路徑 / 長槍
     ========================================================================= */
  function drawBossDanger(t) {
    const b = game.boss;
    if (b.state === 'dying') return;
    const p = game.player;
    const R = (b.state === 'spin' ? BOSS_R_SPIN : BOSS_R) + p.r;
    const col = b.phase === 2 ? '255,114,90' : '235,86,106';
    const baseA = b.state === 'spin' ? 0.86 : 0.4 + 0.12 * Math.sin(t * 4.2);

    ctx.save();
    ctx.translate(b.x, b.y);
    /* 圈內淡紅 */
    const fill = ctx.createRadialGradient(0, 0, R - 12, 0, 0, R + 4);
    fill.addColorStop(0, 'rgba(188,28,46,0)');
    fill.addColorStop(0.62, `rgba(188,28,46,${b.state === 'spin' ? 0.17 : 0.055})`);
    fill.addColorStop(1, 'rgba(188,28,46,0)');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, R + 4, 0, TAU);
    ctx.fill();

    /* 主要危險圈 */
    ctx.strokeStyle = `rgba(${col},${baseA})`;
    ctx.lineWidth = b.state === 'spin' ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();

    /* 外側虛線軌道 */
    ctx.save();
    ctx.rotate(t * (b.state === 'spin' ? 4.6 : 0.32));
    ctx.setLineDash([10, 12]);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = `rgba(${col},${(baseA * 0.58).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, R + 7, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.setLineDash([]);

    /* 內側細圈 */
    ctx.strokeStyle = `rgba(${col},${(baseA * 0.3).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, R - 5, 0, TAU);
    ctx.stroke();

    /* 旋刃蓄力：即將擴張到的危險圈 */
    if (b.state === 'spinTele') {
      const cfg = getCfg();
      const pr = 1 - clamp01(b.stateT / cfg.teleSpin);
      const warnR = BOSS_R_SPIN + p.r + 2;
      ctx.fillStyle = `rgba(208,36,50,${(0.06 + 0.14 * pr).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, warnR, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,196,138,${(0.56 + 0.34 * pr).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = t * 46;
      ctx.beginPath();
      ctx.arc(0, 0, warnR, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      const rr = warnR + 36 * pr;
      ctx.strokeStyle = `rgba(255,112,96,${(0.55 * (1 - pr)).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TAU);
      ctx.stroke();

      /* 向外箭頭 */
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8 + 0.2;
        const r1 = warnR + 16 + 10 * pr;
        ctx.save();
        ctx.translate(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.rotate(a);
        ctx.fillStyle = `rgba(255,190,132,${(0.45 + 0.35 * pr).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(16, 0);
        ctx.lineTo(0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawThrowAim(t) {
    const b = game.boss;
    if (b.state !== 'throwTele') return;
    const cfg = getCfg();
    const p = game.player;
    const pr = 1 - clamp01(b.stateT / cfg.teleThrow);
    const pattern = PATTERNS[b.nextPattern % PATTERNS.length];
    const aim = Math.atan2(p.y - b.y, p.x - b.x);
    const angles = getVolleyAngles(pattern, aim, cfg, true);
    const start = bossHitRadius() + 10;
    const end = start + 165 + 52 * pr;
    const pulse = 0.86 + 0.14 * Math.sin(t * 19);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const x1 = b.x + ca * start;
      const y1 = b.y + sa * start;
      const x2 = b.x + ca * end;
      const y2 = b.y + sa * end;
      const gr = ctx.createLinearGradient(x1, y1, x2, y2);
      gr.addColorStop(0, `rgba(255,100,112,${(0.06 + 0.2 * pr).toFixed(3)})`);
      gr.addColorStop(0.72, `rgba(255,132,132,${((0.34 + 0.38 * pr) * pulse).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,156,140,0)');
      ctx.strokeStyle = gr;
      ctx.lineWidth = 1.8 + 0.8 * pr;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      /* 箭頭 */
      ctx.strokeStyle = `rgba(255,184,164,${(0.35 + 0.4 * pr).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x2 - ca * 12 + sa * 6, y2 - sa * 12 - ca * 6);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 - ca * 12 - sa * 6, y2 - sa * 12 + ca * 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGuardLane(g, t) {
    const len = GUARD_REACH + 12;
    const half = GUARD_LANE_HALF;
    const state = g.state;
    let prog = 1;
    let hitAlpha = 1;
    let fade = 1;
    if (state === 'windup') prog = 1 - clamp01(g.stateT / g.stateMax);
    else if (state === 'thrust') hitAlpha = clamp01(g.stateT / GUARD_THRUST_TIME);
    else {
      /* recover 開頭淡出 */
      fade = clamp01((g.stateT - (GUARD_RECOVER - 0.28)) / 0.28);
      if (fade <= 0.01) return;
      hitAlpha = fade;
    }

    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);

    const gr = ctx.createLinearGradient(0, 0, len, 0);
    if (state === 'windup') {
      gr.addColorStop(0, `rgba(244,172,84,${(0.05 + 0.09 * prog).toFixed(3)})`);
      gr.addColorStop(0.7, `rgba(242,112,76,${(0.08 + 0.15 * prog).toFixed(3)})`);
      gr.addColorStop(1, `rgba(248,86,86,${(0.15 + 0.2 * prog).toFixed(3)})`);
    } else {
      gr.addColorStop(0, `rgba(255,224,168,${(0.34 * hitAlpha).toFixed(3)})`);
      gr.addColorStop(0.7, `rgba(255,150,100,${(0.26 * hitAlpha).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,110,95,0)');
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, -half, len, half * 2);

    /* 邊界線 */
    ctx.strokeStyle = `rgba(247,194,118,${(state === 'windup' ? 0.3 + 0.48 * prog : 0.82 * hitAlpha).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(len, -half);
    ctx.moveTo(0, half);
    ctx.lineTo(len, half);
    ctx.stroke();

    /* 中心虛線 */
    ctx.setLineDash([10, 12]);
    ctx.lineDashOffset = -t * 80;
    ctx.strokeStyle = `rgba(255,232,186,${(state === 'windup' ? 0.2 + 0.34 * prog : 0.3 * hitAlpha).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(len - 6, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    if (state === 'windup') {
      const spacing = 44;
      const off = (t * 150) % spacing;
      ctx.strokeStyle = `rgba(255,220,160,${(0.25 + 0.45 * prog).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'miter';
      for (let x = 24 + off; x < len - 8; x += spacing) {
        ctx.beginPath();
        ctx.moveTo(x - 9, -14);
        ctx.lineTo(x + 4, 0);
        ctx.lineTo(x - 9, 14);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,178,112,${(0.25 + 0.4 * prog).toFixed(3)})`;
      ctx.fillRect(len - 6, -half, 3, half * 2);
    } else {
      /* 突刺瞬間：中央亮流 */
      ctx.fillStyle = `rgba(255,247,224,${(0.22 * hitAlpha).toFixed(3)})`;
      ctx.fillRect(22, -10, len - 22, 20);
      ctx.fillStyle = `rgba(255,232,178,${(0.15 * hitAlpha).toFixed(3)})`;
      ctx.fillRect(22, -half * 0.6, len - 22, half * 1.2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp01(0.52 * hitAlpha);
      ctx.drawImage(glow.amber, len - 54, -54, 108, 108);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  function drawGuardTelegraphs(t) {
    const p = game.player;
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      if (g.state === 'idle') {
        if (game.state === 'playing' || game.state === 'ending') {
          const d = Math.hypot(p.x - g.x, p.y - g.y);
          if (d < 232 && !p.dead) {
            const a = (clamp01(1 - (d - GUARD_DETECT) / 94) * 0.24 + 0.035) * (p.stun > 0 ? 0.5 : 1);
            ctx.save();
            ctx.translate(g.x, g.y);
            ctx.setLineDash([5, 7]);
            ctx.lineDashOffset = -t * 12;
            ctx.strokeStyle = `rgba(242,186,108,${a.toFixed(3)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(0, 0, GUARD_DETECT, 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (g.state === 'windup' || g.state === 'thrust') {
        drawGuardLane(g, t);
      } else if (g.state === 'recover') {
        if (g.stateT > GUARD_RECOVER - 0.28) drawGuardLane(g, t);
      }
    }
  }

  function drawGoldLane(t) {
    const sh = findGoldShuriken();
    if (!sh) return;
    const sp = Math.hypot(sh.vx, sh.vy) || 1;
    const dx = sh.vx / sp;
    const dy = sh.vy / sp;
    const exit = rayCircleExit(sh.x, sh.y, dx, dy, ARENA.x, ARENA.y, ARENA.r - 2);
    if (exit < 10) return;
    const pulse = 0.72 + 0.28 * Math.sin(t * 7.5);
    const h = 29;

    ctx.save();
    ctx.beginPath();
    ctx.arc(ARENA.x, ARENA.y, ARENA.r - 2, 0, TAU);
    ctx.clip();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(Math.atan2(dy, dx));

    /* 帶狀輝光 */
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createLinearGradient(0, 0, exit, 0);
    gr.addColorStop(0, `rgba(255,226,138,${(0.2 + 0.08 * pulse).toFixed(3)})`);
    gr.addColorStop(0.5, `rgba(255,198,86,${(0.09 + 0.05 * pulse).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(255,190,76,0.02)');
    ctx.fillStyle = gr;
    ctx.fillRect(12, -h, Math.max(0, exit - 12), h * 2);
    ctx.globalCompositeOperation = 'source-over';

    /* 路徑邊界 */
    ctx.strokeStyle = `rgba(255,232,164,${(0.5 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, -h);
    ctx.lineTo(exit, -h);
    ctx.moveTo(12, h);
    ctx.lineTo(exit, h);
    ctx.stroke();

    /* 中央虛線 */
    ctx.setLineDash([16, 14]);
    ctx.lineDashOffset = -t * 96;
    ctx.strokeStyle = `rgba(255,247,214,${(0.62 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(exit, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 向前流動的箭頭 */
    const spacing = 92;
    const off = (t * 118) % spacing;
    ctx.strokeStyle = `rgba(255,236,176,${(0.58 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'miter';
    for (let x = 48 + off; x < exit - 6; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x - 12, -16);
      ctx.lineTo(x + 4, 0);
      ctx.lineTo(x - 12, 16);
      ctx.stroke();
    }

    /* 起點弧 */
    ctx.strokeStyle = `rgba(255,241,192,${(0.75 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -1.05, 1.05);
    ctx.stroke();
    ctx.restore();
  }

  function drawSpearWarns(t) {
    for (let i = 0; i < game.spearWarns.length; i++) {
      const w = game.spearWarns[i];
      const prog = 1 - clamp01(w.timer / w.total);
      const urgent = w.timer < 0.38 ? 0.72 + 0.28 * Math.sin(t * 44) : 1;
      const h = SPEAR_LANE_HALF;
      const len = w.chord;
      const x0 = -h;
      const x1 = len + h;

      ctx.save();
      ctx.beginPath();
      ctx.arc(ARENA.x, ARENA.y, ARENA.r - 1, 0, TAU);
      ctx.clip();
      ctx.translate(w.entryX, w.entryY);
      ctx.rotate(Math.atan2(w.diry, w.dirx));

      const gr = ctx.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, `rgba(255,130,94,${((0.045 + 0.1 * prog) * urgent).toFixed(3)})`);
      gr.addColorStop(0.5, `rgba(224,58,68,${((0.055 + 0.12 * prog) * urgent).toFixed(3)})`);
      gr.addColorStop(1, `rgba(255,112,88,${((0.09 + 0.18 * prog) * urgent).toFixed(3)})`);
      ctx.fillStyle = gr;
      ctx.fillRect(x0, -h, x1 - x0, h * 2);

      ctx.strokeStyle = `rgba(247,186,106,${((0.32 + 0.42 * prog) * urgent).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, -h);
      ctx.lineTo(x1, -h);
      ctx.moveTo(x0, h);
      ctx.lineTo(x1, h);
      ctx.stroke();

      ctx.setLineDash([12, 14]);
      ctx.lineDashOffset = -t * 70;
      ctx.strokeStyle = `rgba(255,212,150,${((0.2 + 0.34 * prog) * urgent).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, 0);
      ctx.lineTo(x1, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      const spacing = 98;
      const off = (t * 170) % spacing;
      ctx.strokeStyle = `rgba(255,220,158,${((0.26 + 0.46 * prog) * urgent).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'miter';
      for (let x = x0 + off + 10; x < x1; x += spacing) {
        ctx.beginPath();
        ctx.moveTo(x - 16, -17);
        ctx.lineTo(x + 5, 0);
        ctx.lineTo(x - 16, 17);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFloorTelegraphs(t) {
    drawBossDanger(t);
    drawThrowAim(t);
    drawGuardTelegraphs(t);
    drawGoldLane(t);
    drawSpearWarns(t);
  }

  /* =========================================================================
     掉落的盾牌（地面）
     ========================================================================= */
  function drawGroundShield(t) {
    const s = game.shield;
    const p = game.player;
    if (s.state !== 'ground') return;
    const pulse = 0.62 + 0.38 * Math.sin(t * 4.6);
    const appear = clamp01(s.age / 0.22);
    const pop = smoothOut(appear);
    const bob = Math.sin(t * 2.8) * 2.4;

    ctx.save();

    /* 光柱 */
    const beamA = (0.15 + 0.09 * pulse) * appear;
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(0, s.y - 158, 0, s.y);
    beam.addColorStop(0, 'rgba(255,222,140,0)');
    beam.addColorStop(0.55, `rgba(255,214,120,${(beamA * 0.42).toFixed(3)})`);
    beam.addColorStop(1, `rgba(255,236,178,${beamA.toFixed(3)})`);
    ctx.fillStyle = beam;
    ctx.fillRect(s.x - 17, s.y - 158, 34, 158);

    ctx.globalAlpha = 0.2 + 0.13 * pulse;
    ctx.drawImage(glow.gold, s.x - 70, s.y - 70, 140, 140);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    /* 地面法陣圈 */
    ctx.save();
    ctx.translate(s.x, s.y + 8);
    ctx.scale(1, 0.5);
    ctx.rotate(t * 0.7);
    ctx.strokeStyle = `rgba(255,224,146,${(0.55 * pulse).toFixed(3)})`;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 37, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(255,236,184,${(0.32 * pulse).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, TAU);
    ctx.stroke();
    ctx.restore();

    /* 盾牌本體（落地小彈跳） */
    ctx.save();
    ctx.translate(s.x, s.y - 8 + bob - (1 - pop) * 18);
    ctx.rotate(Math.sin(t * 1.9) * 0.07 + (1 - pop) * 0.45);
    const sc = 0.86 + 0.12 * pop;
    ctx.scale(sc, sc);
    ART.drawShieldShape(ctx, 17);
    ctx.restore();

    /* 環繞小星點 */
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const a = t * 1.7 + (k * TAU) / 3;
      const sx = s.x + Math.cos(a) * 30;
      const sy = s.y - 12 + Math.sin(a) * 11;
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 5 + k);
      ctx.drawImage(glow.goldHi, sx - 9, sy - 9, 18, 18);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    drawWorldLabel('深淵壁壘', s.x, s.y - 48, '#ffe6a7', 12.5, appear);
    if (game.state === 'playing') {
      const distP = Math.hypot(p.x - s.x, p.y - s.y);
      if (distP < 200 && p.stun <= 0) {
        const a = clamp01(1 - (distP - 90) / 110);
        drawKeyPrompt('走過去撿起', s.x, s.y - 72, { tone: 'gold', alpha: 0.72 + 0.28 * Math.sin(t * 5) * a, small: true });
      }
    }
    ctx.restore();
  }

  /* =========================================================================
     玩家腳下：光環、集氣圈、格擋結界、衝刺殘影
     ========================================================================= */
  function drawPlayerGroundFx(t) {
    const p = game.player;
    if (p.dead) return;
    ctx.save();

    /* 衝刺殘影 */
    if (p.dashFxT > 0) {
      const len = Math.hypot(p.dashEx - p.dashSx, p.dashEy - p.dashSy) || 1;
      const ux = (p.dashEx - p.dashSx) / len;
      const uy = (p.dashEy - p.dashSy) / len;
      const k = clamp01(p.dashFxT / 0.3);
      const x1 = p.x - ux * 8;
      const y1 = p.y - uy * 8;
      const x2 = p.x - ux * (26 + DASH_DIST * 0.72 * k);
      const y2 = p.y - uy * (26 + DASH_DIST * 0.72 * k);
      ctx.globalCompositeOperation = 'lighter';
      const gr = ctx.createLinearGradient(x1, y1, x2, y2);
      gr.addColorStop(0, `rgba(150,236,246,${(0.5 * k).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(90,200,220,0)');
      ctx.strokeStyle = gr;
      ctx.lineWidth = 16 * k + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(232,252,255,${(0.55 * k).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    /* 腳下光環 */
    const haloCol = p.stun > 0 ? RGB.amber : p.charging ? RGB.gold : RGB.teal;
    const hp = 0.75 + 0.25 * Math.sin(t * 3.4);
    ctx.save();
    ctx.translate(p.x, p.y + 10);
    ctx.scale(1, 0.48);
    ctx.strokeStyle = `rgba(${haloCol},${p.stun > 0 ? 0.55 : 0.5 * hp})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${haloCol},${p.stun > 0 ? 0.24 : 0.22 * hp})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = p.stun > 0 ? 0 : -t * 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 31, 0, TAU);
    ctx.stroke();
    ctx.restore();

    /* 集氣環（Q 按住時） */
    if (p.charging) {
      const pr = clamp01(p.charge / CHARGE_TIME);
      const rr = 34 + pr * 5;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(18,12,8,0.72)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,219,135,0.96)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, rr, -PI / 2, -PI / 2 + TAU * pr);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,230,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, rr, -PI / 2, -PI / 2 + TAU * pr);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,224,150,${(0.5 + 0.3 * pr).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = t * 100;
      ctx.beginPath();
      ctx.arc(0, 0, rr - 8, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* 格擋結界（G） */
    if (p.blockingT > 0) {
      const a = 0.6 + 0.25 * Math.sin(t * 16);
      const R = GOLD_BLOCK_RADIUS;
      ctx.save();
      ctx.translate(p.x, p.y);
      const rg = ctx.createRadialGradient(0, 0, R - 22, 0, 0, R + 2);
      rg.addColorStop(0, 'rgba(255,205,100,0)');
      rg.addColorStop(0.74, `rgba(255,205,100,${(0.07 + 0.05 * a).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255,225,150,0.24)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = `rgba(255,216,130,${(0.72 * a).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255,244,208,${(0.55 * a).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, R - 6, 0, TAU);
      ctx.stroke();

      ctx.save();
      ctx.rotate(t * 1.6);
      ctx.strokeStyle = `rgba(255,214,126,${(0.5 * a).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, R + 6, 0, TAU);
      ctx.stroke();
      ctx.restore();

      /* 面向黃金手裡劍的亮弧 */
      ctx.strokeStyle = `rgba(255,250,224,${(0.75 * a).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, R - 1, p.facing - 0.48, p.facing + 0.48);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /* =========================================================================
     深淵守衛（NPC）繪製
     ========================================================================= */
  function drawGuards(t) {
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      const state = g.state;
      const windProg = state === 'windup' ? 1 - clamp01(g.stateT / g.stateMax) : 0;
      const thrustProg = state === 'thrust' ? 1 - clamp01(g.stateT / GUARD_THRUST_TIME) : 0;
      const bob = Math.sin(t * 1.4 + g.idlePhase) * (state === 'idle' ? 1.6 : 0.4);
      const alertLevel = state === 'windup' ? 0.55 + 0.45 * Math.sin(t * 16) : state === 'thrust' ? 1 : 0;

      /* --- 基座 --- */
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(3, 8, 29, 16, 0, 0, TAU);
      ctx.fill();

      const pg = ctx.createRadialGradient(-8, -8, 2, 0, 0, 25);
      pg.addColorStop(0, alertLevel > 0.2 ? '#513929' : '#3a2d27');
      pg.addColorStop(0.7, '#191315');
      pg.addColorStop(1, '#090709');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = alertLevel > 0.1 ? `rgba(252,186,104,${(0.45 + 0.4 * alertLevel).toFixed(3)})` : 'rgba(198,156,96,0.36)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(222,178,112,${state === 'idle' ? 0.24 : 0.44})`;
      ctx.lineWidth = 1;
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8 + PI / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
        ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
        ctx.stroke();
      }
      ctx.restore();

      /* --- 身體（面向場內） --- */
      const tipDist =
        state === 'windup'
          ? lerp(112, 96, smoothOut(windProg))
          : state === 'thrust'
            ? 232
            : state === 'recover'
              ? lerp(120, 112, clamp01(1 - g.stateT / GUARD_RECOVER))
              : 112;

      ctx.save();
      ctx.translate(g.x, g.y + bob - (state === 'thrust' ? 3 : 0));
      ctx.rotate(g.angle + PI / 2 + (state === 'windup' ? -0.07 * windProg : 0));

      /* 披風 */
      const wave = Math.sin(t * 2.5 + g.i * 1.3) * 2;
      ctx.beginPath();
      ctx.moveTo(-15, 3);
      ctx.quadraticCurveTo(-20 + wave, 22, -10, 31);
      ctx.lineTo(0, 27 + Math.sin(t * 3 + g.i) * 2);
      ctx.lineTo(10, 31);
      ctx.quadraticCurveTo(20 + wave, 22, 15, 3);
      ctx.closePath();
      const cg = ctx.createLinearGradient(0, 0, 0, 34);
      cg.addColorStop(0, '#3b2a22');
      cg.addColorStop(1, '#120c0f');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(222,176,104,0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      /* 長槍（持於身體右側） */
      drawGuardSpear(g, tipDist, t, state, windProg, thrustProg);

      /* 軀幹 */
      const tg = ctx.createLinearGradient(-16, -18, 16, 22);
      tg.addColorStop(0, state === 'windup' || state === 'thrust' ? '#d4ad72' : '#b48e5a');
      tg.addColorStop(0.45, '#6c5338');
      tg.addColorStop(1, '#221812');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.quadraticCurveTo(0, -19, 14, -8);
      ctx.lineTo(13, 14);
      ctx.quadraticCurveTo(0, 24, -13, 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(247,213,155,0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      /* 胸甲紋路 */
      ctx.strokeStyle = 'rgba(48,29,14,0.82)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(0, 4);
      ctx.lineTo(10, -3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 8, 7, 0.2, PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(246,197,112,0.9)';
      ctx.beginPath();
      ctx.arc(0, 5.2, 2.3, 0, TAU);
      ctx.fill();

      /* 肩甲 */
      for (let s = 0; s < 2; s++) {
        const sx = s === 0 ? -1 : 1;
        const pg2 = ctx.createRadialGradient(sx * 13 - 2, -7, 1, sx * 13, -3, 11);
        pg2.addColorStop(0, '#d4ad76');
        pg2.addColorStop(0.5, '#6c4f2f');
        pg2.addColorStop(1, '#241810');
        ctx.fillStyle = pg2;
        ctx.beginPath();
        ctx.ellipse(sx * 14, -3, 8, 10, sx * 0.25, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(250,216,160,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#4a3522';
        ctx.beginPath();
        ctx.moveTo(sx * 18, -8);
        ctx.lineTo(sx * 25, -14);
        ctx.lineTo(sx * 20, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,201,137,0.36)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      /* 頭盔 */
      const hg = ctx.createRadialGradient(-3, -17, 1, 0, -11, 12);
      hg.addColorStop(0, '#c09a69');
      hg.addColorStop(0.55, '#60462c');
      hg.addColorStop(1, '#1c130e');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, -12, 10, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245,209,150,0.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* 面甲縫隙（琥珀光） */
      ctx.save();
      ctx.shadowColor = '#ffb85c';
      ctx.shadowBlur = state === 'idle' ? 5 : 13;
      ctx.strokeStyle = state === 'idle' ? 'rgba(255,198,110,0.86)' : 'rgba(255,234,180,1)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -15);
      ctx.lineTo(-1, -13);
      ctx.moveTo(6, -15);
      ctx.lineTo(1, -13);
      ctx.stroke();
      ctx.restore();

      /* 頭盔冠飾 */
      ctx.fillStyle = '#b8a071';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(3.4, -15);
      ctx.lineTo(0, -11);
      ctx.lineTo(-3.4, -15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,190,0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      /* 握槍的手 */
      const gripY = -(tipDist - 100);
      const ag = ctx.createRadialGradient(8, gripY, 1, 11, gripY, 8);
      ag.addColorStop(0, '#d0a871');
      ag.addColorStop(1, '#3d2a18');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(10, gripY, 5.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,229,180,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      /* 警覺「!」 */
      if (state === 'windup') {
        const eay = g.y - 58 - 4 + Math.sin(t * 16) * 1.5;
        ctx.save();
        ctx.translate(g.x, eay);
        ctx.fillStyle = 'rgba(18,11,8,0.92)';
        ctx.strokeStyle = 'rgba(255,206,130,0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe1a3';
        ctx.font = '800 16px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
        ctx.restore();
      } else if (state === 'thrust') {
        ctx.save();
        ctx.translate(g.x, g.y - 58);
        drawWorldLabel('突刺！', 0, 0, '#ffe6b0', 13, 0.95);
        ctx.restore();
      }

      /* 名牌 */
      let tagColor = '#d8c88e';
      let tagText = '深淵守衛';
      let tagAlpha = 0.8;
      if (state === 'windup') {
        tagColor = '#ffc477';
        tagText = '深淵守衛・警覺';
        tagAlpha = 0.98;
      } else if (state === 'thrust') {
        tagColor = '#ffe6b0';
        tagText = '深淵守衛・突刺！';
        tagAlpha = 1;
      } else if (state === 'recover') {
        tagColor = '#ad9e83';
        tagText = '深淵守衛・硬直';
        tagAlpha = 0.9;
      }
      drawWorldLabel(tagText, g.x, g.y - 37, tagColor, 11.5, tagAlpha);
    }
  }

  function drawGuardSpear(g, tipDist, t, state, windProg, thrustProg) {
    const x = 10;
    const tipY = -tipDist;
    const buttY = tipY + 150;

    ctx.save();
    ctx.lineCap = 'round';

    /* 槍桿陰影 */
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 1, buttY + 1);
    ctx.lineTo(x + 1, tipY + 13);
    ctx.stroke();

    /* 槍桿 */
    const sg = ctx.createLinearGradient(x - 3, 0, x + 4, 0);
    sg.addColorStop(0, '#4c351d');
    sg.addColorStop(0.5, '#dcc18f');
    sg.addColorStop(1, '#6c5030');
    ctx.strokeStyle = sg;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x, buttY);
    ctx.lineTo(x, tipY + 14);
    ctx.stroke();

    /* 金色箍環 */
    for (let k = 0; k < 3; k++) {
      const yy = tipY + 27 + k * 34;
      if (yy > buttY) break;
      ctx.strokeStyle = 'rgba(255,224,160,0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 4, yy);
      ctx.lineTo(x + 4, yy);
      ctx.stroke();
    }

    /* 紅金流蘇 */
    const ty = tipY + 76;
    ctx.strokeStyle = 'rgba(194,58,68,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, ty);
    ctx.quadraticCurveTo(x + 11 + Math.sin(t * 7 + g.i) * 3, ty + 9, x + 16 + Math.sin(t * 6 + g.i) * 4, ty + 27);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(238,190,108,0.7)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x, ty + 3);
    ctx.quadraticCurveTo(x + 7, ty + 15, x + 10 + Math.sin(t * 8 + g.i) * 3, ty + 32);
    ctx.stroke();

    /* 葉形槍頭 */
    const baseY = tipY + 16;
    const pointY = tipY - 4;
    const hg = ctx.createLinearGradient(x - 7, baseY, x + 7, pointY);
    if (state === 'thrust') {
      hg.addColorStop(0, '#fff4c4');
      hg.addColorStop(0.45, '#ffd77c');
      hg.addColorStop(1, '#fffdf0');
    } else {
      hg.addColorStop(0, '#d9c49a');
      hg.addColorStop(0.5, '#b89863');
      hg.addColorStop(1, '#f4e4bc');
    }
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(x, pointY);
    ctx.lineTo(x + 8.5, baseY - 4);
    ctx.lineTo(x + 3, baseY);
    ctx.lineTo(x, baseY + 4);
    ctx.lineTo(x - 3, baseY);
    ctx.lineTo(x - 8.5, baseY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = state === 'thrust' ? '#fff7e0' : 'rgba(64,43,20,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(64,43,20,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, baseY + 2);
    ctx.lineTo(x, pointY + 4);
    ctx.stroke();

    /* 槍頭座 */
    ctx.fillStyle = '#c39a58';
    ctx.fillRect(x - 5, baseY + 1, 10, 4);
    ctx.strokeStyle = 'rgba(50,30,12,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 5, baseY + 1, 10, 4);

    /* 刺出瞬間的速度線 */
    if (state === 'thrust') {
      const a = clamp01(thrustProg);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,236,180,${(0.5 * a).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(x + k * 4.5, tipY + 18);
        ctx.lineTo(x + k * 4.5, tipY - 30 - (k + 1) * 9);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  /* =========================================================================
     BOSS：深淵守望者 · 阿爾莫切
     ========================================================================= */
  function drawStaggerStars(x, y, t, elapsed, dur) {
    const fade = clamp01(elapsed / 0.15) * clamp01((dur - elapsed) / 0.25);
    if (fade <= 0.02) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const a = t * 3.2 + (i * TAU) / 4;
      const sx = Math.cos(a) * 44;
      const sy = Math.sin(a) * 11 + Math.sin(t * 5 + i) * 2;
      const sz = 5.6 + 1.6 * Math.sin(t * 8 + i * 1.7);
      ctx.globalAlpha = fade * (0.7 + 0.3 * Math.sin(t * 9 + i));
      ctx.fillStyle = '#ffe6a2';
      starPath(ctx, sx, sy, sz, sz * 0.34, t * 2 + i, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBossSpinArcs(b, t, phase2) {
    const dir = b.spinDir || 1;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = 'lighter';
    if (b.state === 'spinTele') {
      const cfg = getCfg();
      const pr = 1 - clamp01(b.stateT / cfg.teleSpin);
      ctx.strokeStyle = `rgba(255,170,130,${(0.35 + 0.3 * pr).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([20, 14]);
      ctx.lineDashOffset = dir * t * 180 * (1 - pr * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, 100 - 34 * pr, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    /* 旋轉時：四道旋風弧線 */
    for (let k = 0; k < 4; k++) {
      const rad = 78 + k * 15;
      const start = b.angle * 1.05 + k * 1.73;
      const sweep = -dir * (1.45 + 0.35 * Math.sin(t * 11 + k));
      ctx.strokeStyle = k % 2 === 0
        ? `rgba(255,226,164,${(0.38 - k * 0.055).toFixed(3)})`
        : `rgba(255,142,108,${(0.34 - k * 0.045).toFixed(3)})`;
      ctx.lineWidth = 5 - k * 0.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rad, start, start + sweep, sweep < 0);
      ctx.stroke();
      const ha = start + sweep;
      ctx.fillStyle = 'rgba(255,246,220,0.6)';
      ctx.beginPath();
      ctx.arc(Math.cos(ha) * rad, Math.sin(ha) * rad, 3.2 - k * 0.4, 0, TAU);
      ctx.fill();
    }
    if (phase2) {
      ctx.strokeStyle = 'rgba(255,104,84,0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 18]);
      ctx.lineDashOffset = dir * t * 120;
      ctx.beginPath();
      ctx.arc(0, 0, 66, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawBossCape(ctx2, t) {
    const w1 = Math.sin(t * 3.1) * 5;
    const w2 = Math.sin(t * 2.4 + 1.1) * 4;
    ctx2.save();
    ctx2.beginPath();
    ctx2.moveTo(-34, 6);
    ctx2.bezierCurveTo(-56, 26, -46 + w1, 56, -26 + w2, 72);
    ctx2.lineTo(-10, 58 + w1 * 0.6);
    ctx2.lineTo(0, 76 + w2);
    ctx2.lineTo(12, 58 + w1 * 0.5);
    ctx2.lineTo(28 + w2, 72);
    ctx2.bezierCurveTo(48 + w2, 54, 56, 25, 34, 6);
    ctx2.closePath();
    const cg = ctx2.createLinearGradient(0, 0, 0, 78);
    cg.addColorStop(0, '#3d132b');
    cg.addColorStop(0.45, '#281022');
    cg.addColorStop(1, '#0c0610');
    ctx2.fillStyle = cg;
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(162,74,100,0.5)';
    ctx2.lineWidth = 1.6;
    ctx2.lineJoin = 'round';
    ctx2.stroke();

    ctx2.strokeStyle = 'rgba(216,166,98,0.32)';
    ctx2.lineWidth = 1.4;
    ctx2.beginPath();
    ctx2.moveTo(-24, 18);
    ctx2.quadraticCurveTo(-35, 40, -22 + w2 * 0.5, 60);
    ctx2.moveTo(24, 18);
    ctx2.quadraticCurveTo(35, 40, 22 + w2 * 0.5, 60);
    ctx2.stroke();
    ctx2.strokeStyle = 'rgba(124,54,84,0.45)';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(0, 22);
    ctx2.lineTo(0, 63 + w1 * 0.6);
    ctx2.stroke();
    ctx2.restore();
  }

  function drawBossBlade(ctx2, side, t, phase2) {
    ctx2.save();
    ctx2.scale(side, 1);
    const pulse = phase2 ? 0.75 + 0.25 * Math.sin(t * 5.2) : 0.62 + 0.25 * Math.sin(t * 3.1);

    ctx2.beginPath();
    ctx2.moveTo(34, -6);
    ctx2.quadraticCurveTo(53, -21, 62, -3);
    ctx2.quadraticCurveTo(68, 14, 42, 27);
    ctx2.quadraticCurveTo(51, 13, 46, 2);
    ctx2.quadraticCurveTo(42, -3, 34, -6);
    ctx2.closePath();

    const bg = ctx2.createLinearGradient(35, -18, 64, 28);
    if (phase2) {
      bg.addColorStop(0, '#ffd1a4');
      bg.addColorStop(0.34, '#c66c48');
      bg.addColorStop(0.72, '#5d3441');
      bg.addColorStop(1, '#1e1520');
    } else {
      bg.addColorStop(0, '#e1d3f5');
      bg.addColorStop(0.34, '#917cb8');
      bg.addColorStop(0.72, '#4a3d61');
      bg.addColorStop(1, '#1c1628');
    }
    ctx2.fillStyle = bg;
    ctx2.fill();
    ctx2.strokeStyle = phase2 ? 'rgba(255,204,154,0.82)' : 'rgba(228,204,255,0.72)';
    ctx2.lineWidth = 1.4;
    ctx2.lineJoin = 'round';
    ctx2.stroke();

    /* 刃口光 */
    ctx2.globalCompositeOperation = 'lighter';
    ctx2.strokeStyle = phase2
      ? `rgba(255,188,124,${(0.65 * pulse).toFixed(3)})`
      : `rgba(206,158,255,${(0.62 * pulse).toFixed(3)})`;
    ctx2.lineWidth = 2.4;
    ctx2.beginPath();
    ctx2.moveTo(43, -6);
    ctx2.quadraticCurveTo(56, -17, 61, -3);
    ctx2.quadraticCurveTo(64, 9, 48, 21);
    ctx2.stroke();

    /* 符文刻痕 */
    ctx2.fillStyle = phase2 ? 'rgba(255,150,104,0.9)' : 'rgba(194,142,244,0.9)';
    ctx2.save();
    ctx2.translate(55, 6);
    ctx2.rotate(0.52);
    ctx2.fillRect(-1.4, -5.5, 2.8, 11);
    ctx2.fillRect(-5, -1.8, 10, 2.8);
    ctx2.restore();
    ctx2.restore();
  }

  function drawBossBody(ctx2, t, phase2) {
    const pal = phase2
      ? { a0: '#57323a', a1: '#2a1519', a2: '#0f070b', edge: 'rgba(255,182,142,0.72)', trim: '#dba65c', trimHi: '#ffe3a6', metal0: '#d8a56c', metal1: '#6c4126' }
      : { a0: '#463b55', a1: '#251e33', a2: '#0c0813', edge: 'rgba(216,188,248,0.68)', trim: '#caa466', trimHi: '#f4dfb2', metal0: '#c9b0e8', metal1: '#5d4a7c' };
    const corePulse = 0.82 + 0.18 * Math.sin(t * (phase2 ? 6.2 : 4.6));

    /* --- 披風前緣 / 背甲 --- */
    ctx2.save();
    const torso = ctx2.createLinearGradient(-28, -34, 20, 44);
    torso.addColorStop(0, pal.a0);
    torso.addColorStop(0.46, pal.a1);
    torso.addColorStop(1, pal.a2);
    ctx2.fillStyle = torso;
    ctx2.beginPath();
    ctx2.moveTo(-25, -22);
    ctx2.bezierCurveTo(-38, -4, -34, 32, -17, 42);
    ctx2.quadraticCurveTo(0, 48, 17, 42);
    ctx2.bezierCurveTo(34, 32, 38, -4, 25, -22);
    ctx2.quadraticCurveTo(0, -35, -25, -22);
    ctx2.closePath();
    ctx2.fill();
    ctx2.strokeStyle = pal.edge;
    ctx2.lineWidth = 1.5;
    ctx2.stroke();

    /* 胸甲中線與腹甲 */
    ctx2.strokeStyle = 'rgba(6,4,9,0.62)';
    ctx2.lineWidth = 2.1;
    ctx2.beginPath();
    ctx2.moveTo(-23, 19);
    ctx2.quadraticCurveTo(0, 28, 23, 19);
    ctx2.moveTo(-19, 30);
    ctx2.quadraticCurveTo(0, 38, 19, 30);
    ctx2.stroke();
    ctx2.strokeStyle = 'rgba(210,170,106,0.35)';
    ctx2.lineWidth = 1.2;
    ctx2.beginPath();
    ctx2.moveTo(0, 16);
    ctx2.lineTo(0, 42);
    ctx2.stroke();

    /* 裙甲 / 腿甲 */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      const lgr = ctx2.createLinearGradient(sx * 8, 28, sx * 28, 46);
      lgr.addColorStop(0, pal.a1);
      lgr.addColorStop(1, pal.a2);
      ctx2.fillStyle = lgr;
      ctx2.beginPath();
      ctx2.moveTo(sx * 8, 30);
      ctx2.lineTo(sx * 28, 27);
      ctx2.lineTo(sx * 24, 46);
      ctx2.lineTo(sx * 11, 44);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(214,170,102,0.5)';
      ctx2.lineWidth = 1.2;
      ctx2.stroke();
      ctx2.strokeStyle = 'rgba(8,5,10,0.6)';
      ctx2.lineWidth = 1.4;
      ctx2.beginPath();
      ctx2.moveTo(sx * 14, 34);
      ctx2.lineTo(sx * 23, 32);
      ctx2.stroke();
    }

    /* 頸甲 / 護喉 */
    ctx2.beginPath();
    ctx2.moveTo(-25, -17);
    ctx2.quadraticCurveTo(0, -5, 25, -17);
    ctx2.lineTo(21, -10);
    ctx2.quadraticCurveTo(0, 1, -21, -10);
    ctx2.closePath();
    ctx2.fillStyle = 'rgba(10,7,13,0.9)';
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(214,172,108,0.72)';
    ctx2.lineWidth = 1.5;
    ctx2.stroke();

    /* 胸口核心：菱形凹槽 + 發光結晶 */
    ctx2.save();
    ctx2.globalCompositeOperation = 'lighter';
    ctx2.globalAlpha = (phase2 ? 0.56 : 0.48) * corePulse;
    ctx2.drawImage(phase2 ? glow.crimson : glow.violet, -52, -50, 104, 104);
    ctx2.restore();

    ctx2.save();
    ctx2.translate(0, 3);
    ctx2.rotate(PI / 4);
    ctx2.fillStyle = 'rgba(5,3,8,0.96)';
    ctx2.fillRect(-13, -13, 26, 26);
    ctx2.strokeStyle = pal.trim;
    ctx2.lineWidth = 2.2;
    ctx2.strokeRect(-13, -13, 26, 26);
    ctx2.strokeStyle = 'rgba(0,0,0,0.72)';
    ctx2.lineWidth = 1.2;
    ctx2.strokeRect(-16, -16, 32, 32);
    ctx2.restore();

    ctx2.save();
    ctx2.translate(0, 3);
    ctx2.rotate(PI / 4 + 0.04 * Math.sin(t * 3));
    const cs = 8.2 + 1.3 * corePulse;
    const cg = ctx2.createRadialGradient(-cs * 0.4, -cs * 0.4, 1, 0, 0, cs * 2.15);
    if (phase2) {
      cg.addColorStop(0, '#fffbe8');
      cg.addColorStop(0.34, '#ffc27c');
      cg.addColorStop(0.75, '#ff6a3e');
      cg.addColorStop(1, '#6c140f');
    } else {
      cg.addColorStop(0, '#fff9ff');
      cg.addColorStop(0.34, '#edd3ff');
      cg.addColorStop(0.75, '#a366f2');
      cg.addColorStop(1, '#3c186e');
    }
    ctx2.fillStyle = cg;
    ctx2.fillRect(-cs, -cs, cs * 2, cs * 2);
    ctx2.strokeStyle = pal.trimHi;
    ctx2.lineWidth = 1.8;
    ctx2.strokeRect(-cs, -cs, cs * 2, cs * 2);
    ctx2.restore();

    /* --- 巨型肩甲 --- */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.save();
      ctx2.translate(sx * 31, -10);

      /* 外側尖刺 */
      const spike = ctx2.createLinearGradient(sx * 6, -16, sx * 29, -38);
      spike.addColorStop(0, pal.metal1);
      spike.addColorStop(0.6, pal.trim);
      spike.addColorStop(1, phase2 ? '#ffd3a2' : '#efe0ff');
      ctx2.fillStyle = spike;
      ctx2.beginPath();
      ctx2.moveTo(sx * 7, -15);
      ctx2.quadraticCurveTo(sx * 25, -24, sx * 29, -39);
      ctx2.quadraticCurveTo(sx * 15, -31, sx * 2, -18);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(20,12,18,0.75)';
      ctx2.lineWidth = 1.3;
      ctx2.stroke();

      /* 主甲片 */
      const pgr = ctx2.createRadialGradient(-sx * 4, -8, 2, 0, 0, 23);
      pgr.addColorStop(0, pal.a0);
      pgr.addColorStop(0.55, pal.a1);
      pgr.addColorStop(1, pal.a2);
      ctx2.fillStyle = pgr;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 17, 21, sx * 0.26, 0, TAU);
      ctx2.fill();
      ctx2.strokeStyle = pal.trim;
      ctx2.lineWidth = 1.9;
      ctx2.stroke();

      /* 上層小甲片 */
      ctx2.beginPath();
      ctx2.ellipse(sx * 3.5, -6, 10.5, 12.5, sx * 0.3, 0, TAU);
      ctx2.fillStyle = pal.a1;
      ctx2.fill();
      ctx2.strokeStyle = pal.edge;
      ctx2.lineWidth = 1.2;
      ctx2.stroke();

      /* 金色弧形包邊 */
      ctx2.beginPath();
      ctx2.arc(0, 0, 14.5, sx > 0 ? -1.05 : PI - 1.05, sx > 0 ? 1.05 : PI + 1.05);
      ctx2.strokeStyle = pal.trimHi;
      ctx2.lineWidth = 2;
      ctx2.stroke();

      /* 小尖刺（外下） */
      ctx2.fillStyle = pal.trim;
      ctx2.beginPath();
      ctx2.moveTo(sx * 13, 6);
      ctx2.lineTo(sx * 22, 10);
      ctx2.lineTo(sx * 12, 15);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(26,16,18,0.75)';
      ctx2.lineWidth = 1;
      ctx2.stroke();
      ctx2.restore();
    }

    /* --- 前臂 / 臂鎧（握持巨刃） --- */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.save();
      ctx2.translate(sx * 38, 8);
      ctx2.rotate(sx * 0.14);
      const agr = ctx2.createLinearGradient(-10, -14, 10, 14);
      agr.addColorStop(0, pal.metal0);
      agr.addColorStop(0.45, pal.metal1);
      agr.addColorStop(1, pal.a2);
      ctx2.fillStyle = agr;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 10.5, 13.5, 0, 0, TAU);
      ctx2.fill();
      ctx2.strokeStyle = pal.edge;
      ctx2.lineWidth = 1.4;
      ctx2.stroke();

      ctx2.strokeStyle = pal.trimHi;
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(0, 0, 10.8, 0.35, PI - 0.35);
      ctx2.stroke();

      /* 臂鎧尖刺 */
      ctx2.fillStyle = pal.trim;
      ctx2.beginPath();
      ctx2.moveTo(sx * 5, -9);
      ctx2.lineTo(sx * 16, -16);
      ctx2.lineTo(sx * 10, -3);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(22,13,16,0.75)';
      ctx2.lineWidth = 1;
      ctx2.stroke();
      ctx2.restore();
    }

    /* --- 角 --- */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.save();
      ctx2.scale(sx, 1);
      const hgr = ctx2.createLinearGradient(8, -34, 29, -58);
      hgr.addColorStop(0, '#483427');
      hgr.addColorStop(0.52, '#c8a376');
      hgr.addColorStop(1, '#fff0ca');
      ctx2.fillStyle = hgr;
      ctx2.beginPath();
      ctx2.moveTo(9, -34);
      ctx2.quadraticCurveTo(22, -39, 27, -57);
      ctx2.quadraticCurveTo(32, -47, 23, -31);
      ctx2.quadraticCurveTo(18, -31, 9, -34);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(24,14,10,0.86)';
      ctx2.lineWidth = 1.5;
      ctx2.stroke();
      ctx2.strokeStyle = 'rgba(82,54,34,0.55)';
      ctx2.lineWidth = 1.1;
      ctx2.beginPath();
      ctx2.moveTo(15, -36);
      ctx2.lineTo(21, -34);
      ctx2.moveTo(21, -44);
      ctx2.lineTo(26, -41);
      ctx2.stroke();
      ctx2.restore();
    }

    /* --- 頭盔 --- */
    /* 護頸 */
    ctx2.fillStyle = 'rgba(9,6,12,0.9)';
    ctx2.beginPath();
    ctx2.ellipse(0, -15, 18, 11, 0, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(212,170,106,0.5)';
    ctx2.lineWidth = 1.3;
    ctx2.stroke();

    const helmGrad = ctx2.createLinearGradient(-15, -44, 15, -8);
    helmGrad.addColorStop(0, pal.a0);
    helmGrad.addColorStop(0.52, pal.a1);
    helmGrad.addColorStop(1, pal.a2);
    ctx2.fillStyle = helmGrad;
    ctx2.beginPath();
    ctx2.moveTo(-15, -16);
    ctx2.quadraticCurveTo(-17, -42, 0, -45);
    ctx2.quadraticCurveTo(17, -42, 15, -16);
    ctx2.quadraticCurveTo(0, -8, -15, -16);
    ctx2.closePath();
    ctx2.fill();
    ctx2.strokeStyle = pal.edge;
    ctx2.lineWidth = 1.5;
    ctx2.stroke();

    /* 兩側護頰 */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.fillStyle = pal.a1;
      ctx2.beginPath();
      ctx2.moveTo(sx * 12, -25);
      ctx2.lineTo(sx * 17.5, -20);
      ctx2.lineTo(sx * 12, -13);
      ctx2.lineTo(sx * 8, -18);
      ctx2.closePath();
      ctx2.fill();
      ctx2.strokeStyle = pal.trim;
      ctx2.lineWidth = 1.2;
      ctx2.stroke();
    }

    /* 面甲 T 型暗槽 */
    ctx2.fillStyle = 'rgba(6,3,9,0.95)';
    ctx2.beginPath();
    ctx2.moveTo(-10, -27);
    ctx2.lineTo(0, -31);
    ctx2.lineTo(10, -27);
    ctx2.lineTo(7, -21);
    ctx2.lineTo(1.2, -19);
    ctx2.lineTo(0, -10);
    ctx2.lineTo(-1.2, -19);
    ctx2.lineTo(-7, -21);
    ctx2.closePath();
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(214,170,104,0.6)';
    ctx2.lineWidth = 1;
    ctx2.stroke();

    /* 雙眼 */
    ctx2.save();
    ctx2.globalCompositeOperation = 'lighter';
    const eyeA = 0.76 + 0.24 * Math.sin(t * 6);
    ctx2.shadowColor = phase2 ? '#ff7b4a' : '#c28aff';
    ctx2.shadowBlur = 10;
    ctx2.fillStyle = phase2 ? `rgba(255,146,98,${eyeA.toFixed(3)})` : `rgba(235,172,255,${eyeA.toFixed(3)})`;
    ctx2.beginPath();
    ctx2.moveTo(-8.4, -25.8);
    ctx2.lineTo(-2.8, -27.4);
    ctx2.lineTo(-3.8, -23.2);
    ctx2.lineTo(-7.2, -23.2);
    ctx2.closePath();
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(8.4, -25.8);
    ctx2.lineTo(2.8, -27.4);
    ctx2.lineTo(3.8, -23.2);
    ctx2.lineTo(7.2, -23.2);
    ctx2.closePath();
    ctx2.fill();
    ctx2.restore();

    /* 眉甲金線 */
    ctx2.strokeStyle = pal.trimHi;
    ctx2.lineWidth = 1.8;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    ctx2.moveTo(-12, -31);
    ctx2.quadraticCurveTo(0, -37, 12, -31);
    ctx2.stroke();

    /* 額心寶石 */
    ctx2.save();
    ctx2.translate(0, -37.5);
    ctx2.rotate(PI / 4);
    ctx2.fillStyle = phase2 ? '#ffc27c' : '#dab4ff';
    ctx2.fillRect(-3.2, -3.2, 6.4, 6.4);
    ctx2.strokeStyle = pal.trimHi;
    ctx2.lineWidth = 1.1;
    ctx2.strokeRect(-3.2, -3.2, 6.4, 6.4);
    ctx2.restore();

    /* 中央冠刺 */
    const crownGrad = ctx2.createLinearGradient(0, -41, 0, -59);
    crownGrad.addColorStop(0, pal.metal1);
    crownGrad.addColorStop(0.55, pal.trim);
    crownGrad.addColorStop(1, phase2 ? '#ffe0b4' : '#f2e6ff');
    ctx2.fillStyle = crownGrad;
    ctx2.beginPath();
    ctx2.moveTo(-5.5, -41);
    ctx2.lineTo(0, -59);
    ctx2.lineTo(5.5, -41);
    ctx2.closePath();
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(20,12,18,0.78)';
    ctx2.lineWidth = 1.2;
    ctx2.stroke();
  }

  function drawBossDyingFx(b, t, dyingP) {
    const a = clamp01(dyingP * 4) * clamp01(1 - dyingP);
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.globalCompositeOperation = 'lighter';

    /* 升天金柱 */
    const lg = ctx.createLinearGradient(0, -260, 0, 130);
    lg.addColorStop(0, 'rgba(255,226,160,0)');
    lg.addColorStop(0.42, `rgba(255,236,186,${(0.24 * a).toFixed(3)})`);
    lg.addColorStop(1, 'rgba(255,196,108,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-40, -260, 80, 390);

    /* 放射金芒 */
    ctx.strokeStyle = `rgba(255,231,172,${(0.5 * a).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      const ang = (k * TAU) / 12 + t * 0.35;
      const r1 = 24 + dyingP * 20;
      const r2 = r1 + 88 + dyingP * 230;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,226,150,${(0.62 * a).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 80 + dyingP * 330, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawBoss(t) {
    const b = game.boss;
    if (!b) return;
    const dyingP = b.state === 'dying' ? clamp01(1 - b.stateT / 2.35) : 0;
    if (b.state === 'dying' && dyingP >= 0.985) return;
    const alpha = b.state === 'dying' ? 1 - smoothInOut(clamp01((dyingP - 0.12) / 0.82)) * 0.98 : 1;
    if (alpha <= 0.015) return;
    const cfg = getCfg();
    const phase2 = b.phase === 2;
    const bob = Math.sin(t * 2.0) * 2.2;
    const breathe = 1 + 0.016 * Math.sin(t * 2.4);

    /* --- 背光 --- */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (phase2 ? 0.29 : 0.22) + 0.055 * Math.sin(t * (phase2 ? 5 : 3));
    ctx.drawImage(phase2 ? glow.crimson : glow.violet, b.x - 152, b.y - 152, 304, 304);
    if (b.state === 'spin') {
      ctx.globalAlpha = 0.22 + 0.08 * Math.sin(t * 22);
      ctx.drawImage(glow.gold, b.x - 132, b.y - 132, 264, 264);
    }
    ctx.restore();

    /* --- 地面投影 --- */
    ctx.save();
    ctx.translate(b.x, b.y + 11);
    ctx.scale(1, 0.56);
    const sgr = ctx.createRadialGradient(0, 0, 8, 0, 0, 76);
    sgr.addColorStop(0, 'rgba(0,0,0,0.68)');
    sgr.addColorStop(0.64, 'rgba(0,0,0,0.4)');
    sgr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sgr;
    ctx.beginPath();
    ctx.arc(0, 0, 76, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* --- 旋風弧線（本體後方） --- */
    if (b.state === 'spin' || b.state === 'spinTele') drawBossSpinArcs(b, t, phase2);

    ctx.save();
    ctx.translate(b.x, b.y + bob);
    if (b.state === 'stagger') {
      const sp = clamp01(1 - b.stateT / BOSS_STAGGER_TIME);
      ctx.rotate(Math.sin(t * 31) * (0.012 + 0.03 * (1 - sp)));
      const sc = 0.965 + 0.02 * Math.sin(t * 7);
      ctx.scale(sc, sc);
    } else if (b.state === 'spinTele') {
      const pr = clamp01(1 - b.stateT / cfg.teleSpin);
      const sc = 1 - 0.04 * pr;
      ctx.scale(sc, sc);
    } else if (b.state === 'recover') {
      const sc = 0.975 + 0.02 * Math.sin(t * 6.5);
      ctx.scale(sc, sc);
    } else {
      ctx.scale(breathe, breathe);
    }
    ctx.rotate(b.angle);
    ctx.globalAlpha = alpha;
    if (b.state === 'dying') {
      const sc = 1 + dyingP * 0.24;
      ctx.scale(sc, sc);
    }

    drawBossCape(ctx, t);
    drawBossBlade(ctx, 1, t, phase2);
    drawBossBlade(ctx, -1, t, phase2);
    drawBossBody(ctx, t, phase2);

    /* 受擊白閃 */
    if (b.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp01(b.hitFlash) * 0.62;
      const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, 68);
      fg.addColorStop(0, 'rgba(255,250,232,0.96)');
      fg.addColorStop(0.58, 'rgba(255,224,160,0.45)');
      fg.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    /* --- 失衡星星 / 消散特效 --- */
    if (b.state === 'stagger') {
      drawStaggerStars(b.x, b.y - 72, t, BOSS_STAGGER_TIME - b.stateT, BOSS_STAGGER_TIME);
    }
    if (b.state === 'dying') drawBossDyingFx(b, t, dyingP);
  }

  /* =========================================================================
     手裡劍（普通 / 黃金）
     ========================================================================= */
  function drawShurikens(t) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < game.shurikens.length; i++) {
        const sh = game.shurikens[i];
        if (!sh.alive) continue;
        if (pass === 0 && sh.golden) continue;
        if (pass === 1 && !sh.golden) continue;
        drawShurikenEntity(sh, t);
      }
    }
    /* 黃金手裡劍名稱提示 */
    const gs = findGoldShuriken();
    if (gs) {
      const a = 0.72 + 0.24 * Math.sin(t * 10);
      drawWorldLabel('黃金手裡劍', gs.x, gs.y - 37, '#fff0b8', 12.5, clamp01(a));
    }
  }

  function drawShurikenEntity(sh, t) {
    const golden = sh.golden;
    const rr = golden ? GOLD_R : SHURIKEN_R;
    const speed = sh.speed || Math.hypot(sh.vx, sh.vy) || 1;
    const ux = sh.vx / speed;
    const uy = sh.vy / speed;
    const trailLen = golden ? 92 : 30;

    ctx.save();

    /* 拖尾 */
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const ex = sh.x - ux * trailLen;
    const ey = sh.y - uy * trailLen;
    const tg = ctx.createLinearGradient(sh.x, sh.y, ex, ey);
    if (golden) {
      tg.addColorStop(0, 'rgba(255,226,136,0.65)');
      tg.addColorStop(0.35, 'rgba(255,186,74,0.3)');
      tg.addColorStop(1, 'rgba(255,170,50,0)');
    } else {
      tg.addColorStop(0, 'rgba(200,226,242,0.3)');
      tg.addColorStop(1, 'rgba(170,200,230,0)');
    }
    ctx.strokeStyle = tg;
    ctx.lineWidth = golden ? 15 : 7;
    ctx.beginPath();
    ctx.moveTo(sh.x - ux * 6, sh.y - uy * 6);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    if (golden) {
      const tg2 = ctx.createLinearGradient(sh.x, sh.y, ex, ey);
      tg2.addColorStop(0, 'rgba(255,246,214,0.86)');
      tg2.addColorStop(0.5, 'rgba(255,210,110,0.4)');
      tg2.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.strokeStyle = tg2;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    /* 光暈 */
    ctx.globalCompositeOperation = 'lighter';
    if (golden) {
      const hp = 0.72 + 0.28 * Math.sin(t * 9 + sh.id);
      ctx.globalAlpha = 0.78 * hp;
      ctx.drawImage(glow.gold, sh.x - 56, sh.y - 56, 112, 112);
      ctx.globalAlpha = 0.5 * hp;
      ctx.drawImage(glow.goldHi, sh.x - 29, sh.y - 29, 58, 58);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glow.steel, sh.x - 32, sh.y - 32, 64, 64);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';

    /* 本體 */
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.rot);
    ART.drawShurikenShape(ctx, rr, golden);
    if (golden) {
      /* 本體外圍旋轉虛線圈 */
      ctx.rotate(t * 2.4 - sh.rot);
      const hp = 0.72 + 0.28 * Math.sin(t * 9 + sh.id);
      ctx.strokeStyle = `rgba(255,234,170,${(0.62 * hp).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, rr + 10, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    if (golden) {
      /* 本體四角閃星 */
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {
        const a = t * 3.2 + (k * PI) / 2;
        const sx = Math.cos(a) * (rr + 10);
        const sy = Math.sin(a) * (rr + 10);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a);
        ctx.fillStyle = 'rgba(255,246,214,0.92)';
        starPath(ctx, 0, 0, 4.6, 1.5, 0, 4);
        ctx.fill();
        ctx.restore();
      }
      /* 逼近玩家時追加脈動圈 */
      const pd = Math.hypot(game.player.x - sh.x, game.player.y - sh.y);
      if (pd < 190 && game.state === 'playing') {
        const hp = 0.72 + 0.28 * Math.sin(t * 9 + sh.id);
        ctx.strokeStyle = `rgba(255,248,220,${(0.52 * hp).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, rr + 18 + 2.5 * Math.sin(t * 12), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* =========================================================================
     場邊長槍（飛行體）
     ========================================================================= */
  function drawEdgeLances(t) {
    for (let i = 0; i < game.lances.length; i++) {
      const l = game.lances[i];
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.angle);
      ctx.lineCap = 'round';

      /* 速度殘影（向後） */
      ctx.globalCompositeOperation = 'lighter';
      const tg = ctx.createLinearGradient(-50, 0, -205, 0);
      tg.addColorStop(0, 'rgba(255,226,152,0.5)');
      tg.addColorStop(0.4, 'rgba(150,226,236,0.2)');
      tg.addColorStop(1, 'rgba(120,200,220,0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(-48, 0);
      ctx.lineTo(-205, 0);
      ctx.stroke();
      const tg2 = ctx.createLinearGradient(-46, 0, -125, 0);
      tg2.addColorStop(0, 'rgba(255,248,224,0.72)');
      tg2.addColorStop(1, 'rgba(180,240,246,0)');
      ctx.strokeStyle = tg2;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-46, 0);
      ctx.lineTo(-125, 0);
      ctx.stroke();

      ctx.globalAlpha = 0.44;
      ctx.drawImage(glow.amber, -44, -44, 88, 88);
      ctx.drawImage(glow.teal, -30, -30, 110, 60);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      /* 紅金飄帶（尾端） */
      const wave = Math.sin(t * 12 + l.id) * 4;
      ctx.strokeStyle = 'rgba(196,62,74,0.88)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-48, -1);
      ctx.quadraticCurveTo(-66, -9 + wave * 0.4, -86, -11 + wave);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,198,120,0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-48, 2);
      ctx.quadraticCurveTo(-66, 8 - wave * 0.4, -80, 11 - wave);
      ctx.stroke();

      /* 槍桿 */
      const sg = ctx.createLinearGradient(0, -4, 0, 4);
      sg.addColorStop(0, '#6f4a1e');
      sg.addColorStop(0.42, '#f2d69e');
      sg.addColorStop(0.6, '#fff3cf');
      sg.addColorStop(1, '#7a5220');
      ctx.fillStyle = sg;
      ctx.fillRect(-50, -2.8, 88, 5.6);
      ctx.strokeStyle = 'rgba(24,14,8,0.75)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-50, -2.8, 88, 5.6);

      /* 金箍 */
      for (let k = 0; k < 3; k++) {
        const xx = -30 + k * 23;
        ctx.fillStyle = '#ffe8ae';
        ctx.fillRect(xx, -4, 4, 8);
        ctx.strokeStyle = 'rgba(68,42,14,0.8)';
        ctx.strokeRect(xx, -4, 4, 8);
      }

      /* 葉形槍頭 */
      ctx.beginPath();
      ctx.moveTo(62, 0);
      ctx.lineTo(42, -8.5);
      ctx.lineTo(35, 0);
      ctx.lineTo(42, 8.5);
      ctx.closePath();
      const hg = ctx.createLinearGradient(35, -8, 62, 8);
      hg.addColorStop(0, '#c98d33');
      hg.addColorStop(0.45, '#fff8dd');
      hg.addColorStop(1, '#f0bd5c');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(74,42,12,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(80,48,16,0.62)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(38, 0);
      ctx.lineTo(61, 0);
      ctx.stroke();

      /* 青色能量邊 */
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(148,234,244,0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(42, -8.5);
      ctx.lineTo(62, 0);
      ctx.lineTo(42, 8.5);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }
  }

  /* =========================================================================
     飛行中的盾牌
     ========================================================================= */
  function drawFlyingShield(t) {
    const s = game.shield;
    if (s.state !== 'flying') return;
    const ux = s.vx / SHIELD_SPEED;
    const uy = s.vy / SHIELD_SPEED;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const tx = s.x - ux * 152;
    const ty = s.y - uy * 152;
    const tg = ctx.createLinearGradient(s.x, s.y, tx, ty);
    tg.addColorStop(0, 'rgba(255,238,176,0.8)');
    tg.addColorStop(0.3, 'rgba(255,202,94,0.35)');
    tg.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.strokeStyle = tg;
    ctx.lineCap = 'round';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,228,0.82)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x - ux * 10, s.y - uy * 10);
    ctx.lineTo(s.x - ux * 74, s.y - uy * 74);
    ctx.stroke();

    ctx.globalAlpha = 0.65;
    ctx.drawImage(glow.gold, s.x - 58, s.y - 58, 116, 116);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(glow.goldHi, s.x - 31, s.y - 31, 62, 62);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    /* 旋轉盾牌本體 */
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    const sc = 1 + 0.05 * Math.sin(t * 26);
    ctx.scale(sc, sc);
    ART.drawShieldShape(ctx, 15);
    ctx.restore();

    ctx.restore();
  }

  /* =========================================================================
     玩家：深淵行者
     ========================================================================= */
  function drawHeroSword(ctx2) {
    ctx2.save();
    ctx2.lineCap = 'round';
    ctx2.globalCompositeOperation = 'lighter';
    ctx2.strokeStyle = 'rgba(134,226,238,0.32)';
    ctx2.lineWidth = 7;
    ctx2.beginPath();
    ctx2.moveTo(17, -10);
    ctx2.lineTo(23, -42);
    ctx2.stroke();
    ctx2.globalCompositeOperation = 'source-over';

    /* 劍刃 */
    ctx2.beginPath();
    ctx2.moveTo(11.4, -9);
    ctx2.lineTo(18.2, -8);
    ctx2.lineTo(24, -45.5);
    ctx2.lineTo(23.2, -51);
    ctx2.lineTo(18.8, -42);
    ctx2.closePath();
    const bg = ctx2.createLinearGradient(12, -8, 23, -50);
    bg.addColorStop(0, '#8fc2d2');
    bg.addColorStop(0.42, '#f7feff');
    bg.addColorStop(1, '#9cdce9');
    ctx2.fillStyle = bg;
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(224,249,255,0.85)';
    ctx2.lineWidth = 1;
    ctx2.stroke();

    ctx2.strokeStyle = 'rgba(55,105,127,0.55)';
    ctx2.lineWidth = 0.9;
    ctx2.beginPath();
    ctx2.moveTo(14.8, -12);
    ctx2.lineTo(21.4, -45);
    ctx2.stroke();

    /* 護手 */
    ctx2.save();
    ctx2.translate(15.2, -7.2);
    ctx2.rotate(-0.19);
    const gg = ctx2.createLinearGradient(-9, 0, 9, 0);
    gg.addColorStop(0, '#8f6424');
    gg.addColorStop(0.5, '#ffe3a2');
    gg.addColorStop(1, '#9b6b28');
    ctx2.fillStyle = gg;
    ctx2.fillRect(-9, -2.6, 18, 5);
    ctx2.strokeStyle = 'rgba(64,38,12,0.9)';
    ctx2.lineWidth = 1;
    ctx2.strokeRect(-9, -2.6, 18, 5);
    ctx2.restore();

    /* 握柄與劍首 */
    ctx2.strokeStyle = '#382821';
    ctx2.lineWidth = 3.2;
    ctx2.beginPath();
    ctx2.moveTo(14, 0);
    ctx2.lineTo(12.8, 6.5);
    ctx2.stroke();
    ctx2.fillStyle = '#ecc371';
    ctx2.beginPath();
    ctx2.arc(12.8, 7.4, 2.2, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(70,42,14,0.9)';
    ctx2.lineWidth = 0.9;
    ctx2.stroke();
    ctx2.restore();
  }

  function drawHeroCape(ctx2, t, p) {
    const moving = p.isMoving && p.blockingT <= 0;
    const ph = p.walkPhase;
    const w1 = Math.sin(t * 3.2 + (moving ? ph * 0.8 : 0)) * (moving ? 2.6 : 1.1);
    const w2 = Math.sin(t * 2.6 + 1.2 + ph * 0.6) * (moving ? 3 : 1.4);

    ctx2.beginPath();
    ctx2.moveTo(-14, 1);
    ctx2.quadraticCurveTo(-24 - w1, 13, -18 + w1, 31 + w2);
    ctx2.quadraticCurveTo(-10, 27 + w1 * 0.4, -6, 32 + w2 * 0.3);
    ctx2.quadraticCurveTo(0, 26 + w2 * 0.4, 6, 32 - w2 * 0.3);
    ctx2.quadraticCurveTo(11, 27 - w1 * 0.4, 18 + w1, 31 - w2);
    ctx2.quadraticCurveTo(24 - w1, 13, 14, 1);
    ctx2.closePath();
    const cg = ctx2.createLinearGradient(0, 0, 0, 34);
    cg.addColorStop(0, '#2b7088');
    cg.addColorStop(0.5, '#164658');
    cg.addColorStop(1, '#091b28');
    ctx2.fillStyle = cg;
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(141,226,238,0.6)';
    ctx2.lineWidth = 1.3;
    ctx2.lineJoin = 'round';
    ctx2.stroke();

    ctx2.strokeStyle = 'rgba(231,186,108,0.55)';
    ctx2.lineWidth = 1.1;
    ctx2.beginPath();
    ctx2.moveTo(-11, 8);
    ctx2.quadraticCurveTo(-17 - w1 * 0.5, 17, -13 + w1 * 0.8, 25);
    ctx2.moveTo(11, 8);
    ctx2.quadraticCurveTo(17 + w1 * 0.5, 17, 13 - w1 * 0.8, 25);
    ctx2.stroke();
  }

  function drawHeroBody(ctx2, t) {
    /* 手臂 */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.save();
      ctx2.translate(sx * 14.8, 3.5);
      ctx2.rotate(sx * 0.28);
      const ag = ctx2.createLinearGradient(-5, -7, 5, 9);
      ag.addColorStop(0, '#c0d9e4');
      ag.addColorStop(0.55, '#63859a');
      ag.addColorStop(1, '#263e50');
      ctx2.fillStyle = ag;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 4.8, 7, 0, 0, TAU);
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(223,246,252,0.72)';
      ctx2.lineWidth = 1;
      ctx2.stroke();
      ctx2.fillStyle = 'rgba(231,184,104,0.9)';
      ctx2.fillRect(-4.6, 3.6, 9.2, 2.2);
      ctx2.restore();
    }

    /* 軀幹 */
    ctx2.beginPath();
    ctx2.moveTo(-15, -8);
    ctx2.quadraticCurveTo(0, -15, 15, -8);
    ctx2.lineTo(12, 11);
    ctx2.quadraticCurveTo(0, 19, -12, 11);
    ctx2.closePath();
    const tg = ctx2.createLinearGradient(-15, -12, 14, 16);
    tg.addColorStop(0, '#eef8fc');
    tg.addColorStop(0.35, '#b7d2df');
    tg.addColorStop(0.75, '#63859a');
    tg.addColorStop(1, '#2c4658');
    ctx2.fillStyle = tg;
    ctx2.fill();
    ctx2.strokeStyle = '#dff4fb';
    ctx2.lineWidth = 1.3;
    ctx2.lineJoin = 'round';
    ctx2.stroke();

    /* 胸口金線與胸甲刻紋 */
    ctx2.strokeStyle = 'rgba(236,193,112,0.9)';
    ctx2.lineWidth = 1.8;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    ctx2.moveTo(-10, -5);
    ctx2.lineTo(0, 3);
    ctx2.lineTo(10, -5);
    ctx2.stroke();
    ctx2.strokeStyle = 'rgba(37,74,94,0.55)';
    ctx2.lineWidth = 1.1;
    ctx2.beginPath();
    ctx2.moveTo(-8, 5);
    ctx2.quadraticCurveTo(0, 12, 8, 5);
    ctx2.stroke();

    /* 腰帶與金扣 */
    ctx2.fillStyle = '#253746';
    ctx2.fillRect(-10, 10, 20, 4.6);
    ctx2.save();
    ctx2.translate(0, 12.2);
    ctx2.rotate(PI / 4);
    ctx2.fillStyle = '#e4b75e';
    ctx2.fillRect(-2.8, -2.8, 5.6, 5.6);
    ctx2.restore();

    /* 胸前星晶 */
    ctx2.save();
    ctx2.translate(0, 0.8);
    ctx2.rotate(PI / 4);
    ctx2.fillStyle = '#bdf4ff';
    ctx2.fillRect(-2.6, -2.6, 5.2, 5.2);
    ctx2.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx2.lineWidth = 0.8;
    ctx2.strokeRect(-2.6, -2.6, 5.2, 5.2);
    ctx2.restore();

    /* 肩甲 */
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      ctx2.save();
      ctx2.translate(sx * 14.8, -5.2);
      ctx2.rotate(sx * 0.3);
      const pg = ctx2.createRadialGradient(-2, -3, 1, 0, 0, 9);
      pg.addColorStop(0, '#f2fbff');
      pg.addColorStop(0.55, '#8fb3c5');
      pg.addColorStop(1, '#35566a');
      ctx2.fillStyle = pg;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 7.4, 6, 0, 0, TAU);
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(232,249,255,0.92)';
      ctx2.lineWidth = 1.2;
      ctx2.stroke();
      ctx2.strokeStyle = 'rgba(236,193,112,0.92)';
      ctx2.lineWidth = 1.1;
      ctx2.beginPath();
      ctx2.arc(0, 0, 5.4, sx > 0 ? 0.2 : PI - 0.2, sx > 0 ? 1.2 : PI + 1.2);
      ctx2.stroke();
      ctx2.restore();
    }
  }

  function drawHeroHead(ctx2, t) {
    /* 兜帽 */
    const hg = ctx2.createRadialGradient(-3, -18, 1, 0, -14, 12);
    hg.addColorStop(0, '#9be1ea');
    hg.addColorStop(0.55, '#2f7f93');
    hg.addColorStop(1, '#0f3342');
    ctx2.fillStyle = hg;
    ctx2.beginPath();
    ctx2.arc(0, -14, 10, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(205,245,250,0.82)';
    ctx2.lineWidth = 1.3;
    ctx2.stroke();

    /* 銀白髮 */
    const fg = ctx2.createRadialGradient(-2, -18, 1, 0, -15, 8);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.6, '#e5f1f6');
    fg.addColorStop(1, '#9ab9c8');
    ctx2.fillStyle = fg;
    ctx2.beginPath();
    ctx2.arc(0, -16, 6.8, 0, TAU);
    ctx2.fill();

    /* 金色頭環（後半） */
    ctx2.strokeStyle = '#f0c66e';
    ctx2.lineWidth = 1.6;
    ctx2.beginPath();
    ctx2.arc(0, -14.5, 8.2, 0.15 * PI, 0.85 * PI);
    ctx2.stroke();

    /* 垂落後方的髮束 */
    ctx2.fillStyle = 'rgba(190,240,247,0.85)';
    ctx2.beginPath();
    ctx2.moveTo(-4, -10);
    ctx2.quadraticCurveTo(-1, -3, 0, -7);
    ctx2.quadraticCurveTo(2, -2, 5, -10);
    ctx2.closePath();
    ctx2.fill();

    /* 向前延伸的青色眼芒 */
    ctx2.fillStyle = 'rgba(124,230,245,0.95)';
    ctx2.beginPath();
    ctx2.moveTo(-3.6, -20.6);
    ctx2.lineTo(-1.2, -21.8);
    ctx2.lineTo(-1.8, -19.3);
    ctx2.closePath();
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(3.6, -20.6);
    ctx2.lineTo(1.2, -21.8);
    ctx2.lineTo(1.8, -19.3);
    ctx2.closePath();
    ctx2.fill();
  }

  function drawPlayerNameplate(t, p, alpha) {
    if (p.dead) return;
    const nameColor = p.stun > 0 ? '#ffd08a' : '#e7f8fc';
    drawWorldLabel('Lv.60 見習討伐者', p.x, p.y - 46, nameColor, 11.5, alpha);
    const n = 5;
    const step = 8.6;
    const sy = p.y - 34.5;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const cx = p.x + (i - (n - 1) / 2) * step;
      ctx.save();
      ctx.translate(cx, sy);
      ctx.rotate(PI / 4);
      if (i < p.marks) {
        ctx.fillStyle = '#ff6d74';
        ctx.strokeStyle = 'rgba(255,214,206,0.95)';
      } else {
        ctx.fillStyle = 'rgba(8,10,14,0.82)';
        ctx.strokeStyle = 'rgba(175,220,230,0.58)';
      }
      ctx.fillRect(-2.3, -2.3, 4.6, 4.6);
      ctx.lineWidth = 1;
      ctx.strokeRect(-2.3, -2.3, 4.6, 4.6);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawStunStars(x, y, t, stunLeft) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4.8 + (i * TAU) / 3;
      const sx = x + Math.cos(a) * 23;
      const sy = y + Math.sin(a) * 7;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.82 + 0.18 * Math.sin(t * 9 + i);
      ctx.fillStyle = '#ffe3a0';
      starPath(ctx, sx, sy, 5.2, 1.8, t * 2.5 + i, 4);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer(t) {
    const p = game.player;
    if (!p) return;
    if (p.dead) {
      if (p.deadT >= 0.45) return;
    }
    let alphaBase = 1;
    if (p.dead) alphaBase = clamp01(1 - p.deadT / 0.45);
    else if (p.invuln > 0 && game.state === 'playing') alphaBase = 0.58 + 0.36 * Math.sin(t * 32);

    let extraRot = 0;
    let lift = 0;
    if (p.dead) {
      extraRot = smoothOut(clamp01(p.deadT / 0.45)) * 1.3;
      lift = -10 * clamp01(p.deadT / 0.45);
    } else if (p.stun > 0) {
      const kp = p.knockDur > 0 ? clamp01(p.knockT / Math.max(0.001, p.knockDur)) : 1;
      if (kp < 1) {
        /* 擊飛：身體翻滾一圈 */
        extraRot = TAU * smoothOut(kp);
        lift = -16 * Math.sin(kp * PI);
      } else {
        extraRot = 0.38 + Math.sin(t * 27) * 0.035;
        lift = 0;
      }
    } else if (p.dashT > 0) {
      extraRot = 0.18;
    }
    const bob = (p.isMoving && !p.charging ? Math.sin(p.walkPhase) * 1.2 : Math.sin(t * 2.2) * 0.8) + (p.charging ? Math.sin(t * 24) * 0.5 : 0);

    /* 影子 */
    if (!p.dead || p.deadT < 0.45) {
      ctx.save();
      ctx.globalAlpha = alphaBase * 0.95;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(p.x + 2, p.y + 11, 17, 8, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y + lift + bob * 0.4);
    ctx.rotate(p.facing + PI / 2 + extraRot);
    if (p.dashT > 0) ctx.scale(1.04, 0.96);

    drawHeroSword(ctx);
    drawHeroCape(ctx, t, p);
    drawHeroBody(ctx, t);

    /* 持有的深淵壁壘（左臂） */
    if (game.shield.state === 'carried') {
      ctx.save();
      ctx.translate(-17, 5);
      ctx.rotate(-0.3 + Math.sin(t * 2.4) * 0.04);
      const sc = 0.56 + (p.charging ? 0.04 * Math.sin(t * 20) : 0);
      ctx.scale(sc, sc);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = p.charging ? 0.58 + 0.25 * Math.sin(t * 14) : 0.4;
      ctx.drawImage(glow.gold, -44, -44, 88, 88);
      ctx.restore();
      ART.drawShieldShape(ctx, 16);
      ctx.restore();
    }

    drawHeroHead(ctx, t);
    ctx.restore();

    /* 名牌與印記 */
    drawPlayerNameplate(t, p, p.dead ? alphaBase : 1);

    if (p.stun > 0 && !p.dead) {
      drawStunStars(p.x, p.y - 64, t, p.stun);
      drawWorldLabel(`暈眩 ${p.stun.toFixed(1)}s`, p.x, p.y - 84, '#ffd08a', 12.5, 1);
    }
  }

  /* =========================================================================
     世界提示 / 集氣瞄準線 / 準星
     ========================================================================= */
  function drawWorldPrompts(t) {
    if (game.state !== 'playing') return;
    const p = game.player;
    const b = game.boss;
    const s = game.shield;
    const goldSh = findGoldShuriken();

    if (!p.dead && p.stun <= 0) {
      if (p.charging) {
        drawKeyPrompt(`集氣中 ${Math.min(p.charge, CHARGE_TIME).toFixed(1)} / 1.2 秒`, p.x, p.y - 78, {
          key: 'Q', tone: 'gold', alpha: 0.97
        });
      } else if (s.state === 'carried') {
        const a = 0.78 + 0.22 * Math.sin(t * 5);
        drawKeyPrompt('按住 Q 集氣 1.2 秒', p.x, p.y - 78, { key: 'Q', tone: 'gold', alpha: a });
      } else if (p.blockingT > 0) {
        drawKeyPrompt('格擋中…', p.x, p.y - 78, { tone: 'gold', alpha: 0.95 });
      } else if (goldSh && s.state === 'none' && Math.hypot(goldSh.x - p.x, goldSh.y - p.y) < 275) {
        if (p.blockLock > 0) {
          drawKeyPrompt(`準備中 ${p.blockLock.toFixed(1)}s`, p.x, p.y - 78, { tone: 'muted', alpha: 0.92 });
        } else {
          const a = 0.72 + 0.28 * Math.sin(t * 9);
          drawKeyPrompt('按 G 格擋！', p.x, p.y - 78, { key: 'G', tone: 'gold', alpha: a });
        }
      }
    }

    if (b.state === 'stagger') {
      drawKeyPrompt(`原地失衡 ${b.stateT.toFixed(1)}s — 撿回盾牌再射`, b.x, b.y - 112, {
        tone: 'teal', small: true, pointer: false, alpha: 0.95
      });
    }
  }

  function drawAimLine(t) {
    const p = game.player;
    const s = game.shield;
    const b = game.boss;
    if (game.state !== 'playing' || !p.charging || s.state !== 'carried' || p.dead) return;

    const ang = getAimAngle();
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const prog = clamp01(p.charge / CHARGE_TIME);
    const pulse = 0.72 + 0.28 * Math.sin(t * 12);

    /* 場地邊界（盾牌中心的極限） */
    const wallT = rayCircleExit(p.x, p.y, dx, dy, ARENA.x, ARENA.y, ARENA.r - SHIELD_R - 2);
    let hitT = wallT;
    let hitBoss = false;

    /* 與 BOSS 圓形碰撞 */
    if (b.state !== 'dying' && b.hp > 0) {
      const R = bossHitRadius() + SHIELD_R - 4;
      const ocx = p.x - b.x;
      const ocy = p.y - b.y;
      const bq = ocx * dx + ocy * dy;
      const c = ocx * ocx + ocy * ocy - R * R;
      const disc = bq * bq - c;
      if (disc >= 0) {
        const tHit = -bq - Math.sqrt(disc);
        if (tHit > 0 && tHit < hitT) {
          hitT = tHit;
          hitBoss = true;
        }
      }
    }

    const endX = p.x + dx * hitT;
    const endY = p.y + dy * hitT;
    const startOff = 26;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    /* 帶狀輝光 */
    const gr = ctx.createLinearGradient(p.x, p.y, endX, endY);
    if (hitBoss) {
      gr.addColorStop(0, `rgba(255,242,200,${(0.3 + 0.26 * prog).toFixed(3)})`);
      gr.addColorStop(1, `rgba(255,232,166,${(0.78 * pulse).toFixed(3)})`);
    } else {
      gr.addColorStop(0, `rgba(255,218,132,${(0.24 + 0.22 * prog).toFixed(3)})`);
      gr.addColorStop(1, `rgba(255,202,112,${(0.48 * pulse).toFixed(3)})`);
    }
    ctx.strokeStyle = gr;
    ctx.lineWidth = 2.4 + 1.6 * prog;
    ctx.setLineDash([16, 11]);
    ctx.lineDashOffset = -t * 115;
    ctx.beginPath();
    ctx.moveTo(p.x + dx * startOff, p.y + dy * startOff);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 起始段亮線 */
    const coreEnd = Math.min(hitT - 8, 200);
    if (coreEnd > startOff + 8) {
      ctx.strokeStyle = `rgba(255,248,224,${(0.55 + 0.3 * prog).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x + dx * (startOff + 4), p.y + dy * (startOff + 4));
      ctx.lineTo(p.x + dx * coreEnd, p.y + dy * coreEnd);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    if (hitBoss) {
      /* 終點：命中 BOSS 的鎖定環 */
      ctx.strokeStyle = `rgba(255,244,204,${(0.86 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(endX, endY, 17 + 4 * Math.sin(t * 9), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(endX, endY, 25, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(endX, endY);
      ctx.rotate(t * 2.2);
      ctx.fillStyle = '#fff2c0';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = 'rgba(64,38,8,0.85)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    } else {
      /* 終點：撞牆 X */
      const xs = 10;
      ctx.strokeStyle = 'rgba(255,212,144,0.8)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(endX - xs, endY - xs);
      ctx.lineTo(endX + xs, endY + xs);
      ctx.moveTo(endX + xs, endY - xs);
      ctx.lineTo(endX - xs, endY + xs);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,224,160,0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(endX, endY, 20, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawCursor(t) {
    if (game.state !== 'playing' || !mouse.inside) return;
    const x = mouse.x;
    const y = mouse.y;
    const charging = game.player.charging;

    ctx.save();
    /* 底層暗影，確保亮背景也看得見 */
    ctx.fillStyle = 'rgba(5,4,7,0.42)';
    ctx.beginPath();
    ctx.arc(x, y, charging ? 18 : 14, 0, TAU);
    ctx.fill();

    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    if (charging) {
      ctx.save();
      ctx.rotate(t * 0.8);
      ctx.strokeStyle = 'rgba(255,230,156,0.96)';
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(0, 0, 13, k * (PI / 2) + 0.25, k * (PI / 2) + (PI / 2) - 0.25);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-10, 0);
      ctx.moveTo(20, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -20);
      ctx.lineTo(0, -10);
      ctx.moveTo(0, 20);
      ctx.lineTo(0, 10);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,247,220,0.98)';
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(247,228,184,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(0, -7);
      ctx.moveTo(0, 7);
      ctx.lineTo(0, 13);
      ctx.moveTo(-13, 0);
      ctx.lineTo(-7, 0);
      ctx.moveTo(7, 0);
      ctx.lineTo(13, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,236,0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /* =========================================================================
     全畫面遮罩與閃光
     ========================================================================= */
  function drawVignetteFlash(t) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ART.vignetteCanvas, 0, 0, W, H);

    /* 四層印記：危險邊緣脈動 */
    if (game.state === 'playing' && game.player && game.player.marks >= 4 && !game.player.dead) {
      const a = 0.16 + 0.09 * Math.sin(t * 5.2);
      const gr = ctx.createRadialGradient(ARENA.x, ARENA.y, 215, ARENA.x, ARENA.y, 900);
      gr.addColorStop(0, 'rgba(160,20,36,0)');
      gr.addColorStop(0.6, 'rgba(160,20,36,0)');
      gr.addColorStop(1, `rgba(186,28,44,${a.toFixed(3)})`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }

    if (game.flashRed > 0.003) {
      ctx.fillStyle = `rgba(156,20,34,${Math.min(0.62, game.flashRed * 1.15).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (game.flashGold > 0.003) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,205,110,${Math.min(0.55, game.flashGold * 0.85).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (game.flashWhite > 0.003) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,248,232,${Math.min(0.8, game.flashWhite * 0.9).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  /* =========================================================================
     小地圖
     ========================================================================= */
  function drawMinimap(t) {
    if (!mm) return;
    const cxm = 200;
    const cym = 190;
    const mapR = 80;
    const sc = mapR / ARENA.r;
    const mx = (x) => cxm + (x - ARENA.x) * sc;
    const my = (y) => cym + (y - ARENA.y) * sc;

    mm.setTransform(1, 0, 0, 1, 0, 0);
    mm.globalAlpha = 1;
    mm.globalCompositeOperation = 'source-over';
    mm.clearRect(0, 0, 400, 368);

    /* 底圖 */
    const bg = mm.createRadialGradient(cxm, cym, 8, cxm, cym, 210);
    bg.addColorStop(0, '#1d1516');
    bg.addColorStop(0.62, '#0d0a0d');
    bg.addColorStop(1, '#050408');
    mm.fillStyle = bg;
    mm.fillRect(0, 0, 400, 368);

    mm.strokeStyle = 'rgba(202,164,100,0.055)';
    mm.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const p = 40 + i * 46;
      mm.beginPath();
      mm.moveTo(p, 0);
      mm.lineTo(p, 368);
      mm.moveTo(0, p);
      mm.lineTo(400, p);
      mm.stroke();
    }

    /* 祭壇外框 */
    mm.strokeStyle = 'rgba(204,164,102,0.18)';
    mm.lineWidth = 7;
    mm.beginPath();
    mm.arc(cxm, cym, 85, 0, TAU);
    mm.stroke();
    mm.strokeStyle = 'rgba(212,172,108,0.56)';
    mm.lineWidth = 2.2;
    mm.beginPath();
    mm.arc(cxm, cym, 82, 0, TAU);
    mm.stroke();

    mm.save();
    mm.beginPath();
    mm.arc(cxm, cym, 80, 0, TAU);
    mm.fillStyle = 'rgba(20,13,16,0.95)';
    mm.fill();
    mm.clip();

    /* 法陣示意 */
    mm.strokeStyle = 'rgba(226,72,104,0.34)';
    mm.lineWidth = 1.2;
    mm.beginPath();
    mm.arc(cxm, cym, 77, 0, TAU);
    mm.stroke();
    mm.beginPath();
    mm.arc(cxm, cym, 65, 0, TAU);
    mm.stroke();
    mm.strokeStyle = 'rgba(226,72,104,0.3)';
    mm.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = -PI / 2 + (k * TAU) / 7;
      if (k === 0) mm.moveTo(cxm + Math.cos(a) * 68, cym + Math.sin(a) * 68);
      else mm.lineTo(cxm + Math.cos(a) * 68, cym + Math.sin(a) * 68);
    }
    mm.closePath();
    mm.moveTo(cxm + Math.cos(-PI / 2) * 68, cym + Math.sin(-PI / 2) * 68);
    for (let k = 1; k < 7; k++) {
      const a = -PI / 2 + ((k * 3) % 7) * (TAU / 7);
      mm.lineTo(cxm + Math.cos(a) * 68, cym + Math.sin(a) * 68);
    }
    mm.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      mm.beginPath();
      mm.arc(cxm + Math.cos(a) * 57, cym + Math.sin(a) * 57, 15, 0, TAU);
      mm.stroke();
    }

    /* --- 長槍預警帶 --- */
    for (let i = 0; i < game.spearWarns.length; i++) {
      const w = game.spearWarns[i];
      const urgent = w.timer < 0.35 ? 0.6 + 0.4 * Math.abs(Math.sin(t * 20)) : 1;
      mm.strokeStyle = `rgba(255,128,90,${(0.78 * urgent).toFixed(3)})`;
      mm.lineWidth = 6.5;
      mm.lineCap = 'butt';
      mm.beginPath();
      mm.moveTo(mx(w.entryX), my(w.entryY));
      mm.lineTo(mx(w.exitX), my(w.exitY));
      mm.stroke();
      mm.strokeStyle = `rgba(255,226,178,${(0.62 * urgent).toFixed(3)})`;
      mm.lineWidth = 1.4;
      mm.setLineDash([4, 4]);
      mm.beginPath();
      mm.moveTo(mx(w.entryX), my(w.entryY));
      mm.lineTo(mx(w.exitX), my(w.exitY));
      mm.stroke();
      mm.setLineDash([]);
    }

    /* --- 飛行長槍 --- */
    mm.strokeStyle = 'rgba(255,234,176,0.92)';
    mm.lineWidth = 2.8;
    mm.lineCap = 'round';
    for (let i = 0; i < game.lances.length; i++) {
      const l = game.lances[i];
      const lx = mx(l.x);
      const ly = my(l.y);
      mm.beginPath();
      mm.moveTo(lx - l.dirx * 18, ly - l.diry * 18);
      mm.lineTo(lx + l.dirx * 8, ly + l.diry * 8);
      mm.stroke();
    }

    /* --- 守衛戳刺預告 --- */
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      if (g.state === 'windup' || g.state === 'thrust') {
        const strong = g.state === 'thrust' ? 0.95 : 0.5 + 0.35 * (1 - g.stateT / g.stateMax);
        mm.strokeStyle = `rgba(247,170,90,${strong.toFixed(3)})`;
        mm.lineWidth = 5;
        mm.lineCap = 'round';
        mm.beginPath();
        mm.moveTo(mx(g.x), my(g.y));
        mm.lineTo(mx(g.x + g.ix * GUARD_REACH), my(g.y + g.iy * GUARD_REACH));
        mm.stroke();
      }
    }

    /* --- 黃金手裡劍路徑 --- */
    const gs = findGoldShuriken();
    if (gs) {
      const sp = Math.hypot(gs.vx, gs.vy) || 1;
      const dx = gs.vx / sp;
      const dy = gs.vy / sp;
      const ex = rayCircleExit(gs.x, gs.y, dx, dy, ARENA.x, ARENA.y, ARENA.r - 2);
      mm.strokeStyle = 'rgba(255,214,112,0.78)';
      mm.lineWidth = 3.4;
      mm.lineCap = 'round';
      mm.beginPath();
      mm.moveTo(mx(gs.x), my(gs.y));
      mm.lineTo(mx(gs.x + dx * ex), my(gs.y + dy * ex));
      mm.stroke();
    }

    /* --- 普通/黃金手裡劍 --- */
    for (let i = 0; i < game.shurikens.length; i++) {
      const sh = game.shurikens[i];
      if (!sh.alive) continue;
      const sx = mx(sh.x);
      const sy = my(sh.y);
      if (sh.golden) {
        mm.fillStyle = '#ffe08a';
        mm.beginPath();
        mm.arc(sx, sy, 4.6, 0, TAU);
        mm.fill();
        mm.strokeStyle = `rgba(255,236,170,${(0.65 + 0.3 * Math.sin(t * 8)).toFixed(3)})`;
        mm.lineWidth = 1.6;
        mm.beginPath();
        mm.arc(sx, sy, 8, 0, TAU);
        mm.stroke();
      } else {
        mm.fillStyle = 'rgba(218,232,244,0.88)';
        mm.beginPath();
        mm.arc(sx, sy, 1.9, 0, TAU);
        mm.fill();
      }
    }

    /* --- 深淵壁壘 --- */
    const s = game.shield;
    if (s.state === 'ground') {
      const sx = mx(s.x);
      const sy = my(s.y);
      mm.save();
      mm.translate(sx, sy);
      mm.rotate(PI / 4);
      mm.fillStyle = '#ffd674';
      mm.strokeStyle = '#fff2c4';
      mm.lineWidth = 1.2;
      mm.fillRect(-3.8, -3.8, 7.6, 7.6);
      mm.strokeRect(-3.8, -3.8, 7.6, 7.6);
      mm.restore();
      mm.strokeStyle = `rgba(255,222,142,${(0.55 + 0.3 * Math.sin(t * 6)).toFixed(3)})`;
      mm.lineWidth = 1.6;
      mm.beginPath();
      mm.arc(sx, sy, 9 + 2 * Math.sin(t * 6), 0, TAU);
      mm.stroke();
    } else if (s.state === 'flying') {
      const sx = mx(s.x);
      const sy = my(s.y);
      const ux = s.vx / SHIELD_SPEED;
      const uy = s.vy / SHIELD_SPEED;
      mm.strokeStyle = 'rgba(255,226,146,0.62)';
      mm.lineWidth = 3;
      mm.lineCap = 'round';
      mm.beginPath();
      mm.moveTo(sx - ux * 20, sy - uy * 20);
      mm.lineTo(sx, sy);
      mm.stroke();
      mm.fillStyle = '#ffe59e';
      mm.beginPath();
      mm.arc(sx, sy, 4.2, 0, TAU);
      mm.fill();
    }

    /* --- BOSS 危險圈與本體 --- */
    const b = game.boss;
    const p = game.player;
    if (b && b.state !== 'dying') {
      const bx = mx(b.x);
      const by = my(b.y);
      /* 危險圈 */
      const dr = (bossHitRadius() + p.r) * sc;
      mm.fillStyle = b.state === 'spin' ? 'rgba(220,50,56,0.2)' : 'rgba(220,50,56,0.09)';
      mm.beginPath();
      mm.arc(bx, by, dr, 0, TAU);
      mm.fill();
      mm.strokeStyle = b.state === 'spin' ? 'rgba(255,132,100,0.95)' : 'rgba(255,108,104,0.62)';
      mm.lineWidth = b.state === 'spin' ? 2.8 : 2;
      mm.beginPath();
      mm.arc(bx, by, dr, 0, TAU);
      mm.stroke();
      if (b.state === 'spinTele') {
        mm.strokeStyle = `rgba(255,214,150,${(0.65 + 0.3 * Math.sin(t * 16)).toFixed(3)})`;
        mm.lineWidth = 2;
        mm.setLineDash([5, 4]);
        mm.beginPath();
        mm.arc(bx, by, (BOSS_R_SPIN + p.r + 2) * sc, 0, TAU);
        mm.stroke();
        mm.setLineDash([]);
      }
      if (b.state === 'stagger') {
        mm.strokeStyle = 'rgba(128,226,236,0.85)';
        mm.lineWidth = 2;
        mm.setLineDash([4, 4]);
        mm.beginPath();
        mm.arc(bx, by, 13, 0, TAU);
        mm.stroke();
        mm.setLineDash([]);
      }
      /* 本體 */
      mm.fillStyle = '#4a1427';
      mm.beginPath();
      mm.arc(bx, by, 8, 0, TAU);
      mm.fill();
      mm.fillStyle = b.phase === 2 ? '#ff7d60' : '#c073ef';
      mm.beginPath();
      mm.arc(bx, by, 5, 0, TAU);
      mm.fill();
      mm.strokeStyle = 'rgba(255,228,174,0.85)';
      mm.lineWidth = 1.2;
      mm.stroke();
    }

    /* --- 守衛 --- */
    for (let i = 0; i < game.guards.length; i++) {
      const g = game.guards[i];
      const gx = mx(g.x);
      const gy = my(g.y);
      let col = '#c99758';
      let gr = 3.2;
      if (g.state === 'windup') {
        col = '#ffc270';
        gr = 4;
      } else if (g.state === 'thrust') {
        col = '#fff0c0';
        gr = 4.4;
      } else if (g.state === 'recover') {
        col = '#8c7b68';
      }
      mm.fillStyle = col;
      mm.beginPath();
      mm.arc(gx, gy, gr, 0, TAU);
      mm.fill();
      mm.strokeStyle = 'rgba(12,8,8,0.8)';
      mm.lineWidth = 1;
      mm.stroke();
    }

    /* --- 玩家 --- */
    if (p && !p.dead) {
      const px = mx(p.x);
      const py = my(p.y);
      if (s.state === 'carried') {
        mm.fillStyle = '#ffd674';
        mm.save();
        mm.translate(px + Math.cos(p.facing + 2.2) * 9, py + Math.sin(p.facing + 2.2) * 9);
        mm.rotate(PI / 4);
        mm.fillRect(-3, -3, 6, 6);
        mm.restore();
      }
      mm.save();
      mm.translate(px, py);
      mm.rotate(p.facing);
      mm.fillStyle = p.stun > 0 ? '#ffd08a' : '#9ceff8';
      mm.strokeStyle = 'rgba(4,24,30,0.95)';
      mm.lineWidth = 1.5;
      mm.beginPath();
      mm.moveTo(9.5, 0);
      mm.lineTo(-6, -5.4);
      mm.lineTo(-2.8, 0);
      mm.lineTo(-6, 5.4);
      mm.closePath();
      mm.fill();
      mm.stroke();
      mm.restore();
    }

    mm.restore(); /* clip */

    /* 外框與方位 */
    mm.strokeStyle = 'rgba(222,184,118,0.72)';
    mm.lineWidth = 1.5;
    mm.beginPath();
    mm.arc(cxm, cym, 80, 0, TAU);
    mm.stroke();

    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2;
      mm.fillStyle = 'rgba(222,184,118,0.55)';
      mm.beginPath();
      mm.arc(cxm + Math.cos(a) * 91, cym + Math.sin(a) * 91, 2.1, 0, TAU);
      mm.fill();
    }
    mm.fillStyle = 'rgba(238,206,150,0.92)';
    mm.font = `700 19px Georgia, serif`;
    mm.textAlign = 'center';
    mm.textBaseline = 'middle';
    mm.fillText('N', cxm, 42);
    mm.strokeStyle = 'rgba(226,186,118,0.62)';
    mm.lineWidth = 1.6;
    mm.beginPath();
    mm.moveTo(cxm, 58);
    mm.lineTo(cxm - 5, 68);
    mm.lineTo(cxm, 64);
    mm.lineTo(cxm + 5, 68);
    mm.closePath();
    mm.stroke();
  }

  /* =========================================================================
     主渲染
     ========================================================================= */
  function render(t) {
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round';

    ctx.save();
    if (game.shake > 0.08) {
      ctx.translate(rand(-1, 1) * game.shake * 0.72, rand(-1, 1) * game.shake * 0.72);
    }

    ctx.drawImage(ART.floorCanvas, 0, 0, W, H);
    drawDynamicFloor(t);
    drawFloorTelegraphs(t);
    drawGroundShield(t);
    drawPlayerGroundFx(t);
    drawParticles(true, t);
    drawGuards(t);
    drawBoss(t);
    drawShurikens(t);
    drawEdgeLances(t);
    drawPlayer(t);
    drawFlyingShield(t);
    drawParticles(false, t);
    drawRings(t);
    drawTexts(t);
    drawWorldPrompts(t);
    drawAimLine(t);

    ctx.restore();

    drawVignetteFlash(t);
    drawCursor(t);
    drawMinimap(t);
  }

  /* =========================================================================
     主迴圈
     ========================================================================= */
  function loop(now) {
    requestAnimationFrame(loop);
    if (game.state === 'paused') return;

    const prev = game.lastFrame || now;
    let raw = (now - prev) / 1000;
    game.lastFrame = now;
    if (!(raw > 0)) raw = 0;
    if (raw > 0.05) raw = 0.05;

    const state = game.state;
    if (state === 'playing') {
      game.clock += raw;
      if (game.hitstop > 0) {
        let remain = raw;
        game.hitstop -= raw;
        /* 頓幀期間只推進殘留特效 */
        while (remain > 0 && game.hitstop > 0) {
          const step = Math.min(remain, 0.016);
          updateEffects(step * 0.45);
          updateAmbient(step * 0.55, 0.5);
          remain -= step;
        }
      } else {
        updatePlaying(raw);
      }
    } else if (state === 'ending') {
      game.clock += raw;
      updateEnding(raw);
    } else if (state === 'menu') {
      game.clock += raw;
      updateMenu(raw);
    } else if (state === 'over') {
      game.clock += raw;
      updateOver(raw);
    }

    if (game.state !== 'paused') {
      render(game.clock);
      updateHudDom(false);
    }
  }

  /* =========================================================================
     事件綁定與初始化
     ========================================================================= */
  function fitStage() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  }

  function bindUi() {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', fitStage);
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        onBlur();
        if (game.state === 'playing') pauseGame();
      }
    });

    const btnStart = $('btn-start');
    if (btnStart) {
      btnStart.addEventListener('click', () => {
        sfx.setMuted(settings.muted);
        sfx.ensure();
        startGame();
      });
    }

    document.querySelectorAll('[data-walk]').forEach((btn) => {
      btn.addEventListener('click', () => setWalkButton(Number(btn.dataset.walk)));
    });

    [UI.menuSound, UI.pauseSound].forEach((btn) => {
      if (btn) {
        btn.addEventListener('click', () => {
          toggleSound();
        });
      }
    });

    const bindClick = (id, fn) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.preventDefault();
        fn();
      });
    };

    bindClick('btn-resume', () => resumeGame());
    bindClick('btn-pause-restart', () => {
      sfx.uiClick();
      startGame();
    });
    bindClick('btn-pause-menu', () => {
      sfx.uiClick();
      enterMenu();
    });
    bindClick('btn-retry', () => {
      sfx.ensure();
      startGame();
    });
    bindClick('btn-result-menu', () => {
      sfx.uiClick();
      enterMenu();
    });
  }

  function init() {
    fitStage();
    sfx.setMuted(settings.muted);
    bindUi();
    enterMenu();
    game.lastFrame = performance.now();
    requestAnimationFrame(loop);
  }

  /* =========================================================================
     除錯 / 自動測試介面（只有 ?debug=1 時啟用）
     ========================================================================= */
  if (DEBUG) {
    const api = {
      game,
      settings,
      best,
      mouse,
      get walking() {
        return walking;
      },
      start: startGame,
      menu: enterMenu,
      pause: pauseGame,
      resume: resumeGame,
      teleport(x, y) {
        const p = game.player;
        const c = clampToArena(x, y, ARENA.r - p.r - 2);
        p.x = c[0];
        p.y = c[1];
      },
      setMouse(x, y) {
        mouse.x = clamp(x, 0, W);
        mouse.y = clamp(y, 0, H);
      },
      forceVolley(idx) {
        const b = game.boss;
        b.nextPattern = idx;
        executeVolley(getCfg());
      },
      forceSpin() {
        startSpinTele(getCfg());
      },
      spawnGolden(x, y, vx, vy) {
        const sp = Math.hypot(vx, vy) || 150;
        const ang = Math.atan2(vy, vx);
        const sh = makeShuriken(x, y, ang, sp, {});
        sh.golden = true;
        sh.r = GOLD_R;
        sh.speed = sp;
        sh.vx = vx;
        sh.vy = vy;
        sh.spin = 10.5;
        sh.rot = ang;
        sh.goldTurnX = x;
        sh.goldTurnY = y;
        game.shurikens.push(sh);
        game.gold.active = true;
        game.gold.shurikenId = sh.id;
        return sh.id;
      },
      giveShield() {
        const s = game.shield;
        s.state = 'carried';
        s.x = game.player.x;
        s.y = game.player.y;
        s.age = 0;
        s.dropT = 0;
      },
      dropShield(x, y) {
        const s = game.shield;
        s.state = 'ground';
        s.x = x;
        s.y = y;
        s.vx = 0;
        s.vy = 0;
        s.age = 0;
        s.dropT = 0;
      },
      spawnSpear(side, lane) {
        const cfg = getCfg();
        const r = ARENA.r - 2;
        let entryX;
        let entryY;
        let exitX;
        let exitY;
        let dirx;
        let diry;
        const vertical = side === 'top' || side === 'bottom';
        if (vertical) {
          const x = clamp(lane, ARENA.x - 280, ARENA.x + 280);
          const dy = Math.sqrt(Math.max(1, r * r - (x - ARENA.x) * (x - ARENA.x)));
          if (side === 'top') {
            entryX = x;
            entryY = ARENA.y - dy;
            exitX = x;
            exitY = ARENA.y + dy;
            dirx = 0;
            diry = 1;
          } else {
            entryX = x;
            entryY = ARENA.y + dy;
            exitX = x;
            exitY = ARENA.y - dy;
            dirx = 0;
            diry = -1;
          }
        } else {
          const y = clamp(lane, ARENA.y - 250, ARENA.y + 250);
          const dx = Math.sqrt(Math.max(1, r * r - (y - ARENA.y) * (y - ARENA.y)));
          if (side === 'left') {
            entryX = ARENA.x - dx;
            entryY = y;
            exitX = ARENA.x + dx;
            exitY = y;
            dirx = 1;
            diry = 0;
          } else {
            entryX = ARENA.x + dx;
            entryY = y;
            exitX = ARENA.x - dx;
            exitY = y;
            dirx = -1;
            diry = 0;
          }
        }
        game.spearWarns.push({
          id: ++game.ids,
          side,
          dirx,
          diry,
          entryX,
          entryY,
          exitX,
          exitY,
          chord: Math.hypot(exitX - entryX, exitY - entryY),
          lane,
          timer: cfg.spearWarn,
          total: cfg.spearWarn,
          launched: false
        });
        return true;
      },
      clearField() {
        clearFieldForBossHit();
      },
      snap() {
        const b = game.boss;
        const p = game.player;
        const s = game.shield;
        return JSON.parse(
          JSON.stringify({
            state: game.state,
            clock: game.clock,
            elapsed: game.elapsed,
            hitstop: game.hitstop,
            boss: { x: b.x, y: b.y, hp: b.hp, phase: b.phase, state: b.state, stateT: b.stateT, attackCd: b.attackCd },
            player: {
              x: p.x, y: p.y, marks: p.marks, stun: p.stun, charging: p.charging, charge: p.charge,
              dashCd: p.dashCd, dashT: p.dashT, blockingT: p.blockingT, blockLock: p.blockLock,
              invuln: p.invuln, ccImmune: p.ccImmune, dead: p.dead, facing: p.facing
            },
            shield: { state: s.state, x: s.x, y: s.y, flightAge: s.flightAge },
            gold: { active: game.gold.active, cooldown: game.gold.cooldown },
            stats: game.stats,
            counts: {
              shurikens: game.shurikens.length,
              goldShurikens: game.shurikens.filter((x) => x.alive && x.golden).length,
              spearWarns: game.spearWarns.length,
              lances: game.lances.length,
              guardsWindup: game.guards.filter((g) => g.state === 'windup').length,
              particles: game.particles.length
            },
            overlay: {
              menu: !menuOverlay.classList.contains('hidden'),
              pause: !pauseOverlay.classList.contains('hidden'),
              result: !resultOverlay.classList.contains('hidden'),
              resultClass: resultOverlay.className,
              title: UI.resultTitle.textContent,
              desc: UI.resultDesc.textContent,
              kicker: UI.resultKicker.textContent
            },
            callout: calloutEl.classList.contains('show') ? calloutTextEl.textContent : '',
            hud: {
              timer: UI.timer.textContent,
              markCount: UI.markCount.textContent,
              shield: UI.shieldState.textContent,
              step: UI.objStep.textContent,
              qStatus: UI.qStatus.textContent,
              gStatus: UI.gStatus.textContent,
              bossHits: UI.bossHits.textContent,
              qClass: UI.slotQ.className,
              gClass: UI.slotG.className,
              coreClass: UI.bulwarkCore.className,
              dashStatus: UI.dashStatus.textContent
            }
          })
        );
      }
    };
    window.__abyss = api;
  }

  init();
})();
