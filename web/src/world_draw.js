// World rendering (port of scripts/world_draw.gd). Logical 1600x900 coordinates.
import { hex, rgba, withA } from './gfx.js';
import { FONTS, measure, ascent, descent } from './text.js';
import { V, v2, vpolar, TAU, PI, clamp, lerp, smoothstep, fposmod } from './math.js';
import * as Minis from './minis.js';
import {
  W, H, ROOM_X, ROOM_Y, ROOM_W, ROOM_H, BOSS_R, BOSS_R_SPIN, PLAYER_R, GOLD_R, CHARGE_TIME,
  GUARD_REACH, GUARD_DETECT, GUARD_LANE_HALF, GUARD_THRUST_TIME, GUARD_RECOVER, SPEAR_LANE_HALF, SPEAR_WARN_GROW,
  DISC_COUNT, ORB_LIFE, ORB_R,
} from './game.js';

const AIM_CHEVRONS = 4;
const AIM_START = 30;
const AIM_SPACING = 78;
const AIM_DEPTH = 44;
const AIM_THICK = 24;
const AIM_HALF_H = 48;

const OUTLINE_DEF = rgba(0.02, 0.015, 0.02, 0.88);

export const PROMPT_TONES = {
  gold: { bg: rgba(0.07, 0.05, 0.04, 0.93), border: rgba(0.95, 0.79, 0.48, 0.88), text: hex('fff0c9'), key: hex('ffe4a3'), keyborder: rgba(0.95, 0.79, 0.48, 0.72) },
  teal: { bg: rgba(0.03, 0.06, 0.07, 0.93), border: rgba(0.49, 0.87, 0.91, 0.85), text: hex('e4fbfd'), key: hex('c4f5fa'), keyborder: rgba(0.49, 0.87, 0.91, 0.68) },
  amber: { bg: rgba(0.08, 0.05, 0.03, 0.93), border: rgba(0.96, 0.68, 0.35, 0.88), text: hex('ffe3bb'), key: hex('ffd79b'), keyborder: rgba(0.96, 0.68, 0.35, 0.72) },
  red: { bg: rgba(0.08, 0.03, 0.04, 0.93), border: rgba(0.95, 0.41, 0.42, 0.88), text: hex('ffe1dc'), key: hex('ffc2ba'), keyborder: rgba(0.95, 0.41, 0.42, 0.72) },
  muted: { bg: rgba(0.05, 0.04, 0.05, 0.9), border: rgba(0.67, 0.59, 0.49, 0.52), text: hex('d2c3ab'), key: hex('d2c3ab'), keyborder: rgba(0.67, 0.59, 0.49, 0.45) },
};

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
export function box_r(cv, x, y, w, h, bg, border = rgba(0, 0, 0, 0), bw = 1, radius = 4) {
  cv.styleBox(x, y, w, h, bg, border, bw, radius);
}
export function text_c(cv, font, text, px, py, size, color, outline = 0, outline_col = OUTLINE_DEF) {
  const fs = Math.round(size);
  const w = measure(font, text, fs);
  const bx = px - w * 0.5;
  const by = py + (ascent(font, fs) - descent(font, fs)) * 0.5;
  if (outline > 0) cv.text(font, bx, by, text, fs, outline_col, outline);
  cv.text(font, bx, by, text, fs, color);
}
export function glow(cv, cx, cy, size, c) {
  cv.textureRect('glow', cx - size * 0.5, cy - size * 0.5, size, size, c);
}
export function dashed(cv, a, b, dash, gap, offset, c, width) {
  const total = a.dist(b);
  if (total < 0.5) return;
  const dx = (b.x - a.x) / total;
  const dy = (b.y - a.y) / total;
  const period = dash + gap;
  let d = -fposmod(offset, period);
  while (d < total) {
    const s0 = Math.max(0, d);
    const s1 = Math.min(total, d + dash);
    if (s1 > s0) cv.line(a.x + dx * s0, a.y + dy * s0, a.x + dx * s1, a.y + dy * s1, c, width);
    d += period;
  }
}
function arrow_v(cv, cx, cy, dir, size, c, width = 2) {
  const nx = -dir.y;
  const ny = dir.x;
  const tx = cx + dir.x * size * 0.15;
  const ty = cy + dir.y * size * 0.15;
  cv.line(cx - dir.x * size * 0.7 + nx * size * 0.7, cy - dir.y * size * 0.7 + ny * size * 0.7, tx, ty, c, width);
  cv.line(cx - dir.x * size * 0.7 - nx * size * 0.7, cy - dir.y * size * 0.7 - ny * size * 0.7, tx, ty, c, width);
}
const quadPts = (a, b, c, d) => [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];

// ---------------------------------------------------------------------------
// main world entry
// ---------------------------------------------------------------------------
export function draw_world(cv, g) {
  draw_ambient_mist(cv, g);
  draw_floor_telegraphs(cv, g);
  draw_ground_shield(cv, g);
  draw_player_ground_fx(cv, g);
  draw_particles(cv, g, true);
  draw_orbs(cv, g);
  for (const gd of g.guards) draw_guard_ui(cv, g, gd);
  Minis.draw_boss(cv, g);
  draw_boss_ui(cv, g);
  draw_shurikens(cv, g);
  draw_lances(cv, g);
  if (!g.player.dead || g.player.dead_t < 0.45) {
    Minis.draw_player(cv, g);
    if (!g.player.dead) draw_player_ui(cv, g);
  }
  draw_flying_shield(cv, g);
  draw_particles(cv, g, false);
  draw_rings(cv, g);
  draw_texts(cv, g);
  draw_world_prompts(cv, g);
  draw_aim_line(cv, g);
}

