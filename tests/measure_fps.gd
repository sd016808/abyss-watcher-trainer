extends SceneTree
## Run the fight ~8 s and report frame times + particle counts.

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = 0.3
	var times: Array = []
	var last = Time.get_ticks_usec()
	var t0 = Time.get_ticks_msec()
	var maxp = 0
	var dc_sum = 0.0
	var mode = OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args().size() > 0 else ""
	if OS.get_cmdline_user_args().has("novsync"):
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	while Time.get_ticks_msec() - t0 < 6000:
		if mode == "noparticles":
			g.particles.clear()
		elif mode == "nodiscs":
			g.shurikens.clear()
		elif mode == "noui":
			g.ui_canvas.visible = false
		elif mode == "noworld":
			g.visible = false
		elif mode == "noguards":
			for c in g.get_children():
				if str(c.name).begins_with("Guard"):
					c.visible = false
		elif mode == "nobg":
			g.get_node("Background").visible = false
		elif mode == "noself":
			g.self_modulate = Color(1, 1, 1, 0)
			g.set_meta("skip_draw", true)
		elif mode == "spears":
			if g.spear_warns.is_empty() and g.lances.is_empty():
				g.spear_timer = 0.0
		g.player.invuln = 0.0
		g.player.marks = 0
		g.player.cc_immune = 99.0
		await process_frame
		var now = Time.get_ticks_usec()
		times.append(float(now - last) / 1000.0)
		last = now
		maxp = max(maxp, g.particles.size())
		dc_sum += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	times.sort()
	var n = times.size()
	print(mode, " frames=", n, " avg_ms=", snapped(times.reduce(func(a, b): return a + b, 0.0) / n, 0.01), " p50=", times[n / 2], " p95=", times[int(n * 0.95)], " max=", times[n - 1], " max_particles=", maxp, " fps_now=", Engine.get_frames_per_second())
	print("avg_draw_calls=", snappedf(dc_sum / n, 1), " draw_calls=", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " objects=", Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME), " prims=", Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME), " proc_ms=", Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0)
	quit()
