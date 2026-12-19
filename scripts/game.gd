extends Node2D
## =============================================================================
##  第四幕：毀滅城堡 — 深淵守望者 · 阿爾莫切（Godot 4 單人討伐試煉）
## -----------------------------------------------------------------------------
##  操作：
##    滑鼠左鍵 / 右鍵（可設定）：按住朝游標行走
##    Space：短距衝刺（6 秒冷卻）
##    G：格擋黃金手裡劍（逼近時按下；姿態 0.36 秒）／站在地上盾牌旁按 G 撿起
##    Q：撿起盾牌後按住集氣 0.5 秒，集滿瞬間自動朝游標射出
##  規則：
##    碰到 BOSS 即死；生命 5 格，手裡劍・守衛戳刺・長槍各扣 1 格（內部仍以 player.marks 計數）
##    深淵守衛靠近會往內戳；上下左右不定期飛來長槍；命中皆擊飛＋暈眩
##    BOSS 旋轉著在場內直線反彈移動（像 DVD 標誌），定期丟出白盾分裂成 6 個旋轉手裡劍
##    手裡劍撞牆反彈並持續飄移；其中一個撞牆時變成黃金手裡劍；格擋成功掉盾
##    （藍色回血光球已移除：使用者認為難度太低）
##    盾牌命中 BOSS 兩次通關；擊中或落空都掉在命中點／撞牆點，需撿回再射
##    命中 BOSS 後被擊退約 80 並停頓 1.4 秒（影片逐幀：1:18.0 命中，1:19.4 重新移動）
##    Q 集氣時不能移動、可移動滑鼠調整方向；被守衛或長槍擊暈會中斷集氣
## =============================================================================

const W := 1600.0
const H := 900.0

# 長方形石廳可遊玩區域（四邊為石牆，不是圓形）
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

const PLAYER_SPEED := 148.0  # 影片名牌追蹤：直播主隊伍移速約 120–150/s
const PLAYER_R := 12.0
const PLAYER_START := Vector2(1090.0, 500.0)
const DASH_COOLDOWN := 6.0
const DASH_TIME := 0.16
const DASH_DIST := 156.0

const CHARGE_TIME := 0.5  # 影片量測：施放條 0→滿 約 0.5 秒（423.0–423.5 s、448.0–448.5 s）
const SHIELD_SPEED := 240.0  # Act 4 指南影片：盾牌約 1.15× 手裡劍速度 (~320 vs 282 px/s)。舊註： same as the shurikens (user-confirmed; ref: release 77.03 s, boss hit 78.0 s at ~200 px)
const SHIELD_R := 13.0
const SHIELD_DROP_DELAY := 1.5  # ref: hit 78.5 s, shield visible on the floor ~80.0 s

const BOSS_R := 57.0
const BOSS_R_SPIN := 64.0
const BOSS_HIT_KNOCK := 82.0
const BOSS_STAGGER_TIME := 1.4
const BOSS_MAX_CENTER_R := 150.0

const SHURIKEN_R := 45.0
const GOLD_R := 45.0
const DISC_COUNT := 6
const PICKUP_RANGE := 52.0
const ORB_R := 30.0
const ORB_MAX := 3
const ORB_LIFE := 14.0
const GOLD_BLOCK_RADIUS := 112.0
const BLOCK_STANCE := 0.36
const BLOCK_LOCK := 0.22
const GOLD_TURN_TRAVEL := 32.0
const GOLD_MIN_DIST := 92.0
const GOLD_MIN_PLAYER_DIST := 150.0
const HIT_INVULN := 1.0
const STUN_AFTER_INVULN := 0.45
const CC_IMMUNE_TIME := 1.0

# 守衛站在長方形石廳四邊的牆線上（上下各 4、左右各 3），面向場內
const GUARD_WALL_INSET := 6.0
const GUARD_SIDES := {"top": 4, "bottom": 4, "left": 3, "right": 3}
const GUARD_SLIDE_SPEED := 300.0
const GUARD_DETECT := 136.0
const GUARD_REACH := 176.0
const GUARD_LANE_HALF := 32.0
const GUARD_HIT_HALF := 25.0
const GUARD_THRUST_TIME := 0.2
const GUARD_RECOVER := 0.95
const GUARD_KNOCK := 205.0
const GUARD_STUN := 1.25
const GUARD_SEP := 31.0

const SPEAR_LANE_HALF := 33.0
# ref 68.4-70.7 s: 4 red lanes per wave = two pairs (67 px lanes, 40 px slit) with a ~93 px safe gap
# in the middle; outer lanes come from one wall, inner lanes from the opposite wall
const SPEAR_LANE_OFFSETS := [0.0, 107.0, 267.0, 374.0]
const SPEAR_WARN_GROW := 1.35    # red lane grows from the wall across the arena
const SPEAR_HIT_HALF := 33.0  # = red lane half-width (ref: bands ~67 px)
const SPEAR_SPEED := 470.0
const SPEAR_LEN := 150.0
const SPEAR_COUNT := 1
const SPEAR_SPACING := 146.0

const PATTERNS := ["fan", "ring", "spiral"]

# endless mode: after the first hit the boss stays in phase 2 and speeds up a little per hit
const ENDLESS_MAX_LV := 8
const ENDLESS_STEP := 0.05

const CFG := {
	1: {
		"boss_speed": 150.0, "throw_every": 7.0, "disc_speed": 210.0,
		"boss_drift": 34.0, "boss_home": 78.0, "boss_first_cd": 1.6, "boss_attack_cd": 1.85,
		"tele_throw": 0.7, "tele_spin": 1.0, "spin_dur": 3.25, "spin_speed": 106.0, "spin_home": 120.0,
		"spin_emit": 0.56, "spin_bullet_speed": 196.0, "recover": 1.15, "spin_every": 2,
		"bullet_scale": 1.0, "fan_count": 3, "ring_count": 10, "spiral_count": 4,
		"gold_speed": 210.0, "gold_cd_fail": 3.2, "gold_cd_block": 4.0,
		"guard_windup": 0.62, "spear_first": 4.2, "spear_min": 5.0, "spear_max": 6.5, "spear_warn": 2.2
	},
	2: {
		"boss_speed": 220.0, "throw_every": 6.0, "disc_speed": 210.0,
		"boss_drift": 46.0, "boss_home": 90.0, "boss_first_cd": 2.0, "boss_attack_cd": 1.35,
		"tele_throw": 0.6, "tele_spin": 0.88, "spin_dur": 3.3, "spin_speed": 128.0, "spin_home": 142.0,
		"spin_emit": 0.49, "spin_bullet_speed": 216.0, "recover": 1.0, "spin_every": 2,
		"bullet_scale": 1.11, "fan_count": 5, "ring_count": 12, "spiral_count": 6,
		"gold_speed": 210.0, "gold_cd_fail": 2.6, "gold_cd_block": 4.0,
		"guard_windup": 0.55, "spear_first": 2.1, "spear_min": 4.0, "spear_max": 5.5, "spear_warn": 2.2
	}
}

const PAL := {
	"gold": Color("f0c56c"), "gold_hi": Color("ffe7ae"), "gold_dim": Color("9b763f"),
	"text": Color("efe5d4"), "muted": Color("a3957f"), "muted2": Color("7e7262"),
	"crimson": Color("e55867"), "crimson_hi": Color("ff8588"),
	"teal": Color("7fe4ee"), "cyan": Color("9cecf5"), "amber": Color("f5b25c"), "violet": Color("c28af2")
}

# ---------------------------------------------------------------------------
# runtime state
# ---------------------------------------------------------------------------
const SAVE_PATH := "user://armoche_save.cfg"
const BG_TEX := preload("res://assets/bg_stage.png")
const Minis := preload("res://scripts/minis.gd")
const DrawWorld := preload("res://scripts/world_draw.gd")
const DrawUI := preload("res://scripts/ui_draw.gd")

var state = "menu"
var clock = 0.0
var elapsed = 0.0
var boss = {}
var player = {}
var shield = {}
var guards: Array = []
var shurikens: Array = []
var spear_warns: Array = []
var lances: Array = []
var orbs: Array = []
var orb_timer = 5.0
var particles: Array = []
var rings: Array = []
var texts: Array = []
var gold = {"active": false, "cooldown": 0.0, "shuriken_id": -1}
var spear_timer = 4.0
var last_spear_side = ""
var stats = {"blocks": 0, "hits": 0, "shots": 0, "guard_hits": 0, "spear_hits": 0, "shuriken_hits": 0, "interrupts": 0, "cancels": 0}
var shake = 0.0
var flash_red = 0.0
var flash_white = 0.0
var flash_gold = 0.0
var hitstop = 0.0
var ending = {}
var ending_kind = ""
var ids = 0
var ambient_acc = 0.0
var haze_acc = 0.0
var dust_acc = 0.0
var trail_acc = 0.0
var last_guard_alert = -9.0
var gold_lane_trail: Array = []

var callout_text = ""
var callout_tone = "gold"
var callout_until = 0.0

# result screen data
var result_kind = ""
var result_cause = ""
var result_is_new = false
var result_best_text = ""
var result_time = 0.0

# settings / persistence
var walk_button = MOUSE_BUTTON_LEFT
var muted = false
var infinite_life = false
var endless = false
var _endless_cfg: Dictionary = {}
var best_endless = 0
var boss_touch_cd = 0.0
var best_time = -1.0
var best_clears = 0

# input / UI
var walking = false
var mouse_pos = Vector2(900.0, 320.0)   # screen space (HUD / menus)
var mouse_world = Vector2(900.0, 320.0) # world space (walking / aiming)
# the world is drawn zoomed so the hall fills the window (proportions and speeds are unchanged)
const WORLD_ZOOM := 1.12
const WORLD_OFFSET := Vector2(-96.0, -28.6)
var mouse_inside = true
var click_rects: Dictionary = {}
var hover_id = ""

# resources
var font_ui: Font
var font_bold: Font
var font_serif: Font
var font_mono: Font
var _is_web := OS.has_feature("web")
var dot_tex: ImageTexture
var glow_tex: ImageTexture
var sfx_streams: Dictionary = {}
var sfx_players: Dictionary = {}
var sfx_cursor: Dictionary = {}
var ui_canvas: Node2D
const GUARD_VP_SIZE := 440.0   # world units around a guard (body + full spear reach)
var hud_vp: SubViewport
var screen_fx: Node2D
var _hud_acc := 0.0
var hud_dirty := true
var _hud_last_state := ""
const OVERLAY_HZ_WEB := 30.0   # menu / pause / result screens: ~1200 draw calls per redraw
const HUD_HZ := 30.0
const HUD_HZ_WEB := 12.0   # each HUD redraw is ~245 draw calls; WebGL pays far more per call than desktop
# Web tuning knobs, overridable from the page URL for A/B tests, e.g. ?hud=60&guard=60&sway=1&hitstop=0&perf=1
var web_hud_hz := HUD_HZ_WEB
var web_guard_hz := 30.0
var web_idle_sway := false
var hitstop_on := true
var show_perf := false


# ===========================================================================
# lifecycle
# ===========================================================================
func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	get_viewport().get_window().min_size = Vector2i(960, 540)
	_read_url_flags()
	_setup_fonts()
	_setup_glow()
	_setup_layers()
	scale = Vector2(WORLD_ZOOM, WORLD_ZOOM)
	position = WORLD_OFFSET
	_load_save()
	_setup_sfx()
	var layer = CanvasLayer.new()
	layer.layer = 5
	add_child(layer)
	# full-screen flashes are drawn live; the HUD/menus are rendered into a cached texture
	screen_fx = preload("res://scripts/screen_fx_node.gd").new()
	screen_fx.game = self
	layer.add_child(screen_fx)
	hud_vp = SubViewport.new()
	hud_vp.name = "HudLayer"
	hud_vp.size = Vector2i(int(W), int(H))
	hud_vp.transparent_bg = true
	hud_vp.disable_3d = true
	hud_vp.msaa_2d = Viewport.MSAA_4X
	hud_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	layer.add_child(hud_vp)
	ui_canvas = preload("res://scripts/ui_canvas.gd").new()
	ui_canvas.game = self
	hud_vp.add_child(ui_canvas)
	var hs = Sprite2D.new()
	hs.texture = hud_vp.get_texture()
	hs.centered = false
	layer.add_child(hs)
	reset_run()
	_enter_menu()


const FONT_SANS_PATH := "res://assets/fonts/NotoSansTC-subset.ttf"
const FONT_SERIF_PATH := "res://assets/fonts/NotoSerifTC-subset.ttf"

# Bundled Noto fonts (OFL), subset to the glyphs the game uses, so text renders
# identically on desktop and in the browser (web has no system fonts).
func _weighted_font(path: String, weight: int) -> Font:
	var base: FontFile = load(path)
	var fv := FontVariation.new()
	fv.base_font = base
	var tag := TextServerManager.get_primary_interface().name_to_tag("wght")
	fv.variation_opentype = {tag: weight}
	return fv

func _setup_fonts() -> void:
	font_ui = _weighted_font(FONT_SANS_PATH, 500)
	font_bold = _weighted_font(FONT_SANS_PATH, 700)
	font_serif = _weighted_font(FONT_SERIF_PATH, 700)
	font_mono = _weighted_font(FONT_SANS_PATH, 700)


func _setup_glow() -> void:
	var size = 128
	var img = Image.create(size, size, false, Image.FORMAT_RGBA8)
	for y in range(size):
		for x in range(size):
			var d = Vector2(float(x) - 63.5, float(y) - 63.5).length() / 63.5
			var a = clamp(1.0 - d, 0.0, 1.0)
			a = a * a * (3.0 - 2.0 * a) * a
			img.set_pixel(x, y, Color(1, 1, 1, a))
	glow_tex = ImageTexture.create_from_image(img)
	# hard round dot (anti-aliased edge) used for particle cores
	var dimg = Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for y in range(32):
		for x in range(32):
			var dd = Vector2(float(x) - 15.5, float(y) - 15.5).length()
			dimg.set_pixel(x, y, Color(1, 1, 1, clampf(15.5 - dd, 0.0, 1.0)))
	dot_tex = ImageTexture.create_from_image(dimg)


func _load_save() -> void:
	var cf = ConfigFile.new()
	var err = cf.load(SAVE_PATH)
	if err == OK:
		walk_button = int(cf.get_value("settings", "walk_button", MOUSE_BUTTON_LEFT))
		muted = bool(cf.get_value("settings", "muted", false))
		infinite_life = bool(cf.get_value("settings", "infinite_life", false))
		best_time = float(cf.get_value("best", "time", -1.0))
		best_clears = int(cf.get_value("best", "clears", 0))
		best_endless = int(cf.get_value("best", "endless", 0))
	if walk_button != MOUSE_BUTTON_LEFT and walk_button != MOUSE_BUTTON_RIGHT:
		walk_button = MOUSE_BUTTON_LEFT


func _save_progress() -> void:
	var cf = ConfigFile.new()
	cf.set_value("settings", "walk_button", walk_button)
	cf.set_value("settings", "muted", muted)
	cf.set_value("settings", "infinite_life", infinite_life)
	cf.set_value("best", "time", best_time)
	cf.set_value("best", "clears", best_clears)
	cf.set_value("best", "endless", best_endless)
	cf.save(SAVE_PATH)


