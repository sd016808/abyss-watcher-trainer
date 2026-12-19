extends RefCounted
## =============================================================================
##  World rendering (floor telegraphs, minis, projectiles, particles, prompts)
##  Drawn inside Game's _draw(); all coordinates are logical 1600x900.
## =============================================================================

const Minis := preload("res://scripts/minis.gd")

const W := 1600.0
const H := 900.0
const AX0 := 280.0
const AY0 := 102.0
const AX1 := 1320.0
const AY1 := 742.0
const AW := 1040.0
const AH := 640.0
const ACX := 800.0
const ACY := 422.0
const ROOM_X := 266.0
const ROOM_Y := 88.0
const ROOM_W := 1068.0
const ROOM_H := 668.0

const BOSS_R := 57.0
const BOSS_R_SPIN := 64.0
const PLAYER_R := 12.0
const GOLD_R := 45.0
const GOLD_BLOCK_RADIUS := 112.0
const BLOCK_STANCE := 0.36
const CHARGE_TIME := 0.5
const AIM_CHEVRONS := 4
const AIM_START := 30.0
const AIM_SPACING := 78.0
const AIM_DEPTH := 44.0
const AIM_THICK := 24.0
const AIM_HALF_H := 48.0
const GUARD_REACH := 176.0
const GUARD_DETECT := 136.0
const GUARD_LANE_HALF := 32.0
const GUARD_THRUST_TIME := 0.2
const GUARD_RECOVER := 0.95
const SPEAR_LANE_HALF := 33.0
const SPEAR_WARN_GROW := 1.35
const SHIELD_R := 13.0
const SHIELD_SPEED := 730.0

const C_GOLD := Color("f0c56c")
const C_GOLD_HI := Color("ffe7ae")
const C_GOLD_DIM := Color("9b763f")
const C_TEXT := Color("efe5d4")
const C_MUTED := Color("a3957f")
const C_CRIMSON := Color("e55867")
const C_CRIMSON_HI := Color("ff8588")
const C_TEAL := Color("7fe4ee")
const C_CYAN := Color("9cecf5")
const C_AMBER := Color("f5b25c")
const C_VIOLET := Color("c28af2")

const PROMPT_TONES := {
	"gold": {"bg": Color(0.07, 0.05, 0.04, 0.93), "border": Color(0.95, 0.79, 0.48, 0.88), "text": Color("fff0c9"), "key": Color("ffe4a3"), "keyborder": Color(0.95, 0.79, 0.48, 0.72)},
	"teal": {"bg": Color(0.03, 0.06, 0.07, 0.93), "border": Color(0.49, 0.87, 0.91, 0.85), "text": Color("e4fbfd"), "key": Color("c4f5fa"), "keyborder": Color(0.49, 0.87, 0.91, 0.68)},
	"amber": {"bg": Color(0.08, 0.05, 0.03, 0.93), "border": Color(0.96, 0.68, 0.35, 0.88), "text": Color("ffe3bb"), "key": Color("ffd79b"), "keyborder": Color(0.96, 0.68, 0.35, 0.72)},
	"red": {"bg": Color(0.08, 0.03, 0.04, 0.93), "border": Color(0.95, 0.41, 0.42, 0.88), "text": Color("ffe1dc"), "key": Color("ffc2ba"), "keyborder": Color(0.95, 0.41, 0.42, 0.72)},
	"muted": {"bg": Color(0.05, 0.04, 0.05, 0.9), "border": Color(0.67, 0.59, 0.49, 0.52), "text": Color("d2c3ab"), "key": Color("d2c3ab"), "keyborder": Color(0.67, 0.59, 0.49, 0.45)}
}


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
static func box_r(cv: CanvasItem, rect: Rect2, bg: Color, border: Color = Color.TRANSPARENT, bw: int = 1, radius: int = 4) -> void:
	var sb = StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(bw)
	sb.set_corner_radius_all(radius)
	sb.anti_aliasing = true
	cv.draw_style_box(sb, rect)


static func text_c(cv: CanvasItem, font: Font, text: String, pos: Vector2, size: float, color: Color, outline: int = 0, outline_col: Color = Color(0.02, 0.015, 0.02, 0.88)) -> void:
	var fs = int(round(size))
	var sz = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
	var asc = font.get_ascent(fs)
	var desc = font.get_descent(fs)
	var base = Vector2(pos.x - sz.x * 0.5, pos.y + (asc - desc) * 0.5)
	if outline > 0:
		cv.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, outline, outline_col)
	cv.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, color)


static func text_w(cv: CanvasItem, font: Font, text: String, pos: Vector2, size: float, color: Color) -> float:
	var fs = int(round(size))
	return font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x


static func glow(cv: CanvasItem, g, center: Vector2, size: float, col: Color) -> void:
	cv.draw_texture_rect(g.glow_tex, Rect2(center.x - size * 0.5, center.y - size * 0.5, size, size), false, col)


static func dashed(cv: CanvasItem, a: Vector2, b: Vector2, dash: float, gap: float, offset: float, col: Color, width: float) -> void:
	var total = a.distance_to(b)
	if total < 0.5:
		return
	var dir = (b - a) / total
	var period = dash + gap
	var d = -fposmod(offset, period)
	while d < total:
		var s0: float = max(0.0, d)
		var s1: float = min(total, d + dash)
		if s1 > s0:
			cv.draw_line(a + dir * s0, a + dir * s1, col, width, false)
		d += period


static func poly_pts(arr: Array) -> PackedVector2Array:
	var pts = PackedVector2Array()
	for p in arr:
		pts.append(p)
	return pts


static func arrow_v(cv: CanvasItem, center: Vector2, dir: Vector2, size: float, col: Color, width: float = 2.0) -> void:
	# chevron pointing along dir
	var n = Vector2(-dir.y, dir.x)
	cv.draw_line(center - dir * size * 0.7 + n * size * 0.7, center + dir * size * 0.15, col, width, false)
	cv.draw_line(center - dir * size * 0.7 - n * size * 0.7, center + dir * size * 0.15, col, width, false)


# ---------------------------------------------------------------------------
# main world entry
# ---------------------------------------------------------------------------
static func draw_world(cv: CanvasItem, g) -> void:
	if not _skip(g, "draw_ambient_mist"): draw_ambient_mist(cv, g)
	if not _skip(g, "draw_floor_telegraphs"): draw_floor_telegraphs(cv, g)
	if not _skip(g, "_draw_ground_shield"): _draw_ground_shield(cv, g)
	if not _skip(g, "draw_player_ground_fx"): draw_player_ground_fx(cv, g)
	if not _skip(g, "draw_particles"): draw_particles(cv, g, true)

	if not _skip(g, "draw_orbs"): draw_orbs(cv, g)
	# guard bodies are cached child nodes (scripts/guard_node.gd); only labels here
	for gd in g.guards:
		if not _skip(g, "draw_guard_ui"): draw_guard_ui(cv, g, gd)

	if not _skip(g, "Minis.draw_boss"): Minis.draw_boss(cv, g)
	if not _skip(g, "draw_boss_ui"): draw_boss_ui(cv, g)

	if not _skip(g, "draw_shurikens"): draw_shurikens(cv, g)
	if not _skip(g, "draw_lances"): draw_lances(cv, g)

	if not g.player.dead or float(g.player.dead_t) < 0.45:
		if not _skip(g, "Minis.draw_player"): Minis.draw_player(cv, g)
		if not g.player.dead:
			if not _skip(g, "draw_player_ui"): draw_player_ui(cv, g)

	if not _skip(g, "draw_flying_shield"): draw_flying_shield(cv, g)
	if not _skip(g, "draw_particles"): draw_particles(cv, g, false)
	if not _skip(g, "draw_rings"): draw_rings(cv, g)
	if not _skip(g, "draw_texts"): draw_texts(cv, g)
	if not _skip(g, "draw_world_prompts"): draw_world_prompts(cv, g)
	if not _skip(g, "draw_aim_line"): draw_aim_line(cv, g)



