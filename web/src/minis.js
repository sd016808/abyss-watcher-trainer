// 3/4 top-down Lost Ark style miniatures (port of scripts/minis.gd). Everything is procedural.
import { hex, rgba, withA, lerpC, WHITE } from './gfx.js';
import { TAU, PI, clamp, lerp, smoothstep, fposmod } from './math.js';

export const CS = 0.5;
export const GS = 0.52;

// ---------------------------------------------------------------------------
// low-level shape helpers (point lists are [[x, y], ...] like the GDScript)
// ---------------------------------------------------------------------------
export function ep(cx, cy, rx, ry, rot = 0, n = 24) {
  const pts = new Array(n * 2);
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pts[i * 2] = cx + x * cr - y * sr;
    pts[i * 2 + 1] = cy + x * sr + y * cr;
  }
  return pts;
}
export function ell(cv, cx, cy, rx, ry, colr, rot = 0, n = 24) {
  cv.polygon(ep(cx, cy, rx, ry, rot, n), colr, true);
}
function flat(pts) {
  const out = new Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) {
    out[i * 2] = pts[i][0];
    out[i * 2 + 1] = pts[i][1];
  }
  return out;
}
export function col(cv, pts, colr) {
  cv.polygon(flat(pts), colr);
}
// vertical gradient polygon (vertex colours interpolated by Y)
export function gp(cv, pts, top, bottom) {
  let miny = 1e9;
  let maxy = -1e9;
  for (const p of pts) {
    if (p[1] < miny) miny = p[1];
    if (p[1] > maxy) maxy = p[1];
  }
  const span = Math.max(0.001, maxy - miny);
  const cols = pts.map((p) => lerpC(top, bottom, clamp((p[1] - miny) / span, 0, 1)));
  cv.polygonColors(flat(pts), cols);
}
export function ln(cv, ax, ay, bx, by, colr, w = 1.4) {
  cv.line(ax, ay, bx, by, colr, w);
}
export function pl(cv, pts, colr, w = 1.3, closed = true) {
  const f = flat(pts);
  if (closed) f.push(pts[0][0], pts[0][1]);
  cv.polyline(f, colr, w);
}
export function diam(cv, cx, cy, rx, ry, colr) {
  cv.polygon([cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy], colr, true);
}
export function star_pts(cx, cy, outer, inner, points = 4, rot = 0) {
  const arr = [];
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (PI * i) / points;
    const r = i % 2 === 0 ? outer : inner;
    arr.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return arr;
}

// ---------------------------------------------------------------------------
// Shield icon (drawn at local origin, caller sets transform)
// ---------------------------------------------------------------------------
const SH_RIM = hex('1c1008');
const SH_TOP = hex('ffeab4');
const SH_BOT = hex('9f641c');
const SH_PANEL = hex('3b2510');
const SH_LUG = hex('d9a544');
const SH_CREST = hex('ffe7a8');
const SH_CREST_L = hex('6c4616');
const SH_GEM = hex('ffe08a');
const SH_GEM_IN = hex('7c4a13');
export function draw_shield_local(cv, s, glow_amt = 0) {
  const outer = [[0, -1.05 * s], [0.86 * s, -0.72 * s], [0.9 * s, 0.02 * s], [0.64 * s, 0.68 * s], [0, 1.12 * s],
    [-0.64 * s, 0.68 * s], [-0.9 * s, 0.02 * s], [-0.86 * s, -0.72 * s]];
  col(cv, outer, SH_RIM);
  const body = [[0, -0.95 * s], [0.77 * s, -0.64 * s], [0.8 * s, 0.02 * s], [0.56 * s, 0.6 * s], [0, 1.0 * s],
    [-0.56 * s, 0.6 * s], [-0.8 * s, 0.02 * s], [-0.77 * s, -0.64 * s]];
  gp(cv, body, lerpC(SH_TOP, WHITE, glow_amt * 0.4), SH_BOT);
  const inner = [[0, -0.64 * s], [0.52 * s, -0.43 * s], [0.54 * s, 0], [0.37 * s, 0.4 * s], [0, 0.68 * s],
    [-0.37 * s, 0.4 * s], [-0.54 * s, 0], [-0.52 * s, -0.43 * s]];
  col(cv, inner, SH_PANEL);
  pl(cv, inner, rgba(1, 0.92, 0.72, 0.7), Math.max(1, s * 0.06));
  for (const sgn of [-1, 1]) {
    col(cv, [[sgn * 0.68 * s, -0.6 * s], [sgn * 1.23 * s, -0.82 * s], [sgn * 1.04 * s, -0.3 * s], [sgn * 0.86 * s, -0.42 * s]], SH_LUG);
    pl(cv, [[sgn * 0.68 * s, -0.6 * s], [sgn * 1.23 * s, -0.82 * s], [sgn * 1.04 * s, -0.3 * s]], rgba(1, 0.94, 0.75, 0.75), Math.max(0.9, s * 0.05));
  }
  diam(cv, 0, -1.06 * s, 0.16 * s, 0.26 * s, SH_CREST);
  pl(cv, [[0, -1.32 * s], [0.16 * s, -1.06 * s], [0, -0.8 * s], [-0.16 * s, -1.06 * s]], SH_CREST_L, Math.max(0.9, s * 0.06));
  diam(cv, 0, 0.02 * s, 0.23 * s, 0.3 * s, SH_GEM);
  diam(cv, 0, 0.02 * s, 0.11 * s, 0.15 * s, SH_GEM_IN);
  pl(cv, [[-0.55 * s, -0.56 * s], [-0.2 * s, -0.76 * s], [0, -0.8 * s]], rgba(1, 1, 0.92, 0.72), Math.max(1, s * 0.08), false);
}

// ===========================================================================
// PLAYER — silver-blue knight with teal cloak
// ===========================================================================
const P = {
  cloakT: hex('1f586a'), cloakB: hex('081c28'), blade: hex('eaf9ff'), bladeEdge: hex('8fd3e2'), guardD: hex('6b4314'), guardL: hex('f6d489'),
  legT: hex('bfd6e3'), legB: hex('3a5568'), knee: hex('e8f6fb'), kneeIn: hex('7ea3b7'), bootT: hex('263b49'), bootB: hex('0f1c25'),
  tasT: hex('5f8197'), tasB: hex('243b4c'), torsoT: hex('e1f1f8'), torsoB: hex('3d596c'), collar: hex('f1cd81'),
  gemD: hex('5f3a12'), gem: hex('b9f4ff'), belt: hex('1d303d'), buckle: hex('edc272'),
  lArmT: hex('a9c6d8'), lArmB: hex('345065'), lHand: hex('d3e7f2'), rArmT: hex('c2dbe8'), rArmB: hex('3f5d71'), rHand: hex('e0eff7'),
  paulD: hex('213847'), paul: hex('8fb2c7'), paulHi: hex('e8f7fd'),
  hairBack: hex('c8d7e0'), hairLock: hex('d8e5ed'), neck: hex('c19f87'), face: hex('ecd2bc'), faceSh: hex('cba88f'),
  hairT: hex('ffffff'), hairB: hex('aebfcb'), circD: hex('754c16'), circL: hex('f5d48c'), circGem: hex('9df2ff'),
  eye: hex('7fe9f7'), brow: hex('6c7f8c'),
};