func _setup_sfx() -> void:
	for nm in ["click", "dash", "dash_deny", "throw", "gold", "charge_start", "charge_tick1", "charge_tick2", "charge_tick3",
			"charge_ready", "charge_cancel", "shield_throw", "shield_land", "block", "block_deny", "pickup", "hurt", "cc",
			"boss_hit", "death", "victory"]:
		var path = "res://assets/sfx/%s.wav" % nm
		if not ResourceLoader.exists(path):
			continue
		var stream = load(path)
		sfx_streams[nm] = stream
		var arr: Array = []
		for i in range(3):
			var ap = AudioStreamPlayer.new()
			ap.stream = stream
			ap.volume_db = -4.0
			add_child(ap)
			arr.append(ap)
		sfx_players[nm] = arr
		sfx_cursor[nm] = 0


func sfx(nm: String, db: float = 0.0, pitch: float = 1.0) -> void:
	if muted:
		return
	var arr: Array = sfx_players.get(nm, [])
	if arr.is_empty():
		return
	var idx = int(sfx_cursor.get(nm, 0))
	var pl: AudioStreamPlayer = null
	for k in range(arr.size()):
		var cand: AudioStreamPlayer = arr[(idx + k) % arr.size()]
		if not cand.playing:
			pl = cand
			idx = (idx + k) % arr.size()
			break
	if pl == null:
		pl = arr[idx % arr.size()]
	sfx_cursor[nm] = (idx + 1) % arr.size()
	pl.volume_db = -4.0 + db
	pl.pitch_scale = pitch
	pl.play()


# ===========================================================================
# factories / reset
# ===========================================================================
func make_boss() -> Dictionary:
	var a0 = [0.62, 2.52, -0.62, -2.52][randi() % 4]
	return {
		"vx": cos(a0) * float(CFG[1].boss_speed), "vy": sin(a0) * float(CFG[1].boss_speed),
		"throw_cd": float(CFG[1].boss_first_cd), "throw_off": 0.0,
		"x": ACX, "y": ACY, "hp": 2, "phase": 1, "state": "spin", "state_t": 0.0, "angle": -0.42,
		"spin_dir": 1, "spin_emit_t": 0.0, "spin_emit_count": 0, "spiral_angle": 0.0,
		"hit_flash": 0.0, "attack_cd": 999.0, "volleys_since_spin": 0, "next_pattern": 0
	}


func make_player() -> Dictionary:
	return {
		"x": PLAYER_START.x, "y": PLAYER_START.y, "r": PLAYER_R, "facing": PI,
		"marks": 0, "invuln": 0.0, "cc_immune": 0.0, "stun": 0.0, "stun_max": 0.0,
		"blocking_t": 0.0, "block_lock": 0.0, "block_deny_cd": 0.0,
		"charging": false, "charge": 0.0, "charge_step": 0, "charge_deny_cd": 0.0,
		"dash_cd": 0.0, "dash_t": 0.0, "dash_dur": DASH_TIME, "dash_sx": 0.0, "dash_sy": 0.0,
		"dash_ex": 0.0, "dash_ey": 0.0, "dash_fx_t": 0.0, "dash_deny_cd": 0.0,
		"walk_phase": 0.0, "hit_flash": 0.0, "knock_t": 0.0, "knock_dur": 0.0,
		"knock_sx": 0.0, "knock_sy": 0.0, "knock_ex": 0.0, "knock_ey": 0.0,
		"is_moving": false, "dead": false, "dead_t": 0.0
	}


func make_shield() -> Dictionary:
	return {
		"state": "none", "x": 0.0, "y": 0.0, "vx": 0.0, "vy": 0.0, "rot": 0.0,
		"age": 0.0, "flight_age": 0.0, "drop_t": 0.0, "bob": 0.0
	}


func make_guards() -> Array:
	var arr: Array = []
	var i = 0
	for side in ["top", "right", "bottom", "left"]:
		var n: int = int(GUARD_SIDES[side])
		for k in range(n):
			var f = (float(k) + 0.5) / float(n)
			var x = 0.0
			var y = 0.0
			var inward = Vector2.ZERO
			match side:
				"top":
					x = AX0 + AW * f
					y = AY0 - GUARD_WALL_INSET
					inward = Vector2(0.0, 1.0)
				"bottom":
					x = AX0 + AW * f
					y = AY1 + GUARD_WALL_INSET
					inward = Vector2(0.0, -1.0)
				"left":
					x = AX0 - GUARD_WALL_INSET
					y = AY0 + AH * f
					inward = Vector2(1.0, 0.0)
				"right":
					x = AX1 + GUARD_WALL_INSET
					y = AY0 + AH * f
					inward = Vector2(-1.0, 0.0)
			var ang = atan2(inward.y, inward.x)
			arr.append({
				"i": i, "side": side, "x": x, "y": y, "hx": x, "hy": y, "tx": x, "ty": y,
				"angle": ang, "ix": inward.x, "iy": inward.y, "hix": inward.x, "hiy": inward.y,
				"lx": -inward.y, "ly": inward.x, "state": "idle", "state_t": 0.0, "state_max": 1.0,
				"hit_done": false, "flash": 0.0, "idle_phase": float(i) * 1.37, "throw_t": 0.0
			})
			i += 1
	return arr


func reset_run() -> void:
	clock = 0.0
	elapsed = 0.0
	boss = make_boss()
	player = make_player()
	shield = make_shield()
	guards = make_guards()
	shurikens = []
	spear_warns = []
	lances = []
	orbs = []
	orb_timer = 5.0
	particles = []
	rings = []
	texts = []
	gold = {"active": false, "cooldown": 0.8, "shuriken_id": -1}
	spear_timer = float(CFG[1].spear_first)
	last_spear_side = ""
	last_guard_alert = -9.0
	stats = {"blocks": 0, "hits": 0, "shots": 0, "guard_hits": 0, "spear_hits": 0, "shuriken_hits": 0, "interrupts": 0, "cancels": 0}
	shake = 0.0
	flash_red = 0.0
	flash_white = 0.0
	flash_gold = 0.0
	hitstop = 0.0
	ending = {}
	ending_kind = ""
	ids = 0
	ambient_acc = 0.0
	dust_acc = 0.0
	trail_acc = 0.0
	gold_lane_trail = []
	_endless_cfg = {}
	clear_callout()


# ===========================================================================
# geometry helpers (rectangular hall)
# ===========================================================================
func clamp_to_arena(p: Vector2, pad: float = 0.0) -> Vector2:
	return Vector2(clamp(p.x, AX0 + pad, AX1 - pad), clamp(p.y, AY0 + pad, AY1 - pad))


func inside_arena(p: Vector2, margin: float = 0.0) -> bool:
	return p.x >= AX0 - margin and p.x <= AX1 + margin and p.y >= AY0 - margin and p.y <= AY1 + margin


func clamp_circle(p: Vector2, center: Vector2, max_r: float) -> Vector2:
	var d = p - center
	var l = d.length()
	if l <= max_r or l == 0.0:
		return p
	return center + d / l * max_r


func ray_arena_exit(origin: Vector2, dir: Vector2, pad: float = 0.0) -> float:
	var minx = AX0 + pad
	var maxx = AX1 - pad
	var miny = AY0 + pad
	var maxy = AY1 - pad
	var t = INF
	if dir.x > 0.000001:
		t = min(t, (maxx - origin.x) / dir.x)
	elif dir.x < -0.000001:
		t = min(t, (minx - origin.x) / dir.x)
	if dir.y > 0.000001:
		t = min(t, (maxy - origin.y) / dir.y)
	elif dir.y < -0.000001:
		t = min(t, (miny - origin.y) / dir.y)
	if not is_finite(t) or t < 0.0:
		return 0.0
	return t


func get_cfg() -> Dictionary:
	if not _endless_cfg.is_empty():
		return _endless_cfg
	return CFG[2] if int(boss.phase) == 2 else CFG[1]


func endless_level() -> int:
	return mini(maxi(0, int(stats.hits) - 1), ENDLESS_MAX_LV)


func _update_endless_cfg() -> void:
	var lv: int = endless_level() if endless else 0
	if lv <= 0:
		_endless_cfg = {}
		return
	var f: float = 1.0 + ENDLESS_STEP * lv
	var h: float = 1.0 + ENDLESS_STEP * 0.5 * lv
	var b: Dictionary = CFG[2]
	var c: Dictionary = b.duplicate()
	c.boss_speed = float(b.boss_speed) * f
	c.spin_speed = float(b.spin_speed) * f
	c.spin_bullet_speed = float(b.spin_bullet_speed) * h
	c.boss_attack_cd = float(b.boss_attack_cd) / f
	c.guard_windup = float(b.guard_windup) / h
	c.spear_min = float(b.spear_min) / f
	c.spear_max = float(b.spear_max) / f
	_endless_cfg = c


# infinite life is a practice aid; it does not apply to endless runs
func lives_infinite() -> bool:
	return infinite_life and not endless


func boss_hit_radius() -> float:
	return BOSS_R if boss.state == "stagger" or boss.state == "dying" else BOSS_R_SPIN


func clamp_to_rect_local(p: Vector2, pad: float) -> Vector2:
	return Vector2(clamp(p.x, pad, ROOM_W - pad), clamp(p.y, pad, ROOM_H - pad))


# ===========================================================================
# save / settings
# ===========================================================================
func set_walk_button(btn: int) -> void:
	if btn != MOUSE_BUTTON_LEFT and btn != MOUSE_BUTTON_RIGHT:
		return
	if walk_button == btn:
		return
	walk_button = btn
	walking = false
	_save_progress()
	sfx("click")


func toggle_infinite_life() -> void:
	infinite_life = not infinite_life
	_save_progress()
	sfx("click")


# Infinite-life practice mode: at 0 HP the bar refills instead of ending the run.
# Returns true when the hit should end the run.
func _hp_depleted() -> bool:
	if int(player.marks) < 5:
		return false
	if lives_infinite():
		player.marks = 0
		add_text("無限生命・生命回滿", player.x, player.y - 104.0, Color("9fe3c8"), 15.0, 1.2)
		return false
	return true


func toggle_muted() -> void:
	muted = not muted
	_save_progress()
	if not muted:
		sfx("click")


# ===========================================================================
# state transitions
# ===========================================================================
func clear_callout() -> void:
	callout_text = ""
	callout_until = 0.0


func show_callout(text: String, tone: String = "gold", dur: float = 2.6) -> void:
	if state != "playing":
		return
	callout_text = text
	callout_tone = tone
	callout_until = clock + dur


func _set_cursor(hidden: bool) -> void:
	# crosshair while fighting, normal arrow in menus; always a hardware cursor (no lag)
	Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	if hidden:
		_cursor_charging = false
		Input.set_custom_mouse_cursor(CURSOR_TEX, Input.CURSOR_ARROW, Vector2(24, 24))
	else:
		Input.set_custom_mouse_cursor(null)


func _seed_ambient(n: int) -> void:
	for i in range(n):
		var p = Vector2(randf_range(AX0 + 10.0, AX1 - 10.0), randf_range(AY0 + 10.0, AY1 - 10.0))
		add_particle({
			"shape": "ember", "x": p.x, "y": p.y, "vx": randf_range(-12.0, 12.0), "vy": randf_range(-26.0, -6.0),
			"life": randf_range(1.5, 4.0), "size": randf_range(1.0, 2.5),
			"color": [Color("f5b25c"), Color("ffe7ae"), Color("e55867")][randi() % 3],
			"drag": 0.18, "sway": randf() * TAU, "sway_amp": randf_range(4.0, 15.0)
		})


func _enter_menu() -> void:
	reset_run()
	state = "menu"
	clock = 0.0
	boss.attack_cd = 999.0
	spear_timer = 999.0
	gold.cooldown = 999.0
	walking = false
	_set_cursor(false)
	click_rects.clear()
	_seed_ambient(24)


func _start_game(is_endless: bool = false) -> void:
	reset_run()
	endless = is_endless
	state = "playing"
	clock = 0.0
	boss.throw_cd = float(CFG[1].boss_first_cd)
	boss.state = "spin"
	gold.cooldown = 0.8
	spear_timer = float(CFG[1].spear_first)
	walking = false
	_set_cursor(true)
	click_rects.clear()
	_seed_ambient(20)
	if is_endless:
		show_callout("無盡挑戰開始！盾擊不會封印 BOSS — 能命中幾次都沒倒下？每次命中後 BOSS 會更快", "violet", 4.2)
	else:
		show_callout("討伐開始！BOSS 會在場內反彈移動 — 等白盾分裂，格擋撞牆變金的手裡劍取得盾牌", "gold", 3.6)
	sfx("charge_ready", -9.0)


func _pause_game() -> void:
	if state != "playing":
		return
	state = "paused"
	walking = false
	if player.charging:
		player.charging = false
		player.charge = 0.0
		player.charge_step = 0
	player.blocking_t = 0.0
	player.block_lock = 0.0
	_set_cursor(false)
	sfx("click", -6.0)


func _resume_game() -> void:
	if state != "paused":
		return
	state = "playing"
	walking = false
	_set_cursor(true)
	click_rects.clear()
	sfx("click", -6.0)


func _on_blur() -> void:
	walking = false
	if state == "playing" and player.charging:
		_cancel_charge(true)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_on_blur()


# ===========================================================================
# input
# ===========================================================================
func _unhandled_input(event: InputEvent) -> void:
	if state != "playing":
		hud_dirty = true   # immediate hover / click feedback on menus
	if event is InputEventMouseMotion:
		mouse_pos = get_viewport().get_mouse_position() if test_mouse == null else test_mouse
		mouse_inside = true
	elif event is InputEventMouseButton:
		mouse_pos = get_viewport().get_mouse_position() if test_mouse == null else test_mouse
		if state == "playing":
			if event.button_index == walk_button:
				walking = event.pressed
				if event.pressed:
					get_viewport().set_input_as_handled()
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			_handle_click(mouse_pos)
			get_viewport().set_input_as_handled()
	elif event is InputEventKey:
		_handle_key(event)


func _handle_click(pos: Vector2) -> void:
	for id in click_rects.keys():
		if (click_rects[id] as Rect2).has_point(pos):
			_on_button(id)
			return


func _on_button(id: String) -> void:
	match id:
		"start":
			sfx("click")
			_start_game(false)
		"start_endless":
			sfx("click")
			_start_game(true)
		"retry", "pause_restart":
			sfx("click")
			_start_game(endless)
		"resume":
			_resume_game()
		"pause_menu", "result_menu":
			sfx("click")
			_enter_menu()
		"walk_left":
			set_walk_button(MOUSE_BUTTON_LEFT)
		"walk_right":
			set_walk_button(MOUSE_BUTTON_RIGHT)
		"menu_sound", "pause_sound":
			toggle_muted()
		"menu_inf", "pause_inf":
			toggle_infinite_life()


func _handle_key(event: InputEventKey) -> void:
	var code: int = event.physical_keycode
	if code == 0:
		code = event.keycode
	if code == KEY_ESCAPE or code == KEY_P:
		if not event.pressed or event.echo:
			return
		if state == "playing":
			_pause_game()
		elif state == "paused":
			_resume_game()
		get_viewport().set_input_as_handled()
		return
	if state == "playing":
		match code:
			KEY_SPACE:
				get_viewport().set_input_as_handled()
				if event.pressed and not event.echo:
					_try_dash()
			KEY_Q:
				get_viewport().set_input_as_handled()
				if event.pressed and not event.echo:
					_on_q_down()
				elif not event.pressed:
					_on_q_up()
			KEY_G:
				get_viewport().set_input_as_handled()
				if event.pressed and not event.echo:
					_on_g_down()
	elif event.pressed and not event.echo and (code == KEY_ENTER or code == KEY_KP_ENTER):
		if state == "menu" or state == "over":
			sfx("click")
			_start_game(state == "over" and endless)
			get_viewport().set_input_as_handled()
		elif state == "paused":
			_resume_game()
			get_viewport().set_input_as_handled()


