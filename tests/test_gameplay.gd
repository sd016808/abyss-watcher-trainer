extends SceneTree
## Headless rule tests. Run:
##   Godot_console --headless --path . -s res://tests/test_gameplay.gd

var g
var fails = 0
var passes = 0

func check(cond: bool, msg: String) -> void:
	if cond:
		passes += 1
		print("  PASS ", msg)
	else:
		fails += 1
		print("  FAIL ", msg)

func step(sec: float) -> void:
	var n = int(ceil(sec * 60.0))
	for i in range(n):
		g._process(1.0 / 60.0)

func fresh() -> void:
	g._start_game()
	g.boss.throw_cd = 999.0
	g.boss.vx = 0.0
	g.boss.vy = 0.0
	g.spear_timer = 999.0
	g.orb_timer = 999.0
	g.gold.cooldown = 999.0
	g.test_mouse = Vector2(800, 422)
	g.infinite_life = false

func give_shield() -> void:
	g.shield.state = "carried"

func _initialize() -> void:
	g = load("res://main.tscn").instantiate()
	root.add_child(g)
	await process_frame
	g.set_process(false)
	g.muted = true

	print("[guards on walls]")
	fresh()
	check(g.guards.size() == 14, "14 guards")
	var on_wall = true
	for gd in g.guards:
		var inside = gd.x > g.AX0 + 1 and gd.x < g.AX1 - 1 and gd.y > g.AY0 + 1 and gd.y < g.AY1 - 1
		if inside:
			on_wall = false
	check(on_wall, "every guard stands on the rectangle's edge, none inside")
	step(3.0)
	check(g.player.stun == 0.0 and g.state == "playing", "idle at start: not poked")

	print("[guard poke]")
	fresh()
	var top = g.guards[1]
	g.player.x = top.x
	g.player.y = g.AY0 + 70.0
	step(1.2)
	check(int(g.stats.guard_hits) == 1, "top guard pokes player")
	check(int(g.player.marks) == 1, "guard stab adds a mark")
	check(g.player.y > g.AY0 + 70.0, "knocked inward (down)")
	# stabbed again while CC-immune: no new knockback, but the mark still counts
	g.player.stun = 0.0
	g.player.knock_t = 99.0
	g.player.cc_immune = 1.0
	g.player.x = float(g.guards[0].x)
	g.player.y = g.AY0 + 60.0
	g.guards[0].state = "idle"
	step(1.0)
	check(int(g.player.marks) == 2, "stab during CC immunity still adds a mark (marks=%d)" % int(g.player.marks))

	print("[guard turns and stabs a player standing between two guards]")
	fresh()
	var ga = g.guards[0]
	var gb = g.guards[1]
	g.player.x = (float(ga.x) + float(gb.x)) * 0.5 - 30.0
	g.player.y = g.AY0 + 20.0
	var y_before = g.player.y
	step(1.2)
	check(int(g.stats.guard_hits) == 1, "between-guards player gets stabbed (hits=%d)" % int(g.stats.guard_hits))
	check(g.player.y > y_before + 60.0, "and knocked into the hall")
	check(g.player.stun > 0.0 or g.player.cc_immune > 0.0, "and stunned")

	print("[spear throwers]")
	fresh()
	g.spear_timer = 0.0
	step(1.0 / 60.0)
	g.spear_timer = 999.0
	check(g.spear_warns.size() == 4, "spear wave = 4 lanes (got %d)" % g.spear_warns.size())
	var lanes_v: Array = []
	for ww in g.spear_warns:
		lanes_v.append(float(ww.lane))
	lanes_v.sort()
	var mid_gap = lanes_v[2] - lanes_v[1] - 2.0 * g.SPEAR_LANE_HALF
	check(mid_gap >= 80.0, "safe gap in the middle (%.0f px)" % mid_gap)
	var sides_seen = {}
	for ww in g.spear_warns:
		sides_seen[ww.side] = true
	check(sides_seen.size() == 2, "lanes come from both opposite walls")
	var w = g.spear_warns[0]
	var gi = int(w.guard)
	check(gi >= 0 and g.guards[gi].side == w.side and g.guards[gi].state == "aim", "a guard on that wall is aiming")
	step(1.8)
	var gd2 = g.guards[gi]
	var vertical = w.side == "top" or w.side == "bottom"
	var gl = float(gd2.x) if vertical else float(gd2.y)
	check(abs(gl - float(w.lane)) < 2.0, "thrower slid to lane (%.0f vs %.0f)" % [gl, float(w.lane)])
	step(0.6)
	check(g.lances.size() >= 1 and g.guards[gi].state == "recover", "lances launched, thrower recovers")
	step(3.0)
	check(abs(float(g.guards[gi].x) - float(g.guards[gi].hx)) < 1.0 and abs(float(g.guards[gi].y) - float(g.guards[gi].hy)) < 1.0, "thrower walked back home")

	print("[Q charge: cancel / interrupt / fire]")
	fresh()
	give_shield()
	g.player.x = 1000.0
	g.player.y = 422.0
	g._on_q_down()
	step(0.3)
	g._on_q_up()
	check(not g.player.charging and g.shield.state == "carried", "early release cancels")
	g._on_q_down()
	g.walking = true
	g.test_mouse = Vector2(1200, 422)
	var px = g.player.x
	step(0.25)
	check(g.player.x == px, "cannot move while charging")
	g.walking = false
	g._apply_stun("spear", Vector2(0, 1), 100.0, 1.3)
	check(not g.player.charging, "stun interrupts charge")
	step(2.0)

	print("[shield hit 1 -> stagger, drop at hit point]")
	fresh()
	give_shield()
	g.player.x = 1000.0
	g.player.y = 422.0
	g.test_mouse = Vector2(g.boss.x, g.boss.y)
	g._on_q_down()
	step(1.25)
	check(g.player.charging and g.shield.state == "carried", "full charge holds until Q released")
	g._on_q_up()
	check(g.shield.state == "flying", "release at full charge fires")
	var waited := 0.0
	while int(g.boss.hp) == 2 and waited < 4.0:
		step(0.05)
		waited += 0.05
	print("  shield flight to boss: %.2f s" % waited)
	check(int(g.boss.hp) == 1 and int(g.boss.phase) == 2, "boss hp 2->1, phase 2")
	check(g.boss.state == "stagger", "boss staggered")
	check(g.shield.state == "pending", "shield does not land immediately after the hit")
	g._on_g_down()
	check(g.shield.state == "pending", "cannot pick it up before it lands")
	g.player.invuln = 99.0
	g.player.x = 400.0
	g.player.y = 700.0
	step(1.0)
	check(g.shield.state == "pending", "still not landed after 1 s")
	step(0.8)
	check(g.shield.state == "ground", "shield lands ~1.5 s later (state=%s game=%s t=%s hs=%s)" % [g.shield.state, g.state, str(g.shield.get("pending_t")), str(g.hitstop)])
	var n_disc = g.shurikens.size()
	g.player.invuln = 99.0
	step(6.0)
	check(g.boss.state == "spin" and g.boss.throw_cd == INF and g.shurikens.size() <= n_disc, "no new shurikens after stagger ends (state=%s n=%d->%d)" % [g.boss.state, n_disc, g.shurikens.size()])

	print("[miss -> lands at wall, pick up]")
	fresh()
	give_shield()
	g.player.x = 1000.0
	g.player.y = 300.0
	g.test_mouse = Vector2(1300, 120)
	g._on_q_down()
	step(1.3)
	g._on_q_up()
	step(3.0)
	check(g.shield.state == "ground", "missed shield on ground")
	check(g.inside_arena(Vector2(g.shield.x, g.shield.y), 0.0), "landed inside arena")
	g.player.x = g.shield.x
	g.player.y = g.shield.y
	step(0.1)
	check(g.shield.state == "ground", "walking over does not auto-pick")
	g._on_g_down()
	check(g.shield.state == "carried", "G picks the shield up")

	print("[two hits -> victory]")
	fresh()
	g.boss.hp = 1
	g.boss.phase = 2
	give_shield()
	g.player.x = 1000.0
	g.player.y = 422.0
	g.test_mouse = Vector2(g.boss.x, g.boss.y)
	g._on_q_down()
	step(1.3)
	g._on_q_up()
	step(7.4)
	check(g.state == "over" and g.result_kind == "victory", "victory after 2nd hit (state=%s kind=%s)" % [g.state, g.result_kind])

	print("[boss contact = death]")
	fresh()
	g.player.x = g.boss.x + 30.0
	g.player.y = g.boss.y
	step(4.0)
	check(g.result_kind == "defeat", "touching boss kills")

	print("[5 shuriken hits = death]")
	fresh()
	for i in range(5):
		var sh = g.make_shuriken(Vector2(g.player.x - 30.0, g.player.y), 0.0, 300.0)
		g.shurikens.append(sh)
		step(1.1)
	step(4.0)
	check(g.result_kind == "defeat" and g.result_cause == "shuriken", "5 marks kill (marks=%d)" % int(g.player.marks))

	print("[G block golden -> shield drops]")
	fresh()
	g.gold.cooldown = 0.0
	var gs = g.make_shuriken(Vector2(g.player.x - 200.0, g.player.y), 0.0, 150.0)
	g.shurikens.append(gs)
	g._turn_golden(gs, g.get_cfg())
	step(0.6)
	g._on_g_down()
	step(0.4)
	check(g.shield.state == "ground" or g.shield.state == "carried", "block success drops shield")
	check(int(g.player.marks) == 0, "no mark taken")

	print("[G block only works in front of the golden path]")
	fresh()
	g.gold.cooldown = 0.0
	var gs2 = g.make_shuriken(Vector2(g.player.x - 200.0, g.player.y + 110.0), 0.0, 150.0)
	g.shurikens.append(gs2)
	g._turn_golden(gs2, g.get_cfg())
	for i in range(6):
		step(0.3)
		g.player.blocking_t = 0.0
		g._on_g_down()
	check(g.shield.state == "none", "side-on G does not block (shield=%s)" % g.shield.state)
	fresh()
	g.gold.cooldown = 0.0
	var gs3 = g.make_shuriken(Vector2(g.player.x + 60.0, g.player.y), 0.0, 150.0)
	g.shurikens.append(gs3)
	g._turn_golden(gs3, g.get_cfg())
	g._on_g_down()
	step(0.3)
	check(g.shield.state == "none", "G behind a receding golden shuriken does not block")

	print("[boss bounces like a DVD logo]")
	fresh()
	g.boss.vx = 150.0
	g.boss.vy = 110.0
	g.player.x = 300.0
	g.player.y = 740.0
	var inside_all = true
	var flips = 0
	var last_vx = g.boss.vx
	for i in range(600):
		g._update_boss(1.0 / 60.0)
		if not g.inside_arena(Vector2(g.boss.x, g.boss.y), g.BOSS_R_SPIN - 0.5):
			inside_all = false
		if sign(g.boss.vx) != sign(last_vx):
			flips += 1
		last_vx = g.boss.vx
	check(inside_all, "boss stays inside the rectangle")
	check(flips >= 1, "boss reflected off a wall (%d flips)" % flips)

	print("[white shield splits into 6, one turns gold after 2-3 wall impacts]")
	fresh()
	g.gold.cooldown = 0.0
	g.player.x = 400.0
	g.player.y = 700.0
	g.boss.throw_cd = 0.0
	g._update_boss(1.0 / 60.0)
	check(g.boss.state == "throwTele", "throw telegraph")
	g.boss.vx = 0.0
	g.boss.vy = 0.0
	for i in range(60):
		g._update_boss(1.0 / 60.0)
	check(g.shurikens.size() == 6, "6 discs spawned (%d)" % g.shurikens.size())
	check(g.boss.throw_cd == INF, "boss throws only once")
	g.player.invuln = 999.0
	var first_gold_bounces = -1
	for i in range(60 * 12):
		step(1.0 / 60.0)
		if g.gold.active:
			for x in g.shurikens:
				if x.golden:
					first_gold_bounces = int(x.bounces)
			break
	check(g.gold.active, "a disc turned gold")
	check(first_gold_bounces >= 2 and first_gold_bounces <= 3, "only after 2-3 wall hits (bounces=%d)" % first_gold_bounces)
	var alive_white = g.shurikens.filter(func(x): return not x.golden).size()
	check(alive_white == 5, "other 5 white discs still bouncing (%d)" % alive_white)
	var all_in = true
	for x in g.shurikens:
		if not g.inside_arena(Vector2(x.x, x.y), x.r - 0.5):
			all_in = false
	check(all_in, "discs stay inside the walls")
	step(15.0)
	check(g.shurikens.size() == 6, "discs keep bouncing for the whole fight (%d)" % g.shurikens.size())
	check(g.boss.state != "throwTele", "no second throw")

	print("[same disc can't hit twice within 1 s; disc survives the hit]")
	fresh()
	var d1 = g.make_shuriken(Vector2(g.player.x - 20.0, g.player.y), 0.0, 10.0)
	g.shurikens.append(d1)
	step(0.5)
	check(int(g.player.marks) == 1, "one mark while overlapping for 0.5 s (marks=%d)" % int(g.player.marks))
	check(g.shurikens.size() == 1 and g.shurikens[0].alive, "disc still alive after hitting")

	print("[no blue orbs]")
	fresh()
	g.orb_timer = 0.0
	step(20.0)
	check(g.orbs.size() == 0, "blue healing orbs never spawn")

	print("[charge time 0.5 s]")
	fresh()
	give_shield()
	g._on_q_down()
	step(0.4)
	g._on_q_up()
	check(g.shield.state == "carried", "release at 0.4 s cancels")
	g._on_q_down()
	step(0.52)
	g._on_q_up()
	check(g.shield.state != "carried", "release after 0.5 s throws (state=%s)" % g.shield.state)

	print("[dash i-frames]")
	fresh()
	g.player.dash_cd = 0.0
	g.test_mouse = Vector2(g.player.x + 300.0, g.player.y)
	g._try_dash()
	var dd = g.make_shuriken(Vector2(g.player.x, g.player.y), PI, 0.0)
	g.shurikens.append(dd)
	step(1.0 / 60.0)
	check(int(g.player.marks) == 0, "shuriken overlapping during dash does no damage (marks=%d)" % int(g.player.marks))

	print("[infinite life]")
	fresh()
	g.infinite_life = true
	g.player.marks = 4
	g._add_npc_mark("guard")
	check(g.state == "playing" and int(g.player.marks) == 0, "0 HP refills instead of defeat (marks=%d)" % int(g.player.marks))
	g.player.x = g.boss.x
	g.player.y = g.boss.y + 5.0
	step(0.1)
	check(g.state == "playing", "boss contact does not kill in infinite mode")
	g.infinite_life = false
	g.player.marks = 4
	g._add_npc_mark("guard")
	step(2.0)
	check(g.state != "playing", "normal mode still ends at 0 HP (state=%s)" % g.state)

	print("[endless mode]")
	var saved_best_endless = g.best_endless
	g._start_game(true)
	g.boss.throw_cd = 999.0
	g.spear_timer = 999.0
	g.gold.cooldown = 999.0
	g.test_mouse = Vector2(800, 422)
	check(g.endless and g.state == "playing", "endless run starts")
	var base_speed = float(g.get_cfg().boss_speed)
	for k in range(10):
		g.shield.state = "flying"
		g._handle_shield_boss_hit(Vector2.RIGHT)
		step(0.05)
	check(g.state == "playing" and int(g.stats.hits) == 10, "boss survives 10 shield hits in endless (state=%s hits=%d)" % [g.state, int(g.stats.hits)])
	check(int(g.boss.phase) == 2, "endless boss enters phase 2")
	check(g.endless_level() == g.ENDLESS_MAX_LV, "speed level caps at %d" % g.ENDLESS_MAX_LV)
	check(float(g.get_cfg().boss_speed) > float(g.CFG[2].boss_speed) * 1.39 and float(g.get_cfg().boss_speed) > base_speed, "boss speeds up per hit (%.0f)" % float(g.get_cfg().boss_speed))
	g.infinite_life = true
	g.player.marks = 4
	g._add_npc_mark("guard")
	step(2.0)
	check(g.state == "over" and g.result_kind == "endless", "infinite life does not apply in endless; run ends (state=%s kind=%s)" % [g.state, g.result_kind])
	g.infinite_life = false
	check(int(g.best_endless) >= 10, "endless best recorded (%d)" % int(g.best_endless))
	g._on_button("retry")
	check(g.endless and int(g.stats.hits) == 0 and g.get_cfg() == g.CFG[1], "retry restarts endless with base difficulty")
	g._start_game(false)
	check(not g.endless, "standard start leaves endless mode")
	g.shield.state = "flying"
	g._handle_shield_boss_hit(Vector2.RIGHT)
	g.shield.state = "flying"
	g._handle_shield_boss_hit(Vector2.RIGHT)
	check(g.state == "ending" and g.ending_kind == "victory", "standard mode still ends after 2 hits")
	g.best_endless = saved_best_endless
	g._save_progress()

	print("\nRESULT: %d passed, %d failed" % [passes, fails])
	quit(1 if fails > 0 else 0)
