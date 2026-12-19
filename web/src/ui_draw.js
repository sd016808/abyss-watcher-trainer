// HUD / menus / overlays (port of scripts/ui_draw.gd). Screen space 1600x900.
import { hex, rgba, withA, TRANSPARENT } from './gfx.js';
import { FONTS, measure, ascent, descent } from './text.js';
import { v2, TAU, PI, clamp, fposmod } from './math.js';
import { W, H, AX0, AY0, AW, AH, GUARD_REACH, CHARGE_TIME, MOUSE_LEFT, MOUSE_RIGHT } from './game.js';

const C_GOLD = hex('d7b372');

const CALLOUT_TONES = { gold: hex('f5cb69'), red: hex('f06c70'), amber: hex('f2ae56'), teal: hex('7ddbe1'), violet: hex('c08de8') };

const GUIDE_CARDS = [
  ['01', '滑鼠行走', '按住設定的左鍵或右鍵，角色會朝游標移動；放開即停下。可在左側切換左／右鍵。', 'mouse', hex('6fbfd0')],
  ['02', '短距衝刺', '按 Space 朝游標方向瞬移一小段距離。冷卻 6 秒，冷卻期間無法使用。', 'dash', hex('7fdbe6')],
  ['03', '致命規則', '碰到 BOSS 一次即死；生命 5 格（頭上血條），手裡劍、守衛戳刺、長槍各扣 1 格。BOSS 旋轉著在場內反彈移動，生命不會回復。', 'skull', hex('e06a72')],
  ['04', '守衛與長槍', '守衛站在場地四邊，太靠近會被往內猛戳；他們也會從牆邊投出長槍。擊中會擊飛並暈眩。', 'guard', hex('f0b060')],
  ['05', '黃金手裡劍', 'BOSS 丟出的白盾會分裂成 6 個手裡劍，其中一個撞牆後變金黃；走到它的路徑前方，逼近時按 G 格擋，即可掉落盾牌。', 'gold', hex('f3ca74')],
  ['06', '盾牌集氣射擊', '走到盾牌旁按 G 撿起，按住 Q 集氣 0.5 秒，集滿後放開 Q 朝游標射出（未集滿放開＝取消）；集氣不能移動、可調方向，被擊暈會中斷。命中 BOSS 2 次通關，落點都要撿回再射。', 'shoot', hex('f3ca74')],
];

// ---------------------------------------------------------------------------
// primitives
// ---------------------------------------------------------------------------
const sb = (cv, x, y, w, h, bg, border = TRANSPARENT, bw = 1, radius = 3, shadow = TRANSPARENT, shadowSize = 0) =>
  cv.styleBox(x, y, w, h, bg, border, bw, radius, shadow, shadowSize);
const midY = (font, fs) => (ascent(font, fs) - descent(font, fs)) * 0.5;

function tl(cv, font, text, left, cy, size, c) {
  const fs = Math.round(size);
  cv.text(font, left, cy + midY(font, fs), text, fs, c);
  return measure(font, text, fs);
}
function t_right(cv, font, text, right, cy, size, c) {
  const fs = Math.round(size);
  const w = measure(font, text, fs);
  cv.text(font, right - w, cy + midY(font, fs), text, fs, c);
  return w;
}
function tc(cv, font, text, center_x, cy, size, c) {
  const fs = Math.round(size);
  const w = measure(font, text, fs);
  cv.text(font, center_x - w * 0.5, cy + midY(font, fs), text, fs, c);
  return w;
}
function t_outline(cv, font, text, left, cy, size, c, outline, ocol = rgba(0.02, 0.015, 0.02, 0.9)) {
  const fs = Math.round(size);
  const by = cy + midY(font, fs);
  if (ocol.a > 0) cv.text(font, left, by, text, fs, ocol, outline);
  cv.text(font, left, by, text, fs, c);
}
function wrap_text(font, text, size, max_w) {
  const lines = [];
  const fs = Math.round(size);
  let cur = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const test = cur + ch;
    if (cur !== '' && measure(font, test, fs) > max_w) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur !== '' || lines.length === 0) lines.push(cur);
  return lines;
}
function diamond(cv, cx, cy, rx, ry, c) {
  cv.polygon([cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy], c, true);
}
function kbd(cv, g, key, x, cy, fs = 10) {
  const w = measure(FONTS.mono, key, Math.round(fs)) + 12;
  const h = fs + 8;
  sb(cv, x, cy - h * 0.5, w, h, rgba(0.01, 0.01, 0.01, 0.58), rgba(0.85, 0.7, 0.45, 0.42), 1, 3);
  tc(cv, FONTS.mono, key, x + w * 0.5, cy, fs, hex('f2d79e'));
  return w;
}
const shieldPts = (cx, cy, s) => [cx, cy - s, cx + s * 0.8, cy - s * 0.62, cx + s * 0.76, cy + s * 0.15, cx, cy + s * 0.95, cx - s * 0.76, cy + s * 0.15, cx - s * 0.8, cy - s * 0.62];

