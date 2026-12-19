extends Node2D
## Static background: drawn once, Godot keeps the draw commands (no per-frame cost).
const BG_TEX := preload("res://assets/bg_stage.png")


func _draw() -> void:
	# extra 24px margin so camera shake never reveals empty edges
	draw_texture_rect(BG_TEX, Rect2(-24, -24, 1600 + 48, 900 + 48), false)
