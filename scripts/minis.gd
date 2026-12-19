extends RefCounted
## 3/4 top-down Lost Ark style miniatures: upright full-body figures with feet on the floor.
## All draw calls target the CanvasItem passed from game.gd's _draw(). Everything is procedural.

const TAU := 6.283185307179586

# ---------------------------------------------------------------------------
# low-level shape helpers
# ---------------------------------------------------------------------------
# 角色比例：依影片實測，角色約 30–35 單位高（場地 1040×640）
const CS := 0.5
const GS := 0.52

static func ep(cx: float, cy: float, rx: float, ry: float, rot: float = 0.0, n: int = 24) -> PackedVector2Array:
	var pts = PackedVector2Array()
	var cr = cos(rot)
	var sr = sin(rot)
	for i in n:
		var a = TAU * float(i) / float(n)
		var x = cos(a) * rx
		var y = sin(a) * ry
		pts.append(Vector2(cx + x * cr - y * sr, cy + x * sr + y * cr))
	return pts


static func ell(cv: CanvasItem, cx: float, cy: float, rx: float, ry: float, col: Color, rot: float = 0.0, n: int = 24) -> void:
	cv.draw_colored_polygon(ep(cx, cy, rx, ry, rot, n), col)


static func pv(arr: Array) -> PackedVector2Array:
	var pts = PackedVector2Array()
	for p in arr:
		pts.append(Vector2(p[0], p[1]))
	return pts


static func col(cv: CanvasItem, pts: Array, colr: Color) -> void:
	cv.draw_colored_polygon(pv(pts), colr)


static func gp(cv: CanvasItem, pts: Array, top: Color, bottom: Color) -> void:
	# vertical gradient polygon (vertex colours interpolated by Y)
	var arr = pv(pts)
	var n = arr.size()
	var miny = 1e9
	var maxy = -1e9
	for p in arr:
		miny = min(miny, p.y)
		maxy = max(maxy, p.y)
	var span = max(0.001, maxy - miny)
	var cols = PackedColorArray()
	for p in arr:
		cols.append(top.lerp(bottom, clamp((p.y - miny) / span, 0.0, 1.0)))
	cv.draw_polygon(arr, cols)


static func ln(cv: CanvasItem, ax: float, ay: float, bx: float, by: float, colr: Color, w: float = 1.4) -> void:
	cv.draw_line(Vector2(ax, ay), Vector2(bx, by), colr, w, false)


static func pl(cv: CanvasItem, pts: Array, colr: Color, w: float = 1.3, closed: bool = true) -> void:
	var arr = pv(pts)
	if closed:
		arr.append(arr[0])
	cv.draw_polyline(arr, colr, w, false)


static func diam(cv: CanvasItem, cx: float, cy: float, rx: float, ry: float, colr: Color) -> void:
	col(cv, [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]], colr)


static func star_pts(cx: float, cy: float, outer: float, inner: float, points: int = 4, rot: float = 0.0) -> PackedVector2Array:
	var arr = PackedVector2Array()
	for i in points * 2:
		var a = rot + PI * float(i) / float(points)
		var r = outer if i % 2 == 0 else inner
		arr.append(Vector2(cx + cos(a) * r, cy + sin(a) * r))
	return arr


# ---------------------------------------------------------------------------
# Shield icon (drawn at local origin, caller sets transform)
# ---------------------------------------------------------------------------
static func draw_shield_local(cv: CanvasItem, s: float, glow_amt: float = 0.0) -> void:
	# outer dark rim
	var outer = [[0.0, -1.05 * s], [0.86 * s, -0.72 * s], [0.9 * s, 0.02 * s], [0.64 * s, 0.68 * s], [0.0, 1.12 * s],
		[-0.64 * s, 0.68 * s], [-0.9 * s, 0.02 * s], [-0.86 * s, -0.72 * s]]
	col(cv, outer, Color("1c1008"))
	var body = [[0.0, -0.95 * s], [0.77 * s, -0.64 * s], [0.8 * s, 0.02 * s], [0.56 * s, 0.6 * s], [0.0, 1.0 * s],
		[-0.56 * s, 0.6 * s], [-0.8 * s, 0.02 * s], [-0.77 * s, -0.64 * s]]
	gp(cv, body, Color("ffeab4").lerp(Color.WHITE, glow_amt * 0.4), Color("9f641c"))
	# inner dark panel
	var inner = [[0.0, -0.64 * s], [0.52 * s, -0.43 * s], [0.54 * s, 0.0], [0.37 * s, 0.4 * s], [0.0, 0.68 * s],
		[-0.37 * s, 0.4 * s], [-0.54 * s, 0.0], [-0.52 * s, -0.43 * s]]
	col(cv, inner, Color("3b2510"))
	pl(cv, inner, Color(1, 0.92, 0.72, 0.7), max(1.0, s * 0.06))
	# wing lugs
	for sgn in [-1.0, 1.0]:
		col(cv, [[sgn * 0.68 * s, -0.6 * s], [sgn * 1.23 * s, -0.82 * s], [sgn * 1.04 * s, -0.3 * s], [sgn * 0.86 * s, -0.42 * s]], Color("d9a544"))
		pl(cv, [[sgn * 0.68 * s, -0.6 * s], [sgn * 1.23 * s, -0.82 * s], [sgn * 1.04 * s, -0.3 * s]], Color(1, 0.94, 0.75, 0.75), max(0.9, s * 0.05))
	# top crest
	diam(cv, 0.0, -1.06 * s, 0.16 * s, 0.26 * s, Color("ffe7a8"))
	pl(cv, [[0.0, -1.32 * s], [0.16 * s, -1.06 * s], [0.0, -0.8 * s], [-0.16 * s, -1.06 * s]], Color("6c4616"), max(0.9, s * 0.06))
	# central gem
	diam(cv, 0.0, 0.02 * s, 0.23 * s, 0.3 * s, Color("ffe08a"))
	diam(cv, 0.0, 0.02 * s, 0.11 * s, 0.15 * s, Color("7c4a13"))
	# highlight
	pl(cv, [[-0.55 * s, -0.56 * s], [-0.2 * s, -0.76 * s], [0.0, -0.8 * s]], Color(1, 1, 0.92, 0.72), max(1.0, s * 0.08), false)


# ---------------------------------------------------------------------------
# Shuriken icon (local origin)
# ---------------------------------------------------------------------------
static func draw_shuriken_local(cv: CanvasItem, r: float, golden: bool) -> void:
	var pts = PackedVector2Array()
	for k in 4:
		var a = k * PI * 0.5
		var v0 = Vector2(cos(a - PI / 4.0), sin(a - PI / 4.0)) * r * 0.33
		if k == 0:
			pts.append(v0)
		# curved blade via sampled quadratic curves approximated with points
		var c1 = Vector2(cos(a - 0.36), sin(a - 0.36)) * r * 0.93
		var tip = Vector2(cos(a), sin(a)) * r
		var c2 = Vector2(cos(a + 0.36), sin(a + 0.36)) * r * 0.93
		var v1 = Vector2(cos(a + PI / 4.0), sin(a + PI / 4.0)) * r * 0.33
		for s in range(1, 5):
			var tt = float(s) / 4.0
			pts.append(v0.lerp(c1, tt).lerp(c1.lerp(tip, tt), tt))
		for s in range(1, 5):
			var tt2 = float(s) / 4.0
			pts.append(tip.lerp(c2, tt2).lerp(c2.lerp(v1, tt2), tt2))
	var cols = PackedColorArray()
	for p in pts:
		var kk = clamp(0.5 + (p.x + p.y) / (4.0 * r), 0.0, 1.0)
		if golden:
			cols.append(Color("fffbe4").lerp(Color("b87012"), kk))
		else:
			cols.append(Color("ffffff").lerp(Color("61728d"), kk))
	cv.draw_polygon(pts, cols)
	var edge = PackedVector2Array(pts)
	edge.append(pts[0])
	cv.draw_polyline(edge, Color("6d3f06") if golden else Color("232f43"), max(1.0, r * 0.08), false)
	# blade ridges
	for k in 4:
		var a = k * PI * 0.5
		cv.draw_line(Vector2(cos(a - 0.18), sin(a - 0.18)) * r * 0.36, Vector2(cos(a), sin(a)) * r * 0.86, Color(1, 1, 1, 0.55), max(0.8, r * 0.05), false)
	cv.draw_circle(Vector2.ZERO, r * 0.3, Color("5a3406") if golden else Color("17202f"))
	cv.draw_arc(Vector2.ZERO, r * 0.3, 0, TAU, 20, Color("ffe9a0") if golden else Color("d9e4ef"), max(1.0, r * 0.09), false)
	cv.draw_circle(Vector2.ZERO, r * 0.11, Color("fff6ce") if golden else Color("bccadc"))