static func _skip(g, n: String) -> bool:
	return g.has_meta("dbg_skip") and (g.get_meta("dbg_skip") as Array).has(n)


# ---------------------------------------------------------------------------
# atmosphere: drifting warm sand mist + sigil breathing glow
# ---------------------------------------------------------------------------
static func draw_ambient_mist(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	if g.state == "menu":
		return
	# soft warm sand banks hovering over the floor (as in the 0:58 / 1:26 clip)
	var a1: float = 0.07 + 0.03 * sin(t * 0.6)
	var x1: float = 440.0 + sin(t * 0.22) * 46.0
	var y1: float = 520.0 + cos(t * 0.18) * 22.0
	glow(cv, g, Vector2(x1, y1), 360.0, Color(0.76, 0.62, 0.44, a1))
	glow(cv, g, Vector2(960.0 + sin(t * 0.16 + 1.0) * 40.0, 350.0 + cos(t * 0.21) * 26.0), 420.0, Color(0.68, 0.55, 0.4, a1 * 0.8))
	# golden ritual pulse at the centre region under the boss
	var pulse: float = 0.5 + 0.5 * sin(t * 1.15)
	var bc = Vector2(g.boss.x, g.boss.y)
	glow(cv, g, bc, 560.0, Color(0.92, 0.62, 0.3, 0.028 + 0.018 * pulse))
	if int(g.boss.phase) == 2 and g.state != "menu":
		glow(cv, g, bc, 520.0, Color(0.95, 0.3, 0.22, 0.04 + 0.025 * sin(t * 2.9)))
	# subtle reddish vignette pulse when at 4 marks
	if g.state == "playing" and int(g.player.marks) >= 4 and not g.player.dead:
		var ea: float = 26.0 + 10.0 * sin(t * 5.2)
		cv.draw_rect(Rect2(ROOM_X, ROOM_Y, ROOM_W, 46), Color(0.7, 0.08, 0.12, ea / 500.0))
		cv.draw_rect(Rect2(ROOM_X, ROOM_Y + ROOM_H - 46, ROOM_W, 46), Color(0.7, 0.08, 0.12, ea / 500.0))
		cv.draw_rect(Rect2(ROOM_X, ROOM_Y, 46, ROOM_H), Color(0.7, 0.08, 0.12, ea / 500.0))
		cv.draw_rect(Rect2(ROOM_X + ROOM_W - 46, ROOM_Y, 46, ROOM_H), Color(0.7, 0.08, 0.12, ea / 500.0))


# ---------------------------------------------------------------------------
# floor telegraphs
# ---------------------------------------------------------------------------
static func draw_floor_telegraphs(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	# 1) spear warnings (farthest back)
	for w in g.spear_warns:
		_draw_spear_warn(cv, g, w, t)
	# 3) guard lanes & detection rings
	for gd in g.guards:
		_draw_guard_lane(cv, g, gd, t)
	# 4) boss dangers
	_draw_boss_danger(cv, g, t)
	_draw_boss_attack_telegraph(cv, g, t)


static func _draw_boss_danger(cv: CanvasItem, g, t: float) -> void:
	var b = g.boss
	if b.state == "dying":
		return
	var center = Vector2(b.x, b.y)
	var R: float = (BOSS_R_SPIN if b.state == "spin" else BOSS_R) + PLAYER_R
	var col = Color(1.0, 0.44, 0.36) if int(b.phase) == 2 else Color(0.93, 0.34, 0.42)
	var base_a: float = 0.86 if b.state == "spin" else 0.4 + 0.12 * sin(t * 4.2)
	cv.draw_circle(center, R, Color(col.r, col.g, col.b, 0.15 if b.state == "spin" else 0.05))
	cv.draw_arc(center, R, 0.0, TAU, 80, Color(col.r, col.g, col.b, base_a), 3.2 if b.state == "spin" else 1.8, false)
	cv.draw_arc(center, R - 5.0, 0.0, TAU, 80, Color(col.r, col.g, col.b, base_a * 0.3), 1.0, false)
	# rotating dashed outer ring
	var n = 20
	var spin_speed: float = 4.6 if b.state == "spin" else 0.32
	for k in range(n):
		var a0: float = t * spin_speed + float(k) * TAU / float(n)
		cv.draw_arc(center, R + 7.0, a0, a0 + 0.19, 6, Color(col.r, col.g, col.b, base_a * 0.58), 1.4, false)

	if b.state == "spinTele":
		var cfg = g.get_cfg()
		var pr: float = 1.0 - clampf(float(b.state_t) / float(cfg.tele_spin), 0.0, 1.0)
		var warn_r = BOSS_R_SPIN + PLAYER_R + 2.0
		cv.draw_circle(center, warn_r, Color(0.84, 0.14, 0.2, 0.06 + 0.14 * pr))
		var dashed_a = Color(1.0, 0.77, 0.54, 0.58 + 0.34 * pr)
		for k in range(18):
			var a0 = t * 1.6 + float(k) * TAU / 18.0
			cv.draw_arc(center, warn_r, a0, a0 + 0.2, 7, dashed_a, 2.6, false)
		cv.draw_arc(center, warn_r + 38.0 * pr, 0.0, TAU, 72, Color(1.0, 0.44, 0.38, 0.55 * (1.0 - pr)), 3.0, false)
		for k in range(8):
			var a = float(k) * TAU / 8.0 + 0.2
			var dir = Vector2(cos(a), sin(a))
			var pp = center + dir * (warn_r + 18.0 + 10.0 * pr)
			var nrm = Vector2(-dir.y, dir.x)
			cv.draw_colored_polygon(PackedVector2Array([pp + dir * 12.0, pp + nrm * 6.5, pp - nrm * 6.5]), Color(1.0, 0.75, 0.52, 0.48 + 0.35 * pr))


static func _draw_boss_attack_telegraph(cv: CanvasItem, g, t: float) -> void:
	var b = g.boss
	if b.state != "throwTele":
		return
	var cfg = g.get_cfg()
	var pr: float = 1.0 - clampf(float(b.state_t) / float(cfg.tele_throw), 0.0, 1.0)
	var bpos = Vector2(b.x, b.y)
	var start = g.boss_hit_radius() + 8.0
	var end = start + 120.0 + 60.0 * pr
	var pulse: float = 0.86 + 0.14 * sin(t * 19.0)
	cv.draw_arc(bpos, start + 6.0 + 20.0 * pr, 0.0, TAU, 64, Color(0.9, 0.94, 1.0, 0.25 + 0.45 * pr), 3.0, false)
	for i in range(g.DISC_COUNT):
		var a: float = float(b.throw_off) + float(i) * TAU / float(g.DISC_COUNT)
		var dir = Vector2(cos(a), sin(a))
		var p1 = bpos + dir * start
		var p2 = bpos + dir * end
		cv.draw_line(p1, p2, Color(0.9, 0.95, 1.0, 0.08 + 0.18 * pr), 22.0, false)
		cv.draw_line(p1, p2, Color(1.0, 1.0, 1.0, (0.3 + 0.4 * pr) * pulse), 2.0, false)
		var nrm = Vector2(-dir.y, dir.x)
		cv.draw_line(p2 - dir * 12.0 + nrm * 7.0, p2, Color(1, 1, 1, 0.4 + 0.4 * pr), 2.0, false)
		cv.draw_line(p2 - dir * 12.0 - nrm * 7.0, p2, Color(1, 1, 1, 0.4 + 0.4 * pr), 2.0, false)


static func _draw_guard_lane(cv: CanvasItem, g, gd, t: float) -> void:
	var state: String = gd.state
	var gpos = Vector2(gd.x, gd.y)
	var dir = Vector2(gd.ix, gd.iy)
	var perp = Vector2(-dir.y, dir.x)
	if state == "idle":
		if g.state != "playing" and g.state != "ending":
			return
		if g.player.dead:
			return
		var d: float = Vector2(g.player.x, g.player.y).distance_to(gpos)
		if d < 232.0:
			var a: float = (clampf(1.0 - (d - GUARD_DETECT) / 94.0, 0.0, 1.0) * 0.24 + 0.035) * (0.5 if g.player.stun > 0.0 else 1.0)
			for k in range(18):
				var a0 = -t * 0.8 + float(k) * TAU / 18.0
				cv.draw_arc(gpos, GUARD_DETECT, a0, a0 + 0.2, 7, Color(0.95, 0.73, 0.42, a), 1.3, false)
		return
	var prog = 1.0
	var fade = 1.0
	var hit_a = 1.0
	if state == "windup":
		prog = 1.0 - clampf(float(gd.state_t) / float(gd.state_max), 0.0, 1.0)
	elif state == "thrust":
		hit_a = clampf(float(gd.state_t) / GUARD_THRUST_TIME, 0.0, 1.0)
	elif state == "recover":
		fade = clampf((float(gd.state_t) - (GUARD_RECOVER - 0.28)) / 0.28, 0.0, 1.0)
		if fade <= 0.01:
			return
		hit_a = fade
	else:
		return

	var length = GUARD_REACH + 12.0
	var half = GUARD_LANE_HALF
	var a_pt = gpos - dir * 4.0
	var b_pt = gpos + dir * length
	var q0 = a_pt + perp * half
	var q1 = a_pt - perp * half
	var q2 = b_pt - perp * half
	var q3 = b_pt + perp * half
	var fill_col: Color
	var edge_col: Color
	if state == "windup":
		fill_col = Color(0.95, 0.5, 0.3, 0.06 + 0.15 * prog)
		edge_col = Color(0.97, 0.76, 0.46, 0.3 + 0.5 * prog)
	else:
		fill_col = Color(1.0, 0.8, 0.56, 0.32 * hit_a)
		edge_col = Color(1.0, 0.86, 0.66, 0.82 * hit_a)
	cv.draw_colored_polygon(PackedVector2Array([q0, q1, q2, q3]), fill_col)
	cv.draw_line(q0, q3, edge_col, 1.7, false)
	cv.draw_line(q1, q2, edge_col, 1.7, false)
	# moving dashed centre track
	dashed(cv, a_pt, b_pt, 10.0, 12.0, t * 80.0, Color(1.0, 0.9, 0.72, (0.2 + 0.35 * prog) if state == "windup" else 0.3 * hit_a), 1.2)
	if state == "windup":
		var spacing = 44.0
		var off = fposmod(t * 150.0, spacing)
		var x = 24.0 + off
		while x < length - 8.0:
			var c = gpos + dir * x
			arrow_v(cv, c, dir, 21.0, Color(1.0, 0.86, 0.62, 0.25 + 0.45 * prog), 2.4)
			x += spacing
		cv.draw_line(b_pt - dir * 6.0 + perp * half, b_pt + perp * half, Color(1.0, 0.7, 0.44, 0.26 + 0.42 * prog), 3.0, false)
		cv.draw_line(b_pt - dir * 6.0 - perp * half, b_pt - perp * half, Color(1.0, 0.7, 0.44, 0.26 + 0.42 * prog), 3.0, false)
	else:
		# bright core streak + impact glow
		cv.draw_line(gpos + dir * 22.0, b_pt - dir * 6.0, Color(1.0, 0.96, 0.86, 0.24 * hit_a), 16.0, false)
		cv.draw_line(gpos + dir * 26.0, b_pt - dir * 8.0, Color(1.0, 0.93, 0.76, 0.5 * hit_a), 4.0, false)
		glow(cv, g, b_pt - dir * 14.0, 92.0, Color(1.0, 0.72, 0.36, 0.5 * hit_a))


static func _draw_gold_lane(cv: CanvasItem, g, t: float) -> void:
	var sh: Dictionary = g._find_gold_shuriken()
	if sh.is_empty():
		return
	var pos = Vector2(sh.x, sh.y)
	var dir = Vector2(sh.vx, sh.vy).normalized()
	var exit: float = g.ray_arena_exit(pos, dir, 4.0)
	if exit < 12.0:
		return
	# golden breadcrumb trail from the turn point
	for tr in g.gold_lane_trail:
		var k: float = clampf(float(tr.life) / 0.65, 0.0, 1.0)
		cv.draw_circle(Vector2(tr.x, tr.y), 2.4 + 1.4 * k, Color(1.0, 0.82, 0.42, 0.35 * k))
		glow(cv, g, Vector2(tr.x, tr.y), 26.0, Color(1.0, 0.75, 0.35, 0.2 * k))

	var pulse: float = 0.72 + 0.28 * sin(t * 7.5)
	var half = 29.0
	var perp = Vector2(-dir.y, dir.x)
	var start = pos + dir * 10.0
	var end_p = pos + dir * exit
	# lane band
	cv.draw_colored_polygon(PackedVector2Array([start + perp * half, start - perp * half, end_p - perp * half, end_p + perp * half]), Color(1.0, 0.78, 0.34, 0.085 + 0.04 * pulse))
	# brighter core strip near the shuriken
	var near_end = pos + dir * min(exit, 190.0)
	cv.draw_colored_polygon(PackedVector2Array([start + perp * half * 0.55, start - perp * half * 0.55, near_end - perp * half * 0.55, near_end + perp * half * 0.55]), Color(1.0, 0.82, 0.42, 0.085 + 0.05 * pulse))
	cv.draw_line(start + perp * half, end_p + perp * half, Color(1.0, 0.9, 0.64, 0.5 * pulse), 1.8, false)
	cv.draw_line(start - perp * half, end_p - perp * half, Color(1.0, 0.9, 0.64, 0.5 * pulse), 1.8, false)
	# dashed centre flow
	dashed(cv, pos + dir * 22.0, end_p, 15.0, 13.0, -t * 96.0, Color(1.0, 0.95, 0.82, 0.62 * pulse), 2.0)
	# forward chevrons
	var spacing = 92.0
	var off = fposmod(t * 118.0, spacing)
	var x = 46.0 + off
	while x < exit - 6.0:
		arrow_v(cv, pos + dir * x, dir, 25.0, Color(1.0, 0.91, 0.65, 0.58 * pulse), 2.6)
		x += spacing
	# start arcs
	cv.draw_arc(pos, 24.0, dir.angle() - 1.05, dir.angle() + 1.05, 16, Color(1.0, 0.94, 0.75, 0.75 * pulse), 2.4, false)
	# pulsing golden ring around the shuriken itself
	glow(cv, g, pos, 122.0, Color(1.0, 0.76, 0.3, 0.5 * pulse))
	cv.draw_arc(pos, GOLD_R + 10.0, t * 2.4, t * 2.4 + TAU, 36, Color(1.0, 0.91, 0.65, 0.72 * pulse), 2.0, false)


static func _draw_spear_warn(cv: CanvasItem, g, w: Dictionary, t: float) -> void:
	# bright red lane that grows from the thrower's wall across the arena (ref 68.4-70.7 s),
	# then vanishes the instant the spear is thrown
	var dir: Vector2 = w.dir
	var perp = Vector2(-dir.y, dir.x)
	var entry: Vector2 = w.entry
	var elapsed: float = float(w.total) - float(w.timer)
	var grow: float = clampf(elapsed / SPEAR_WARN_GROW, 0.0, 1.0)
	var length: float = float(w.chord) * grow
	if length < 2.0:
		return
	var tip = entry + dir * length
	var half = SPEAR_LANE_HALF
	var band = PackedVector2Array([entry + perp * half, entry - perp * half, tip - perp * half, tip + perp * half])
	cv.draw_colored_polygon(band, Color(0.86, 0.1, 0.22, 0.62))
	# slightly brighter inner strip (cheap: one polygon instead of a dotted texture)
	var ih = half * 0.55
	cv.draw_colored_polygon(PackedVector2Array([entry + perp * ih, entry - perp * ih, tip - perp * ih, tip + perp * ih]), Color(1.0, 0.25, 0.35, 0.12))
	cv.draw_line(entry + perp * half, tip + perp * half, Color(1.0, 0.3, 0.35, 0.8), 1.4, false)
	cv.draw_line(entry - perp * half, tip - perp * half, Color(1.0, 0.3, 0.35, 0.8), 1.4, false)


static func _draw_ground_shield(cv: CanvasItem, g) -> void:
	var s = g.shield
	if s.state == "pending":
		# like the raid: only the item's name label marks the spot until it lands
		text_c(cv, g.font_bold, "深淵壁壘", Vector2(s.x, s.y - 10.0), 12.0, Color(0.55, 0.95, 0.85, 0.9), 3, Color(0.02, 0.03, 0.03, 0.85))
		return
	if s.state != "ground":
		return
	var t: float = g.clock
	var pos = Vector2(s.x, s.y)
	var pulse: float = 0.62 + 0.38 * sin(t * 4.6)
	var appear: float = clampf(float(s.age) / 0.22, 0.0, 1.0)
	var pop: float = smoothstep(0.0, 1.0, appear)
	var bob: float = sin(t * 2.8) * 2.4
	# halo + light pillar
	glow(cv, g, pos + Vector2(0, -6), 150.0, Color(1.0, 0.78, 0.34, (0.22 + 0.12 * pulse) * appear))
	cv.draw_rect(Rect2(pos.x - 17.0, pos.y - 156.0, 34.0, 152.0), Color(1.0, 0.86, 0.56, (0.05 + 0.04 * pulse) * appear))
	cv.draw_rect(Rect2(pos.x - 8.0, pos.y - 152.0, 16.0, 148.0), Color(1.0, 0.9, 0.66, (0.08 + 0.05 * pulse) * appear))
	# floor rune rings
	for k in range(2):
		var rad = 37.0 if k == 0 else 29.0
		var cnt = 10 if k == 0 else 14
		for j in range(cnt):
			var a0 = t * (0.7 if k == 0 else -0.5) + float(j) * TAU / float(cnt)
			cv.draw_arc(pos + Vector2(0, 8), rad, a0, a0 + 0.32, 6, Color(1.0, 0.86, 0.56, (0.45 + 0.3 * pulse) * appear), 2.2 if k == 0 else 1.4, false)
	# shield icon
	cv.draw_set_transform(pos + Vector2(0, -16.0 + bob - (1.0 - pop) * 18.0), sin(t * 1.9) * 0.07 + (1.0 - pop) * 0.45, Vector2(0.86 + 0.12 * pop, 0.86 + 0.12 * pop))
	Minis.draw_shield_local(cv, 17.0, 0.25 + 0.15 * pulse)
	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	# orbiting sparkles
	for k in range(3):
		var a = t * 1.7 + float(k) * TAU / 3.0
		glow(cv, g, pos + Vector2(cos(a) * 30.0, -14.0 + sin(a) * 11.0), 22.0, Color(1.0, 0.86, 0.56, 0.55 + 0.3 * sin(t * 5.0 + k)))
	# name label
	text_c(cv, g.font_bold, "深淵壁壘", pos + Vector2(0, -58.0), 12.5, Color("ffe6a7"), 4, Color(0.03, 0.02, 0.02, 0.92))


# ---------------------------------------------------------------------------
# player ground effects (charge ring, block ward, dash streak, player glow)
# ---------------------------------------------------------------------------
static func draw_player_ground_fx(cv: CanvasItem, g) -> void:
	var p = g.player
	if p.dead:
		return
	var t: float = g.clock
	var px: float = p.x
	var py: float = p.y

	# gentle teal glow under the player so they are always easy to find
	var breathe: float = 0.5 + 0.5 * sin(t * 3.2)
	glow(cv, g, Vector2(px, py + 8.0), 128.0, Color(0.4, 0.9, 1.0, 0.18 + 0.06 * breathe))

	# dash afterimage streak
	if float(p.dash_fx_t) > 0.0:
		var k: float = clampf(float(p.dash_fx_t) / 0.3, 0.0, 1.0)
		var a = Vector2(p.x, p.y + 6.0)
		var dirv = Vector2(float(p.dash_ex) - float(p.dash_sx), float(p.dash_ey) - float(p.dash_sy))
		if dirv.length() < 1.0:
			dirv = Vector2(cos(p.facing), sin(p.facing))
		var dv = dirv.normalized()
		var b = a - dv * (26.0 + 112.0 * k)
		cv.draw_line(a, b, Color(0.4, 0.9, 0.97, 0.16 * k), 18.0 * k + 4.0, false)
		cv.draw_line(a, b, Color(0.75, 0.98, 1.0, 0.6 * k), 3.0, false)

	# G guard stance: small shield glow on the character (no range indicator)
	if float(p.blocking_t) > 0.0:
		var a2: float = 0.6 + 0.25 * sin(t * 16.0)
		var c = Vector2(px, py - 8.0)
		glow(cv, g, c, 40.0, Color(1.0, 0.85, 0.5, 0.35 * a2))
		var fa: float = p.facing
		cv.draw_arc(c, 22.0, fa - 0.9, fa + 0.9, 20, Color(1.0, 0.95, 0.78, 0.85 * a2), 4.0, false)


# ---------------------------------------------------------------------------
# particles / rings / floating texts
# ---------------------------------------------------------------------------
static func draw_particles(cv: CanvasItem, g, under: bool) -> void:
	# Drawn in passes by primitive type so Godot can batch them: alternating a textured
	# glow and an untextured core per particle costs ~2 draw calls each (very slow on WebGL).
	var cores: Array = []
	var sparks: Array = []
	var shards: Array = []
	# pass 1: soft glows (all the same texture -> one batch)
	for p in g.particles:
		if bool(p.under) != under:
			continue
		var k: float = clampf(float(p.life) / float(p.max_life), 0.0, 1.0)
		var col: Color = p.color
		match p.shape:
			"dust":
				var fade: float = clampf((1.0 - k) * 7.0, 0.0, 1.0) * pow(k, 0.62)
				glow(cv, g, Vector2(p.x, p.y), float(p.size) * 2.65, Color(col.r * 0.6, col.g * 0.56, col.b * 0.5, clampf(float(p.alpha) * fade, 0.0, 1.0)))
			"spark":
				var a: float = pow(k, 0.7) * float(p.alpha)
				glow(cv, g, Vector2(p.x, p.y), max(6.0, float(p.size) * 4.6), Color(col.r, col.g, col.b, a * 0.65))
				sparks.append([p, a])
			"shard":
				shards.append([p, pow(k, 0.8) * float(p.alpha)])
			"ember":
				var tw: float = 0.68 + 0.32 * sin((float(p.max_life) - float(p.life)) * 7.5 + float(p.sway))
				var a3: float = k * tw * float(p.alpha)
				glow(cv, g, Vector2(p.x, p.y), max(8.0, float(p.size) * 7.0), Color(col.r, col.g, col.b, a3 * 0.8))
				cores.append([p, max(0.7, float(p.size) * 0.45), min(1.0, a3 * 0.95)])
			_:
				var a4: float = pow(k, 0.72) * float(p.alpha)
				glow(cv, g, Vector2(p.x, p.y), max(7.0, float(p.size) * 7.0), Color(col.r, col.g, col.b, a4 * 0.85))
				cores.append([p, max(0.7, float(p.size) * 0.52), a4])
	# pass 2: hard cores (one dot texture -> one batch)
	for c in cores:
		var p = c[0]
		var r: float = c[1]
		var col: Color = p.color
		cv.draw_texture_rect(g.dot_tex, Rect2(float(p.x) - r, float(p.y) - r, r * 2.0, r * 2.0), false, Color(col.r, col.g, col.b, c[2]))
	# pass 3: spark streaks
	for sp in sparks:
		var p = sp[0]
		var col: Color = p.color
		var p1 = Vector2(p.x, p.y)
		cv.draw_line(p1, p1 - Vector2(p.vx, p.vy) * 0.036, Color(col.r, col.g, col.b, min(1.0, float(sp[1]) * 0.95)), max(1.0, float(p.size)), false)
	# pass 4: shards
	for sh in shards:
		var p = sh[0]
		var col: Color = p.color
		cv.draw_colored_polygon(Minis.star_pts(p.x, p.y, float(p.size) * 1.8, float(p.size) * 0.9, 4, p.rot), Color(col.r, col.g, col.b, sh[1]))


static func draw_rings(cv: CanvasItem, g) -> void:
	for r in g.rings:
		if float(r.delay) > 0.0:
			continue
		var prog: float = clampf(1.0 - float(r.life) / float(r.max_life), 0.0, 1.0)
		var e: float = smoothstep(0.0, 1.0, prog)
		var rr: float = max(1.0, lerpf(float(r.r0), float(r.r1), e))
		var a: float = pow(clampf(float(r.life) / float(r.max_life), 0.0, 1.0), 0.8)
		var col: Color = r.color
		if float(r.fill) > 0.0:
			cv.draw_circle(Vector2(r.x, r.y), rr, Color(col.r, col.g, col.b, float(r.fill) * a))
		var wd: float = float(r.width) * (0.38 + 0.62 * (1.0 - prog))
		cv.draw_arc(Vector2(r.x, r.y), rr, 0.0, TAU, max(18, int(rr * 1.0)), Color(col.r, col.g, col.b, 0.86 * a), max(0.8, wd), false)


static func draw_texts(cv: CanvasItem, g) -> void:
	for tx in g.texts:
		var k: float = clampf(float(tx.life) / float(tx.max_life), 0.0, 1.0)
		var a: float = k / 0.28 if k < 0.28 else 1.0
		var pop: float = 1.0 + (k - 0.82) * 1.4 if k > 0.82 else 1.0
		var col: Color = tx.color
		var font: Font = g.font_serif if bool(tx.serif) else g.font_bold
		text_c(cv, font, tx.text, Vector2(tx.x, tx.y), float(tx.size) * pop, Color(col.r, col.g, col.b, a), 4, Color(0.02, 0.015, 0.02, 0.9 * a))


# ---------------------------------------------------------------------------
# shurikens / lances / flying shield
# ---------------------------------------------------------------------------
const DISC_WHITE_TEX := preload("res://assets/disc_white.png")
const DISC_GOLD_TEX := preload("res://assets/disc_gold.png")


static func draw_shurikens(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	for pass_i in range(2):
		for sh in g.shurikens:
			if not sh.alive:
				continue
			var golden: bool = sh.golden
			if (pass_i == 0) == golden:
				continue
			var pos = Vector2(sh.x, sh.y)
			var r: float = float(sh.r)
			# discs never expire (they bounce for the whole fight) - only fade in on spawn
			var fade: float = clampf(float(sh.age) / 0.15, 0.0, 1.0)
			# smoky whirlwind disc: pre-baked sprite (tools/build_disc.py), one rotated quad per disc
			var tex: Texture2D = DISC_GOLD_TEX if golden else DISC_WHITE_TEX
			var k_scale: float = r / 45.0
			cv.draw_set_transform(pos, float(sh.rot), Vector2(k_scale, k_scale))
			cv.draw_texture(tex, Vector2(-96.0, -96.0), Color(1, 1, 1, fade))
			cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			if golden:
				glow(cv, g, pos, r * 3.6, Color(1.0, 0.8, 0.36, 0.3 * fade))


static func draw_orbs(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	for o in g.orbs:
		var pos = Vector2(o.x, o.y)
		var age: float = float(o.age)
		var a: float = clampf(age / 0.4, 0.0, 1.0) * clampf((g.ORB_LIFE - age) / 0.8, 0.0, 1.0)
		var blink: float = 1.0 if g.ORB_LIFE - age > 2.5 else 0.55 + 0.45 * sin(t * 14.0)
		glow(cv, g, pos, 86.0, Color(0.35, 0.7, 1.0, 0.5 * a * blink))
		cv.draw_circle(pos, g.ORB_R, Color(0.1, 0.3, 0.6, 0.55 * a))
		for k in range(3):
			var a0 = t * 2.2 + float(k) * TAU / 3.0
			cv.draw_arc(pos, g.ORB_R * 0.8, a0, a0 + 1.6, 14, Color(0.6, 0.88, 1.0, 0.85 * a * blink), 2.6, false)
		cv.draw_arc(pos, g.ORB_R, 0.0, TAU, 36, Color(0.55, 0.85, 1.0, 0.9 * a * blink), 2.0, false)


static func draw_lances(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	for l in g.lances:
		var pos = Vector2(l.x, l.y)
		var dir: Vector2 = l.dir
		var perp = Vector2(-dir.y, dir.x)
		# shadow on the floor
		cv.draw_line(pos + Vector2(4, 10) - dir * 36.0, pos + Vector2(4, 10) + dir * 48.0, Color(0, 0, 0, 0.35), 10.0, false)
		# motion streaks
		cv.draw_line(pos - dir * 44.0, pos - dir * 190.0, Color(0.72, 0.88, 0.92, 0.17), 13.0, false)
		cv.draw_line(pos - dir * 46.0, pos - dir * 136.0, Color(1.0, 0.94, 0.78, 0.42), 4.0, false)
		glow(cv, g, pos, 88.0, Color(1.0, 0.76, 0.42, 0.42))
		cv.draw_set_transform(pos, atan2(dir.y, dir.x), Vector2(1.6, 1.0))  # 槍身約 150（影片實測）
		# shaft
		cv.draw_line(Vector2(-52, 0), Vector2(40, 0), Color(0.04, 0.03, 0.02, 0.94), 6.0, false)
		cv.draw_line(Vector2(-52, 0), Vector2(40, 0), Color("947141"), 4.0, false)
		cv.draw_line(Vector2(-51, -1.0), Vector2(40, -1.0), Color(1.0, 0.88, 0.62, 0.62), 1.2, false)
		for bx in [-34.0, -8.0, 16.0]:
			cv.draw_line(Vector2(bx, -3.4), Vector2(bx, 3.4), Color("ffe7ae"), 2.4, false)
		# red ribbon near butt
		var rw = sin(t * 12.0 + float(l.id)) * 4.0
		cv.draw_line(Vector2(-48, -1.0), Vector2(-84, -11.0 + rw), Color(0.78, 0.24, 0.26, 0.9), 3.0, false)
		cv.draw_line(Vector2(-48, 2.0), Vector2(-80, 12.0 - rw), Color(0.96, 0.78, 0.46, 0.75), 2.0, false)
		# leaf spear head
		var head = PackedVector2Array([Vector2(64, 0), Vector2(40, -9), Vector2(32, 0), Vector2(40, 9)])
		var cols = PackedColorArray([Color("fff9e2"), Color("e8b95a"), Color("b47a2a"), Color("f3d48a")])
		cv.draw_polygon(head, cols)
		head.append(Vector2(64, 0))
		cv.draw_polyline(head, Color(0.24, 0.14, 0.05, 0.95), 1.8, false)
		cv.draw_line(Vector2(36, 0), Vector2(60, 0), Color(0.3, 0.18, 0.07, 0.62), 1.2, false)
		cv.draw_line(Vector2(30, -6), Vector2(30, 6), Color("ffe7ae"), 2.6, false)
		cv.draw_arc(Vector2(64, 0), 13.0, -1.0, 1.0, 8, Color(0.5, 0.92, 0.96, 0.55), 1.6, false)
		cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


static func draw_flying_shield(cv: CanvasItem, g) -> void:
	var s = g.shield
	if s.state != "flying":
		return
	var pos = Vector2(s.x, s.y)
	var vel = Vector2(s.vx, s.vy)
	var u = vel.normalized() if vel.length() > 0.01 else Vector2.RIGHT
	var tail = pos - u * 152.0
	cv.draw_line(pos, tail, Color(1.0, 0.82, 0.42, 0.22), 24.0, false)
	cv.draw_line(pos - u * 10.0, pos - u * 78.0, Color(1.0, 0.96, 0.84, 0.7), 4.0, false)
	glow(cv, g, pos, 118.0, Color(1.0, 0.8, 0.38, 0.62))
	glow(cv, g, pos, 62.0, Color(1.0, 0.94, 0.74, 0.45))
	cv.draw_set_transform(pos, float(s.rot), Vector2.ONE)
	Minis.draw_shield_local(cv, 15.0, 0.65)
	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


# ---------------------------------------------------------------------------
# labels above actors
# ---------------------------------------------------------------------------
static func _hp_segments(cv: CanvasItem, center_x: float, y: float, width: float, height: float, ratio: float, col: Color) -> void:
	# dark backing + border + colored segments (5 marks for player, 2 for boss)
	var r = Rect2(center_x - width * 0.5 - 2.0, y - 2.0, width + 4.0, height + 4.0)
	cv.draw_rect(r, Color(0.02, 0.015, 0.02, 0.82))
	cv.draw_rect(r, Color(0.08, 0.07, 0.06, 0.95), false, 1.2)
	cv.draw_rect(Rect2(center_x - width * 0.5, y, width, height), Color(0.12, 0.09, 0.08, 0.95))
	var segs = 5
	var gap = 1.5
	var seg_w = (width - gap * float(segs - 1)) / float(segs)
	var filled = ratio * float(segs)
	for i in range(segs):
		var amt: float = clampf(filled - float(i), 0.0, 1.0)
		if amt <= 0.0:
			continue
		var sx = center_x - width * 0.5 + float(i) * (seg_w + gap)
		cv.draw_rect(Rect2(sx, y, seg_w * amt, height), col)
		cv.draw_rect(Rect2(sx, y, seg_w * amt, height * 0.42), Color(1, 1, 1, 0.22))


static func draw_guard_ui(cv: CanvasItem, g, gd) -> void:
	var t: float = g.clock
	var state: String = gd.state
	var base = Vector2(gd.x, gd.y)
	# alert bubble
	if state == "windup":
		var epos = base + Vector2(0.0, -54.0 + sin(t * 16.0) * 1.8)
		cv.draw_circle(epos, 12.5, Color(0.07, 0.045, 0.03, 0.94))
		cv.draw_arc(epos, 12.5, 0.0, TAU, 24, Color(1.0, 0.8, 0.5, 0.96), 2.0, false)
		text_c(cv, g.font_bold, "!", epos + Vector2(0, -0.5), 17.0, Color("ffe1a3"))
	elif state == "thrust":
		text_c(cv, g.font_bold, "突刺！", base + Vector2(0, -54.0), 14.0, Color("ffe6b0"), 5, Color(0.03, 0.02, 0.02, 0.92))
	var label = ""
	var col = Color("d8c88e")
	if state == "aim":
		label = "深淵守衛・投槍"
		col = Color("ffb08a")
	elif state == "windup":
		label = "深淵守衛・警覺"
		col = Color("ffc477")
	elif state == "thrust":
		label = "深淵守衛・突刺！"
		col = Color("ffe6b0")
	elif state == "recover":
		label = "深淵守衛・硬直"
		col = Color("ad9e83")
	if label != "":
		text_c(cv, g.font_bold, label, base + Vector2(0, -36.0), 11.5, col, 4, Color(0.03, 0.02, 0.02, 0.9))


static func draw_boss_ui(cv: CanvasItem, g) -> void:
	var b = g.boss
	if b.state == "dying":
		return
	var t: float = g.clock
	var bpos = Vector2(b.x, b.y)
	var col = Color("ffb0a8") if int(b.phase) == 2 else Color("f29aa8")
	text_c(cv, g.font_bold, "Lv.60 深淵守望者 阿爾莫切", bpos + Vector2(0, -146.0), 13.0, col, 5, Color(0.025, 0.015, 0.02, 0.92))
	# overhead health bar (2 segments)
	_hp_segments(cv, bpos.x, bpos.y - 135.0, 94.0, 5.0, float(int(b.hp)) / 2.0, Color("e55a66") if int(b.phase) == 2 else Color("c3415b"))
	if b.state == "stagger":
		# stagger stars circling the crown
		for i in range(5):
			var a = t * 3.4 + float(i) * TAU / 5.0
			var sp = bpos + Vector2(cos(a) * 48.0, -108.0 + sin(a) * 12.0 + sin(t * 5.0 + i) * 2.0)
			var sz = 6.5 + 1.6 * sin(t * 8.0 + float(i) * 1.7)
			cv.draw_colored_polygon(Minis.star_pts(sp.x, sp.y, sz, sz * 0.34, 4, t * 2.1 + i), Color(1.0, 0.9, 0.64, 0.92))


static func draw_player_ui(cv: CanvasItem, g) -> void:
	var p = g.player
	var t: float = g.clock
	var ppos = Vector2(p.x, p.y)
	# Nameplate + marker always kept inside the room so it never hides under HUD bars
	var base_name_y: float = maxf(ppos.y - 44.0, 104.0)
	base_name_y = min(base_name_y, ROOM_Y + ROOM_H - 36.0)
	var name_x: float = clampf(ppos.x, ROOM_X + 92.0, ROOM_X + ROOM_W - 92.0)

	# glowing "YOU" chevron above the name
	var bob = sin(t * 4.0) * 2.0
	var marker_c = Vector2(name_x, base_name_y - 31.0 + bob)
	var tri = PackedVector2Array([marker_c + Vector2(-9, -10), marker_c + Vector2(9, -10), marker_c + Vector2(0, 4)])
	cv.draw_colored_polygon(PackedVector2Array([marker_c + Vector2(-12, -13), marker_c + Vector2(12, -13), marker_c + Vector2(0, 8)]), Color(0.03, 0.02, 0.03, 0.86))
	cv.draw_colored_polygon(tri, Color(1.0, 0.86, 0.46, 0.98))
	# "你" badge
	box_r(cv, Rect2(marker_c.x - 21.0, marker_c.y - 39.0, 42.0, 23.0), Color(0.04, 0.1, 0.12, 0.94), Color(0.55, 0.93, 0.98, 0.95), 2, 11)
	text_c(cv, g.font_bold, "你", Vector2(marker_c.x, marker_c.y - 27.5), 15.0, Color("b8f6ff"))

	# class coloured name + HP bar
	var name_col = Color("ffd08a") if p.stun > 0.0 else Color("8debf5")
	text_c(cv, g.font_bold, "Lv.60 見習討伐者", Vector2(name_x, base_name_y), 13.0, name_col, 5, Color(0.02, 0.015, 0.02, 0.94))
	var ratio: float = float(5 - int(p.marks)) / 5.0
	var bar_col = Color("58e0a6")
	if int(p.marks) >= 4:
		bar_col = Color("ff5c68")
	elif int(p.marks) >= 3:
		bar_col = Color("f5b25c")
	_hp_segments(cv, name_x, base_name_y + 11.0, 86.0, 5.0, ratio, bar_col)

	if p.stun > 0.0:
		text_c(cv, g.font_bold, "暈眩 %.1fs" % float(p.stun), Vector2(name_x, base_name_y - 58.0), 13.0, Color("ffd08a"), 4, Color(0.03, 0.02, 0.02, 0.9))
		# dizzy stars circling the head + stun timer ring on the floor
		var hc = Vector2(float(p.x), float(p.y) - 30.0)
		for k in range(3):
			var sa: float = g.clock * 6.0 + float(k) * TAU / 3.0
			var sp = hc + Vector2(cos(sa) * 14.0, sin(sa) * 5.0)
			cv.draw_colored_polygon(Minis.star_pts(sp.x, sp.y, 5.5, 2.2, 5, sa), Color(1.0, 0.86, 0.4, 0.95))
		var frac: float = clampf(float(p.stun) / maxf(0.01, float(p.stun_max)), 0.0, 1.0)
		cv.draw_arc(Vector2(p.x, p.y + 4.0), 20.0, -PI * 0.5, -PI * 0.5 + TAU * frac, 32, Color(1.0, 0.75, 0.4, 0.9), 3.0, false)


# ---------------------------------------------------------------------------
# world prompts (Q / G / stagger / pickup)
# ---------------------------------------------------------------------------
static func key_prompt(cv: CanvasItem, g, text: String, pos: Vector2, opts: Dictionary = {}) -> void:
	var tone: Dictionary = PROMPT_TONES.get(String(opts.get("tone", "gold")), PROMPT_TONES["gold"])
	var alpha: float = clampf(float(opts.get("alpha", 1.0)), 0.0, 1.0)
	if alpha <= 0.01:
		return
	var key: String = String(opts.get("key", ""))
	var small: bool = bool(opts.get("small", false))
	var fs = 11 if small else 12
	var h = 24.0 if small else 29.0
	var pad_x = 9.0 if small else 11.0
	var key_w = 0.0
	if key != "":
		key_w = maxf(20.0, g.font_mono.get_string_size(key, HORIZONTAL_ALIGNMENT_LEFT, -1, 10 if small else 11).x + 12.0)
	var tw: float = g.font_bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var gap = 7.0 if key != "" else 0.0
	var w = pad_x * 2.0 + key_w + gap + tw
	var bx: float = clampf(pos.x - w * 0.5, 8.0, W - w - 8.0)
	var by: float = pos.y - h * 0.5
	# pointer
	if bool(opts.get("pointer", true)):
		var pc = Color(tone.bg.r, tone.bg.g, tone.bg.b, alpha)
		cv.draw_colored_polygon(PackedVector2Array([Vector2(pos.x - 6.0, by + h - 1.0), Vector2(pos.x, by + h + 7.0), Vector2(pos.x + 6.0, by + h - 1.0)]), pc)
		cv.draw_polyline(PackedVector2Array([Vector2(pos.x - 6.0, by + h - 0.5), Vector2(pos.x, by + h + 7.0), Vector2(pos.x + 6.0, by + h - 0.5)]), Color(tone.border.r, tone.border.g, tone.border.b, alpha), 1.3, false)
	box_r(cv, Rect2(bx, by, w, h), Color(tone.bg.r, tone.bg.g, tone.bg.b, tone.bg.a * alpha), Color(tone.border.r, tone.border.g, tone.border.b, tone.border.a * alpha), 1, 5)
	# subtle top highlight
	cv.draw_rect(Rect2(bx + 2.0, by + 2.0, w - 4.0, h * 0.38), Color(1, 1, 1, 0.045 * alpha))
	var tx = bx + pad_x
	if key != "":
		var kh = 17.0 if small else 20.0
		var ky = by + (h - kh) * 0.5
		box_r(cv, Rect2(tx, ky, key_w, kh), Color(0.01, 0.01, 0.01, 0.62 * alpha), Color(tone.keyborder.r, tone.keyborder.g, tone.keyborder.b, tone.keyborder.a * alpha), 1, 3)
		text_c(cv, g.font_mono, key, Vector2(tx + key_w * 0.5, ky + kh * 0.5 - 0.5), 10.5 if small else 11.5, Color(tone.key.r, tone.key.g, tone.key.b, alpha))
		tx += key_w + gap
	var asc: float = g.font_bold.get_ascent(fs)
	var desc: float = g.font_bold.get_descent(fs)
	cv.draw_string(g.font_bold, Vector2(tx, by + h * 0.5 + (asc - desc) * 0.5 + 0.5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color(tone.text.r, tone.text.g, tone.text.b, alpha))


static func draw_world_prompts(cv: CanvasItem, g) -> void:
	if g.state != "playing":
		return
	var t: float = g.clock
	var p = g.player
	var s = g.shield
	var gsh: Dictionary = g._find_gold_shuriken()

	if not p.dead and p.stun <= 0.0:
		var base_y: float = maxf(float(p.y) - 112.0, 132.0)
		var base_x: float = clampf(p.x, 250.0, W - 250.0)
		if p.charging:
			pass   # the cast bar at the bottom of the screen shows the charge, like the original
		elif s.state == "carried":
			var a: float = 0.78 + 0.22 * sin(t * 5.0)
			key_prompt(cv, g, "按住 Q 集氣 0.5 秒", Vector2(base_x, base_y), {"key": "Q", "tone": "gold", "alpha": a})
		elif float(p.blocking_t) > 0.0:
			key_prompt(cv, g, "格擋中…", Vector2(base_x, base_y), {"tone": "gold", "alpha": 0.95})

	# pickup prompt
	if s.state == "ground":
		var sd: float = Vector2(p.x, p.y).distance_to(Vector2(s.x, s.y))
		if sd < 210.0 and p.stun <= 0.0:
			var a3: float = 0.74 + 0.24 * sin(t * 5.0)
			key_prompt(cv, g, "G 撿起", Vector2(s.x, s.y - 82.0), {"tone": "gold", "alpha": a3, "small": true})

	# boss stagger window
	if g.boss.state == "stagger":
		key_prompt(cv, g, "原地失衡 %.1fs — G 撿回盾牌再射" % float(g.boss.state_t), Vector2(g.boss.x, g.boss.y - 182.0), {"tone": "teal", "small": true, "pointer": false, "alpha": 0.95})


# ---------------------------------------------------------------------------
# aim line while charging Q
# ---------------------------------------------------------------------------
static func draw_aim_line(cv: CanvasItem, g) -> void:
	# Original indicator: four large grey-white chevrons in front of the character,
	# pointing the throw direction (measured ~30-320 units from the character).
	var p = g.player
	var s = g.shield
	if g.state != "playing" or not p.charging or s.state != "carried" or p.dead:
		return
	var origin = Vector2(p.x, p.y)
	var ang: float = g.get_aim_angle()
	var u = Vector2(cos(ang), sin(ang))
	var v = Vector2(-u.y, u.x)
	var full: bool = float(p.charge) >= CHARGE_TIME
	var fade: float = clampf(float(p.charge) / 0.08, 0.0, 1.0)
	for k in range(AIM_CHEVRONS):
		var a: float = AIM_START + float(k) * AIM_SPACING
		var tip = origin + u * (a + AIM_DEPTH)
		var tip2 = origin + u * (a + AIM_DEPTH + AIM_THICK)
		var alpha: float = (0.62 + 0.06 * float(k)) * fade * (1.0 if full else 0.92)
		var front = Color(0.95, 0.96, 0.97, alpha)
		var rear = Color(0.72, 0.74, 0.77, alpha * 0.9)
		for side in [1.0, -1.0]:
			var back = origin + u * a + v * (AIM_HALF_H * side)
			var back2 = origin + u * (a + AIM_THICK) + v * (AIM_HALF_H * side)
			# shade across the stroke: rear edge greyer, leading edge brighter
			cv.draw_polygon(PackedVector2Array([back, tip, tip2, back2]), PackedColorArray([rear, rear, front, front]))
			cv.draw_line(back2, tip2, Color(1, 1, 1, alpha * 0.5), 1.2, false)


# ---------------------------------------------------------------------------
# cursor + full-screen flashes (drawn by the UI canvas layer)
# ---------------------------------------------------------------------------
static func draw_cursor(cv: CanvasItem, g) -> void:
	var t: float = g.clock
	var pos: Vector2 = g.mouse_pos
	var charging: bool = g.player.charging
	cv.draw_circle(pos, 19.0 if charging else 14.0, Color(0.02, 0.015, 0.02, 0.42))
	if charging:
		cv.draw_arc(pos, 13.0, t * 0.8, t * 0.8 + TAU, 28, Color(1.0, 0.9, 0.62, 0.95), 2.2, false)
		for k in range(4):
			var a0 = t * 0.8 + float(k) * PI * 0.5 + 0.25
			cv.draw_arc(pos, 18.0, a0, a0 + 0.35, 5, Color(1.0, 0.9, 0.62, 0.9), 2.2, false)
		for k in range(4):
			var a = float(k) * PI * 0.5
			var dir = Vector2(cos(a), sin(a))
			cv.draw_line(pos + dir * 10.0, pos + dir * 21.0, Color(1.0, 0.92, 0.68, 0.94), 2.0, false)
		cv.draw_circle(pos, 2.4, Color(1.0, 0.97, 0.86, 0.98))
	else:
		cv.draw_arc(pos, 8.0, 0.0, TAU, 22, Color(0.98, 0.9, 0.72, 0.9), 1.6, false)
		for k in range(4):
			var dir = Vector2(cos(float(k) * PI * 0.5), sin(float(k) * PI * 0.5))
			cv.draw_line(pos + dir * 7.0, pos + dir * 13.0, Color(0.98, 0.9, 0.72, 0.9), 1.6, false)
		cv.draw_circle(pos, 1.8, Color(1.0, 0.98, 0.92, 0.95))


static func draw_screen_fx(cv: CanvasItem, g) -> void:
	# mark danger edge pulse
	if g.state == "playing" and int(g.player.marks) >= 4 and not g.player.dead:
		var t: float = g.clock
		var a: float = 0.06 + 0.04 * sin(t * 5.2)
		cv.draw_rect(Rect2(0, 0, W, 70), Color(0.62, 0.06, 0.1, a))
		cv.draw_rect(Rect2(0, H - 70, W, 70), Color(0.62, 0.06, 0.1, a))
		cv.draw_rect(Rect2(0, 0, 60, H), Color(0.62, 0.06, 0.1, a))
		cv.draw_rect(Rect2(W - 60, 0, 60, H), Color(0.62, 0.06, 0.1, a))
	if float(g.flash_red) > 0.003:
		cv.draw_rect(Rect2(0, 0, W, H), Color(0.6, 0.08, 0.13, minf(0.58, float(g.flash_red) * 1.15)))
	if float(g.flash_gold) > 0.003:
		cv.draw_rect(Rect2(0, 0, W, H), Color(1.0, 0.82, 0.48, minf(0.5, float(g.flash_gold) * 0.8)))
	if float(g.flash_white) > 0.003:
		cv.draw_rect(Rect2(0, 0, W, H), Color(1.0, 0.97, 0.9, minf(0.75, float(g.flash_white) * 0.85)))
