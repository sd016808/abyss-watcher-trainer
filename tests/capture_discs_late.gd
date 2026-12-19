extends SceneTree
## Shurikens must still be visible long after the throw (they never expire).

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.spear_timer = 9999.0
	g.boss.throw_cd = 0.1
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 14000:
		g.player.invuln = 99.0
		g.player.marks = 0
		g.player.x = 300.0
		g.player.y = 720.0
		await process_frame
	root.get_texture().get_image().save_png("res://tests/out/discs_late.png")
	var ages = []
	for sh in g.shurikens:
		ages.append(snappedf(float(sh.age), 0.1))
	print("discs=", g.shurikens.size(), " ages=", ages, " state=", g.state)
	quit()
