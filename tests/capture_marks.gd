extends SceneTree
## Get hit by real shurikens and check the left panel shows the marks.
func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = INF
	g.spear_timer = 999.0
	g.orb_timer = 999.0
	g.player.x = 800.0
	g.player.y = 600.0
	for k in range(2):
		var sh = g.make_shuriken(Vector2(g.player.x - 120.0 - k * 60.0, g.player.y), 0.0, 210.0)
		g.shurikens.append(sh)
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 2500:
		g.player.x = 800.0
		g.player.y = 600.0
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/marks_panel.png")
	print("marks=", g.player.marks)
	quit()
