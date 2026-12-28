extends Node
class_name LanHostAuthority

## Protocolo Cinza (Turno Crítico) — Autoridade LAN Wi-Fi (Listen Server ENet UDP 7777)
## Canal 0: unreliable_sequenced (20-30 Hz) -> snapshots binários quantizados (16 bytes/veículo)
## Canal 1: reliable_ordered -> incêndios, barricadas, hidrantes, placar e troca de Ato

signal room_discovered(info: Dictionary)
signal peer_joined_lobby(peer_id: int, profile: Dictionary)
signal match_state_changed(act_number: int, phase: String)
signal fire_cell_updated(col: int, row: int, intensity: float)
signal prop_damaged(prop_id: String, prop_type: String)

const LAN_PORT: int = 7777
const MAX_CLIENTS: int = 6
const SNAPSHOT_RATE_HZ: float = 25.0
const BROADCAST_INTERVAL: float = 1.0
const PROTOCOL_VERSION: String = "1.0.0"

var _enet: ENetMultiplayerPeer = ENetMultiplayerPeer.new()
var _udp_beacon: PacketPeerUDP = PacketPeerUDP.new()
var _udp_listener: PacketPeerUDP = PacketPeerUDP.new()
var _snapshot_accum: float = 0.0
var _beacon_accum: float = 0.0
var _is_host: bool = false
var _active_room_name: String = "PORTO-HOST"
var _active_map_id: String = "porto_velho_ato_1"
var _active_mode: String = "COOP_IA"

var _vehicle_states: Dictionary = {} # peer_id -> Dictionary
var _plugin: Object = null # Referência opcional ao singleton Kotlin ProtocoloCinzaPlugin

func _ready() -> void:
	if Engine.has_singleton("ProtocoloCinzaPlugin"):
		_plugin = Engine.get_singleton("ProtocoloCinzaPlugin")
	_start_lobby_listener()

func start_host(room_name: String, map_id: String, mode_id: String) -> Error:
	_active_room_name = room_name
	_active_map_id = map_id
	_active_mode = mode_id
	var err := _enet.create_server(LAN_PORT, MAX_CLIENTS, 2)
	if err != OK:
		return err
	multiplayer.multiplayer_peer = _enet
	multiplayer.peer_connected.connect(_on_peer_connected)
	multiplayer.peer_disconnected.connect(_on_peer_disconnected)
	_is_host = true
	_udp_beacon.set_broadcast_enabled(true)
	_udp_beacon.set_dest_address("255.255.255.255", LAN_PORT)
	return OK

func join_host(host_ip: String) -> Error:
	_release_multicast_lock()
	var err := _enet.create_client(host_ip, LAN_PORT, 2)
	if err != OK:
		return err
	multiplayer.multiplayer_peer = _enet
	_is_host = false
	return OK

func start_match_and_release_lock() -> void:
	_udp_listener.close()
	_release_multicast_lock()
	if _is_host:
		rpc("rpc_match_phase", 1, "RUNNING")

func _physics_process(delta: float) -> void:
	_poll_discovery()
	if _is_host:
		_beacon_accum += delta
		if _beacon_accum >= BROADCAST_INTERVAL:
			_beacon_accum = 0.0
			_send_discovery_beacon()

		_snapshot_accum += delta
		var target_dt := 1.0 / SNAPSHOT_RATE_HZ
		if _snapshot_accum >= target_dt:
			_snapshot_accum = 0.0
			_broadcast_binary_snapshots()

func _send_discovery_beacon() -> void:
	var payload := {
		"room_name": _active_room_name,
		"map_id": _active_map_id,
		"players": multiplayer.get_peers().size() + 1,
		"max_players": MAX_CLIENTS,
		"mode": _active_mode,
		"version": PROTOCOL_VERSION,
	}
	_udp_beacon.put_packet(JSON.stringify(payload).to_utf8_buffer())

func _start_lobby_listener() -> void:
	if _plugin != null:
		_plugin.call("acquireMulticastLock")
	_udp_listener.bind(LAN_PORT, "*")

func _release_multicast_lock() -> void:
	if _plugin != null:
		_plugin.call("releaseMulticastLock")

func _poll_discovery() -> void:
	while _udp_listener.get_available_packet_count() > 0:
		var raw := _udp_listener.get_packet().get_string_from_utf8()
		var sender := _udp_listener.get_packet_ip()
		var parsed: Variant = JSON.parse_string(raw)
		if parsed is Dictionary and parsed.get("version", "") == PROTOCOL_VERSION:
			parsed["host_ip"] = sender
			emit_signal("room_discovered", parsed)

func _broadcast_binary_snapshots() -> void:
	if _vehicle_states.is_empty():
		return
	var batch := PackedByteArray()
	for id in _vehicle_states.keys():
		var st: Dictionary = _vehicle_states[id]
		batch.append_array(VehicleSyncCodec.encode_vehicle(
			int(id), st["pos"], float(st["yaw"]), float(st["speed"]),
			float(st["steer"]), int(st["flags"])
		))
	rpc("rpc_vehicle_snapshot_batch", batch)

@rpc("authority", "unreliable_ordered", "call_remote", 0)
func rpc_vehicle_snapshot_batch(payload: PackedByteArray) -> void:
	var count := payload.size() / VehicleSyncCodec.PACKET_BYTES
	for i in range(count):
		var slice := payload.slice(i * VehicleSyncCodec.PACKET_BYTES, (i + 1) * VehicleSyncCodec.PACKET_BYTES)
		var decoded := VehicleSyncCodec.decode_vehicle(slice)
		_vehicle_states[decoded["id"]] = decoded

@rpc("any_peer", "reliable", "call_local", 1)
func rpc_report_fire_cell(col: int, row: int, intensity: float) -> void:
	if _is_host or multiplayer.get_remote_sender_id() == 1:
		emit_signal("fire_cell_updated", col, row, clampf(intensity, 0.0, 1.0))

@rpc("any_peer", "reliable", "call_local", 1)
func rpc_report_prop_damage(prop_id: String, prop_type: String) -> void:
	emit_signal("prop_damaged", prop_id, prop_type)

@rpc("authority", "reliable", "call_local", 1)
func rpc_match_phase(act_number: int, phase: String) -> void:
	emit_signal("match_state_changed", act_number, phase)

func _on_peer_connected(peer_id: int) -> void:
	emit_signal("peer_joined_lobby", peer_id, {"status": "CONNECTED"})

func _on_peer_disconnected(peer_id: int) -> void:
	_vehicle_states.erase(peer_id)