# ===========================================================================
# PLAYER — silver-blue knight with teal cloak, drawn upright in 3/4 view
# ===========================================================================
static func draw_player(cv: CanvasItem, g) -> void:
	var p = g.player
	if p.dead:
		return
	var t: float = g.clock
	var px: float = p.x
	var py: float = p.y

	# ground shadow
	ell(cv, px + 1.0, py + 6.0, 12.0, 5.0, Color(0, 0, 0, 0.58))
	ell(cv, px + 1.0, py + 5.5, 18.0, 7.5, Color(0, 0, 0, 0.26))

	# teal selection ring (flattened on the floor)
	var ring_pulse = 0.55 + 0.2 * sin(t * 3.2)
	cv.draw_set_transform(Vector2(px, py + 6.0), 0.0, Vector2(0.62, 0.26))
	cv.draw_arc(Vector2.ZERO, 31.0, 0.0, TAU, 44, Color(0.42, 0.92, 0.97, ring_pulse), 2.4, false)
	cv.draw_arc(Vector2.ZERO, 37.0, 0.0, TAU, 44, Color(0.42, 0.92, 0.97, 0.24), 1.5, false)
	# facing wedge on the ring
	var fa: float = p.facing
	var b0 = Vector2(cos(fa), sin(fa)) * 38.0
	var tg = Vector2(-sin(fa), cos(fa)) * 4.6
	cv.draw_colored_polygon(PackedVector2Array([b0 + Vector2(cos(fa), sin(fa)) * 8.0, b0 + tg, b0 - tg]), Color(0.68, 0.98, 1.0, 0.95))
	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	# hit blink: skip body only during a fraction of pulses, keep ring/nameplate
	if p.invuln > 0.0 and g.state == "playing" and fmod(t, 0.12) < 0.045:
		return

	var anchor = Vector2(px, py + 15.0 * CS)
	var rot = 0.0
	var lift = 0.0
	if p.stun > 0.0:
		var kp = 1.0
		if p.knock_dur > 0.0:
			kp = clamp(p.knock_t / p.knock_dur, 0.0, 1.0)
		if kp < 1.0:
			rot = TAU * smoothstep(0.0, 1.0, kp)
			lift = -18.0 * sin(kp * PI)
		else:
			rot = 0.38 + sin(t * 27.0) * 0.035
	elif p.dash_t > 0.0:
		rot = 0.17
	var flip = -1.0 if cos(p.facing) < -0.08 else 1.0
	var bob = sin(t * 2.2) * 0.8
	if p.is_moving and not p.charging:
		bob = sin(p.walk_phase) * 1.15
	var step = 0.0
	if p.is_moving and not p.charging and p.stun <= 0.0:
		step = sin(p.walk_phase)
	if p.charging:
		bob = sin(t * 30.0) * 0.45
	anchor.y += lift + bob
	cv.draw_set_transform(anchor, rot, Vector2(flip * CS, CS))

	# ---- long cloak behind ----
	var sw = sin(t * 3.3) * 1.5 + step * 2.2
	var cloak = [
		[-11.0, -43.0], [-19.0, -34.0], [-24.0 - sw * 0.5, -20.0], [-26.0 + sw, -5.0], [-16.0, -10.0], [-8.0 + sw * 0.6, -1.5],
		[-1.0, -8.0], [8.0 - sw * 0.5, -2.0], [15.0, -10.0], [25.0 + sw * 0.4, -5.0], [20.0, -24.0], [14.0, -38.0], [11.0, -43.0]
	]
	gp(cv, cloak, Color("1f586a"), Color("081c28"))
	pl(cv, cloak, Color(0.04, 0.1, 0.14, 0.85), 1.4)
	# cloak inner fold highlights + gold filigree
	ln(cv, -8.0, -39.0, -15.0 + sw * 0.5, -9.0, Color(0.34, 0.7, 0.78, 0.45), 1.2)
	ln(cv, 9.0, -39.0, 15.0 - sw * 0.4, -10.0, Color(0.34, 0.7, 0.78, 0.4), 1.2)
	ln(cv, -19.5, -21.0, -16.0 + sw, -8.0, Color(0.86, 0.7, 0.4, 0.55), 1.4)
	ln(cv, 20.0, -23.0, 16.0 - sw * 0.4, -9.0, Color(0.86, 0.7, 0.4, 0.55), 1.4)

	# ---- long sword in right hand (drawn behind torso) ----
	var sword_ang = -0.38 if not p.charging else -0.58
	var hx = 14.0
	var hy = -27.0
	var tipx: float = hx + 15.0 * cos(sword_ang)
	var tipy: float = hy + 30.0 * sin(sword_ang)
	# glow edge
	ln(cv, hx, hy, tipx, tipy, Color(0.4, 0.88, 0.96, 0.35), 6.0)
	ln(cv, hx, hy, tipx, tipy, Color(0.1, 0.2, 0.26, 0.95), 4.4)
	ln(cv, hx, hy, tipx, tipy, Color("eaf9ff"), 2.6)
	ln(cv, hx - 0.2, hy, tipx - 0.5, tipy, Color("8fd3e2"), 1.0)
	# crossguard
	var gx = Vector2(cos(sword_ang + PI * 0.5), sin(sword_ang + PI * 0.5)) * 5.2
	ln(cv, hx - gx.x, hy - gx.y, hx + gx.x, hy + gx.y, Color("6b4314"), 4.0)
	ln(cv, hx - gx.x, hy - gx.y, hx + gx.x, hy + gx.y, Color("f6d489"), 2.2)

	# ---- legs / greaves ----
	for side in [-1.0, 1.0]:
		var st = step * 2.4 * side
		var top_in = side * 1.6
		var top_out = side * 8.2
		var bot_in = side * 2.0 + st * 0.2
		var bot_out = side * 8.6 + st
		var leg = [[top_in, -25.0], [top_out, -25.0], [bot_out, -7.0], [bot_in, -7.0]]
		gp(cv, leg, Color("bfd6e3"), Color("3a5568"))
		pl(cv, leg, Color(0.06, 0.12, 0.17, 0.9), 1.2)
		# knee plate
		ell(cv, side * 5.0 + st * 0.3, -15.5, 3.6, 3.0, Color("e8f6fb"))
		ell(cv, side * 5.0 + st * 0.3, -15.2, 2.2, 1.7, Color("7ea3b7"))
		# boot
		var boot = [[bot_in - side * 0.6, -7.5], [bot_out + side * 0.6, -7.5], [bot_out + side * 2.2, 0.0], [bot_in - side * 1.6, 0.0]]
		gp(cv, boot, Color("263b49"), Color("0f1c25"))
		pl(cv, boot, Color(0.03, 0.06, 0.08, 0.95), 1.2)
		ln(cv, bot_in, -4.0, bot_out, -4.0, Color(0.85, 0.72, 0.46, 0.8), 1.1)

	# ---- tassets (armoured skirt plates) ----
	for side in [-1.0, 1.0]:
		var tas = [[side * 2.0, -26.0], [side * 11.5, -26.0], [side * 15.0, -14.5], [side * 6.0, -17.5]]
		gp(cv, tas, Color("5f8197"), Color("243b4c"))
		pl(cv, tas, Color(0.05, 0.1, 0.14, 0.9), 1.2)
		ln(cv, side * 6.5, -25.0, side * 11.0, -15.5, Color(0.93, 0.78, 0.48, 0.75), 1.1)

	# ---- cuirass ----
	var torso = [[-12.5, -43.0], [12.5, -43.0], [9.2, -25.0], [-9.2, -25.0]]
	gp(cv, torso, Color("e1f1f8"), Color("3d596c"))
	# lighter left plate
	col(cv, [[-12.2, -42.6], [-2.5, -42.6], [-2.2, -29.0], [-8.8, -27.5]], Color(1, 1, 1, 0.3))
	# darker right flank
	col(cv, [[6.0, -42.0], [12.0, -42.0], [8.8, -26.0], [5.4, -27.5]], Color(0.08, 0.16, 0.23, 0.35))
	pl(cv, torso, Color(0.05, 0.11, 0.16, 0.92), 1.4)
	# gold collar V & chest seams
	ln(cv, -10.5, -41.5, 0.0, -34.5, Color("f1cd81"), 2.0)
	ln(cv, 10.5, -41.5, 0.0, -34.5, Color("f1cd81"), 2.0)
	ln(cv, -7.0, -28.0, -2.0, -30.0, Color(0.16, 0.28, 0.36, 0.7), 1.0)
	ln(cv, 7.0, -28.0, 2.0, -30.0, Color(0.16, 0.28, 0.36, 0.7), 1.0)
	# cyan chest gem
	diam(cv, 0.0, -34.5, 3.6, 4.8, Color("5f3a12"))
	diam(cv, 0.0, -34.5, 2.6, 3.7, Color("b9f4ff"))
	diam(cv, -0.5, -35.2, 1.0, 1.5, Color(1, 1, 1, 0.95))
	# belt
	col(cv, [[-9.6, -27.2], [9.6, -27.2], [9.0, -23.8], [-9.0, -23.8]], Color("1d303d"))
	ln(cv, -9.4, -27.0, 9.4, -27.0, Color(0.9, 0.76, 0.48, 0.8), 1.0)
	diam(cv, 0.0, -25.5, 2.5, 3.0, Color("edc272"))

	# ---- arms ----
	# left arm
	var l_hand = Vector2(-16.5, -27.0)
	var l_arm = [[-15.0, -41.0], [-18.5, -38.5], [-18.5, -28.5], [-14.8, -28.0], [-13.5, -37.0]]
	gp(cv, l_arm, Color("a9c6d8"), Color("345065"))
	pl(cv, l_arm, Color(0.05, 0.1, 0.15, 0.9), 1.1)
	ell(cv, l_hand.x, l_hand.y + 1.0, 3.2, 3.4, Color("d3e7f2"))
	# right arm + gauntlet
	var r_arm = [[15.0, -41.0], [18.6, -39.0], [19.0, -29.0], [15.6, -28.0], [14.0, -37.0]]
	gp(cv, r_arm, Color("c2dbe8"), Color("3f5d71"))
	pl(cv, r_arm, Color(0.05, 0.1, 0.15, 0.9), 1.1)
	ell(cv, 16.6, -28.0, 3.4, 3.4, Color("e0eff7"))
	ln(cv, 14.8, -29.2, 18.4, -29.2, Color(0.92, 0.76, 0.46, 0.85), 1.2)

	# ---- pauldrons ----
	for side in [-1.0, 1.0]:
		ell(cv, side * 14.2, -40.8, 8.0, 6.8, Color("213847"), -0.25 * side)
		ell(cv, side * 14.2, -41.6, 6.8, 5.6, Color("8fb2c7"), -0.25 * side)
		ell(cv, side * 13.0 - 1.5 * side * 0.0, -43.2, 4.4, 2.8, Color("e8f7fd"), -0.3 * side)
		cv.draw_arc(Vector2(side * 14.2, -40.6), 6.8, (0.1 if side > 0 else PI - 0.9), (0.9 if side > 0 else PI - 0.1), 10, Color(0.92, 0.76, 0.46, 0.9), 1.3, false)

	# ---- carried shield (in left hand) ----
	if g.shield.state == "carried":
		var s_off = Vector2(-18.0, -31.0)
		if p.charging:
			s_off = Vector2(-13.0, -36.0)
		cv.draw_set_transform(anchor + Vector2(s_off.x * flip, s_off.y) * CS, rot - 0.22 * flip, Vector2(flip * 0.62, 0.62) * CS)
		draw_shield_local(cv, 16.0, 0.7 if p.charging else 0.25)
		cv.draw_set_transform(anchor, rot, Vector2(flip * CS, CS))

	# ---- head (3/4 view, facing local +x) ----
	# long silver side-lock flowing behind
	var hair_sw = sin(t * 2.8 + 0.7) * 1.0
	ell(cv, -5.0, -51.0, 8.8, 8.6, Color("c8d7e0"))
	col(cv, [[-9.0, -51.0], [-12.5 + hair_sw * 0.4, -42.0], [-8.0 + hair_sw, -34.5], [-4.0, -42.0], [-3.0, -49.0]], Color("d8e5ed"))
	pl(cv, [[-9.0, -51.0], [-12.5 + hair_sw * 0.4, -42.0], [-8.0 + hair_sw, -34.5], [-4.0, -42.0]], Color(0.25, 0.34, 0.42, 0.8), 1.0, false)
	# neck
	col(cv, [[-2.0, -43.5], [5.0, -43.5], [4.0, -39.0], [-2.5, -39.0]], Color("c19f87"))
	# face
	ell(cv, 2.2, -46.3, 6.2, 7.4, Color("ecd2bc"))
	ell(cv, 3.2, -43.8, 4.4, 3.2, Color("cba88f"))
	# silver-white top hair / swept bangs
	var hair = [[-4.5, -52.0], [2.0, -54.0], [7.5, -52.0], [8.8, -48.0], [5.2, -50.5], [1.0, -49.0], [-1.5, -46.0], [-7.5, -48.0], [-8.0, -52.0]]
	gp(cv, hair, Color("ffffff"), Color("aebfcb"))
	pl(cv, hair, Color(0.2, 0.28, 0.35, 0.8), 1.0)
	ln(cv, 1.0, -52.5, 6.2, -50.0, Color(1, 1, 1, 0.8), 1.0)
	# circlet
	ln(cv, -5.4, -49.2, 7.8, -49.5, Color("754c16"), 2.6)
	ln(cv, -5.2, -49.5, 7.6, -49.8, Color("f5d48c"), 1.4)
	diam(cv, 3.3, -49.9, 1.5, 1.9, Color("9df2ff"))
	# eye + brow
	ell(cv, 5.1, -46.3, 1.45, 0.95, Color("7fe9f7"))
	ln(cv, 3.2, -48.0, 6.6, -48.2, Color("6c7f8c"), 1.1)

	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	# stun stars orbiting above the head
	if p.stun > 0.0:
		for i in 3:
			var a = t * 4.8 + i * TAU / 3.0
			var sp = Vector2(px + cos(a) * 24.0, py - 58.0 + sin(a) * 7.0)
			var sp_pts = star_pts(sp.x, sp.y, 5.8, 2.0, 4, t * 2.6 + float(i))
			cv.draw_colored_polygon(sp_pts, Color(1.0, 0.89, 0.6, 0.9))


