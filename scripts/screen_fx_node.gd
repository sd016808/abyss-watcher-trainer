extends Node2D
## Full-screen flashes / vignettes, drawn every frame under the cached HUD texture.
const DrawWorld := preload("res://scripts/world_draw.gd")
const DrawUI := preload("res://scripts/ui_draw.gd")

var game


func _draw() -> void:
	DrawWorld.draw_screen_fx(self, game)
	# cast bar lives here (not in the cached HUD) so it fills smoothly every frame
	DrawUI.draw_cast_bar(self, game)
	if game.show_perf and not game.perf_last.is_empty():
		var p: Dictionary = game.perf_last
		var txt := "%d fps  p95 %.1f ms  max %.1f ms  long %d  dc %d" % [
			int(p.fps), float(p.frame_p95_ms), float(p.frame_max_ms), int(p.long_frames), int(p.draw_calls)]
		draw_rect(Rect2(8, 8, 470, 26), Color(0, 0, 0, 0.6))
		draw_string(game.font_mono, Vector2(16, 27), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color(0.6, 1.0, 0.6))
