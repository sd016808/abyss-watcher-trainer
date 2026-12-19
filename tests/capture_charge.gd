extends SceneTree
## Hold Q past full charge, capture (should still be holding), release, capture flight.

func _wait(ms: int) -> void:
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < ms:
		await process_frame

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = INF
	g.spear_timer = 999.0
	g.shield.state = "carried"
	g.player.x = 1050.0
	g.player.y = 560.0
	g.boss.vx = 0.0
	g.boss.vy = 0.0
	g.boss.x = 700.0
	g.boss.y = 360.0
	g.test_mouse = Vector2(700, 360)
	g._on_q_down()
	await _wait(250)
	root.get_texture().get_image().save_png("res://tests/out/charge_half.png")
	print("half: charging=", g.player.charging, " charge=", g.player.charge, " shield=", g.shield.state)
	await _wait(700)
	root.get_texture().get_image().save_png("res://tests/out/charge_full.png")
	print("full(held 0.95s): charging=", g.player.charging, " charge=", g.player.charge, " shield=", g.shield.state)
	g._on_q_up()
	await _wait(120)
	root.get_texture().get_image().save_png("res://tests/out/charge_release.png")
	print("released: charging=", g.player.charging, " shield=", g.shield.state, " boss_hp=", g.boss.hp)
	await _wait(500)
	print("after: shield=", g.shield.state, " boss_hp=", g.boss.hp, " boss_state=", g.boss.state)
	quit()
