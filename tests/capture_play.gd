extends SceneTree
## Capture gameplay frame at 1600x900 for visual checks.

func _initialize() -> void:
	var scene = load("res://main.tscn").instantiate()
	root.add_child(scene)
	for i in range(6):
		await process_frame
	scene._start_game()
	scene.boss.attack_cd = 999.0
	scene.spear_timer = 999.0
	for i in range(30):
		await process_frame
	var img: Image = root.get_texture().get_image()
	img.save_png("res://tests/out/play_idle.png")
	print("saved play_idle state=", scene.state, " marks=", scene.player.marks, " pos=", Vector2(scene.player.x, scene.player.y))
	quit()
