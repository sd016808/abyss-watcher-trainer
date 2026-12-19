extends Node2D
## UI layer that is NOT affected by the world camera shake.
const DrawWorld := preload("res://scripts/world_draw.gd")
const DrawUI := preload("res://scripts/ui_draw.gd")

var game


func _draw() -> void:
	var _t0 := Time.get_ticks_usec()
	_draw_inner()
	game.perf_add("hud", Time.get_ticks_usec() - _t0)
	game.perf.hud_n = int(game.perf.hud_n) + 1


func _draw_inner() -> void:
	if game.state != "menu":
		DrawUI.draw_hud(self, game)
	game.click_rects.clear()
	DrawUI.draw_overlays(self, game)