export function draw_player(cv, g) {
  const p = g.player;
  if (p.dead) return;
  const t = g.clock;
  const px = p.x;
  const py = p.y;

  ell(cv, px + 1, py + 6, 12, 5, rgba(0, 0, 0, 0.58));
  ell(cv, px + 1, py + 5.5, 18, 7.5, rgba(0, 0, 0, 0.26));

  const ring_pulse = 0.55 + 0.2 * Math.sin(t * 3.2);
  cv.setTransform(px, py + 6, 0, 0.62, 0.26);
  cv.arc(0, 0, 31, 0, TAU, 44, rgba(0.42, 0.92, 0.97, ring_pulse), 2.4);
  cv.arc(0, 0, 37, 0, TAU, 44, rgba(0.42, 0.92, 0.97, 0.24), 1.5);
  const fa = p.facing;
  const b0x = Math.cos(fa) * 38;
  const b0y = Math.sin(fa) * 38;
  const tgx = -Math.sin(fa) * 4.6;
  const tgy = Math.cos(fa) * 4.6;
  cv.polygon([b0x + Math.cos(fa) * 8, b0y + Math.sin(fa) * 8, b0x + tgx, b0y + tgy, b0x - tgx, b0y - tgy], rgba(0.68, 0.98, 1.0, 0.95), true);
  cv.resetTransform();

  if (p.invuln > 0 && g.state === 'playing' && fposmod(t, 0.12) < 0.045) return;

  let ax = px;
  let ay = py + 15 * CS;
  let rot = 0;
  let lift = 0;
  if (p.stun > 0) {
    let kp = 1;
    if (p.knock_dur > 0) kp = clamp(p.knock_t / p.knock_dur, 0, 1);
    if (kp < 1) {
      rot = TAU * smoothstep(0, 1, kp);
      lift = -18 * Math.sin(kp * PI);
    } else {
      rot = 0.38 + Math.sin(t * 27) * 0.035;
    }
  } else if (p.dash_t > 0) {
    rot = 0.17;
  }
  const flip = Math.cos(p.facing) < -0.08 ? -1 : 1;
  let bob = Math.sin(t * 2.2) * 0.8;
  if (p.is_moving && !p.charging) bob = Math.sin(p.walk_phase) * 1.15;
  let step = 0;
  if (p.is_moving && !p.charging && p.stun <= 0) step = Math.sin(p.walk_phase);
  if (p.charging) bob = Math.sin(t * 30) * 0.45;
  ay += lift + bob;
  cv.setTransform(ax, ay, rot, flip * CS, CS);

  // ---- long cloak behind ----
  const sw = Math.sin(t * 3.3) * 1.5 + step * 2.2;
  const cloak = [
    [-11, -43], [-19, -34], [-24 - sw * 0.5, -20], [-26 + sw, -5], [-16, -10], [-8 + sw * 0.6, -1.5],
    [-1, -8], [8 - sw * 0.5, -2], [15, -10], [25 + sw * 0.4, -5], [20, -24], [14, -38], [11, -43],
  ];
  gp(cv, cloak, P.cloakT, P.cloakB);
  pl(cv, cloak, rgba(0.04, 0.1, 0.14, 0.85), 1.4);
  ln(cv, -8, -39, -15 + sw * 0.5, -9, rgba(0.34, 0.7, 0.78, 0.45), 1.2);
  ln(cv, 9, -39, 15 - sw * 0.4, -10, rgba(0.34, 0.7, 0.78, 0.4), 1.2);
  ln(cv, -19.5, -21, -16 + sw, -8, rgba(0.86, 0.7, 0.4, 0.55), 1.4);
  ln(cv, 20, -23, 16 - sw * 0.4, -9, rgba(0.86, 0.7, 0.4, 0.55), 1.4);

  // ---- long sword ----
  const sword_ang = !p.charging ? -0.38 : -0.58;
  const hx = 14;
  const hy = -27;
  const tipx = hx + 15 * Math.cos(sword_ang);
  const tipy = hy + 30 * Math.sin(sword_ang);
  ln(cv, hx, hy, tipx, tipy, rgba(0.4, 0.88, 0.96, 0.35), 6);
  ln(cv, hx, hy, tipx, tipy, rgba(0.1, 0.2, 0.26, 0.95), 4.4);
  ln(cv, hx, hy, tipx, tipy, P.blade, 2.6);
  ln(cv, hx - 0.2, hy, tipx - 0.5, tipy, P.bladeEdge, 1.0);
  const gx = Math.cos(sword_ang + PI * 0.5) * 5.2;
  const gy = Math.sin(sword_ang + PI * 0.5) * 5.2;
  ln(cv, hx - gx, hy - gy, hx + gx, hy + gy, P.guardD, 4);
  ln(cv, hx - gx, hy - gy, hx + gx, hy + gy, P.guardL, 2.2);

  // ---- legs / greaves ----
  for (const side of [-1, 1]) {
    const st = step * 2.4 * side;
    const top_in = side * 1.6;
    const top_out = side * 8.2;
    const bot_in = side * 2.0 + st * 0.2;
    const bot_out = side * 8.6 + st;
    const leg = [[top_in, -25], [top_out, -25], [bot_out, -7], [bot_in, -7]];
    gp(cv, leg, P.legT, P.legB);
    pl(cv, leg, rgba(0.06, 0.12, 0.17, 0.9), 1.2);
    ell(cv, side * 5 + st * 0.3, -15.5, 3.6, 3.0, P.knee);
    ell(cv, side * 5 + st * 0.3, -15.2, 2.2, 1.7, P.kneeIn);
    const boot = [[bot_in - side * 0.6, -7.5], [bot_out + side * 0.6, -7.5], [bot_out + side * 2.2, 0], [bot_in - side * 1.6, 0]];
    gp(cv, boot, P.bootT, P.bootB);
    pl(cv, boot, rgba(0.03, 0.06, 0.08, 0.95), 1.2);
    ln(cv, bot_in, -4, bot_out, -4, rgba(0.85, 0.72, 0.46, 0.8), 1.1);
  }
  // ---- tassets ----
  for (const side of [-1, 1]) {
    const tas = [[side * 2, -26], [side * 11.5, -26], [side * 15, -14.5], [side * 6, -17.5]];
    gp(cv, tas, P.tasT, P.tasB);
    pl(cv, tas, rgba(0.05, 0.1, 0.14, 0.9), 1.2);
    ln(cv, side * 6.5, -25, side * 11, -15.5, rgba(0.93, 0.78, 0.48, 0.75), 1.1);
  }
  // ---- cuirass ----
  const torso = [[-12.5, -43], [12.5, -43], [9.2, -25], [-9.2, -25]];
  gp(cv, torso, P.torsoT, P.torsoB);
  col(cv, [[-12.2, -42.6], [-2.5, -42.6], [-2.2, -29], [-8.8, -27.5]], rgba(1, 1, 1, 0.3));
  col(cv, [[6, -42], [12, -42], [8.8, -26], [5.4, -27.5]], rgba(0.08, 0.16, 0.23, 0.35));
  pl(cv, torso, rgba(0.05, 0.11, 0.16, 0.92), 1.4);
  ln(cv, -10.5, -41.5, 0, -34.5, P.collar, 2);
  ln(cv, 10.5, -41.5, 0, -34.5, P.collar, 2);
  ln(cv, -7, -28, -2, -30, rgba(0.16, 0.28, 0.36, 0.7), 1);
  ln(cv, 7, -28, 2, -30, rgba(0.16, 0.28, 0.36, 0.7), 1);
  diam(cv, 0, -34.5, 3.6, 4.8, P.gemD);
  diam(cv, 0, -34.5, 2.6, 3.7, P.gem);
  diam(cv, -0.5, -35.2, 1.0, 1.5, rgba(1, 1, 1, 0.95));
  col(cv, [[-9.6, -27.2], [9.6, -27.2], [9, -23.8], [-9, -23.8]], P.belt);
  ln(cv, -9.4, -27, 9.4, -27, rgba(0.9, 0.76, 0.48, 0.8), 1);
  diam(cv, 0, -25.5, 2.5, 3.0, P.buckle);

  // ---- arms ----
  const l_arm = [[-15, -41], [-18.5, -38.5], [-18.5, -28.5], [-14.8, -28], [-13.5, -37]];
  gp(cv, l_arm, P.lArmT, P.lArmB);
  pl(cv, l_arm, rgba(0.05, 0.1, 0.15, 0.9), 1.1);
  ell(cv, -16.5, -26, 3.2, 3.4, P.lHand);
  const r_arm = [[15, -41], [18.6, -39], [19, -29], [15.6, -28], [14, -37]];
  gp(cv, r_arm, P.rArmT, P.rArmB);
  pl(cv, r_arm, rgba(0.05, 0.1, 0.15, 0.9), 1.1);
  ell(cv, 16.6, -28, 3.4, 3.4, P.rHand);
  ln(cv, 14.8, -29.2, 18.4, -29.2, rgba(0.92, 0.76, 0.46, 0.85), 1.2);

  // ---- pauldrons ----
  for (const side of [-1, 1]) {
    ell(cv, side * 14.2, -40.8, 8, 6.8, P.paulD, -0.25 * side);
    ell(cv, side * 14.2, -41.6, 6.8, 5.6, P.paul, -0.25 * side);
    ell(cv, side * 13.0, -43.2, 4.4, 2.8, P.paulHi, -0.3 * side);
    cv.arc(side * 14.2, -40.6, 6.8, side > 0 ? 0.1 : PI - 0.9, side > 0 ? 0.9 : PI - 0.1, 10, rgba(0.92, 0.76, 0.46, 0.9), 1.3);
  }

  // ---- carried shield ----
  if (g.shield.state === 'carried') {
    let sox = -18;
    let soy = -31;
    if (p.charging) {
      sox = -13;
      soy = -36;
    }
    // anchor + rotate(sox*flip, soy) * CS is what Godot's Vector2 * CS gives (no rotation applied)
    cv.setTransform(ax + sox * flip * CS, ay + soy * CS, rot - 0.22 * flip, flip * 0.62 * CS, 0.62 * CS);
    draw_shield_local(cv, 16, p.charging ? 0.7 : 0.25);
    cv.setTransform(ax, ay, rot, flip * CS, CS);
  }

  // ---- head ----
  const hair_sw = Math.sin(t * 2.8 + 0.7) * 1.0;
  ell(cv, -5, -51, 8.8, 8.6, P.hairBack);
  col(cv, [[-9, -51], [-12.5 + hair_sw * 0.4, -42], [-8 + hair_sw, -34.5], [-4, -42], [-3, -49]], P.hairLock);
  pl(cv, [[-9, -51], [-12.5 + hair_sw * 0.4, -42], [-8 + hair_sw, -34.5], [-4, -42]], rgba(0.25, 0.34, 0.42, 0.8), 1, false);
  col(cv, [[-2, -43.5], [5, -43.5], [4, -39], [-2.5, -39]], P.neck);
  ell(cv, 2.2, -46.3, 6.2, 7.4, P.face);
  ell(cv, 3.2, -43.8, 4.4, 3.2, P.faceSh);
  const hair = [[-4.5, -52], [2, -54], [7.5, -52], [8.8, -48], [5.2, -50.5], [1, -49], [-1.5, -46], [-7.5, -48], [-8, -52]];
  gp(cv, hair, P.hairT, P.hairB);
  pl(cv, hair, rgba(0.2, 0.28, 0.35, 0.8), 1);
  ln(cv, 1, -52.5, 6.2, -50, rgba(1, 1, 1, 0.8), 1);
  ln(cv, -5.4, -49.2, 7.8, -49.5, P.circD, 2.6);
  ln(cv, -5.2, -49.5, 7.6, -49.8, P.circL, 1.4);
  diam(cv, 3.3, -49.9, 1.5, 1.9, P.circGem);
  ell(cv, 5.1, -46.3, 1.45, 0.95, P.eye);
  ln(cv, 3.2, -48, 6.6, -48.2, P.brow, 1.1);

  cv.resetTransform();

  if (p.stun > 0) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4.8 + (i * TAU) / 3;
      const spx = px + Math.cos(a) * 24;
      const spy = py - 58 + Math.sin(a) * 7;
      cv.polygon(star_pts(spx, spy, 5.8, 2.0, 4, t * 2.6 + i), rgba(1.0, 0.89, 0.6, 0.9));
    }
  }
}