// guard bodies live on their own canvas below the world layer
export function draw_guards(cv, g) {
  for (let i = 0; i < g.guards.length; i++) Minis.draw_guard(cv, g, g.guards[i], g.clock);
}

// ---------------------------------------------------------------------------
// atmosphere
// ---------------------------------------------------------------------------
function draw_ambient_mist(cv, g) {
  const t = g.clock;
  if (g.state === 'menu') return;
  const a1 = 0.07 + 0.03 * Math.sin(t * 0.6);
  glow(cv, 440 + Math.sin(t * 0.22) * 46, 520 + Math.cos(t * 0.18) * 22, 360, rgba(0.76, 0.62, 0.44, a1));
  glow(cv, 960 + Math.sin(t * 0.16 + 1) * 40, 350 + Math.cos(t * 0.21) * 26, 420, rgba(0.68, 0.55, 0.4, a1 * 0.8));
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.15);
  const bx = g.boss.x;
  const by = g.boss.y;
  glow(cv, bx, by, 560, rgba(0.92, 0.62, 0.3, 0.028 + 0.018 * pulse));
  if (g.boss.phase === 2 && g.state !== 'menu') glow(cv, bx, by, 520, rgba(0.95, 0.3, 0.22, 0.04 + 0.025 * Math.sin(t * 2.9)));
  if (g.state === 'playing' && g.player.marks >= 4 && !g.player.dead) {
    const ea = 26 + 10 * Math.sin(t * 5.2);
    const c = rgba(0.7, 0.08, 0.12, ea / 500);
    cv.rect(ROOM_X, ROOM_Y, ROOM_W, 46, c);
    cv.rect(ROOM_X, ROOM_Y + ROOM_H - 46, ROOM_W, 46, c);
    cv.rect(ROOM_X, ROOM_Y, 46, ROOM_H, c);
    cv.rect(ROOM_X + ROOM_W - 46, ROOM_Y, 46, ROOM_H, c);
  }
}

// ---------------------------------------------------------------------------
// floor telegraphs
// ---------------------------------------------------------------------------
function draw_floor_telegraphs(cv, g) {
  const t = g.clock;
  for (const w of g.spear_warns) draw_spear_warn(cv, g, w, t);
  for (const gd of g.guards) draw_guard_lane(cv, g, gd, t);
  draw_boss_danger(cv, g, t);
  draw_boss_attack_telegraph(cv, g, t);
}

function draw_boss_danger(cv, g, t) {
  const b = g.boss;
  if (b.state === 'dying') return;
  const cx = b.x;
  const cy = b.y;
  const R = (b.state === 'spin' ? BOSS_R_SPIN : BOSS_R) + PLAYER_R;
  const c = b.phase === 2 ? rgba(1.0, 0.44, 0.36) : rgba(0.93, 0.34, 0.42);
  const base_a = b.state === 'spin' ? 0.86 : 0.4 + 0.12 * Math.sin(t * 4.2);
  cv.circle(cx, cy, R, withA(c, b.state === 'spin' ? 0.15 : 0.05));
  cv.arc(cx, cy, R, 0, TAU, 80, withA(c, base_a), b.state === 'spin' ? 3.2 : 1.8);
  cv.arc(cx, cy, R - 5, 0, TAU, 80, withA(c, base_a * 0.3), 1.0);
  const n = 20;
  const spin_speed = b.state === 'spin' ? 4.6 : 0.32;
  const dc = withA(c, base_a * 0.58);
  for (let k = 0; k < n; k++) {
    const a0 = t * spin_speed + (k * TAU) / n;
    cv.arc(cx, cy, R + 7, a0, a0 + 0.19, 6, dc, 1.4);
  }
  if (b.state === 'spinTele') {
    const cfg = g.get_cfg();
    const pr = 1 - clamp(b.state_t / cfg.tele_spin, 0, 1);
    const warn_r = BOSS_R_SPIN + PLAYER_R + 2;
    cv.circle(cx, cy, warn_r, rgba(0.84, 0.14, 0.2, 0.06 + 0.14 * pr));
    const dashed_a = rgba(1.0, 0.77, 0.54, 0.58 + 0.34 * pr);
    for (let k = 0; k < 18; k++) {
      const a0 = t * 1.6 + (k * TAU) / 18;
      cv.arc(cx, cy, warn_r, a0, a0 + 0.2, 7, dashed_a, 2.6);
    }
    cv.arc(cx, cy, warn_r + 38 * pr, 0, TAU, 72, rgba(1.0, 0.44, 0.38, 0.55 * (1 - pr)), 3.0);
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8 + 0.2;
      const dir = vpolar(a);
      const pp = v2(cx, cy).add(dir.mul(warn_r + 18 + 10 * pr));
      const nrm = dir.perp();
      cv.polygon([pp.x + dir.x * 12, pp.y + dir.y * 12, pp.x + nrm.x * 6.5, pp.y + nrm.y * 6.5, pp.x - nrm.x * 6.5, pp.y - nrm.y * 6.5], rgba(1.0, 0.75, 0.52, 0.48 + 0.35 * pr), true);
    }
  }
}

