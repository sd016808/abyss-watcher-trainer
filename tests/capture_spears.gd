extends SceneTree

func _wait(ms: int, g) -> void:
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < ms:
		g.player.invuln = 99.0
		g.player.cc_immune = 99.0
		await process_frame

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = INF
	g.spear_timer = 0.1
	g.last_spear_side = "top"
	await _wait(900, g)
	root.get_texture().get_image().save_png("res://tests/out/spear_grow.png")
	g.spear_timer = 999.0
	await _wait(1100, g)
	root.get_texture().get_image().save_png("res://tests/out/spear_full.png")
	while g.lances.size() == 0:
		await _wait(16, g)
	await _wait(400, g)
	root.get_texture().get_image().save_png("res://tests/out/spear_launch.png")
	print("warns=", g.spear_warns.size(), " lances=", g.lances.size())
	quit()