function key_icon(cv, g, kind, cx, cy, r, active = true) {
  cv.circle(cx, cy, r, rgba(0.05, 0.035, 0.05, 0.95));
  cv.arc(cx, cy, r, 0, TAU, 28, rgba(0.8, 0.64, 0.4, 0.65), 1.6);
  if (kind === 'shield' || kind === 'shoot') {
    const s = r * 0.62;
    cv.polygon(shieldPts(cx, cy, s), active ? hex('f6d489') : hex('8d7b62'), true);
    diamond(cv, cx, cy, s * 0.3, s * 0.42, active ? hex('7b4a16') : hex('514434'));
  } else if (kind === 'dash') {
    const lc = active ? hex('a9eef6') : hex('77898f');
    for (let k = 0; k < 3; k++) {
      const yy = cy - r * 0.34 + k * r * 0.34;
      cv.line(cx - r * 0.6 + k * r * 0.12, yy, cx - r * 0.05, yy, lc, 2);
    }
    cv.polygon([cx + r * 0.05, cy - r * 0.52, cx + r * 0.6, cy, cx + r * 0.05, cy + r * 0.52, cx - r * 0.12, cy + r * 0.3, cx + r * 0.2, cy, cx - r * 0.12, cy - r * 0.3],
      active ? hex('b9f5fb') : hex('88989c'));
  } else if (kind === 'gold') {
    const pts = [];
    for (let k = 0; k < 16; k++) {
      const a = -PI * 0.5 + (k * TAU) / 16;
      const rr = k % 2 === 0 ? r * 0.72 : r * 0.26;
      pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    cv.polygon(pts, active ? hex('ffd879') : hex('8a775d'));
    cv.circle(cx, cy, r * 0.15, hex('7a4a12'));
  } else if (kind === 'block') {
    cv.polygon([cx, cy - r * 0.6, cx + r * 0.55, cy - r * 0.38, cx + r * 0.48, cy + r * 0.18, cx, cy + r * 0.66, cx - r * 0.48, cy + r * 0.18, cx - r * 0.55, cy - r * 0.38],
      active ? hex('f2cf8a') : hex('857866'), true);
    diamond(cv, cx, cy, r * 0.2, r * 0.28, active ? hex('6f4314') : hex('5d5243'));
  } else if (kind === 'skull') {
    const sc = active ? hex('f2a6a6') : hex('8b7e7e');
    cv.circle(cx, cy - r * 0.12, r * 0.46, sc);
    cv.rect(cx - r * 0.26, cy + r * 0.12, r * 0.52, r * 0.34, sc);
    cv.circle(cx - r * 0.18, cy - r * 0.15, r * 0.11, hex('291317'));
    cv.circle(cx + r * 0.18, cy - r * 0.15, r * 0.11, hex('291317'));
  } else if (kind === 'guard') {
    cv.polygon([cx - r * 0.42, cy - r * 0.45, cx + r * 0.05, cy - r * 0.55, cx + r * 0.05, cy + r * 0.45, cx - r * 0.42, cy + r * 0.28], hex('d9a55c'), true);
    cv.line(cx + r * 0.26, cy + r * 0.6, cx + r * 0.62, cy - r * 0.62, hex('ffe6ae'), 2.4);
    cv.polygon([cx + r * 0.62, cy - r * 0.66, cx + r * 0.76, cy - r * 0.92, cx + r * 0.5, cy - r * 0.72], hex('ffe6ae'), true);
  } else if (kind === 'mouse') {
    const mc = hex('9fe3ee');
    sb(cv, cx - r * 0.33, cy - r * 0.55, r * 0.66, r * 1.1, rgba(0.07, 0.1, 0.12, 0.65), mc, 2, Math.floor(r * 0.34));
    cv.line(cx - r * 0.33, cy - r * 0.16, cx + r * 0.33, cy - r * 0.16, mc, 1.6);
    cv.line(cx, cy - r * 0.55, cx, cy - r * 0.16, mc, 1.6);
    cv.polygon([cx, cy - r * 0.5, cx - r * 0.26, cy - r * 0.16, cx + r * 0.26, cy - r * 0.16], mc, true);
  }
}

// ---------------------------------------------------------------------------
// buttons (register click rects)
// ---------------------------------------------------------------------------
const hovering = (g, x, y, w, h) => g.mouse_pos.x >= x && g.mouse_pos.x <= x + w && g.mouse_pos.y >= y && g.mouse_pos.y <= y + h;

function primary_button(cv, g, id, x, y, w, h, label, fs = 17) {
  g.click_rects[id] = { x, y, w, h };
  const hov = hovering(g, x, y, w, h);
  const press = hov && g.mouse_left_down;
  const ry = y + (press ? 1.5 : 0);
  if (hov) cv.rect(x - 4, ry - 4, w + 8, h + 8, rgba(0.95, 0.78, 0.46, 0.12));
  sb(cv, x, ry, w, h, rgba(0.045, 0.032, 0.02, 0.95), hex('ffe9b8'), 2, 4);
  const ix = x + 2;
  const iy = ry + 2;
  const iw = w - 4;
  const ih = h - 4;
  cv.rect(ix, iy, iw, ih * 0.45, hov ? hex('ffedc2') : hex('f6dda2'));
  cv.rect(ix, iy + ih * 0.45, iw, ih * 0.3, hov ? hex('eac27e') : hex('d5aa64'));
  cv.rect(ix, iy + ih * 0.75, iw, ih * 0.25, hov ? hex('b68644') : hex('9f7338'));
  const sweep_x = fposmod(g.clock * 85, iw + 120) - 60;
  const cl = (v) => ix + Math.min(iw, Math.max(0, v));
  cv.polygon([cl(sweep_x), iy, cl(sweep_x + 28), iy, cl(sweep_x + 6), iy + ih, cl(sweep_x - 22), iy + ih], rgba(1, 0.98, 0.9, 0.1), true);
  const text_w = measure(FONTS.bold, label, Math.floor(fs));
  const icon_w = 26;
  const tx = x + (w - (text_w + icon_w)) * 0.5;
  tc(cv, FONTS.bold, label, tx + text_w * 0.5, ry + h * 0.5 - 0.5, fs, hex('211407'));
  const kx = tx + text_w + icon_w * 0.5;
  const ky = ry + h * 0.5;
  cv.polygon(shieldPts(kx, ky, 10), rgba(0.12, 0.07, 0.03, 0.95), true);
  diamond(cv, kx, ky, 3, 4.2, rgba(0.93, 0.78, 0.5, 0.9));
}
function endless_button(cv, g, id, x, y, w, h) {
  g.click_rects[id] = { x, y, w, h };
  const hov = hovering(g, x, y, w, h);
  const ry = y + (hov && g.mouse_left_down ? 1.5 : 0);
  if (hov) cv.rect(x - 4, ry - 4, w + 8, h + 8, rgba(0.7, 0.5, 0.95, 0.12));
  sb(cv, x, ry, w, h, hov ? rgba(0.2, 0.12, 0.28, 0.97) : rgba(0.13, 0.08, 0.19, 0.95), hov ? hex('e2c6ff') : rgba(0.78, 0.6, 0.95, 0.7), 2, 4);
  cv.rect(x + 2, ry + 2, w - 4, (h - 4) * 0.45, rgba(0.75, 0.55, 1.0, hov ? 0.16 : 0.1));
  const label = '無盡挑戰';
  const fs = 18;
  const tw = measure(FONTS.bold, label, fs);
  const iw = 30;
  const tx = x + (w - tw - iw) * 0.5;
  tl(cv, FONTS.bold, label, tx, ry + h * 0.5 - 0.5, fs, hov ? hex('fbf0ff') : hex('ead6ff'));
  // infinity sign
  const cx = tx + tw + iw * 0.5 + 2;
  const cy = ry + h * 0.5;
  const ic = hov ? hex('f3e6ff') : hex('cfa8f5');
  cv.arc(cx - 5, cy, 4.6, 0, TAU, 18, ic, 2);
  cv.arc(cx + 5, cy, 4.6, 0, TAU, 18, ic, 2);
}
function ghost_button(cv, g, id, x, y, w, h, label, fs = 14) {
  g.click_rects[id] = { x, y, w, h };
  const hov = hovering(g, x, y, w, h);
  sb(cv, x, y, w, h, hov ? rgba(0.17, 0.13, 0.12, 0.96) : rgba(0.1, 0.08, 0.085, 0.92), hov ? rgba(0.96, 0.82, 0.6, 0.9) : rgba(0.76, 0.62, 0.43, 0.5), 1, 3);
  tc(cv, FONTS.bold, label, x + w * 0.5, y + h * 0.5 - 0.5, fs, hov ? hex('fff1d2') : hex('e6d5b8'));
}
function segmented(cv, g, lx, ly, lw, lh, rx) {
  sb(cv, lx - 2, ly - 2, rx + lw - lx + 4, lh + 4, rgba(0.01, 0.01, 0.01, 0.55), rgba(0.75, 0.61, 0.37, 0.36), 1, 3);
  const defs = [['walk_left', lx, '左鍵行走', g.walk_button === MOUSE_LEFT], ['walk_right', rx, '右鍵行走', g.walk_button === MOUSE_RIGHT]];
  for (const [id, x, label, active] of defs) {
    g.click_rects[id] = { x, y: ly, w: lw, h: lh };
    const hov = hovering(g, x, ly, lw, lh);
    if (active) {
      cv.rect(x, ly, lw, lh, hex('e2c184'));
      cv.rect(x, ly, lw, lh * 0.45, hex('f2d8a3'));
      cv.rect(x, ly, lw, lh, rgba(1, 0.96, 0.82, 0.65), false, 1);
      tc(cv, FONTS.bold, label, x + lw * 0.5, ly + lh * 0.5 - 0.5, 11.5, hex('211407'));
    } else {
      if (hov) cv.rect(x, ly, lw, lh, rgba(1, 1, 1, 0.05));
      tc(cv, FONTS.ui, label, x + lw * 0.5, ly + lh * 0.5 - 0.5, 11.5, hov ? hex('d1c1a8') : hex('a99b86'));
    }
  }
}
function toggle_button(cv, g, id, x, y, w, h, label_on, active_override = null, label_off = '關閉（靜音）') {
  g.click_rects[id] = { x, y, w, h };
  const active = active_override === null ? !g.muted : !!active_override;
  const hov = hovering(g, x, y, w, h);
  sb(cv, x, y, w, h, active ? rgba(0.08, 0.065, 0.06, 0.86) : rgba(0.03, 0.03, 0.035, 0.86), hov ? rgba(0.96, 0.82, 0.58, 0.8) : rgba(0.75, 0.61, 0.37, 0.38), 1, 3);
  tc(cv, FONTS.bold, active ? label_on : label_off, x + w * 0.5, y + h * 0.5 - 0.5, 11.5, active ? hex('dcbf8b') : hex('8d8172'));
}

// ===========================================================================
// HUD
// ===========================================================================
export function draw_hud(cv, g) {
  draw_plaque(cv, g);
  draw_boss_bar(cv, g);
  draw_callout(cv, g);
  draw_minimap_panel(cv, g);
  draw_action_bar(cv, g);
}

export function draw_cast_bar(cv, g) {
  const p = g.player;
  if (g.state !== 'playing' || !p.charging || p.dead) return;
  const pr = clamp(p.charge / CHARGE_TIME, 0, 1);
  const x = 654;
  const y = 580;
  const w = 292;
  const h = 15;
  cv.rect(x - 2, y - 2, w + 4, h + 4, rgba(0.02, 0.015, 0.01, 0.85));
  cv.rect(x, y, w, h, rgba(0.12, 0.09, 0.07, 0.9));
  const fw = w * pr;
  cv.rect(x, y, fw, h, hex('e8742a'));
  cv.rect(x, y, fw, h * 0.45, hex('f9a65a'));
  if (pr < 1) cv.rect(x + fw - 3, y, 3, h, rgba(1.0, 0.92, 0.75, 0.9));
  else cv.rect(x, y, w, h, rgba(1.0, 0.85, 0.55, 0.9), false, 1.2);
  for (const ex of [x - 7, x + w + 7]) {
    const cy = y + h * 0.5;
    cv.line(ex - 5, cy - 5, ex + 5, cy + 5, rgba(0.85, 0.8, 0.72, 0.9), 2);
    cv.line(ex + 5, cy - 5, ex - 5, cy + 5, rgba(0.85, 0.8, 0.72, 0.9), 2);
  }
  tc(cv, FONTS.bold, '盾牌投擲', x + w * 0.5, y + h * 0.5 - 0.5, 10.5, rgba(1, 0.98, 0.94));
}

function hud_panel(cv, x, y, w, h, accent = C_GOLD) {
  sb(cv, x, y, w, h, rgba(0.048, 0.038, 0.046, 0.9), rgba(0.74, 0.59, 0.37, 0.32), 1, 3, rgba(0, 0, 0, 0.36), 9);
  cv.line(x + 12, y, x + 48, y, withA(accent, 0.92), 2);
  cv.circle(x + 54, y, 1.6, withA(accent, 0.8));
}

function draw_plaque(cv, g) {
  hud_panel(cv, 16, 14, 236, 80);
  const cx = 45;
  const cy = 43;
  cv.circle(cx, cy, 21, rgba(0.06, 0.045, 0.035, 0.95));
  cv.arc(cx, cy, 21, 0, TAU, 32, rgba(0.86, 0.72, 0.47, 0.78), 1.8);
  cv.arc(cx, cy, 17, 0, TAU, 28, rgba(0.05, 0.04, 0.03, 0.9), 3);
  tc(cv, FONTS.serif, 'IV', cx, cy - 0.5, 16, hex('efd59c'));
  tl(cv, FONTS.ui, 'ACT IV · 毀滅城堡', 74, 26, 9.5, hex('a48b62'));
  tl(cv, FONTS.bold, '深淵討伐', 74, 44, 18.5, hex('f2dfbb'));
  cv.line(27, 62, 241, 62, rgba(0.84, 0.71, 0.46, 0.18), 1);
  tl(cv, FONTS.ui, '討伐時間', 27, 78, 9, hex('93856f'));
  tl(cv, FONTS.mono, g.state !== 'menu' ? g.format_time(g.elapsed) : '00:00.0', 72, 77.5, 13.5, hex('ecd8b2'));
  if (g.endless) t_right(cv, FONTS.bold, '無盡挑戰', 241, 26, 9.5, hex('c9a2f0'));
  else if (g.infinite_life) t_right(cv, FONTS.bold, '無限生命', 241, 26, 9.5, hex('9fe3c8'));
  const ph2 = g.boss.phase === 2;
  t_right(cv, FONTS.bold, ph2 ? '第二階段' : '第一階段', 241, 77.5, 11.5, ph2 ? hex('ff9a86') : hex('9fd4db'));
}

function draw_boss_bar(cv, g) {
  const b = g.boss;
  const ph2 = b.phase === 2 && b.state !== 'dying';
  const ccx = 436;
  const ccy = 42;
  cv.circle(ccx, ccy, 31, rgba(0.055, 0.035, 0.07, 0.96));
  cv.arc(ccx, ccy, 31, 0, TAU, 36, hex('d4ad6a'), 2.4);
  cv.arc(ccx, ccy, 26, 0, TAU, 32, rgba(0.04, 0.025, 0.06, 0.95), 4);
  const cc = ph2 ? hex('ff9b7e') : hex('a977e2');
  cv.circle(ccx, ccy, 21, rgba(cc.r * 0.48, cc.g * 0.35, cc.b * 0.52, 0.96));
  const glow_a = 0.18 + 0.1 * Math.sin(g.clock * 4);
  cv.circle(ccx - 5, ccy - 6, 11, withA(cc, 0.42 + glow_a));
  diamond(cv, ccx, ccy + 3, 6.5, 12.5, withA(cc, 0.95));
  diamond(cv, ccx - 2, ccy, 2.3, 5.5, rgba(1, 1, 1, 0.55));
  for (let k = 0; k < 3; k++) {
    const px = ccx - 10 + k * 10;
    cv.polygon([px - 3, ccy - 10, px, ccy - 20 - (k === 1 ? 3 : 0), px + 3, ccy - 10], hex('f0cf8c'), true);
  }
  sb(cv, 458, 8, 704, 64, rgba(0.075, 0.048, 0.04, 0.92), rgba(0.82, 0.64, 0.38, 0.58), 1, 2, rgba(0, 0, 0, 0.4), 8);
  let nx = 476;
  nx += tl(cv, FONTS.bold, '深淵守望者 ', nx, 23, 14.5, hex('e5cfa6'));
  nx += tl(cv, FONTS.bold, '阿爾莫切', nx, 23, 15, hex('fff3d8'));
  tl(cv, FONTS.ui, 'Lv.60 最終首領', nx + 8, 23.5, 10, rgba(0.85, 0.77, 0.65, 0.62));
  if (g.endless) {
    const unit_w = t_right(cv, FONTS.ui, '次', 1148, 23.5, 11.5, hex('c7ad81'));
    const n_w = t_right(cv, FONTS.mono, `${g.stats.hits}`, 1148 - unit_w - 4, 23, 19, hex('e6c8ff'));
    t_right(cv, FONTS.ui, '已擊中', 1148 - unit_w - n_w - 8, 23.5, 11.5, hex('c7ad81'));
  } else {
    const rem_w = t_right(cv, FONTS.mono, `${b.hp}`, 1148, 23, 19, hex('ffe3a3'));
    t_right(cv, FONTS.ui, '擊', 1148, 23.5, 11.5, hex('c7ad81'));
    t_right(cv, FONTS.ui, '剩餘', 1148 - rem_w - 13, 23.5, 11.5, hex('c7ad81'));
  }

  const bx = 476;
  const by = 32;
  const bw = 668;
  const bh = 17;
  cv.rect(bx, by, bw, bh, rgba(0.06, 0.03, 0.035, 0.96));
  const ratio = b.hp / 2;
  if (ratio > 0) {
    const fw = bw * ratio;
    cv.rect(bx, by, fw, bh, ph2 ? hex('c74648') : hex('d29a4c'));
    cv.rect(bx, by, fw, bh * 0.46, ph2 ? hex('f3a25f') : hex('f5d88f'));
    cv.rect(bx, by + bh * 0.72, fw, bh * 0.28, rgba(0.42, 0.15, 0.08, 0.38));
    cv.rect(bx + fw - 4, by, 4, bh, rgba(1, 0.97, 0.86, 0.55));
    const sx = bx + fposmod(g.clock * 118, fw + 90) - 50;
    const x0 = Math.max(bx, sx);
    const x1 = Math.min(bx + fw, sx + 28);
    if (x1 > x0) cv.polygon([x0, by, x1, by, x1 - 7, by + bh, x0 - 7, by + bh], rgba(1, 1, 1, 0.18), true);
  }
  cv.rect(bx, by, bw, bh, rgba(0.9, 0.75, 0.49, 0.72), false, 1.4);
  const mx = bx + bw * 0.5;
  cv.line(mx, by - 4, mx, by + bh + 4, rgba(0.06, 0.045, 0.035, 0.96), 3);
  cv.line(mx, by - 3, mx, by + bh + 3, rgba(0.88, 0.72, 0.46, 0.62), 1);
  diamond(cv, bx - 3, by + 8.5, 4.2, 4.2, hex('e7c17d'));
  diamond(cv, bx + bw + 3, by + 8.5, 4.2, 4.2, hex('e7c17d'));
  tl(cv, FONTS.ui, '弱點：深淵壁壘盾擊', 476, 61, 10.2, hex('a39077'));
  if (g.endless) {
    const lv = g.endless_level();
    tc(cv, FONTS.bold, `無盡挑戰・最佳 ${g.best_endless} 次${lv > 0 ? `・BOSS 加速 Lv.${lv}` : ''}`, 810, 61, 10.5, hex('d6b8f2'));
  } else {
    tc(cv, FONTS.bold, `盾擊命中 ${g.stats.hits} / 2`, 810, 61, 10.5, hex('dcbf8b'));
  }
  diamond(cv, 1038, 61, 3.4, 3.4, hex('de5461'));
  tl(cv, FONTS.ui, '深淵凝視', 1046, 61, 10.2, hex('b18d90'));
}

function draw_callout(cv, g) {
  if (g.state !== 'playing' || g.callout_text === '' || g.clock >= g.callout_until) return;
  const remain = g.callout_until - g.clock;
  const a = remain > 0.28 ? 1 : clamp(remain / 0.28, 0, 1);
  const tone = CALLOUT_TONES[g.callout_tone] || CALLOUT_TONES.gold;
  const tw = measure(FONTS.bold, g.callout_text, 14);
  const w = tw + 64;
  const h = 32;
  const bx = clamp(800 - w * 0.5, 270, W - 270 - w);
  const by = 86;
  sb(cv, bx, by, w, h, rgba(0.035, 0.027, 0.034, 0.94 * a), withA(tone, 0.62 * a), 1, 3);
  cv.rect(bx, by, 3, h, withA(tone, 0.95 * a));
  cv.rect(bx + w - 3, by, 3, h, withA(tone, 0.95 * a));
  diamond(cv, bx + 24, by + h * 0.5, 4.6, 4.6, withA(tone, a));
  tc(cv, FONTS.bold, g.callout_text, bx + w * 0.5 + 8, by + h * 0.5 - 0.5, 14, rgba(1.0, 0.94, 0.83, a));
}

const RITUALS = [[0.36, 0.34, 25], [0.48, 0.62, 27], [0.67, 0.38, 30], [0.66, 0.7, 24], [0.27, 0.73, 18]];
function draw_minimap_panel(cv, g) {
  hud_panel(cv, 1410, 14, 178, 136);
  tl(cv, FONTS.bold, '深淵祭壇', 1421, 27, 11.5, hex('e5d1ab'));
  const mx = 1418;
  const my = 38;
  const mw = 162;
  const mh = 104;
  cv.rect(mx, my, mw, mh, rgba(0.035, 0.028, 0.034, 0.92));
  cv.rect(mx, my, mw, mh, rgba(0.76, 0.61, 0.37, 0.28), false, 1);
  for (let i = 1; i < 5; i++) {
    cv.line(mx + (i * mw) / 5, my, mx + (i * mw) / 5, my + mh, rgba(0.8, 0.65, 0.4, 0.05), 1);
    cv.line(mx, my + (i * mh) / 5, mx + mw, my + (i * mh) / 5, rgba(0.8, 0.65, 0.4, 0.05), 1);
  }
  const sc = 150 / AW;
  const ox = 1424;
  const oy = 90 - AH * sc * 0.5;
  const M = (x, y) => [ox + (x - AX0) * sc, oy + (y - AY0) * sc];
  const rw = AW * sc;
  const rh = AH * sc;
  cv.rect(ox, oy, rw, rh, rgba(0.09, 0.062, 0.066, 0.96));
  cv.rect(ox, oy, rw, rh, rgba(0.82, 0.66, 0.4, 0.58), false, 1.4);
  for (const it of RITUALS) {
    const cx = ox + it[0] * rw;
    const cy = oy + it[1] * rh;
    cv.arc(cx, cy, it[2], 0, TAU, 20, rgba(0.82, 0.25, 0.34, 0.34), 1.2);
    cv.arc(cx, cy, it[2] * 0.55, 0, TAU, 16, rgba(0.82, 0.25, 0.34, 0.26), 1);
  }
  for (const gd of g.guards) {
    if (gd.state === 'windup' || gd.state === 'thrust') {
      const a = M(gd.x, gd.y);
      const b = M(gd.x + gd.ix * GUARD_REACH, gd.y + gd.iy * GUARD_REACH);
      cv.line(a[0], a[1], b[0], b[1], rgba(0.96, 0.66, 0.35, 0.62), 5);
    }
  }
  for (const w of g.spear_warns) {
    const grow = clamp((w.total - w.timer) / 1.35, 0, 1);
    const a = M(w.entry.x, w.entry.y);
    const b = M(w.entry.x + w.dir.x * w.chord * grow, w.entry.y + w.dir.y * w.chord * grow);
    cv.line(a[0], a[1], b[0], b[1], rgba(0.95, 0.2, 0.3, 0.85), 6);
  }
  for (const l of g.lances) {
    const lp = M(l.x, l.y);
    cv.line(lp[0] - l.dir.x * 15, lp[1] - l.dir.y * 15, lp[0] + l.dir.x * 7, lp[1] + l.dir.y * 7, rgba(1.0, 0.9, 0.66, 0.92), 2.6);
  }
  for (const gd of g.guards) {
    const p = M(gd.x, gd.y);
    let gc = hex('c99758');
    let gr = 3.2;
    if (gd.state === 'windup') {
      gc = hex('ffc270');
      gr = 4;
    } else if (gd.state === 'thrust') {
      gc = hex('fff0c0');
      gr = 4.4;
    } else if (gd.state === 'recover') {
      gc = hex('8c7b68');
    }
    cv.circle(p[0], p[1], gr, gc);
    cv.arc(p[0], p[1], gr, 0, TAU, 12, rgba(0.05, 0.03, 0.03, 0.85), 1);
  }
  for (const sh of g.shurikens) {
    if (!sh.alive) continue;
    const p = M(sh.x, sh.y);
    if (sh.golden) {
      cv.circle(p[0], p[1], 4.6, hex('ffe08a'));
      cv.arc(p[0], p[1], 8, 0, TAU, 16, rgba(1.0, 0.9, 0.66, 0.72), 1.5);
    } else {
      cv.circle(p[0], p[1], 1.9, rgba(0.82, 0.88, 0.95, 0.88));
    }
  }
  const s = g.shield;
  if (s.state === 'ground') {
    const p = M(s.x, s.y);
    diamond(cv, p[0], p[1], 4.4, 4.4, hex('ffd674'));
    cv.arc(p[0], p[1], 8.5 + 2 * Math.sin(g.clock * 6), 0, TAU, 18, rgba(1.0, 0.86, 0.5, 0.75), 1.5);
  } else if (s.state === 'flying') {
    const p = M(s.x, s.y);
    const u = v2(s.vx, s.vy).norm();
    cv.line(p[0] - u.x * 12, p[1] - u.y * 12, p[0], p[1], rgba(1.0, 0.86, 0.5, 0.6), 3);
    cv.circle(p[0], p[1], 3.8, hex('ffe59e'));
  }
  const b = g.boss;
  if (b.state !== 'dying') {
    const bp = M(b.x, b.y);
    const dr = (g.boss_hit_radius() + 12) * sc;
    cv.circle(bp[0], bp[1], dr, rgba(0.84, 0.18, 0.24, b.state !== 'spin' ? 0.14 : 0.24));
    cv.arc(bp[0], bp[1], dr, 0, TAU, 24, rgba(1.0, 0.42, 0.4, b.state === 'spin' ? 0.86 : 0.58), b.state === 'spin' ? 2 : 1.4);
    cv.circle(bp[0], bp[1], 6, rgba(0.3, 0.08, 0.15, 0.98));
    cv.circle(bp[0], bp[1], 3.6, b.phase === 2 ? hex('ff7d60') : hex('c073ef'));
    cv.arc(bp[0], bp[1], 6, 0, TAU, 14, rgba(1.0, 0.9, 0.72, 0.85), 1.2);
  }
  const p = g.player;
  if (!p.dead) {
    const pp = M(p.x, p.y);
    if (s.state === 'carried') diamond(cv, pp[0] + 8, pp[1] + 8, 3.4, 3.4, hex('ffd674'));
    const fx = Math.cos(p.facing);
    const fy = Math.sin(p.facing);
    const nx = -fy;
    const ny = fx;
    const pts = [pp[0] + fx * 9, pp[1] + fy * 9, pp[0] - fx * 5.5 + nx * 5.2, pp[1] - fy * 5.5 + ny * 5.2, pp[0] - fx * 2.4, pp[1] - fy * 2.4, pp[0] - fx * 5.5 - nx * 5.2, pp[1] - fy * 5.5 - ny * 5.2];
    cv.polygon(pts, p.stun > 0 ? hex('ffd08a') : hex('9ceff8'));
    cv.polyline([...pts, pts[0], pts[1]], rgba(0.03, 0.1, 0.12, 0.95), 1.3);
  }
  tc(cv, FONTS.serif, 'N', mx + mw - 14, my + 13, 15, rgba(0.93, 0.8, 0.57, 0.92));
  cv.polygon([mx + mw - 14, my + 23, mx + mw - 18, my + 31, mx + mw - 10, my + 31], rgba(0.93, 0.8, 0.57, 0.82), true);
}

function draw_action_bar(cv, g) {
  const p = g.player;
  const s = g.shield;
  sb(cv, 436, 826, 728, 66, rgba(0.045, 0.036, 0.044, 0.95), rgba(0.76, 0.61, 0.37, 0.5), 1, 4, rgba(0, 0, 0, 0.5), 10);
  cv.line(380, 859, 428, 859, rgba(0.84, 0.7, 0.45, 0.42), 1);
  cv.line(1172, 859, 1220, 859, rgba(0.84, 0.7, 0.45, 0.42), 1);
  const ccx = 474;
  const ccy = 852;
  let core_state = 'none';
  if (s.state === 'ground') core_state = 'ground';
  else if (s.state === 'flying') core_state = 'flying';
  else if (s.state === 'carried') core_state = p.charging ? 'aiming' : 'has';
  const pulse = 0.5 + 0.5 * Math.sin(g.clock * (core_state === 'aiming' ? 5 : 2.6));
  if (core_state !== 'none') cv.circle(ccx, ccy, 28 + 4 * pulse, rgba(1.0, 0.82, 0.46, 0.13 + 0.1 * pulse));
  cv.circle(ccx, ccy, 25, rgba(0.055, 0.048, 0.058, 0.98));
  cv.arc(ccx, ccy, 25, 0, TAU, 30, rgba(0.58, 0.48, 0.31, 0.7), 1.8);
  key_icon(cv, g, 'shield', ccx, ccy, 22, core_state !== 'none');
  if (core_state === 'aiming') cv.arc(ccx, ccy, 27, 0, TAU, 30, rgba(1, 0.98, 0.9, 0.9), 2);
  tc(cv, FONTS.bold, '深淵壁壘', ccx, 884, 9.5, core_state !== 'none' ? hex('f6d691') : hex('a39173'));
  draw_slot(cv, g, 'dash', 508, 831, 206, 56, p, s);
  draw_slot(cv, g, 'q', 722, 831, 206, 56, p, s);
  draw_slot(cv, g, 'g', 936, 831, 206, 56, p, s);
}

function draw_slot(cv, g, kind, x0, y0, w, h, p, s) {
  const t = g.clock;
  const jolt = g.jolt_timers['slot_' + kind] || 0;
  const x = x0 + Math.sin(t * 70) * 3 * clamp(jolt / 0.3, 0, 1);
  const y = y0;
  let hot = false;
  let alert = false;
  let locked = false;
  let bg_col = rgba(0.07, 0.06, 0.07, 0.86);
  let border_col = rgba(1, 1, 1, 0.08);
  let name_txt = '';
  let status_txt = '';
  let key_txt = '';
  let icon_kind = '';
  let icon_active = true;
  if (kind === 'dash') {
    name_txt = '短距衝刺';
    key_txt = 'SPACE';
    icon_kind = 'dash';
    const cooling = p.dash_cd > 0.001;
    if (p.stun > 0) status_txt = '暈眩中無法使用';
    else if (p.charging) status_txt = '集氣中無法移動';
    else if (cooling) status_txt = `冷卻 ${p.dash_cd.toFixed(1)} 秒`;
    else status_txt = '就緒';
    icon_active = !cooling && p.stun <= 0 && !p.charging;
    hot = icon_active;
  } else if (kind === 'q') {
    name_txt = '集氣射擊';
    key_txt = 'Q';
    icon_kind = 'shoot';
    if (s.state === 'carried') {
      if (p.stun > 0) {
        status_txt = '暈眩中・恢復後重新按住';
        locked = true;
      } else if (p.charging) {
        status_txt = p.charge >= CHARGE_TIME ? '已集滿・放開 Q' : `集氣中 ${Math.min(p.charge, CHARGE_TIME).toFixed(1)} / 0.5 秒`;
        hot = true;
        alert = true;
      } else {
        status_txt = '按住 Q 集氣 0.5 秒';
        hot = true;
      }
    } else if (s.state === 'flying') {
      status_txt = '盾牌飛行中…';
      locked = true;
      icon_active = false;
    } else if (s.state === 'ground' || s.state === 'pending') {
      status_txt = s.state === 'ground' ? '先去撿回掉落的盾牌' : '盾牌即將落地…';
      locked = true;
      icon_active = false;
    } else {
      status_txt = '需先取得深淵壁壘';
      locked = true;
      icon_active = false;
    }
  } else {
    name_txt = '格擋';
    key_txt = 'G';
    icon_kind = 'block';
    if (p.stun > 0) status_txt = '暈眩中無法格擋';
    else if (p.blocking_t > 0) {
      status_txt = '格擋判定中…';
      hot = true;
      alert = true;
    } else if (p.block_lock > 0) status_txt = '準備中…';
    else if (g.gold.active) {
      status_txt = '黃金手裡劍出現！按 G 格擋';
      alert = true;
    } else status_txt = '擋下黃金手裡劍';
    icon_active = p.stun <= 0;
  }
  if (hot) {
    bg_col = rgba(0.24, 0.18, 0.07, 0.62);
    border_col = rgba(0.96, 0.8, 0.42, 0.55);
  }
  if (alert) {
    const pa = 0.5 + 0.5 * Math.sin(t * 8);
    border_col = rgba(1.0, 0.86, 0.5, 0.55 + 0.4 * pa);
    bg_col = rgba(0.25, 0.17, 0.06, 0.6 + 0.1 * pa);
  }
  sb(cv, x, y, w, h, bg_col, border_col, 1, 3);
  const icx = x + 30;
  const icy = y + 28;
  cv.circle(icx, icy, 21, rgba(0.055, 0.06, 0.07, 0.95));
  cv.arc(icx, icy, 21, 0, TAU, 28, locked ? rgba(0.5, 0.46, 0.4, 0.55) : rgba(0.86, 0.72, 0.45, 0.72), 1.8);
  key_icon(cv, g, icon_kind, icx, icy, 18, locked ? false : icon_active);
  if (kind === 'dash' && p.dash_cd > 0.001) {
    const frac = clamp(p.dash_cd / 6, 0, 1);
    cv.arc(icx, icy, 21, -PI * 0.5, -PI * 0.5 + TAU * frac, 28, rgba(0.04, 0.03, 0.05, 0.86), 5);
    cv.arc(icx, icy, 21, -PI * 0.5, -PI * 0.5 + TAU * frac, 28, rgba(0.64, 0.86, 0.92, 0.85), 2);
    tc(cv, FONTS.mono, p.dash_cd.toFixed(1), icx, icy, 14, hex('ffffff'));
  } else if (kind === 'q' && p.charging) {
    const pr = clamp(p.charge / CHARGE_TIME, 0, 1);
    cv.arc(icx, icy, 21, -PI * 0.5, -PI * 0.5 + TAU * pr, 28, rgba(1.0, 0.86, 0.5, 0.95), 4);
    cv.arc(icx, icy, 21, -PI * 0.5, -PI * 0.5 + TAU * pr, 28, rgba(1.0, 0.98, 0.88, 0.85), 1.4);
    tc(cv, FONTS.mono, p.charge.toFixed(1), icx, icy + 0.5, 11, hex('fff7e2'));
  }
  const tx = x + 58;
  tl(cv, FONTS.bold, name_txt, tx, y + 18, 12.5, hot ? hex('fff1cd') : hex('eee2cf'));
  tl(cv, FONTS.ui, status_txt, tx, y + 36.5, 10.5, hot || alert ? hex('f3cf8c') : locked ? hex('91877a') : hex('b3a793'));
  const kfs = 9.5;
  const kw = measure(FONTS.mono, key_txt, Math.floor(kfs)) + 10;
  const krx = x + w - kw - 7;
  const kry = y + 5;
  sb(cv, krx, kry, kw, 17, rgba(0.01, 0.01, 0.01, 0.6), rgba(0.85, 0.7, 0.45, 0.42), 1, 3);
  tc(cv, FONTS.mono, key_txt, krx + kw * 0.5, kry + 8.5 - 0.5, kfs, hex('f2d79e'));
}

// ===========================================================================
// overlays
// ===========================================================================
export function draw_overlays(cv, g) {
  if (g.state === 'menu') draw_menu(cv, g);
  else if (g.state === 'paused') draw_pause(cv, g);
  else if (g.state === 'over') draw_result(cv, g);
}

const C_LABEL = hex('c7b8a1');
function draw_menu(cv, g) {
  cv.rect(0, 0, W, H, rgba(0.012, 0.009, 0.014, 0.56));
  cv.rect(0, 0, 690, H, rgba(0.012, 0.009, 0.014, 0.25));
  const lx = 82;
  const crx = 108;
  const cry = 103;
  cv.circle(crx, cry, 23, rgba(0.06, 0.045, 0.035, 0.92));
  cv.arc(crx, cry, 23, 0, TAU, 32, rgba(0.86, 0.72, 0.47, 0.8), 1.8);
  cv.arc(crx, cry, 18, 0, TAU, 28, rgba(0.05, 0.04, 0.03, 0.9), 3);
  tc(cv, FONTS.serif, 'IV', crx, cry - 0.5, 18, hex('efd59c'));
  tl(cv, FONTS.ui, 'LOST ARK · 單人試煉', 144, 90, 10, hex('9b8259'));
  tl(cv, FONTS.bold, '第四幕：毀滅城堡', 144, 109, 15.5, hex('d8bf94'));

  tl(cv, FONTS.serif, '深淵守望者', lx + 2, 169, 39, hex('e8d8bf'));
  tl(cv, FONTS.serif, '阿爾莫切', lx + 2, 275, 104, rgba(0.02, 0.012, 0.01, 0.72));
  tl(cv, FONTS.serif, '阿爾莫切', lx - 2, 270, 104, hex('e7c489'));

  tl(cv, FONTS.ui, '城堡深處的祭壇仍在低語。擋下黃金色的手裡劍，奪取「深淵壁壘」，', lx, 356, 14.5, hex('b4a590'));
  tl(cv, FONTS.ui, '以盾為刃，擊碎守望者的護甲。', lx, 382, 14.5, hex('b4a590'));

  primary_button(cv, g, 'start', 84, 426, 256, 58, '開始討伐', 19);
  endless_button(cv, g, 'start_endless', 352, 426, 202, 58);
  let sx = 86;
  sx += tl(cv, FONTS.ui, '標準：BOSS 需以盾牌命中 ', sx, 506, 11.5, hex('a4957f'));
  sx += tl(cv, FONTS.bold, '2 次', sx, 506, 12.5, hex('f2d193'));
  sx += tl(cv, FONTS.ui, '　無盡：一直打到倒下，看能命中幾次', sx, 506, 11.5, hex('a4957f'));

  const DY = 24;
  sb(cv, 84, 506 + DY, 470, 128, rgba(0.045, 0.036, 0.044, 0.84), rgba(0.75, 0.6, 0.38, 0.26), 1, 3);
  tl(cv, FONTS.ui, '行走滑鼠鍵', 102, 529 + DY, 12, C_LABEL);
  segmented(cv, g, 350, 513 + DY, 96, 32, 446);
  cv.line(102, 553 + DY, 536, 553 + DY, rgba(1, 1, 1, 0.07), 1);
  tl(cv, FONTS.ui, '音效', 102, 572 + DY, 12, C_LABEL);
  toggle_button(cv, g, 'menu_sound', 442, 556 + DY, 100, 32, '開啟');
  cv.line(102, 590 + DY, 536, 590 + DY, rgba(1, 1, 1, 0.07), 1);
  tl(cv, FONTS.ui, '無限生命（練習用・無盡模式不適用）', 102, 609 + DY, 12, C_LABEL);
  toggle_button(cv, g, 'menu_inf', 442, 593 + DY, 100, 32, '開啟', g.infinite_life, '關閉');

  let bx = 86;
  bx += tl(cv, FONTS.ui, '最佳通關時間', bx, 658 + DY, 11.5, hex('8d806d')) + 10;
  bx += tl(cv, FONTS.mono, g.best_time < 0 ? '—' : g.format_time(g.best_time), bx, 657.5 + DY, 13.5, hex('f0d192')) + 28;
  bx += tl(cv, FONTS.ui, '無盡最佳', bx, 658 + DY, 11.5, hex('8d806d')) + 10;
  tl(cv, FONTS.mono, g.best_endless > 0 ? `${g.best_endless} 次` : '—', bx, 657.5 + DY, 13.5, hex('d9b8f5'));

  const gx0 = 846;
  const gy0 = 80;
  const gw = 700;
  const gh = 740;
  sb(cv, gx0, gy0, gw, gh, rgba(0.045, 0.037, 0.047, 0.93), rgba(0.77, 0.62, 0.38, 0.42), 1, 3, rgba(0, 0, 0, 0.5), 18);
  cv.line(gx0, gy0, gx0 + 84, gy0, C_GOLD, 2);
  cv.line(gx0 + gw - 84, gy0 + gh, gx0 + gw, gy0 + gh, C_GOLD, 2);
  tl(cv, FONTS.ui, 'FIELD MANUAL', gx0 + 22, gy0 + 24, 9.5, hex('8f7954'));
  tl(cv, FONTS.serif, '討伐指南', gx0 + 22, gy0 + 50, 26, hex('f0dfc0'));
  sb(cv, gx0 + gw - 118, gy0 + 32, 96, 24, rgba(0.02, 0.015, 0.02, 0.4), rgba(0.77, 0.62, 0.38, 0.32), 1, 2);
  tc(cv, FONTS.ui, '6 項必讀規則', gx0 + gw - 70, gy0 + 44, 10, hex('cdb68e'));
  cv.line(gx0 + 20, gy0 + 72, gx0 + gw - 20, gy0 + 72, rgba(0.77, 0.62, 0.38, 0.22), 1);

  const card_w = 318;
  const card_h = 178;
  const cgx = gx0 + 20;
  const cgy = gy0 + 86;
  for (let i = 0; i < GUIDE_CARDS.length; i++) {
    const cx = cgx + (i % 2) * (card_w + 14);
    const cy = cgy + Math.floor(i / 2) * (card_h + 10);
    const is_gold = i >= 4;
    sb(cv, cx, cy, card_w, card_h, is_gold ? rgba(0.11, 0.08, 0.06, 0.5) : rgba(0.1, 0.085, 0.095, 0.5), is_gold ? rgba(0.86, 0.71, 0.44, 0.26) : rgba(1, 1, 1, 0.075), 1, 2);
    const info = GUIDE_CARDS[i];
    const ic = info[4];
    cv.circle(cx + 32, cy + 32, 18, rgba(ic.r * 0.26, ic.g * 0.26, ic.b * 0.26, 0.72));
    cv.arc(cx + 32, cy + 32, 18, 0, TAU, 24, withA(ic, 0.55), 1.5);
    key_icon(cv, g, info[3], cx + 32, cy + 32, 15, true);
    const hx = cx + 60;
    tl(cv, FONTS.mono, info[0], hx, cy + 24, 10.5, hex('c29c60'));
    tl(cv, FONTS.bold, info[1], hx + 24, cy + 24, 14, is_gold ? hex('f5dfb2') : hex('eddfc8'));
    let ly = cy + 48;
    for (const bl of wrap_text(FONTS.ui, info[2], 11.6, card_w - 74)) {
      tl(cv, FONTS.ui, bl, hx, ly, 11.6, hex('b9ab96'));
      ly += 18.5;
    }
  }
  const fy = cgy + 3 * (card_h + 10) + 6;
  cv.line(gx0 + 20, fy, gx0 + gw - 20, fy, rgba(0.77, 0.62, 0.38, 0.2), 1);
  let fx = gx0 + 22;
  const fyy = fy + 22;
  const fc = hex('8f826f');
  fx += kbd(cv, g, 'Esc', fx, fyy, 9.5) + 6;
  fx += tl(cv, FONTS.ui, '暫停・設定', fx, fyy, 10.5, fc) + 16;
  fx += kbd(cv, g, 'G', fx, fyy, 9.5) + 6;
  fx += tl(cv, FONTS.ui, '格擋', fx, fyy, 10.5, fc) + 16;
  fx += kbd(cv, g, 'Q', fx, fyy, 9.5) + 6;
  fx += tl(cv, FONTS.ui, '按住集氣・集滿放開射擊', fx, fyy, 10.5, fc) + 16;
  fx += kbd(cv, g, 'Space', fx, fyy, 9.5) + 6;
  tl(cv, FONTS.ui, '衝刺', fx, fyy, 10.5, fc);
}

function draw_pause(cv, g) {
  cv.rect(0, 0, W, H, rgba(0.01, 0.008, 0.012, 0.72));
  const rx = 462;
  const ry = 190;
  const rw = 676;
  const rh = 466;
  sb(cv, rx, ry, rw, rh, rgba(0.055, 0.043, 0.055, 0.985), rgba(0.78, 0.63, 0.39, 0.46), 1, 3, rgba(0, 0, 0, 0.65), 28);
  cv.line(rx, ry, rx + 80, ry, C_GOLD, 2);
  cv.line(rx + rw - 80, ry + rh, rx + rw, ry + rh, C_GOLD, 2);
  tc(cv, FONTS.ui, '討伐暫停', 800, ry + 34, 11, hex('a4875a'));
  tc(cv, FONTS.serif, '整備時刻', 800, ry + 70, 36, hex('f1dfbe'));
  tc(cv, FONTS.ui, '深呼吸。深淵不會消失，但會等你回來。', 800, ry + 102, 13, hex('9f917d'));
  const sx = rx + 48;
  const sy = ry + 124;
  const sw = rw - 96;
  const sh = 124;
  const se = sx + sw;
  sb(cv, sx, sy, sw, sh, rgba(0.02, 0.015, 0.02, 0.4), rgba(0.77, 0.62, 0.38, 0.22), 1, 2);
  tl(cv, FONTS.ui, '行走滑鼠鍵', sx + 16, sy + 24, 12, C_LABEL);
  segmented(cv, g, se - 214, sy + 8, 96, 32, se - 118);
  cv.line(sx + 16, sy + 45, se - 16, sy + 45, rgba(1, 1, 1, 0.07), 1);
  tl(cv, FONTS.ui, '音效', sx + 16, sy + 66, 12, C_LABEL);
  toggle_button(cv, g, 'pause_sound', se - 118, sy + 51, 100, 30, '開啟');
  cv.line(sx + 16, sy + 86, se - 16, sy + 86, rgba(1, 1, 1, 0.07), 1);
  tl(cv, FONTS.ui, g.endless ? '無限生命（無盡模式不適用）' : '無限生命（練習用）', sx + 16, sy + 106, 12, C_LABEL);
  toggle_button(cv, g, 'pause_inf', se - 118, sy + 91, 100, 30, '開啟', g.infinite_life, '關閉');
  let cy = sy + sh + 28;
  let tx = rx + 56;
  const tcol = hex('a89984');
  tx += kbd(cv, g, '左／右鍵', tx, cy, 9.5) + 6;
  tx += tl(cv, FONTS.ui, '按住移動', tx, cy, 11, tcol) + 18;
  tx += kbd(cv, g, 'Space', tx, cy, 9.5) + 6;
  tx += tl(cv, FONTS.ui, '衝刺・6 秒冷卻', tx, cy, 11, tcol) + 18;
  tx += kbd(cv, g, 'G', tx, cy, 9.5) + 6;
  tl(cv, FONTS.ui, '格擋', tx, cy, 11, tcol);
  cy += 26;
  tx = rx + 56;
  tx += kbd(cv, g, 'Q', tx, cy, 9.5) + 6;
  tl(cv, FONTS.ui, '按住集氣 0.5 秒・集滿後放開射擊（集氣時不能移動，被擊暈會中斷）', tx, cy, 11, tcol);
  tc(cv, FONTS.ui, '集氣時可移動滑鼠調整方向；被守衛或長槍擊暈會中斷集氣，需要重新按住 Q。', 800, cy + 28, 11, hex('7f7363'));
  primary_button(cv, g, 'resume', 510, 588, 196, 48, '繼續討伐', 15);
  ghost_button(cv, g, 'pause_restart', 716, 588, 150, 48, '重新開始', 14);
  ghost_button(cv, g, 'pause_menu', 876, 588, 150, 48, '返回大廳', 14);
}

function draw_result(cv, g) {
  const endless = g.result_kind === 'endless';
  const win = g.result_kind === 'victory' || (endless && g.result_is_new);
  const accent = endless ? (g.result_is_new ? hex('e6c48b') : hex('b58be0')) : win ? hex('e6c48b') : hex('d7767b');
  cv.rect(0, 0, W, H, rgba(0.01, 0.008, 0.012, 0.74));
  for (let k = 0; k < 18; k++) {
    const a = (k * TAU) / 18 + g.clock * 0.05;
    cv.polygon([
      800 + Math.cos(a) * 140, 440 + Math.sin(a) * 140,
      800 + Math.cos(a + 0.09) * 760, 440 + Math.sin(a + 0.09) * 760,
      800 + Math.cos(a - 0.09) * 760, 440 + Math.sin(a - 0.09) * 760,
    ], withA(accent, 0.028), true);
  }
  const rx = 408;
  const ry = 176;
  const rw = 784;
  const rh = 540;
  sb(cv, rx, ry, rw, rh, rgba(0.06, 0.05, 0.06, 0.975), withA(accent, 0.52), 2, 3, rgba(0, 0, 0, 0.7), 34);
  cv.line(rx + 90, ry, rx + 260, ry, withA(accent, 0.7), 2);
  cv.line(rx + rw - 260, ry + rh, rx + rw - 90, ry + rh, withA(accent, 0.7), 2);
  const kicker = endless ? (g.result_is_new ? '無盡挑戰・新紀錄' : '無盡挑戰結束') : win ? '討伐成功' : '討伐失敗';
  const kw = measure(FONTS.bold, kicker, 11) + 42;
  sb(cv, 800 - kw * 0.5, ry + 20, kw, 26, rgba(0.02, 0.015, 0.02, 0.45), withA(accent, 0.45), 1, 2);
  tc(cv, FONTS.bold, kicker, 800, ry + 33, 11, win || endless ? accent : hex('f0a6a3'));
  const scx = 800;
  const scy = ry + 102;
  cv.circle(scx, scy, 49, rgba(accent.r * 0.6, accent.g * 0.5, accent.b * 0.46, 0.96));
  cv.arc(scx, scy, 41, 0, TAU, 36, withA(accent, 0.92), 3);
  cv.arc(scx, scy, 53, g.clock * 0.25, g.clock * 0.25 + TAU, 40, withA(accent, 0.36), 1.4);
  cv.circle(scx, scy, 34, win ? rgba(1.0, 0.9, 0.68, 0.38) : endless ? rgba(0.2, 0.1, 0.3, 0.96) : rgba(0.32, 0.1, 0.12, 0.96));
  key_icon(cv, g, win || (endless && g.stats.hits > 0) ? 'shield' : 'skull', scx, scy, 29, true);
  if (endless) tc(cv, FONTS.serif, `擊中 ${g.stats.hits} 次`, 800, ry + 190, 52, g.result_is_new ? hex('f6e0aa') : hex('e6cdfa'));
  else tc(cv, FONTS.serif, win ? '深淵已封印' : '魂歸深淵', 800, ry + 190, 52, win ? hex('f6e0aa') : hex('ffb0ad'));
  let dy = ry + 236;
  for (const ln of wrap_text(FONTS.ui, g._result_desc(g.result_kind, g.result_cause), 14, 600)) {
    tc(cv, FONTS.ui, ln, 800, dy, 14, win ? hex('bbac97') : hex('b9a29d'));
    dy += 24;
  }
  const sy = Math.max(dy + 8, ry + 296);
  const bw = 170;
  const bh = 64;
  const gap = 4;
  const start_x = 800 - (bw * 4 + gap * 3) * 0.5;
  const vals = endless
    ? [
      ['存活時間', g.format_time(g.result_time)],
      ['擊中 BOSS', `${g.stats.hits} 次`],
      ['格擋次數', `${g.stats.blocks}`],
      ['最佳紀錄', `${g.best_endless} 次`],
    ]
    : [
      ['討伐時間', g.format_time(g.result_time)],
      ['盾擊命中', `${g.stats.hits} / 2`],
      ['剩餘生命', `${5 - g.player.marks} / 5`],
      ['格擋次數', `${g.stats.blocks}`],
    ];
  for (let i = 0; i < 4; i++) {
    const bx = start_x + i * (bw + gap);
    cv.rect(bx, sy, bw, bh, rgba(0.028, 0.023, 0.03, 0.9));
    cv.rect(bx, sy, bw, bh, withA(accent, 0.24), false, 1);
    tc(cv, FONTS.ui, vals[i][0], bx + bw * 0.5, sy + 17, 10.5, hex('8f806c'));
    tc(cv, FONTS.mono, vals[i][1], bx + bw * 0.5, sy + 43, 21, hex('f3dfb9'));
  }
  tc(cv, FONTS.ui, g.result_best_text, 800, sy + bh + 22, 12, win && g.result_is_new ? hex('f0d192') : hex('998b77'));
  primary_button(cv, g, 'retry', 596, sy + bh + 44, 200, 48, '重新挑戰', 15);
  ghost_button(cv, g, 'result_menu', 808, sy + bh + 44, 156, 48, '返回大廳', 14);
}
