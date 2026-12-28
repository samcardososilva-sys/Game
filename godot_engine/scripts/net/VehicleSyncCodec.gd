extends RefCounted
class_name VehicleSyncCodec

## Protocolo Binário Delta Quantizado (16 bytes por veículo — Little Endian)
## Mantém banda abaixo de 18 KB/s para 16 entidades simultâneas em Wi-Fi LAN.

const PACKET_BYTES: int = 16
const POS_SCALE: float = 32.0
const YAW_SCALE: float = 10430.219
const SPEED_SCALE: float = 100.0

static func encode_vehicle(
	entity_id: int,
	pos: Vector2,
	yaw_rad: float,
	speed: float,
	steer_norm: float,
	flags: int
) -> PackedByteArray:
	var buf := StreamPeerBuffer.new()
	buf.big_endian = false
	buf.put_u16(entity_id & 0xFFFF)
	buf.put_16(clampi(roundi(pos.x * POS_SCALE), -32768, 32767))
	buf.put_16(clampi(roundi(pos.y * POS_SCALE), -32768, 32767))
	buf.put_16(clampi(roundi(yaw_rad * YAW_SCALE), -32768, 32767))
	buf.put_16(clampi(roundi(speed * SPEED_SCALE), -32768, 32767))
	buf.put_8(clampi(roundi(clampf(steer_norm, -1.0, 1.0) * 127.0), -128, 127))
	buf.put_u8(flags & 0xFF)
	buf.put_u32(Time.get_ticks_msec() & 0xFFFFFFFF)
	return buf.data_array

static func decode_vehicle(bytes: PackedByteArray) -> Dictionary:
	if bytes.size() < PACKET_BYTES:
		return {}
	var buf := StreamPeerBuffer.new()
	buf.big_endian = false
	buf.data_array = bytes
	return {
		"id": buf.get_u16(),
		"pos": Vector2(float(buf.get_16()) / POS_SCALE, float(buf.get_16()) / POS_SCALE),
		"yaw": float(buf.get_16()) / YAW_SCALE,
		"speed": float(buf.get_16()) / SPEED_SCALE,
		"steer": float(buf.get_8()) / 127.0,
		"flags": buf.get_u8(),
		"seq_ms": buf.get_u32(),
	}