// ===========================================================================
// GUARD — bronze Abyss sentinel; spear drawn along the lane angle
// ===========================================================================
const G = {
  dk: hex('120d0b'), bronzeTop: hex('c59a5a'), bronzeBot: hex('3e2b17'), capeT: hex('4a1d1d'), capeB: hex('140a0c'),
  legT: hex('7e5f38'), legHot: hex('d4a45e'), legB: hex('22160c'), knee: hex('ffe1a0'), bootT: hex('4a3622'), bootB: hex('150e09'),
  tasT: hex('8e6a3e'), tasHot: hex('e0b46a'), tasB: hex('2a1c0f'), tabard: hex('5e1e20'), torsoHot: hex('ffe0a1'),
  emb0: hex('2a1708'), emb1: hex('ffb24e'), emb1Hot: hex('fff0bc'), emb2: hex('341308'), belt: hex('26190e'), buckle: hex('e6b35f'),
  paulD: hex('22150b'), paulHot: hex('ffe1a6'), spike: hex('b68a4e'), lArm: hex('6b4c2a'), lHand: hex('b78b50'), rArm: hex('9c7644'),
  shD: hex('1b1109'), sh: hex('7e5a30'), shHot: hex('cf9f56'), shBoss: hex('ffcf7a'), shBossHot: hex('fff2c8'), shCore: hex('2e1a0a'),
  neck: hex('3a2714'), helmHot: hex('f4cf8e'), mask: hex('2b1c0e'), visor: hex('ffb44e'), visorHot: hex('fff6d6'), nose: hex('e1b56e'),
  plume: hex('5e2020'), shaft: hex('8e6d40'), band: hex('ffdf9e'), headT: hex('fff4c8'), headB: hex('a27b3e'), collar: hex('f5cf86'),
};