# ===========================================================================
# GUARD — bronze Abyss sentinel, upright 3/4, spear drawn along lane angle
# ===========================================================================
static func draw_guard(cv: CanvasItem, g, gd, t: float) -> void:
	var state: String = gd.state
	var wind = 0.0
	if state == "windup":
		wind = 1.0 - clamp(gd.state_t / gd.state_max, 0.0, 1.0)
	var thrust_p = 0.0
	if state == "thrust":
		thrust_p = clamp(gd.state_t / 0.2, 0.0, 1.0)

	var px: float = gd.x + (sin(t * 34.0) * 0.8 * wind if state == "windup" else 0.0)
	var py: float = gd.y
	var flip = 1.0 if gd.ix >= 0.0 else -1.0

	# floor shadow
	ell(cv, gd.x + 1.0, py + 6.0, 11.0, 4.5, Color(0, 0, 0, 0.56))
	ell(cv, gd.x + 1.0, py + 5.5, 15.0, 6.0, Color(0, 0, 0, 0.24))
	# alert glow ring at feet
	if state == "windup" or state == "thrust":
		var al = 0.55 + 0.3 * sin(t * 18.0)
		cv.draw_set_transform(Vector2(gd.x, py + 6.0), 0.0, Vector2(0.55, 0.23))
		cv.draw_arc(Vector2.ZERO, 26.0, 0.0, TAU, 32, Color(1.0, 0.68, 0.32, al if state == "windup" else 0.8), 2.2, false)
		cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	var anchor = Vector2(px, py + 14.0 * GS)
	var rot = 0.0
	if state == "thrust":
		rot = 0.07 * flip
	elif state == "recover":
		rot = -0.05 * flip
	anchor.x += (4.0 * flip if state == "thrust" else 0.0)
	cv.draw_set_transform(anchor, rot, Vector2(flip * GS, GS))

	var dk = Color("120d0b")
	var bronze_top = Color("c59a5a")
	var bronze_bot = Color("3e2b17")
	var alert_mix = wind * 0.5 + (0.5 if state == "thrust" else 0.0)

	# dark tattered cape
	var cw = sin(t * 2.4 + gd.i * 1.3) * 1.3
	var cape = [[-10.0, -42.0], [-18.0, -30.0], [-22.0 + cw, -8.0], [-12.0, -13.0], [-5.0 + cw * 0.6, -4.0], [1.0, -10.0],
		[9.0 - cw * 0.5, -5.0], [15.0, -13.0], [22.0 + cw * 0.4, -8.0], [18.0, -28.0], [11.0, -40.0]]
	gp(cv, cape, Color("4a1d1d"), Color("140a0c"))
	pl(cv, cape, Color(0.05, 0.03, 0.03, 0.9), 1.3)

	# legs
	for side in [-1.0, 1.0]:
		var leg = [[side * 1.8, -25.0], [side * 8.8, -25.0], [side * 8.8, -6.0], [side * 2.2, -6.0]]
		gp(cv, leg, Color("7e5f38").lerp(Color("d4a45e"), alert_mix * 0.45), Color("22160c"))
		pl(cv, leg, dk, 1.2)
		ell(cv, side * 5.4, -14.5, 4.0, 3.3, bronze_top.lerp(Color("ffe1a0"), alert_mix * 0.5))
		var boot = [[side * 1.6, -7.0], [side * 9.6, -7.0], [side * 11.0, 0.0], [side * 1.0, 0.0]]
		gp(cv, boot, Color("4a3622"), Color("150e09"))
		pl(cv, boot, dk, 1.2)

	# faulds / tasset plates
	for side in [-1.0, 1.0]:
		var tas = [[side * 2.5, -27.0], [side * 12.5, -27.0], [side * 15.5, -15.0], [side * 5.5, -18.0]]
		gp(cv, tas, Color("8e6a3e").lerp(Color("e0b46a"), alert_mix * 0.35), Color("2a1c0f"))
		pl(cv, tas, dk, 1.2)
		ln(cv, side * 7.0, -25.5, side * 11.0, -16.5, Color(0.92, 0.75, 0.44, 0.62), 1.1)

	# tabard between legs
	col(cv, [[-3.0, -26.0], [3.0, -26.0], [2.0, -11.0], [0.0, -8.0], [-2.0, -11.0]], Color("5e1e20"))
	ln(cv, 0.0, -24.0, 0.0, -12.0, Color(0.9, 0.72, 0.4, 0.6), 1.1)

	# trench cuirass
	var torso = [[-11.5, -43.0], [11.5, -43.0], [9.0, -25.0], [-9.0, -25.0]]
	gp(cv, torso, bronze_top.lerp(Color("ffe0a1"), alert_mix * 0.42), bronze_bot)
	col(cv, [[-10.5, -42.2], [-2.0, -42.2], [-1.8, -30.0], [-8.0, -28.0]], Color(1, 0.95, 0.82, 0.24))
	col(cv, [[6.0, -42.0], [11.0, -42.0], [8.7, -26.0], [5.5, -28.0]], Color(0.08, 0.05, 0.03, 0.35))
	pl(cv, torso, dk, 1.4)
	# chest emblem: crimson eye / diamond
	diam(cv, 0.0, -35.0, 4.2, 5.4, Color("2a1708"))
	diam(cv, 0.0, -35.0, 3.0, 4.0, Color("ffb24e").lerp(Color("fff0bc"), alert_mix))
	diam(cv, 0.0, -35.0, 1.2, 1.8, Color("341308"))
	# belt
	col(cv, [[-9.4, -27.5], [9.4, -27.5], [8.8, -24.2], [-8.8, -24.2]], Color("26190e"))
	ln(cv, -9.0, -27.3, 9.0, -27.3, Color(0.9, 0.72, 0.4, 0.72), 1.0)
	diam(cv, 0.0, -25.8, 2.4, 2.8, Color("e6b35f"))

	# big pauldrons with spikes
	for side in [-1.0, 1.0]:
		ell(cv, side * 13.4, -41.0, 7.8, 6.6, Color("22150b"), -0.25 * side)
		ell(cv, side * 13.4, -41.8, 6.8, 5.8, bronze_top.lerp(Color("ffe1a6"), alert_mix * 0.4), -0.25 * side)
		ell(cv, side * 12.2, -43.4, 4.2, 2.6, Color(1, 0.94, 0.8, 0.45), -0.3 * side)
		# spike
		col(cv, [[side * 16.0, -44.5], [side * 23.5, -53.0], [side * 19.0, -41.0]], Color("b68a4e"))
		pl(cv, [[side * 16.0, -44.5], [side * 23.5, -53.0], [side * 19.0, -41.0]], dk, 1.0)
		cv.draw_arc(Vector2(side * 13.4, -41.4), 6.8, (0.05 if side > 0 else PI - 0.95), (0.95 if side > 0 else PI - 0.05), 10, Color(0.96, 0.82, 0.52, 0.85), 1.3, false)

	# arms
	var l_arm = [[-13.5, -40.5], [-17.0, -38.0], [-16.5, -27.0], [-12.8, -27.5], [-12.0, -36.0]]
	col(cv, l_arm, Color("6b4c2a"))
	pl(cv, l_arm, dk, 1.1)
	ell(cv, -12.8, -27.0, 3.6, 3.6, Color("b78b50"))
	var r_arm = [[13.5, -40.5], [17.0, -38.5], [18.5, -31.0], [15.8, -29.5], [12.5, -36.0]]
	col(cv, r_arm, Color("9c7644"))
	pl(cv, r_arm, dk, 1.1)

	# round bronze shield on the left arm
	var sh_c = Vector2(-14.5, -30.0)
	ell(cv, sh_c.x, sh_c.y, 10.5, 12.5, Color("1b1109"))
	ell(cv, sh_c.x, sh_c.y, 9.2, 11.2, Color("7e5a30").lerp(Color("cf9f56"), alert_mix * 0.35))
	cv.draw_arc(sh_c, 9.0, 0.0, TAU, 24, Color(0.94, 0.8, 0.5, 0.8), 1.3, false)
	cv.draw_arc(sh_c, 5.6, 0.0, TAU, 20, Color(0.14, 0.09, 0.05, 0.8), 1.2, false)
	diam(cv, sh_c.x, sh_c.y, 2.6, 3.4, Color("ffcf7a").lerp(Color("fff2c8"), alert_mix * 0.6))
	ell(cv, sh_c.x, sh_c.y, 2.0, 2.0, Color("2e1a0a"))

	# helmet: bronze kettle helm with amber visor and top plume
	# neck
	col(cv, [[-3.0, -43.5], [4.0, -43.5], [3.0, -39.5], [-3.5, -39.5]], Color("3a2714"))
	# helmet dome
	ell(cv, 0.6, -47.2, 8.6, 8.0, Color("1b1109"))
	ell(cv, 0.6, -47.6, 7.6, 7.0, bronze_top.lerp(Color("f4cf8e"), alert_mix * 0.5))
	ell(cv, -0.4, -49.8, 4.8, 2.6, Color(1, 0.94, 0.8, 0.42))
	# cheek/face mask
	col(cv, [[-5.8, -45.0], [7.4, -45.0], [6.4, -40.2], [3.0, -38.0], [0.0, -39.0], [-4.8, -40.4]], Color("2b1c0e"))
	pl(cv, [[-5.8, -45.0], [7.4, -45.0], [6.4, -40.2], [3.0, -38.0], [0.0, -39.0], [-4.8, -40.4]], dk, 1.1)
	# glowing visor slit
	var vis = Color("ffb44e").lerp(Color("fff6d6"), alert_mix)
	ln(cv, -3.4, -43.2, 1.4, -42.6, vis, 2.0)
	ln(cv, 3.0, -42.6, 6.6, -43.2, vis, 2.0)
	ln(cv, -3.4, -43.2, 6.6, -43.2, Color(vis, 0.35), 1.0)
	# nose guard
	ln(cv, 1.4, -47.5, 1.6, -39.4, Color("e1b56e"), 1.6)
	# crest / plume
	col(cv, [[-2.4, -54.0], [2.8, -54.4], [3.8, -62.0], [1.0, -58.0], [-1.5, -63.0], [-3.2, -56.5]], Color("5e2020"))
	pl(cv, [[-2.4, -54.0], [2.8, -54.4], [3.8, -62.0], [1.0, -58.0], [-1.5, -63.0], [-3.2, -56.5]], dk, 1.0)
	# cheek rivets
	cv.draw_circle(Vector2(-4.0, -41.0), 0.9, Color(1, 0.86, 0.56, 0.8))
	cv.draw_circle(Vector2(5.6, -41.0), 0.9, Color(1, 0.86, 0.56, 0.8))

	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

	# ---- long spear, oriented along the lane angle ----
	# spear length in local units (x0.5 when drawn); thrust reaches GUARD_REACH (176)
	var tip: float = 120.0
	if state == "windup":
		tip = lerp(120.0, 96.0, smoothstep(0.0, 1.0, wind))
	elif state == "thrust":
		tip = 352.0
	elif state == "recover":
		tip = lerp(130.0, 120.0, clamp(1.0 - gd.state_t / 0.95, 0.0, 1.0))
	var shoulder = Vector2(gd.x, gd.y - 17.0 * GS)
	cv.draw_set_transform(shoulder, gd.angle, Vector2(0.5, 0.6))
	# motion afterimage while thrusting
	if state == "thrust":
		ln(cv, -36.0, 2.0, 180.0, 2.0, Color(1, 0.86, 0.58, 0.26 * thrust_p + 0.1), 12.0)
		ln(cv, -10.0, 2.0, 228.0, 2.0, Color(1, 0.95, 0.82, 0.38 * thrust_p + 0.1), 4.0)
	# shaft (dark outline, wood, gold bands)
	ln(cv, -56.0, 2.0, tip - 18.0, 2.0, Color(0.04, 0.03, 0.02, 0.95), 5.6)
	ln(cv, -56.0, 2.0, tip - 18.0, 2.0, Color("8e6d40"), 3.6)
	ln(cv, -55.0, 1.2, tip - 18.0, 1.2, Color(0.94, 0.82, 0.58, 0.7), 1.0)
	for bx in [-30.0, 2.0, 34.0, 66.0]:
		if bx < tip - 22.0:
			ln(cv, bx, -0.8, bx, 4.8, Color("ffdf9e"), 2.2)
	# crimson ribbon near butt
	var rw = sin(t * 7.0 + gd.i) * 3.0
	ln(cv, -44.0, 2.0, -68.0, 9.0 + rw, Color(0.72, 0.2, 0.22, 0.85), 2.4)
	ln(cv, -45.0, 3.0, -66.0, 15.0 - rw, Color(0.9, 0.68, 0.38, 0.65), 1.6)
	# leaf-shaped spear head
	var base_x = tip - 20.0
	var hpts = [[tip + 4.0, 2.0], [base_x + 12.0, -6.5], [base_x, 0.5], [base_x - 5.0, 2.0], [base_x, 3.5], [base_x + 12.0, 10.5]]
	gp(cv, hpts, Color("fff4c8").lerp(Color.WHITE, alert_mix * 0.4), Color("a27b3e"))
	pl(cv, hpts, Color(0.16, 0.1, 0.05, 0.95), 1.3)
	ln(cv, base_x, 2.0, tip - 1.0, 2.0, Color(0.25, 0.15, 0.07, 0.65), 1.0)
	# head collar
	ln(cv, base_x - 4.0, -2.0, base_x - 4.0, 6.0, Color("f5cf86"), 2.4)
	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


