extends Node
class_name WorldPoolManager

## Object Pooling pré-alocado no boot (zero instantiate()/queue_free() durante a partida)
## Elimina travadas de Garbage Collection em smartphones intermediários (4-6 GB RAM).

@export var traffic_scene: PackedScene
@export var barricade_scene: PackedScene
@export var fire_particle_scene: PackedScene
@export var traffic_pool_size: int = 18
@export var barricade_pool_size: int = 12
@export var fire_pool_size: int = 24

var _traffic_pool: Array[Node3D] = []
var _barricade_pool: Array[Node3D] = []
var _fire_pool: Array[Node3D] = []

func _ready() -> void:
	_preallocate(traffic_scene, traffic_pool_size, _traffic_pool, "TrafficNPC")
	_preallocate(barricade_scene, barricade_pool_size, _barricade_pool, "Barricade")
	_preallocate(fire_particle_scene, fire_pool_size, _fire_pool, "FireCluster")

func _preallocate(scene: PackedScene, count: int, pool: Array[Node3D], prefix: String) -> void:
	if scene == null:
		return
	for i in range(count):
		var inst := scene.instantiate() as Node3D
		if inst == null:
			continue
		inst.name = "%s_%02d" % [prefix, i]
		inst.visible = false
		inst.process_mode = Node.PROCESS_MODE_DISABLED
		add_child(inst)
		pool.append(inst)

func acquire_traffic(spawn_transform: Transform3D) -> Node3D:
	return _acquire(_traffic_pool, spawn_transform)

func acquire_barricade(spawn_transform: Transform3D) -> Node3D:
	return _acquire(_barricade_pool, spawn_transform)

func acquire_fire(spawn_transform: Transform3D) -> Node3D:
	return _acquire(_fire_pool, spawn_transform)

func release(node: Node3D) -> void:
	if node == null:
		return
	node.visible = false
	node.process_mode = Node.PROCESS_MODE_DISABLED
	if node is RigidBody3D:
		(node as RigidBody3D).sleeping = true

func _acquire(pool: Array[Node3D], t: Transform3D) -> Node3D:
	for node in pool:
		if not node.visible:
			node.global_transform = t
			node.visible = true
			node.process_mode = Node.PROCESS_MODE_INHERIT
			if node is RigidBody3D:
				(node as RigidBody3D).sleeping = false
			return node
	return null