export function draw_guard(cv, g, gd, t) {
  const state = gd.state;
  let wind = 0;
  if (state === 'windup') wind = 1 - clamp(gd.state_t / gd.state_max, 0, 1);
  let thrust_p = 0;
  if (state === 'thrust') thrust_p = clamp(gd.state_t / 0.2, 0, 1);

  const px = gd.x + (state === 'windup' ? Math.sin(t * 34) * 0.8 * wind : 0);
  const py = gd.y;
  const flip = gd.ix >= 0 ? 1 : -1;

  ell(cv, gd.x + 1, py + 6, 11, 4.5, rgba(0, 0, 0, 0.56));
  ell(cv, gd.x + 1, py + 5.5, 15, 6, rgba(0, 0, 0, 0.24));
  if (state === 'windup' || state === 'thrust') {
    const al = 0.55 + 0.3 * Math.sin(t * 18);
    cv.setTransform(gd.x, py + 6, 0, 0.55, 0.23);
    cv.arc(0, 0, 26, 0, TAU, 32, rgba(1.0, 0.68, 0.32, state === 'windup' ? al : 0.8), 2.2);
    cv.resetTransform();
  }

  let ax = px;
  const ay = py + 14 * GS;
  let rot = 0;
  if (state === 'thrust') rot = 0.07 * flip;
  else if (state === 'recover') rot = -0.05 * flip;
  ax += state === 'thrust' ? 4 * flip : 0;
  cv.setTransform(ax, ay, rot, flip * GS, GS);

  const dk = G.dk;
  const bronze_top = G.bronzeTop;
  const alert_mix = wind * 0.5 + (state === 'thrust' ? 0.5 : 0);

  const cw = Math.sin(t * 2.4 + gd.i * 1.3) * 1.3;
  const cape = [[-10, -42], [-18, -30], [-22 + cw, -8], [-12, -13], [-5 + cw * 0.6, -4], [1, -10],
    [9 - cw * 0.5, -5], [15, -13], [22 + cw * 0.4, -8], [18, -28], [11, -40]];
  gp(cv, cape, G.capeT, G.capeB);
  pl(cv, cape, rgba(0.05, 0.03, 0.03, 0.9), 1.3);

  const legTop = lerpC(G.legT, G.legHot, alert_mix * 0.45);
  const kneeC = lerpC(bronze_top, G.knee, alert_mix * 0.5);
  for (const side of [-1, 1]) {
    const leg = [[side * 1.8, -25], [side * 8.8, -25], [side * 8.8, -6], [side * 2.2, -6]];
    gp(cv, leg, legTop, G.legB);
    pl(cv, leg, dk, 1.2);
    ell(cv, side * 5.4, -14.5, 4.0, 3.3, kneeC);
    const boot = [[side * 1.6, -7], [side * 9.6, -7], [side * 11, 0], [side * 1, 0]];
    gp(cv, boot, G.bootT, G.bootB);
    pl(cv, boot, dk, 1.2);
  }
  const tasTop = lerpC(G.tasT, G.tasHot, alert_mix * 0.35);
  for (const side of [-1, 1]) {
    const tas = [[side * 2.5, -27], [side * 12.5, -27], [side * 15.5, -15], [side * 5.5, -18]];
    gp(cv, tas, tasTop, G.tasB);
    pl(cv, tas, dk, 1.2);
    ln(cv, side * 7, -25.5, side * 11, -16.5, rgba(0.92, 0.75, 0.44, 0.62), 1.1);
  }
  col(cv, [[-3, -26], [3, -26], [2, -11], [0, -8], [-2, -11]], G.tabard);
  ln(cv, 0, -24, 0, -12, rgba(0.9, 0.72, 0.4, 0.6), 1.1);

  const torso = [[-11.5, -43], [11.5, -43], [9, -25], [-9, -25]];
  gp(cv, torso, lerpC(bronze_top, G.torsoHot, alert_mix * 0.42), G.bronzeBot);
  col(cv, [[-10.5, -42.2], [-2, -42.2], [-1.8, -30], [-8, -28]], rgba(1, 0.95, 0.82, 0.24));
  col(cv, [[6, -42], [11, -42], [8.7, -26], [5.5, -28]], rgba(0.08, 0.05, 0.03, 0.35));
  pl(cv, torso, dk, 1.4);
  diam(cv, 0, -35, 4.2, 5.4, G.emb0);
  diam(cv, 0, -35, 3.0, 4.0, lerpC(G.emb1, G.emb1Hot, alert_mix));
  diam(cv, 0, -35, 1.2, 1.8, G.emb2);
  col(cv, [[-9.4, -27.5], [9.4, -27.5], [8.8, -24.2], [-8.8, -24.2]], G.belt);
  ln(cv, -9, -27.3, 9, -27.3, rgba(0.9, 0.72, 0.4, 0.72), 1);
  diam(cv, 0, -25.8, 2.4, 2.8, G.buckle);

  const paulC = lerpC(bronze_top, G.paulHot, alert_mix * 0.4);
  for (const side of [-1, 1]) {
    ell(cv, side * 13.4, -41, 7.8, 6.6, G.paulD, -0.25 * side);
    ell(cv, side * 13.4, -41.8, 6.8, 5.8, paulC, -0.25 * side);
    ell(cv, side * 12.2, -43.4, 4.2, 2.6, rgba(1, 0.94, 0.8, 0.45), -0.3 * side);
    col(cv, [[side * 16, -44.5], [side * 23.5, -53], [side * 19, -41]], G.spike);
    pl(cv, [[side * 16, -44.5], [side * 23.5, -53], [side * 19, -41]], dk, 1);
    cv.arc(side * 13.4, -41.4, 6.8, side > 0 ? 0.05 : PI - 0.95, side > 0 ? 0.95 : PI - 0.05, 10, rgba(0.96, 0.82, 0.52, 0.85), 1.3);
  }

  const l_arm = [[-13.5, -40.5], [-17, -38], [-16.5, -27], [-12.8, -27.5], [-12, -36]];
  col(cv, l_arm, G.lArm);
  pl(cv, l_arm, dk, 1.1);
  ell(cv, -12.8, -27, 3.6, 3.6, G.lHand);
  const r_arm = [[13.5, -40.5], [17, -38.5], [18.5, -31], [15.8, -29.5], [12.5, -36]];
  col(cv, r_arm, G.rArm);
  pl(cv, r_arm, dk, 1.1);

  const scx = -14.5;
  const scy = -30;
  ell(cv, scx, scy, 10.5, 12.5, G.shD);
  ell(cv, scx, scy, 9.2, 11.2, lerpC(G.sh, G.shHot, alert_mix * 0.35));
  cv.arc(scx, scy, 9, 0, TAU, 24, rgba(0.94, 0.8, 0.5, 0.8), 1.3);
  cv.arc(scx, scy, 5.6, 0, TAU, 20, rgba(0.14, 0.09, 0.05, 0.8), 1.2);
  diam(cv, scx, scy, 2.6, 3.4, lerpC(G.shBoss, G.shBossHot, alert_mix * 0.6));
  ell(cv, scx, scy, 2, 2, G.shCore);

  col(cv, [[-3, -43.5], [4, -43.5], [3, -39.5], [-3.5, -39.5]], G.neck);
  ell(cv, 0.6, -47.2, 8.6, 8.0, G.shD);
  ell(cv, 0.6, -47.6, 7.6, 7.0, lerpC(bronze_top, G.helmHot, alert_mix * 0.5));
  ell(cv, -0.4, -49.8, 4.8, 2.6, rgba(1, 0.94, 0.8, 0.42));
  const mask = [[-5.8, -45], [7.4, -45], [6.4, -40.2], [3, -38], [0, -39], [-4.8, -40.4]];
  col(cv, mask, G.mask);
  pl(cv, mask, dk, 1.1);
  const vis = lerpC(G.visor, G.visorHot, alert_mix);
  ln(cv, -3.4, -43.2, 1.4, -42.6, vis, 2);
  ln(cv, 3, -42.6, 6.6, -43.2, vis, 2);
  ln(cv, -3.4, -43.2, 6.6, -43.2, withA(vis, 0.35), 1);
  ln(cv, 1.4, -47.5, 1.6, -39.4, G.nose, 1.6);
  const plume = [[-2.4, -54], [2.8, -54.4], [3.8, -62], [1, -58], [-1.5, -63], [-3.2, -56.5]];
  col(cv, plume, G.plume);
  pl(cv, plume, dk, 1);
  cv.circle(-4, -41, 0.9, rgba(1, 0.86, 0.56, 0.8));
  cv.circle(5.6, -41, 0.9, rgba(1, 0.86, 0.56, 0.8));
  cv.resetTransform();

  // ---- long spear along the lane angle ----
  let tip = 120;
  if (state === 'windup') tip = lerp(120, 96, smoothstep(0, 1, wind));
  else if (state === 'thrust') tip = 352;
  else if (state === 'recover') tip = lerp(130, 120, clamp(1 - gd.state_t / 0.95, 0, 1));
  cv.setTransform(gd.x, gd.y - 17 * GS, gd.angle, 0.5, 0.6);
  if (state === 'thrust') {
    ln(cv, -36, 2, 180, 2, rgba(1, 0.86, 0.58, 0.26 * thrust_p + 0.1), 12);
    ln(cv, -10, 2, 228, 2, rgba(1, 0.95, 0.82, 0.38 * thrust_p + 0.1), 4);
  }
  ln(cv, -56, 2, tip - 18, 2, rgba(0.04, 0.03, 0.02, 0.95), 5.6);
  ln(cv, -56, 2, tip - 18, 2, G.shaft, 3.6);
  ln(cv, -55, 1.2, tip - 18, 1.2, rgba(0.94, 0.82, 0.58, 0.7), 1);
  for (const bx of [-30, 2, 34, 66]) {
    if (bx < tip - 22) ln(cv, bx, -0.8, bx, 4.8, G.band, 2.2);
  }
  const rw = Math.sin(t * 7 + gd.i) * 3;
  ln(cv, -44, 2, -68, 9 + rw, rgba(0.72, 0.2, 0.22, 0.85), 2.4);
  ln(cv, -45, 3, -66, 15 - rw, rgba(0.9, 0.68, 0.38, 0.65), 1.6);
  const base_x = tip - 20;
  const hpts = [[tip + 4, 2], [base_x + 12, -6.5], [base_x, 0.5], [base_x - 5, 2], [base_x, 3.5], [base_x + 12, 10.5]];
  gp(cv, hpts, lerpC(G.headT, WHITE, alert_mix * 0.4), G.headB);
  pl(cv, hpts, rgba(0.16, 0.1, 0.05, 0.95), 1.3);
  ln(cv, base_x, 2, tip - 1, 2, rgba(0.25, 0.15, 0.07, 0.65), 1);
  ln(cv, base_x - 4, -2, base_x - 4, 6, G.collar, 2.4);
  cv.resetTransform();
}