func get_aim_angle() -> float:
	var d: Vector2 = mouse_world - Vector2(player.x, player.y)
	if d.length() < 8.0:
		return float(player.facing)
	return atan2(d.y, d.x)


# ===========================================================================
# main loop
# ===========================================================================
var gold_after_bounces := 2
var test_mouse = null  # tests set a Vector2 here to fake the cursor

# --- lightweight frame profiler (exposed to the browser as window.__perf on web builds) ---
var perf := {"proc": 0.0, "world": 0.0, "hud": 0.0, "guards": 0.0, "frames": 0, "hud_n": 0}
var perf_last := {}
var _perf_t := 0.0
var _frame_ms: PackedFloat32Array = PackedFloat32Array()


func _read_url_flags() -> void:
	if not _is_web:
		return
	var q = JavaScriptBridge.eval("window.location.search", true)
	if typeof(q) != TYPE_STRING or str(q).length() < 2:
		return
	for part in str(q).substr(1).split("&", false):
		var kv: PackedStringArray = part.split("=")
		var k: String = kv[0]
		var v: String = kv[1] if kv.size() > 1 else "1"
		match k:
			"hud":
				web_hud_hz = clampf(v.to_float(), 1.0, 1000.0)
			"guard":
				web_guard_hz = clampf(v.to_float(), 1.0, 1000.0)
			"sway":
				web_idle_sway = v != "0"
			"hitstop":
				hitstop_on = v != "0"
			"perf":
				show_perf = v != "0"


func perf_add(key: String, usec: int) -> void:
	perf[key] = float(perf[key]) + float(usec) / 1000.0


func _process(delta: float) -> void:
	var _t0 := Time.get_ticks_usec()
	_process_inner(delta)
	perf_add("proc", Time.get_ticks_usec() - _t0)
	perf.frames = int(perf.frames) + 1
	_frame_ms.append(delta * 1000.0)
	_perf_t += delta
	if _perf_t >= 1.0:
		var n: float = maxf(1.0, float(perf.frames))
		var sorted_ms := _frame_ms.duplicate()
		sorted_ms.sort()
		var long_n := 0
		for ms in sorted_ms:
			if ms > 20.0:
				long_n += 1
		perf_last = {"fps": n / _perf_t, "proc_ms": float(perf.proc) / n, "world_ms": float(perf.world) / n,
			"hud_ms_per_redraw": float(perf.hud) / maxf(1.0, float(perf.hud_n)), "hud_redraws": perf.hud_n, "guards_ms": float(perf.guards) / n,
			"draw_calls": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
			"frame_p95_ms": sorted_ms[int(sorted_ms.size() * 0.95)] if sorted_ms.size() > 0 else 0.0,
			"frame_max_ms": sorted_ms[sorted_ms.size() - 1] if sorted_ms.size() > 0 else 0.0,
			"long_frames": long_n, "state": state,
			"particles": particles.size(), "discs": shurikens.size()}
		perf = {"proc": 0.0, "world": 0.0, "hud": 0.0, "guards": 0.0, "frames": 0, "hud_n": 0}
		_frame_ms.clear()
		_perf_t = 0.0
		if _is_web:
			JavaScriptBridge.eval("window.__perf = " + JSON.stringify(perf_last), true)


func _process_inner(delta: float) -> void:
	mouse_pos = get_viewport().get_mouse_position() if test_mouse == null else test_mouse
	# tests give test_mouse in world coordinates
	mouse_world = (mouse_pos - WORLD_OFFSET) / WORLD_ZOOM if test_mouse == null else test_mouse
	var mrect = get_viewport().get_visible_rect()
	mouse_inside = mrect.has_point(mouse_pos)
	var raw = clampf(delta, 0.0, 0.05)
	if state != "paused":
		clock += raw
		if state == "playing":
			if not hitstop_on:
				hitstop = 0.0
			if hitstop > 0.0:
				hitstop -= raw
				_update_effects(raw * 0.45)
				_update_ambient(raw * 0.55, 0.5)
			else:
				_update_playing(raw)
		elif state == "ending":
			_update_ending(raw)
		elif state == "menu":
			_update_menu(raw)
		elif state == "over":
			_update_over(raw)
	# camera shake: world canvas only, UI CanvasLayer stays still
	if shake > 0.1:
		position = WORLD_OFFSET + Vector2(randf_range(-1.0, 1.0), randf_range(-1.0, 1.0)) * shake * 0.72
	else:
		position = WORLD_OFFSET
	_update_hw_cursor()
	queue_redraw()
	if screen_fx != null:
		screen_fx.queue_redraw()
	if ui_canvas != null:
		# in combat the HUD refreshes at 30 Hz; menus / overlays stay at full rate
		_hud_acc += raw
		if state != _hud_last_state:
			_hud_last_state = state
			hud_dirty = true
		var hz: float = HUD_HZ
		if _is_web:
			hz = web_hud_hz if state == "playing" else maxf(OVERLAY_HZ_WEB, web_hud_hz)
		elif state != "playing":
			hz = 1000.0
		if hud_dirty or _hud_acc >= 1.0 / hz:
			_hud_acc = 0.0
			hud_dirty = false
			ui_canvas.queue_redraw()
			hud_vp.render_target_update_mode = SubViewport.UPDATE_ONCE


func _draw() -> void:
	# background (z -2) and guard bodies (z -1) are cached child nodes, see _setup_layers()
	var _t0 := Time.get_ticks_usec()
	DrawWorld.draw_world(self, self)
	perf_add("world", Time.get_ticks_usec() - _t0)


# Static / mostly-static layers live in child nodes so Godot can reuse their draw commands
# instead of rebuilding them every frame (the 14 guards alone cost ~9 ms/frame before).
func _setup_layers() -> void:
	var bg = Node2D.new()
	bg.name = "Background"
	bg.z_index = -2
	bg.set_script(preload("res://scripts/bg_node.gd"))
	add_child(bg)
	# Each guard is rendered into its own small off-screen texture that follows it and is only
	# re-rendered when that guard changes. (One shared layer for all 14 cost ~980 draw calls
	# every time any guard moved - fine on desktop, a big stutter on WebGL.)
	for i in range(14):
		var vp = SubViewport.new()
		vp.name = "GuardLayer%d" % i
		var px := int(ceil(GUARD_VP_SIZE * WORLD_ZOOM))
		vp.size = Vector2i(px, px)
		vp.transparent_bg = true
		vp.disable_3d = true
		vp.msaa_2d = Viewport.MSAA_DISABLED if _is_web else Viewport.MSAA_4X
		vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		add_child(vp)
		var gn = Node2D.new()
		gn.name = "Guard%d" % i
		gn.set_script(preload("res://scripts/guard_node.gd"))
		gn.game = self
		gn.idx = i
		vp.add_child(gn)
		var gs = Sprite2D.new()
		gs.name = "GuardSprite%d" % i
		gs.texture = vp.get_texture()
		gs.centered = false
		gs.z_index = -1
		gs.scale = Vector2(1.0 / WORLD_ZOOM, 1.0 / WORLD_ZOOM)
		add_child(gs)
		gn.vp = vp
		gn.sprite = gs


# Hardware cursor: follows the mouse at OS speed, independent of the game's frame rate.
const CURSOR_TEX := preload("res://assets/cursor.png")
const CURSOR_CHARGE_TEX := preload("res://assets/cursor_charge.png")
var _cursor_charging = false

func _update_hw_cursor() -> void:
	var want: bool = state == "playing" and bool(player.get("charging", false))
	if want != _cursor_charging:
		_cursor_charging = want
		Input.set_custom_mouse_cursor(CURSOR_CHARGE_TEX if want else CURSOR_TEX, Input.CURSOR_ARROW, Vector2(24, 24))


# ===========================================================================
# update: playing
# ===========================================================================
func _update_playing(dt: float) -> void:
	elapsed += dt
	_update_player(dt)
	if state != "playing":
		_update_effects(dt)
		_update_ambient(dt, 1.0)
		return
	_update_boss(dt)
	_update_guards(dt)
	_update_spears(dt)
	_update_shield_entity(dt)
	if state == "playing":
		_update_shurikens(dt)
	if state == "playing":
		_check_boss_contact()
	_update_effects(dt)
	_update_ambient(dt, 1.0)


func _update_menu(dt: float) -> void:
	boss.angle += 0.34 * dt
	boss.hit_flash = max(0.0, float(boss.hit_flash) - dt * 2.8)
	_update_effects(dt)
	_update_ambient(dt * 0.85, 0.9)


func _update_over(dt: float) -> void:
	if boss.state == "dying":
		boss.state_t = 0.0
	_update_effects(dt * 0.8)
	_update_ambient(dt * 0.55, 0.65)


# ===========================================================================
# player
# ===========================================================================
func _find_gold_shuriken() -> Dictionary:
	if not gold.active:
		return {}
	for sh in shurikens:
		if sh.alive and sh.golden:
			return sh
	return {}


func _on_q_down() -> void:
	if state != "playing" or player.stun > 0.0 or player.charging:
		return
	if shield.state != "carried":
		if player.charge_deny_cd <= 0.0:
			player.charge_deny_cd = 0.35
			if shield.state == "ground":
				add_text("先撿起掉落的盾牌！", player.x, player.y - 80.0, Color("f3c97a"), 14.0)
			elif shield.state == "flying":
				add_text("盾牌飛行中…", player.x, player.y - 80.0, Color("f3c97a"), 14.0)
			elif shield.state == "pending":
				add_text("盾牌還沒落地…", player.x, player.y - 80.0, Color("f3c97a"), 14.0)
			else:
				add_text("需要深淵壁壘才能集氣", player.x, player.y - 80.0, Color("d6c4a6"), 14.0)
		sfx("block_deny")
		add_jolt("slot_q")
		return
	player.charging = true
	player.charge = 0.0
	player.charge_step = 0
	player.blocking_t = 0.0
	player.block_lock = 0.0
	player.facing = get_aim_angle()
	sfx("charge_start")
	add_ring(player.x, player.y, {"r0": 13.0, "r1": 48.0, "life": 0.3, "width": 2.4, "color": PAL.gold, "fill": 0.08})


func _cancel_charge(silent: bool) -> void:
	if not player.charging:
		return
	player.charging = false
	player.charge = 0.0
	player.charge_step = 0
	if not silent:
		stats.cancels = int(stats.cancels) + 1
		add_text("集氣取消", player.x, player.y - 80.0, Color("d6c4a6"), 14.0, 0.8)
		sfx("charge_cancel")
		add_ring(player.x, player.y, {"r0": 42.0, "r1": 20.0, "life": 0.22, "width": 2.0, "color": PAL.gold})


func _on_q_up() -> void:
	if state != "playing" or not player.charging:
		return
	if float(player.charge) >= CHARGE_TIME:
		# full charge: releasing Q throws the shield
		player.charging = false
		player.charge = 0.0
		player.charge_step = 0
		player.charge_deny_cd = 0.0
		_fire_shield()
		return
	# released before full: nothing is thrown
	_cancel_charge(true)
	stats.cancels = int(stats.cancels) + 1
	add_text("未集滿・取消", player.x, player.y - 80.0, Color("d6c4a6"), 14.0, 0.8)
	sfx("charge_cancel")
	add_ring(player.x, player.y, {"r0": 42.0, "r1": 20.0, "life": 0.22, "width": 2.0, "color": PAL.gold})


func _on_g_down() -> void:
	if state != "playing" or player.stun > 0.0:
		return
	if shield.state == "ground" and not player.charging and Vector2(player.x, player.y).distance_to(Vector2(shield.x, shield.y)) <= PICKUP_RANGE:
		_pick_up_shield()
		return
	if player.blocking_t > 0.0:
		return
	if player.block_lock > 0.0:
		if player.block_deny_cd <= 0.0:
			player.block_deny_cd = 0.38
			add_text("太早了！看準時機再按 G", player.x, player.y - 80.0, Color("f3c97a"), 14.0)
			sfx("block_deny")
			add_jolt("slot_g")
		return
	player.blocking_t = BLOCK_STANCE
	player.block_lock = 0.0
	player.block_deny_cd = 0.0
	if gold.active:
		var sh = _find_gold_shuriken()
		if not sh.is_empty():
			player.facing = atan2(sh.y - player.y, sh.x - player.x)
	sfx("charge_start", -10.0, 1.35)
	add_ring(player.x, player.y - 8.0, {"r0": 14.0, "r1": 30.0, "life": 0.25, "width": 2.0, "color": PAL.gold, "fill": 0.04})


# Space dash is invincible while it lasts: shurikens, guard stabs and spears pass through.
func dash_iframes() -> bool:
	return float(player.dash_t) > 0.0


func _try_dash() -> void:
	if state != "playing":
		return
	if player.stun > 0.0:
		if player.dash_deny_cd <= 0.0:
			player.dash_deny_cd = 0.45
			add_text("暈眩中無法衝刺！", player.x, player.y - 78.0, Color("ffbd7a"), 14.0)
		add_jolt("slot_dash")
		sfx("dash_deny")
		return
	if player.charging:
		if player.dash_deny_cd <= 0.0:
			player.dash_deny_cd = 0.45
			add_text("集氣中不能移動！", player.x, player.y - 84.0, Color("f3c97a"), 14.0)
		add_jolt("slot_dash")
		sfx("dash_deny")
		return
	if player.dash_cd > 0.0 or player.dash_t > 0.0:
		add_jolt("slot_dash")
		sfx("dash_deny")
		return
	var ang = get_aim_angle()
	player.facing = ang
	var dir = Vector2(cos(ang), sin(ang))
	var target = clamp_to_arena(Vector2(player.x, player.y) + dir * DASH_DIST, PLAYER_R + 4.0)
	player.dash_sx = player.x
	player.dash_sy = player.y
	player.dash_ex = target.x
	player.dash_ey = target.y
	player.dash_dur = DASH_TIME
	player.dash_t = DASH_TIME
	player.dash_cd = DASH_COOLDOWN
	player.dash_fx_t = 0.3
	player.blocking_t = 0.0
	player.block_lock = 0.0
	sfx("dash")
	add_ring(player.x, player.y, {"r0": 10.0, "r1": 40.0, "life": 0.26, "width": 2.4, "color": PAL.teal})
	spawn_burst(player.x, player.y, 9, {"shape": "spark", "colors": [PAL.teal, PAL.cyan], "speed": [50.0, 170.0], "size": [1.0, 2.6], "life": [0.15, 0.34], "drag": 2.2})


var jolt_timers = {"slot_dash": 0.0, "slot_q": 0.0, "slot_g": 0.0}

func add_jolt(slot: String) -> void:
	jolt_timers[slot] = 0.3


