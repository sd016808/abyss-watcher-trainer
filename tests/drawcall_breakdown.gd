extends SceneTree
## Freeze a busy combat frame and report how many draw calls each world section costs.

func _dc() -> float:
	var s := 0.0
	for i in range(4):
		await process_frame
		s += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	return s / 4.0

func _initialize() -> void:
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in range(6):
		await process_frame
	g._start_game()
	g.muted = true
	g.boss.throw_cd = 0.3
	var t0 = Time.get_ticks_msec()
	while Time.get_ticks_msec() - t0 < 4500:
		g.player.marks = 0
		g.player.cc_immune = 99.0
		if g.spear_warns.is_empty() and g.lances.is_empty():
			g.spear_timer = 0.0
		await process_frame
	Engine.time_scale = 0.0
	var base = await _dc()
	print("TOTAL ", base, "  particles=", g.particles.size(), " discs=", g.shurikens.size(), " rings=", g.rings.size(), " texts=", g.texts.size(), " warns=", g.spear_warns.size(), " lances=", g.lances.size())
	for n in ["draw_ambient_mist", "draw_floor_telegraphs", "_draw_ground_shield", "draw_player_ground_fx", "draw_particles", "draw_guard_ui", "Minis.draw_boss", "draw_boss_ui", "draw_shurikens", "draw_lances", "Minis.draw_player", "draw_player_ui", "draw_flying_shield", "draw_rings", "draw_texts", "draw_world_prompts"]:
		g.set_meta("dbg_skip", [n])
		var v = await _dc()
		print("  %-24s %6.1f" % [n, base - v])
	g.remove_meta("dbg_skip")
	var tot := 0.0
	for i in range(4):
		g.ui_canvas.queue_redraw()
		g.hud_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		await process_frame
		tot += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	print("  HUD redraw frame        ", tot / 4.0 - base)
	tot = 0.0
	for i in range(4):
		g.get_node("GuardLayer0").render_target_update_mode = SubViewport.UPDATE_ONCE
		await process_frame
		tot += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	print("  guard layer redraw frame", tot / 4.0 - base)
	g.ui_canvas.visible = false
	print("  %-24s %6.1f" % ["HUD", base - await _dc()])
	g.ui_canvas.visible = true
	for c in g.get_children():
		if c is CanvasItem and c != g:
			var was = c.visible
			c.visible = false
			print("  child %-18s %6.1f" % [str(c.name), base - await _dc()])
			c.visible = was
	g.visible = false
	print("  %-24s %6.1f" % ["whole world", base - await _dc()])
	quit()