# ===========================================================================
# BOSS — Abyss Watcher Armoche. Massive horned knight with golden crescent glaive
# ===========================================================================
static func draw_boss(cv: CanvasItem, g) -> void:
	var b = g.boss
	var t: float = g.clock
	var state: String = b.state
	if state == "spin" or state == "throwTele":
		draw_boss_vortex(cv, g)
		return
	var phase2: bool = int(b.phase) == 2
	var dying_p = 0.0
	if state == "dying":
		dying_p = clamp(1.0 - b.state_t / 2.35, 0.0, 1.0)
		if dying_p > 0.9:
			return

	var px: float = b.x
	var py: float = b.y
	var spin: bool = state == "spin"
	var tele_pr = 0.0
	var cfg_tele = 0.88
	var crouch = 0.0
	if state == "spinTele":
		tele_pr = 1.0 - clamp(b.state_t / cfg_tele, 0.0, 1.0)
		crouch = tele_pr

	# big ground shadow + base aura rings
	ell(cv, px + 4.0, py + 29.0, 68.0, 27.0, Color(0, 0, 0, 0.62))
	ell(cv, px + 2.0, py + 27.0, 92.0, 37.0, Color(0, 0, 0, 0.3))

	var anchor = Vector2(px, py + 30.0)
	var rot = 0.0
	var pivot = Vector2.ZERO
	var spin_rot = 0.0
	if spin:
		# spin like a top around its torso
		pivot = Vector2(px, py - 16.0)
		spin_rot = b.angle * 0.9
		anchor = Vector2(0.0, 52.0)  # relative to pivot: feet local point inside rotated frame
		rot = spin_rot
		cv.draw_set_transform(pivot, rot, Vector2.ONE)
	elif state == "stagger":
		anchor.x += sin(t * 31.0) * (0.8 + 1.8 * (1.0 - clamp(1.0 - (2.6 - b.state_t) / 2.6, 0.0, 1.0)))
		anchor.y += 3.0
		rot = -0.11 + sin(t * 9.0) * 0.012
		cv.draw_set_transform(anchor, rot, Vector2.ONE)
	elif state == "dying":
		anchor.y -= dying_p * 46.0
		var sc = 1.0 + dying_p * 0.16
		rot = dying_p * 0.35
		cv.draw_set_transform(anchor, rot, Vector2(sc, sc))
	else:
		rot = 0.0
		anchor.y += sin(t * 2.0) * 2.0 + crouch * 5.0
		var sc2 = 1.0 - crouch * 0.045
		cv.draw_set_transform(anchor, rot, Vector2(sc2, sc2))

	# local palette
	var dark0 = Color("1a1421") if not phase2 else Color("21141a")
	var dark1 = Color("3e304b") if not phase2 else Color("4b2a31")
	var dark2 = Color("6f5a82") if not phase2 else Color("7e4a47")
	var gold0 = Color("fae7ad")
	var gold1 = Color("d9a34f")
	var gold2 = Color("7a4c15")
	var glowc = Color("c38dff") if not phase2 else Color("ff8452")
	var glow_hi = Color("fff2ff") if not phase2 else Color("fff0c0")
	var aura_a = 0.75 + 0.25 * sin(t * (6.0 if phase2 else 4.2))

	# ---------------- cloak behind everything ----------------
	var cw1 = sin(t * 2.4) * 3.0
	var cw2 = sin(t * 2.0 + 1.2) * 3.5
	var cape = [
		[-27.0, -90.0], [-46.0, -70.0], [-57.0 - cw1, -36.0], [-61.0 + cw1, 1.0], [-45.0, -8.0], [-36.0 + cw2, 5.0],
		[-23.0, -6.0], [-11.0 + cw1, 6.0], [1.0, -7.0], [13.0 - cw2, 5.0], [26.0, -5.0], [38.0 + cw2, 6.0],
		[46.0, -8.0], [61.0 - cw1, 1.0], [58.0 + cw1, -36.0], [46.0, -70.0], [27.0, -90.0]
	]
	gp(cv, cape, Color("4e1826") if not phase2 else Color("5d1b20"), Color("11070c"))
	pl(cv, cape, Color(0.04, 0.02, 0.03, 0.92), 2.0)
	# crimson inner folds and gold edging
	ln(cv, -30.0, -82.0, -47.0, -12.0, Color(0.68, 0.26, 0.32, 0.5), 2.2)
	ln(cv, 30.0, -82.0, 47.0, -12.0, Color(0.68, 0.26, 0.32, 0.5), 2.2)
	pl(cv, [[-47.0, -68.0], [-57.0 - cw1, -36.0], [-60.0 + cw1, -4.0]], Color(0.92, 0.76, 0.44, 0.55), 1.6, false)
	pl(cv, [[47.0, -68.0], [57.0 + cw1, -36.0], [60.0 - cw1, -4.0]], Color(0.92, 0.76, 0.44, 0.55), 1.6, false)
	# tattered lower lining strips
	for k in range(-2, 3):
		var bx = float(k) * 11.0
		col(cv, [[bx - 4.0, -16.0], [bx + 4.0, -16.0], [bx + 2.0 + cw2, 4.0], [bx - 1.0 + cw1, -2.0]], Color("5c1d29") if not phase2 else Color("6e2222"))

	# ---------------- legs / greaves ----------------
	for side in [-1.0, 1.0]:
		var leg = [[side * 3.0, -50.0], [side * 21.0, -50.0], [side * 19.0, -12.0], [side * 5.0, -12.0]]
		gp(cv, leg, dark1, dark0)
		pl(cv, leg, Color(0.04, 0.03, 0.05, 0.95), 2.0)
		# gold inlay
		ln(cv, side * 15.0, -46.0, side * 14.0, -15.0, Color(gold1, 0.6), 1.6)
		# knee guard
		ell(cv, side * 12.0, -31.0, 8.5, 6.5, dark0)
		ell(cv, side * 12.0, -32.0, 7.2, 5.4, dark2)
		gp(cv, [[side * 6.0, -35.0], [side * 18.0, -35.0], [side * 16.0, -27.0], [side * 8.0, -27.0]], gold0, gold2)
		pl(cv, [[side * 6.0, -35.0], [side * 18.0, -35.0], [side * 16.0, -27.0], [side * 8.0, -27.0]], Color("3a240c"), 1.5)
		diam(cv, side * 12.0, -31.0, 2.4, 3.2, glowc)
		# sabaton / boot
		var boot = [[side * 4.0, -15.0], [side * 22.0, -15.0], [side * 27.0, -4.0], [side * 23.0, 2.0], [side * 4.0, 2.0]]
		gp(cv, boot, dark1, Color("0b0810"))
		pl(cv, boot, Color(0.03, 0.02, 0.04, 0.95), 2.0)
		ln(cv, side * 9.0, -3.0, side * 24.0, -3.0, Color(gold1, 0.8), 2.0)
		# toe spike
		col(cv, [[side * 24.0, -7.0], [side * 32.0, -1.0], [side * 23.0, 0.0]], dark2)
		pl(cv, [[side * 24.0, -7.0], [side * 32.0, -1.0], [side * 23.0, 0.0]], Color(0.04, 0.03, 0.05, 0.9), 1.2)

	# ---------------- tassets / armoured skirt ----------------
	for side in [-1.0, 1.0]:
		for k in 2:
			var ox: float = side * (6.0 + k * 10.0)
			var tas = [[ox, -60.0], [ox + side * 11.0, -60.0], [ox + side * 14.0, -38.0 + k * 3.0], [ox + side * 2.0, -42.0 + k * 3.0]]
			gp(cv, tas, dark1.lerp(dark2, 0.35), dark0)
			pl(cv, tas, Color(0.04, 0.03, 0.05, 0.95), 1.8)
			ln(cv, ox + side * 3.0, -58.0, ox + side * 7.0, -42.0 + k * 3.0, Color(gold1, 0.72), 1.5)
			ell(cv, ox + side * 6.0, -42.5 + k * 3.0, 1.7, 1.7, gold0)
	# central crimson tabard
	gp(cv, [[-8.0, -58.0], [8.0, -58.0], [10.0, -24.0], [0.0, -14.0], [-10.0, -24.0]], Color("7a2233") if not phase2 else Color("912a2a"), Color("2a0b16"))
	pl(cv, [[-8.0, -58.0], [8.0, -58.0], [10.0, -24.0], [0.0, -14.0], [-10.0, -24.0]], Color("2a140b"), 1.7)
	diam(cv, 0.0, -32.0, 4.6, 6.2, gold1)
	diam(cv, 0.0, -32.0, 2.4, 3.4, glowc)
	ln(cv, 0.0, -58.0, 0.0, -40.0, Color(gold1, 0.85), 1.8)

	# ---------------- torso ----------------
	var torso = [[-30.0, -94.0], [-11.0, -101.0], [11.0, -101.0], [30.0, -94.0], [23.0, -62.0], [16.0, -52.0], [-16.0, -52.0], [-23.0, -62.0]]
	gp(cv, torso, dark2, dark0)
	pl(cv, torso, Color(0.04, 0.03, 0.05, 0.96), 2.2)
	# chest plate lighter panel
	gp(cv, [[-28.0, -92.0], [-9.0, -99.0], [-5.0, -66.0], [-20.0, -64.0]], dark1.lerp(dark2, 0.7), dark1)
	pl(cv, [[-28.0, -92.0], [-9.0, -99.0], [-5.0, -66.0], [-20.0, -64.0]], Color(gold1, 0.6), 1.6)
	# gold ribs / chevrons
	for k in 3:
		var yy = -62.0 - k * 9.0
		pl(cv, [[-22.0 + k, yy], [0.0, yy + 5.0], [22.0 - k, yy]], Color(gold1, 0.48), 1.8, false)
	# gorget / collar
	gp(cv, [[-19.0, -99.0], [0.0, -106.0], [19.0, -99.0], [16.0, -91.0], [0.0, -94.0], [-16.0, -91.0]], dark1, dark0)
	pl(cv, [[-19.0, -99.0], [0.0, -106.0], [19.0, -99.0], [16.0, -91.0], [0.0, -94.0], [-16.0, -91.0]], Color(gold1, 0.82), 1.8)

	# core / abyssal heart in the chest
	var core_pos = Vector2(0.0, -78.0)
	var cs = 10.0 + 1.5 * aura_a
	diam(cv, core_pos.x, core_pos.y, cs + 5.0, cs + 7.0, Color("09050d"))
	pl(cv, [[core_pos.x, core_pos.y - cs - 7.0], [core_pos.x + cs + 5.0, core_pos.y], [core_pos.x, core_pos.y + cs + 7.0], [core_pos.x - cs - 5.0, core_pos.y]], gold0, 2.2)
	diam(cv, core_pos.x, core_pos.y, cs, cs * 1.35, glowc)
	diam(cv, core_pos.x, core_pos.y, cs * 0.6, cs * 0.82, glow_hi)
	diam(cv, core_pos.x, core_pos.y, cs * 0.24, cs * 0.36, Color(1, 1, 1, 0.96))

	# ---------------- massive pauldrons ----------------
	for side in [-1.0, 1.0]:
		# spike pointing up/out
		var sp_def = [[side * 42.0, -103.0], [side * 65.0, -130.0], [side * 58.0, -98.0]]
		gp(cv, sp_def, gold0, gold2)
		pl(cv, sp_def, Color(0.08, 0.05, 0.05, 0.95), 2.0)
		gp(cv, [[side * 46.0, -100.0], [side * 60.0, -120.0], [side * 55.0, -99.0]], Color("fff5d4"), gold1)
		# main pauldron mass
		ell(cv, side * 40.0, -91.0, 23.0, 20.0, Color("08060b"), 0.25 * side)
		ell(cv, side * 40.0, -92.0, 21.0, 18.0, dark1.lerp(dark2, 0.35), 0.25 * side)
		ell(cv, side * 37.0, -99.0, 15.0, 9.0, dark2.lerp(gold0, 0.22), 0.25 * side)
		# layered plates
		pl(cv, [[side * 22.0, -88.0], [side * 40.0, -108.0], [side * 60.0, -92.0]], Color(gold1, 0.92), 2.6, false)
		pl(cv, [[side * 24.0, -78.0], [side * 41.0, -84.0], [side * 60.0, -74.0]], Color(gold1, 0.7), 2.2, false)
		cv.draw_arc(Vector2(side * 40.0, -92.0), 16.0, (-1.2 if side > 0 else PI - 0.2), (-0.1 if side > 0 else PI + 0.9), 14, Color(gold0, 0.82), 2.0, false)
		# secondary lower spike
		col(cv, [[side * 54.0, -82.0], [side * 70.0, -82.0], [side * 57.0, -73.0]], gold1)
		pl(cv, [[side * 54.0, -82.0], [side * 70.0, -82.0], [side * 57.0, -73.0]], Color("3a240c"), 1.5)
		# violet rune gem on shoulder
		diam(cv, side * 40.0, -94.0, 3.0, 4.2, glowc)
		diam(cv, side * 40.0, -94.0, 1.2, 1.8, Color(1, 1, 1, 0.9))

	# ---------------- arms / gauntlets ----------------
	for side in [-1.0, 1.0]:
		var arm = [[side * 40.0, -84.0], [side * 57.0, -80.0], [side * 59.0, -58.0], [side * 52.0, -47.0], [side * 41.0, -50.0], [side * 44.0, -66.0]]
		gp(cv, arm, dark1, dark0)
		pl(cv, arm, Color(0.04, 0.03, 0.05, 0.95), 2.0)
		# vambrace gold bands
		ln(cv, side * 42.0, -66.0, side * 58.0, -62.0, Color(gold1, 0.78), 2.2)
		ln(cv, side * 43.0, -58.0, side * 58.0, -55.0, Color(gold1, 0.55), 1.6)
		# gauntlet fist
		ell(cv, side * 52.0, -48.0, 12.0, 11.5, Color("09060c"))
		ell(cv, side * 52.0, -48.5, 10.5, 10.0, dark1.lerp(dark2, 0.5))
		# claw fingers
		for k in 3:
			var fx = side * (47.0 + k * 5.0)
			col(cv, [[fx - 2.5, -42.0], [fx + 2.5, -42.0], [fx + 2.0 * side, -34.0]], gold1.lerp(gold0, 0.4))
			pl(cv, [[fx - 2.5, -42.0], [fx + 2.5, -42.0], [fx + 2.0 * side, -34.0]], Color("2a1708"), 1.2)

	# ---------------- golden crescent glaive (halo behind head / right-hand polearm) ----------------
	# In spin state we draw the big crescent as a wide rotating golden wheel; otherwise a wide halo.
	var halo_col_top = gold0.lerp(Color.WHITE, 0.25 * aura_a)
	var halo_col_bot = gold1
	if state == "dying":
		halo_col_top = Color("fff5d6")
	var g_rot = 0.0
	if spin:
		g_rot = sin(t * 2.0) * 0.18
	else:
		g_rot = 0.035 * sin(t * 1.8)
	# large crescent behind shoulders: outer arc from (-62,-84) through (0,-126) to (62,-84)
	var cres_outer: Array = []
	var cres_inner: Array = []
	for i in range(25):
		var a = PI + (float(i) / 24.0) * PI  # from left (-1) over top to right
		var r_out = 96.0
		var r_in = 80.0
		var wide = 1.0
		cres_outer.append([cos(a) * r_out * wide + 0.0, -90.0 + sin(a) * r_out * 0.52])
		cres_inner.append([cos(a) * r_in * wide + 0.0, -90.0 + sin(a) * r_in * 0.52])
	# crescent = fan between outer arc and reversed inner arc
	var cres: Array = []
	for p in cres_outer:
		cres.append([p[0] * cos(g_rot) - (p[1] + 90.0) * sin(g_rot), -90.0 + p[0] * sin(g_rot) + (p[1] + 90.0) * cos(g_rot)])
	for i in range(cres_inner.size() - 1, -1, -1):
		# shift inner endpoints toward centre to make tips pointed
		var tt = float(i) / float(cres_inner.size() - 1)
		var pinch = 0.55 + 0.45 * sin(tt * PI)
		var p = cres_inner[i]
		var lx = p[0] * pinch
		var ly = (p[1] + 90.0) * (0.72 + 0.28 * pinch)
		cres.append([lx * cos(g_rot) - ly * sin(g_rot), -90.0 + lx * sin(g_rot) + ly * cos(g_rot)])
	gp(cv, cres, halo_col_top, halo_col_bot)
	pl(cv, cres, Color(0.25, 0.15, 0.05, 0.9), 2.0)
	# inner bright edge
	var edge_pts: Array = []
	for i in range(0, cres_outer.size(), 2):
		var tt2 = float(i) / float(cres_outer.size() - 1)
		var p2 = cres_inner[i]
		var pinch2 = 0.6 + 0.4 * sin(tt2 * PI)
		edge_pts.append([p2[0] * pinch2 * 1.04 * cos(g_rot) - (p2[1] + 90.0) * pinch2 * 0.82 * sin(g_rot), -90.0 + p2[0] * pinch2 * 1.04 * sin(g_rot) + (p2[1] + 90.0) * pinch2 * 0.82 * cos(g_rot)])
	pl(cv, edge_pts, Color(1, 0.96, 0.82, 0.68), 1.8, false)
	# crescent tip blades
	for side in [-1.0, 1.0]:
		var base = Vector2(side * 84.0, -80.0)
		var tip = Vector2(side * 104.0, -70.0)
		col(cv, [[base.x, base.y - 7.0], [tip.x, tip.y], [base.x - side * 3.0, base.y + 9.0]], gold0)
		pl(cv, [[base.x, base.y - 7.0], [tip.x, tip.y], [base.x - side * 3.0, base.y + 9.0]], Color("3a240c"), 1.7)
	# golden motes around the halo
	for i in 7:
		var a2 = t * 0.7 + i * TAU / 7.0
		var mp = Vector2(cos(a2) * 92.0, -92.0 + sin(a2) * 36.0)
		cv.draw_circle(mp, 1.8 + 0.7 * sin(t * 5.0 + i), Color(1.0, 0.9, 0.62, 0.7))

	# ---------------- head / crown / horns ----------------
	# neck guard
	ell(cv, 0.0, -104.0, 16.0, 11.0, Color("09060d"))
	# horns sweeping out/up from the temples
	for side in [-1.0, 1.0]:
		var horn = [[side * 11.0, -117.0], [side * 29.0, -123.0], [side * 43.0, -145.0], [side * 31.0, -136.0], [side * 14.0, -127.0]]
		gp(cv, horn, gold0, gold2)
		pl(cv, horn, Color(0.1, 0.06, 0.06, 0.95), 2.2)
		ln(cv, side * 16.0, -124.0, side * 38.0, -140.0, Color(1, 0.98, 0.9, 0.6), 1.5)
	# crown spikes
	var crown_pts = [[-24.0, -120.0], [-22.0, -139.0], [-13.0, -127.0], [-7.0, -149.0], [0.0, -131.0], [7.0, -154.0], [12.0, -128.0], [22.0, -143.0], [24.0, -120.0]]
	gp(cv, crown_pts, gold0, gold2)
	pl(cv, crown_pts, Color(0.1, 0.06, 0.06, 0.95), 2.0)
	# helm
	ell(cv, 0.0, -116.0, 21.0, 20.0, Color("100b15"))
	ell(cv, 0.0, -116.5, 19.5, 18.5, dark1.lerp(dark2, 0.4))
	# forehead gold band
	pl(cv, [[-19.0, -123.0], [-8.0, -131.0], [0.0, -133.0], [8.0, -131.0], [19.0, -123.0]], gold1, 3.0, false)
	diam(cv, 0.0, -128.0, 4.6, 6.2, glowc)
	diam(cv, 0.0, -128.0, 2.1, 3.0, glow_hi)
	# skull-like face mask
	var mask = [[-15.0, -119.0], [-10.0, -113.0], [-13.0, -105.0], [-6.0, -99.0], [0.0, -103.0], [6.0, -99.0],
		[13.0, -105.0], [10.0, -113.0], [15.0, -119.0], [0.0, -125.0]]
	gp(cv, mask, Color("80708f") if not phase2 else Color("8f6660"), Color("211727") if not phase2 else Color("2e181c"))
	pl(cv, mask, Color(0.05, 0.03, 0.07, 0.95), 2.0)
	# eye sockets + glowing eyes
	ell(cv, -7.2, -113.5, 4.7, 3.2, Color("07040b"), -0.2)
	ell(cv, 7.2, -113.5, 4.7, 3.2, Color("07040b"), 0.2)
	var eye = Color("f0d5ff") if not phase2 else Color("fff3c0")
	ell(cv, -6.8, -113.3, 2.4, 1.5, glowc, -0.18)
	ell(cv, 6.8, -113.3, 2.4, 1.5, glowc, 0.18)
	ell(cv, -6.8, -113.3, 1.1, 0.7, eye, -0.18)
	ell(cv, 6.8, -113.3, 1.1, 0.7, eye, 0.18)
	# nose cavity + snarling teeth
	col(cv, [[-2.2, -108.0], [2.2, -108.0], [0.0, -103.0]], Color("0b0610"))
	for k in 4:
		var tx = -5.4 + k * 3.6
		col(cv, [[tx - 1.0, -102.2], [tx + 1.0, -102.2], [tx, -98.6]], Color("e8dcc4"))
	pl(cv, [[-10.5, -105.0], [-6.0, -101.0], [0.0, -104.0], [6.0, -101.0], [10.5, -105.0]], Color(0.9, 0.82, 0.68, 0.55), 1.5, false)

	# ---------------- golden polearm in the right hand ----------------
	# diagonal shaft from right hand upward, with a curved golden blade at its end
	var hand_x = 50.0
	var hand_y = -49.0
	ln(cv, hand_x - 2.0, hand_y + 30.0, hand_x + 9.0, hand_y - 68.0, Color(0.06, 0.04, 0.03, 0.95), 6.5)
	ln(cv, hand_x - 2.0, hand_y + 30.0, hand_x + 9.0, hand_y - 68.0, Color("a57a3e"), 4.2)
	ln(cv, hand_x - 1.2, hand_y + 28.0, hand_x + 9.6, hand_y - 68.0, Color(1, 0.88, 0.6, 0.65), 1.2)
	for k in 4:
		var t2 = 0.2 + k * 0.21
		var bx = lerp(hand_x - 2.0, hand_x + 9.0, t2)
		var by = lerp(hand_y + 30.0, hand_y - 68.0, t2)
		ln(cv, bx - 3.2, by + 0.8, bx + 3.2, by - 0.8, gold0, 2.2)
	# glaive blade: two convex-wing pieces forming a golden crescent at the top of the shaft
	var blade_l = [[hand_x + 9.0, hand_y - 110.0], [hand_x - 5.0, hand_y - 84.0], [hand_x + 8.0, hand_y - 60.0], [hand_x + 21.0, hand_y - 84.0]]
	gp(cv, blade_l, Color("fffbe8"), gold2)
	pl(cv, blade_l, Color(0.24, 0.14, 0.04, 0.95), 2.0)
	var blade_r = [[hand_x + 14.0, hand_y - 100.0], [hand_x + 52.0, hand_y - 114.0], [hand_x + 38.0, hand_y - 82.0], [hand_x + 20.0, hand_y - 86.0]]
	gp(cv, blade_r, Color("fff1c0"), gold2)
	pl(cv, blade_r, Color(0.24, 0.14, 0.04, 0.95), 2.0)
	ln(cv, hand_x + 12.0, hand_y - 98.0, hand_x + 46.0, hand_y - 109.0, Color(1, 1, 0.92, 0.68), 1.8)

	# core pulse / hit flash overlay
	if b.hit_flash > 0.01:
		var a_fl: float = clamp(b.hit_flash, 0.0, 1.0)
		ell(cv, 0.0, -72.0, 72.0, 68.0, Color(1.0, 0.92, 0.74, 0.3 * a_fl))
		ell(cv, 0.0, -72.0, 44.0, 42.0, Color(1.0, 0.98, 0.9, 0.36 * a_fl))

	cv.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