func _fire_shield() -> void:
	if state != "playing" or shield.state != "carried" or player.stun > 0.0:
		return
	var ang = get_aim_angle()
	player.facing = ang
	var dir = Vector2(cos(ang), sin(ang))
	shield.state = "flying"
	var s_pos = clamp_to_arena(Vector2(player.x, player.y) + dir * (PLAYER_R + 18.0), SHIELD_R + 4.0)
	shield.x = s_pos.x
	shield.y = s_pos.y
	shield.vx = dir.x * SHIELD_SPEED
	shield.vy = dir.y * SHIELD_SPEED
	shield.rot = ang
	shield.age = 0.0
	shield.flight_age = 0.0
	shield.drop_t = 0.0
	player.charging = false
	player.charge = 0.0
	player.charge_step = 0
	stats.shots = int(stats.shots) + 1
	sfx("shield_throw")
	shake = max(shake, 5.0)
	flash_gold = max(flash_gold, 0.12)
	add_ring(player.x + dir.x * 18.0, player.y + dir.y * 18.0, {"r0": 10.0, "r1": 50.0, "life": 0.28, "width": 3.0, "color": PAL.gold, "fill": 0.12})
	add_ring(player.x, player.y, {"r0": 22.0, "r1": 66.0, "life": 0.3, "width": 2.0, "color": Color("fff7e6")})
	spawn_burst(player.x + dir.x * 24.0, player.y + dir.y * 24.0, 10, {
		"colors": [PAL.gold, PAL.gold_hi, Color("fff7e6")], "speed": [90.0, 300.0], "size": [1.5, 3.2], "life": [0.2, 0.45], "dir": ang, "spread": 0.55
	})
	add_text("發射！", player.x, player.y - 78.0, Color("ffe7a6"), 16.0)
	if int(boss.hp) == 1:
		show_callout("盾牌射出！這一擊命中即可封印 BOSS — 沒中也記得把盾牌撿回來", "gold", 2.0)
	else:
		show_callout("盾牌射出！命中 BOSS 可擊碎一層壁壘 — 無論命中或落空都要撿回再射", "gold", 2.0)


func _update_player(dt: float) -> void:
	var p = player
	p.invuln = max(0.0, float(p.invuln) - dt)
	p.cc_immune = max(0.0, float(p.cc_immune) - dt)
	p.block_deny_cd = max(0.0, float(p.block_deny_cd) - dt)
	p.dash_deny_cd = max(0.0, float(p.dash_deny_cd) - dt)
	p.charge_deny_cd = max(0.0, float(p.charge_deny_cd) - dt)
	p.hit_flash = max(0.0, float(p.hit_flash) - dt * 4.5)
	p.dash_fx_t = max(0.0, float(p.dash_fx_t) - dt)
	p.dash_cd = max(0.0, float(p.dash_cd) - dt)

	if p.blocking_t > 0.0:
		p.blocking_t -= dt
		if p.blocking_t <= 0.0:
			p.blocking_t = 0.0
			p.block_lock = BLOCK_LOCK
	elif p.block_lock > 0.0:
		p.block_lock = max(0.0, float(p.block_lock) - dt)

	# ---- stunned / knocked back ----
	if p.stun > 0.0:
		p.stun -= dt
		if p.knock_dur > 0.0:
			p.knock_t = min(float(p.knock_dur), float(p.knock_t) + dt)
			var tk = smoothstep(0.0, 1.0, float(p.knock_t) / float(p.knock_dur))
			p.x = lerp(float(p.knock_sx), float(p.knock_ex), tk)
			p.y = lerp(float(p.knock_sy), float(p.knock_ey), tk)
			if float(p.knock_t) < float(p.knock_dur) and randf() < dt * 40.0:
				add_particle({"shape": "dust", "x": float(p.x) + randf_range(-5.0, 5.0), "y": float(p.y) + 5.0,
					"vx": randf_range(-15.0, 15.0), "vy": randf_range(-6.0, 6.0), "life": randf_range(0.4, 0.7),
					"size": randf_range(10.0, 16.0), "grow": 12.0, "alpha": 0.28, "color": Color("b59a78"), "drag": 1.5, "under": true})
		if p.stun <= 0.0:
			p.stun = 0.0
			p.stun_max = 0.0
			p.knock_dur = 0.0
			p.cc_immune = max(float(p.cc_immune), CC_IMMUNE_TIME)
			p.invuln = max(float(p.invuln), STUN_AFTER_INVULN)
			add_text("恢復行動", p.x, p.y - 80.0, Color("c8f3f4"), 13.0)
			add_ring(p.x, p.y, {"r0": 10.0, "r1": 42.0, "life": 0.28, "width": 2.0, "color": PAL.teal})
		p.is_moving = false
		return

	# ---- dashing ----
	if p.dash_t > 0.0:
		p.dash_t = max(0.0, float(p.dash_t) - dt)
		var t = 1.0 - float(p.dash_t) / float(p.dash_dur)
		p.x = lerp(float(p.dash_sx), float(p.dash_ex), t)
		p.y = lerp(float(p.dash_sy), float(p.dash_ey), t)
		p.walk_phase += dt * 24.0
		p.facing = atan2(float(p.dash_ey) - float(p.dash_sy), float(p.dash_ex) - float(p.dash_sx))
		p.is_moving = false
		if randf() < dt * 70.0:
			add_particle({"shape": "dot", "x": float(p.x) + randf_range(-8.0, 8.0), "y": float(p.y) + randf_range(-4.0, 12.0),
				"vx": randf_range(-24.0, 24.0), "vy": randf_range(-8.0, 28.0), "life": randf_range(0.18, 0.36),
				"size": randf_range(2.0, 4.6), "color": PAL.cyan if randf() < 0.5 else PAL.teal, "drag": 1.6})
		if p.dash_t <= 0.0:
			p.x = p.dash_ex
			p.y = p.dash_ey
		return

	# ---- charging Q ----
	if p.charging:
		if shield.state != "carried":
			p.charging = false
			p.charge = 0.0
			p.charge_step = 0
			return
		p.charge += dt
		p.facing = get_aim_angle()
		p.is_moving = false
		p.walk_phase += dt * 8.0
		if randf() < dt * 48.0:
			var a = randf() * TAU
			var r = randf_range(34.0, 82.0)
			add_particle({"shape": "spark", "x": float(p.x) + cos(a) * r, "y": float(p.y) - 10.0 + sin(a) * r,
				"vx": -cos(a) * r * 2.7, "vy": -sin(a) * r * 2.7, "life": randf_range(0.2, 0.36), "size": randf_range(1.2, 2.6),
				"color": PAL.gold if randf() < 0.5 else PAL.gold_hi, "drag": 0.2})
		if randf() < dt * 22.0:
			add_particle({"shape": "dot", "x": float(p.x) + randf_range(-16.0, 16.0), "y": float(p.y) + randf_range(-24.0, 8.0),
				"vx": randf_range(-14.0, 14.0), "vy": randf_range(-44.0, -12.0), "life": randf_range(0.25, 0.5),
				"size": randf_range(1.4, 3.2), "color": PAL.gold_hi, "drag": 0.4})
		if int(p.charge_step) == 0 and p.charge >= CHARGE_TIME * 0.33:
			p.charge_step = 1
			sfx("charge_tick1")
			add_ring(p.x, p.y, {"r0": 18.0, "r1": 42.0, "life": 0.24, "width": 2.0, "color": PAL.gold})
		elif int(p.charge_step) == 1 and p.charge >= CHARGE_TIME * 0.66:
			p.charge_step = 2
			sfx("charge_tick2")
			add_ring(p.x, p.y, {"r0": 18.0, "r1": 46.0, "life": 0.24, "width": 2.0, "color": PAL.gold})
		elif int(p.charge_step) == 2 and p.charge >= CHARGE_TIME:
			# full: hold until Q is released
			p.charge_step = 3
			sfx("charge_ready")
			add_ring(p.x, p.y, {"r0": 18.0, "r1": 58.0, "life": 0.3, "width": 2.8, "color": PAL.gold_hi, "fill": 0.1})
			add_text("集滿！放開 Q 射出", p.x, p.y - 80.0, Color("ffe08a"), 14.0, 0.9)
		p.charge = minf(float(p.charge), CHARGE_TIME)
		return

	# ---- normal walking / blocking ----
	p.is_moving = false
	if walking and state == "playing":
		var d: Vector2 = mouse_world - Vector2(p.x, p.y)
		var l = d.length()
		if l > 3.0:
			var step = min(l, PLAYER_SPEED * dt)
			p.x += d.x / l * step
			p.y += d.y / l * step
			if p.blocking_t <= 0.0:
				p.facing = atan2(d.y, d.x)
			p.walk_phase += dt * 10.5
			p.is_moving = true
		elif p.blocking_t <= 0.0:
			p.facing = atan2(d.y, d.x)
	if p.blocking_t > 0.0 and gold.active:
		var gsh = _find_gold_shuriken()
		if not gsh.is_empty():
			p.facing = atan2(float(gsh.y) - float(p.y), float(gsh.x) - float(p.x))

	var cpos = clamp_to_arena(Vector2(p.x, p.y), PLAYER_R + 2.0)
	p.x = cpos.x
	p.y = cpos.y

	if p.is_moving and p.blocking_t <= 0.0:
		trail_acc += dt * 10.0
		if trail_acc >= 1.0:
			trail_acc -= 1.0
			add_particle({"shape": "dust", "x": float(p.x) + randf_range(-6.0, 6.0), "y": float(p.y) + randf_range(5.0, 12.0),
				"vx": randf_range(-12.0, 12.0), "vy": randf_range(2.0, 16.0), "life": randf_range(0.35, 0.65),
				"size": randf_range(8.0, 14.0), "grow": 10.0, "alpha": 0.12, "color": Color("b99f82"), "drag": 1.4, "under": true})

	# soft collision with guards
	for gd in guards:
		var delta = Vector2(p.x, p.y) - Vector2(gd.x, gd.y)
		var dl = delta.length()
		if dl < GUARD_SEP:
			if dl < 0.001:
				delta = Vector2(-gd.ix, -gd.iy)
				dl = 1.0
			p.x += delta.x / dl * (GUARD_SEP - dl)
			p.y += delta.y / dl * (GUARD_SEP - dl)
	cpos = clamp_to_arena(Vector2(p.x, p.y), PLAYER_R + 2.0)
	p.x = cpos.x
	p.y = cpos.y


# ===========================================================================
# BOSS
# ===========================================================================
func _move_boss_toward(target: Vector2, speed: float, max_r: float, dt: float) -> void:
	if player.stun > 0.0:
		return
	var bpos = Vector2(boss.x, boss.y)
	var d = target - bpos
	var l = d.length()
	if l < 1.0:
		return
	var step = min(l, speed * dt)
	var np = clamp_circle(bpos + d / l * step, Vector2(ACX, ACY), max_r)
	boss.x = np.x
	boss.y = np.y


func _start_throw_tele(cfg: Dictionary) -> void:
	boss.state = "throwTele"
	boss.state_t = float(cfg.tele_throw)
	boss.volleys_since_spin = int(boss.volleys_since_spin) + 1


func _start_spin_tele(cfg: Dictionary) -> void:
	boss.state = "spinTele"
	boss.state_t = float(cfg.tele_spin)
	boss.spin_dir = -int(boss.spin_dir)
	boss.volleys_since_spin = 0
	sfx("charge_start", -6.0, 0.55)
	add_ring(boss.x, boss.y, {"r0": BOSS_R_SPIN + PLAYER_R + 8.0, "r1": 132.0, "life": 0.6, "width": 3.0, "color": PAL.crimson, "fill": 0.04})
	show_callout("深淵守望者正在蓄力旋刃 — 立刻遠離紅色範圍！", "red", 1.7)


func _get_volley_angles(pattern: String, aim: float, cfg: Dictionary, preview: bool) -> Array:
	var angles: Array = []
	if pattern == "fan":
		var n = int(cfg.fan_count)
		for i in range(n):
			angles.append(aim + (float(i) - float(n - 1) * 0.5) * 0.205)
	elif pattern == "ring":
		var n2 = int(cfg.ring_count)
		var off = 0.0 if preview else randf_range(0.0, TAU / float(n2))
		for i in range(n2):
			angles.append(aim + off + float(i) * TAU / float(n2))
	else:
		var n3 = int(cfg.spiral_count)
		for i in range(n3):
			angles.append(aim + float(i) * TAU / float(n3))
	return angles


func make_shuriken(pos: Vector2, angle: float, speed: float, opts: Dictionary = {}) -> Dictionary:
	ids += 1
	return {
		"id": ids, "x": pos.x, "y": pos.y, "vx": cos(angle) * speed, "vy": sin(angle) * speed, "speed": speed,
		"r": SHURIKEN_R, "rot": randf() * TAU, "spin": (randf_range(13.0, 19.0) * (1.0 if randf() < 0.5 else -1.0)),
		"age": 0.0, "traveled": 0.0, "golden": false, "candidate": bool(opts.get("candidate", false)), "alive": true,
		"origin": String(opts.get("origin", "volley")), "pattern": String(opts.get("pattern", "")),
		"gold_age": 0.0, "gold_turn": Vector2.ZERO
	}


func _can_spawn_gold() -> bool:
	return state == "playing" and int(boss.hp) > 0 and not gold.active and shield.state == "none" and float(gold.cooldown) <= 0.0


func _execute_volley(cfg: Dictionary) -> void:
	var pattern: String = PATTERNS[int(boss.next_pattern) % PATTERNS.size()]
	boss.next_pattern = (int(boss.next_pattern) + 1) % PATTERNS.size()
	var bpos = Vector2(boss.x, boss.y)
	var ppos = Vector2(player.x, player.y)
	var aim = atan2(ppos.y - bpos.y, ppos.x - bpos.x)
	var angles = _get_volley_angles(pattern, aim, cfg, false)
	var speed = (285.0 if pattern == "fan" else (238.0 if pattern == "ring" else 268.0)) * float(cfg.bullet_scale)
	var cand = -1
	if _can_spawn_gold():
		cand = randi_range(0, angles.size() - 1)
	var rr = boss_hit_radius() + 18.0
	for i in range(angles.size()):
		var a: float = angles[i]
		var pos = bpos + Vector2(cos(a), sin(a)) * rr
		shurikens.append(make_shuriken(pos, a, speed, {"candidate": i == cand, "pattern": pattern}))
	sfx("throw")
	add_ring(bpos.x, bpos.y, {"r0": boss_hit_radius() + 12.0, "r1": boss_hit_radius() + 38.0, "life": 0.25, "width": 2.4, "color": Color("c7d6e3")})


func _emit_spin_pair(cfg: Dictionary) -> void:
	var base: float = float(boss.spiral_angle) + float(boss.spin_dir) * float(boss.spin_emit_count) * 0.72
	boss.spin_emit_count = int(boss.spin_emit_count) + 1
	var rr = boss_hit_radius() + 18.0
	var bpos = Vector2(boss.x, boss.y)
	for k in range(2):
		var a = base + float(k) * PI
		shurikens.append(make_shuriken(bpos + Vector2(cos(a), sin(a)) * rr, a, float(cfg.spin_bullet_speed), {"origin": "spin"}))


