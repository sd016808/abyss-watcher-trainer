extends SceneTree
## Capture the endless-mode HUD and result screen at 1600x900 for visual checks.

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(10):
		await process_frame
	var saved_muted = g.muted
	var saved_best = g.best_endless
	g.muted = true
	g._start_game(true)
	for k in range(5):
		g.shield.state = "flying"
		g._handle_shield_boss_hit(Vector2.RIGHT)
	for i in range(40):
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/endless_hud.png")
	g._start_ending("defeat", "boss")
	for i in range(200):
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/endless_result.png")
	print("saved endless state=", g.state, " kind=", g.result_kind)
	g.best_endless = saved_best
	g.muted = saved_muted
	g._save_progress()
	quit()