# ===========================================================================
# BOSS spinning form — crimson blade whirlwind bouncing around the hall
# ===========================================================================
static func draw_boss_vortex(cv: CanvasItem, g) -> void:
	var b = g.boss
	var t: float = g.clock
	var c = Vector2(b.x, b.y)
	var R: float = 64.0
	var ang: float = float(b.angle)
	var phase2: bool = int(b.phase) == 2
	var red = Color(0.86, 0.12, 0.16) if not phase2 else Color(0.95, 0.2, 0.12)
	# ground shadow
	ell(cv, c.x + 4.0, c.y + 14.0, R * 1.05, R * 0.55, Color(0, 0, 0, 0.55))
	# outer translucent storm
	cv.draw_circle(c, R + 10.0, Color(red.r, red.g, red.b, 0.14))
	cv.draw_circle(c, R, Color(0.22, 0.03, 0.05, 0.78))
	# swirling crescent bands (several radii, rotating at different speeds)
	for layer in range(4):
		var rr: float = R * (0.42 + 0.17 * float(layer))
		var sp: float = 1.0 + 0.25 * float(layer)
		for k in range(3):
			var a0: float = ang * sp + float(k) * TAU / 3.0 + float(layer) * 0.7
			var w: float = 5.0 - float(layer) * 0.6
			cv.draw_arc(c, rr, a0, a0 + 1.7, 18, Color(red.r, red.g * 1.4, red.b, 0.85), w, false)
			cv.draw_arc(c, rr, a0 + 1.2, a0 + 1.7, 8, Color(1.0, 0.72, 0.62, 0.75), w * 0.45, false)
	# three curved blades sweeping around the rim
	for k in range(3):
		var a1: float = ang * 1.3 + float(k) * TAU / 3.0
		var pts = PackedVector2Array()
		for j in range(9):
			var f = float(j) / 8.0
			var aa = a1 + f * 1.1
			pts.append(c + Vector2(cos(aa), sin(aa)) * (R * (0.55 + 0.5 * f)))
		for j in range(8, -1, -1):
			var f2 = float(j) / 8.0
			var aa2 = a1 + f2 * 1.1 + 0.12
			pts.append(c + Vector2(cos(aa2), sin(aa2)) * (R * (0.55 + 0.42 * f2)))
		cv.draw_colored_polygon(pts, Color(0.92, 0.88, 0.86, 0.9))
		cv.draw_polyline(pts, Color(0.3, 0.05, 0.06, 0.9), 1.2, false)
	# dark core with a glowing eye-slit
	cv.draw_circle(c, R * 0.34, Color(0.08, 0.02, 0.03, 0.95))
	cv.draw_arc(c, R * 0.34, 0.0, TAU, 28, Color(1.0, 0.45, 0.38, 0.8), 2.0, false)
	var e = 0.6 + 0.4 * sin(t * 9.0)
	cv.draw_line(c + Vector2(-9, -2), c + Vector2(-3, -1), Color(1.0, 0.85, 0.5, e), 2.4, false)
	cv.draw_line(c + Vector2(3, -1), c + Vector2(9, -2), Color(1.0, 0.85, 0.5, e), 2.4, false)
	# rim
	cv.draw_arc(c, R, 0.0, TAU, 56, Color(1.0, 0.42, 0.38, 0.9), 2.6, false)
	# throw telegraph: white shield gathering above the storm
	if b.state == "throwTele":
		var pr: float = 1.0 - clamp(float(b.state_t) / float(g.get_cfg().tele_throw), 0.0, 1.0)
		cv.draw_circle(c, 18.0 + 14.0 * pr, Color(0.95, 0.97, 1.0, 0.35 + 0.45 * pr))
		cv.draw_arc(c, 30.0 + 14.0 * pr, 0.0, TAU, 32, Color(1, 1, 1, 0.9), 2.6, false)