func _update_boss(dt: float) -> void:
	var b = boss
	var cfg = get_cfg()
	if b.hit_flash > 0.0:
		b.hit_flash = max(0.0, float(b.hit_flash) - dt * 2.8)
	match b.state:
		"spin", "throwTele":
			# 旋轉中直線移動、碰牆反彈（像 DVD 標誌）
			var spd_mul = 0.4 if b.state == "throwTele" else 1.0
			b.angle += (1.0 if int(b.spin_dir) > 0 else -1.0) * 15.0 * dt
			_move_boss_bounce(dt * spd_mul)
			if b.state == "spin":
				b.throw_cd -= dt
				if b.throw_cd <= 0.0:
					b.state = "throwTele"
					b.state_t = float(cfg.tele_throw)
					b.throw_off = randf() * TAU
					sfx("charge_start", -6.0, 0.7)
					show_callout("BOSS 舉起白盾 — 即將分裂成 6 個手裡劍，之後會一直在場內反彈！", "red", 1.8)
			else:
				b.state_t -= dt
				if b.state_t <= 0.0:
					_throw_split_shield(cfg)
					b.state = "spin"
					b.throw_cd = INF  # 只在開場丟一次；之後那批手裡劍整場反彈
			if randf() < dt * 46.0:
				var a = randf() * TAU
				var rr = randf_range(boss_hit_radius() + 6.0, boss_hit_radius() + 40.0)
				var tang = a + PI * 0.5 * float(b.spin_dir)
				add_particle({"shape": "spark", "x": float(b.x) + cos(a) * rr, "y": float(b.y) + sin(a) * rr,
					"vx": cos(tang) * randf_range(110.0, 270.0), "vy": sin(tang) * randf_range(110.0, 270.0),
					"life": randf_range(0.2, 0.4), "size": randf_range(1.0, 2.4), "color": PAL.crimson_hi if randf() < 0.5 else Color("fff6e6"), "drag": 1.2})
		"stagger":
			b.state_t -= dt
			b.angle += 0.16 * dt
			if b.state_t <= 0.0 and int(b.hp) > 0:
				b.state = "spin"
				var a1 = [0.62, 2.52, -0.62, -2.52][randi() % 4] + randf_range(-0.2, 0.2)
				b.vx = cos(a1) * float(cfg.boss_speed)
				b.vy = sin(a1) * float(cfg.boss_speed)
				b.throw_cd = INF  # 硬直後也不再丟，整場只有開場那一批
		_:
			pass


func _move_boss_bounce(dt: float) -> void:
	var b = boss
	var spd = float(get_cfg().boss_speed)
	var v = Vector2(b.vx, b.vy)
	if v.length() < 1.0:
		return
	v = v.normalized() * spd
	var r = BOSS_R_SPIN + 2.0
	var nx = float(b.x) + v.x * dt
	var ny = float(b.y) + v.y * dt
	if nx < AX0 + r:
		nx = AX0 + r
		v.x = abs(v.x)
	elif nx > AX1 - r:
		nx = AX1 - r
		v.x = -abs(v.x)
	if ny < AY0 + r:
		ny = AY0 + r
		v.y = abs(v.y)
	elif ny > AY1 - r:
		ny = AY1 - r
		v.y = -abs(v.y)
	b.x = nx
	b.y = ny
	b.vx = v.x
	b.vy = v.y


func _throw_split_shield(cfg: Dictionary) -> void:
	gold_after_bounces = randi_range(2, 3)
	var bpos = Vector2(boss.x, boss.y)
	var cand = -1
	var rr = boss_hit_radius() + 6.0
	for i in range(DISC_COUNT):
		var a: float = float(boss.throw_off) + float(i) * TAU / float(DISC_COUNT)
		var pos = clamp_to_arena(bpos + Vector2(cos(a), sin(a)) * rr, SHURIKEN_R + 2.0)
		shurikens.append(make_shuriken(pos, a, float(cfg.disc_speed), {"candidate": i == cand}))
	sfx("throw")
	shake = max(shake, 6.0)
	add_ring(bpos.x, bpos.y, {"r0": boss_hit_radius() + 8.0, "r1": boss_hit_radius() + 70.0, "life": 0.35, "width": 3.0, "color": Color("dfe6ee"), "fill": 0.06})


# ===========================================================================
# blue orbs (cleanse marks)
# ===========================================================================
func _update_orbs(dt: float) -> void:
	orb_timer -= dt
	if orb_timer <= 0.0:
		orb_timer = randf_range(6.0, 9.0)
		if orbs.size() < ORB_MAX:
			for k in range(20):
				var pos = Vector2(randf_range(AX0 + 60.0, AX1 - 60.0), randf_range(AY0 + 60.0, AY1 - 60.0))
				if pos.distance_to(Vector2(boss.x, boss.y)) > 160.0 and pos.distance_to(Vector2(player.x, player.y)) > 120.0:
					orbs.append({"x": pos.x, "y": pos.y, "age": 0.0})
					break
	var pp = Vector2(player.x, player.y)
	for i in range(orbs.size() - 1, -1, -1):
		var o: Dictionary = orbs[i]
		o.age += dt
		if float(o.age) > ORB_LIFE:
			orbs.remove_at(i)
			continue
		# walking over it picks it up (no key); it clears every mark the player has
		if state == "playing" and not player.dead and pp.distance_to(Vector2(o.x, o.y)) <= ORB_R + PLAYER_R:
			var had: int = int(player.marks)
			player.marks = 0
			orbs.remove_at(i)
			sfx("pickup", -4.0, 1.4)
			add_ring(o.x, o.y, {"r0": 10.0, "r1": 70.0, "life": 0.4, "width": 3.0, "color": PAL.teal, "fill": 0.1})
			add_text("生命回滿！" if had > 0 else "藍色光球", player.x, player.y - 84.0, Color("9cecf5"), 16.0)


# ===========================================================================
# guards
# ===========================================================================
func _update_guards(dt: float) -> void:
	var p = player
	var cfg = get_cfg()
	for gd in guards:
		gd.flash = max(0.0, float(gd.flash) - dt * 3.5)
		gd.throw_t = max(0.0, float(gd.throw_t) - dt)
		# slide along own wall toward target (spear-throw position or home)
		var to_t = Vector2(float(gd.tx) - float(gd.x), float(gd.ty) - float(gd.y))
		var tl = to_t.length()
		if tl > 0.5:
			var stp = min(tl, GUARD_SLIDE_SPEED * dt)
			gd.x = float(gd.x) + to_t.x / tl * stp
			gd.y = float(gd.y) + to_t.y / tl * stp
		match gd.state:
			"aim":
				pass
			"idle":
				var dx: float = float(p.x) - float(gd.x)
				var dy: float = float(p.y) - float(gd.y)
				if dx * dx + dy * dy <= GUARD_DETECT * GUARD_DETECT:
					_aim_guard(gd, Vector2(float(p.x), float(p.y)))
					gd.state = "windup"
					gd.state_t = float(cfg.guard_windup)
					gd.state_max = float(cfg.guard_windup)
					gd.hit_done = false
					gd.flash = 1.0
					if clock - last_guard_alert > 0.32:
						last_guard_alert = clock
						sfx("charge_start", -10.0, 1.7)
			"windup":
				gd.state_t -= dt
				if gd.state_t <= 0.0:
					gd.state = "thrust"
					gd.state_t = GUARD_THRUST_TIME
					gd.hit_done = false
					sfx("shield_throw", -9.0, 1.25)
					spawn_burst(float(gd.x) + float(gd.ix) * 40.0, float(gd.y) + float(gd.iy) * 40.0, 6, {
						"colors": [PAL.amber, PAL.gold], "speed": [40.0, 170.0], "size": [1.0, 2.4], "life": [0.14, 0.3],
						"dir": float(gd.angle), "spread": 0.55
					})
			"thrust":
				gd.state_t -= dt
				if not gd.hit_done and p.stun <= 0.0 and state == "playing" and not dash_iframes():
					var rx: float = float(p.x) - float(gd.x)
					var ry: float = float(p.y) - float(gd.y)
					var along: float = rx * float(gd.ix) + ry * float(gd.iy)
					var lat: float = rx * float(gd.lx) + ry * float(gd.ly)
					if along >= 4.0 and along <= GUARD_REACH + 6.0 and abs(lat) <= GUARD_HIT_HALF:
						gd.hit_done = true
						gd.flash = 1.0
						if p.cc_immune > 0.0:
							_add_npc_mark("guard")   # CC-immune: no knockback, but the stab still counts
						else:
							_apply_stun("guard", Vector2(gd.ix, gd.iy), GUARD_KNOCK, GUARD_STUN)
						if state != "playing":
							break
				if gd.state_t <= 0.0:
					gd.state = "recover"
					gd.state_t = GUARD_RECOVER
			"recover":
				gd.state_t -= dt
				if gd.state_t <= 0.0:
					gd.state = "idle"
					gd.state_t = 0.0
					gd.tx = gd.hx
					gd.ty = gd.hy
					_aim_guard(gd, Vector2.INF)


# The soldier turns toward the player when alerted (stab can't sweep more than 70° off
# the inward direction); Vector2.INF resets to facing straight into the hall.
func _aim_guard(gd: Dictionary, target: Vector2) -> void:
	var inward = Vector2(float(gd.hix), float(gd.hiy))
	var d = inward
	if target != Vector2.INF:
		var to = target - Vector2(float(gd.x), float(gd.y))
		if to.length() > 1.0:
			var ang = clampf(inward.angle_to(to.normalized()), -deg_to_rad(70.0), deg_to_rad(70.0))
			d = inward.rotated(ang)
	gd.ix = d.x
	gd.iy = d.y
	gd.lx = -d.y
	gd.ly = d.x
	gd.angle = atan2(d.y, d.x)


# ===========================================================================
# spears from top / bottom / left / right
# ===========================================================================
func _spawn_spear_wave() -> void:
	var cfg = get_cfg()
	# one wave = 5 parallel lanes along one axis; neighbouring lanes come from opposite walls
	# spear lanes only cross the hall left <-> right (user: top/bottom lanes make it too easy)
	var vertical: bool = false
	var side_a: String = ("top" if randf() < 0.5 else "bottom") if vertical else ("left" if randf() < 0.5 else "right")
	var side_b: String = {"top": "bottom", "bottom": "top", "left": "right", "right": "left"}[side_a]
	last_spear_side = side_a
	var lo: float = (AX0 if vertical else AY0) + SPEAR_LANE_HALF + 2.0
	var hi: float = (AX1 if vertical else AY1) - SPEAR_LANE_HALF - 2.0
	var span: float = float(SPEAR_LANE_OFFSETS[SPEAR_LANE_OFFSETS.size() - 1])
	var first: float = randf_range(lo, maxf(lo, hi - span))
	var lanes: Array = []
	var lane_sides: Array = []
	for k in range(SPEAR_LANE_OFFSETS.size()):
		lanes.append(first + float(SPEAR_LANE_OFFSETS[k]))
		lane_sides.append(side_a if k == 0 or k == SPEAR_LANE_OFFSETS.size() - 1 else side_b)

	var used: Array = []
	for li in range(lanes.size()):
		var lane: float = lanes[li]
		var side: String = lane_sides[li]
		# the soldier standing on that wall walks to the lane and throws the javelin
		var thrower = -1
		var best = INF
		for gd in guards:
			if gd.side != side or used.has(int(gd.i)) or gd.state == "windup" or gd.state == "thrust":
				continue
			var dd = abs((float(gd.hx) if vertical else float(gd.hy)) - float(lane))
			if dd < best:
				best = dd
				thrower = int(gd.i)
		if thrower >= 0:
			used.append(thrower)
			var tg: Dictionary = guards[thrower]
			tg.state = "aim"
			tg.state_t = float(cfg.spear_warn)
			if vertical:
				tg.tx = float(lane)
			else:
				tg.ty = float(lane)
		var entry = Vector2.ZERO
		var exit_p = Vector2.ZERO
		var dir = Vector2.ZERO
		var chord = 0.0
		if vertical:
			var x: float = float(lane)
			if side == "top":
				entry = Vector2(x, AY0 - 2.0)
				exit_p = Vector2(x, AY1 + 2.0)
				dir = Vector2(0.0, 1.0)
			else:
				entry = Vector2(x, AY1 + 2.0)
				exit_p = Vector2(x, AY0 - 2.0)
				dir = Vector2(0.0, -1.0)
			chord = AH + 4.0
		else:
			var y: float = float(lane)
			if side == "left":
				entry = Vector2(AX0 - 2.0, y)
				exit_p = Vector2(AX1 + 2.0, y)
				dir = Vector2(1.0, 0.0)
			else:
				entry = Vector2(AX1 + 2.0, y)
				exit_p = Vector2(AX0 - 2.0, y)
				dir = Vector2(-1.0, 0.0)
			chord = AW + 4.0
		spear_warns.append({
			"id": ids + 1, "side": side, "dir": dir, "entry": entry, "exit": exit_p, "chord": chord,
			"lane": float(lane), "timer": float(cfg.spear_warn), "total": float(cfg.spear_warn), "guard": thrower
		})
		ids += 1
	sfx("charge_start", -8.0, 0.45)


func _launch_lances(w: Dictionary) -> void:
	var dir: Vector2 = w.dir
	var gi = int(w.get("guard", -1))
	if gi >= 0 and gi < guards.size():
		var tg: Dictionary = guards[gi]
		tg.throw_t = 0.35
		tg.state = "recover"
		tg.state_t = GUARD_RECOVER
	for i in range(SPEAR_COUNT):
		ids += 1
		var back = 72.0 + float(i) * SPEAR_SPACING
		var start: Vector2 = w.entry - dir * back
		lances.append({
			"id": ids, "x": start.x, "y": start.y, "dir": dir, "angle": atan2(dir.y, dir.x), "traveled": 0.0,
			"max_travel": float(w.chord) + 72.0 + float(SPEAR_COUNT - 1) * SPEAR_SPACING + 190.0, "age": 0.0, "hit_done": false
		})
	sfx("shield_throw", -7.0, 0.7)
	add_ring(w.entry.x, w.entry.y, {"r0": 12.0, "r1": 62.0, "life": 0.24, "width": 2.4, "color": PAL.amber})


func _update_spears(dt: float) -> void:
	var cfg = get_cfg()
	var p = player

	spear_timer -= dt
	if spear_timer <= 0.0:
		_spawn_spear_wave()
		spear_timer = randf_range(float(cfg.spear_min), float(cfg.spear_max))

	for i in range(spear_warns.size() - 1, -1, -1):
		var w: Dictionary = spear_warns[i]
		w.timer -= dt
		if w.timer <= 0.0:
			_launch_lances(w)
			spear_warns.remove_at(i)

	for i in range(lances.size() - 1, -1, -1):
		var l: Dictionary = lances[i]
		var dir: Vector2 = l.dir
		var step = SPEAR_SPEED * dt
		l.x += dir.x * step
		l.y += dir.y * step
		l.traveled += step
		l.age += dt
		if not l.hit_done and state == "playing" and p.stun <= 0.0 and not dash_iframes():
			var rel = Vector2(p.x, p.y) - Vector2(l.x, l.y)
			var along: float = rel.dot(dir)
			var lat: float = rel.dot(Vector2(-dir.y, dir.x))
			if abs(along) <= SPEAR_LEN * 0.5 + 2.0 and abs(lat) <= SPEAR_HIT_HALF + 4.0:
				if inside_arena(Vector2(p.x, p.y), 12.0):
					l.hit_done = true
					if p.cc_immune > 0.0:
						_add_npc_mark("spear")
					else:
						_apply_stun("spear", dir, 238.0, 1.3)
		if randf() < dt * 26.0:
			add_particle({"shape": "dot", "x": float(l.x) - dir.x * randf_range(30.0, 64.0) + randf_range(-5.0, 5.0),
				"y": float(l.y) - dir.y * randf_range(30.0, 64.0) + randf_range(-5.0, 5.0),
				"vx": randf_range(-18.0, 18.0), "vy": randf_range(-18.0, 18.0), "life": randf_range(0.18, 0.36),
				"size": randf_range(1.2, 2.6), "color": PAL.gold_hi if randf() < 0.5 else PAL.teal, "drag": 1.6})
		if float(l.traveled) > float(l.max_travel):
			lances.remove_at(i)