function draw_boss_attack_telegraph(cv, g, t) {
  const b = g.boss;
  if (b.state !== 'throwTele') return;
  const cfg = g.get_cfg();
  const pr = 1 - clamp(b.state_t / cfg.tele_throw, 0, 1);
  const start = g.boss_hit_radius() + 8;
  const end = start + 120 + 60 * pr;
  const pulse = 0.86 + 0.14 * Math.sin(t * 19);
  cv.arc(b.x, b.y, start + 6 + 20 * pr, 0, TAU, 64, rgba(0.9, 0.94, 1.0, 0.25 + 0.45 * pr), 3);
  for (let i = 0; i < DISC_COUNT; i++) {
    const a = b.throw_off + (i * TAU) / DISC_COUNT;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const p1x = b.x + dx * start;
    const p1y = b.y + dy * start;
    const p2x = b.x + dx * end;
    const p2y = b.y + dy * end;
    cv.line(p1x, p1y, p2x, p2y, rgba(0.9, 0.95, 1.0, 0.08 + 0.18 * pr), 22);
    cv.line(p1x, p1y, p2x, p2y, rgba(1, 1, 1, (0.3 + 0.4 * pr) * pulse), 2);
    const nx = -dy;
    const ny = dx;
    const hc = rgba(1, 1, 1, 0.4 + 0.4 * pr);
    cv.line(p2x - dx * 12 + nx * 7, p2y - dy * 12 + ny * 7, p2x, p2y, hc, 2);
    cv.line(p2x - dx * 12 - nx * 7, p2y - dy * 12 - ny * 7, p2x, p2y, hc, 2);
  }
}

function draw_guard_lane(cv, g, gd, t) {
  const state = gd.state;
  const gpos = v2(gd.x, gd.y);
  const dir = v2(gd.ix, gd.iy);
  const perp = dir.perp();
  if (state === 'idle') {
    if (g.state !== 'playing' && g.state !== 'ending') return;
    if (g.player.dead) return;
    const d = Math.hypot(g.player.x - gd.x, g.player.y - gd.y);
    if (d < 232) {
      const a = (clamp(1 - (d - GUARD_DETECT) / 94, 0, 1) * 0.24 + 0.035) * (g.player.stun > 0 ? 0.5 : 1);
      const c = rgba(0.95, 0.73, 0.42, a);
      for (let k = 0; k < 18; k++) {
        const a0 = -t * 0.8 + (k * TAU) / 18;
        cv.arc(gd.x, gd.y, GUARD_DETECT, a0, a0 + 0.2, 7, c, 1.3);
      }
    }
    return;
  }
  let prog = 1;
  let hit_a = 1;
  if (state === 'windup') {
    prog = 1 - clamp(gd.state_t / gd.state_max, 0, 1);
  } else if (state === 'thrust') {
    hit_a = clamp(gd.state_t / GUARD_THRUST_TIME, 0, 1);
  } else if (state === 'recover') {
    const fade = clamp((gd.state_t - (GUARD_RECOVER - 0.28)) / 0.28, 0, 1);
    if (fade <= 0.01) return;
    hit_a = fade;
  } else {
    return;
  }
  const length = GUARD_REACH + 12;
  const half = GUARD_LANE_HALF;
  const a_pt = gpos.sub(dir.mul(4));
  const b_pt = gpos.add(dir.mul(length));
  const q0 = a_pt.add(perp.mul(half));
  const q1 = a_pt.sub(perp.mul(half));
  const q2 = b_pt.sub(perp.mul(half));
  const q3 = b_pt.add(perp.mul(half));
  let fill_col;
  let edge_col;
  if (state === 'windup') {
    fill_col = rgba(0.95, 0.5, 0.3, 0.06 + 0.15 * prog);
    edge_col = rgba(0.97, 0.76, 0.46, 0.3 + 0.5 * prog);
  } else {
    fill_col = rgba(1.0, 0.8, 0.56, 0.32 * hit_a);
    edge_col = rgba(1.0, 0.86, 0.66, 0.82 * hit_a);
  }
  cv.polygon(quadPts(q0, q1, q2, q3), fill_col, true);
  cv.line(q0.x, q0.y, q3.x, q3.y, edge_col, 1.7);
  cv.line(q1.x, q1.y, q2.x, q2.y, edge_col, 1.7);
  dashed(cv, a_pt, b_pt, 10, 12, t * 80, rgba(1.0, 0.9, 0.72, state === 'windup' ? 0.2 + 0.35 * prog : 0.3 * hit_a), 1.2);
  if (state === 'windup') {
    const spacing = 44;
    const off = fposmod(t * 150, spacing);
    let x = 24 + off;
    const ac = rgba(1.0, 0.86, 0.62, 0.25 + 0.45 * prog);
    while (x < length - 8) {
      arrow_v(cv, gd.x + dir.x * x, gd.y + dir.y * x, dir, 21, ac, 2.4);
      x += spacing;
    }
    const ec = rgba(1.0, 0.7, 0.44, 0.26 + 0.42 * prog);
    const e1 = b_pt.sub(dir.mul(6));
    cv.line(e1.x + perp.x * half, e1.y + perp.y * half, b_pt.x + perp.x * half, b_pt.y + perp.y * half, ec, 3);
    cv.line(e1.x - perp.x * half, e1.y - perp.y * half, b_pt.x - perp.x * half, b_pt.y - perp.y * half, ec, 3);
  } else {
    const s1 = gpos.add(dir.mul(22));
    const s2 = b_pt.sub(dir.mul(6));
    cv.line(s1.x, s1.y, s2.x, s2.y, rgba(1.0, 0.96, 0.86, 0.24 * hit_a), 16);
    const s3 = gpos.add(dir.mul(26));
    const s4 = b_pt.sub(dir.mul(8));
    cv.line(s3.x, s3.y, s4.x, s4.y, rgba(1.0, 0.93, 0.76, 0.5 * hit_a), 4);
    const gl = b_pt.sub(dir.mul(14));
    glow(cv, gl.x, gl.y, 92, rgba(1.0, 0.72, 0.36, 0.5 * hit_a));
  }
}

