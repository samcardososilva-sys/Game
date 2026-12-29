export type OperatorClass = 'BOMBEIRO' | 'POLICIAL' | 'CORREDOR';
export type GameMode = 'COOP' | 'PVP' | 'PVPVE' | 'LIVRE';
export type TimeOfDay = 'NOITE' | 'DIA';
export type GraphicsQuality = 'BAIXO' | 'MEDIO' | 'ALTO';
export type CharacterAnimState = 'IDLE' | 'WALK' | 'RUN' | 'ENTER_VEHICLE' | 'EXIT_VEHICLE' | 'ACTION';

export interface MinimapBlip {
  x: number;
  z: number;
  color: string;
  size: number;
  kind: 'FIRE' | 'VEHICLE' | 'NPC' | 'OBJECTIVE' | 'PEER';
}

export interface HudTelemetry {
  inLobby: boolean;
  fps: number;
  timerText: string;
  policeScore: number;
  fireScore: number;
  syndicateScore: number;
  pingMs: number;
  playersOnline: number;
  radioChannel: string;
  pttActive: boolean;
  gpsLabel: string;
  bodycamOn: boolean;
  inVehicle: boolean;
  nearVehicleLabel: string | null;
  nearFire: boolean;
  speedKmh: number;
  nitroOrWater: number; // 0..100
  integrity: number; // 0..100
  sirenOn: boolean;
  isDrifting: boolean;
  animState: CharacterAnimState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  activeObjective: string;
  blips: MinimapBlip[];
  firesActive: number;
}

export interface LanPeerState {
  id: string;
  callsign: string;
  operatorClass: OperatorClass;
  x: number;
  z: number;
  yaw: number;
  inVehicle: boolean;
  sirenOn: boolean;
  isBot: boolean;
  ts: number;
}

export interface WorldBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
