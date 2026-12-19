extends Node2D
## One wall guard. Redrawn every frame only while it is doing something
## (alert / thrust / recover / walking to throw); when idle it refreshes its
## small cape/ribbon sway every 0.2 s, staggered across guards.
const Minis := preload("res://scripts/minis.gd")
const IDLE_REFRESH := 0.2

var game
var vp: SubViewport
var sprite: Sprite2D
var idx := 0
var _next := 0.0
var _last_clock := 0.0
var _was_active := true


func _process(_delta: float) -> void:
	if game == null or idx >= game.guards.size():
		visible = false
		if sprite != null:
			sprite.visible = false
		return
	visible = true
	if sprite != null:
		sprite.visible = true
	var gd: Dictionary = game.guards[idx]
	var clock: float = game.clock
	var active: bool = gd.state != "idle" or float(gd.flash) > 0.0 or float(gd.throw_t) > 0.0 \
		or abs(float(gd.x) - float(gd.hx)) > 0.5 or abs(float(gd.y) - float(gd.hy)) > 0.5
	var redraw: bool
	if game._is_web and not game.web_idle_sway:
		# WebGL: no idle sway, and active guards refresh at web_guard_hz (default 30) instead of every frame
		redraw = (active and clock >= _next) or _was_active != active or clock < _last_clock
		if redraw:
			_next = clock + 1.0 / float(game.web_guard_hz)
		_was_active = active
		if redraw:
			queue_redraw()
			_place()
			vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		_last_clock = clock
		return
	if active or clock >= _next or clock < _last_clock:
		queue_redraw()
		_place()
		vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		_next = clock + IDLE_REFRESH + float(idx) * 0.013
	_last_clock = clock


func _draw() -> void:
	if game == null or idx >= game.guards.size():
		return
	var _t0 := Time.get_ticks_usec()
	Minis.draw_guard(self, game, game.guards[idx], game.clock)
	game.perf_add("guards", Time.get_ticks_usec() - _t0)


# Centre this guard's private texture on it (whole pixels, so idle guards never shimmer).
func _place() -> void:
	var gd: Dictionary = game.guards[idx]
	var half: float = game.GUARD_VP_SIZE * 0.5
	var origin := Vector2(floor(float(gd.x) - half), floor(float(gd.y) - half))
	var z: float = game.WORLD_ZOOM
	vp.canvas_transform = Transform2D(0.0, Vector2(z, z), 0.0, -origin * z)
	sprite.position = origin
