extends SceneTree
## Let the fight run ~4.5 s (player invulnerable) and capture a frame with discs in play.

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = 0.3
	g.orb_timer = 0.5
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 4800:
		g.player.invuln = 0.0
		g.player.marks = 0
		g.player.marks = 0
		g.player.cc_immune = 99.0
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/play_action.png")
	print("saved action discs=", g.shurikens.size(), " gold=", g.gold.active, " orbs=", g.orbs.size(), " boss=", g.boss.state)
	quit()