# ===========================================================================
# stun / knockback / death
# ===========================================================================
func _compute_knock_target(from: Vector2, dir: Vector2, dist: float) -> Vector2:
	var to = from
	var safe = boss_hit_radius() + PLAYER_R + 18.0
	var bpos = Vector2(boss.x, boss.y)
	var steps = 28
	var step_len = dist / float(steps)
	for i in range(steps):
		to += dir * step_len
		to = clamp_to_arena(to, PLAYER_R + 3.0)
		for k in range(2):
			var d = to - bpos
			var l = d.length()
			if l < safe:
				if l < 0.001:
					to = bpos - dir * safe
				else:
					to = bpos + d / l * safe
				to = clamp_to_arena(to, PLAYER_R + 3.0)
	return to


func _add_npc_mark(kind: String) -> void:
	var p = player
	if state != "playing" or p.dead:
		return
	p.marks = min(5, int(p.marks) + 1)
	if kind == "guard":
		stats.guard_hits = int(stats.guard_hits) + 1
	else:
		stats.spear_hits = int(stats.spear_hits) + 1
	p.hit_flash = 1.0
	shake = max(shake, 8.0)
	flash_red = max(flash_red, 0.25)
	sfx("hurt")
	add_text("-1 生命", p.x, p.y - 84.0, Color("ff9f96"), 16.0)
	show_callout(("被深淵守衛戳中！" if kind == "guard" else "被長槍貫穿！") + "生命 %d/5" % (5 - int(p.marks)), "amber", 1.8)
	if _hp_depleted():
		_start_ending("defeat", "shuriken")


func _apply_stun(kind: String, dir: Vector2, distance: float, stun_dur: float) -> void:
	var p = player
	if state != "playing" or p.stun > 0.0 or p.cc_immune > 0.0:
		return
	var was_charging: bool = p.charging
	p.charging = false
	p.charge = 0.0
	p.charge_step = 0
	p.blocking_t = 0.0
	p.block_lock = 0.0
	p.dash_t = 0.0

	p.stun = stun_dur
	p.stun_max = stun_dur
	p.knock_sx = p.x
	p.knock_sy = p.y
	var from = Vector2(p.x, p.y)
	var target = _compute_knock_target(from, dir, distance)
	p.knock_ex = target.x
	p.knock_ey = target.y
	p.knock_t = 0.0
	p.knock_dur = clampf(0.32 + (target - from).length() / 760.0, 0.34, 0.48)
	p.walk_phase = 0.0
	p.is_moving = false

	if kind == "guard":
		stats.guard_hits = int(stats.guard_hits) + 1
	else:
		stats.spear_hits = int(stats.spear_hits) + 1

	shake = max(shake, 16.0 if kind == "guard" else 18.0)
	hitstop = max(hitstop, 0.07)
	p.hit_flash = 1.0
	flash_red = max(flash_red, 0.32)
	flash_white = max(flash_white, 0.07)
	sfx("cc")
	add_ring(p.x, p.y - 8.0, {"r0": 10.0, "r1": 72.0, "life": 0.38, "width": 3.5, "color": PAL.amber, "fill": 0.08})
	spawn_burst(p.x, p.y - 8.0, 18, {"colors": [PAL.amber, PAL.gold, Color("fff4dc")], "speed": [90.0, 360.0], "size": [1.3, 3.0], "life": [0.22, 0.5], "drag": 2.1})
	# impact: spark cone in the knock direction + dust ring on the floor
	spawn_burst(p.x, p.y - 6.0, 22, {"colors": [Color("fff4dc"), PAL.amber], "speed": [220.0, 520.0], "size": [1.4, 3.2], "life": [0.15, 0.35], "dir": dir.angle(), "spread": 0.6, "drag": 2.6})
	for i in range(10):
		var a = randf() * TAU
		add_particle({"shape": "dust", "x": float(p.x) + cos(a) * 8.0, "y": float(p.y) + 4.0 + sin(a) * 4.0,
			"vx": cos(a) * randf_range(40.0, 110.0), "vy": sin(a) * randf_range(20.0, 50.0), "life": randf_range(0.5, 0.9),
			"size": randf_range(14.0, 24.0), "grow": 20.0, "alpha": 0.3, "color": Color("b59a78"), "drag": 2.0, "under": true})
	add_text("擊飛！", p.x, p.y - 60.0, Color("ffd08a"), 22.0)
	# NPC attacks (guard stab / thrown spear) also add a mark, same as a shuriken hit
	p.marks = min(5, int(p.marks) + 1)
	add_text("-1 生命", p.x, p.y - 84.0, Color("ff9f96"), 16.0)
	var base_txt = "被深淵守衛戳中！擊飛暈眩・生命 %d/5" if kind == "guard" else "被長槍貫穿！擊飛暈眩・生命 %d/5"
	base_txt = base_txt % (5 - int(p.marks))
	show_callout(base_txt + (" — 集氣已中斷！" if was_charging else ""), "amber", 2.3)
	if was_charging:
		stats.interrupts = int(stats.interrupts) + 1
		add_text("集氣中斷！", p.x, p.y - 96.0, Color("ffb37a"), 18.0, 1.1)
		sfx("charge_cancel", 2.0, 0.8)
	if _hp_depleted():
		_start_ending("defeat", "shuriken")


func _check_boss_contact() -> void:
	if state != "playing":
		return
	if boss.state == "dying":
		return
	var d = Vector2(player.x, player.y) - Vector2(boss.x, boss.y)
	if d.length() < boss_hit_radius() + PLAYER_R - 3.0:
		if lives_infinite():
			# practice mode: push the player out instead of ending the run
			var n: Vector2 = d.normalized() if d.length() > 0.01 else Vector2.RIGHT
			var out: Vector2 = Vector2(boss.x, boss.y) + n * (boss_hit_radius() + PLAYER_R + 6.0)
			out = clamp_to_rect_local(out, PLAYER_R + 2.0)
			player.x = out.x
			player.y = out.y
			if clock >= boss_touch_cd:
				boss_touch_cd = clock + 1.0
				sfx("hurt")
				flash_red = max(flash_red, 0.3)
				add_text("碰到 BOSS！（無限生命：本來會即死）", player.x, player.y - 84.0, Color("ff9f96"), 15.0, 1.4)
			return
		_start_ending("defeat", "boss")


# ===========================================================================
# shurikens / gold
# ===========================================================================
func _turn_golden(sh: Dictionary, cfg: Dictionary) -> void:
	var sp = float(cfg.gold_speed)
	var cur = Vector2(sh.vx, sh.vy)
	var ang = cur.angle() if cur.length() > 0.001 else 0.0
	sh.vx = cos(ang) * sp
	sh.vy = sin(ang) * sp
	sh.speed = sp
	sh.r = GOLD_R
	sh.golden = true
	sh.candidate = false
	sh.spin = 10.5 * (1.0 if randf() < 0.5 else -1.0)
	sh.gold_age = 0.0
	sh.gold_turn = Vector2(sh.x, sh.y)
	sh.rot = ang
	gold.active = true
	gold.shuriken_id = sh.id
	gold_lane_trail = []
	flash_gold = max(flash_gold, 0.16)
	shake = max(shake, 5.0)
	sfx("gold")
	add_ring(sh.x, sh.y, {"r0": 10.0, "r1": 104.0, "life": 0.52, "width": 4.0, "color": PAL.gold_hi, "fill": 0.08})
	add_ring(sh.x, sh.y, {"r0": 128.0, "r1": 22.0, "life": 0.4, "width": 2.5, "color": PAL.gold})
	spawn_burst(sh.x, sh.y, 28, {"colors": [PAL.gold_hi, PAL.gold, Color("fff7e2")], "speed": [80.0, 330.0], "size": [1.4, 3.4], "life": [0.25, 0.6], "drag": 2.0})
	for i in range(8):
		add_particle({"shape": "shard", "x": float(sh.x) + randf_range(-10.0, 10.0), "y": float(sh.y) + randf_range(-10.0, 10.0),
			"vx": randf_range(-80.0, 80.0), "vy": randf_range(-80.0, 80.0), "life": randf_range(0.35, 0.65),
			"size": randf_range(2.5, 4.5), "color": PAL.gold, "drag": 2.0, "rot": randf() * TAU, "vr": randf_range(-8.0, 8.0)})
	show_callout("手裡劍撞牆變成黃金！擋在它的路徑前方，逼近時按 G 格擋", "gold", 3.6)


func _resolve_gold_lost(reason: String, cfg: Dictionary) -> void:
	gold.active = false
	gold.shuriken_id = -1
	gold.cooldown = float(cfg.gold_cd_fail)
	if reason == "expire":
		show_callout("黃金手裡劍消散了…等待 BOSS 下一次丟盾", "amber", 2.3)


func _update_shurikens(dt: float) -> void:
	var p = player
	var cfg = get_cfg()
	if float(gold.cooldown) > 0.0:
		gold.cooldown = max(0.0, float(gold.cooldown) - dt)
	# golden lane trailing dots on the floor
	if gold.active and shurikens.size() > 0 and randf() < dt * 20.0:
		var gsh = _find_gold_shuriken()
		if not gsh.is_empty():
			gold_lane_trail.append({"x": float(gsh.x), "y": float(gsh.y), "life": 0.65})
	for i in range(gold_lane_trail.size() - 1, -1, -1):
		gold_lane_trail[i].life -= dt
		if gold_lane_trail[i].life <= 0.0:
			gold_lane_trail.remove_at(i)

	for sh in shurikens:
		if not sh.alive:
			continue
		sh.age += dt
		sh.hit_cd = max(0.0, float(sh.get("hit_cd", 0.0)) - dt)
		sh.x += float(sh.vx) * dt
		sh.y += float(sh.vy) * dt
		sh.traveled += float(sh.speed) * dt
		sh.rot += float(sh.spin) * dt
		if sh.golden:
			sh.gold_age += dt

		# bounce off the rectangular walls; the candidate turns golden on its first wall impact
		var r0: float = float(sh.r)
		var bounced = false
		if float(sh.x) < AX0 + r0:
			sh.x = AX0 + r0
			sh.vx = abs(float(sh.vx))
			bounced = true
		elif float(sh.x) > AX1 - r0:
			sh.x = AX1 - r0
			sh.vx = -abs(float(sh.vx))
			bounced = true
		if float(sh.y) < AY0 + r0:
			sh.y = AY0 + r0
			sh.vy = abs(float(sh.vy))
			bounced = true
		elif float(sh.y) > AY1 - r0:
			sh.y = AY1 - r0
			sh.vy = -abs(float(sh.vy))
			bounced = true
		# the first white disc to hit a wall while a gold one is needed turns golden
		if bounced:
			sh.bounces = int(sh.get("bounces", 0)) + 1
		# a disc turns golden only after it has hit the walls 2-3 times (ref: not on the first bounce)
		if bounced and not sh.golden and int(sh.bounces) >= gold_after_bounces and _can_spawn_gold():
			_turn_golden(sh, cfg)

		# G guard: only works when standing right in front of the golden shuriken's path
		if sh.golden and p.blocking_t > 0.0 and _in_gold_path(sh):
			_block_success(sh, cfg)
			continue

		var rr: float = (GOLD_R if sh.golden else SHURIKEN_R) + PLAYER_R - 8.0
		if Vector2(p.x, p.y).distance_to(Vector2(sh.x, sh.y)) <= rr:
			if float(sh.get("hit_cd", 0.0)) <= 0.0 and p.invuln <= 0.0 and not dash_iframes():
				_hit_player_with_shuriken(sh, cfg)
				if state != "playing":
					break
	shurikens = shurikens.filter(func(s): return s.alive)


func _hit_player_with_shuriken(sh: Dictionary, cfg: Dictionary) -> void:
	var p = player
	var was_golden: bool = sh.golden
	# the disc keeps flying; the same disc can't hurt again for 1 s
	sh.hit_cd = 1.0

	p.marks = min(5, int(p.marks) + 1)
	stats.shuriken_hits = int(stats.shuriken_hits) + 1
	p.hit_flash = 1.0
	p.blocking_t = 0.0
	p.block_lock = 0.0
	shake = max(shake, 12.0)
	flash_red = max(flash_red, 0.42)
	flash_white = max(flash_white, 0.06)
	sfx("hurt")
	var colors: Array = [PAL.gold, PAL.gold_hi, Color("fff7e2")] if was_golden else [PAL.crimson, Color("ffd5d5"), Color("ff5f5f")]
	spawn_burst(sh.x, sh.y, 24, {"colors": colors, "speed": [100.0, 420.0], "size": [1.5, 3.6], "life": [0.22, 0.55], "drag": 2.0})
	add_ring(p.x, p.y, {"r0": 14.0, "r1": 76.0, "life": 0.35, "width": 4.0, "color": PAL.gold if was_golden else PAL.crimson, "fill": 0.1})
	add_text("黃金手裡劍命中！ -1 生命" if was_golden else "手裡劍命中！ -1 生命", p.x, p.y - 84.0, Color("ff9f96"), 16.0)

	if _hp_depleted():
		if p.charging:
			p.charging = false
			p.charge = 0.0
			p.charge_step = 0
		_start_ending("defeat", "shuriken")
		return

	if was_golden:
		show_callout("沒擋到黃金手裡劍！生命 %d/5 — 等待下一次機會" % (5 - int(p.marks)), "red", 1.9)
	else:
		var extra = " — 再中一次即死！" if int(p.marks) >= 4 else ""
		show_callout("手裡劍命中！生命 %d/5%s" % [5 - int(p.marks), extra], "red", 1.9)


func _find_drop_pos(from_dir: Vector2, dist: float) -> Vector2:
	var p = player
	var bpos = Vector2(boss.x, boss.y)
	var min_sep = boss_hit_radius() + PLAYER_R + SHIELD_R + 26.0
	var base = from_dir.normalized()
	var dirs: Array = [base, base.rotated(PI * 0.25), base.rotated(-PI * 0.25), -base]
	for dvec in dirs:
		var pos = clamp_to_arena(Vector2(p.x, p.y) + dvec * dist, 26.0)
		if pos.distance_to(bpos) >= min_sep and pos.distance_to(Vector2(p.x, p.y)) >= 36.0:
			return pos
	return clamp_to_arena(Vector2(p.x, p.y) + base * 42.0, 26.0)


func _in_gold_path(sh: Dictionary) -> bool:
	var v = Vector2(sh.vx, sh.vy)
	if v.length() < 1.0:
		return false
	var dir = v.normalized()
	var rel = Vector2(player.x, player.y) - Vector2(sh.x, sh.y)
	var along = rel.dot(dir)       # >0: player is ahead of the shuriken
	var lateral = absf(rel.cross(dir))
	return along >= -PLAYER_R and along <= GOLD_BLOCK_RADIUS and lateral <= GOLD_R + PLAYER_R