function draw_spear_warn(cv, g, w, t) {
  const dir = w.dir;
  const perp = dir.perp();
  const entry = w.entry;
  const elapsed = w.total - w.timer;
  const grow = clamp(elapsed / SPEAR_WARN_GROW, 0, 1);
  const length = w.chord * grow;
  if (length < 2) return;
  const tip = entry.add(dir.mul(length));
  const half = SPEAR_LANE_HALF;
  cv.polygon(quadPts(entry.add(perp.mul(half)), entry.sub(perp.mul(half)), tip.sub(perp.mul(half)), tip.add(perp.mul(half))), rgba(0.86, 0.1, 0.22, 0.62), true);
  const ih = half * 0.55;
  cv.polygon(quadPts(entry.add(perp.mul(ih)), entry.sub(perp.mul(ih)), tip.sub(perp.mul(ih)), tip.add(perp.mul(ih))), rgba(1.0, 0.25, 0.35, 0.12), true);
  const ec = rgba(1.0, 0.3, 0.35, 0.8);
  cv.line(entry.x + perp.x * half, entry.y + perp.y * half, tip.x + perp.x * half, tip.y + perp.y * half, ec, 1.4);
  cv.line(entry.x - perp.x * half, entry.y - perp.y * half, tip.x - perp.x * half, tip.y - perp.y * half, ec, 1.4);
}

const NAME_TEAL = rgba(0.55, 0.95, 0.85, 0.9);
function draw_ground_shield(cv, g) {
  const s = g.shield;
  if (s.state === 'pending') {
    text_c(cv, FONTS.bold, '深淵壁壘', s.x, s.y - 10, 12, NAME_TEAL, 3, rgba(0.02, 0.03, 0.03, 0.85));
    return;
  }
  if (s.state !== 'ground') return;
  const t = g.clock;
  const pulse = 0.62 + 0.38 * Math.sin(t * 4.6);
  const appear = clamp(s.age / 0.22, 0, 1);
  const pop = smoothstep(0, 1, appear);
  const bob = Math.sin(t * 2.8) * 2.4;
  glow(cv, s.x, s.y - 6, 150, rgba(1.0, 0.78, 0.34, (0.22 + 0.12 * pulse) * appear));
  cv.rect(s.x - 17, s.y - 156, 34, 152, rgba(1.0, 0.86, 0.56, (0.05 + 0.04 * pulse) * appear));
  cv.rect(s.x - 8, s.y - 152, 16, 148, rgba(1.0, 0.9, 0.66, (0.08 + 0.05 * pulse) * appear));
  for (let k = 0; k < 2; k++) {
    const rad = k === 0 ? 37 : 29;
    const cnt = k === 0 ? 10 : 14;
    const c = rgba(1.0, 0.86, 0.56, (0.45 + 0.3 * pulse) * appear);
    for (let j = 0; j < cnt; j++) {
      const a0 = t * (k === 0 ? 0.7 : -0.5) + (j * TAU) / cnt;
      cv.arc(s.x, s.y + 8, rad, a0, a0 + 0.32, 6, c, k === 0 ? 2.2 : 1.4);
    }
  }
  const sc = 0.86 + 0.12 * pop;
  cv.setTransform(s.x, s.y - 16 + bob - (1 - pop) * 18, Math.sin(t * 1.9) * 0.07 + (1 - pop) * 0.45, sc, sc);
  Minis.draw_shield_local(cv, 17, 0.25 + 0.15 * pulse);
  cv.resetTransform();
  for (let k = 0; k < 3; k++) {
    const a = t * 1.7 + (k * TAU) / 3;
    glow(cv, s.x + Math.cos(a) * 30, s.y - 14 + Math.sin(a) * 11, 22, rgba(1.0, 0.86, 0.56, 0.55 + 0.3 * Math.sin(t * 5 + k)));
  }
  text_c(cv, FONTS.bold, '深淵壁壘', s.x, s.y - 58, 12.5, hex('ffe6a7'), 4, rgba(0.03, 0.02, 0.02, 0.92));
}

// ---------------------------------------------------------------------------
// player ground effects
// ---------------------------------------------------------------------------
function draw_player_ground_fx(cv, g) {
  const p = g.player;
  if (p.dead) return;
  const t = g.clock;
  const breathe = 0.5 + 0.5 * Math.sin(t * 3.2);
  glow(cv, p.x, p.y + 8, 128, rgba(0.4, 0.9, 1.0, 0.18 + 0.06 * breathe));
  if (p.dash_fx_t > 0) {
    const k = clamp(p.dash_fx_t / 0.3, 0, 1);
    const a = v2(p.x, p.y + 6);
    let dirv = v2(p.dash_ex - p.dash_sx, p.dash_ey - p.dash_sy);
    if (dirv.len() < 1) dirv = vpolar(p.facing);
    const dv = dirv.norm();
    const b = a.sub(dv.mul(26 + 112 * k));
    cv.line(a.x, a.y, b.x, b.y, rgba(0.4, 0.9, 0.97, 0.16 * k), 18 * k + 4);
    cv.line(a.x, a.y, b.x, b.y, rgba(0.75, 0.98, 1.0, 0.6 * k), 3);
  }
  if (p.blocking_t > 0) {
    const a2 = 0.6 + 0.25 * Math.sin(t * 16);
    glow(cv, p.x, p.y - 8, 40, rgba(1.0, 0.85, 0.5, 0.35 * a2));
    const fa = p.facing;
    cv.arc(p.x, p.y - 8, 22, fa - 0.9, fa + 0.9, 20, rgba(1.0, 0.95, 0.78, 0.85 * a2), 4);
  }
}

