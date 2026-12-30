export type OperatorClass = 'BOMBEIRO' | 'POLICIAL' | 'CORREDOR';
export type GameMode = 'MISSOES' | 'LAN' | 'ONLINE' | 'LIVRE';
export type TimeOfDay = 'DIA' | 'POR_DO_SOL' | 'NOITE';
export type GraphicsQuality = 'BAIXO' | 'MEDIO' | 'ALTO';
export type CameraMode = 'COCKPIT' | 'TPS_CLOSE' | 'TPS_FAR' | 'CINEMATIC';
export type RadioChannel = 'COMANDO' | 'ESQUADRA' | 'GERAL';
export type MenuTab =
  | 'HOME'
  | 'MISSOES'
  | 'LAN'
  | 'ONLINE'
  | 'GARAGEM'
  | 'MUSICA'
  | 'CONFIG';

export type VehicleKind =
  | 'POLICE_SUV'
  | 'FIRE_TRUCK'
  | 'RUNNER_COUPE'
  | 'CIVIL_SEDAN'
  | 'CARGO_TRUCK'
  | 'CITY_BUS';

export type CharacterAnimState =
  | 'IDLE'
  | 'WALK'
  | 'RUN'
  | 'ATTACK'
  | 'ENTER_VEHICLE'
  | 'EXIT_VEHICLE'
  | 'DRIVE'
  | 'HIT_RAGDOLL';

export interface MinimapBlip {
  x: number;
  z: number;
  color: string;
  size: number;
  kind: 'FIRE' | 'VEHICLE' | 'NPC' | 'OBJECTIVE' | 'PEER';
}

export interface WorldBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'BUILDING' | 'POLE' | 'TREE' | 'CONTAINER';
}

export type MissionCategory = 'POLICIA' | 'BOMBEIRO' | 'CORREDOR';
export type MissionGoalType =
  | 'EXTINGUISH'
  | 'REACH_ZONE'
  | 'STEAL_DELIVER'
  | 'ESCAPE_SPEED'
  | 'STOP_SUSPECTS';

export interface MissionDef {
  id: number; // 1..120
  phase: number; // 1..12
  indexInPhase: number; // 1..10
  title: string;
  briefing: string;
  category: MissionCategory;
  recommendedClass: OperatorClass;
  goalType: MissionGoalType;
  targetX: number;
  targetZ: number;
  targetVehicleKind?: VehicleKind;
  requiredCount: number;
  timeLimitSec: number;
  rewardCredits: number;
}

export interface MissionRuntimeState {
  activeMission: MissionDef | null;
  progress: number;
  goal: number;
  remainingSec: number;
  completedIds: number[];
  unlockedPhase: number;
  credits: number;
  lastCompletionText: string | null;
}

export interface LanPeerState {
  id: string;
  callsign: string;
  operatorClass: OperatorClass;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  animState: CharacterAnimState;
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  vehicleId: string | null;
  sirenOn: boolean;
  hp: number;
  isBot: boolean;
  ts: number;
}

export interface OnlineRoomInfo {
  id: string;
  name: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  mode: string;
  isPrivate: boolean;
  pingMs: number;
}

export interface DiscoveredLanRoom {
  roomCode: string;
  hostName: string;
  hostIp: string;
  port: number;
  players: number;
}

export interface JoinRequest {
  requestId: string;
  playerId: string;
  playerName: string;
  operatorClass: OperatorClass;
  ts: number;
}

export type NetworkStatus =
  | 'IDLE'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'FALLBACK_LOCAL'
  | 'ERROR';

export interface MusicState {
  tracksCount: number;
  currentIndex: number;
  currentTitle: string;
  isPlaying: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  volume: number; // 0..1
  muted: boolean;
  broadcasting: boolean;
  folderName: string;
}

export interface GameSettings {
  quality: GraphicsQuality;
  fpsCap: 30 | 60;
  cameraSensitivity: number; // 0.4..2.0
  hudScale: number; // 0.8..1.25
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  musicVolume: number; // 0..1
  wsServerUrl: string;
  gpsEnabled: boolean;
  minimapRotate: boolean;
}

export interface HudTelemetry {
  inMenu: boolean;
  isPaused: boolean;
  fps: number;
  timerText: string;
  policeScore: number;
  fireScore: number;
  syndicateScore: number;
  pingMs: number;
  networkMode: 'OFFLINE' | 'LAN' | 'ONLINE';
  networkStatus: NetworkStatus;
  networkMessage: string;
  roomLabel: string;
  isHost: boolean;
  playersOnline: number;
  radioChannel: RadioChannel;
  pttActive: boolean;
  gpsLabel: string;
  bodycamOn: boolean;
  cameraMode: CameraMode;
  cameraManualActive: boolean;
  timeOfDay: TimeOfDay;
  operatorClass: OperatorClass;
  inVehicle: boolean;
  activeVehicleLabel: string | null;
  activeVehicleKind: VehicleKind | null;
  nearVehicleLabel: string | null;
  nearFire: boolean;
  speedKmh: number;
  rpmRatio: number; // 0..1
  nitroOrWater: number; // 0..100
  integrity: number; // 0..100
  hp: number; // 0..100
  damageFlash: number; // 0..1
  sirenOn: boolean;
  isDrifting: boolean;
  animState: CharacterAnimState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  activeObjective: string;
  missionLabel: string;
  missionProgressText: string;
  missionRewardCredits: number;
  missionBanner: string | null;
  credits: number;
  blips: MinimapBlip[];
  firesActive: number;
}
