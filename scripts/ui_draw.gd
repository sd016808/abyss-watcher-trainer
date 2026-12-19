extends RefCounted
## =============================================================================
##  HUD / menus / overlays for the Godot build. Everything is custom-drawn.
## =============================================================================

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
const GUARD_REACH := 176.0
const CHARGE_TIME := 0.5

const C_GOLD := Color("d7b372")
const C_GOLD_HI := Color("f6e0aa")
const C_GOLD_DEEP := Color("9b763f")
const C_GOLD_DIM := Color("8c6f48")
const C_TEXT := Color("efe5d4")
const C_MUTED := Color("a3957f")
const C_MUTED2 := Color("7e7262")
const C_CRIMSON := Color("e55867")
const C_CRIMSON_HI := Color("ff8588")
const C_TEAL := Color("7fe4ee")
const C_AMBER := Color("f5b25c")
const C_PANEL := Color(0.048, 0.038, 0.046, 0.9)
const C_PANEL_DARK := Color(0.03, 0.024, 0.032, 0.94)

const CALLOUT_TONES := {
	"gold": Color("f5cb69"), "red": Color("f06c70"), "amber": Color("f2ae56"), "teal": Color("7ddbe1"), "violet": Color("c08de8")
}

const GUIDE_CARDS := [
	["01", "滑鼠行走", "按住設定的左鍵或右鍵，角色會朝游標移動；放開即停下。可在左側切換左／右鍵。", "mouse", Color("6fbfd0")],
	["02", "短距衝刺", "按 Space 朝游標方向瞬移一小段距離。冷卻 6 秒，冷卻期間無法使用。", "dash", Color("7fdbe6")],
	["03", "致命規則", "碰到 BOSS 一次即死；生命 5 格（頭上血條），手裡劍、守衛戳刺、長槍各扣 1 格。BOSS 旋轉著在場內反彈移動，生命不會回復。", "skull", Color("e06a72")],
	["04", "守衛與長槍", "守衛站在場地四邊，太靠近會被往內猛戳；他們也會從牆邊投出長槍。擊中會擊飛並暈眩。", "guard", Color("f0b060")],
	["05", "黃金手裡劍", "BOSS 丟出的白盾會分裂成 6 個手裡劍，其中一個撞牆後變金黃；走到它的路徑前方，逼近時按 G 格擋，即可掉落盾牌。", "gold", Color("f3ca74")],
	["06", "盾牌集氣射擊", "走到盾牌旁按 G 撿起，按住 Q 集氣 0.5 秒，集滿後放開 Q 朝游標射出（未集滿放開＝取消）；集氣不能移動、可調方向，被擊暈會中斷。命中 BOSS 2 次通關，落點都要撿回再射。", "shoot", Color("f3ca74")]
]

const COLOR_TIPS := [
	["Q", "按住集氣 0.5 秒・集滿後放開射擊"],
	["G", "格擋黃金手裡劍"],
	["Space", "短距衝刺・6 秒冷卻"]
]


# ---------------------------------------------------------------------------
# primitives
# ---------------------------------------------------------------------------
static func sb(cv: CanvasItem, rect: Rect2, bg: Color, border: Color = Color.TRANSPARENT, bw: int = 1, radius: int = 3, shadow: Color = Color.TRANSPARENT, shadow_size: int = 0) -> void:
	var s = StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(bw)
	s.set_corner_radius_all(radius)
	s.anti_aliasing = true
	if shadow.a > 0.0:
		s.shadow_color = shadow
		s.shadow_size = shadow_size
	cv.draw_style_box(s, rect)


static func tl(cv: CanvasItem, font: Font, text: String, left: float, cy: float, size: float, col: Color) -> float:
	var fs = int(round(size))
	var base = Vector2(left, cy + (font.get_ascent(fs) - font.get_descent(fs)) * 0.5)
	cv.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
	return font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x


static func t_right(cv: CanvasItem, font: Font, text: String, right: float, cy: float, size: float, col: Color) -> float:
	var fs = int(round(size))
	var w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var base = Vector2(right - w, cy + (font.get_ascent(fs) - font.get_descent(fs)) * 0.5)
	cv.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
	return w


static func tc(cv: CanvasItem, font: Font, text: String, center_x: float, cy: float, size: float, col: Color) -> float:
	var fs = int(round(size))
	var w = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var base = Vector2(center_x - w * 0.5, cy + (font.get_ascent(fs) - font.get_descent(fs)) * 0.5)
	cv.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
	return w


static func t_outline(cv: CanvasItem, font: Font, text: String, left: float, cy: float, size: float, col: Color, outline: int, ocol: Color = Color(0.02, 0.015, 0.02, 0.9)) -> void:
	var fs = int(round(size))
	var base = Vector2(left, cy + (font.get_ascent(fs) - font.get_descent(fs)) * 0.5)
	cv.draw_string_outline(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, outline, ocol)
	cv.draw_string(font, base, text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)


static func dashed(cv: CanvasItem, a: Vector2, b: Vector2, dash: float, gap: float, offset: float, col: Color, width: float) -> void:
	var total := a.distance_to(b)
	if total < 0.5:
		return
	var dir := (b - a) / total
	var period := dash + gap
	var d := -fposmod(offset, period)
	while d < total:
		var s0: float = max(0.0, d)
		var s1: float = min(total, d + dash)
		if s1 > s0:
			cv.draw_line(a + dir * s0, a + dir * s1, col, width, false)
		d += period