// ---------------------------------------------------------------------------
// particles / rings / floating texts
// ---------------------------------------------------------------------------
const tmpCol = { r: 0, g: 0, b: 0, a: 0 };
function c4(r, g, b, a) {
  tmpCol.r = r;
  tmpCol.g = g;
  tmpCol.b = b;
  tmpCol.a = a;
  return tmpCol;
}
function draw_particles(cv, g, under) {
  const cores = [];
  const sparks = [];
  const shards = [];
  for (const p of g.particles) {
    if (p.under !== under) continue;
    const k = clamp(p.life / p.max_life, 0, 1);
    const c = p.color;
    switch (p.shape) {
      case 'dust': {
        const fade = clamp((1 - k) * 7, 0, 1) * Math.pow(k, 0.62);
        glow(cv, p.x, p.y, p.size * 2.65, c4(c.r * 0.6, c.g * 0.56, c.b * 0.5, clamp(p.alpha * fade, 0, 1)));
        break;
      }
      case 'spark': {
        const a = Math.pow(k, 0.7) * p.alpha;
        glow(cv, p.x, p.y, Math.max(6, p.size * 4.6), c4(c.r, c.g, c.b, a * 0.65));
        sparks.push(p, a);
        break;
      }
      case 'shard':
        shards.push(p, Math.pow(k, 0.8) * p.alpha);
        break;
      case 'ember': {
        const tw = 0.68 + 0.32 * Math.sin((p.max_life - p.life) * 7.5 + p.sway);
        const a3 = k * tw * p.alpha;
        glow(cv, p.x, p.y, Math.max(8, p.size * 7), c4(c.r, c.g, c.b, a3 * 0.8));
        cores.push(p, Math.max(0.7, p.size * 0.45), Math.min(1, a3 * 0.95));
        break;
      }
      default: {
        const a4 = Math.pow(k, 0.72) * p.alpha;
        glow(cv, p.x, p.y, Math.max(7, p.size * 7), c4(c.r, c.g, c.b, a4 * 0.85));
        cores.push(p, Math.max(0.7, p.size * 0.52), a4);
      }
    }
  }
  for (let i = 0; i < cores.length; i += 3) {
    const p = cores[i];
    const r = cores[i + 1];
    cv.textureRect('dot', p.x - r, p.y - r, r * 2, r * 2, c4(p.color.r, p.color.g, p.color.b, cores[i + 2]));
  }
  for (let i = 0; i < sparks.length; i += 2) {
    const p = sparks[i];
    cv.line(p.x, p.y, p.x - p.vx * 0.036, p.y - p.vy * 0.036, c4(p.color.r, p.color.g, p.color.b, Math.min(1, sparks[i + 1] * 0.95)), Math.max(1, p.size));
  }
  for (let i = 0; i < shards.length; i += 2) {
    const p = shards[i];
    cv.polygon(Minis.star_pts(p.x, p.y, p.size * 1.8, p.size * 0.9, 4, p.rot), c4(p.color.r, p.color.g, p.color.b, shards[i + 1]));
  }
}

function draw_rings(cv, g) {
  for (const r of g.rings) {
    if (r.delay > 0) continue;
    const prog = clamp(1 - r.life / r.max_life, 0, 1);
    const e = smoothstep(0, 1, prog);
    const rr = Math.max(1, lerp(r.r0, r.r1, e));
    const a = Math.pow(clamp(r.life / r.max_life, 0, 1), 0.8);
    const c = r.color;
    if (r.fill > 0) cv.circle(r.x, r.y, rr, rgba(c.r, c.g, c.b, r.fill * a));
    const wd = r.width * (0.38 + 0.62 * (1 - prog));
    cv.arc(r.x, r.y, rr, 0, TAU, Math.max(18, Math.floor(rr)), rgba(c.r, c.g, c.b, 0.86 * a), Math.max(0.8, wd));
  }
}

function draw_texts(cv, g) {
  for (const tx of g.texts) {
    const k = clamp(tx.life / tx.max_life, 0, 1);
    const a = k < 0.28 ? k / 0.28 : 1;
    const pop = k > 0.82 ? 1 + (k - 0.82) * 1.4 : 1;
    const c = tx.color;
    text_c(cv, tx.serif ? FONTS.serif : FONTS.bold, tx.text, tx.x, tx.y, tx.size * pop, rgba(c.r, c.g, c.b, a), 4, rgba(0.02, 0.015, 0.02, 0.9 * a));
  }
}

// ---------------------------------------------------------------------------
// shurikens / lances / flying shield / orbs
// ---------------------------------------------------------------------------
function draw_shurikens(cv, g) {
  for (let pass_i = 0; pass_i < 2; pass_i++) {
    for (const sh of g.shurikens) {
      if (!sh.alive) continue;
      const golden = sh.golden;
      if ((pass_i === 0) === golden) continue;
      const r = sh.r;
      const fade = clamp(sh.age / 0.15, 0, 1);
      const k_scale = r / 45;
      cv.setTransform(sh.x, sh.y, sh.rot, k_scale, k_scale);
      cv.texture(golden ? 'disc_gold' : 'disc_white', -96, -96, rgba(1, 1, 1, fade));
      cv.resetTransform();
      if (golden) glow(cv, sh.x, sh.y, r * 3.6, rgba(1.0, 0.8, 0.36, 0.3 * fade));
    }
  }
}

function draw_orbs(cv, g) {
  const t = g.clock;
  for (const o of g.orbs) {
    const age = o.age;
    const a = clamp(age / 0.4, 0, 1) * clamp((ORB_LIFE - age) / 0.8, 0, 1);
    const blink = ORB_LIFE - age > 2.5 ? 1 : 0.55 + 0.45 * Math.sin(t * 14);
    glow(cv, o.x, o.y, 86, rgba(0.35, 0.7, 1.0, 0.5 * a * blink));
    cv.circle(o.x, o.y, ORB_R, rgba(0.1, 0.3, 0.6, 0.55 * a));
    for (let k = 0; k < 3; k++) {
      const a0 = t * 2.2 + (k * TAU) / 3;
      cv.arc(o.x, o.y, ORB_R * 0.8, a0, a0 + 1.6, 14, rgba(0.6, 0.88, 1.0, 0.85 * a * blink), 2.6);
    }
    cv.arc(o.x, o.y, ORB_R, 0, TAU, 36, rgba(0.55, 0.85, 1.0, 0.9 * a * blink), 2);
  }
}

