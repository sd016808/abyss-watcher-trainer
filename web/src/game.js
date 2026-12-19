// =============================================================================
//  第四幕：毀滅城堡 — 深淵守望者 · 阿爾莫切（PixiJS 網頁版）
//  Gameplay port of scripts/game.gd. Keep the two in step when rules change.
// =============================================================================
import { V, v2, vpolar, TAU, PI, clamp, lerp, smoothstep, randf, randfRange, randiRange, randi, pick } from './math.js';
import { hex } from './gfx.js';
import { playSfx } from './audio.js';

export const W = 1600;
export const H = 900;
export const AX0 = 280;
export const AY0 = 102;
export const AX1 = 1320;
export const AY1 = 742;
export const AW = 1040;
export const AH = 640;
export const ACX = 800;
export const ACY = 422;
export const ROOM_X = 266;
export const ROOM_Y = 88;
export const ROOM_W = 1068;
export const ROOM_H = 668;

export const PLAYER_SPEED = 148;
export const PLAYER_R = 12;
export const PLAYER_START = v2(1090, 500);
export const DASH_COOLDOWN = 6;
export const DASH_TIME = 0.16;
export const DASH_DIST = 156;

export const CHARGE_TIME = 0.5;
export const SHIELD_SPEED = 240;
export const SHIELD_R = 13;
export const SHIELD_DROP_DELAY = 1.5;

export const BOSS_R = 57;
export const BOSS_R_SPIN = 64;
export const BOSS_HIT_KNOCK = 82;
export const BOSS_STAGGER_TIME = 1.4;
export const BOSS_MAX_CENTER_R = 150;

export const SHURIKEN_R = 45;
export const GOLD_R = 45;
export const DISC_COUNT = 6;
export const PICKUP_RANGE = 52;
export const ORB_R = 30;
export const ORB_MAX = 3;
export const ORB_LIFE = 14;
export const GOLD_BLOCK_RADIUS = 112;
export const BLOCK_STANCE = 0.36;
export const BLOCK_LOCK = 0.22;
export const HIT_INVULN = 1.0;
export const STUN_AFTER_INVULN = 0.45;
export const CC_IMMUNE_TIME = 1.0;

export const GUARD_WALL_INSET = 6;
export const GUARD_SIDES = { top: 4, bottom: 4, left: 3, right: 3 };
export const GUARD_SLIDE_SPEED = 300;
export const GUARD_DETECT = 136;
export const GUARD_REACH = 176;
export const GUARD_LANE_HALF = 32;
export const GUARD_HIT_HALF = 25;
export const GUARD_THRUST_TIME = 0.2;
export const GUARD_RECOVER = 0.95;
export const GUARD_KNOCK = 205;
export const GUARD_STUN = 1.25;
export const GUARD_SEP = 31;

export const SPEAR_LANE_HALF = 33;
export const SPEAR_LANE_OFFSETS = [0, 107, 267, 374];
export const SPEAR_WARN_GROW = 1.35;
export const SPEAR_HIT_HALF = 33;
export const SPEAR_SPEED = 470;
export const SPEAR_LEN = 150;
export const SPEAR_COUNT = 1;
export const SPEAR_SPACING = 146;

const PATTERNS = ['fan', 'ring', 'spiral'];

// endless mode: after the first hit the boss stays in phase 2 and speeds up a little per hit
export const ENDLESS_MAX_LV = 8;
const ENDLESS_STEP = 0.05;

const CFG = {
  1: {
    boss_speed: 150, throw_every: 7, disc_speed: 210,
    boss_drift: 34, boss_home: 78, boss_first_cd: 1.6, boss_attack_cd: 1.85,
    tele_throw: 0.7, tele_spin: 1.0, spin_dur: 3.25, spin_speed: 106, spin_home: 120,
    spin_emit: 0.56, spin_bullet_speed: 196, recover: 1.15, spin_every: 2,
    bullet_scale: 1.0, fan_count: 3, ring_count: 10, spiral_count: 4,
    gold_speed: 210, gold_cd_fail: 3.2, gold_cd_block: 4.0,
    guard_windup: 0.62, spear_first: 4.2, spear_min: 5.0, spear_max: 6.5, spear_warn: 2.2,
  },
  2: {
    boss_speed: 220, throw_every: 6, disc_speed: 210,
    boss_drift: 46, boss_home: 90, boss_first_cd: 2.0, boss_attack_cd: 1.35,
    tele_throw: 0.6, tele_spin: 0.88, spin_dur: 3.3, spin_speed: 128, spin_home: 142,
    spin_emit: 0.49, spin_bullet_speed: 216, recover: 1.0, spin_every: 2,
    bullet_scale: 1.11, fan_count: 5, ring_count: 12, spiral_count: 6,
    gold_speed: 210, gold_cd_fail: 2.6, gold_cd_block: 4.0,
    guard_windup: 0.55, spear_first: 2.1, spear_min: 4.0, spear_max: 5.5, spear_warn: 2.2,
  },
};

export const PAL = {
  gold: hex('f0c56c'), gold_hi: hex('ffe7ae'), gold_dim: hex('9b763f'),
  text: hex('efe5d4'), muted: hex('a3957f'), muted2: hex('7e7262'),
  crimson: hex('e55867'), crimson_hi: hex('ff8588'),
  teal: hex('7fe4ee'), cyan: hex('9cecf5'), amber: hex('f5b25c'), violet: hex('c28af2'),
};

export const WORLD_ZOOM = 1.12;
export const WORLD_OFFSET = v2(-96, -28.6);
export const MOUSE_LEFT = 1;
export const MOUSE_RIGHT = 2;
const SAVE_KEY = 'armoche_save_v1';

const C = (h) => hex(h);
const COL_FFF7E2 = C('fff7e2');
const COL_FFF7E6 = C('fff7e6');

export class Game {
  constructor() {
    this.state = 'menu';
    this.clock = 0;
    this.elapsed = 0;
    this.boss = {};
    this.player = {};
    this.shield = {};
    this.guards = [];
    this.shurikens = [];
    this.spear_warns = [];
    this.lances = [];
    this.orbs = [];
    this.orb_timer = 5;
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.gold = { active: false, cooldown: 0, shuriken_id: -1 };
    this.spear_timer = 4;
    this.last_spear_side = '';
    this.stats = {};
    this.shake = 0;
    this.flash_red = 0;
    this.flash_white = 0;
    this.flash_gold = 0;
    this.hitstop = 0;
    this.ending = null;
    this.ending_kind = '';
    this.ids = 0;
    this.ambient_acc = 0;
    this.haze_acc = 0;
    this.dust_acc = 0;
    this.trail_acc = 0;
    this.last_guard_alert = -9;
    this.gold_lane_trail = [];
    this.gold_after_bounces = 2;

    this.callout_text = '';
    this.callout_tone = 'gold';
    this.callout_until = 0;

    this.result_kind = '';
    this.result_cause = '';
    this.result_is_new = false;
    this.result_best_text = '';
    this.result_time = 0;

    this.walk_button = MOUSE_LEFT;
    this.muted = false;
    this.infinite_life = false;
    this.endless = false;
    this._endless_cfg = null;
    this.best_endless = 0;
    this.boss_touch_cd = 0;
    this.best_time = -1;
    this.best_clears = 0;

    this.walking = false;
    this.mouse_pos = v2(900, 320);
    this.mouse_world = v2(900, 320);
    this.mouse_inside = true;
    this.mouse_left_down = false;
    this.click_rects = {};
    this.jolt_timers = { slot_dash: 0, slot_q: 0, slot_g: 0 };
    this.hitstop_on = true;
    this.onCursor = () => {};
    this._cursor_kind = '';

    this._load_save();
    this.reset_run();
    this._enter_menu();
  }