func _block_success(sh: Dictionary, cfg: Dictionary) -> void:
	var p = player
	sh.alive = false
	var sp = Vector2(sh.x, sh.y)
	gold.active = false
	gold.shuriken_id = -1
	gold.cooldown = float(cfg.gold_cd_block)
	stats.blocks = int(stats.blocks) + 1
	p.blocking_t = 0.0
	p.block_lock = 0.18
	p.facing = atan2(sp.y - float(p.y), sp.x - float(p.x))

	var drop_pos = _find_drop_pos(sp - Vector2(p.x, p.y), 52.0)
	shield.state = "ground"
	shield.x = drop_pos.x
	shield.y = drop_pos.y
	shield.vx = 0.0
	shield.vy = 0.0
	shield.rot = 0.0
	shield.drop_t = 0.0
	shield.age = 0.0
	shield.bob = 0.0
	shield.flight_age = 0.0

	hitstop = max(hitstop, 0.075)
	shake = max(shake, 9.0)
	flash_gold = max(flash_gold, 0.26)
	sfx("block")
	add_ring(p.x, p.y, {"r0": GOLD_BLOCK_RADIUS - 4.0, "r1": GOLD_BLOCK_RADIUS + 28.0, "life": 0.45, "width": 5.0, "color": PAL.gold_hi, "fill": 0.05})
	add_ring(sp.x, sp.y, {"r0": 12.0, "r1": 84.0, "life": 0.4, "width": 4.0, "color": PAL.gold})
	spawn_burst(sp.x, sp.y, 34, {"colors": [PAL.gold, PAL.gold_hi, Color("fff7e2")], "speed": [120.0, 460.0], "size": [1.5, 3.8], "life": [0.25, 0.65], "drag": 2.2})
	spawn_burst(sp.x, sp.y, 10, {"shape": "dot", "colors": [Color("fff7e2")], "speed": [40.0, 160.0], "size": [1.5, 3.0], "life": [0.3, 0.7], "drag": 1.6})
	add_text("格擋成功！", p.x, p.y - 86.0, Color("fff0b8"), 21.0, 1.1)
	add_text("盾牌掉落", drop_pos.x, drop_pos.y - 44.0, Color("ffe7a6"), 15.0, 1.1)
	show_callout("格擋成功！盾牌掉落 — 走到盾牌旁按 G 撿起", "gold", 3.2)


# ===========================================================================
# shield entity
# ===========================================================================
func _pick_up_shield() -> void:
	var p = player
	shield.state = "carried"
	shield.x = p.x
	shield.y = p.y
	shield.drop_t = 0.0
	shield.age = 0.0
	sfx("pickup")
	flash_gold = max(flash_gold, 0.1)
	shake = max(shake, 4.0)
	add_ring(p.x, p.y, {"r0": 12.0, "r1": 58.0, "life": 0.35, "width": 3.0, "color": PAL.gold, "fill": 0.1})
	spawn_burst(p.x, p.y - 6.0, 16, {"colors": [PAL.gold, PAL.gold_hi, Color("fff7e2")], "speed": [50.0, 220.0], "size": [1.2, 3.0], "life": [0.25, 0.5], "drag": 2.0})
	add_text("深淵壁壘入手！", p.x, p.y - 86.0, Color("ffe7a6"), 19.0)
	show_callout("已撿起盾牌！按住 Q 集氣 0.5 秒，集滿瞬間自動朝游標射出（集氣時不能移動）", "gold", 3.6)


func _land_shield_at(pos: Vector2, cause: String) -> void:
	shield.state = "ground"
	shield.x = pos.x
	shield.y = pos.y
	shield.vx = 0.0
	shield.vy = 0.0
	shield.drop_t = 0.0
	shield.age = 0.0
	shield.flight_age = 0.0
	shield.rot = 0.0
	shield.bob = 0.0
	sfx("shield_land")
	shake = max(shake, 5.0)
	flash_gold = max(flash_gold, 0.08)
	add_ring(pos.x, pos.y, {"r0": 8.0, "r1": 58.0, "life": 0.38, "width": 3.0, "color": PAL.gold, "fill": 0.08})
	spawn_burst(pos.x, pos.y, 16, {"colors": [PAL.gold, PAL.gold_hi], "speed": [50.0, 220.0], "size": [1.2, 3.0], "life": [0.22, 0.5], "drag": 2.0})
	add_text("盾牌撞牆落地！" if cause == "wall" else "盾牌掉落！", pos.x, pos.y - 46.0, Color("ffe7a6"), 15.0)
	if cause == "wall":
		if int(stats.hits) > 0 and not endless:
			show_callout("盾牌撞牆落地了！走過去按 G 撿回，再射最後一擊", "amber", 3.0)
		else:
			show_callout("盾牌撞牆落地了！走過去按 G 撿回再射", "amber", 3.0)


func _update_shield_entity(dt: float) -> void:
	var s = shield
	var p = player
	if s.state == "none":
		return
	s.age += dt
	s.bob += dt
	if s.state == "pending":
		s.pending_t = float(s.get("pending_t", 0.0)) - dt
		if float(s.pending_t) <= 0.0:
			s.state = "ground"
			s.age = 0.0
			s.drop_t = 0.0
			sfx("shield_land")
			add_ring(s.x, s.y, {"r0": 8.0, "r1": 46.0, "life": 0.35, "width": 2.4, "color": PAL.teal, "fill": 0.08})
		return
	if s.state == "ground":
		if s.drop_t < 1.0:
			s.drop_t = min(1.0, float(s.drop_t) + dt)
		return
	if s.state == "carried":
		s.x = p.x
		s.y = p.y
		return

	# flying
	s.rot += dt * 22.0
	s.flight_age += dt
	var cur = Vector2(s.x, s.y)
	var nxt = cur + Vector2(s.vx, s.vy) * dt
	var dir = Vector2(s.vx, s.vy).normalized()

	if boss.state != "dying" and int(boss.hp) > 0:
		var hit_r = boss_hit_radius() + SHIELD_R - 4.0
		var seg = nxt - cur
		var bpos = Vector2(boss.x, boss.y)
		var t = 0.0
		if seg.length_squared() > 0.0001:
			t = clampf((bpos - cur).dot(seg) / seg.length_squared(), 0.0, 1.0)
		var closest = cur + seg * t
		if closest.distance_to(bpos) <= hit_r:
			s.x = closest.x
			s.y = closest.y
			_handle_shield_boss_hit(dir)
			return

	s.x = nxt.x
	s.y = nxt.y

	if randf() < dt * 64.0:
		add_particle({"shape": "dot", "x": float(s.x) + randf_range(-5.0, 5.0), "y": float(s.y) + randf_range(-5.0, 5.0),
			"vx": randf_range(-24.0, 24.0) - dir.x * 34.0, "vy": randf_range(-24.0, 24.0) - dir.y * 34.0,
			"life": randf_range(0.22, 0.45), "size": randf_range(1.6, 3.4), "color": PAL.gold_hi if randf() < 0.5 else PAL.gold, "drag": 1.6})

	# hit rectangular wall
	if s.x <= AX0 + SHIELD_R + 3.0 or s.x >= AX1 - SHIELD_R - 3.0 or s.y <= AY0 + SHIELD_R + 3.0 or s.y >= AY1 - SHIELD_R - 3.0 or float(s.flight_age) > 8.0:
		var land = clamp_to_arena(Vector2(s.x, s.y), SHIELD_R + 14.0)
		s.x = land.x
		s.y = land.y
		_land_shield_at(land, "wall")


func _big_boss_hit_fx(hit_pos: Vector2, final: bool) -> void:
	var bpos = Vector2(boss.x, boss.y)
	shake = max(shake, 26.0 if final else 22.0)
	add_ring(hit_pos.x, hit_pos.y, {"r0": 20.0, "r1": 370.0 if final else 270.0, "life": 0.62, "width": 8.0 if final else 6.0, "color": PAL.gold_hi, "fill": 0.16})
	add_ring(hit_pos.x, hit_pos.y, {"r0": 8.0, "r1": 240.0 if final else 180.0, "life": 0.48, "width": 4.0, "color": Color("fff7e6")})
	add_ring(bpos.x, bpos.y, {"r0": 30.0, "r1": 280.0 if final else 210.0, "life": 0.55, "width": 4.0, "color": PAL.crimson, "fill": 0.08})
	add_ring(bpos.x, bpos.y, {"r0": 60.0, "r1": 440.0 if final else 330.0, "life": 0.8, "width": 2.5, "color": PAL.gold})
	spawn_burst(hit_pos.x, hit_pos.y, 90 if final else 64, {"colors": [PAL.gold_hi, PAL.gold, Color("fff7e2")], "speed": [140.0, 820.0 if final else 620.0], "size": [1.6, 4.6], "life": [0.35, 1.0], "drag": 1.8})
	spawn_burst(bpos.x, bpos.y, 46 if final else 32, {"shape": "shard", "colors": [PAL.gold, PAL.gold_hi, Color("fff7e2")], "speed": [80.0, 420.0 if final else 320.0], "size": [2.0, 4.4], "life": [0.35, 0.85], "drag": 1.2, "spin": 12.0})
	spawn_burst(bpos.x, bpos.y, 22 if final else 14, {"shape": "dot", "colors": [PAL.crimson], "speed": [50.0, 220.0], "size": [2.0, 4.2], "life": [0.3, 0.6], "drag": 1.5})
	if final:
		spawn_burst(bpos.x, bpos.y, 42, {"colors": [PAL.gold_hi, Color("fff7e2")], "speed": [60.0, 520.0], "size": [1.4, 4.0], "life": [0.5, 1.3], "drag": 1.0})


func _clear_field_for_boss_hit() -> void:
	# white discs keep flying (as in the raid); only the golden one and spear warnings reset
	for sh in shurikens:
		if sh.golden:
			sh.alive = false
	shurikens = shurikens.filter(func(x): return x.alive)
	spear_warns.clear()
	lances.clear()
	gold.active = false
	gold.shuriken_id = -1
	for gd in guards:
		if gd.state != "idle":
			gd.state = "recover"
			gd.state_t = 0.75
		gd.hit_done = false
		gd.tx = gd.hx
		gd.ty = gd.hy


func _handle_shield_boss_hit(dir: Vector2) -> void:
	var b = boss
	var s = shield
	var cfg_before = get_cfg()
	var geom_r = boss_hit_radius() + 4.0
	var bpos = Vector2(b.x, b.y)
	var hit_pos = bpos - dir * geom_r
	stats.hits = int(stats.hits) + 1
	if not endless:
		b.hp = max(0, int(b.hp) - 1)
	var final: bool = int(b.hp) <= 0
	_update_endless_cfg()
	_clear_field_for_boss_hit()

	if final:
		s.state = "none"
		s.x = hit_pos.x
		s.y = hit_pos.y
		s.vx = 0.0
		s.vy = 0.0
		s.flight_age = 0.0
		b.hp = 0
		_big_boss_hit_fx(hit_pos, true)
		add_text("深淵壁壘擊碎！", b.x, b.y - 130.0, Color("fff2c0"), 24.0, 1.6, -24.0, true)
		add_text("盾牌碎裂 — 討伐完成", b.x, b.y - 98.0, Color("ffe7a6"), 16.0, 1.6, -18.0)
		_start_ending("victory", "")
		return

	# first hit: boss staggers in place for 2.6s
	var new_bpos = clamp_to_arena(bpos + dir * BOSS_HIT_KNOCK, BOSS_R_SPIN + 4.0)
	b.x = new_bpos.x
	b.y = new_bpos.y
	var min_sep = BOSS_R + SHIELD_R + 46.0
	if hit_pos.distance_to(new_bpos) < min_sep:
		hit_pos = new_bpos - dir * min_sep
		hit_pos = clamp_to_arena(hit_pos, SHIELD_R + 14.0)

	b.hit_flash = 1.0
	b.phase = 2
	b.state = "stagger"
	b.state_t = BOSS_STAGGER_TIME
	b.attack_cd = 0.95
	b.volleys_since_spin = 0
	b.next_pattern = (int(b.next_pattern) + 1) % PATTERNS.size()
	b.spin_emit_t = 0.0

	# ref 78.5 -> 80.0 s: after hitting the boss the shield vanishes and only reappears on the
	# floor ~1.5 s later; until then it cannot be picked up
	s.state = "pending"
	s.pending_t = SHIELD_DROP_DELAY
	s.x = hit_pos.x
	s.y = hit_pos.y
	s.vx = 0.0
	s.vy = 0.0
	s.rot = 0.0
	s.drop_t = 0.0
	s.age = 0.0
	s.flight_age = 0.0
	s.bob = 0.0

	gold.cooldown = float(cfg_before.gold_cd_block)
	spear_timer = 1.9
	last_spear_side = ""
	hitstop = max(hitstop, 0.13)
	flash_gold = max(flash_gold, 0.44)
	flash_white = max(flash_white, 0.14)
	sfx("boss_hit")
	_big_boss_hit_fx(hit_pos, false)
	add_text("盾擊命中 ×%d！" % int(stats.hits) if endless else "盾擊命中！", b.x, b.y - 130.0, Color("fff0bc"), 22.0, 1.4, -26.0, true)
	add_text("BOSS 原地失衡 %.1f 秒" % BOSS_STAGGER_TIME, b.x, b.y - 100.0, Color("ffe7a6"), 16.0, 1.5, -18.0)
	add_text("盾牌掉落 — 撿回再射！", hit_pos.x, hit_pos.y - 48.0, Color("ffe7a6"), 15.0, 1.4, -24.0)
	if endless:
		var lv: int = endless_level()
		var tail: String = "BOSS 進入第二階段" if int(stats.hits) == 1 else ("BOSS 已達最高速度" if lv >= ENDLESS_MAX_LV else "BOSS 加速（Lv.%d）" % lv)
		var rec: String = "・刷新紀錄！" if best_endless > 0 and int(stats.hits) > best_endless else ""
		show_callout("第 %d 次命中%s — %s，撿回盾牌繼續" % [int(stats.hits), rec, tail], "violet", 3.6)
	else:
		show_callout("盾擊命中！BOSS 原地失衡 %.1f 秒 — 盾牌掉在命中點，按 G 撿回再射最後一擊" % BOSS_STAGGER_TIME, "gold", 4.2)


# ===========================================================================
# endings / result
# ===========================================================================
func _start_ending(kind: String, cause: String) -> void:
	if state != "playing":
		return
	state = "ending"
	ending_kind = kind
	ending = {"kind": kind, "cause": cause, "t": 0.0, "dur": 2.35 if kind == "victory" else 1.6}
	var p = player
	var was_charging: bool = p.charging
	walking = false
	p.charging = false
	p.charge = 0.0
	p.charge_step = 0
	p.blocking_t = 0.0
	p.block_lock = 0.0
	p.dash_t = 0.0
	_set_cursor(false)

	if kind == "victory":
		_clear_field_for_boss_hit()
		boss.state = "dying"
		boss.state_t = 2.35
		boss.attack_cd = 999.0
		boss.hit_flash = 1.0
		shield.state = "none"
		shield.vx = 0.0
		shield.vy = 0.0
		gold.active = false
		gold.shuriken_id = -1
		shake = max(shake, 26.0)
		flash_gold = max(flash_gold, 0.55)
		flash_white = max(flash_white, 0.3)
		hitstop = 0.0
		clear_callout()
		sfx("victory")
		return

	# defeat
	p.dead = true
	p.dead_t = 0.0
	if was_charging:
		stats.interrupts = int(stats.interrupts) + 1
	clear_callout()
	if cause == "boss":
		shake = max(shake, 26.0)
		flash_red = max(flash_red, 0.6)
		flash_white = max(flash_white, 0.16)
		add_ring(p.x, p.y - 8.0, {"r0": 16.0, "r1": 190.0, "life": 0.6, "width": 6.0, "color": PAL.crimson, "fill": 0.12})
		add_ring(p.x, p.y - 8.0, {"r0": 8.0, "r1": 112.0, "life": 0.4, "width": 3.5, "color": Color("fff7e6")})
		spawn_burst(p.x, p.y - 10.0, 46, {"colors": [PAL.crimson, Color("ff5f5f"), Color("fff7e6")], "speed": [120.0, 520.0], "size": [1.6, 4.2], "life": [0.3, 0.8], "drag": 1.8})
		add_text("碰到 BOSS！", p.x, p.y - 86.0, Color("ff9b8e"), 22.0, 1.4)
	else:
		add_ring(p.x, p.y - 8.0, {"r0": 20.0, "r1": 210.0, "life": 0.65, "width": 6.0, "color": PAL.crimson, "fill": 0.14})
		add_ring(p.x, p.y - 8.0, {"r0": 90.0, "r1": 12.0, "life": 0.45, "width": 3.0, "color": Color("fff7e6")})
		spawn_burst(p.x, p.y - 10.0, 38, {"colors": [PAL.crimson, Color("ff5f5f"), Color("fff7e6")], "speed": [100.0, 460.0], "size": [1.5, 4.0], "life": [0.3, 0.8], "drag": 1.7})
		add_text("生命耗盡・死亡", p.x, p.y - 86.0, Color("ff9b8e"), 22.0, 1.5)
	sfx("death")
	shake = max(shake, 24.0)


