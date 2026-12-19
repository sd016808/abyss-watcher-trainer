extends SceneTree
## Time pure game logic (no rendering): headless, manual _process steps.
func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = 0.3
	g.set_process(false)
	var total := 0
	var n := 600
	for i in range(n):
		g.player.invuln = 99.0
		g.player.marks = 0
		g.player.cc_immune = 99.0
		if g.spear_warns.is_empty() and g.lances.is_empty():
			g.spear_timer = 0.0
		var t0 = Time.get_ticks_usec()
		g._process(1.0 / 60.0)
		total += Time.get_ticks_usec() - t0
	print("logic avg_ms=", snappedf(float(total) / n / 1000.0, 0.001), " particles=", g.particles.size())
	quit()