const LANCE_SHAFT = hex('947141');
const LANCE_BAND = hex('ffe7ae');
const LANCE_HEAD = [hex('fff9e2'), hex('e8b95a'), hex('b47a2a'), hex('f3d48a')];
function draw_lances(cv, g) {
  const t = g.clock;
  for (const l of g.lances) {
    const dir = l.dir;
    const px = l.x;
    const py = l.y;
    cv.line(px + 4 - dir.x * 36, py + 10 - dir.y * 36, px + 4 + dir.x * 48, py + 10 + dir.y * 48, rgba(0, 0, 0, 0.35), 10);
    cv.line(px - dir.x * 44, py - dir.y * 44, px - dir.x * 190, py - dir.y * 190, rgba(0.72, 0.88, 0.92, 0.17), 13);
    cv.line(px - dir.x * 46, py - dir.y * 46, px - dir.x * 136, py - dir.y * 136, rgba(1.0, 0.94, 0.78, 0.42), 4);
    glow(cv, px, py, 88, rgba(1.0, 0.76, 0.42, 0.42));
    cv.setTransform(px, py, Math.atan2(dir.y, dir.x), 1.6, 1.0);
    cv.line(-52, 0, 40, 0, rgba(0.04, 0.03, 0.02, 0.94), 6);
    cv.line(-52, 0, 40, 0, LANCE_SHAFT, 4);
    cv.line(-51, -1, 40, -1, rgba(1.0, 0.88, 0.62, 0.62), 1.2);
    for (const bx of [-34, -8, 16]) cv.line(bx, -3.4, bx, 3.4, LANCE_BAND, 2.4);
    const rw = Math.sin(t * 12 + l.id) * 4;
    cv.line(-48, -1, -84, -11 + rw, rgba(0.78, 0.24, 0.26, 0.9), 3);
    cv.line(-48, 2, -80, 12 - rw, rgba(0.96, 0.78, 0.46, 0.75), 2);
    const head = [64, 0, 40, -9, 32, 0, 40, 9];
    cv.polygonColors(head, LANCE_HEAD);
    cv.polyline([...head, 64, 0], rgba(0.24, 0.14, 0.05, 0.95), 1.8);
    cv.line(36, 0, 60, 0, rgba(0.3, 0.18, 0.07, 0.62), 1.2);
    cv.line(30, -6, 30, 6, LANCE_BAND, 2.6);
    cv.arc(64, 0, 13, -1, 1, 8, rgba(0.5, 0.92, 0.96, 0.55), 1.6);
    cv.resetTransform();
  }
}

function draw_flying_shield(cv, g) {
  const s = g.shield;
  if (s.state !== 'flying') return;
  const vel = v2(s.vx, s.vy);
  const u = vel.len() > 0.01 ? vel.norm() : v2(1, 0);
  cv.line(s.x, s.y, s.x - u.x * 152, s.y - u.y * 152, rgba(1.0, 0.82, 0.42, 0.22), 24);
  cv.line(s.x - u.x * 10, s.y - u.y * 10, s.x - u.x * 78, s.y - u.y * 78, rgba(1.0, 0.96, 0.84, 0.7), 4);
  glow(cv, s.x, s.y, 118, rgba(1.0, 0.8, 0.38, 0.62));
  glow(cv, s.x, s.y, 62, rgba(1.0, 0.94, 0.74, 0.45));
  cv.setTransform(s.x, s.y, s.rot, 1, 1);
  Minis.draw_shield_local(cv, 15, 0.65);
  cv.resetTransform();
}

// ---------------------------------------------------------------------------
// labels above actors
// ---------------------------------------------------------------------------
function hp_segments(cv, center_x, y, width, height, ratio, c) {
  const rx = center_x - width * 0.5 - 2;
  cv.rect(rx, y - 2, width + 4, height + 4, rgba(0.02, 0.015, 0.02, 0.82));
  cv.rect(rx, y - 2, width + 4, height + 4, rgba(0.08, 0.07, 0.06, 0.95), false, 1.2);
  cv.rect(center_x - width * 0.5, y, width, height, rgba(0.12, 0.09, 0.08, 0.95));
  const segs = 5;
  const gap = 1.5;
  const seg_w = (width - gap * (segs - 1)) / segs;
  const filled = ratio * segs;
  for (let i = 0; i < segs; i++) {
    const amt = clamp(filled - i, 0, 1);
    if (amt <= 0) continue;
    const sx = center_x - width * 0.5 + i * (seg_w + gap);
    cv.rect(sx, y, seg_w * amt, height, c);
    cv.rect(sx, y, seg_w * amt, height * 0.42, rgba(1, 1, 1, 0.22));
  }
}

const GUARD_LABELS = {
  aim: ['深淵守衛・投槍', hex('ffb08a')],
  windup: ['深淵守衛・警覺', hex('ffc477')],
  thrust: ['深淵守衛・突刺！', hex('ffe6b0')],
  recover: ['深淵守衛・硬直', hex('ad9e83')],
};
function draw_guard_ui(cv, g, gd) {
  const t = g.clock;
  const state = gd.state;
  if (state === 'windup') {
    const ex = gd.x;
    const ey = gd.y - 54 + Math.sin(t * 16) * 1.8;
    cv.circle(ex, ey, 12.5, rgba(0.07, 0.045, 0.03, 0.94));
    cv.arc(ex, ey, 12.5, 0, TAU, 24, rgba(1.0, 0.8, 0.5, 0.96), 2);
    text_c(cv, FONTS.bold, '!', ex, ey - 0.5, 17, hex('ffe1a3'));
  } else if (state === 'thrust') {
    text_c(cv, FONTS.bold, '突刺！', gd.x, gd.y - 54, 14, hex('ffe6b0'), 5, rgba(0.03, 0.02, 0.02, 0.92));
  }
  const lab = GUARD_LABELS[state];
  if (lab) text_c(cv, FONTS.bold, lab[0], gd.x, gd.y - 36, 11.5, lab[1], 4, rgba(0.03, 0.02, 0.02, 0.9));
}