// ===========================================================================
// BOSS — Abyss Watcher Armoche
// ===========================================================================
const B = {
  dark0: hex('1a1421'), dark0b: hex('21141a'), dark1: hex('3e304b'), dark1b: hex('4b2a31'), dark2: hex('6f5a82'), dark2b: hex('7e4a47'),
  gold0: hex('fae7ad'), gold1: hex('d9a34f'), gold2: hex('7a4c15'), glow: hex('c38dff'), glowb: hex('ff8452'), glowHi: hex('fff2ff'), glowHib: hex('fff0c0'),
  capeT: hex('4e1826'), capeTb: hex('5d1b20'), capeB: hex('11070c'), lining: hex('5c1d29'), liningb: hex('6e2222'),
  boot0: hex('0b0810'), knee: hex('3a240c'), tabT: hex('7a2233'), tabTb: hex('912a2a'), tabB: hex('2a0b16'), tabL: hex('2a140b'),
  core0: hex('09050d'), spikeHi: hex('fff5d4'), paulD: hex('08060b'), fistD: hex('09060c'), claw: hex('2a1708'),
  halo: hex('fff5d6'), neckD: hex('09060d'), helmD: hex('100b15'), maskT: hex('80708f'), maskTb: hex('8f6660'), maskB: hex('211727'), maskBb: hex('2e181c'),
  socket: hex('07040b'), eye: hex('f0d5ff'), eyeb: hex('fff3c0'), nose: hex('0b0610'), teeth: hex('e8dcc4'), shaft: hex('a57a3e'),
  bladeL: hex('fffbe8'), bladeR: hex('fff1c0'),
};