  // ---------------------------------------------------------------------------
  _load_save() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      this.walk_button = d.walk_button === MOUSE_RIGHT ? MOUSE_RIGHT : MOUSE_LEFT;
      this.muted = !!d.muted;
      this.infinite_life = !!d.infinite_life;
      this.best_time = typeof d.best_time === 'number' ? d.best_time : -1;
      this.best_clears = d.best_clears | 0;
      this.best_endless = d.best_endless | 0;
    } catch (e) {
      /* first visit or blocked storage */
    }
  }
  _save_progress() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        walk_button: this.walk_button, muted: this.muted, infinite_life: this.infinite_life,
        best_time: this.best_time, best_clears: this.best_clears, best_endless: this.best_endless,
      }));
    } catch (e) {
      /* storage unavailable */
    }
  }
  sfx(nm, db = 0, pitch = 1) {
    if (this.muted) return;
    playSfx(nm, db, pitch);
  }

  // ---------------------------------------------------------------------------
  // factories / reset
  // ---------------------------------------------------------------------------
  make_boss() {
    const a0 = pick([0.62, 2.52, -0.62, -2.52]);
    return {
      vx: Math.cos(a0) * CFG[1].boss_speed, vy: Math.sin(a0) * CFG[1].boss_speed,
      throw_cd: CFG[1].boss_first_cd, throw_off: 0,
      x: ACX, y: ACY, hp: 2, phase: 1, state: 'spin', state_t: 0, angle: -0.42,
      spin_dir: 1, spin_emit_t: 0, spin_emit_count: 0, spiral_angle: 0,
      hit_flash: 0, attack_cd: 999, volleys_since_spin: 0, next_pattern: 0,
    };
  }
  make_player() {
    return {
      x: PLAYER_START.x, y: PLAYER_START.y, r: PLAYER_R, facing: PI,
      marks: 0, invuln: 0, cc_immune: 0, stun: 0, stun_max: 0,
      blocking_t: 0, block_lock: 0, block_deny_cd: 0,
      charging: false, charge: 0, charge_step: 0, charge_deny_cd: 0,
      dash_cd: 0, dash_t: 0, dash_dur: DASH_TIME, dash_sx: 0, dash_sy: 0,
      dash_ex: 0, dash_ey: 0, dash_fx_t: 0, dash_deny_cd: 0,
      walk_phase: 0, hit_flash: 0, knock_t: 0, knock_dur: 0,
      knock_sx: 0, knock_sy: 0, knock_ex: 0, knock_ey: 0,
      is_moving: false, dead: false, dead_t: 0,
    };
  }
  make_shield() {
    return { state: 'none', x: 0, y: 0, vx: 0, vy: 0, rot: 0, age: 0, flight_age: 0, drop_t: 0, bob: 0, pending_t: 0 };
  }
  make_guards() {
    const arr = [];
    let i = 0;
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const n = GUARD_SIDES[side];
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        let x = 0;
        let y = 0;
        let inward = v2(0, 0);
        if (side === 'top') {
          x = AX0 + AW * f;
          y = AY0 - GUARD_WALL_INSET;
          inward = v2(0, 1);
        } else if (side === 'bottom') {
          x = AX0 + AW * f;
          y = AY1 + GUARD_WALL_INSET;
          inward = v2(0, -1);
        } else if (side === 'left') {
          x = AX0 - GUARD_WALL_INSET;
          y = AY0 + AH * f;
          inward = v2(1, 0);
        } else {
          x = AX1 + GUARD_WALL_INSET;
          y = AY0 + AH * f;
          inward = v2(-1, 0);
        }
        arr.push({
          i, side, x, y, hx: x, hy: y, tx: x, ty: y,
          angle: Math.atan2(inward.y, inward.x), ix: inward.x, iy: inward.y, hix: inward.x, hiy: inward.y,
          lx: -inward.y, ly: inward.x, state: 'idle', state_t: 0, state_max: 1,
          hit_done: false, flash: 0, idle_phase: i * 1.37, throw_t: 0,
        });
        i++;
      }
    }
    return arr;
  }
  reset_run() {
    this.clock = 0;
    this.elapsed = 0;
    this.boss = this.make_boss();
    this.player = this.make_player();
    this.shield = this.make_shield();
    this.guards = this.make_guards();
    this.shurikens = [];
    this.spear_warns = [];
    this.lances = [];
    this.orbs = [];
    this.orb_timer = 5;
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.gold = { active: false, cooldown: 0.8, shuriken_id: -1 };
    this.spear_timer = CFG[1].spear_first;
    this.last_spear_side = '';
    this.last_guard_alert = -9;
    this.stats = { blocks: 0, hits: 0, shots: 0, guard_hits: 0, spear_hits: 0, shuriken_hits: 0, interrupts: 0, cancels: 0 };
    this.shake = 0;
    this.flash_red = 0;
    this.flash_white = 0;
    this.flash_gold = 0;
    this.hitstop = 0;
    this.ending = null;
    this.ending_kind = '';
    this.ids = 0;
    this.ambient_acc = 0;
    this.dust_acc = 0;
    this.trail_acc = 0;
    this.gold_lane_trail = [];
    this._endless_cfg = null;
    this.clear_callout();
  }

  // ---------------------------------------------------------------------------
  // geometry helpers
  // ---------------------------------------------------------------------------
  clamp_to_arena(p, pad = 0) {
    return v2(clamp(p.x, AX0 + pad, AX1 - pad), clamp(p.y, AY0 + pad, AY1 - pad));
  }
  inside_arena(p, margin = 0) {
    return p.x >= AX0 - margin && p.x <= AX1 + margin && p.y >= AY0 - margin && p.y <= AY1 + margin;
  }
  clamp_circle(p, center, max_r) {
    const d = p.sub(center);
    const l = d.len();
    if (l <= max_r || l === 0) return p;
    return center.add(d.div(l).mul(max_r));
  }
  ray_arena_exit(origin, dir, pad = 0) {
    const minx = AX0 + pad;
    const maxx = AX1 - pad;
    const miny = AY0 + pad;
    const maxy = AY1 - pad;
    let t = Infinity;
    if (dir.x > 0.000001) t = Math.min(t, (maxx - origin.x) / dir.x);
    else if (dir.x < -0.000001) t = Math.min(t, (minx - origin.x) / dir.x);
    if (dir.y > 0.000001) t = Math.min(t, (maxy - origin.y) / dir.y);
    else if (dir.y < -0.000001) t = Math.min(t, (miny - origin.y) / dir.y);
    if (!Number.isFinite(t) || t < 0) return 0;
    return t;
  }
  get_cfg() {
    if (this._endless_cfg) return this._endless_cfg;
    return this.boss.phase === 2 ? CFG[2] : CFG[1];
  }
  endless_level() {
    return Math.min(Math.max(0, this.stats.hits - 1), ENDLESS_MAX_LV);
  }
  _update_endless_cfg() {
    const lv = this.endless ? this.endless_level() : 0;
    if (lv <= 0) {
      this._endless_cfg = null;
      return;
    }
    const f = 1 + ENDLESS_STEP * lv;
    const h = 1 + ENDLESS_STEP * 0.5 * lv;
    const b = CFG[2];
    this._endless_cfg = Object.assign({}, b, {
      boss_speed: b.boss_speed * f, spin_speed: b.spin_speed * f, spin_bullet_speed: b.spin_bullet_speed * h,
      boss_attack_cd: b.boss_attack_cd / f, guard_windup: b.guard_windup / h,
      spear_min: b.spear_min / f, spear_max: b.spear_max / f,
    });
  }
  // infinite life is a practice aid; it does not apply to endless runs
  lives_infinite() {
    return this.infinite_life && !this.endless;
  }
  boss_hit_radius() {
    return this.boss.state === 'stagger' || this.boss.state === 'dying' ? BOSS_R : BOSS_R_SPIN;
  }
  clamp_to_rect_local(p, pad) {
    return v2(clamp(p.x, pad, ROOM_W - pad), clamp(p.y, pad, ROOM_H - pad));
  }

  // ---------------------------------------------------------------------------
  // settings
  // ---------------------------------------------------------------------------
  set_walk_button(btn) {
    if (btn !== MOUSE_LEFT && btn !== MOUSE_RIGHT) return;
    if (this.walk_button === btn) return;
    this.walk_button = btn;
    this.walking = false;
    this._save_progress();
    this.sfx('click');
  }
  toggle_infinite_life() {
    this.infinite_life = !this.infinite_life;
    this._save_progress();
    this.sfx('click');
  }
  _hp_depleted() {
    if (this.player.marks < 5) return false;
    if (this.lives_infinite()) {
      this.player.marks = 0;
      this.add_text('無限生命・生命回滿', this.player.x, this.player.y - 104, C('9fe3c8'), 15, 1.2);
      return false;
    }
    return true;
  }
  toggle_muted() {
    this.muted = !this.muted;
    this._save_progress();
    if (!this.muted) this.sfx('click');
  }

  // ---------------------------------------------------------------------------
  // state transitions
  // ---------------------------------------------------------------------------
  clear_callout() {
    this.callout_text = '';
    this.callout_until = 0;
  }
  show_callout(text, tone = 'gold', dur = 2.6) {
    if (this.state !== 'playing') return;
    this.callout_text = text;
    this.callout_tone = tone;
    this.callout_until = this.clock + dur;
  }
  _set_cursor(aim) {
    this._cursor_kind = aim ? 'aim' : 'default';
    this.onCursor(this._cursor_kind);
  }
  _update_hw_cursor() {
    const want = this.state === 'playing' && this.player.charging ? 'charge' : this._cursor_kind === 'charge' ? 'aim' : this._cursor_kind;
    if (want !== this._cursor_kind) {
      this._cursor_kind = want;
      this.onCursor(want);
    }
  }
  _seed_ambient(n) {
    for (let i = 0; i < n; i++) {
      this.add_particle({
        shape: 'ember', x: randfRange(AX0 + 10, AX1 - 10), y: randfRange(AY0 + 10, AY1 - 10),
        vx: randfRange(-12, 12), vy: randfRange(-26, -6), life: randfRange(1.5, 4.0), size: randfRange(1.0, 2.5),
        color: pick([C('f5b25c'), C('ffe7ae'), C('e55867')]), drag: 0.18, sway: randf() * TAU, sway_amp: randfRange(4, 15),
      });
    }
  }
  _enter_menu() {
    this.reset_run();
    this.state = 'menu';
    this.clock = 0;
    this.boss.attack_cd = 999;
    this.spear_timer = 999;
    this.gold.cooldown = 999;
    this.walking = false;
    this._set_cursor(false);
    this.click_rects = {};
    this._seed_ambient(24);
  }
  _start_game(endless = false) {
    this.reset_run();
    this.endless = endless;
    this.state = 'playing';
    this.clock = 0;
    this.boss.throw_cd = CFG[1].boss_first_cd;
    this.boss.state = 'spin';
    this.gold.cooldown = 0.8;
    this.spear_timer = CFG[1].spear_first;
    this.walking = false;
    this._set_cursor(true);
    this.click_rects = {};
    this._seed_ambient(20);
    if (endless) this.show_callout('無盡挑戰開始！盾擊不會封印 BOSS — 能命中幾次都沒倒下？每次命中後 BOSS 會更快', 'violet', 4.2);
    else this.show_callout('討伐開始！BOSS 會在場內反彈移動 — 等白盾分裂，格擋撞牆變金的手裡劍取得盾牌', 'gold', 3.6);
    this.sfx('charge_ready', -9);
  }
  _pause_game() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.walking = false;
    const p = this.player;
    if (p.charging) {
      p.charging = false;
      p.charge = 0;
      p.charge_step = 0;
    }
    p.blocking_t = 0;
    p.block_lock = 0;
    this._set_cursor(false);
    this.sfx('click', -6);
  }
  _resume_game() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.walking = false;
    this._set_cursor(true);
    this.click_rects = {};
    this.sfx('click', -6);
  }
  on_blur() {
    this.walking = false;
    if (this.state === 'playing' && this.player.charging) this._cancel_charge(true);
  }

  // ---------------------------------------------------------------------------
  // input (called by main.js with logical 1600x900 coordinates)
  // ---------------------------------------------------------------------------
  on_mouse_move(pos) {
    this.mouse_pos = pos;
    this.mouse_inside = true;
  }
  on_mouse_button(btn, pressed, pos) {
    this.mouse_pos = pos;
    if (btn === MOUSE_LEFT) this.mouse_left_down = pressed;
    if (this.state === 'playing') {
      if (btn === this.walk_button) this.walking = pressed;
    } else if (btn === MOUSE_LEFT && pressed) {
      this._handle_click(pos);
    }
  }
  _handle_click(pos) {
    for (const id of Object.keys(this.click_rects)) {
      const r = this.click_rects[id];
      if (pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h) {
        this._on_button(id);
        return;
      }
    }
  }
  _on_button(id) {
    switch (id) {
      case 'start':
        this.sfx('click');
        this._start_game(false);
        break;
      case 'start_endless':
        this.sfx('click');
        this._start_game(true);
        break;
      case 'retry':
      case 'pause_restart':
        this.sfx('click');
        this._start_game(this.endless);
        break;
      case 'resume':
        this._resume_game();
        break;
      case 'pause_menu':
      case 'result_menu':
        this.sfx('click');
        this._enter_menu();
        break;
      case 'walk_left':
        this.set_walk_button(MOUSE_LEFT);
        break;
      case 'walk_right':
        this.set_walk_button(MOUSE_RIGHT);
        break;
      case 'menu_sound':
      case 'pause_sound':
        this.toggle_muted();
        break;
      case 'menu_inf':
      case 'pause_inf':
        this.toggle_infinite_life();
        break;
      default:
        break;
    }
  }
  // returns true when the key was consumed
  on_key(code, pressed, repeat) {
    if (code === 'Escape' || code === 'KeyP') {
      if (!pressed || repeat) return true;
      if (this.state === 'playing') this._pause_game();
      else if (this.state === 'paused') this._resume_game();
      return true;
    }
    if (this.state === 'playing') {
      if (code === 'Space') {
        if (pressed && !repeat) this._try_dash();
        return true;
      }
      if (code === 'KeyQ') {
        if (pressed && !repeat) this._on_q_down();
        else if (!pressed) this._on_q_up();
        return true;
      }
      if (code === 'KeyG') {
        if (pressed && !repeat) this._on_g_down();
        return true;
      }
    } else if (pressed && !repeat && (code === 'Enter' || code === 'NumpadEnter')) {
      if (this.state === 'menu' || this.state === 'over') {
        this.sfx('click');
        this._start_game(this.state === 'over' && this.endless);
        return true;
      }
      if (this.state === 'paused') {
        this._resume_game();
        return true;
      }
    }
    return code === 'Space';
  }
  get_aim_angle() {
    const d = this.mouse_world.sub(v2(this.player.x, this.player.y));
    if (d.len() < 8) return this.player.facing;
    return Math.atan2(d.y, d.x);
  }

  // ---------------------------------------------------------------------------
  // main loop
  // ---------------------------------------------------------------------------
  process(delta) {
    this.mouse_world = this.mouse_pos.sub(WORLD_OFFSET).div(WORLD_ZOOM);
    const raw = clamp(delta, 0, 0.05);
    if (this.state !== 'paused') {
      this.clock += raw;
      if (this.state === 'playing') {
        if (!this.hitstop_on) this.hitstop = 0;
        if (this.hitstop > 0) {
          this.hitstop -= raw;
          this._update_effects(raw * 0.45);
          this._update_ambient(raw * 0.55, 0.5);
        } else {
          this._update_playing(raw);
        }
      } else if (this.state === 'ending') this._update_ending(raw);
      else if (this.state === 'menu') this._update_menu(raw);
      else if (this.state === 'over') this._update_over(raw);
    }
    this._update_hw_cursor();
  }
  // camera shake offset for the world layer (UI stays still)
  world_position() {
    if (this.shake > 0.1) {
      return v2(WORLD_OFFSET.x + randfRange(-1, 1) * this.shake * 0.72, WORLD_OFFSET.y + randfRange(-1, 1) * this.shake * 0.72);
    }
    return WORLD_OFFSET;
  }

  _update_playing(dt) {
    this.elapsed += dt;
    this._update_player(dt);
    if (this.state !== 'playing') {
      this._update_effects(dt);
      this._update_ambient(dt, 1.0);
      return;
    }
    this._update_boss(dt);
    this._update_guards(dt);
    this._update_spears(dt);
    this._update_shield_entity(dt);
    if (this.state === 'playing') this._update_shurikens(dt);
    if (this.state === 'playing') this._check_boss_contact();
    this._update_effects(dt);
    this._update_ambient(dt, 1.0);
  }
  _update_menu(dt) {
    this.boss.angle += 0.34 * dt;
    this.boss.hit_flash = Math.max(0, this.boss.hit_flash - dt * 2.8);
    this._update_effects(dt);
    this._update_ambient(dt * 0.85, 0.9);
  }
  _update_over(dt) {
    if (this.boss.state === 'dying') this.boss.state_t = 0;
    this._update_effects(dt * 0.8);
    this._update_ambient(dt * 0.55, 0.65);
  }

  // ---------------------------------------------------------------------------
  // player
  // ---------------------------------------------------------------------------
  _find_gold_shuriken() {
    if (!this.gold.active) return null;
    for (const sh of this.shurikens) {
      if (sh.alive && sh.golden) return sh;
    }
    return null;
  }
  _on_q_down() {
    const p = this.player;
    if (this.state !== 'playing' || p.stun > 0 || p.charging) return;
    if (this.shield.state !== 'carried') {
      if (p.charge_deny_cd <= 0) {
        p.charge_deny_cd = 0.35;
        const s = this.shield.state;
        if (s === 'ground') this.add_text('先撿起掉落的盾牌！', p.x, p.y - 80, C('f3c97a'), 14);
        else if (s === 'flying') this.add_text('盾牌飛行中…', p.x, p.y - 80, C('f3c97a'), 14);
        else if (s === 'pending') this.add_text('盾牌還沒落地…', p.x, p.y - 80, C('f3c97a'), 14);
        else this.add_text('需要深淵壁壘才能集氣', p.x, p.y - 80, C('d6c4a6'), 14);
      }
      this.sfx('block_deny');
      this.add_jolt('slot_q');
      return;
    }
    p.charging = true;
    p.charge = 0;
    p.charge_step = 0;
    p.blocking_t = 0;
    p.block_lock = 0;
    p.facing = this.get_aim_angle();
    this.sfx('charge_start');
    this.add_ring(p.x, p.y, { r0: 13, r1: 48, life: 0.3, width: 2.4, color: PAL.gold, fill: 0.08 });
  }
  _cancel_charge(silent) {
    const p = this.player;
    if (!p.charging) return;
    p.charging = false;
    p.charge = 0;
    p.charge_step = 0;
    if (!silent) {
      this.stats.cancels++;
      this.add_text('集氣取消', p.x, p.y - 80, C('d6c4a6'), 14, 0.8);
      this.sfx('charge_cancel');
      this.add_ring(p.x, p.y, { r0: 42, r1: 20, life: 0.22, width: 2, color: PAL.gold });
    }
  }
  _on_q_up() {
    const p = this.player;
    if (this.state !== 'playing' || !p.charging) return;
    if (p.charge >= CHARGE_TIME) {
      p.charging = false;
      p.charge = 0;
      p.charge_step = 0;
      p.charge_deny_cd = 0;
      this._fire_shield();
      return;
    }
    this._cancel_charge(true);
    this.stats.cancels++;
    this.add_text('未集滿・取消', p.x, p.y - 80, C('d6c4a6'), 14, 0.8);
    this.sfx('charge_cancel');
    this.add_ring(p.x, p.y, { r0: 42, r1: 20, life: 0.22, width: 2, color: PAL.gold });
  }
  _on_g_down() {
    const p = this.player;
    if (this.state !== 'playing' || p.stun > 0) return;
    if (this.shield.state === 'ground' && !p.charging && Math.hypot(p.x - this.shield.x, p.y - this.shield.y) <= PICKUP_RANGE) {
      this._pick_up_shield();
      return;
    }
    if (p.blocking_t > 0) return;
    if (p.block_lock > 0) {
      if (p.block_deny_cd <= 0) {
        p.block_deny_cd = 0.38;
        this.add_text('太早了！看準時機再按 G', p.x, p.y - 80, C('f3c97a'), 14);
        this.sfx('block_deny');
        this.add_jolt('slot_g');
      }
      return;
    }
    p.blocking_t = BLOCK_STANCE;
    p.block_lock = 0;
    p.block_deny_cd = 0;
    if (this.gold.active) {
      const sh = this._find_gold_shuriken();
      if (sh) p.facing = Math.atan2(sh.y - p.y, sh.x - p.x);
    }
    this.sfx('charge_start', -10, 1.35);
    this.add_ring(p.x, p.y - 8, { r0: 14, r1: 30, life: 0.25, width: 2, color: PAL.gold, fill: 0.04 });
  }
  dash_iframes() {
    return this.player.dash_t > 0;
  }
  _try_dash() {
    const p = this.player;
    if (this.state !== 'playing') return;
    if (p.stun > 0) {
      if (p.dash_deny_cd <= 0) {
        p.dash_deny_cd = 0.45;
        this.add_text('暈眩中無法衝刺！', p.x, p.y - 78, C('ffbd7a'), 14);
      }
      this.add_jolt('slot_dash');
      this.sfx('dash_deny');
      return;
    }
    if (p.charging) {
      if (p.dash_deny_cd <= 0) {
        p.dash_deny_cd = 0.45;
        this.add_text('集氣中不能移動！', p.x, p.y - 84, C('f3c97a'), 14);
      }
      this.add_jolt('slot_dash');
      this.sfx('dash_deny');
      return;
    }
    if (p.dash_cd > 0 || p.dash_t > 0) {
      this.add_jolt('slot_dash');
      this.sfx('dash_deny');
      return;
    }
    const ang = this.get_aim_angle();
    p.facing = ang;
    const dir = vpolar(ang);
    const target = this.clamp_to_arena(v2(p.x, p.y).add(dir.mul(DASH_DIST)), PLAYER_R + 4);
    p.dash_sx = p.x;
    p.dash_sy = p.y;
    p.dash_ex = target.x;
    p.dash_ey = target.y;
    p.dash_dur = DASH_TIME;
    p.dash_t = DASH_TIME;
    p.dash_cd = DASH_COOLDOWN;
    p.dash_fx_t = 0.3;
    p.blocking_t = 0;
    p.block_lock = 0;
    this.sfx('dash');
    this.add_ring(p.x, p.y, { r0: 10, r1: 40, life: 0.26, width: 2.4, color: PAL.teal });
    this.spawn_burst(p.x, p.y, 9, { shape: 'spark', colors: [PAL.teal, PAL.cyan], speed: [50, 170], size: [1.0, 2.6], life: [0.15, 0.34], drag: 2.2 });
  }
  add_jolt(slot) {
    this.jolt_timers[slot] = 0.3;
  }
  _fire_shield() {
    const p = this.player;
    const s = this.shield;
    if (this.state !== 'playing' || s.state !== 'carried' || p.stun > 0) return;
    const ang = this.get_aim_angle();
    p.facing = ang;
    const dir = vpolar(ang);
    s.state = 'flying';
    const s_pos = this.clamp_to_arena(v2(p.x, p.y).add(dir.mul(PLAYER_R + 18)), SHIELD_R + 4);
    s.x = s_pos.x;
    s.y = s_pos.y;
    s.vx = dir.x * SHIELD_SPEED;
    s.vy = dir.y * SHIELD_SPEED;
    s.rot = ang;
    s.age = 0;
    s.flight_age = 0;
    s.drop_t = 0;
    p.charging = false;
    p.charge = 0;
    p.charge_step = 0;
    this.stats.shots++;
    this.sfx('shield_throw');
    this.shake = Math.max(this.shake, 5);
    this.flash_gold = Math.max(this.flash_gold, 0.12);
    this.add_ring(p.x + dir.x * 18, p.y + dir.y * 18, { r0: 10, r1: 50, life: 0.28, width: 3, color: PAL.gold, fill: 0.12 });
    this.add_ring(p.x, p.y, { r0: 22, r1: 66, life: 0.3, width: 2, color: COL_FFF7E6 });
    this.spawn_burst(p.x + dir.x * 24, p.y + dir.y * 24, 10, {
      colors: [PAL.gold, PAL.gold_hi, COL_FFF7E6], speed: [90, 300], size: [1.5, 3.2], life: [0.2, 0.45], dir: ang, spread: 0.55,
    });
    this.add_text('發射！', p.x, p.y - 78, C('ffe7a6'), 16);
    if (this.boss.hp === 1) this.show_callout('盾牌射出！這一擊命中即可封印 BOSS — 沒中也記得把盾牌撿回來', 'gold', 2.0);
    else this.show_callout('盾牌射出！命中 BOSS 可擊碎一層壁壘 — 無論命中或落空都要撿回再射', 'gold', 2.0);
  }

  _update_player(dt) {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.cc_immune = Math.max(0, p.cc_immune - dt);
    p.block_deny_cd = Math.max(0, p.block_deny_cd - dt);
    p.dash_deny_cd = Math.max(0, p.dash_deny_cd - dt);
    p.charge_deny_cd = Math.max(0, p.charge_deny_cd - dt);
    p.hit_flash = Math.max(0, p.hit_flash - dt * 4.5);
    p.dash_fx_t = Math.max(0, p.dash_fx_t - dt);
    p.dash_cd = Math.max(0, p.dash_cd - dt);

    if (p.blocking_t > 0) {
      p.blocking_t -= dt;
      if (p.blocking_t <= 0) {
        p.blocking_t = 0;
        p.block_lock = BLOCK_LOCK;
      }
    } else if (p.block_lock > 0) {
      p.block_lock = Math.max(0, p.block_lock - dt);
    }

    // ---- stunned / knocked back ----
    if (p.stun > 0) {
      p.stun -= dt;
      if (p.knock_dur > 0) {
        p.knock_t = Math.min(p.knock_dur, p.knock_t + dt);
        const tk = smoothstep(0, 1, p.knock_t / p.knock_dur);
        p.x = lerp(p.knock_sx, p.knock_ex, tk);
        p.y = lerp(p.knock_sy, p.knock_ey, tk);
        if (p.knock_t < p.knock_dur && randf() < dt * 40) {
          this.add_particle({ shape: 'dust', x: p.x + randfRange(-5, 5), y: p.y + 5,
            vx: randfRange(-15, 15), vy: randfRange(-6, 6), life: randfRange(0.4, 0.7),
            size: randfRange(10, 16), grow: 12, alpha: 0.28, color: C('b59a78'), drag: 1.5, under: true });
        }
      }
      if (p.stun <= 0) {
        p.stun = 0;
        p.stun_max = 0;
        p.knock_dur = 0;
        p.cc_immune = Math.max(p.cc_immune, CC_IMMUNE_TIME);
        p.invuln = Math.max(p.invuln, STUN_AFTER_INVULN);
        this.add_text('恢復行動', p.x, p.y - 80, C('c8f3f4'), 13);
        this.add_ring(p.x, p.y, { r0: 10, r1: 42, life: 0.28, width: 2, color: PAL.teal });
      }
      p.is_moving = false;
      return;
    }

    // ---- dashing ----
    if (p.dash_t > 0) {
      p.dash_t = Math.max(0, p.dash_t - dt);
      const t = 1 - p.dash_t / p.dash_dur;
      p.x = lerp(p.dash_sx, p.dash_ex, t);
      p.y = lerp(p.dash_sy, p.dash_ey, t);
      p.walk_phase += dt * 24;
      p.facing = Math.atan2(p.dash_ey - p.dash_sy, p.dash_ex - p.dash_sx);
      p.is_moving = false;
      if (randf() < dt * 70) {
        this.add_particle({ shape: 'dot', x: p.x + randfRange(-8, 8), y: p.y + randfRange(-4, 12),
          vx: randfRange(-24, 24), vy: randfRange(-8, 28), life: randfRange(0.18, 0.36),
          size: randfRange(2.0, 4.6), color: randf() < 0.5 ? PAL.cyan : PAL.teal, drag: 1.6 });
      }
      if (p.dash_t <= 0) {
        p.x = p.dash_ex;
        p.y = p.dash_ey;
      }
      return;
    }

    // ---- charging Q ----
    if (p.charging) {
      if (this.shield.state !== 'carried') {
        p.charging = false;
        p.charge = 0;
        p.charge_step = 0;
        return;
      }
      p.charge += dt;
      p.facing = this.get_aim_angle();
      p.is_moving = false;
      p.walk_phase += dt * 8;
      if (randf() < dt * 48) {
        const a = randf() * TAU;
        const r = randfRange(34, 82);
        this.add_particle({ shape: 'spark', x: p.x + Math.cos(a) * r, y: p.y - 10 + Math.sin(a) * r,
          vx: -Math.cos(a) * r * 2.7, vy: -Math.sin(a) * r * 2.7, life: randfRange(0.2, 0.36), size: randfRange(1.2, 2.6),
          color: randf() < 0.5 ? PAL.gold : PAL.gold_hi, drag: 0.2 });
      }
      if (randf() < dt * 22) {
        this.add_particle({ shape: 'dot', x: p.x + randfRange(-16, 16), y: p.y + randfRange(-24, 8),
          vx: randfRange(-14, 14), vy: randfRange(-44, -12), life: randfRange(0.25, 0.5),
          size: randfRange(1.4, 3.2), color: PAL.gold_hi, drag: 0.4 });
      }
      if (p.charge_step === 0 && p.charge >= CHARGE_TIME * 0.33) {
        p.charge_step = 1;
        this.sfx('charge_tick1');
        this.add_ring(p.x, p.y, { r0: 18, r1: 42, life: 0.24, width: 2, color: PAL.gold });
      } else if (p.charge_step === 1 && p.charge >= CHARGE_TIME * 0.66) {
        p.charge_step = 2;
        this.sfx('charge_tick2');
        this.add_ring(p.x, p.y, { r0: 18, r1: 46, life: 0.24, width: 2, color: PAL.gold });
      } else if (p.charge_step === 2 && p.charge >= CHARGE_TIME) {
        p.charge_step = 3;
        this.sfx('charge_ready');
        this.add_ring(p.x, p.y, { r0: 18, r1: 58, life: 0.3, width: 2.8, color: PAL.gold_hi, fill: 0.1 });
        this.add_text('集滿！放開 Q 射出', p.x, p.y - 80, C('ffe08a'), 14, 0.9);
      }
      p.charge = Math.min(p.charge, CHARGE_TIME);
      return;
    }

    // ---- normal walking / blocking ----
    p.is_moving = false;
    if (this.walking && this.state === 'playing') {
      const d = this.mouse_world.sub(v2(p.x, p.y));
      const l = d.len();
      if (l > 3) {
        const step = Math.min(l, PLAYER_SPEED * dt);
        p.x += (d.x / l) * step;
        p.y += (d.y / l) * step;
        if (p.blocking_t <= 0) p.facing = Math.atan2(d.y, d.x);
        p.walk_phase += dt * 10.5;
        p.is_moving = true;
      } else if (p.blocking_t <= 0) {
        p.facing = Math.atan2(d.y, d.x);
      }
    }
    if (p.blocking_t > 0 && this.gold.active) {
      const gsh = this._find_gold_shuriken();
      if (gsh) p.facing = Math.atan2(gsh.y - p.y, gsh.x - p.x);
    }

    let cpos = this.clamp_to_arena(v2(p.x, p.y), PLAYER_R + 2);
    p.x = cpos.x;
    p.y = cpos.y;

    if (p.is_moving && p.blocking_t <= 0) {
      this.trail_acc += dt * 10;
      if (this.trail_acc >= 1) {
        this.trail_acc -= 1;
        this.add_particle({ shape: 'dust', x: p.x + randfRange(-6, 6), y: p.y + randfRange(5, 12),
          vx: randfRange(-12, 12), vy: randfRange(2, 16), life: randfRange(0.35, 0.65),
          size: randfRange(8, 14), grow: 10, alpha: 0.12, color: C('b99f82'), drag: 1.4, under: true });
      }
    }

    // soft collision with guards
    for (const gd of this.guards) {
      let dx = p.x - gd.x;
      let dy = p.y - gd.y;
      let dl = Math.hypot(dx, dy);
      if (dl < GUARD_SEP) {
        if (dl < 0.001) {
          dx = -gd.ix;
          dy = -gd.iy;
          dl = 1;
        }
        p.x += (dx / dl) * (GUARD_SEP - dl);
        p.y += (dy / dl) * (GUARD_SEP - dl);
      }
    }
    cpos = this.clamp_to_arena(v2(p.x, p.y), PLAYER_R + 2);
    p.x = cpos.x;
    p.y = cpos.y;
  }

  // ---------------------------------------------------------------------------
  // BOSS
  // ---------------------------------------------------------------------------
  make_shuriken(pos, angle, speed, opts = {}) {
    this.ids++;
    return {
      id: this.ids, x: pos.x, y: pos.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, speed,
      r: SHURIKEN_R, rot: randf() * TAU, spin: randfRange(13, 19) * (randf() < 0.5 ? 1 : -1),
      age: 0, traveled: 0, golden: false, candidate: !!opts.candidate, alive: true,
      origin: opts.origin || 'volley', pattern: opts.pattern || '',
      gold_age: 0, gold_turn: v2(0, 0), hit_cd: 0, bounces: 0,
    };
  }
  _can_spawn_gold() {
    return this.state === 'playing' && this.boss.hp > 0 && !this.gold.active && this.shield.state === 'none' && this.gold.cooldown <= 0;
  }
  _update_boss(dt) {
    const b = this.boss;
    const cfg = this.get_cfg();
    if (b.hit_flash > 0) b.hit_flash = Math.max(0, b.hit_flash - dt * 2.8);
    if (b.state === 'spin' || b.state === 'throwTele') {
      const spd_mul = b.state === 'throwTele' ? 0.4 : 1.0;
      b.angle += (b.spin_dir > 0 ? 1 : -1) * 15 * dt;
      this._move_boss_bounce(dt * spd_mul);
      if (b.state === 'spin') {
        b.throw_cd -= dt;
        if (b.throw_cd <= 0) {
          b.state = 'throwTele';
          b.state_t = cfg.tele_throw;
          b.throw_off = randf() * TAU;
          this.sfx('charge_start', -6, 0.7);
          this.show_callout('BOSS 舉起白盾 — 即將分裂成 6 個手裡劍，之後會一直在場內反彈！', 'red', 1.8);
        }
      } else {
        b.state_t -= dt;
        if (b.state_t <= 0) {
          this._throw_split_shield(cfg);
          b.state = 'spin';
          b.throw_cd = Infinity;
        }
      }
      if (randf() < dt * 46) {
        const a = randf() * TAU;
        const rr = randfRange(this.boss_hit_radius() + 6, this.boss_hit_radius() + 40);
        const tang = a + PI * 0.5 * b.spin_dir;
        this.add_particle({ shape: 'spark', x: b.x + Math.cos(a) * rr, y: b.y + Math.sin(a) * rr,
          vx: Math.cos(tang) * randfRange(110, 270), vy: Math.sin(tang) * randfRange(110, 270),
          life: randfRange(0.2, 0.4), size: randfRange(1.0, 2.4), color: randf() < 0.5 ? PAL.crimson_hi : C('fff6e6'), drag: 1.2 });
      }
    } else if (b.state === 'stagger') {
      b.state_t -= dt;
      b.angle += 0.16 * dt;
      if (b.state_t <= 0 && b.hp > 0) {
        b.state = 'spin';
        const a1 = pick([0.62, 2.52, -0.62, -2.52]) + randfRange(-0.2, 0.2);
        b.vx = Math.cos(a1) * cfg.boss_speed;
        b.vy = Math.sin(a1) * cfg.boss_speed;
        b.throw_cd = Infinity;
      }
    }
  }
  _move_boss_bounce(dt) {
    const b = this.boss;
    const spd = this.get_cfg().boss_speed;
    let v = v2(b.vx, b.vy);
    if (v.len() < 1) return;
    v = v.norm().mul(spd);
    const r = BOSS_R_SPIN + 2;
    let nx = b.x + v.x * dt;
    let ny = b.y + v.y * dt;
    if (nx < AX0 + r) {
      nx = AX0 + r;
      v.x = Math.abs(v.x);
    } else if (nx > AX1 - r) {
      nx = AX1 - r;
      v.x = -Math.abs(v.x);
    }
    if (ny < AY0 + r) {
      ny = AY0 + r;
      v.y = Math.abs(v.y);
    } else if (ny > AY1 - r) {
      ny = AY1 - r;
      v.y = -Math.abs(v.y);
    }
    b.x = nx;
    b.y = ny;
    b.vx = v.x;
    b.vy = v.y;
  }
  _throw_split_shield(cfg) {
    this.gold_after_bounces = randiRange(2, 3);
    const bpos = v2(this.boss.x, this.boss.y);
    const rr = this.boss_hit_radius() + 6;
    for (let i = 0; i < DISC_COUNT; i++) {
      const a = this.boss.throw_off + (i * TAU) / DISC_COUNT;
      const pos = this.clamp_to_arena(bpos.add(vpolar(a, rr)), SHURIKEN_R + 2);
      this.shurikens.push(this.make_shuriken(pos, a, cfg.disc_speed, { candidate: false }));
    }
    this.sfx('throw');
    this.shake = Math.max(this.shake, 6);
    this.add_ring(bpos.x, bpos.y, { r0: this.boss_hit_radius() + 8, r1: this.boss_hit_radius() + 70, life: 0.35, width: 3, color: C('dfe6ee'), fill: 0.06 });
  }

  // ---------------------------------------------------------------------------
  // guards
  // ---------------------------------------------------------------------------
  _update_guards(dt) {
    const p = this.player;
    const cfg = this.get_cfg();
    for (const gd of this.guards) {
      gd.flash = Math.max(0, gd.flash - dt * 3.5);
      gd.throw_t = Math.max(0, gd.throw_t - dt);
      const tox = gd.tx - gd.x;
      const toy = gd.ty - gd.y;
      const tl = Math.hypot(tox, toy);
      if (tl > 0.5) {
        const stp = Math.min(tl, GUARD_SLIDE_SPEED * dt);
        gd.x += (tox / tl) * stp;
        gd.y += (toy / tl) * stp;
      }
      if (gd.state === 'idle') {
        const dx = p.x - gd.x;
        const dy = p.y - gd.y;
        if (dx * dx + dy * dy <= GUARD_DETECT * GUARD_DETECT) {
          this._aim_guard(gd, v2(p.x, p.y));
          gd.state = 'windup';
          gd.state_t = cfg.guard_windup;
          gd.state_max = cfg.guard_windup;
          gd.hit_done = false;
          gd.flash = 1;
          if (this.clock - this.last_guard_alert > 0.32) {
            this.last_guard_alert = this.clock;
            this.sfx('charge_start', -10, 1.7);
          }
        }
      } else if (gd.state === 'windup') {
        gd.state_t -= dt;
        if (gd.state_t <= 0) {
          gd.state = 'thrust';
          gd.state_t = GUARD_THRUST_TIME;
          gd.hit_done = false;
          this.sfx('shield_throw', -9, 1.25);
          this.spawn_burst(gd.x + gd.ix * 40, gd.y + gd.iy * 40, 6, {
            colors: [PAL.amber, PAL.gold], speed: [40, 170], size: [1.0, 2.4], life: [0.14, 0.3], dir: gd.angle, spread: 0.55,
          });
        }
      } else if (gd.state === 'thrust') {
        gd.state_t -= dt;
        if (!gd.hit_done && p.stun <= 0 && this.state === 'playing' && !this.dash_iframes()) {
          const rx = p.x - gd.x;
          const ry = p.y - gd.y;
          const along = rx * gd.ix + ry * gd.iy;
          const lat = rx * gd.lx + ry * gd.ly;
          if (along >= 4 && along <= GUARD_REACH + 6 && Math.abs(lat) <= GUARD_HIT_HALF) {
            gd.hit_done = true;
            gd.flash = 1;
            if (p.cc_immune > 0) this._add_npc_mark('guard');
            else this._apply_stun('guard', v2(gd.ix, gd.iy), GUARD_KNOCK, GUARD_STUN);
            if (this.state !== 'playing') break;
          }
        }
        if (gd.state_t <= 0) {
          gd.state = 'recover';
          gd.state_t = GUARD_RECOVER;
        }
      } else if (gd.state === 'recover') {
        gd.state_t -= dt;
        if (gd.state_t <= 0) {
          gd.state = 'idle';
          gd.state_t = 0;
          gd.tx = gd.hx;
          gd.ty = gd.hy;
          this._aim_guard(gd, null);
        }
      }
    }
  }
  // null target resets to facing straight into the hall
  _aim_guard(gd, target) {
    const inward = v2(gd.hix, gd.hiy);
    let d = inward;
    if (target) {
      const to = target.sub(v2(gd.x, gd.y));
      if (to.len() > 1) {
        const lim = (70 * PI) / 180;
        const ang = clamp(inward.angleTo(to.norm()), -lim, lim);
        d = inward.rotated(ang);
      }
    }
    gd.ix = d.x;
    gd.iy = d.y;
    gd.lx = -d.y;
    gd.ly = d.x;
    gd.angle = Math.atan2(d.y, d.x);
  }

  // ---------------------------------------------------------------------------
  // spears (left <-> right only)
  // ---------------------------------------------------------------------------
  _spawn_spear_wave() {
    const cfg = this.get_cfg();
    const vertical = false;
    const side_a = vertical ? (randf() < 0.5 ? 'top' : 'bottom') : randf() < 0.5 ? 'left' : 'right';
    const side_b = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side_a];
    this.last_spear_side = side_a;
    const lo = (vertical ? AX0 : AY0) + SPEAR_LANE_HALF + 2;
    const hi = (vertical ? AX1 : AY1) - SPEAR_LANE_HALF - 2;
    const span = SPEAR_LANE_OFFSETS[SPEAR_LANE_OFFSETS.length - 1];
    const first = randfRange(lo, Math.max(lo, hi - span));
    const lanes = [];
    const lane_sides = [];
    for (let k = 0; k < SPEAR_LANE_OFFSETS.length; k++) {
      lanes.push(first + SPEAR_LANE_OFFSETS[k]);
      lane_sides.push(k === 0 || k === SPEAR_LANE_OFFSETS.length - 1 ? side_a : side_b);
    }
    const used = [];
    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      const side = lane_sides[li];
      let thrower = -1;
      let best = Infinity;
      for (const gd of this.guards) {
        if (gd.side !== side || used.includes(gd.i) || gd.state === 'windup' || gd.state === 'thrust') continue;
        const dd = Math.abs((vertical ? gd.hx : gd.hy) - lane);
        if (dd < best) {
          best = dd;
          thrower = gd.i;
        }
      }
      if (thrower >= 0) {
        used.push(thrower);
        const tg = this.guards[thrower];
        tg.state = 'aim';
        tg.state_t = cfg.spear_warn;
        if (vertical) tg.tx = lane;
        else tg.ty = lane;
      }
      let entry;
      let exit_p;
      let dir;
      let chord;
      if (vertical) {
        if (side === 'top') {
          entry = v2(lane, AY0 - 2);
          exit_p = v2(lane, AY1 + 2);
          dir = v2(0, 1);
        } else {
          entry = v2(lane, AY1 + 2);
          exit_p = v2(lane, AY0 - 2);
          dir = v2(0, -1);
        }
        chord = AH + 4;
      } else {
        if (side === 'left') {
          entry = v2(AX0 - 2, lane);
          exit_p = v2(AX1 + 2, lane);
          dir = v2(1, 0);
        } else {
          entry = v2(AX1 + 2, lane);
          exit_p = v2(AX0 - 2, lane);
          dir = v2(-1, 0);
        }
        chord = AW + 4;
      }
      this.spear_warns.push({
        id: this.ids + 1, side, dir, entry, exit: exit_p, chord,
        lane, timer: cfg.spear_warn, total: cfg.spear_warn, guard: thrower,
      });
      this.ids++;
    }
    this.sfx('charge_start', -8, 0.45);
  }
  _launch_lances(w) {
    const dir = w.dir;
    const gi = w.guard;
    if (gi >= 0 && gi < this.guards.length) {
      const tg = this.guards[gi];
      tg.throw_t = 0.35;
      tg.state = 'recover';
      tg.state_t = GUARD_RECOVER;
    }
    for (let i = 0; i < SPEAR_COUNT; i++) {
      this.ids++;
      const back = 72 + i * SPEAR_SPACING;
      const start = w.entry.sub(dir.mul(back));
      this.lances.push({
        id: this.ids, x: start.x, y: start.y, dir, angle: Math.atan2(dir.y, dir.x), traveled: 0,
        max_travel: w.chord + 72 + (SPEAR_COUNT - 1) * SPEAR_SPACING + 190, age: 0, hit_done: false,
      });
    }
    this.sfx('shield_throw', -7, 0.7);
    this.add_ring(w.entry.x, w.entry.y, { r0: 12, r1: 62, life: 0.24, width: 2.4, color: PAL.amber });
  }
  _update_spears(dt) {
    const cfg = this.get_cfg();
    const p = this.player;
    this.spear_timer -= dt;
    if (this.spear_timer <= 0) {
      this._spawn_spear_wave();
      this.spear_timer = randfRange(cfg.spear_min, cfg.spear_max);
    }
    for (let i = this.spear_warns.length - 1; i >= 0; i--) {
      const w = this.spear_warns[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        this._launch_lances(w);
        this.spear_warns.splice(i, 1);
      }
    }
    for (let i = this.lances.length - 1; i >= 0; i--) {
      const l = this.lances[i];
      const dir = l.dir;
      const step = SPEAR_SPEED * dt;
      l.x += dir.x * step;
      l.y += dir.y * step;
      l.traveled += step;
      l.age += dt;
      if (!l.hit_done && this.state === 'playing' && p.stun <= 0 && !this.dash_iframes()) {
        const rx = p.x - l.x;
        const ry = p.y - l.y;
        const along = rx * dir.x + ry * dir.y;
        const lat = rx * -dir.y + ry * dir.x;
        if (Math.abs(along) <= SPEAR_LEN * 0.5 + 2 && Math.abs(lat) <= SPEAR_HIT_HALF + 4) {
          if (this.inside_arena(v2(p.x, p.y), 12)) {
            l.hit_done = true;
            if (p.cc_immune > 0) this._add_npc_mark('spear');
            else this._apply_stun('spear', dir, 238, 1.3);
          }
        }
      }
      if (randf() < dt * 26) {
        this.add_particle({ shape: 'dot', x: l.x - dir.x * randfRange(30, 64) + randfRange(-5, 5),
          y: l.y - dir.y * randfRange(30, 64) + randfRange(-5, 5),
          vx: randfRange(-18, 18), vy: randfRange(-18, 18), life: randfRange(0.18, 0.36),
          size: randfRange(1.2, 2.6), color: randf() < 0.5 ? PAL.gold_hi : PAL.teal, drag: 1.6 });
      }
      if (l.traveled > l.max_travel) this.lances.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // stun / knockback / death
  // ---------------------------------------------------------------------------
  _compute_knock_target(from, dir, dist) {
    let to = from;
    const safe = this.boss_hit_radius() + PLAYER_R + 18;
    const bpos = v2(this.boss.x, this.boss.y);
    const steps = 28;
    const step_len = dist / steps;
    for (let i = 0; i < steps; i++) {
      to = to.add(dir.mul(step_len));
      to = this.clamp_to_arena(to, PLAYER_R + 3);
      for (let k = 0; k < 2; k++) {
        const d = to.sub(bpos);
        const l = d.len();
        if (l < safe) {
          if (l < 0.001) to = bpos.sub(dir.mul(safe));
          else to = bpos.add(d.div(l).mul(safe));
          to = this.clamp_to_arena(to, PLAYER_R + 3);
        }
      }
    }
    return to;
  }
  _add_npc_mark(kind) {
    const p = this.player;
    if (this.state !== 'playing' || p.dead) return;
    p.marks = Math.min(5, p.marks + 1);
    if (kind === 'guard') this.stats.guard_hits++;
    else this.stats.spear_hits++;
    p.hit_flash = 1;
    this.shake = Math.max(this.shake, 8);
    this.flash_red = Math.max(this.flash_red, 0.25);
    this.sfx('hurt');
    this.add_text('-1 生命', p.x, p.y - 84, C('ff9f96'), 16);
    this.show_callout((kind === 'guard' ? '被深淵守衛戳中！' : '被長槍貫穿！') + `生命 ${5 - p.marks}/5`, 'amber', 1.8);
    if (this._hp_depleted()) this._start_ending('defeat', 'shuriken');
  }
  _apply_stun(kind, dir, distance, stun_dur) {
    const p = this.player;
    if (this.state !== 'playing' || p.stun > 0 || p.cc_immune > 0) return;
    const was_charging = p.charging;
    p.charging = false;
    p.charge = 0;
    p.charge_step = 0;
    p.blocking_t = 0;
    p.block_lock = 0;
    p.dash_t = 0;

    p.stun = stun_dur;
    p.stun_max = stun_dur;
    p.knock_sx = p.x;
    p.knock_sy = p.y;
    const from = v2(p.x, p.y);
    const target = this._compute_knock_target(from, dir, distance);
    p.knock_ex = target.x;
    p.knock_ey = target.y;
    p.knock_t = 0;
    p.knock_dur = clamp(0.32 + target.sub(from).len() / 760, 0.34, 0.48);
    p.walk_phase = 0;
    p.is_moving = false;

    if (kind === 'guard') this.stats.guard_hits++;
    else this.stats.spear_hits++;

    this.shake = Math.max(this.shake, kind === 'guard' ? 16 : 18);
    this.hitstop = Math.max(this.hitstop, 0.07);
    p.hit_flash = 1;
    this.flash_red = Math.max(this.flash_red, 0.32);
    this.flash_white = Math.max(this.flash_white, 0.07);
    this.sfx('cc');
    this.add_ring(p.x, p.y - 8, { r0: 10, r1: 72, life: 0.38, width: 3.5, color: PAL.amber, fill: 0.08 });
    this.spawn_burst(p.x, p.y - 8, 18, { colors: [PAL.amber, PAL.gold, C('fff4dc')], speed: [90, 360], size: [1.3, 3.0], life: [0.22, 0.5], drag: 2.1 });
    this.spawn_burst(p.x, p.y - 6, 22, { colors: [C('fff4dc'), PAL.amber], speed: [220, 520], size: [1.4, 3.2], life: [0.15, 0.35], dir: dir.angle(), spread: 0.6, drag: 2.6 });
    for (let i = 0; i < 10; i++) {
      const a = randf() * TAU;
      this.add_particle({ shape: 'dust', x: p.x + Math.cos(a) * 8, y: p.y + 4 + Math.sin(a) * 4,
        vx: Math.cos(a) * randfRange(40, 110), vy: Math.sin(a) * randfRange(20, 50), life: randfRange(0.5, 0.9),
        size: randfRange(14, 24), grow: 20, alpha: 0.3, color: C('b59a78'), drag: 2.0, under: true });
    }
    this.add_text('擊飛！', p.x, p.y - 60, C('ffd08a'), 22);
    p.marks = Math.min(5, p.marks + 1);
    this.add_text('-1 生命', p.x, p.y - 84, C('ff9f96'), 16);
    const base_txt = (kind === 'guard' ? '被深淵守衛戳中！擊飛暈眩・生命 ' : '被長槍貫穿！擊飛暈眩・生命 ') + `${5 - p.marks}/5`;
    this.show_callout(base_txt + (was_charging ? ' — 集氣已中斷！' : ''), 'amber', 2.3);
    if (was_charging) {
      this.stats.interrupts++;
      this.add_text('集氣中斷！', p.x, p.y - 96, C('ffb37a'), 18, 1.1);
      this.sfx('charge_cancel', 2, 0.8);
    }
    if (this._hp_depleted()) this._start_ending('defeat', 'shuriken');
  }
  _check_boss_contact() {
    if (this.state !== 'playing' || this.boss.state === 'dying') return;
    const p = this.player;
    const d = v2(p.x - this.boss.x, p.y - this.boss.y);
    if (d.len() < this.boss_hit_radius() + PLAYER_R - 3) {
      if (this.lives_infinite()) {
        const n = d.len() > 0.01 ? d.norm() : v2(1, 0);
        let out = v2(this.boss.x, this.boss.y).add(n.mul(this.boss_hit_radius() + PLAYER_R + 6));
        out = this.clamp_to_rect_local(out, PLAYER_R + 2);
        p.x = out.x;
        p.y = out.y;
        if (this.clock >= this.boss_touch_cd) {
          this.boss_touch_cd = this.clock + 1;
          this.sfx('hurt');
          this.flash_red = Math.max(this.flash_red, 0.3);
          this.add_text('碰到 BOSS！（無限生命：本來會即死）', p.x, p.y - 84, C('ff9f96'), 15, 1.4);
        }
        return;
      }
      this._start_ending('defeat', 'boss');
    }
  }

  // ---------------------------------------------------------------------------
  // shurikens / gold
  // ---------------------------------------------------------------------------
  _turn_golden(sh, cfg) {
    const sp = cfg.gold_speed;
    const cur = v2(sh.vx, sh.vy);
    const ang = cur.len() > 0.001 ? cur.angle() : 0;
    sh.vx = Math.cos(ang) * sp;
    sh.vy = Math.sin(ang) * sp;
    sh.speed = sp;
    sh.r = GOLD_R;
    sh.golden = true;
    sh.candidate = false;
    sh.spin = 10.5 * (randf() < 0.5 ? 1 : -1);
    sh.gold_age = 0;
    sh.gold_turn = v2(sh.x, sh.y);
    sh.rot = ang;
    this.gold.active = true;
    this.gold.shuriken_id = sh.id;
    this.gold_lane_trail = [];
    this.flash_gold = Math.max(this.flash_gold, 0.16);
    this.shake = Math.max(this.shake, 5);
    this.sfx('gold');
    this.add_ring(sh.x, sh.y, { r0: 10, r1: 104, life: 0.52, width: 4, color: PAL.gold_hi, fill: 0.08 });
    this.add_ring(sh.x, sh.y, { r0: 128, r1: 22, life: 0.4, width: 2.5, color: PAL.gold });
    this.spawn_burst(sh.x, sh.y, 28, { colors: [PAL.gold_hi, PAL.gold, COL_FFF7E2], speed: [80, 330], size: [1.4, 3.4], life: [0.25, 0.6], drag: 2.0 });
    for (let i = 0; i < 8; i++) {
      this.add_particle({ shape: 'shard', x: sh.x + randfRange(-10, 10), y: sh.y + randfRange(-10, 10),
        vx: randfRange(-80, 80), vy: randfRange(-80, 80), life: randfRange(0.35, 0.65),
        size: randfRange(2.5, 4.5), color: PAL.gold, drag: 2.0, rot: randf() * TAU, vr: randfRange(-8, 8) });
    }
    this.show_callout('手裡劍撞牆變成黃金！擋在它的路徑前方，逼近時按 G 格擋', 'gold', 3.6);
  }
  _update_shurikens(dt) {
    const p = this.player;
    const cfg = this.get_cfg();
    if (this.gold.cooldown > 0) this.gold.cooldown = Math.max(0, this.gold.cooldown - dt);
    if (this.gold.active && this.shurikens.length > 0 && randf() < dt * 20) {
      const gsh = this._find_gold_shuriken();
      if (gsh) this.gold_lane_trail.push({ x: gsh.x, y: gsh.y, life: 0.65 });
    }
    for (let i = this.gold_lane_trail.length - 1; i >= 0; i--) {
      this.gold_lane_trail[i].life -= dt;
      if (this.gold_lane_trail[i].life <= 0) this.gold_lane_trail.splice(i, 1);
    }

    for (const sh of this.shurikens) {
      if (!sh.alive) continue;
      sh.age += dt;
      sh.hit_cd = Math.max(0, sh.hit_cd - dt);
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.traveled += sh.speed * dt;
      sh.rot += sh.spin * dt;
      if (sh.golden) sh.gold_age += dt;

      const r0 = sh.r;
      let bounced = false;
      if (sh.x < AX0 + r0) {
        sh.x = AX0 + r0;
        sh.vx = Math.abs(sh.vx);
        bounced = true;
      } else if (sh.x > AX1 - r0) {
        sh.x = AX1 - r0;
        sh.vx = -Math.abs(sh.vx);
        bounced = true;
      }
      if (sh.y < AY0 + r0) {
        sh.y = AY0 + r0;
        sh.vy = Math.abs(sh.vy);
        bounced = true;
      } else if (sh.y > AY1 - r0) {
        sh.y = AY1 - r0;
        sh.vy = -Math.abs(sh.vy);
        bounced = true;
      }
      if (bounced) sh.bounces++;
      if (bounced && !sh.golden && sh.bounces >= this.gold_after_bounces && this._can_spawn_gold()) this._turn_golden(sh, cfg);

      if (sh.golden && p.blocking_t > 0 && this._in_gold_path(sh)) {
        this._block_success(sh, cfg);
        continue;
      }
      const rr = (sh.golden ? GOLD_R : SHURIKEN_R) + PLAYER_R - 8;
      if (Math.hypot(p.x - sh.x, p.y - sh.y) <= rr) {
        if (sh.hit_cd <= 0 && p.invuln <= 0 && !this.dash_iframes()) {
          this._hit_player_with_shuriken(sh, cfg);
          if (this.state !== 'playing') break;
        }
      }
    }
    this.shurikens = this.shurikens.filter((s) => s.alive);
  }
  _hit_player_with_shuriken(sh) {
    const p = this.player;
    const was_golden = sh.golden;
    sh.hit_cd = 1.0;
    p.marks = Math.min(5, p.marks + 1);
    this.stats.shuriken_hits++;
    p.hit_flash = 1;
    p.blocking_t = 0;
    p.block_lock = 0;
    this.shake = Math.max(this.shake, 12);
    this.flash_red = Math.max(this.flash_red, 0.42);
    this.flash_white = Math.max(this.flash_white, 0.06);
    this.sfx('hurt');
    const colors = was_golden ? [PAL.gold, PAL.gold_hi, COL_FFF7E2] : [PAL.crimson, C('ffd5d5'), C('ff5f5f')];
    this.spawn_burst(sh.x, sh.y, 24, { colors, speed: [100, 420], size: [1.5, 3.6], life: [0.22, 0.55], drag: 2.0 });
    this.add_ring(p.x, p.y, { r0: 14, r1: 76, life: 0.35, width: 4, color: was_golden ? PAL.gold : PAL.crimson, fill: 0.1 });
    this.add_text(was_golden ? '黃金手裡劍命中！ -1 生命' : '手裡劍命中！ -1 生命', p.x, p.y - 84, C('ff9f96'), 16);
    if (this._hp_depleted()) {
      if (p.charging) {
        p.charging = false;
        p.charge = 0;
        p.charge_step = 0;
      }
      this._start_ending('defeat', 'shuriken');
      return;
    }
    if (was_golden) {
      this.show_callout(`沒擋到黃金手裡劍！生命 ${5 - p.marks}/5 — 等待下一次機會`, 'red', 1.9);
    } else {
      const extra = p.marks >= 4 ? ' — 再中一次即死！' : '';
      this.show_callout(`手裡劍命中！生命 ${5 - p.marks}/5${extra}`, 'red', 1.9);
    }
  }
  _find_drop_pos(from_dir, dist) {
    const p = this.player;
    const bpos = v2(this.boss.x, this.boss.y);
    const min_sep = this.boss_hit_radius() + PLAYER_R + SHIELD_R + 26;
    const base = from_dir.norm();
    const dirs = [base, base.rotated(PI * 0.25), base.rotated(-PI * 0.25), base.neg()];
    const pp = v2(p.x, p.y);
    for (const dv of dirs) {
      const pos = this.clamp_to_arena(pp.add(dv.mul(dist)), 26);
      if (pos.dist(bpos) >= min_sep && pos.dist(pp) >= 36) return pos;
    }
    return this.clamp_to_arena(pp.add(base.mul(42)), 26);
  }
  _in_gold_path(sh) {
    const v = v2(sh.vx, sh.vy);
    if (v.len() < 1) return false;
    const dir = v.norm();
    const rel = v2(this.player.x - sh.x, this.player.y - sh.y);
    const along = rel.dot(dir);
    const lateral = Math.abs(rel.cross(dir));
    return along >= -PLAYER_R && along <= GOLD_BLOCK_RADIUS && lateral <= GOLD_R + PLAYER_R;
  }
  _block_success(sh, cfg) {
    const p = this.player;
    sh.alive = false;
    const sp = v2(sh.x, sh.y);
    this.gold.active = false;
    this.gold.shuriken_id = -1;
    this.gold.cooldown = cfg.gold_cd_block;
    this.stats.blocks++;
    p.blocking_t = 0;
    p.block_lock = 0.18;
    p.facing = Math.atan2(sp.y - p.y, sp.x - p.x);
    const drop_pos = this._find_drop_pos(sp.sub(v2(p.x, p.y)), 52);
    const s = this.shield;
    s.state = 'ground';
    s.x = drop_pos.x;
    s.y = drop_pos.y;
    s.vx = 0;
    s.vy = 0;
    s.rot = 0;
    s.drop_t = 0;
    s.age = 0;
    s.bob = 0;
    s.flight_age = 0;
    this.hitstop = Math.max(this.hitstop, 0.075);
    this.shake = Math.max(this.shake, 9);
    this.flash_gold = Math.max(this.flash_gold, 0.26);
    this.sfx('block');
    this.add_ring(p.x, p.y, { r0: GOLD_BLOCK_RADIUS - 4, r1: GOLD_BLOCK_RADIUS + 28, life: 0.45, width: 5, color: PAL.gold_hi, fill: 0.05 });
    this.add_ring(sp.x, sp.y, { r0: 12, r1: 84, life: 0.4, width: 4, color: PAL.gold });
    this.spawn_burst(sp.x, sp.y, 34, { colors: [PAL.gold, PAL.gold_hi, COL_FFF7E2], speed: [120, 460], size: [1.5, 3.8], life: [0.25, 0.65], drag: 2.2 });
    this.spawn_burst(sp.x, sp.y, 10, { shape: 'dot', colors: [COL_FFF7E2], speed: [40, 160], size: [1.5, 3.0], life: [0.3, 0.7], drag: 1.6 });
    this.add_text('格擋成功！', p.x, p.y - 86, C('fff0b8'), 21, 1.1);
    this.add_text('盾牌掉落', drop_pos.x, drop_pos.y - 44, C('ffe7a6'), 15, 1.1);
    this.show_callout('格擋成功！盾牌掉落 — 走到盾牌旁按 G 撿起', 'gold', 3.2);
  }

  // ---------------------------------------------------------------------------
  // shield entity
  // ---------------------------------------------------------------------------
  _pick_up_shield() {
    const p = this.player;
    const s = this.shield;
    s.state = 'carried';
    s.x = p.x;
    s.y = p.y;
    s.drop_t = 0;
    s.age = 0;
    this.sfx('pickup');
    this.flash_gold = Math.max(this.flash_gold, 0.1);
    this.shake = Math.max(this.shake, 4);
    this.add_ring(p.x, p.y, { r0: 12, r1: 58, life: 0.35, width: 3, color: PAL.gold, fill: 0.1 });
    this.spawn_burst(p.x, p.y - 6, 16, { colors: [PAL.gold, PAL.gold_hi, COL_FFF7E2], speed: [50, 220], size: [1.2, 3.0], life: [0.25, 0.5], drag: 2.0 });
    this.add_text('深淵壁壘入手！', p.x, p.y - 86, C('ffe7a6'), 19);
    this.show_callout('已撿起盾牌！按住 Q 集氣 0.5 秒，集滿瞬間自動朝游標射出（集氣時不能移動）', 'gold', 3.6);
  }
  _land_shield_at(pos, cause) {
    const s = this.shield;
    s.state = 'ground';
    s.x = pos.x;
    s.y = pos.y;
    s.vx = 0;
    s.vy = 0;
    s.drop_t = 0;
    s.age = 0;
    s.flight_age = 0;
    s.rot = 0;
    s.bob = 0;
    this.sfx('shield_land');
    this.shake = Math.max(this.shake, 5);
    this.flash_gold = Math.max(this.flash_gold, 0.08);
    this.add_ring(pos.x, pos.y, { r0: 8, r1: 58, life: 0.38, width: 3, color: PAL.gold, fill: 0.08 });
    this.spawn_burst(pos.x, pos.y, 16, { colors: [PAL.gold, PAL.gold_hi], speed: [50, 220], size: [1.2, 3.0], life: [0.22, 0.5], drag: 2.0 });
    this.add_text(cause === 'wall' ? '盾牌撞牆落地！' : '盾牌掉落！', pos.x, pos.y - 46, C('ffe7a6'), 15);
    if (cause === 'wall') {
      if (this.stats.hits > 0 && !this.endless) this.show_callout('盾牌撞牆落地了！走過去按 G 撿回，再射最後一擊', 'amber', 3.0);
      else this.show_callout('盾牌撞牆落地了！走過去按 G 撿回再射', 'amber', 3.0);
    }
  }
  _update_shield_entity(dt) {
    const s = this.shield;
    const p = this.player;
    if (s.state === 'none') return;
    s.age += dt;
    s.bob += dt;
    if (s.state === 'pending') {
      s.pending_t -= dt;
      if (s.pending_t <= 0) {
        s.state = 'ground';
        s.age = 0;
        s.drop_t = 0;
        this.sfx('shield_land');
        this.add_ring(s.x, s.y, { r0: 8, r1: 46, life: 0.35, width: 2.4, color: PAL.teal, fill: 0.08 });
      }
      return;
    }
    if (s.state === 'ground') {
      if (s.drop_t < 1) s.drop_t = Math.min(1, s.drop_t + dt);
      return;
    }
    if (s.state === 'carried') {
      s.x = p.x;
      s.y = p.y;
      return;
    }
    // flying
    s.rot += dt * 22;
    s.flight_age += dt;
    const cur = v2(s.x, s.y);
    const nxt = cur.add(v2(s.vx, s.vy).mul(dt));
    const dir = v2(s.vx, s.vy).norm();
    if (this.boss.state !== 'dying' && this.boss.hp > 0) {
      const hit_r = this.boss_hit_radius() + SHIELD_R - 4;
      const seg = nxt.sub(cur);
      const bpos = v2(this.boss.x, this.boss.y);
      let t = 0;
      if (seg.lenSq() > 0.0001) t = clamp(bpos.sub(cur).dot(seg) / seg.lenSq(), 0, 1);
      const closest = cur.add(seg.mul(t));
      if (closest.dist(bpos) <= hit_r) {
        s.x = closest.x;
        s.y = closest.y;
        this._handle_shield_boss_hit(dir);
        return;
      }
    }
    s.x = nxt.x;
    s.y = nxt.y;
    if (randf() < dt * 64) {
      this.add_particle({ shape: 'dot', x: s.x + randfRange(-5, 5), y: s.y + randfRange(-5, 5),
        vx: randfRange(-24, 24) - dir.x * 34, vy: randfRange(-24, 24) - dir.y * 34,
        life: randfRange(0.22, 0.45), size: randfRange(1.6, 3.4), color: randf() < 0.5 ? PAL.gold_hi : PAL.gold, drag: 1.6 });
    }
    if (s.x <= AX0 + SHIELD_R + 3 || s.x >= AX1 - SHIELD_R - 3 || s.y <= AY0 + SHIELD_R + 3 || s.y >= AY1 - SHIELD_R - 3 || s.flight_age > 8) {
      const land = this.clamp_to_arena(v2(s.x, s.y), SHIELD_R + 14);
      s.x = land.x;
      s.y = land.y;
      this._land_shield_at(land, 'wall');
    }
  }
  _big_boss_hit_fx(hit_pos, final) {
    const bpos = v2(this.boss.x, this.boss.y);
    this.shake = Math.max(this.shake, final ? 26 : 22);
    this.add_ring(hit_pos.x, hit_pos.y, { r0: 20, r1: final ? 370 : 270, life: 0.62, width: final ? 8 : 6, color: PAL.gold_hi, fill: 0.16 });
    this.add_ring(hit_pos.x, hit_pos.y, { r0: 8, r1: final ? 240 : 180, life: 0.48, width: 4, color: COL_FFF7E6 });
    this.add_ring(bpos.x, bpos.y, { r0: 30, r1: final ? 280 : 210, life: 0.55, width: 4, color: PAL.crimson, fill: 0.08 });
    this.add_ring(bpos.x, bpos.y, { r0: 60, r1: final ? 440 : 330, life: 0.8, width: 2.5, color: PAL.gold });
    this.spawn_burst(hit_pos.x, hit_pos.y, final ? 90 : 64, { colors: [PAL.gold_hi, PAL.gold, COL_FFF7E2], speed: [140, final ? 820 : 620], size: [1.6, 4.6], life: [0.35, 1.0], drag: 1.8 });
    this.spawn_burst(bpos.x, bpos.y, final ? 46 : 32, { shape: 'shard', colors: [PAL.gold, PAL.gold_hi, COL_FFF7E2], speed: [80, final ? 420 : 320], size: [2.0, 4.4], life: [0.35, 0.85], drag: 1.2, spin: 12 });
    this.spawn_burst(bpos.x, bpos.y, final ? 22 : 14, { shape: 'dot', colors: [PAL.crimson], speed: [50, 220], size: [2.0, 4.2], life: [0.3, 0.6], drag: 1.5 });
    if (final) this.spawn_burst(bpos.x, bpos.y, 42, { colors: [PAL.gold_hi, COL_FFF7E2], speed: [60, 520], size: [1.4, 4.0], life: [0.5, 1.3], drag: 1.0 });
  }
  _clear_field_for_boss_hit() {
    for (const sh of this.shurikens) {
      if (sh.golden) sh.alive = false;
    }
    this.shurikens = this.shurikens.filter((x) => x.alive);
    this.spear_warns = [];
    this.lances = [];
    this.gold.active = false;
    this.gold.shuriken_id = -1;
    for (const gd of this.guards) {
      if (gd.state !== 'idle') {
        gd.state = 'recover';
        gd.state_t = 0.75;
      }
      gd.hit_done = false;
      gd.tx = gd.hx;
      gd.ty = gd.hy;
    }
  }
  _handle_shield_boss_hit(dir) {
    const b = this.boss;
    const s = this.shield;
    const cfg_before = this.get_cfg();
    const geom_r = this.boss_hit_radius() + 4;
    const bpos = v2(b.x, b.y);
    let hit_pos = bpos.sub(dir.mul(geom_r));
    this.stats.hits++;
    if (!this.endless) b.hp = Math.max(0, b.hp - 1);
    const final = b.hp <= 0;
    this._update_endless_cfg();
    this._clear_field_for_boss_hit();
    if (final) {
      s.state = 'none';
      s.x = hit_pos.x;
      s.y = hit_pos.y;
      s.vx = 0;
      s.vy = 0;
      s.flight_age = 0;
      b.hp = 0;
      this._big_boss_hit_fx(hit_pos, true);
      this.add_text('深淵壁壘擊碎！', b.x, b.y - 130, C('fff2c0'), 24, 1.6, -24, true);
      this.add_text('盾牌碎裂 — 討伐完成', b.x, b.y - 98, C('ffe7a6'), 16, 1.6, -18);
      this._start_ending('victory', '');
      return;
    }
    const new_bpos = this.clamp_to_arena(bpos.add(dir.mul(BOSS_HIT_KNOCK)), BOSS_R_SPIN + 4);
    b.x = new_bpos.x;
    b.y = new_bpos.y;
    const min_sep = BOSS_R + SHIELD_R + 46;
    if (hit_pos.dist(new_bpos) < min_sep) {
      hit_pos = new_bpos.sub(dir.mul(min_sep));
      hit_pos = this.clamp_to_arena(hit_pos, SHIELD_R + 14);
    }
    b.hit_flash = 1;
    b.phase = 2;
    b.state = 'stagger';
    b.state_t = BOSS_STAGGER_TIME;
    b.attack_cd = 0.95;
    b.volleys_since_spin = 0;
    b.next_pattern = (b.next_pattern + 1) % PATTERNS.length;
    b.spin_emit_t = 0;

    s.state = 'pending';
    s.pending_t = SHIELD_DROP_DELAY;
    s.x = hit_pos.x;
    s.y = hit_pos.y;
    s.vx = 0;
    s.vy = 0;
    s.rot = 0;
    s.drop_t = 0;
    s.age = 0;
    s.flight_age = 0;
    s.bob = 0;

    this.gold.cooldown = cfg_before.gold_cd_block;
    this.spear_timer = 1.9;
    this.last_spear_side = '';
    this.hitstop = Math.max(this.hitstop, 0.13);
    this.flash_gold = Math.max(this.flash_gold, 0.44);
    this.flash_white = Math.max(this.flash_white, 0.14);
    this.sfx('boss_hit');
    this._big_boss_hit_fx(hit_pos, false);
    this.add_text(this.endless ? `盾擊命中 ×${this.stats.hits}！` : '盾擊命中！', b.x, b.y - 130, C('fff0bc'), 22, 1.4, -26, true);
    this.add_text(`BOSS 原地失衡 ${BOSS_STAGGER_TIME.toFixed(1)} 秒`, b.x, b.y - 100, C('ffe7a6'), 16, 1.5, -18);
    this.add_text('盾牌掉落 — 撿回再射！', hit_pos.x, hit_pos.y - 48, C('ffe7a6'), 15, 1.4, -24);
    if (this.endless) {
      const lv = this.endless_level();
      const tail = this.stats.hits === 1 ? 'BOSS 進入第二階段' : lv >= ENDLESS_MAX_LV ? 'BOSS 已達最高速度' : `BOSS 加速（Lv.${lv}）`;
      const rec = this.best_endless > 0 && this.stats.hits > this.best_endless ? '・刷新紀錄！' : '';
      this.show_callout(`第 ${this.stats.hits} 次命中${rec} — ${tail}，撿回盾牌繼續`, 'violet', 3.6);
    } else {
      this.show_callout(`盾擊命中！BOSS 原地失衡 ${BOSS_STAGGER_TIME.toFixed(1)} 秒 — 盾牌掉在命中點，按 G 撿回再射最後一擊`, 'gold', 4.2);
    }
  }

  // ---------------------------------------------------------------------------
  // endings / result
  // ---------------------------------------------------------------------------
  _start_ending(kind, cause) {
    if (this.state !== 'playing') return;
    this.state = 'ending';
    this.ending_kind = kind;
    this.ending = { kind, cause, t: 0, dur: kind === 'victory' ? 2.35 : 1.6 };
    const p = this.player;
    const was_charging = p.charging;
    this.walking = false;
    p.charging = false;
    p.charge = 0;
    p.charge_step = 0;
    p.blocking_t = 0;
    p.block_lock = 0;
    p.dash_t = 0;
    this._set_cursor(false);
    if (kind === 'victory') {
      this._clear_field_for_boss_hit();
      this.boss.state = 'dying';
      this.boss.state_t = 2.35;
      this.boss.attack_cd = 999;
      this.boss.hit_flash = 1;
      this.shield.state = 'none';
      this.shield.vx = 0;
      this.shield.vy = 0;
      this.gold.active = false;
      this.gold.shuriken_id = -1;
      this.shake = Math.max(this.shake, 26);
      this.flash_gold = Math.max(this.flash_gold, 0.55);
      this.flash_white = Math.max(this.flash_white, 0.3);
      this.hitstop = 0;
      this.clear_callout();
      this.sfx('victory');
      return;
    }
    p.dead = true;
    p.dead_t = 0;
    if (was_charging) this.stats.interrupts++;
    this.clear_callout();
    if (cause === 'boss') {
      this.shake = Math.max(this.shake, 26);
      this.flash_red = Math.max(this.flash_red, 0.6);
      this.flash_white = Math.max(this.flash_white, 0.16);
      this.add_ring(p.x, p.y - 8, { r0: 16, r1: 190, life: 0.6, width: 6, color: PAL.crimson, fill: 0.12 });
      this.add_ring(p.x, p.y - 8, { r0: 8, r1: 112, life: 0.4, width: 3.5, color: COL_FFF7E6 });
      this.spawn_burst(p.x, p.y - 10, 46, { colors: [PAL.crimson, C('ff5f5f'), COL_FFF7E6], speed: [120, 520], size: [1.6, 4.2], life: [0.3, 0.8], drag: 1.8 });
      this.add_text('碰到 BOSS！', p.x, p.y - 86, C('ff9b8e'), 22, 1.4);
    } else {
      this.add_ring(p.x, p.y - 8, { r0: 20, r1: 210, life: 0.65, width: 6, color: PAL.crimson, fill: 0.14 });
      this.add_ring(p.x, p.y - 8, { r0: 90, r1: 12, life: 0.45, width: 3, color: COL_FFF7E6 });
      this.spawn_burst(p.x, p.y - 10, 38, { colors: [PAL.crimson, C('ff5f5f'), COL_FFF7E6], speed: [100, 460], size: [1.5, 4.0], life: [0.3, 0.8], drag: 1.7 });
      this.add_text('生命耗盡・死亡', p.x, p.y - 86, C('ff9b8e'), 22, 1.5);
    }
    this.sfx('death');
    this.shake = Math.max(this.shake, 24);
  }
  _update_ending(dt) {
    const e = this.ending;
    if (!e) return;
    e.t += dt;
    const p = this.player;
    const b = this.boss;
    if (e.kind === 'victory') {
      b.state_t = Math.max(0, b.state_t - dt);
      if (randf() < dt * 34) {
        this.add_particle({ shape: 'dot', x: b.x + randfRange(-64, 64), y: b.y - 30 + randfRange(-62, 62),
          vx: randfRange(-40, 40), vy: randfRange(-130, -20), life: randfRange(0.5, 1.2),
          size: randfRange(1.5, 4.5), color: randf() < 0.5 ? PAL.gold_hi : PAL.gold, drag: 0.8 });
      }
      if (randf() < dt * 16) {
        this.add_particle({ shape: 'spark', x: b.x + randfRange(-84, 84), y: b.y - 30 + randfRange(-72, 72),
          vx: randfRange(-160, 160), vy: randfRange(-220, -40), life: randfRange(0.4, 0.9),
          size: randfRange(1.2, 2.8), color: randf() < 0.5 ? PAL.gold_hi : COL_FFF7E6, drag: 1.0 });
      }
    } else {
      p.dead_t += dt;
    }
    this._update_effects(dt * 0.55);
    this._update_ambient(dt * 0.55, 0.8);
    if (e.t >= e.dur) {
      this.ending = null;
      this._finalize_result(e.kind, e.cause);
    }
  }
  _result_desc(kind, cause) {
    if (kind === 'endless') {
      const n = this.stats.hits;
      const head = n === 0 ? '還沒能用盾牌擊中 BOSS 就倒下了。' : `你以深淵壁壘擊中了守望者 ${n} 次，最終仍被深淵吞沒。`;
      const tail = cause === 'boss' ? '最後是正面撞上了 BOSS — 撿盾時別貼太近。' : '生命耗盡 — BOSS 越來越快，記得保留衝刺閃避。';
      return head + '\n' + tail;
    }
    if (kind === 'victory') return '深淵守望者・阿爾莫切 被深淵壁壘接連命中兩次，護甲盡碎。\n毀滅城堡的祭壇，終於回歸寂靜。';
    if (cause === 'boss') return '你正面撞上了深淵守望者。那一瞬間，連祈禱都來不及。\n下次記得：再怎麼急著撿盾，也別貼近 BOSS。';
    if (cause === 'shuriken') return '生命耗盡，深淵吞沒了你的身影。\n手裡劍、守衛的戳刺與長槍各扣 1 格生命 — 血少時更要拉開距離。';
    return '深淵吞沒了討伐者的身影。調整步伐，再試一次。';
  }
  _finalize_result(kind, cause) {
    this.state = 'over';
    this.walking = false;
    this._set_cursor(false);
    this.result_kind = kind;
    this.result_cause = cause;
    this.result_time = this.elapsed;
    this.result_is_new = false;
    if (this.endless) {
      this.result_kind = 'endless';
      if (this.stats.hits > this.best_endless) {
        this.best_endless = this.stats.hits;
        this.result_is_new = this.stats.hits > 0;
        this._save_progress();
      }
      this.result_best_text = `無盡模式最佳紀錄：${this.best_endless} 次${this.result_is_new ? '（新紀錄！）' : ''}`;
    } else if (kind === 'victory' && this.infinite_life) {
      this.result_best_text = '無限生命模式不列入最佳紀錄';
    } else if (kind === 'victory') {
      if (this.best_time < 0 || this.elapsed < this.best_time) {
        this.best_time = this.elapsed;
        this.result_is_new = true;
      }
      this.best_clears++;
      this._save_progress();
      this.result_best_text = `最佳通關時間：${this.format_time(this.best_time)}${this.result_is_new ? '（新紀錄！）' : ''}`;
    } else {
      this.result_best_text = this.best_time < 0 ? '最佳通關時間：—（尚未通關）' : `最佳通關時間：${this.format_time(this.best_time)}`;
    }
    this.click_rects = {};
  }
  format_time(sec) {
    const total_tenths = Math.floor(Math.max(0, sec) * 10 + 0.000001);
    const m = Math.floor(total_tenths / 600);
    const rem = total_tenths % 600;
    const s = Math.floor(rem / 10);
    const d = rem % 10;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
  }

  // ---------------------------------------------------------------------------
  // particles / rings / texts
  // ---------------------------------------------------------------------------
  add_particle(p) {
    const d = {
      shape: 'dot', x: 0, y: 0, vx: 0, vy: 0, life: 0.5, size: 3, color: PAL.gold_hi, drag: 1.2,
      under: false, grow: 0, alpha: 0.9, rot: 0, vr: 0, sway: 0, sway_amp: 0,
    };
    Object.assign(d, p);
    d.max_life = d.life;
    if (d.life <= 0) return;
    if (this.particles.length > 760 && !d.under) this.particles.shift();
    this.particles.push(d);
  }
  spawn_burst(x, y, count, opts = {}) {
    const shape = opts.shape || 'spark';
    const colors = opts.colors || [PAL.gold];
    const speed = opts.speed || [60, 300];
    const size = opts.size || [1.2, 3.0];
    const life = opts.life || [0.2, 0.55];
    const drag = opts.drag ?? 2.2;
    const under = !!opts.under;
    const spin = opts.spin ?? 8;
    for (let i = 0; i < count; i++) {
      let ang;
      if (opts.dir !== undefined) {
        const spread = opts.spread ?? PI;
        ang = opts.dir + randfRange(-spread, spread);
      } else {
        ang = randf() * TAU;
      }
      const sp = randfRange(speed[0], speed[1]);
      this.add_particle({
        shape, color: colors[randi(colors.length)],
        x: x + randfRange(-3, 3), y: y + randfRange(-3, 3),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: randfRange(life[0], life[1]),
        size: randfRange(size[0], size[1]), drag, under, rot: randf() * TAU, vr: randfRange(-spin, spin),
      });
    }
  }
  add_ring(x, y, opts = {}) {
    const r = {
      x, y, r0: opts.r0 ?? 8, r1: opts.r1 ?? 70, life: opts.life ?? 0.45, color: opts.color || PAL.gold,
      width: opts.width ?? 3, fill: opts.fill ?? 0, delay: opts.delay ?? 0,
    };
    r.max_life = r.life;
    this.rings.push(r);
  }
  add_text(text, x, y, color, size = 15, life = 1.0, vy = -38, serif = false) {
    this.texts.push({ text, x: clamp(x, 110, W - 110), y: clamp(y, 24, H - 24), color, size, life, max_life: life, vy, serif });
  }
  _update_effects(dt) {
    const ps = this.particles;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr;
      p.vy *= dr;
      p.size += p.grow * dt;
      p.rot += p.vr * dt;
      if (p.sway_amp !== 0) {
        const age = p.max_life - p.life;
        p.x += Math.sin(age * 2.4 + p.sway) * p.sway_amp * dt;
      }
      ps[w++] = p;
    }
    ps.length = w;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.life -= dt;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i];
      tx.life -= dt;
      if (tx.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      tx.y += tx.vy * dt;
      tx.vy *= Math.exp(-2.2 * dt);
    }
    this.shake *= Math.exp(-8.5 * dt);
    if (this.shake < 0.08) this.shake = 0;
    this.flash_red = Math.max(0, this.flash_red - dt * (1.7 + this.flash_red * 3.2));
    this.flash_white = Math.max(0, this.flash_white - dt * (2.2 + this.flash_white * 4.0));
    this.flash_gold = Math.max(0, this.flash_gold - dt * (1.8 + this.flash_gold * 3.0));
    for (const k of Object.keys(this.jolt_timers)) this.jolt_timers[k] = Math.max(0, this.jolt_timers[k] - dt);
  }
  _update_ambient(dt, rate) {
    if (dt <= 0) return;
    const b = this.boss;
    const phase2 = b.phase === 2 && this.state !== 'menu';
    this.ambient_acc += dt * rate * (1.5 + (phase2 ? 0.9 : 0));
    let guard = 0;
    while (this.ambient_acc >= 1 && this.particles.length < 580 && guard < 8) {
      guard++;
      this.ambient_acc -= 1;
      let col = PAL.amber;
      const rr = randf();
      if (rr < (phase2 ? 0.36 : 0.18)) col = PAL.crimson;
      else if (rr < 0.62) col = PAL.gold;
      this.add_particle({
        shape: 'ember', x: randfRange(AX0 + 6, AX1 - 6), y: randfRange(AY0 + 6, AY1 - 6), vx: randfRange(-16, 16), vy: randfRange(-48, -14),
        life: randfRange(1.8, 4.6), size: randfRange(1.0, 2.5), color: col, drag: 0.18, sway: randf() * TAU, sway_amp: randfRange(4, 15),
      });
    }
    if (this.ambient_acc > 3) this.ambient_acc = 0;

    let dust_rate = 0;
    if (this.state === 'menu') dust_rate = 3.4;
    else if (this.state === 'playing') {
      if (b.state === 'spin') dust_rate = 26;
      else if (b.phase === 2) dust_rate = 8;
      else dust_rate = 3.6;
    } else if (this.state === 'ending' && this.ending_kind === 'victory') dust_rate = 20;
    this.dust_acc += dt * dust_rate;
    let guard2 = 0;
    while (this.dust_acc >= 1 && this.particles.length < 620 && guard2 < 8) {
      guard2++;
      this.dust_acc -= 1;
      const a = randf() * TAU;
      const rr2 = randfRange(28, b.state === 'spin' ? 96 : 66);
      const spin = b.state === 'spin' ? b.spin_dir : 1;
      const tang = a + (randf() < 0.5 ? 1 : -1) * spin * randfRange(0.6, 1.3);
      this.add_particle({
        shape: 'dust', x: b.x + Math.cos(a) * rr2, y: b.y - 12 + Math.sin(a) * rr2 * 0.8,
        vx: Math.cos(tang) * randfRange(16, 58), vy: Math.sin(tang) * randfRange(16, 58) - 8,
        life: randfRange(0.8, 1.6), size: randfRange(24, 46), grow: randfRange(14, 26),
        alpha: b.state === 'spin' ? 0.2 : 0.11, color: randf() < 0.7 ? C('9f8a72') : C('b0745a'),
        drag: 0.9, under: true,
      });
    }
    if (this.dust_acc > 4) this.dust_acc = 0;

    if (this.state === 'playing' || this.state === 'menu') {
      this.haze_acc += dt * 2.6;
      while (this.haze_acc >= 1 && this.particles.length < 640) {
        this.haze_acc -= 1;
        this.add_particle({
          shape: 'dust', x: randfRange(AX0, AX1), y: randfRange(AY0, AY1),
          vx: randfRange(14, 34) * (randf() < 0.6 ? 1 : -1), vy: randfRange(-8, 8),
          life: randfRange(4.0, 7.0), size: randfRange(50, 95), grow: randfRange(6, 14),
          alpha: randfRange(0.07, 0.13), color: randf() < 0.75 ? C('a88a64') : C('8e7a66'),
          drag: 0.05, under: true,
        });
      }
      for (const sh of this.shurikens) {
        if (sh.alive && randf() < dt * 9 && this.particles.length < 660) {
          this.add_particle({
            shape: 'dust', x: sh.x + randfRange(-12, 12), y: sh.y + randfRange(-12, 12),
            vx: -sh.vx * 0.15, vy: -sh.vy * 0.15,
            life: randfRange(0.9, 1.6), size: randfRange(18, 30), grow: 18,
            alpha: 0.16, color: C('a28566'), drag: 0.8, under: true,
          });
        }
      }
    }
  }
}
