extends SceneTree
## Stand between two top guards, get stabbed, capture during the stun.

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = INF
	g.spear_timer = 999.0
	var ga = g.guards[0]
	var gb = g.guards[1]
	g.player.x = (float(ga.x) + float(gb.x)) * 0.5 - 30.0
	g.player.y = g.AY0 + 20.0
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 1250:
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/play_stun.png")
	print("saved stun=", g.player.stun, " guard_hits=", g.stats.guard_hits, " pos=", Vector2(g.player.x, g.player.y))
	quit()