export function draw_boss(cv, g) {
  const b = g.boss;
  const t = g.clock;
  const state = b.state;
  if (state === 'spin' || state === 'throwTele') {
    draw_boss_vortex(cv, g);
    return;
  }
  const phase2 = b.phase === 2;
  let dying_p = 0;
  if (state === 'dying') {
    dying_p = clamp(1 - b.state_t / 2.35, 0, 1);
    if (dying_p > 0.9) return;
  }
  const px = b.x;
  const py = b.y;
  const spin = state === 'spin';
  let tele_pr = 0;
  const cfg_tele = 0.88;
  let crouch = 0;
  if (state === 'spinTele') {
    tele_pr = 1 - clamp(b.state_t / cfg_tele, 0, 1);
    crouch = tele_pr;
  }

  ell(cv, px + 4, py + 29, 68, 27, rgba(0, 0, 0, 0.62));
  ell(cv, px + 2, py + 27, 92, 37, rgba(0, 0, 0, 0.3));

  let ax = px;
  let ay = py + 30;
  let rot = 0;
  if (state === 'stagger') {
    ax += Math.sin(t * 31) * (0.8 + 1.8 * (1 - clamp(1 - (2.6 - b.state_t) / 2.6, 0, 1)));
    ay += 3;
    rot = -0.11 + Math.sin(t * 9) * 0.012;
    cv.setTransform(ax, ay, rot, 1, 1);
  } else if (state === 'dying') {
    ay -= dying_p * 46;
    const sc = 1 + dying_p * 0.16;
    rot = dying_p * 0.35;
    cv.setTransform(ax, ay, rot, sc, sc);
  } else {
    ay += Math.sin(t * 2) * 2 + crouch * 5;
    const sc2 = 1 - crouch * 0.045;
    cv.setTransform(ax, ay, 0, sc2, sc2);
  }

  const dark0 = phase2 ? B.dark0b : B.dark0;
  const dark1 = phase2 ? B.dark1b : B.dark1;
  const dark2 = phase2 ? B.dark2b : B.dark2;
  const gold0 = B.gold0;
  const gold1 = B.gold1;
  const gold2 = B.gold2;
  const glowc = phase2 ? B.glowb : B.glow;
  const glow_hi = phase2 ? B.glowHib : B.glowHi;
  const aura_a = 0.75 + 0.25 * Math.sin(t * (phase2 ? 6 : 4.2));
  const outl = rgba(0.04, 0.03, 0.05, 0.95);

  // ---------------- cloak ----------------
  const cw1 = Math.sin(t * 2.4) * 3;
  const cw2 = Math.sin(t * 2 + 1.2) * 3.5;
  const cape = [
    [-27, -90], [-46, -70], [-57 - cw1, -36], [-61 + cw1, 1], [-45, -8], [-36 + cw2, 5],
    [-23, -6], [-11 + cw1, 6], [1, -7], [13 - cw2, 5], [26, -5], [38 + cw2, 6],
    [46, -8], [61 - cw1, 1], [58 + cw1, -36], [46, -70], [27, -90],
  ];
  gp(cv, cape, phase2 ? B.capeTb : B.capeT, B.capeB);
  pl(cv, cape, rgba(0.04, 0.02, 0.03, 0.92), 2);
  ln(cv, -30, -82, -47, -12, rgba(0.68, 0.26, 0.32, 0.5), 2.2);
  ln(cv, 30, -82, 47, -12, rgba(0.68, 0.26, 0.32, 0.5), 2.2);
  pl(cv, [[-47, -68], [-57 - cw1, -36], [-60 + cw1, -4]], rgba(0.92, 0.76, 0.44, 0.55), 1.6, false);
  pl(cv, [[47, -68], [57 + cw1, -36], [60 - cw1, -4]], rgba(0.92, 0.76, 0.44, 0.55), 1.6, false);
  for (let k = -2; k < 3; k++) {
    const bx = k * 11;
    col(cv, [[bx - 4, -16], [bx + 4, -16], [bx + 2 + cw2, 4], [bx - 1 + cw1, -2]], phase2 ? B.liningb : B.lining);
  }

  // ---------------- legs ----------------
  for (const side of [-1, 1]) {
    const leg = [[side * 3, -50], [side * 21, -50], [side * 19, -12], [side * 5, -12]];
    gp(cv, leg, dark1, dark0);
    pl(cv, leg, outl, 2);
    ln(cv, side * 15, -46, side * 14, -15, withA(gold1, 0.6), 1.6);
    ell(cv, side * 12, -31, 8.5, 6.5, dark0);
    ell(cv, side * 12, -32, 7.2, 5.4, dark2);
    const kp = [[side * 6, -35], [side * 18, -35], [side * 16, -27], [side * 8, -27]];
    gp(cv, kp, gold0, gold2);
    pl(cv, kp, B.knee, 1.5);
    diam(cv, side * 12, -31, 2.4, 3.2, glowc);
    const boot = [[side * 4, -15], [side * 22, -15], [side * 27, -4], [side * 23, 2], [side * 4, 2]];
    gp(cv, boot, dark1, B.boot0);
    pl(cv, boot, rgba(0.03, 0.02, 0.04, 0.95), 2);
    ln(cv, side * 9, -3, side * 24, -3, withA(gold1, 0.8), 2);
    col(cv, [[side * 24, -7], [side * 32, -1], [side * 23, 0]], dark2);
    pl(cv, [[side * 24, -7], [side * 32, -1], [side * 23, 0]], rgba(0.04, 0.03, 0.05, 0.9), 1.2);
  }
  // ---------------- tassets ----------------
  const tasTop = lerpC(dark1, dark2, 0.35);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const ox = side * (6 + k * 10);
      const tas = [[ox, -60], [ox + side * 11, -60], [ox + side * 14, -38 + k * 3], [ox + side * 2, -42 + k * 3]];
      gp(cv, tas, tasTop, dark0);
      pl(cv, tas, outl, 1.8);
      ln(cv, ox + side * 3, -58, ox + side * 7, -42 + k * 3, withA(gold1, 0.72), 1.5);
      ell(cv, ox + side * 6, -42.5 + k * 3, 1.7, 1.7, gold0);
    }
  }
  const tab = [[-8, -58], [8, -58], [10, -24], [0, -14], [-10, -24]];
  gp(cv, tab, phase2 ? B.tabTb : B.tabT, B.tabB);
  pl(cv, tab, B.tabL, 1.7);
  diam(cv, 0, -32, 4.6, 6.2, gold1);
  diam(cv, 0, -32, 2.4, 3.4, glowc);
  ln(cv, 0, -58, 0, -40, withA(gold1, 0.85), 1.8);

  // ---------------- torso ----------------
  const torso = [[-30, -94], [-11, -101], [11, -101], [30, -94], [23, -62], [16, -52], [-16, -52], [-23, -62]];
  gp(cv, torso, dark2, dark0);
  pl(cv, torso, rgba(0.04, 0.03, 0.05, 0.96), 2.2);
  const chest = [[-28, -92], [-9, -99], [-5, -66], [-20, -64]];
  gp(cv, chest, lerpC(dark1, dark2, 0.7), dark1);
  pl(cv, chest, withA(gold1, 0.6), 1.6);
  for (let k = 0; k < 3; k++) {
    const yy = -62 - k * 9;
    pl(cv, [[-22 + k, yy], [0, yy + 5], [22 - k, yy]], withA(gold1, 0.48), 1.8, false);
  }
  const gorget = [[-19, -99], [0, -106], [19, -99], [16, -91], [0, -94], [-16, -91]];
  gp(cv, gorget, dark1, dark0);
  pl(cv, gorget, withA(gold1, 0.82), 1.8);
  const cpx = 0;
  const cpy = -78;
  const cs = 10 + 1.5 * aura_a;
  diam(cv, cpx, cpy, cs + 5, cs + 7, B.core0);
  pl(cv, [[cpx, cpy - cs - 7], [cpx + cs + 5, cpy], [cpx, cpy + cs + 7], [cpx - cs - 5, cpy]], gold0, 2.2);
  diam(cv, cpx, cpy, cs, cs * 1.35, glowc);
  diam(cv, cpx, cpy, cs * 0.6, cs * 0.82, glow_hi);
  diam(cv, cpx, cpy, cs * 0.24, cs * 0.36, rgba(1, 1, 1, 0.96));

  // ---------------- pauldrons ----------------
  const paulMain = lerpC(dark1, dark2, 0.35);
  const paulHi = lerpC(dark2, gold0, 0.22);
  for (const side of [-1, 1]) {
    const sp_def = [[side * 42, -103], [side * 65, -130], [side * 58, -98]];
    gp(cv, sp_def, gold0, gold2);
    pl(cv, sp_def, rgba(0.08, 0.05, 0.05, 0.95), 2);
    gp(cv, [[side * 46, -100], [side * 60, -120], [side * 55, -99]], B.spikeHi, gold1);
    ell(cv, side * 40, -91, 23, 20, B.paulD, 0.25 * side);
    ell(cv, side * 40, -92, 21, 18, paulMain, 0.25 * side);
    ell(cv, side * 37, -99, 15, 9, paulHi, 0.25 * side);
    pl(cv, [[side * 22, -88], [side * 40, -108], [side * 60, -92]], withA(gold1, 0.92), 2.6, false);
    pl(cv, [[side * 24, -78], [side * 41, -84], [side * 60, -74]], withA(gold1, 0.7), 2.2, false);
    cv.arc(side * 40, -92, 16, side > 0 ? -1.2 : PI - 0.2, side > 0 ? -0.1 : PI + 0.9, 14, withA(gold0, 0.82), 2);
    col(cv, [[side * 54, -82], [side * 70, -82], [side * 57, -73]], gold1);
    pl(cv, [[side * 54, -82], [side * 70, -82], [side * 57, -73]], B.knee, 1.5);
    diam(cv, side * 40, -94, 3, 4.2, glowc);
    diam(cv, side * 40, -94, 1.2, 1.8, rgba(1, 1, 1, 0.9));
  }

  // ---------------- arms ----------------
  const fistC = lerpC(dark1, dark2, 0.5);
  const clawC = lerpC(gold1, gold0, 0.4);
  for (const side of [-1, 1]) {
    const arm = [[side * 40, -84], [side * 57, -80], [side * 59, -58], [side * 52, -47], [side * 41, -50], [side * 44, -66]];
    gp(cv, arm, dark1, dark0);
    pl(cv, arm, outl, 2);
    ln(cv, side * 42, -66, side * 58, -62, withA(gold1, 0.78), 2.2);
    ln(cv, side * 43, -58, side * 58, -55, withA(gold1, 0.55), 1.6);
    ell(cv, side * 52, -48, 12, 11.5, B.fistD);
    ell(cv, side * 52, -48.5, 10.5, 10, fistC);
    for (let k = 0; k < 3; k++) {
      const fx = side * (47 + k * 5);
      col(cv, [[fx - 2.5, -42], [fx + 2.5, -42], [fx + 2 * side, -34]], clawC);
      pl(cv, [[fx - 2.5, -42], [fx + 2.5, -42], [fx + 2 * side, -34]], B.claw, 1.2);
    }
  }

  // ---------------- golden crescent halo ----------------
  let halo_col_top = lerpC(gold0, WHITE, 0.25 * aura_a);
  const halo_col_bot = gold1;
  if (state === 'dying') halo_col_top = B.halo;
  const g_rot = spin ? Math.sin(t * 2) * 0.18 : 0.035 * Math.sin(t * 1.8);
  const cgr = Math.cos(g_rot);
  const sgr = Math.sin(g_rot);
  const cres_outer = [];
  const cres_inner = [];
  for (let i = 0; i < 25; i++) {
    const a = PI + (i / 24) * PI;
    cres_outer.push([Math.cos(a) * 96, -90 + Math.sin(a) * 96 * 0.52]);
    cres_inner.push([Math.cos(a) * 80, -90 + Math.sin(a) * 80 * 0.52]);
  }
  const cres = [];
  for (const p of cres_outer) cres.push([p[0] * cgr - (p[1] + 90) * sgr, -90 + p[0] * sgr + (p[1] + 90) * cgr]);
  for (let i = cres_inner.length - 1; i >= 0; i--) {
    const tt = i / (cres_inner.length - 1);
    const pinch = 0.55 + 0.45 * Math.sin(tt * PI);
    const p = cres_inner[i];
    const lx = p[0] * pinch;
    const ly = (p[1] + 90) * (0.72 + 0.28 * pinch);
    cres.push([lx * cgr - ly * sgr, -90 + lx * sgr + ly * cgr]);
  }
  gp(cv, cres, halo_col_top, halo_col_bot);
  pl(cv, cres, rgba(0.25, 0.15, 0.05, 0.9), 2);
  const edge_pts = [];
  for (let i = 0; i < cres_outer.length; i += 2) {
    const tt2 = i / (cres_outer.length - 1);
    const p2 = cres_inner[i];
    const pinch2 = 0.6 + 0.4 * Math.sin(tt2 * PI);
    const ex = p2[0] * pinch2 * 1.04;
    const ey = (p2[1] + 90) * pinch2 * 0.82;
    edge_pts.push([ex * cgr - ey * sgr, -90 + ex * sgr + ey * cgr]);
  }
  pl(cv, edge_pts, rgba(1, 0.96, 0.82, 0.68), 1.8, false);
  for (const side of [-1, 1]) {
    const bx = side * 84;
    const by = -80;
    const tx = side * 104;
    const ty = -70;
    col(cv, [[bx, by - 7], [tx, ty], [bx - side * 3, by + 9]], gold0);
    pl(cv, [[bx, by - 7], [tx, ty], [bx - side * 3, by + 9]], B.knee, 1.7);
  }
  for (let i = 0; i < 7; i++) {
    const a2 = t * 0.7 + (i * TAU) / 7;
    cv.circle(Math.cos(a2) * 92, -92 + Math.sin(a2) * 36, 1.8 + 0.7 * Math.sin(t * 5 + i), rgba(1.0, 0.9, 0.62, 0.7));
  }

  // ---------------- head / crown / horns ----------------
  ell(cv, 0, -104, 16, 11, B.neckD);
  for (const side of [-1, 1]) {
    const horn = [[side * 11, -117], [side * 29, -123], [side * 43, -145], [side * 31, -136], [side * 14, -127]];
    gp(cv, horn, gold0, gold2);
    pl(cv, horn, rgba(0.1, 0.06, 0.06, 0.95), 2.2);
    ln(cv, side * 16, -124, side * 38, -140, rgba(1, 0.98, 0.9, 0.6), 1.5);
  }
  const crown_pts = [[-24, -120], [-22, -139], [-13, -127], [-7, -149], [0, -131], [7, -154], [12, -128], [22, -143], [24, -120]];
  gp(cv, crown_pts, gold0, gold2);
  pl(cv, crown_pts, rgba(0.1, 0.06, 0.06, 0.95), 2);
  ell(cv, 0, -116, 21, 20, B.helmD);
  ell(cv, 0, -116.5, 19.5, 18.5, lerpC(dark1, dark2, 0.4));
  pl(cv, [[-19, -123], [-8, -131], [0, -133], [8, -131], [19, -123]], gold1, 3, false);
  diam(cv, 0, -128, 4.6, 6.2, glowc);
  diam(cv, 0, -128, 2.1, 3.0, glow_hi);
  const mask = [[-15, -119], [-10, -113], [-13, -105], [-6, -99], [0, -103], [6, -99],
    [13, -105], [10, -113], [15, -119], [0, -125]];
  gp(cv, mask, phase2 ? B.maskTb : B.maskT, phase2 ? B.maskBb : B.maskB);
  pl(cv, mask, rgba(0.05, 0.03, 0.07, 0.95), 2);
  ell(cv, -7.2, -113.5, 4.7, 3.2, B.socket, -0.2);
  ell(cv, 7.2, -113.5, 4.7, 3.2, B.socket, 0.2);
  const eye = phase2 ? B.eyeb : B.eye;
  ell(cv, -6.8, -113.3, 2.4, 1.5, glowc, -0.18);
  ell(cv, 6.8, -113.3, 2.4, 1.5, glowc, 0.18);
  ell(cv, -6.8, -113.3, 1.1, 0.7, eye, -0.18);
  ell(cv, 6.8, -113.3, 1.1, 0.7, eye, 0.18);
  col(cv, [[-2.2, -108], [2.2, -108], [0, -103]], B.nose);
  for (let k = 0; k < 4; k++) {
    const tx = -5.4 + k * 3.6;
    col(cv, [[tx - 1, -102.2], [tx + 1, -102.2], [tx, -98.6]], B.teeth);
  }
  pl(cv, [[-10.5, -105], [-6, -101], [0, -104], [6, -101], [10.5, -105]], rgba(0.9, 0.82, 0.68, 0.55), 1.5, false);

  // ---------------- golden polearm ----------------
  const hand_x = 50;
  const hand_y = -49;
  ln(cv, hand_x - 2, hand_y + 30, hand_x + 9, hand_y - 68, rgba(0.06, 0.04, 0.03, 0.95), 6.5);
  ln(cv, hand_x - 2, hand_y + 30, hand_x + 9, hand_y - 68, B.shaft, 4.2);
  ln(cv, hand_x - 1.2, hand_y + 28, hand_x + 9.6, hand_y - 68, rgba(1, 0.88, 0.6, 0.65), 1.2);
  for (let k = 0; k < 4; k++) {
    const t2 = 0.2 + k * 0.21;
    const bx = lerp(hand_x - 2, hand_x + 9, t2);
    const by = lerp(hand_y + 30, hand_y - 68, t2);
    ln(cv, bx - 3.2, by + 0.8, bx + 3.2, by - 0.8, gold0, 2.2);
  }
  const blade_l = [[hand_x + 9, hand_y - 110], [hand_x - 5, hand_y - 84], [hand_x + 8, hand_y - 60], [hand_x + 21, hand_y - 84]];
  gp(cv, blade_l, B.bladeL, gold2);
  pl(cv, blade_l, rgba(0.24, 0.14, 0.04, 0.95), 2);
  const blade_r = [[hand_x + 14, hand_y - 100], [hand_x + 52, hand_y - 114], [hand_x + 38, hand_y - 82], [hand_x + 20, hand_y - 86]];
  gp(cv, blade_r, B.bladeR, gold2);
  pl(cv, blade_r, rgba(0.24, 0.14, 0.04, 0.95), 2);
  ln(cv, hand_x + 12, hand_y - 98, hand_x + 46, hand_y - 109, rgba(1, 1, 0.92, 0.68), 1.8);

  if (b.hit_flash > 0.01) {
    const a_fl = clamp(b.hit_flash, 0, 1);
    ell(cv, 0, -72, 72, 68, rgba(1.0, 0.92, 0.74, 0.3 * a_fl));
    ell(cv, 0, -72, 44, 42, rgba(1.0, 0.98, 0.9, 0.36 * a_fl));
  }
  cv.resetTransform();
}

