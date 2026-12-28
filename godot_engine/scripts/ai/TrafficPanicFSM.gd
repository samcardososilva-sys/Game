extends VehicleBody3D
class_name TrafficPanicFSM

## IA de Trânsito Civil em Pânico — 4 estados FSM com sleeping > 120m para economizar CPU mobile.

enum State { CRUISING, YIELDING_TO_SIREN, PANIC_REVERSE, ABANDONED }

@export var cruise_speed: float = 12.0
@export var sleep_distance: float = 120.0
@export var siren_react_distance: float = 35.0
@export var fire_panic_distance: float = 28.0

var current_state: State = State.CRUISING
var _player_ref: Node3D = null
var _nearest_fire_dist: float = 999.0
var _blocked_by_barricade: bool = false

func configure(player_node: Node3D) -> void:
	_player_ref = player_node

func update_hazards(fire_dist: float, barricade_hit: bool) -> void:
	_nearest_fire_dist = fire_dist
	_blocked_by_barricade = barricade_hit

func _physics_process(delta: float) -> void:
	if _player_ref != null and global_position.distance_to(_player_ref.global_position) > sleep_distance:
		sleeping = true
		return
	sleeping = false

	_evaluate_transitions()

	match current_state:
		State.CRUISING:
			engine_force = 95.0 if linear_velocity.length() < cruise_speed else 0.0
			brake = 0.0
			steering = lerpf(steering, 0.0, delta * 4.0)
		State.YIELDING_TO_SIREN:
			engine_force = 35.0
			brake = 1.5
			steering = lerpf(steering, 0.35, delta * 5.0)
		State.PANIC_REVERSE:
			engine_force = -120.0
			brake = 0.0
			steering = lerpf(steering, -0.25, delta * 3.0)
		State.ABANDONED:
			engine_force = 0.0
			brake = 6.0
			steering = 0.0

func _evaluate_transitions() -> void:
	if _blocked_by_barricade:
		current_state = State.ABANDONED
		return
	if _nearest_fire_dist < fire_panic_distance:
		current_state = State.PANIC_REVERSE
		return
	if _player_ref != null and _player_ref.get("siren_on") == true:
		if global_position.distance_to(_player_ref.global_position) < siren_react_distance:
			current_state = State.YIELDING_TO_SIREN
			return
	current_state = State.CRUISING