function draw_boss_ui(cv, g) {
  const b = g.boss;
  if (b.state === 'dying') return;
  const t = g.clock;
  const c = b.phase === 2 ? hex('ffb0a8') : hex('f29aa8');
  text_c(cv, FONTS.bold, 'Lv.60 深淵守望者 阿爾莫切', b.x, b.y - 146, 13, c, 5, rgba(0.025, 0.015, 0.02, 0.92));
  hp_segments(cv, b.x, b.y - 135, 94, 5, b.hp / 2, b.phase === 2 ? hex('e55a66') : hex('c3415b'));
  if (b.state === 'stagger') {
    for (let i = 0; i < 5; i++) {
      const a = t * 3.4 + (i * TAU) / 5;
      const spx = b.x + Math.cos(a) * 48;
      const spy = b.y - 108 + Math.sin(a) * 12 + Math.sin(t * 5 + i) * 2;
      const sz = 6.5 + 1.6 * Math.sin(t * 8 + i * 1.7);
      cv.polygon(Minis.star_pts(spx, spy, sz, sz * 0.34, 4, t * 2.1 + i), rgba(1.0, 0.9, 0.64, 0.92));
    }
  }
}

function draw_player_ui(cv, g) {
  const p = g.player;
  const t = g.clock;
  let base_name_y = Math.max(p.y - 44, 104);
  base_name_y = Math.min(base_name_y, ROOM_Y + ROOM_H - 36);
  const name_x = clamp(p.x, ROOM_X + 92, ROOM_X + ROOM_W - 92);
  const bob = Math.sin(t * 4) * 2;
  const mx = name_x;
  const my = base_name_y - 31 + bob;
  cv.polygon([mx - 12, my - 13, mx + 12, my - 13, mx, my + 8], rgba(0.03, 0.02, 0.03, 0.86), true);
  cv.polygon([mx - 9, my - 10, mx + 9, my - 10, mx, my + 4], rgba(1.0, 0.86, 0.46, 0.98), true);
  box_r(cv, mx - 21, my - 39, 42, 23, rgba(0.04, 0.1, 0.12, 0.94), rgba(0.55, 0.93, 0.98, 0.95), 2, 11);
  text_c(cv, FONTS.bold, '你', mx, my - 27.5, 15, hex('b8f6ff'));
  const name_col = p.stun > 0 ? hex('ffd08a') : hex('8debf5');
  text_c(cv, FONTS.bold, 'Lv.60 見習討伐者', name_x, base_name_y, 13, name_col, 5, rgba(0.02, 0.015, 0.02, 0.94));
  const ratio = (5 - p.marks) / 5;
  let bar_col = hex('58e0a6');
  if (p.marks >= 4) bar_col = hex('ff5c68');
  else if (p.marks >= 3) bar_col = hex('f5b25c');
  hp_segments(cv, name_x, base_name_y + 11, 86, 5, ratio, bar_col);
  if (p.stun > 0) {
    text_c(cv, FONTS.bold, `暈眩 ${p.stun.toFixed(1)}s`, name_x, base_name_y - 58, 13, hex('ffd08a'), 4, rgba(0.03, 0.02, 0.02, 0.9));
    const hcx = p.x;
    const hcy = p.y - 30;
    for (let k = 0; k < 3; k++) {
      const sa = g.clock * 6 + (k * TAU) / 3;
      cv.polygon(Minis.star_pts(hcx + Math.cos(sa) * 14, hcy + Math.sin(sa) * 5, 5.5, 2.2, 5, sa), rgba(1.0, 0.86, 0.4, 0.95));
    }
    const frac = clamp(p.stun / Math.max(0.01, p.stun_max), 0, 1);
    cv.arc(p.x, p.y + 4, 20, -PI * 0.5, -PI * 0.5 + TAU * frac, 32, rgba(1.0, 0.75, 0.4, 0.9), 3);
  }
}

// ---------------------------------------------------------------------------
// world prompts
// ---------------------------------------------------------------------------
export function key_prompt(cv, g, text, px, py, opts = {}) {
  const tone = PROMPT_TONES[opts.tone || 'gold'] || PROMPT_TONES.gold;
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0.01) return;
  const key = opts.key || '';
  const small = !!opts.small;
  const fs = small ? 11 : 12;
  const h = small ? 24 : 29;
  const pad_x = small ? 9 : 11;
  let key_w = 0;
  if (key !== '') key_w = Math.max(20, measure(FONTS.mono, key, small ? 10 : 11) + 12);
  const tw = measure(FONTS.bold, text, fs);
  const gap = key !== '' ? 7 : 0;
  const w = pad_x * 2 + key_w + gap + tw;
  const bx = clamp(px - w * 0.5, 8, W - w - 8);
  const by = py - h * 0.5;
  if (opts.pointer ?? true) {
    cv.polygon([px - 6, by + h - 1, px, by + h + 7, px + 6, by + h - 1], withA(tone.bg, alpha), true);
    cv.polyline([px - 6, by + h - 0.5, px, by + h + 7, px + 6, by + h - 0.5], withA(tone.border, alpha), 1.3);
  }
  box_r(cv, bx, by, w, h, withA(tone.bg, tone.bg.a * alpha), withA(tone.border, tone.border.a * alpha), 1, 5);
  cv.rect(bx + 2, by + 2, w - 4, h * 0.38, rgba(1, 1, 1, 0.045 * alpha));
  let tx = bx + pad_x;
  if (key !== '') {
    const kh = small ? 17 : 20;
    const ky = by + (h - kh) * 0.5;
    box_r(cv, tx, ky, key_w, kh, rgba(0.01, 0.01, 0.01, 0.62 * alpha), withA(tone.keyborder, tone.keyborder.a * alpha), 1, 3);
    text_c(cv, FONTS.mono, key, tx + key_w * 0.5, ky + kh * 0.5 - 0.5, small ? 10.5 : 11.5, withA(tone.key, alpha));
    tx += key_w + gap;
  }
  const asc = ascent(FONTS.bold, fs);
  const desc = descent(FONTS.bold, fs);
  cv.text(FONTS.bold, tx, by + h * 0.5 + (asc - desc) * 0.5 + 0.5, text, fs, withA(tone.text, alpha));
}

