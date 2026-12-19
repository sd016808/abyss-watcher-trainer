// Entry: PixiJS application, layer setup, input mapping and the frame loop.
import { Application, Container, Sprite, Texture } from 'pixi.js';
import { Canvas, buildAtlas, rgba } from './gfx.js';
import { loadFonts, textFrame, textCacheSize, FONTS } from './text.js';
import { loadSfx, unlockAudio } from './audio.js';
import { Game, W, H, WORLD_ZOOM } from './game.js';
import { v2 } from './math.js';
import { fetchBytes, fetchQuiet, fetchImage, setStage, bootDone, bootError } from './loader.js';
import { draw_world, draw_guards, draw_screen_fx } from './world_draw.js';
import { draw_hud, draw_cast_bar, draw_overlays } from './ui_draw.js';

const params = new URLSearchParams(location.search);
const flag = (k, d) => (params.has(k) ? params.get(k) : d);

async function boot() {
  // start every download at once (the bar counts their bytes), and set up the renderer meanwhile
  setStage('下載素材', 0);
  const images = {};
  const downloads = Promise.all([
    loadFonts(fetchBytes),
    ...['bg_stage.webp', 'disc_white.png', 'disc_gold.png'].map(async (n) => {
      images['assets/' + n] = await fetchImage('assets/' + n);
    }),
  ]);
  const app = new Application();
  const pref = flag('renderer', 'webgl') === 'webgpu' ? 'webgpu' : 'webgl';
  await app.init({
    preference: pref,
    antialias: flag('aa', '1') !== '0',
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
    resizeTo: window,
    background: 0x030203,
    powerPreference: 'high-performance',
    hello: false,
  });
  await downloads;
  // sounds are not needed to show the menu: fetch them in the background once the rest is in
  loadSfx(fetchQuiet).catch((e) => console.warn('sfx', e));
  setStage('準備畫面', 0.4);
  await buildAtlas(async (src) => images[src]);
  const bgTex = Texture.from(images['assets/bg_stage.webp']);
  document.body.appendChild(app.canvas);
  app.stage.eventMode = 'none';
  app.stage.interactiveChildren = false;

  const game = new Game();
  window.__game = game;
  if (flag('hitstop', '1') === '0') game.hitstop_on = false;
  const showPerf = flag('perf', '0') === '1';

  // ---- scene graph: root (letterboxed 1600x900) > world (zoom + shake) + screen layers ----
  const root = new Container();
  app.stage.addChild(root);
  const world = new Container();
  world.scale.set(WORLD_ZOOM);
  root.addChild(world);
  const bg = new Sprite(bgTex);
  bg.position.set(-24, -24);
  bg.width = 1648;
  bg.height = 948;
  world.addChild(bg);

  let rootScale = 1;
  const dpr = () => app.renderer.resolution;
  const worldTS = () => rootScale * dpr() * WORLD_ZOOM;
  const screenTS = () => rootScale * dpr();
  const guardCv = new Canvas({ textScale: worldTS });
  const worldCv = new Canvas({ textScale: worldTS });
  const fxCv = new Canvas({ textScale: screenTS });
  const hudCv = new Canvas({ deferText: true, textScale: screenTS });
  const ovCv = new Canvas({ deferText: true, textScale: screenTS });
  world.addChild(guardCv.container, worldCv.container);
  root.addChild(fxCv.container, hudCv.container, ovCv.container);

  let offX = 0;
  let offY = 0;
  function layout() {
    const sw = app.screen.width;
    const sh = app.screen.height;
    rootScale = Math.min(sw / W, sh / H);
    offX = Math.round((sw - W * rootScale) * 0.5);
    offY = Math.round((sh - H * rootScale) * 0.5);
    root.scale.set(rootScale);
    root.position.set(offX, offY);
  }
  layout();
  app.renderer.on('resize', layout);

  // clip to the 16:9 area (Godot keep-aspect shows black bars)
  const mask = new Canvas();
  mask.begin();
  mask.rect(0, 0, W, H, rgba(1, 1, 1, 1));
  mask.end();
  root.addChild(mask.container);
  root.mask = mask.container;

  // ---- input ----
  const toLogical = (e) => {
    const r = app.canvas.getBoundingClientRect();
    return v2((e.clientX - r.left - offX) / rootScale, (e.clientY - r.top - offY) / rootScale);
  };
  const cv = app.canvas;
  cv.tabIndex = 0;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => game.on_mouse_move(toLogical(e)));
  cv.addEventListener('mousedown', (e) => {
    unlockAudio();
    cv.focus();
    const btn = e.button === 0 ? 1 : e.button === 2 ? 2 : 0;
    if (btn) game.on_mouse_button(btn, true, toLogical(e));
    e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => {
    const btn = e.button === 0 ? 1 : e.button === 2 ? 2 : 0;
    if (btn) game.on_mouse_button(btn, false, toLogical(e));
  });
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    if (game.on_key(e.code, true, e.repeat)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (game.on_key(e.code, false, false)) e.preventDefault();
  });
  window.addEventListener('blur', () => game.on_blur());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.on_blur();
  });

  const CURSORS = {
    aim: 'url(assets/cursor.png) 24 24, crosshair',
    charge: 'url(assets/cursor_charge.png) 24 24, crosshair',
    default: 'default',
  };
  game.onCursor = (kind) => {
    cv.style.cursor = CURSORS[kind] || 'default';
  };
  game.onCursor(game._cursor_kind || 'default');

  // ---- draw-call counter (WebGL only) for the perf overlay / benchmark ----
  let drawCalls = 0;
  let drawCallsLast = 0;
  const gl = app.renderer.gl;
  if (gl) {
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = gl[fn];
      if (!orig) continue;
      gl[fn] = function (...a) {
        drawCalls++;
        return orig.apply(this, a);
      };
    }
  }

  // ---- perf stats (same shape as the Godot build's window.__perf) ----
  const frameMs = [];
  let perfT = 0;
  let procAcc = 0;
  let perfLast = null;
  const perfColor = rgba(0.6, 1, 0.7, 1);

  app.ticker.maxFPS = 0;
  let firstFrame = true;
  app.ticker.add((tk) => {
    const dt = tk.deltaMS / 1000;
    const t0 = performance.now();
    game.process(dt);

    world.position.copyFrom(game.world_position());

    guardCv.begin();
    draw_guards(guardCv, game);
    guardCv.end();

    worldCv.begin();
    draw_world(worldCv, game);
    worldCv.end();

    fxCv.begin();
    draw_screen_fx(fxCv, game);
    draw_cast_bar(fxCv, game);
    if (showPerf && perfLast) {
      const s = `${perfLast.fps.toFixed(0)} fps  p95 ${perfLast.frame_p95_ms.toFixed(1)}  max ${perfLast.frame_max_ms.toFixed(1)}  long ${perfLast.long_frames}  dc ${perfLast.draw_calls}  cpu ${perfLast.proc_ms.toFixed(2)}ms  ${app.renderer.name}`;
      fxCv.rect(6, H - 26, 560, 22, rgba(0, 0, 0, 0.6));
      fxCv.text(FONTS.mono, 12, H - 10, s, 12, perfColor);
    }
    fxCv.end();

    hudCv.begin();
    if (game.state !== 'menu') draw_hud(hudCv, game);
    hudCv.end();

    ovCv.begin();
    game.click_rects = {};
    draw_overlays(ovCv, game);
    ovCv.end();

    textFrame();
    if (firstFrame) {
      firstFrame = false;
      setStage('完成', 1);
      requestAnimationFrame(() => requestAnimationFrame(bootDone));
    }
    procAcc += performance.now() - t0;

    frameMs.push(tk.deltaMS);
    perfT += dt;
    drawCallsLast = drawCalls;
    drawCalls = 0;
    if (perfT >= 1) {
      const n = frameMs.length;
      const sorted = frameMs.slice().sort((a, b) => a - b);
      let long = 0;
      for (const ms of sorted) if (ms > 20) long++;
      perfLast = {
        fps: n / perfT,
        proc_ms: procAcc / Math.max(1, n),
        hud_ms_per_redraw: 0,
        draw_calls: drawCallsLast,
        frame_p95_ms: sorted[Math.floor(n * 0.95)] || 0,
        frame_max_ms: sorted[n - 1] || 0,
        long_frames: long,
        state: game.state,
        particles: game.particles.length,
        discs: game.shurikens.length,
        text_cache: textCacheSize(),
        renderer: app.renderer.name,
      };
      window.__perf = perfLast;
      frameMs.length = 0;
      perfT = 0;
      procAcc = 0;
    }
  });
}

boot().catch((e) => {
  console.error(e);
  bootError(e && e.message ? e.message : String(e));
});
