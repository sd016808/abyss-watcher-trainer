extends SceneTree
## Capture the menu at 1600x900 for visual checks.

func _initialize() -> void:
	var scene = load("res://main.tscn").instantiate()
	root.add_child(scene)
	for i in range(20):
		await process_frame
	var img: Image = root.get_texture().get_image()
	img.save_png("res://tests/out/menu.png")
	print("saved menu ", img.get_width(), "x", img.get_height(), " state=", scene.state)
	quit()