function draw_world_prompts(cv, g) {
  if (g.state !== 'playing') return;
  const t = g.clock;
  const p = g.player;
  const s = g.shield;
  if (!p.dead && p.stun <= 0) {
    const base_y = Math.max(p.y - 112, 132);
    const base_x = clamp(p.x, 250, W - 250);
    if (p.charging) {
      // the cast bar at the bottom of the screen shows the charge
    } else if (s.state === 'carried') {
      key_prompt(cv, g, '按住 Q 集氣 0.5 秒', base_x, base_y, { key: 'Q', tone: 'gold', alpha: 0.78 + 0.22 * Math.sin(t * 5) });
    } else if (p.blocking_t > 0) {
      key_prompt(cv, g, '格擋中…', base_x, base_y, { tone: 'gold', alpha: 0.95 });
    }
  }
  if (s.state === 'ground') {
    const sd = Math.hypot(p.x - s.x, p.y - s.y);
    if (sd < 210 && p.stun <= 0) key_prompt(cv, g, 'G 撿起', s.x, s.y - 82, { tone: 'gold', alpha: 0.74 + 0.24 * Math.sin(t * 5), small: true });
  }
  if (g.boss.state === 'stagger') {
    key_prompt(cv, g, `原地失衡 ${g.boss.state_t.toFixed(1)}s — G 撿回盾牌再射`, g.boss.x, g.boss.y - 182, { tone: 'teal', small: true, pointer: false, alpha: 0.95 });
  }
}

// ---------------------------------------------------------------------------
// aim chevrons while charging Q
// ---------------------------------------------------------------------------
function draw_aim_line(cv, g) {
  const p = g.player;
  const s = g.shield;
  if (g.state !== 'playing' || !p.charging || s.state !== 'carried' || p.dead) return;
  const ox = p.x;
  const oy = p.y;
  const ang = g.get_aim_angle();
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const vx = -uy;
  const vy = ux;
  const full = p.charge >= CHARGE_TIME;
  const fade = clamp(p.charge / 0.08, 0, 1);
  for (let k = 0; k < AIM_CHEVRONS; k++) {
    const a = AIM_START + k * AIM_SPACING;
    const tipx = ox + ux * (a + AIM_DEPTH);
    const tipy = oy + uy * (a + AIM_DEPTH);
    const tip2x = ox + ux * (a + AIM_DEPTH + AIM_THICK);
    const tip2y = oy + uy * (a + AIM_DEPTH + AIM_THICK);
    const alpha = (0.62 + 0.06 * k) * fade * (full ? 1 : 0.92);
    const front = rgba(0.95, 0.96, 0.97, alpha);
    const rear = rgba(0.72, 0.74, 0.77, alpha * 0.9);
    for (const side of [1, -1]) {
      const backx = ox + ux * a + vx * AIM_HALF_H * side;
      const backy = oy + uy * a + vy * AIM_HALF_H * side;
      const back2x = ox + ux * (a + AIM_THICK) + vx * AIM_HALF_H * side;
      const back2y = oy + uy * (a + AIM_THICK) + vy * AIM_HALF_H * side;
      cv.polygonColors([backx, backy, tipx, tipy, tip2x, tip2y, back2x, back2y], [rear, rear, front, front], true);
      cv.line(back2x, back2y, tip2x, tip2y, rgba(1, 1, 1, alpha * 0.5), 1.2);
    }
  }
}

// ---------------------------------------------------------------------------
// full-screen flashes (screen layer, not shaken)
// ---------------------------------------------------------------------------
export function draw_screen_fx(cv, g) {
  if (g.state === 'playing' && g.player.marks >= 4 && !g.player.dead) {
    const a = 0.06 + 0.04 * Math.sin(g.clock * 5.2);
    const c = rgba(0.62, 0.06, 0.1, a);
    cv.rect(0, 0, W, 70, c);
    cv.rect(0, H - 70, W, 70, c);
    cv.rect(0, 0, 60, H, c);
    cv.rect(W - 60, 0, 60, H, c);
  }
  if (g.flash_red > 0.003) cv.rect(0, 0, W, H, rgba(0.6, 0.08, 0.13, Math.min(0.58, g.flash_red * 1.15)));
  if (g.flash_gold > 0.003) cv.rect(0, 0, W, H, rgba(1.0, 0.82, 0.48, Math.min(0.5, g.flash_gold * 0.8)));
  if (g.flash_white > 0.003) cv.rect(0, 0, W, H, rgba(1.0, 0.97, 0.9, Math.min(0.75, g.flash_white * 0.85)));
}
