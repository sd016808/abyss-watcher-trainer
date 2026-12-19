extends SceneTree
func _initialize() -> void:
	for i in range(DisplayServer.get_screen_count()):
		print("screen ", i, " refresh=", DisplayServer.screen_get_refresh_rate(i), " size=", DisplayServer.screen_get_size(i))
	print("window screen=", DisplayServer.window_get_current_screen(), " vsync=", DisplayServer.window_get_vsync_mode())
	quit()