// ===========================================================================
// BOSS spinning form — crimson blade whirlwind
// ===========================================================================
export function draw_boss_vortex(cv, g) {
  const b = g.boss;
  const t = g.clock;
  const cx = b.x;
  const cy = b.y;
  const R = 64;
  const ang = b.angle;
  const phase2 = b.phase === 2;
  const red = phase2 ? rgba(0.95, 0.2, 0.12) : rgba(0.86, 0.12, 0.16);
  ell(cv, cx + 4, cy + 14, R * 1.05, R * 0.55, rgba(0, 0, 0, 0.55));
  cv.circle(cx, cy, R + 10, rgba(red.r, red.g, red.b, 0.14));
  cv.circle(cx, cy, R, rgba(0.22, 0.03, 0.05, 0.78));
  for (let layer = 0; layer < 4; layer++) {
    const rr = R * (0.42 + 0.17 * layer);
    const sp = 1 + 0.25 * layer;
    for (let k = 0; k < 3; k++) {
      const a0 = ang * sp + (k * TAU) / 3 + layer * 0.7;
      const w = 5 - layer * 0.6;
      cv.arc(cx, cy, rr, a0, a0 + 1.7, 18, rgba(red.r, Math.min(1, red.g * 1.4), red.b, 0.85), w);
      cv.arc(cx, cy, rr, a0 + 1.2, a0 + 1.7, 8, rgba(1.0, 0.72, 0.62, 0.75), w * 0.45);
    }
  }
  for (let k = 0; k < 3; k++) {
    const a1 = ang * 1.3 + (k * TAU) / 3;
    const pts = [];
    for (let j = 0; j < 9; j++) {
      const f = j / 8;
      const aa = a1 + f * 1.1;
      const r = R * (0.55 + 0.5 * f);
      pts.push(cx + Math.cos(aa) * r, cy + Math.sin(aa) * r);
    }
    for (let j = 8; j >= 0; j--) {
      const f2 = j / 8;
      const aa2 = a1 + f2 * 1.1 + 0.12;
      const r = R * (0.55 + 0.42 * f2);
      pts.push(cx + Math.cos(aa2) * r, cy + Math.sin(aa2) * r);
    }
    cv.polygon(pts, rgba(0.92, 0.88, 0.86, 0.9));
    cv.polyline(pts, rgba(0.3, 0.05, 0.06, 0.9), 1.2);
  }
  cv.circle(cx, cy, R * 0.34, rgba(0.08, 0.02, 0.03, 0.95));
  cv.arc(cx, cy, R * 0.34, 0, TAU, 28, rgba(1.0, 0.45, 0.38, 0.8), 2);
  const e = 0.6 + 0.4 * Math.sin(t * 9);
  cv.line(cx - 9, cy - 2, cx - 3, cy - 1, rgba(1.0, 0.85, 0.5, e), 2.4);
  cv.line(cx + 3, cy - 1, cx + 9, cy - 2, rgba(1.0, 0.85, 0.5, e), 2.4);
  cv.arc(cx, cy, R, 0, TAU, 56, rgba(1.0, 0.42, 0.38, 0.9), 2.6);
  if (b.state === 'throwTele') {
    const pr = 1 - clamp(b.state_t / g.get_cfg().tele_throw, 0, 1);
    cv.circle(cx, cy, 18 + 14 * pr, rgba(0.95, 0.97, 1.0, 0.35 + 0.45 * pr));
    cv.arc(cx, cy, 30 + 14 * pr, 0, TAU, 32, rgba(1, 1, 1, 0.9), 2.6);
  }
}