func _update_ending(dt: float) -> void:
	if ending.is_empty():
		return
	var e: Dictionary = ending
	e.t += dt
	var p = player
	if e.kind == "victory":
		boss.state_t = max(0.0, float(boss.state_t) - dt)
		if randf() < dt * 34.0:
			add_particle({"shape": "dot", "x": float(boss.x) + randf_range(-64.0, 64.0), "y": float(boss.y) - 30.0 + randf_range(-62.0, 62.0),
				"vx": randf_range(-40.0, 40.0), "vy": randf_range(-130.0, -20.0), "life": randf_range(0.5, 1.2),
				"size": randf_range(1.5, 4.5), "color": PAL.gold_hi if randf() < 0.5 else PAL.gold, "drag": 0.8})
		if randf() < dt * 16.0:
			add_particle({"shape": "spark", "x": float(boss.x) + randf_range(-84.0, 84.0), "y": float(boss.y) - 30.0 + randf_range(-72.0, 72.0),
				"vx": randf_range(-160.0, 160.0), "vy": randf_range(-220.0, -40.0), "life": randf_range(0.4, 0.9),
				"size": randf_range(1.2, 2.8), "color": PAL.gold_hi if randf() < 0.5 else Color("fff7e6"), "drag": 1.0})
	else:
		p.dead_t += dt
	_update_effects(dt * 0.55)
	_update_ambient(dt * 0.55, 0.8)
	if float(e.t) >= float(e.dur):
		var k: String = e.kind
		var c: String = e.cause
		ending = {}
		_finalize_result(k, c)


func _result_desc(kind: String, cause: String) -> String:
	if kind == "endless":
		var n: int = int(stats.hits)
		var head: String = "還沒能用盾牌擊中 BOSS 就倒下了。" if n == 0 else "你以深淵壁壘擊中了守望者 %d 次，最終仍被深淵吞沒。" % n
		var tail: String = "最後是正面撞上了 BOSS — 撿盾時別貼太近。" if cause == "boss" else "生命耗盡 — BOSS 越來越快，記得保留衝刺閃避。"
		return head + "\n" + tail
	if kind == "victory":
		return "深淵守望者・阿爾莫切 被深淵壁壘接連命中兩次，護甲盡碎。\n毀滅城堡的祭壇，終於回歸寂靜。"
	if cause == "boss":
		return "你正面撞上了深淵守望者。那一瞬間，連祈禱都來不及。\n下次記得：再怎麼急著撿盾，也別貼近 BOSS。"
	if cause == "shuriken":
		return "生命耗盡，深淵吞沒了你的身影。\n手裡劍、守衛的戳刺與長槍各扣 1 格生命 — 血少時更要拉開距離。"
	return "深淵吞沒了討伐者的身影。調整步伐，再試一次。"


func _finalize_result(kind: String, cause: String) -> void:
	state = "over"
	walking = false
	_set_cursor(false)
	result_kind = kind
	result_cause = cause
	result_time = elapsed
	result_is_new = false
	if endless:
		result_kind = "endless"
		if int(stats.hits) > best_endless:
			best_endless = int(stats.hits)
			result_is_new = int(stats.hits) > 0
			_save_progress()
		result_best_text = "無盡模式最佳紀錄：%d 次%s" % [best_endless, "（新紀錄！）" if result_is_new else ""]
	elif kind == "victory" and infinite_life:
		result_best_text = "無限生命模式不列入最佳紀錄"
	elif kind == "victory":
		if best_time < 0.0 or elapsed < best_time:
			best_time = elapsed
			result_is_new = true
		best_clears += 1
		_save_progress()
		result_best_text = "最佳通關時間：%s%s" % [format_time(best_time), "（新紀錄！）" if result_is_new else ""]
	else:
		result_best_text = "最佳通關時間：—（尚未通關）" if best_time < 0.0 else "最佳通關時間：%s" % format_time(best_time)
	click_rects.clear()


func format_time(sec: float) -> String:
	var total_tenths = int(floor(max(0.0, sec) * 10.0 + 0.000001))
	var m = total_tenths / 600
	var rem = total_tenths % 600
	var s = rem / 10
	var d = rem % 10
	return "%02d:%02d.%d" % [m, s, d]


# ===========================================================================
# particles / rings / texts
# ===========================================================================
func add_particle(p: Dictionary) -> void:
	var d = {
		"shape": "dot", "x": 0.0, "y": 0.0, "vx": 0.0, "vy": 0.0, "life": 0.5, "size": 3.0,
		"color": Color("ffe7ae"), "drag": 1.2, "under": false, "grow": 0.0, "alpha": 0.9, "rot": 0.0, "vr": 0.0, "sway": 0.0, "sway_amp": 0.0
	}
	for k in p.keys():
		d[k] = p[k]
	d.max_life = float(d.life)
	if float(d.life) <= 0.0:
		return
	if particles.size() > 760 and not bool(d.under):
		particles.pop_front()
	particles.append(d)


func spawn_burst(x: float, y: float, count: int, opts: Dictionary = {}) -> void:
	var shape: String = opts.get("shape", "spark")
	var colors: Array = opts.get("colors", [PAL.gold])
	var speed: Array = opts.get("speed", [60.0, 300.0])
	var size: Array = opts.get("size", [1.2, 3.0])
	var life: Array = opts.get("life", [0.2, 0.55])
	var drag: float = opts.get("drag", 2.2)
	var under: bool = opts.get("under", false)
	for i in range(count):
		var ang = 0.0
		if opts.has("dir"):
			var spread: float = opts.get("spread", PI)
			ang = float(opts.dir) + randf_range(-spread, spread)
		else:
			ang = randf() * TAU
		var sp = randf_range(float(speed[0]), float(speed[1]))
		add_particle({
			"shape": shape, "color": colors[randi() % colors.size()],
			"x": x + randf_range(-3.0, 3.0), "y": y + randf_range(-3.0, 3.0),
			"vx": cos(ang) * sp, "vy": sin(ang) * sp, "life": randf_range(float(life[0]), float(life[1])),
			"size": randf_range(float(size[0]), float(size[1])), "drag": drag, "under": under,
			"rot": randf() * TAU, "vr": randf_range(-float(opts.get("spin", 8.0)), float(opts.get("spin", 8.0)))
		})


func add_ring(x: float, y: float, opts: Dictionary = {}) -> void:
	var r = {
		"x": x, "y": y, "r0": float(opts.get("r0", 8.0)), "r1": float(opts.get("r1", 70.0)),
		"life": float(opts.get("life", 0.45)), "color": opts.get("color", PAL.gold), "width": float(opts.get("width", 3.0)),
		"fill": float(opts.get("fill", 0.0)), "delay": float(opts.get("delay", 0.0))
	}
	r.max_life = float(r.life)
	rings.append(r)


func add_text(text: String, x: float, y: float, color: Color, size: float = 15.0, life: float = 1.0, vy: float = -38.0, serif: bool = false) -> void:
	texts.append({
		"text": text, "x": clampf(x, 110.0, W - 110.0), "y": clampf(y, 24.0, H - 24.0), "color": color,
		"size": size, "life": life, "max_life": life, "vy": vy, "serif": serif
	})


func _update_effects(dt: float) -> void:
	for i in range(particles.size() - 1, -1, -1):
		var p: Dictionary = particles[i]
		p.life -= dt
		if p.life <= 0.0:
			particles.remove_at(i)
			continue
		p.x += float(p.vx) * dt
		p.y += float(p.vy) * dt + (0.0)
		var dr = exp(-float(p.drag) * dt)
		p.vx *= dr
		p.vy *= dr
		p.size += float(p.grow) * dt
		p.rot += float(p.vr) * dt
		if float(p.sway_amp) != 0.0:
			var age: float = float(p.max_life) - float(p.life)
			p.x += sin(age * 2.4 + float(p.sway)) * float(p.sway_amp) * dt
	for i in range(rings.size() - 1, -1, -1):
		var r: Dictionary = rings[i]
		if float(r.delay) > 0.0:
			r.delay -= dt
			continue
		r.life -= dt
		if r.life <= 0.0:
			rings.remove_at(i)
	for i in range(texts.size() - 1, -1, -1):
		var tx: Dictionary = texts[i]
		tx.life -= dt
		if tx.life <= 0.0:
			texts.remove_at(i)
			continue
		tx.y += float(tx.vy) * dt
		tx.vy *= exp(-2.2 * dt)
	shake *= exp(-8.5 * dt)
	if shake < 0.08:
		shake = 0.0
	flash_red = max(0.0, flash_red - dt * (1.7 + flash_red * 3.2))
	flash_white = max(0.0, flash_white - dt * (2.2 + flash_white * 4.0))
	flash_gold = max(0.0, flash_gold - dt * (1.8 + flash_gold * 3.0))
	for k in jolt_timers.keys():
		jolt_timers[k] = max(0.0, float(jolt_timers[k]) - dt)


func _update_ambient(dt: float, rate: float) -> void:
	if dt <= 0.0:
		return
	var phase2: bool = int(boss.phase) == 2 and state != "menu"
	ambient_acc += dt * rate * (1.5 + (0.9 if phase2 else 0.0))
	var guard = 0
	while ambient_acc >= 1.0 and particles.size() < 580 and guard < 8:
		guard += 1
		ambient_acc -= 1.0
		var px = randf_range(AX0 + 6.0, AX1 - 6.0)
		var py = randf_range(AY0 + 6.0, AY1 - 6.0)
		var col = PAL.amber
		var rr = randf()
		if rr < (0.36 if phase2 else 0.18):
			col = PAL.crimson
		elif rr < 0.62:
			col = PAL.gold
		add_particle({
			"shape": "ember", "x": px, "y": py, "vx": randf_range(-16.0, 16.0), "vy": randf_range(-48.0, -14.0),
			"life": randf_range(1.8, 4.6), "size": randf_range(1.0, 2.5), "color": col,
			"drag": 0.18, "sway": randf() * TAU, "sway_amp": randf_range(4.0, 15.0)
		})
	if ambient_acc > 3.0:
		ambient_acc = 0.0

	# warm drifting sand around BOSS / in the hall
	var dust_rate = 0.0
	if state == "menu":
		dust_rate = 3.4
	elif state == "playing":
		if boss.state == "spin":
			dust_rate = 26.0
		elif int(boss.phase) == 2:
			dust_rate = 8.0
		else:
			dust_rate = 3.6
	elif state == "ending" and ending_kind == "victory":
		dust_rate = 20.0
	dust_acc += dt * dust_rate
	var guard2 = 0
	while dust_acc >= 1.0 and particles.size() < 620 and guard2 < 8:
		guard2 += 1
		dust_acc -= 1.0
		var a = randf() * TAU
		var rr2 = randf_range(28.0, 96.0 if boss.state == "spin" else 66.0)
		var spin = float(boss.spin_dir) if boss.state == "spin" else 1.0
		var tang = a + (1.0 if randf() < 0.5 else -1.0) * spin * randf_range(0.6, 1.3)
		add_particle({
			"shape": "dust", "x": float(boss.x) + cos(a) * rr2, "y": float(boss.y) - 12.0 + sin(a) * rr2 * 0.8,
			"vx": cos(tang) * randf_range(16.0, 58.0), "vy": sin(tang) * randf_range(16.0, 58.0) - 8.0,
			"life": randf_range(0.8, 1.6), "size": randf_range(24.0, 46.0), "grow": randf_range(14.0, 26.0),
			"alpha": 0.2 if boss.state == "spin" else 0.11, "color": Color("9f8a72") if randf() < 0.7 else Color("b0745a"),
			"drag": 0.9, "under": true
		})
	if dust_acc > 4.0:
		dust_acc = 0.0

	# large sand haze drifting across the whole hall + sand trails behind discs / lances
	if state == "playing" or state == "menu":
		haze_acc += dt * 2.6
		while haze_acc >= 1.0 and particles.size() < 640:
			haze_acc -= 1.0
			add_particle({
				"shape": "dust", "x": randf_range(AX0, AX1), "y": randf_range(AY0, AY1),
				"vx": randf_range(14.0, 34.0) * (1.0 if randf() < 0.6 else -1.0), "vy": randf_range(-8.0, 8.0),
				"life": randf_range(4.0, 7.0), "size": randf_range(50.0, 95.0), "grow": randf_range(6.0, 14.0),
				"alpha": randf_range(0.07, 0.13), "color": Color("a88a64") if randf() < 0.75 else Color("8e7a66"),
				"drag": 0.05, "under": true
			})
		for sh in shurikens:
			if sh.alive and randf() < dt * 9.0 and particles.size() < 660:
				add_particle({
					"shape": "dust", "x": float(sh.x) + randf_range(-12.0, 12.0), "y": float(sh.y) + randf_range(-12.0, 12.0),
					"vx": -float(sh.vx) * 0.15, "vy": -float(sh.vy) * 0.15,
					"life": randf_range(0.9, 1.6), "size": randf_range(18.0, 30.0), "grow": 18.0,
					"alpha": 0.16, "color": Color("a28566"), "drag": 0.8, "under": true
				})


# ===========================================================================
# debug / automated tests (not used by normal play)
# ===========================================================================
func debug_snap() -> Dictionary:
	return {
		"state": state, "clock": clock, "elapsed": elapsed, "hitstop": hitstop,
		"boss": boss.duplicate(), "player": player.duplicate(), "shield": shield.duplicate(),
		"gold": gold.duplicate(), "stats": stats.duplicate(), "result_kind": result_kind,
		"result_cause": result_cause, "best_time": best_time,
		"counts": {
			"shurikens": shurikens.size(), "gold": shurikens.filter(func(s): return s.alive and s.golden).size(),
			"warns": spear_warns.size(), "lances": lances.size(), "guards_windup": guards.filter(func(g): return g.state == "windup").size(),
			"particles": particles.size(), "warn0": spear_warns[0] if spear_warns.size() > 0 else {}
		},
		"callout": callout_text if callout_until > clock else "",
		"click_ids": click_rects.keys()
	}