static func wrap_text(font: Font, text: String, size: float, max_w: float) -> Array:
	var lines: Array = []
	var fs = int(round(size))
	var cur = ""
	for i in range(text.length()):
		var ch = text.substr(i, 1)
		if ch == "\n":
			lines.append(cur)
			cur = ""
			continue
		var test = cur + ch
		if cur != "" and font.get_string_size(test, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > max_w:
			lines.append(cur)
			cur = ch
		else:
			cur = test
	if cur != "" or lines.is_empty():
		lines.append(cur)
	return lines


static func diamond(cv: CanvasItem, c: Vector2, rx: float, ry: float, col: Color) -> void:
	cv.draw_colored_polygon(PackedVector2Array([c + Vector2(0, -ry), c + Vector2(rx, 0), c + Vector2(0, ry), c + Vector2(-rx, 0)]), col)


static func kbd(cv: CanvasItem, g, key: String, x: float, cy: float, fs: float = 10.0) -> float:
	var f: Font = g.font_mono
	var kfs = int(round(fs))
	var w: float = f.get_string_size(key, HORIZONTAL_ALIGNMENT_LEFT, -1, kfs).x + 12.0
	var h = fs + 8.0
	sb(cv, Rect2(x, cy - h * 0.5, w, h), Color(0.01, 0.01, 0.01, 0.58), Color(0.85, 0.7, 0.45, 0.42), 1, 3)
	tc(cv, f, key, x + w * 0.5, cy, fs, Color("f2d79e"))
	return w


static func key_icon(cv: CanvasItem, g, kind: String, center: Vector2, r: float, active: bool = true) -> void:
	# circular glyph used on guide cards and skill slot icons
	var dark = Color(0.05, 0.035, 0.05, 0.95)
	cv.draw_circle(center, r, dark)
	cv.draw_arc(center, r, 0.0, TAU, 28, Color(0.8, 0.64, 0.4, 0.65), 1.6, false)
	if kind == "shield" or kind == "shoot":
		# shield silhouette
		var s = r * 0.62
		cv.draw_colored_polygon(PackedVector2Array([center + Vector2(0, -s), center + Vector2(s * 0.8, -s * 0.62), center + Vector2(s * 0.76, s * 0.15), center + Vector2(0, s * 0.95), center + Vector2(-s * 0.76, s * 0.15), center + Vector2(-s * 0.8, -s * 0.62)]), Color("f6d489") if active else Color("8d7b62"))
		diamond(cv, center + Vector2(0, 0), s * 0.3, s * 0.42, Color("7b4a16") if active else Color("514434"))
	elif kind == "dash":
		for k in range(3):
			var yy = center.y - r * 0.34 + float(k) * r * 0.34
			cv.draw_line(Vector2(center.x - r * 0.6 + float(k) * r * 0.12, yy), Vector2(center.x - r * 0.05, yy), Color("a9eef6") if active else Color("77898f"), 2.0, false)
		cv.draw_colored_polygon(PackedVector2Array([center + Vector2(r * 0.05, -r * 0.52), center + Vector2(r * 0.6, 0), center + Vector2(r * 0.05, r * 0.52), center + Vector2(-r * 0.12, r * 0.3), center + Vector2(r * 0.2, 0), center + Vector2(-r * 0.12, -r * 0.3)]), Color("b9f5fb") if active else Color("88989c"))
	elif kind == "gold":
		var pts = PackedVector2Array()
		for k in range(16):
			var a = -PI * 0.5 + float(k) * TAU / 16.0
			var rr = (r * 0.72) if k % 2 == 0 else (r * 0.26)
			pts.append(center + Vector2(cos(a), sin(a)) * rr)
		cv.draw_colored_polygon(pts, Color("ffd879") if active else Color("8a775d"))
		cv.draw_circle(center, r * 0.15, Color("7a4a12"))
	elif kind == "block":
		var pts2 = PackedVector2Array([center + Vector2(0, -r * 0.6), center + Vector2(r * 0.55, -r * 0.38), center + Vector2(r * 0.48, r * 0.18), center + Vector2(0, r * 0.66), center + Vector2(-r * 0.48, r * 0.18), center + Vector2(-r * 0.55, -r * 0.38)])
		cv.draw_colored_polygon(pts2, Color("f2cf8a") if active else Color("857866"))
		diamond(cv, center, r * 0.2, r * 0.28, Color("6f4314") if active else Color("5d5243"))
	elif kind == "skull":
		cv.draw_circle(center + Vector2(0, -r * 0.12), r * 0.46, Color("f2a6a6") if active else Color("8b7e7e"))
		cv.draw_rect(Rect2(center.x - r * 0.26, center.y + r * 0.12, r * 0.52, r * 0.34), Color("f2a6a6") if active else Color("8b7e7e"))
		cv.draw_circle(center + Vector2(-r * 0.18, -r * 0.15), r * 0.11, Color("291317"))
		cv.draw_circle(center + Vector2(r * 0.18, -r * 0.15), r * 0.11, Color("291317"))
	elif kind == "guard":
		# tower shield + spear
		cv.draw_colored_polygon(PackedVector2Array([center + Vector2(-r * 0.42, -r * 0.45), center + Vector2(r * 0.05, -r * 0.55), center + Vector2(r * 0.05, r * 0.45), center + Vector2(-r * 0.42, r * 0.28)]), Color("d9a55c"))
		cv.draw_line(center + Vector2(r * 0.26, r * 0.6), center + Vector2(r * 0.62, -r * 0.62), Color("ffe6ae"), 2.4, false)
		cv.draw_colored_polygon(PackedVector2Array([center + Vector2(r * 0.62, -r * 0.66), center + Vector2(r * 0.76, -r * 0.92), center + Vector2(r * 0.5, -r * 0.72)]), Color("ffe6ae"))
	elif kind == "mouse":
		sb(cv, Rect2(center.x - r * 0.33, center.y - r * 0.55, r * 0.66, r * 1.1), Color(0.07, 0.1, 0.12, 0.65), Color("9fe3ee"), 2, int(r * 0.34))
		cv.draw_line(center + Vector2(-r * 0.33, -r * 0.16), center + Vector2(r * 0.33, -r * 0.16), Color("9fe3ee"), 1.6, false)
		cv.draw_line(center + Vector2(0, -r * 0.55), center + Vector2(0, -r * 0.16), Color("9fe3ee"), 1.6, false)
		cv.draw_colored_polygon(PackedVector2Array([center + Vector2(0, -r * 0.5), center + Vector2(-r * 0.26, -r * 0.16), center + Vector2(r * 0.26, -r * 0.16)]), Color("9fe3ee"))


# ---------------------------------------------------------------------------
# button helpers (register click rects)
# ---------------------------------------------------------------------------
static func primary_button(cv: CanvasItem, g, id: String, rect: Rect2, label: String, fs: float = 17.0, icon_kind: String = "shield") -> void:
	g.click_rects[id] = rect
	var hov = rect.has_point(g.mouse_pos)
	var press = hov and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
	var off = Vector2(0, 1.5) if press else Vector2.ZERO
	var r = Rect2(rect.position + off, rect.size)
	# outer glow
	if hov:
		cv.draw_rect(Rect2(r.position.x - 4.0, r.position.y - 4.0, r.size.x + 8.0, r.size.y + 8.0), Color(0.95, 0.78, 0.46, 0.12))
	sb(cv, r, Color(0.045, 0.032, 0.02, 0.95), Color("ffe9b8"), 2, 4)
	var inner = Rect2(r.position.x + 2.0, r.position.y + 2.0, r.size.x - 4.0, r.size.y - 4.0)
	var top = Color("f6dda2") if not hov else Color("ffedc2")
	var mid = Color("d5aa64") if not hov else Color("eac27e")
	var bot = Color("9f7338") if not hov else Color("b68644")
	cv.draw_rect(Rect2(inner.position.x, inner.position.y, inner.size.x, inner.size.y * 0.45), top)
	cv.draw_rect(Rect2(inner.position.x, inner.position.y + inner.size.y * 0.45, inner.size.x, inner.size.y * 0.3), mid)
	cv.draw_rect(Rect2(inner.position.x, inner.position.y + inner.size.y * 0.75, inner.size.x, inner.size.y * 0.25), bot)
	# subtle shine sweep
	var sweep_x = fposmod(g.clock * 85.0, inner.size.x + 120.0) - 60.0
	cv.draw_colored_polygon(PackedVector2Array([
		Vector2(inner.position.x + min(inner.size.x, max(0.0, sweep_x)), inner.position.y),
		Vector2(inner.position.x + min(inner.size.x, max(0.0, sweep_x + 28.0)), inner.position.y),
		Vector2(inner.position.x + min(inner.size.x, max(0.0, sweep_x + 6.0)), inner.end.y),
		Vector2(inner.position.x + min(inner.size.x, max(0.0, sweep_x - 22.0)), inner.end.y)
	]), Color(1, 0.98, 0.9, 0.10))
	var txt_col = Color("211407")
	var text_w: float = g.font_bold.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x
	var icon_w = 26.0
	var total = text_w + icon_w
	var tx = r.position.x + (r.size.x - total) * 0.5
	tc(cv, g.font_bold, label, tx + text_w * 0.5, r.position.y + r.size.y * 0.5 - 0.5, fs, txt_col)
	# tiny shield glyph at right of label
	key_icon_dark(cv, Vector2(tx + text_w + icon_w * 0.5, r.position.y + r.size.y * 0.5), 10.0)


static func key_icon_dark(cv: CanvasItem, c: Vector2, s: float) -> void:
	cv.draw_colored_polygon(PackedVector2Array([c + Vector2(0, -s), c + Vector2(s * 0.8, -s * 0.62), c + Vector2(s * 0.76, s * 0.15), c + Vector2(0, s * 0.95), c + Vector2(-s * 0.76, s * 0.15), c + Vector2(-s * 0.8, -s * 0.62)]), Color(0.12, 0.07, 0.03, 0.95))
	diamond(cv, c, s * 0.3, s * 0.42, Color(0.93, 0.78, 0.5, 0.9))


static func endless_button(cv: CanvasItem, g, id: String, rect: Rect2) -> void:
	g.click_rects[id] = rect
	var hov = rect.has_point(g.mouse_pos)
	var press = hov and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
	var r = Rect2(rect.position + (Vector2(0, 1.5) if press else Vector2.ZERO), rect.size)
	if hov:
		cv.draw_rect(Rect2(r.position.x - 4.0, r.position.y - 4.0, r.size.x + 8.0, r.size.y + 8.0), Color(0.7, 0.5, 0.95, 0.12))
	sb(cv, r, Color(0.2, 0.12, 0.28, 0.97) if hov else Color(0.13, 0.08, 0.19, 0.95), Color("e2c6ff") if hov else Color(0.78, 0.6, 0.95, 0.7), 2, 4)
	cv.draw_rect(Rect2(r.position.x + 2.0, r.position.y + 2.0, r.size.x - 4.0, (r.size.y - 4.0) * 0.45), Color(0.75, 0.55, 1.0, 0.16 if hov else 0.1))
	var label = "無盡挑戰"
	var fs = 18.0
	var tw: float = g.font_bold.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x
	var iw = 30.0
	var tx = r.position.x + (r.size.x - tw - iw) * 0.5
	tl(cv, g.font_bold, label, tx, r.position.y + r.size.y * 0.5 - 0.5, fs, Color("fbf0ff") if hov else Color("ead6ff"))
	# infinity sign
	var c = Vector2(tx + tw + iw * 0.5 + 2.0, r.position.y + r.size.y * 0.5)
	var ic = Color("f3e6ff") if hov else Color("cfa8f5")
	cv.draw_arc(c + Vector2(-5, 0), 4.6, 0.0, TAU, 18, ic, 2.0, true)
	cv.draw_arc(c + Vector2(5, 0), 4.6, 0.0, TAU, 18, ic, 2.0, true)


static func ghost_button(cv: CanvasItem, g, id: String, rect: Rect2, label: String, fs: float = 14.0) -> void:
	g.click_rects[id] = rect
	var hov = rect.has_point(g.mouse_pos)
	var bg = Color(0.1, 0.08, 0.085, 0.92) if not hov else Color(0.17, 0.13, 0.12, 0.96)
	var border = Color(0.76, 0.62, 0.43, 0.5) if not hov else Color(0.96, 0.82, 0.6, 0.9)
	sb(cv, rect, bg, border, 1, 3)
	tc(cv, g.font_bold, label, rect.position.x + rect.size.x * 0.5, rect.position.y + rect.size.y * 0.5 - 0.5, fs, Color("e6d5b8") if not hov else Color("fff1d2"))


static func segmented(cv: CanvasItem, g, id_left: String, id_right: String, rect_left: Rect2, rect_right: Rect2) -> void:
	# frame behind both
	var frame = Rect2(rect_left.position.x - 2.0, rect_left.position.y - 2.0, rect_right.end.x - rect_left.position.x + 4.0, rect_left.size.y + 4.0)
	sb(cv, frame, Color(0.01, 0.01, 0.01, 0.55), Color(0.75, 0.61, 0.37, 0.36), 1, 3)
	var defs = [[id_left, rect_left, "左鍵行走", g.walk_button == MOUSE_BUTTON_LEFT], [id_right, rect_right, "右鍵行走", g.walk_button == MOUSE_BUTTON_RIGHT]]
	for item in defs:
		var id: String = item[0]
		var r: Rect2 = item[1]
		var label: String = item[2]
		var active: bool = item[3]
		g.click_rects[id] = r
		var hov = r.has_point(g.mouse_pos)
		if active:
			cv.draw_rect(r, Color("e2c184"))
			cv.draw_rect(Rect2(r.position.x, r.position.y, r.size.x, r.size.y * 0.45), Color("f2d8a3"))
			cv.draw_rect(r, Color(1, 0.96, 0.82, 0.65), false, 1.0)
			tc(cv, g.font_bold, label, r.position.x + r.size.x * 0.5, r.position.y + r.size.y * 0.5 - 0.5, 11.5, Color("211407"))
		else:
			if hov:
				cv.draw_rect(r, Color(1, 1, 1, 0.05))
			tc(cv, g.font_ui, label, r.position.x + r.size.x * 0.5, r.position.y + r.size.y * 0.5 - 0.5, 11.5, Color("d1c1a8") if hov else Color("a99b86"))


static func toggle_button(cv: CanvasItem, g, id: String, rect: Rect2, label_on: String, active_override = null, label_off: String = "關閉（靜音）") -> void:
	g.click_rects[id] = rect
	var active = (not g.muted) if active_override == null else bool(active_override)
	var hov = rect.has_point(g.mouse_pos)
	var border = Color(0.75, 0.61, 0.37, 0.38) if not hov else Color(0.96, 0.82, 0.58, 0.8)
	sb(cv, rect, Color(0.08, 0.065, 0.06, 0.86) if active else Color(0.03, 0.03, 0.035, 0.86), border, 1, 3)
	var label = label_on if active else label_off
	tc(cv, g.font_bold, label, rect.position.x + rect.size.x * 0.5, rect.position.y + rect.size.y * 0.5 - 0.5, 11.5, Color("dcbf8b") if active else Color("8d8172"))


# ===========================================================================
# HUD
# ===========================================================================
static func draw_hud(cv: CanvasItem, g) -> void:
	_draw_plaque(cv, g)
	_draw_boss_bar(cv, g)
	_draw_callout(cv, g)
	_draw_minimap_panel(cv, g)
	_draw_action_bar(cv, g)


# Cast bar under the arena centre while Q is held (as in the original: "throw shield").
static func draw_cast_bar(cv: CanvasItem, g) -> void:   # called every frame from screen_fx_node.gd
	var p = g.player
	if g.state != "playing" or not p.charging or p.dead:
		return
	var pr: float = clampf(float(p.charge) / CHARGE_TIME, 0.0, 1.0)
	var r = Rect2(654.0, 580.0, 292.0, 15.0)
	cv.draw_rect(Rect2(r.position.x - 2.0, r.position.y - 2.0, r.size.x + 4.0, r.size.y + 4.0), Color(0.02, 0.015, 0.01, 0.85))
	cv.draw_rect(r, Color(0.12, 0.09, 0.07, 0.9))
	var fw: float = r.size.x * pr
	cv.draw_rect(Rect2(r.position.x, r.position.y, fw, r.size.y), Color("e8742a"))
	cv.draw_rect(Rect2(r.position.x, r.position.y, fw, r.size.y * 0.45), Color("f9a65a"))
	if pr < 1.0:
		cv.draw_rect(Rect2(r.position.x + fw - 3.0, r.position.y, 3.0, r.size.y), Color(1.0, 0.92, 0.75, 0.9))
	else:
		cv.draw_rect(r, Color(1.0, 0.85, 0.55, 0.9), false, 1.2)
	for ex in [r.position.x - 7.0, r.end.x + 7.0]:
		var c = Vector2(ex, r.position.y + r.size.y * 0.5)
		cv.draw_line(c + Vector2(-5, -5), c + Vector2(5, 5), Color(0.85, 0.8, 0.72, 0.9), 2.0, false)
		cv.draw_line(c + Vector2(5, -5), c + Vector2(-5, 5), Color(0.85, 0.8, 0.72, 0.9), 2.0, false)
	tc(cv, g.font_bold, "盾牌投擲", r.position.x + r.size.x * 0.5, r.position.y + r.size.y * 0.5 - 0.5, 10.5, Color(1, 0.98, 0.94))


static func _hud_panel(cv: CanvasItem, rect: Rect2, accent: Color = C_GOLD) -> void:
	sb(cv, rect, Color(0.048, 0.038, 0.046, 0.9), Color(0.74, 0.59, 0.37, 0.32), 1, 3, Color(0, 0, 0, 0.36), 9)
	cv.draw_line(Vector2(rect.position.x + 12.0, rect.position.y), Vector2(rect.position.x + 48.0, rect.position.y), Color(accent.r, accent.g, accent.b, 0.92), 2.0)
	cv.draw_circle(Vector2(rect.position.x + 54.0, rect.position.y), 1.6, Color(accent.r, accent.g, accent.b, 0.8))


static func _draw_plaque(cv: CanvasItem, g) -> void:
	var r = Rect2(16, 14, 236, 80)
	_hud_panel(cv, r)
	# crest
	var c = Vector2(45, 43)
	cv.draw_circle(c, 21.0, Color(0.06, 0.045, 0.035, 0.95))
	cv.draw_arc(c, 21.0, 0.0, TAU, 32, Color(0.86, 0.72, 0.47, 0.78), 1.8, false)
	cv.draw_arc(c, 17.0, 0.0, TAU, 28, Color(0.05, 0.04, 0.03, 0.9), 3.0, false)
	tc(cv, g.font_serif, "IV", c.x, c.y - 0.5, 16.0, Color("efd59c"))
	tl(cv, g.font_ui, "ACT IV · 毀滅城堡", 74, 26.0, 9.5, Color("a48b62"))
	tl(cv, g.font_bold, "深淵討伐", 74, 44.0, 18.5, Color("f2dfbb"))
	cv.draw_line(Vector2(27, 62), Vector2(241, 62), Color(0.84, 0.71, 0.46, 0.18), 1.0)
	tl(cv, g.font_ui, "討伐時間", 27, 78.0, 9.0, Color("93856f"))
	tl(cv, g.font_mono, g.format_time(g.elapsed) if g.state != "menu" else "00:00.0", 72, 77.5, 13.5, Color("ecd8b2"))
	if g.endless:
		t_right(cv, g.font_bold, "無盡挑戰", 241, 26.0, 9.5, Color("c9a2f0"))
	elif g.infinite_life:
		t_right(cv, g.font_bold, "無限生命", 241, 26.0, 9.5, Color("9fe3c8"))
	var ph_txt = "第二階段" if int(g.boss.phase) == 2 else "第一階段"
	t_right(cv, g.font_bold, ph_txt, 241, 77.5, 11.5, Color("ff9a86") if int(g.boss.phase) == 2 else Color("9fd4db"))


static func _draw_boss_bar(cv: CanvasItem, g) -> void:
	var b = g.boss
	var ph2: bool = int(b.phase) == 2 and b.state != "dying"
	# crest emblem
	var cc = Vector2(436, 42)
	cv.draw_circle(cc, 31.0, Color(0.055, 0.035, 0.07, 0.96))
	cv.draw_arc(cc, 31.0, 0.0, TAU, 36, Color("d4ad6a"), 2.4, false)
	cv.draw_arc(cc, 26.0, 0.0, TAU, 32, Color(0.04, 0.025, 0.06, 0.95), 4.0, false)
	# crystal inside crest
	var crystal_col = Color("ff9b7e") if ph2 else Color("a977e2")
	cv.draw_circle(cc, 21.0, Color(crystal_col.r * 0.48, crystal_col.g * 0.35, crystal_col.b * 0.52, 0.96))
	var glow_a: float = 0.18 + 0.1 * sin(g.clock * 4.0)
	cv.draw_circle(cc + Vector2(-5, -6), 11.0, Color(crystal_col.r, crystal_col.g, crystal_col.b, 0.42 + glow_a))
	diamond(cv, cc + Vector2(0, 3.0), 6.5, 12.5, Color(crystal_col.r, crystal_col.g, crystal_col.b, 0.95))
	diamond(cv, cc + Vector2(-2.0, 0.0), 2.3, 5.5, Color(1, 1, 1, 0.55))
	# crown ticks above gem
	for k in range(3):
		var px = cc.x - 10.0 + float(k) * 10.0
		cv.draw_colored_polygon(PackedVector2Array([Vector2(px - 3.0, cc.y - 10.0), Vector2(px, cc.y - 20.0 - (3.0 if k == 1 else 0.0)), Vector2(px + 3.0, cc.y - 10.0)]), Color("f0cf8c"))

	# body
	var r = Rect2(458, 8, 704, 64)
	sb(cv, r, Color(0.075, 0.048, 0.04, 0.92), Color(0.82, 0.64, 0.38, 0.58), 1, 2, Color(0, 0, 0, 0.4), 8)
	# name
	var nx = 476.0
	nx += tl(cv, g.font_bold, "深淵守望者 ", nx, 23.0, 14.5, Color("e5cfa6"))
	nx += tl(cv, g.font_bold, "阿爾莫切", nx, 23.0, 15.0, Color("fff3d8"))
	tl(cv, g.font_ui, "Lv.60 最終首領", nx + 8.0, 23.5, 10.0, Color(0.85, 0.77, 0.65, 0.62))
	if g.endless:
		var unit_w: float = t_right(cv, g.font_ui, "次", 1148, 23.5, 11.5, Color("c7ad81"))
		var n_w: float = t_right(cv, g.font_mono, "%d" % int(g.stats.hits), 1148 - unit_w - 4.0, 23.0, 19.0, Color("e6c8ff"))
		t_right(cv, g.font_ui, "已擊中", 1148 - unit_w - n_w - 8.0, 23.5, 11.5, Color("c7ad81"))
	else:
		var hits_txt = "剩餘"
		var rem_w = t_right(cv, g.font_mono, "%d" % int(b.hp), 1148, 23.0, 19.0, Color("ffe3a3"))
		t_right(cv, g.font_ui, "擊", 1148, 23.5, 11.5, Color("c7ad81"))
		t_right(cv, g.font_ui, hits_txt, 1148 - rem_w - 13.0, 23.5, 11.5, Color("c7ad81"))

	# health bar
	var bar = Rect2(476, 32, 668, 17)
	cv.draw_rect(bar, Color(0.06, 0.03, 0.035, 0.96))
	var ratio: float = float(int(b.hp)) / 2.0
	if ratio > 0.0:
		var fw: float = bar.size.x * ratio
		cv.draw_rect(Rect2(bar.position.x, bar.position.y, fw, bar.size.y), Color("c74648") if ph2 else Color("d29a4c"))
		cv.draw_rect(Rect2(bar.position.x, bar.position.y, fw, bar.size.y * 0.46), Color("f3a25f") if ph2 else Color("f5d88f"))
		cv.draw_rect(Rect2(bar.position.x, bar.position.y + bar.size.y * 0.72, fw, bar.size.y * 0.28), Color(0.42, 0.15, 0.08, 0.38))
		cv.draw_rect(Rect2(bar.position.x + fw - 4.0, bar.position.y, 4.0, bar.size.y), Color(1, 0.97, 0.86, 0.55))
		# sheen sweep
		var sx = bar.position.x + fposmod(g.clock * 118.0, fw + 90.0) - 50.0
		var x0: float = max(bar.position.x, sx)
		var x1: float = min(bar.position.x + fw, sx + 28.0)
		if x1 > x0:
			cv.draw_colored_polygon(PackedVector2Array([Vector2(x0, bar.position.y), Vector2(x1, bar.position.y), Vector2(x1 - 7.0, bar.end.y), Vector2(x0 - 7.0, bar.end.y)]), Color(1, 1, 1, 0.18))
	cv.draw_rect(bar, Color(0.9, 0.75, 0.49, 0.72), false, 1.4)
	# centre divider
	cv.draw_line(Vector2(bar.position.x + bar.size.x * 0.5, bar.position.y - 4.0), Vector2(bar.position.x + bar.size.x * 0.5, bar.end.y + 4.0), Color(0.06, 0.045, 0.035, 0.96), 3.0, false)
	cv.draw_line(Vector2(bar.position.x + bar.size.x * 0.5, bar.position.y - 3.0), Vector2(bar.position.x + bar.size.x * 0.5, bar.end.y + 3.0), Color(0.88, 0.72, 0.46, 0.62), 1.0, false)
	diamond(cv, Vector2(bar.position.x - 3.0, bar.position.y + 8.5), 4.2, 4.2, Color("e7c17d"))
	diamond(cv, Vector2(bar.end.x + 3.0, bar.position.y + 8.5), 4.2, 4.2, Color("e7c17d"))

	# footer
	tl(cv, g.font_ui, "弱點：深淵壁壘盾擊", 476, 61.0, 10.2, Color("a39077"))
	if g.endless:
		var lv: int = g.endless_level()
		var lv_txt: String = "・BOSS 加速 Lv.%d" % lv if lv > 0 else ""
		tc(cv, g.font_bold, "無盡挑戰・最佳 %d 次%s" % [int(g.best_endless), lv_txt], 810, 61.0, 10.5, Color("d6b8f2"))
	else:
		tc(cv, g.font_bold, "盾擊命中 %d / 2" % int(g.stats.hits), 810, 61.0, 10.5, Color("dcbf8b"))
	diamond(cv, Vector2(1038, 61.0), 3.4, 3.4, Color("de5461"))
	tl(cv, g.font_ui, "深淵凝視", 1046, 61.0, 10.2, Color("b18d90"))


static func _draw_callout(cv: CanvasItem, g) -> void:
	if g.state != "playing" or g.callout_text == "" or g.clock >= g.callout_until:
		return
	var remain: float = g.callout_until - g.clock
	var a: float = 1.0 if remain > 0.28 else clampf(remain / 0.28, 0.0, 1.0)
	var tone: Color = CALLOUT_TONES.get(g.callout_tone, CALLOUT_TONES["gold"])
	var fs = 14
	var tw: float = g.font_bold.get_string_size(g.callout_text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var w: float = tw + 64.0
	var h = 32.0
	var bx: float = clampf(800.0 - w * 0.5, 270.0, W - 270.0 - w)
	var by = 86.0
	sb(cv, Rect2(bx, by, w, h), Color(0.035, 0.027, 0.034, 0.94 * a), Color(tone.r, tone.g, tone.b, 0.62 * a), 1, 3)
	cv.draw_rect(Rect2(bx, by, 3.0, h), Color(tone.r, tone.g, tone.b, 0.95 * a))
	cv.draw_rect(Rect2(bx + w - 3.0, by, 3.0, h), Color(tone.r, tone.g, tone.b, 0.95 * a))
	diamond(cv, Vector2(bx + 24.0, by + h * 0.5), 4.6, 4.6, Color(tone.r, tone.g, tone.b, a))
	tc(cv, g.font_bold, g.callout_text, bx + w * 0.5 + 8.0, by + h * 0.5 - 0.5, fs, Color(1.0, 0.94, 0.83, a))


static func _mapped(pos: Vector2, sc: float, ox: float, oy: float) -> Vector2:
	return Vector2(ox + (pos.x - AX0) * sc, oy + (pos.y - AY0) * sc)


static func _draw_minimap_panel(cv: CanvasItem, g) -> void:
	# compact corner minimap (the hall fills most of the window now)
	var r = Rect2(1410, 14, 178, 136)
	_hud_panel(cv, r)
	tl(cv, g.font_bold, "深淵祭壇", r.position.x + 11.0, 27.0, 11.5, Color("e5d1ab"))
	var map_rect = Rect2(1418, 38, 162, 104)
	cv.draw_rect(map_rect, Color(0.035, 0.028, 0.034, 0.92))
	cv.draw_rect(map_rect, Color(0.76, 0.61, 0.37, 0.28), false, 1.0)
	# subtle grid
	for i in range(1, 5):
		cv.draw_line(Vector2(map_rect.position.x + float(i) * map_rect.size.x / 5.0, map_rect.position.y), Vector2(map_rect.position.x + float(i) * map_rect.size.x / 5.0, map_rect.end.y), Color(0.8, 0.65, 0.4, 0.05), 1.0)
		cv.draw_line(Vector2(map_rect.position.x, map_rect.position.y + float(i) * map_rect.size.y / 5.0), Vector2(map_rect.end.x, map_rect.position.y + float(i) * map_rect.size.y / 5.0), Color(0.8, 0.65, 0.4, 0.05), 1.0)

	var sc = 150.0 / AW
	var ox = 1424.0
	var oy = 90.0 - AH * sc * 0.5
	# room outline
	var rr = Rect2(ox, oy, AW * sc, AH * sc)
	cv.draw_rect(rr, Color(0.09, 0.062, 0.066, 0.96))
	cv.draw_rect(rr, Color(0.82, 0.66, 0.4, 0.58), false, 1.4)
	# ritual circles hint
	for item in [[0.36, 0.34, 25.0], [0.48, 0.62, 27.0], [0.67, 0.38, 30.0], [0.66, 0.7, 24.0], [0.27, 0.73, 18.0]]:
		var cp = Vector2(ox + float(item[0]) * rr.size.x, oy + float(item[1]) * rr.size.y)
		cv.draw_arc(cp, float(item[2]), 0.0, TAU, 20, Color(0.82, 0.25, 0.34, 0.34), 1.2, false)
		cv.draw_arc(cp, float(item[2]) * 0.55, 0.0, TAU, 16, Color(0.82, 0.25, 0.34, 0.26), 1.0, false)


	# guard stab lanes
	for gd in g.guards:
		if gd.state == "windup" or gd.state == "thrust":
			var gp: Vector2 = _mapped(Vector2(gd.x, gd.y), sc, ox, oy)
			var tp: Vector2 = _mapped(Vector2(gd.x, gd.y) + Vector2(gd.ix, gd.iy) * GUARD_REACH, sc, ox, oy)
			cv.draw_line(gp, tp, Color(0.96, 0.66, 0.35, 0.62), 5.0, false)
	# spear warning lanes
	for w in g.spear_warns:
		# same growth as the floor lane
		var grow: float = clampf((float(w.total) - float(w.timer)) / 1.35, 0.0, 1.0)
		var tip: Vector2 = w.entry + Vector2(w.dir) * float(w.chord) * grow
		cv.draw_line(_mapped(w.entry, sc, ox, oy), _mapped(tip, sc, ox, oy), Color(0.95, 0.2, 0.3, 0.85), 6.0, false)
	# flying lances
	for l in g.lances:
		var lp: Vector2 = _mapped(Vector2(l.x, l.y), sc, ox, oy)
		var ld: Vector2 = Vector2(l.dir.x, l.dir.y)
		cv.draw_line(lp - ld * 15.0, lp + ld * 7.0, Color(1.0, 0.9, 0.66, 0.92), 2.6, false)
	# guards
	for gd in g.guards:
		var gp2: Vector2 = _mapped(Vector2(gd.x, gd.y), sc, ox, oy)
		var gc = Color("c99758")
		var gr = 3.2
		if gd.state == "windup":
			gc = Color("ffc270")
			gr = 4.0
		elif gd.state == "thrust":
			gc = Color("fff0c0")
			gr = 4.4
		elif gd.state == "recover":
			gc = Color("8c7b68")
		cv.draw_circle(gp2, gr, gc)
		cv.draw_arc(gp2, gr, 0.0, TAU, 12, Color(0.05, 0.03, 0.03, 0.85), 1.0, false)
	# shurikens
	for sh in g.shurikens:
		if not sh.alive:
			continue
		var sp: Vector2 = _mapped(Vector2(sh.x, sh.y), sc, ox, oy)
		if sh.golden:
			cv.draw_circle(sp, 4.6, Color("ffe08a"))
			cv.draw_arc(sp, 8.0, 0.0, TAU, 16, Color(1.0, 0.9, 0.66, 0.72), 1.5, false)
		else:
			cv.draw_circle(sp, 1.9, Color(0.82, 0.88, 0.95, 0.88))
	# shield
	var s = g.shield
	if s.state == "ground":
		var sp2: Vector2 = _mapped(Vector2(s.x, s.y), sc, ox, oy)
		diamond(cv, sp2, 4.4, 4.4, Color("ffd674"))
		cv.draw_arc(sp2, 8.5 + 2.0 * sin(g.clock * 6.0), 0.0, TAU, 18, Color(1.0, 0.86, 0.5, 0.75), 1.5, false)
	elif s.state == "flying":
		var sp3: Vector2 = _mapped(Vector2(s.x, s.y), sc, ox, oy)
		var u = Vector2(s.vx, s.vy).normalized()
		cv.draw_line(sp3 - u * 12.0, sp3, Color(1.0, 0.86, 0.5, 0.6), 3.0, false)
		cv.draw_circle(sp3, 3.8, Color("ffe59e"))
	# boss danger + dot
	var b = g.boss
	if b.state != "dying":
		var bp: Vector2 = _mapped(Vector2(b.x, b.y), sc, ox, oy)
		var dr: float = (g.boss_hit_radius() + 12.0) * sc
		cv.draw_circle(bp, dr, Color(0.84, 0.18, 0.24, 0.14 if b.state != "spin" else 0.24))
		cv.draw_arc(bp, dr, 0.0, TAU, 24, Color(1.0, 0.42, 0.4, 0.86 if b.state == "spin" else 0.58), 2.0 if b.state == "spin" else 1.4, false)
		cv.draw_circle(bp, 6.0, Color(0.3, 0.08, 0.15, 0.98))
		cv.draw_circle(bp, 3.6, Color("ff7d60") if int(b.phase) == 2 else Color("c073ef"))
		cv.draw_arc(bp, 6.0, 0.0, TAU, 14, Color(1.0, 0.9, 0.72, 0.85), 1.2, false)
	# player arrow
	var p = g.player
	if not p.dead:
		var pp: Vector2 = _mapped(Vector2(p.x, p.y), sc, ox, oy)
		if s.state == "carried":
			diamond(cv, pp + Vector2(8, 8), 3.4, 3.4, Color("ffd674"))
		# manual rotated triangle
		var fa: float = p.facing
		var fdir = Vector2(cos(fa), sin(fa))
		var fn = Vector2(-fdir.y, fdir.x)
		var col = Color("ffd08a") if p.stun > 0.0 else Color("9ceff8")
		cv.draw_colored_polygon(PackedVector2Array([pp + fdir * 9.0, pp - fdir * 5.5 + fn * 5.2, pp - fdir * 2.4, pp - fdir * 5.5 - fn * 5.2]), col)
		cv.draw_polyline(PackedVector2Array([pp + fdir * 9.0, pp - fdir * 5.5 + fn * 5.2, pp - fdir * 2.4, pp - fdir * 5.5 - fn * 5.2, pp + fdir * 9.0]), Color(0.03, 0.1, 0.12, 0.95), 1.3, false)
	# compass
	tc(cv, g.font_serif, "N", map_rect.end.x - 14.0, map_rect.position.y + 13.0, 15.0, Color(0.93, 0.8, 0.57, 0.92))
	cv.draw_colored_polygon(PackedVector2Array([Vector2(map_rect.end.x - 14.0, map_rect.position.y + 23.0), Vector2(map_rect.end.x - 18.0, map_rect.position.y + 31.0), Vector2(map_rect.end.x - 10.0, map_rect.position.y + 31.0)]), Color(0.93, 0.8, 0.57, 0.82))


static func _objective_step(g) -> String:
	if g.state == "ending":
		return "深淵已封印！" if g.ending_kind == "victory" else "討伐失敗…"
	if g.state == "over":
		if g.result_kind == "endless":
			return "無盡挑戰結束"
		return "深淵已封印！" if g.result_kind == "victory" else "討伐失敗…"
	var b = g.boss
	if int(b.hp) <= 0:
		return "深淵已封印！"
	var p = g.player
	var s = g.shield
	if s.state == "flying":
		return "盾牌飛行中…命中 BOSS 即可削減壁壘"
	if s.state == "pending":
		return "盾牌即將落地…"
	if s.state == "ground":
		return "撿回盾牌，準備射出最後一擊" if int(b.hp) == 1 else "走到掉落的盾牌旁按 G 撿起"
	if s.state == "carried":
		if p.stun > 0.0:
			return "暈眩中…恢復後需重新按住 Q 集氣"
		if p.charging:
			if float(p.charge) >= CHARGE_TIME:
				return "已集滿 — 對準方向後放開 Q 射出"
			return "按住 Q 集氣中（%.1f / 0.5 秒）— 未集滿放開會取消" % minf(float(p.charge), CHARGE_TIME)
		if int(b.hp) == 1:
			return "按住 Q 集氣 0.5 秒，集滿後放開 Q 朝 BOSS 射出最後一擊"
		return "按住 Q 集氣 0.5 秒，集滿後放開 Q 朝游標方向射出"
	if g.gold.active:
		return "擋在黃金手裡劍的路徑前方，逼近時按 G 格擋"
	return "等待普通手裡劍飛行時隨機變成金黃色"


static func _draw_objective_panel(cv: CanvasItem, g) -> void:
	var x = 1354.0
	var y = 240.0
	var w = 230.0
	var step: String = _objective_step(g)
	var lines: Array = wrap_text(g.font_bold, step, 11.5, w - 44.0)
	var legend_h: float = 24.0 + float(COLOR_TIPS.size()) * 22.0 + 24.0
	var body_h: float = 108.0 + float(lines.size()) * 18.5 + 16.0 + legend_h
	var r = Rect2(x, y, w, body_h)
	_hud_panel(cv, r)
	tl(cv, g.font_bold, "討伐目標", x + 13.0, y + 18.0, 13.0, Color("ecd6a9"))
	t_right(cv, g.font_ui, "深淵壁壘", x + w - 13.0, y + 18.5, 9.0, Color("8d7a5b"))
	# progress box
	var pr = Rect2(x + 12.0, y + 32.0, w - 24.0, 56.0)
	var complete: bool = int(g.boss.hp) <= 0
	sb(cv, pr, Color(0.16, 0.125, 0.075, 0.56) if complete else Color(0.13, 0.105, 0.07, 0.5), Color(0.9, 0.74, 0.44, 0.42 if complete else 0.24), 1, 2)
	tl(cv, g.font_ui, "盾擊命中 BOSS", pr.position.x + 10.0, pr.position.y + 15.0, 10.0, Color("a69882"))
	var hit_txt: String = "%d" % int(g.stats.hits)
	var hw: float = tl(cv, g.font_mono, hit_txt, pr.position.x + 10.0, pr.position.y + 37.0, 25.0, Color("ffe5aa"))
	tl(cv, g.font_mono, " / 2", pr.position.x + 10.0 + hw, pr.position.y + 38.0, 14.0, Color("b8a37a"))
	# tiny shield icon at right of box
	key_icon(cv, g, "shield", Vector2(pr.end.x - 28.0, pr.position.y + 28.0), 17.0, complete or int(g.stats.hits) > 0)
	# divider + step
	var sy = pr.end.y + 12.0
	cv.draw_line(Vector2(x + 13.0, sy), Vector2(x + w - 13.0, sy), Color(1, 1, 1, 0.07), 1.0)
	var dy = sy + 17.0
	diamond(cv, Vector2(x + 20.0, dy), 3.4, 3.4, Color("f2bf6e"))
	for ln_txt in lines:
		tl(cv, g.font_bold, ln_txt, x + 30.0, dy, 11.5, Color("eadfcc"))
		dy += 18.5
	# legend
	dy += 6.0
	cv.draw_line(Vector2(x + 13.0, dy - 8.0), Vector2(x + w - 13.0, dy - 8.0), Color(1, 1, 1, 0.07), 1.0)
	dy += 10.0
	for tip in COLOR_TIPS:
		var kw: float = kbd(cv, g, String(tip[0]), x + 14.0, dy, 9.5)
		tl(cv, g.font_ui, String(tip[1]), x + 18.0 + kw, dy, 10.2, Color("a79a86"))
		dy += 22.0
	dy += 2.0
	tl(cv, g.font_bold, "頭頂「你」＝你的角色", x + 14.0, dy, 10.2, Color("8fe4ec"))


static func _draw_action_bar(cv: CanvasItem, g) -> void:
	var p = g.player
	var s = g.shield
	var bar = Rect2(436, 826, 728, 66)
	sb(cv, bar, Color(0.045, 0.036, 0.044, 0.95), Color(0.76, 0.61, 0.37, 0.5), 1, 4, Color(0, 0, 0, 0.5), 10)
	cv.draw_line(Vector2(bar.position.x - 56.0, bar.position.y + 33.0), Vector2(bar.position.x - 8.0, bar.position.y + 33.0), Color(0.84, 0.7, 0.45, 0.42), 1.0)
	cv.draw_line(Vector2(bar.end.x + 8.0, bar.position.y + 33.0), Vector2(bar.end.x + 56.0, bar.position.y + 33.0), Color(0.84, 0.7, 0.45, 0.42), 1.0)

	# ---- central bulwark orb ----
	var cc = Vector2(474, 852)
	var core_state = "none"
	if s.state == "ground":
		core_state = "ground"
	elif s.state == "flying":
		core_state = "flying"
	elif s.state == "carried":
		core_state = "aiming" if p.charging else "has"
	var pulse: float = 0.5 + 0.5 * sin(g.clock * (5.0 if core_state == "aiming" else 2.6))
	if core_state != "none":
		cv.draw_circle(cc, 28.0 + 4.0 * pulse, Color(1.0, 0.82, 0.46, 0.13 + 0.1 * pulse))
	cv.draw_circle(cc, 25.0, Color(0.055, 0.048, 0.058, 0.98))
	cv.draw_arc(cc, 25.0, 0.0, TAU, 30, Color(0.58, 0.48, 0.31, 0.7), 1.8, false)
	key_icon(cv, g, "shield", cc, 22.0, core_state != "none")
	if core_state == "aiming":
		cv.draw_arc(cc, 27.0, 0.0, TAU, 30, Color(1, 0.98, 0.9, 0.9), 2.0, false)
	tc(cv, g.font_bold, "深淵壁壘", cc.x, 884.0, 9.5, Color("f6d691") if core_state != "none" else Color("a39173"))

	# ---- slots ----
	# dash: x 508..714 ; Q: 722..928 ; G: 936..1142
	_draw_slot(cv, g, "dash", Rect2(508, 831, 206, 56), p, s, core_state)
	_draw_slot(cv, g, "q", Rect2(722, 831, 206, 56), p, s, core_state)
	_draw_slot(cv, g, "g", Rect2(936, 831, 206, 56), p, s, core_state)


static func _draw_slot(cv: CanvasItem, g, kind: String, rect: Rect2, p, s, core_state: String) -> void:
	var t: float = g.clock
	var jolt: float = float(g.jolt_timers.get("slot_" + kind, 0.0))
	var jx: float = sin(t * 70.0) * 3.0 * clampf(jolt / 0.3, 0.0, 1.0)
	var r = Rect2(rect.position.x + jx, rect.position.y, rect.size.x, rect.size.y)
	var accent = Color(0.5, 0.86, 0.92)
	var hot = false
	var alert = false
	var locked = false
	var bg_col = Color(0.07, 0.06, 0.07, 0.86)
	var border_col = Color(1, 1, 1, 0.08)
	var name_txt = ""
	var status_txt = ""
	var key_txt = ""
	var icon_kind = ""
	var icon_active = true
	var icon_col = Color("9fe3ee")

	if kind == "dash":
		name_txt = "短距衝刺"
		key_txt = "SPACE"
		icon_kind = "dash"
		var cooling: bool = float(p.dash_cd) > 0.001
		if p.stun > 0.0:
			status_txt = "暈眩中無法使用"
		elif p.charging:
			status_txt = "集氣中無法移動"
		elif cooling:
			status_txt = "冷卻 %.1f 秒" % float(p.dash_cd)
		else:
			status_txt = "就緒"
		icon_active = not cooling and p.stun <= 0.0 and not p.charging
		hot = icon_active
		icon_col = Color("9fe3ee")
	elif kind == "q":
		name_txt = "集氣射擊"
		key_txt = "Q"
		icon_kind = "shoot"
		if s.state == "carried":
			if p.stun > 0.0:
				status_txt = "暈眩中・恢復後重新按住"
				locked = true
			elif p.charging:
				status_txt = ("已集滿・放開 Q" if float(p.charge) >= CHARGE_TIME else "集氣中 %.1f / 0.5 秒" % minf(float(p.charge), CHARGE_TIME))
				hot = true
				alert = true
				icon_active = true
			else:
				status_txt = "按住 Q 集氣 0.5 秒"
				hot = true
				icon_active = true
		elif s.state == "flying":
			status_txt = "盾牌飛行中…"
			locked = true
			icon_active = false
		elif s.state == "ground" or s.state == "pending":
			status_txt = "先去撿回掉落的盾牌" if s.state == "ground" else "盾牌即將落地…"
			locked = true
			icon_active = false
		else:
			status_txt = "需先取得深淵壁壘"
			locked = true
			icon_active = false
		icon_col = Color("ffe4a3")
	elif kind == "g":
		name_txt = "格擋"
		key_txt = "G"
		icon_kind = "block"
		if p.stun > 0.0:
			status_txt = "暈眩中無法格擋"
		elif float(p.blocking_t) > 0.0:
			status_txt = "格擋判定中…"
			hot = true
			alert = true
		elif float(p.block_lock) > 0.0:
			status_txt = "準備中…"
		elif g.gold.active:
			status_txt = "黃金手裡劍出現！按 G 格擋"
			alert = true
		else:
			status_txt = "擋下黃金手裡劍"
		icon_active = p.stun <= 0.0
		icon_col = Color("f6d38e")

	if hot:
		bg_col = Color(0.24, 0.18, 0.07, 0.62)
		border_col = Color(0.96, 0.8, 0.42, 0.55)
	if alert:
		var pa: float = 0.5 + 0.5 * sin(t * 8.0)
		border_col = Color(1.0, 0.86, 0.5, 0.55 + 0.4 * pa)
		bg_col = Color(0.25, 0.17, 0.06, 0.6 + 0.1 * pa)
	sb(cv, r, bg_col, border_col, 1, 3)
	# icon circle
	var ic = Vector2(r.position.x + 30.0, r.position.y + 28.0)
	cv.draw_circle(ic, 21.0, Color(0.055, 0.06, 0.07, 0.95))
	cv.draw_arc(ic, 21.0, 0.0, TAU, 28, Color(0.86, 0.72, 0.45, 0.72) if not locked else Color(0.5, 0.46, 0.4, 0.55), 1.8, false)
	if locked:
		key_icon(cv, g, icon_kind, ic, 18.0, false)
	else:
		key_icon(cv, g, icon_kind, ic, 18.0, icon_active)
	# cooldown sweeps / charge arcs
	if kind == "dash" and float(p.dash_cd) > 0.001:
		var frac: float = clampf(float(p.dash_cd) / 6.0, 0.0, 1.0)
		cv.draw_arc(ic, 21.0, -PI * 0.5, -PI * 0.5 + TAU * frac, 28, Color(0.04, 0.03, 0.05, 0.86), 5.0, false)
		cv.draw_arc(ic, 21.0, -PI * 0.5, -PI * 0.5 + TAU * frac, 28, Color(0.64, 0.86, 0.92, 0.85), 2.0, false)
		tc(cv, g.font_mono, "%.1f" % float(p.dash_cd), ic.x, ic.y, 14.0, Color("ffffff"))
	elif kind == "q" and p.charging:
		var pr: float = clampf(float(p.charge) / CHARGE_TIME, 0.0, 1.0)
		cv.draw_arc(ic, 21.0, -PI * 0.5, -PI * 0.5 + TAU * pr, 28, Color(1.0, 0.86, 0.5, 0.95), 4.0, false)
		cv.draw_arc(ic, 21.0, -PI * 0.5, -PI * 0.5 + TAU * pr, 28, Color(1.0, 0.98, 0.88, 0.85), 1.4, false)
		tc(cv, g.font_mono, "%.1f" % float(p.charge), ic.x, ic.y + 0.5, 11.0, Color("fff7e2"))
	# texts
	var tx = r.position.x + 58.0
	tl(cv, g.font_bold, name_txt, tx, r.position.y + 18.0, 12.5, Color("fff1cd") if hot else Color("eee2cf"))
	tl(cv, g.font_ui, status_txt, tx, r.position.y + 36.5, 10.5, Color("f3cf8c") if (hot or alert) else (Color("91877a") if locked else Color("b3a793")))
	# keycap at top right
	var kfs = 9.5
	var kw: float = g.font_mono.get_string_size(key_txt, HORIZONTAL_ALIGNMENT_LEFT, -1, int(kfs)).x + 10.0
	var kr = Rect2(r.end.x - kw - 7.0, r.position.y + 5.0, kw, 17.0)
	sb(cv, kr, Color(0.01, 0.01, 0.01, 0.6), Color(0.85, 0.7, 0.45, 0.42), 1, 3)
	tc(cv, g.font_mono, key_txt, kr.position.x + kr.size.x * 0.5, kr.position.y + kr.size.y * 0.5 - 0.5, kfs, Color("f2d79e"))


# ===========================================================================
# overlay states
# ===========================================================================
static func draw_overlays(cv: CanvasItem, g) -> void:
	if g.state == "menu":
		_draw_menu(cv, g)
	elif g.state == "paused":
		_draw_pause(cv, g)
	elif g.state == "over":
		_draw_result(cv, g)


static func _draw_menu(cv: CanvasItem, g) -> void:
	cv.draw_rect(Rect2(0, 0, W, H), Color(0.012, 0.009, 0.014, 0.56))
	# darken only the left text zone & right guide zone slightly more
	cv.draw_rect(Rect2(0, 0, 690, H), Color(0.012, 0.009, 0.014, 0.25))

	# ---------------- left column ----------------
	var lx = 82.0
	var crest = Vector2(108, 103)
	cv.draw_circle(crest, 23.0, Color(0.06, 0.045, 0.035, 0.92))
	cv.draw_arc(crest, 23.0, 0.0, TAU, 32, Color(0.86, 0.72, 0.47, 0.8), 1.8, false)
	cv.draw_arc(crest, 18.0, 0.0, TAU, 28, Color(0.05, 0.04, 0.03, 0.9), 3.0, false)
	tc(cv, g.font_serif, "IV", crest.x, crest.y - 0.5, 18.0, Color("efd59c"))
	tl(cv, g.font_ui, "LOST ARK · 單人試煉", 144, 90.0, 10.0, Color("9b8259"))
	tl(cv, g.font_bold, "第四幕：毀滅城堡", 144, 109.0, 15.5, Color("d8bf94"))

	# big title
	t_outline(cv, g.font_serif, "深淵守望者", lx + 2.0, 169.0, 39.0, Color(0.43, 0.33, 0.2, 0.65), 6, Color(0, 0, 0, 0))
	tc(cv, g.font_serif, "深淵守望者", lx + 2.0 + g.font_serif.get_string_size("深淵守望者", HORIZONTAL_ALIGNMENT_LEFT, -1, 39).x * 0.5, 169.0, 39.0, Color("e8d8bf"))
	tl(cv, g.font_serif, "阿爾莫切", lx - 2.0 + 4.0, 270.0 + 5.0, 104.0, Color(0.02, 0.012, 0.01, 0.72))
	t_outline(cv, g.font_serif, "阿爾莫切", lx - 2.0, 270.0, 104.0, Color(0.52, 0.36, 0.17, 0.55), 3, Color(0, 0, 0, 0))
	# gold gradient text by repeated fills clipped to top/bottom halves is complex; solid warm gold + highlight
	tl(cv, g.font_serif, "阿爾莫切", lx - 2.0, 270.0, 104.0, Color("e7c489"))
	# re-draw upper part in lighter gold using a clip
	tl(cv, g.font_serif, "阿爾莫切", lx - 2.0, 270.0, 104.0, Color("e7c489"))

	var lore1 = "城堡深處的祭壇仍在低語。擋下黃金色的手裡劍，奪取「深淵壁壘」，"
	var lore2 = "以盾為刃，擊碎守望者的護甲。"
	tl(cv, g.font_ui, lore1, lx, 356.0, 14.5, Color("b4a590"))
	tl(cv, g.font_ui, lore2, lx, 382.0, 14.5, Color("b4a590"))

	# start button
	primary_button(cv, g, "start", Rect2(84, 426, 256, 58), "開始討伐", 19.0)
	endless_button(cv, g, "start_endless", Rect2(352, 426, 202, 58))
	var sx = 86.0
	sx += tl(cv, g.font_ui, "標準：BOSS 需以盾牌命中 ", sx, 506.0, 11.5, Color("a4957f"))
	sx += tl(cv, g.font_bold, "2 次", sx, 506.0, 12.5, Color("f2d193"))
	tl(cv, g.font_ui, "　無盡：一直打到倒下，看能命中幾次", sx, 506.0, 11.5, Color("a4957f"))

	# settings panel (shifted down to make room for the mode line)
	var dy := 24.0
	var sp = Rect2(84, 506 + dy, 470, 128)
	sb(cv, sp, Color(0.045, 0.036, 0.044, 0.84), Color(0.75, 0.6, 0.38, 0.26), 1, 3)
	tl(cv, g.font_ui, "行走滑鼠鍵", 102, 529.0 + dy, 12.0, Color("c7b8a1"))
	segmented(cv, g, "walk_left", "walk_right", Rect2(350, 513 + dy, 96, 32), Rect2(446, 513 + dy, 96, 32))
	cv.draw_line(Vector2(102, 553 + dy), Vector2(536, 553 + dy), Color(1, 1, 1, 0.07), 1.0)
	tl(cv, g.font_ui, "音效", 102, 572.0 + dy, 12.0, Color("c7b8a1"))
	toggle_button(cv, g, "menu_sound", Rect2(442, 556 + dy, 100, 32), "開啟")
	cv.draw_line(Vector2(102, 590 + dy), Vector2(536, 590 + dy), Color(1, 1, 1, 0.07), 1.0)
	tl(cv, g.font_ui, "無限生命（練習用・無盡模式不適用）", 102, 609.0 + dy, 12.0, Color("c7b8a1"))
	toggle_button(cv, g, "menu_inf", Rect2(442, 593 + dy, 100, 32), "開啟", g.infinite_life, "關閉")

	# best
	var best_txt = "—" if g.best_time < 0.0 else g.format_time(g.best_time)
	var bx = 86.0
	bx += tl(cv, g.font_ui, "最佳通關時間", bx, 658.0 + dy, 11.5, Color("8d806d")) + 10.0
	bx += tl(cv, g.font_mono, best_txt, bx, 657.5 + dy, 13.5, Color("f0d192")) + 28.0
	bx += tl(cv, g.font_ui, "無盡最佳", bx, 658.0 + dy, 11.5, Color("8d806d")) + 10.0
	tl(cv, g.font_mono, ("%d 次" % int(g.best_endless)) if int(g.best_endless) > 0 else "—", bx, 657.5 + dy, 13.5, Color("d9b8f5"))

	# ---------------- right guide panel ----------------
	var gp = Rect2(846, 80, 700, 740)
	sb(cv, gp, Color(0.045, 0.037, 0.047, 0.93), Color(0.77, 0.62, 0.38, 0.42), 1, 3, Color(0, 0, 0, 0.5), 18)
	cv.draw_line(Vector2(gp.position.x, gp.position.y), Vector2(gp.position.x + 84.0, gp.position.y), Color("d7b372"), 2.0)
	cv.draw_line(Vector2(gp.end.x - 84.0, gp.end.y), Vector2(gp.end.x, gp.end.y), Color("d7b372"), 2.0)
	tl(cv, g.font_ui, "FIELD MANUAL", gp.position.x + 22.0, gp.position.y + 24.0, 9.5, Color("8f7954"))
	tl(cv, g.font_serif, "討伐指南", gp.position.x + 22.0, gp.position.y + 50.0, 26.0, Color("f0dfc0"))
	var tag_r = Rect2(gp.end.x - 118.0, gp.position.y + 32.0, 96.0, 24.0)
	sb(cv, tag_r, Color(0.02, 0.015, 0.02, 0.4), Color(0.77, 0.62, 0.38, 0.32), 1, 2)
	tc(cv, g.font_ui, "6 項必讀規則", tag_r.position.x + tag_r.size.x * 0.5, tag_r.position.y + 12.0, 10.0, Color("cdb68e"))
	cv.draw_line(Vector2(gp.position.x + 20.0, gp.position.y + 72.0), Vector2(gp.end.x - 20.0, gp.position.y + 72.0), Color(0.77, 0.62, 0.38, 0.22), 1.0)

	var card_w = 318.0
	var card_h = 178.0
	var gx = gp.position.x + 20.0
	var gy = gp.position.y + 86.0
	for i in range(GUIDE_CARDS.size()):
		var col_i: int = i % 2
		var row_i: int = i / 2
		var card = Rect2(gx + float(col_i) * (card_w + 14.0), gy + float(row_i) * (card_h + 10.0), card_w, card_h)
		var is_gold: bool = i >= 4
		sb(cv, card, Color(0.11, 0.08, 0.06, 0.5) if is_gold else Color(0.1, 0.085, 0.095, 0.5), Color(0.86, 0.71, 0.44, 0.26) if is_gold else Color(1, 1, 1, 0.075), 1, 2)
		var info: Array = GUIDE_CARDS[i]
		var ic_c = Vector2(card.position.x + 32.0, card.position.y + 32.0)
		cv.draw_circle(ic_c, 18.0, Color(info[4].r * 0.26, info[4].g * 0.26, info[4].b * 0.26, 0.72))
		cv.draw_arc(ic_c, 18.0, 0.0, TAU, 24, Color(info[4].r, info[4].g, info[4].b, 0.55), 1.5, false)
		key_icon(cv, g, String(info[3]), ic_c, 15.0, true)
		var hx = card.position.x + 60.0
		tl(cv, g.font_mono, String(info[0]), hx, card.position.y + 24.0, 10.5, Color("c29c60"))
		tl(cv, g.font_bold, String(info[1]), hx + 24.0, card.position.y + 24.0, 14.0, Color("f5dfb2") if is_gold else Color("eddfc8"))
		var body_lines: Array = wrap_text(g.font_ui, String(info[2]), 11.6, card.size.x - 74.0)
		var ly = card.position.y + 48.0
		for bl in body_lines:
			# highlight latin key hints visually by drawing plain line
			tl(cv, g.font_ui, bl, hx, ly, 11.6, Color("b9ab96"))
			ly += 18.5
	# footer
	var fy = gp.position.y + 86.0 + 3.0 * (card_h + 10.0) + 6.0
	cv.draw_line(Vector2(gp.position.x + 20.0, fy), Vector2(gp.end.x - 20.0, fy), Color(0.77, 0.62, 0.38, 0.2), 1.0)
	var fx = gp.position.x + 22.0
	var fyy = fy + 22.0
	fx += kbd(cv, g, "Esc", fx, fyy, 9.5) + 6.0
	fx += tl(cv, g.font_ui, "暫停・設定", fx, fyy, 10.5, Color("8f826f")) + 16.0
	fx += kbd(cv, g, "G", fx, fyy, 9.5) + 6.0
	fx += tl(cv, g.font_ui, "格擋", fx, fyy, 10.5, Color("8f826f")) + 16.0
	fx += kbd(cv, g, "Q", fx, fyy, 9.5) + 6.0
	fx += tl(cv, g.font_ui, "按住集氣・集滿放開射擊", fx, fyy, 10.5, Color("8f826f")) + 16.0
	fx += kbd(cv, g, "Space", fx, fyy, 9.5) + 6.0
	tl(cv, g.font_ui, "衝刺", fx, fyy, 10.5, Color("8f826f"))


static func _draw_pause(cv: CanvasItem, g) -> void:
	cv.draw_rect(Rect2(0, 0, W, H), Color(0.01, 0.008, 0.012, 0.72))
	var r = Rect2(462, 190, 676, 466)
	sb(cv, r, Color(0.055, 0.043, 0.055, 0.985), Color(0.78, 0.63, 0.39, 0.46), 1, 3, Color(0, 0, 0, 0.65), 28)
	cv.draw_line(Vector2(r.position.x, r.position.y), Vector2(r.position.x + 80.0, r.position.y), Color("d7b372"), 2.0)
	cv.draw_line(Vector2(r.end.x - 80.0, r.end.y), Vector2(r.end.x, r.end.y), Color("d7b372"), 2.0)
	tc(cv, g.font_ui, "討伐暫停", 800, r.position.y + 34.0, 11.0, Color("a4875a"))
	tc(cv, g.font_serif, "整備時刻", 800, r.position.y + 70.0, 36.0, Color("f1dfbe"))
	tc(cv, g.font_ui, "深呼吸。深淵不會消失，但會等你回來。", 800, r.position.y + 102.0, 13.0, Color("9f917d"))
	# settings
	var sbox = Rect2(r.position.x + 48.0, r.position.y + 124.0, r.size.x - 96.0, 124.0)
	sb(cv, sbox, Color(0.02, 0.015, 0.02, 0.4), Color(0.77, 0.62, 0.38, 0.22), 1, 2)
	tl(cv, g.font_ui, "行走滑鼠鍵", sbox.position.x + 16.0, sbox.position.y + 24.0, 12.0, Color("c7b8a1"))
	segmented(cv, g, "walk_left", "walk_right", Rect2(sbox.end.x - 214.0, sbox.position.y + 8.0, 96.0, 32.0), Rect2(sbox.end.x - 118.0, sbox.position.y + 8.0, 96.0, 32.0))
	cv.draw_line(Vector2(sbox.position.x + 16.0, sbox.position.y + 45.0), Vector2(sbox.end.x - 16.0, sbox.position.y + 45.0), Color(1, 1, 1, 0.07), 1.0)
	tl(cv, g.font_ui, "音效", sbox.position.x + 16.0, sbox.position.y + 66.0, 12.0, Color("c7b8a1"))
	toggle_button(cv, g, "pause_sound", Rect2(sbox.end.x - 118.0, sbox.position.y + 51.0, 100.0, 30.0), "開啟")
	cv.draw_line(Vector2(sbox.position.x + 16.0, sbox.position.y + 86.0), Vector2(sbox.end.x - 16.0, sbox.position.y + 86.0), Color(1, 1, 1, 0.07), 1.0)
	tl(cv, g.font_ui, "無限生命（無盡模式不適用）" if g.endless else "無限生命（練習用）", sbox.position.x + 16.0, sbox.position.y + 106.0, 12.0, Color("c7b8a1"))
	toggle_button(cv, g, "pause_inf", Rect2(sbox.end.x - 118.0, sbox.position.y + 91.0, 100.0, 30.0), "開啟", g.infinite_life, "關閉")
	# recap
	var cy = sbox.end.y + 28.0
	var tx = r.position.x + 56.0
	tx += kbd(cv, g, "左／右鍵", tx, cy, 9.5) + 6.0
	tx += tl(cv, g.font_ui, "按住移動", tx, cy, 11.0, Color("a89984")) + 18.0
	tx += kbd(cv, g, "Space", tx, cy, 9.5) + 6.0
	tx += tl(cv, g.font_ui, "衝刺・6 秒冷卻", tx, cy, 11.0, Color("a89984")) + 18.0
	tx += kbd(cv, g, "G", tx, cy, 9.5) + 6.0
	tx += tl(cv, g.font_ui, "格擋", tx, cy, 11.0, Color("a89984"))
	cy += 26.0
	tx = r.position.x + 56.0
	tx += kbd(cv, g, "Q", tx, cy, 9.5) + 6.0
	tl(cv, g.font_ui, "按住集氣 0.5 秒・集滿後放開射擊（集氣時不能移動，被擊暈會中斷）", tx, cy, 11.0, Color("a89984"))
	tc(cv, g.font_ui, "集氣時可移動滑鼠調整方向；被守衛或長槍擊暈會中斷集氣，需要重新按住 Q。", 800, cy + 28.0, 11.0, Color("7f7363"))
	# buttons
	primary_button(cv, g, "resume", Rect2(510, 588, 196, 48), "繼續討伐", 15.0)
	ghost_button(cv, g, "pause_restart", Rect2(716, 588, 150, 48), "重新開始", 14.0)
	ghost_button(cv, g, "pause_menu", Rect2(876, 588, 150, 48), "返回大廳", 14.0)


static func _draw_result(cv: CanvasItem, g) -> void:
	var endless: bool = g.result_kind == "endless"
	var win: bool = g.result_kind == "victory" or (endless and g.result_is_new)
	var accent = Color("d7767b")
	if endless:
		accent = Color("e6c48b") if g.result_is_new else Color("b58be0")
	elif win:
		accent = Color("e6c48b")
	cv.draw_rect(Rect2(0, 0, W, H), Color(0.01, 0.008, 0.012, 0.74))
	# gentle god-rays behind the panel
	for k in range(18):
		var a = float(k) * TAU / 18.0 + g.clock * 0.05
		var c = Vector2(800, 440)
		var p1 = c + Vector2(cos(a), sin(a)) * 140.0
		var p2 = c + Vector2(cos(a + 0.09), sin(a + 0.09)) * 760.0
		var p3 = c + Vector2(cos(a - 0.09), sin(a - 0.09)) * 760.0
		cv.draw_colored_polygon(PackedVector2Array([p1, p2, p3]), Color(accent.r, accent.g, accent.b, 0.028))

	var r = Rect2(408, 176, 784, 540)
	sb(cv, r, Color(0.06, 0.05, 0.06, 0.975), Color(accent.r, accent.g, accent.b, 0.52), 2, 3, Color(0, 0, 0, 0.7), 34)
	cv.draw_line(Vector2(r.position.x + 90.0, r.position.y), Vector2(r.position.x + 260.0, r.position.y), Color(accent.r, accent.g, accent.b, 0.7), 2.0)
	cv.draw_line(Vector2(r.end.x - 260.0, r.end.y), Vector2(r.end.x - 90.0, r.end.y), Color(accent.r, accent.g, accent.b, 0.7), 2.0)

	# kicker pill
	var kicker = "討伐成功" if win else "討伐失敗"
	if endless:
		kicker = "無盡挑戰・新紀錄" if g.result_is_new else "無盡挑戰結束"
	var kw: float = g.font_bold.get_string_size(kicker, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x + 42.0
	sb(cv, Rect2(800 - kw * 0.5, r.position.y + 20.0, kw, 26.0), Color(0.02, 0.015, 0.02, 0.45), Color(accent.r, accent.g, accent.b, 0.45), 1, 2)
	tc(cv, g.font_bold, kicker, 800, r.position.y + 33.0, 11.0, accent if (win or endless) else Color("f0a6a3"))

	# sigil
	var sc = Vector2(800, r.position.y + 102.0)
	cv.draw_circle(sc, 49.0, Color(accent.r * 0.6, accent.g * 0.5, accent.b * 0.46, 0.96))
	cv.draw_arc(sc, 41.0, 0.0, TAU, 36, Color(accent.r, accent.g, accent.b, 0.92), 3.0, false)
	cv.draw_arc(sc, 53.0, g.clock * 0.25, g.clock * 0.25 + TAU, 40, Color(accent.r, accent.g, accent.b, 0.36), 1.4, false)
	var inner_c = Color(0.32, 0.1, 0.12, 0.96)
	if win:
		inner_c = Color(1.0, 0.9, 0.68, 0.38)
	elif endless:
		inner_c = Color(0.2, 0.1, 0.3, 0.96)
	cv.draw_circle(sc, 34.0, inner_c)
	key_icon(cv, g, "shield" if (win or (endless and int(g.stats.hits) > 0)) else "skull", sc, 29.0, true)

	# title + desc
	var title = "深淵已封印" if win else "魂歸深淵"
	var title_c = Color("f6e0aa") if win else Color("ffb0ad")
	if endless:
		title = "擊中 %d 次" % int(g.stats.hits)
		title_c = Color("f6e0aa") if g.result_is_new else Color("e6cdfa")
	tc(cv, g.font_serif, title, 800, r.position.y + 190.0, 52.0, title_c)
	var desc: String = g._result_desc(g.result_kind, g.result_cause)
	var lines: Array = wrap_text(g.font_ui, desc, 14.0, 600.0)
	var dy = r.position.y + 236.0
	for ln_txt in lines:
		tc(cv, g.font_ui, ln_txt, 800, dy, 14.0, Color("bbac97") if win else Color("b9a29d"))
		dy += 24.0
	# stats boxes
	var sy = maxf(dy + 8.0, r.position.y + 296.0)
	var bw = 170.0
	var bh = 64.0
	var gap = 4.0
	var start_x = 800.0 - (bw * 4.0 + gap * 3.0) * 0.5
	var vals: Array = [
		["討伐時間", g.format_time(g.result_time) if win else g.format_time(g.result_time), Color("f3dfb9")],
		["盾擊命中", "%d / 2" % int(g.stats.hits), Color("f3dfb9")],
		["剩餘生命", "%d / 5" % (5 - int(g.player.marks)), Color("f3dfb9")],
		["格擋次數", "%d" % int(g.stats.blocks), Color("f3dfb9")]
	]
	if endless:
		vals = [
			["存活時間", g.format_time(g.result_time), Color("f3dfb9")],
			["擊中 BOSS", "%d 次" % int(g.stats.hits), Color("f3dfb9")],
			["格擋次數", "%d" % int(g.stats.blocks), Color("f3dfb9")],
			["最佳紀錄", "%d 次" % int(g.best_endless), Color("f3dfb9")]
		]
	for i in range(4):
		var br = Rect2(start_x + float(i) * (bw + gap), sy, bw, bh)
		cv.draw_rect(br, Color(0.028, 0.023, 0.03, 0.9))
		cv.draw_rect(br, Color(accent.r, accent.g, accent.b, 0.24), false, 1.0)
		tc(cv, g.font_ui, String(vals[i][0]), br.position.x + bw * 0.5, sy + 17.0, 10.5, Color("8f806c"))
		tc(cv, g.font_mono, String(vals[i][1]), br.position.x + bw * 0.5, sy + 43.0, 21.0, vals[i][2])
	# best
	tc(cv, g.font_ui, g.result_best_text, 800, sy + bh + 22.0, 12.0, Color("f0d192") if (win and g.result_is_new) else Color("998b77"))
	# buttons
	primary_button(cv, g, "retry", Rect2(596, sy + bh + 44.0, 200, 48), "重新挑戰", 15.0)
	ghost_button(cv, g, "result_menu", Rect2(808, sy + bh + 44.0, 156, 48), "返回大廳", 14.0)
