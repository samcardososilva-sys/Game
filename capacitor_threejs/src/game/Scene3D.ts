import * as THREE from 'three';
import { createCityTextureBank, CityTextureBank } from './Textures';
import { buildPortoVelhoCity, CityBuildResult, ROAD_COORDS, WORLD_LIMIT } from './CityBuilder';
import { ArticulatedCharacter, createArticulatedCharacter, registerCharacterTextures } from './CharacterRig';
import {
  createVehicleMesh,
  ParticlePool,
  pushPointOutOfVehicleOBB,
  pushVehicleOutOfWorld,
  resolveVehiclePairCollision,
  SimVehicle,
  stepSimcadeVehicle,
} from './VehicleSystem';
import { MissionManager } from './MissionSystem';
import { NetworkManager } from './NetworkManager';
import { MusicPlayer, SfxEngine } from './MusicPlayer';
import { TacticalSensors } from './Sensors';
import {
  CameraMode,
  CharacterAnimState,
  GameSettings,
  GraphicsQuality,
  HudTelemetry,
  LanPeerState,
  MinimapBlip,
  OperatorClass,
  RadioChannel,
  TimeOfDay,
  VehicleKind,
} from './types';

export interface InputState {
  moveX: number;
  moveY: number;
  throttle: number; // 0..1 dedicated gas pedal when driving
  brake: number; // 0..1 dedicated brake/reverse pedal when driving
  steer: number; // -1..1 dedicated left/right steering when driving
  sprintOrDrift: boolean;
  actionHeld: boolean;
}

interface FireNode {
  pos: THREE.Vector3;
  intensity: number;
  mesh: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
}

interface NpcPed {
  id: string;
  char: ArticulatedCharacter;
  x: number;
  z: number;
  yaw: number;
  axisX: boolean;
  dir: number;
  hp: number;
  mood: 'CALM' | 'FLEE' | 'HOSTILE';
  attackCd: number;
}

const CAMERA_ORDER: CameraMode[] = ['TPS_CLOSE', 'TPS_FAR', 'COCKPIT', 'CINEMATIC'];

export class ProtocoloCinzaEngine {
  private canvas: HTMLCanvasElement;
  private onHud: (hud: HudTelemetry) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private textures: CityTextureBank;
  private city: CityBuildResult;
  private particles: ParticlePool;
  private hero: ArticulatedCharacter;
  private vehicles: SimVehicle[] = [];
  private activeVehicle: SimVehicle | null = null;
  private fires: FireNode[] = [];
  private npcs: NpcPed[] = [];
  private peerMeshes = new Map<string, ArticulatedCharacter>();
  private helicopter: THREE.Group;
  private heliRotor: THREE.Mesh;
  private objectiveMarker: THREE.Mesh;
  private rainLines: THREE.LineSegments;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private lightningTimer = 7.5;
  private lightningFlash = 0;
  private lastBannerText: string | null = null;

  readonly missions = new MissionManager();
  readonly network = new NetworkManager();
  readonly music = new MusicPlayer();
  readonly sfx = new SfxEngine();
  readonly sensors = new TacticalSensors();

  private settings: GameSettings = {
    quality: 'MEDIO',
    fpsCap: 60,
    cameraSensitivity: 1.0,
    hudScale: 1.0,
    sfxVolume: 0.65,
    voiceVolume: 0.85,
    musicVolume: 0.65,
    wsServerUrl: '',
    gpsEnabled: true,
    minimapRotate: true,
  };

  private timeOfDay: TimeOfDay = 'NOITE';
  private operatorClass: OperatorClass = 'BOMBEIRO';
  private cameraMode: CameraMode = 'TPS_CLOSE';
  private inMenu = true;
  private isPaused = false;
  private lastMissionId: number | null = null;

  private input: InputState = {
    moveX: 0,
    moveY: 0,
    throttle: 0,
    brake: 0,
    steer: 0,
    sprintOrDrift: false,
    actionHeld: false,
  };
  private cameraYawOffset = 0;
  private cameraPitchOffset = 0.14;
  private smoothCamYaw = 0.35;
  private lastManualCamAt = -99;
  private cameraManualActive = false;
  private bufferedAction: 'ENTER_EXIT' | 'ATTACK' | null = null;
  private bufferedActionTimer = 0;
  private damageFlash = 0;

  private playerX = -0.85;
  private playerZ = 2.0;
  private playerYaw = 0.35;
  private playerSpeed = 0;
  private playerHp = 100;
  private playerIntegrity = 100;
  private nitroOrWater = 100;
  private policeScore = 120;
  private fireScore = 90;
  private syndicateScore = 75;
  private gpsLabel = 'PORTO SUL • LOCAL';
  private pttActive = false;
  private bodycamOn = false;
  private animState: CharacterAnimState = 'IDLE';
  private animLockTimer = 0;
  private screenShake = 0;
  private sirenTimer = 0;
  private actionCooldown = 0;
  private particleEmitAcc = 0;
  private lanSyncAcc = 0;
  private hudEmitAcc = 0;
  private lastRenderTs = 0;
  private fpsSamples = 0;
  private fpsAcc = 0;
  private fpsValue = 60;
  private elapsed = 0;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;
  private lastIsDrifting = false;
  private missionSpeedTick = 0;

  private camTargetPos = new THREE.Vector3();
  private camLookPos = new THREE.Vector3();
  private tmpEyeWorld = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, onHud: (hud: HudTelemetry) => void) {
    this.canvas = canvas;
    this.onHud = onHud;

    this.renderer = this.createResilientRenderer(canvas);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.15,
      520
    );
    try {
      this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.pmremGenerator.compileEquirectangularShader();
    } catch {
      this.pmremGenerator = null;
    }

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfef3c7, 1.35);
    this.dirLight.position.set(38, 62, 24);
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 320;
    const sc = 156;
    this.dirLight.shadow.camera.left = -sc;
    this.dirLight.shadow.camera.right = sc;
    this.dirLight.shadow.camera.top = sc;
    this.dirLight.shadow.camera.bottom = -sc;
    this.scene.add(this.dirLight);

    this.textures = createCityTextureBank();
    registerCharacterTextures(this.textures);
    this.city = buildPortoVelhoCity(this.textures);
    this.scene.add(this.city.group);

    this.particles = new ParticlePool(180);
    this.scene.add(this.particles.group);

    this.hero = createArticulatedCharacter(this.operatorClass);
    this.hero.tryLoadExternalModel(`/models/${this.operatorClass.toLowerCase()}.glb`);
    this.hero.root.position.set(
      this.playerX,
      this.city.sampleGroundHeight(this.playerX, this.playerZ),
      this.playerZ
    );
    this.scene.add(this.hero.root);

    this.spawnVehicles();
    this.spawnFires();
    this.spawnNpcs();
    const heli = this.buildHelicopter();
    this.helicopter = heli.group;
    this.heliRotor = heli.rotor;
    this.scene.add(this.helicopter);

    this.objectiveMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 2.0, 6),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.92 })
    );
    this.objectiveMarker.rotation.x = Math.PI;
    this.scene.add(this.objectiveMarker);

    this.rainLines = this.buildRainStreaks();
    this.scene.add(this.rainLines);

    this.network.setCallbacks({
      onRemoteAudioStream: (stream) => this.music.attachRemoteBroadcastStream(stream),
      onStatus: () => this.emitHud(),
    });

    this.applyQuality(this.settings.quality);
    this.applyTimeOfDay(this.timeOfDay);
    this.handleResize();

    this.sensors.startGeolocation((label) => {
      if (this.settings.gpsEnabled) this.gpsLabel = label;
    });

    window.addEventListener('resize', this.handleResize);
    this.lastTs = performance.now();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private createResilientRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
    const attempts: THREE.WebGLRendererParameters[] = [
      {
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      },
      {
        canvas,
        antialias: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      },
    ];
    let lastError: unknown = null;
    for (const opts of attempts) {
      try {
        return new THREE.WebGLRenderer(opts);
      } catch (err) {
        lastError = err;
      }
    }
    const reason = lastError instanceof Error ? lastError.message : 'WebGL indisponível';
    const bridge = (window as unknown as { AndroidBridge?: { onWebGlFallback?: (r: string) => void } }).AndroidBridge;
    bridge?.onWebGlFallback?.(reason);
    throw lastError instanceof Error ? lastError : new Error(reason);
  }

  private spawnVehicles() {
    const heroDefs: { id: string; label: string; kind: VehicleKind; x: number; z: number; yaw: number }[] = [
      { id: 'v-fire', label: 'CAMINHÃO BOMBEIROS', kind: 'FIRE_TRUCK', x: -3.4, z: 0.5, yaw: 0 },
      { id: 'v-police', label: 'VIATURA SUV', kind: 'POLICE_SUV', x: 3.4, z: -2.0, yaw: 0 },
      { id: 'v-runner', label: 'CUPÊ ESPORTIVO', kind: 'RUNNER_COUPE', x: -3.4, z: -9.5, yaw: 0 },
      { id: 'v-cargo', label: 'CAMINHÃO DE CARGA', kind: 'CARGO_TRUCK', x: 3.4, z: 12.5, yaw: Math.PI },
      { id: 'v-bus', label: 'ÔNIBUS URBANO', kind: 'CITY_BUS', x: 48 + 3.4, z: 6.0, yaw: 0 },
    ];
    for (const d of heroDefs) {
      const m = createVehicleMesh(d.kind, this.textures);
      const y = this.city.sampleGroundHeight(d.x, d.z);
      m.mesh.position.set(d.x, y, d.z);
      m.mesh.rotation.y = d.yaw;
      this.scene.add(m.mesh);
      this.vehicles.push({
        id: d.id,
        label: d.label,
        ...m,
        x: d.x,
        z: d.z,
        yaw: d.yaw,
        speed: 0,
        velX: 0,
        velZ: 0,
        steerAngle: 0,
        pitch: 0,
        roll: 0,
        suspensionOffset: 0,
        integrity: 100,
        sirenOn: d.kind === 'POLICE_SUV',
        isTrafficAi: false,
        laneAxisX: false,
        laneDir: 1,
      });
    }

    // Expanded autonomous stealable traffic fleet across all 7 avenues (33 total vehicles)!
    const civilDefs: { kind: VehicleKind; color: number; label: string }[] = [
      { kind: 'CIVIL_SEDAN', color: 0xe2e8f0, label: 'SEDÃ CIVIL' },
      { kind: 'CITY_BUS', color: 0x0284c7, label: 'ÔNIBUS URBANO' },
      { kind: 'CIVIL_SEDAN', color: 0xf59e0b, label: 'SEDÃ CIVIL' },
      { kind: 'CARGO_TRUCK', color: 0xea580c, label: 'CAMINHÃO DE CARGA' },
      { kind: 'CIVIL_SEDAN', color: 0x10b981, label: 'SEDÃ CIVIL' },
      { kind: 'CIVIL_SEDAN', color: 0xef4444, label: 'SEDÃ CIVIL' },
      { kind: 'CARGO_TRUCK', color: 0x64748b, label: 'CAMINHÃO DE CARGA' },
      { kind: 'CIVIL_SEDAN', color: 0x3b82f6, label: 'SEDÃ CIVIL' },
      { kind: 'RUNNER_COUPE', color: 0xf97316, label: 'CUPÊ ESPORTIVO' },
      { kind: 'CITY_BUS', color: 0x0ea5e9, label: 'ÔNIBUS URBANO' },
      { kind: 'CIVIL_SEDAN', color: 0xa855f7, label: 'SEDÃ CIVIL' },
      { kind: 'CARGO_TRUCK', color: 0x0f766e, label: 'CAMINHÃO DE CARGA' },
      { kind: 'POLICE_SUV', color: 0x0f172a, label: 'PATRULHA ROTA' },
      { kind: 'CIVIL_SEDAN', color: 0x64748b, label: 'SEDÃ CIVIL' },
      { kind: 'CIVIL_SEDAN', color: 0xec4899, label: 'SEDÃ CIVIL' },
      { kind: 'CITY_BUS', color: 0x22c55e, label: 'ÔNIBUS EXPRESSO' },
      { kind: 'RUNNER_COUPE', color: 0xe11d48, label: 'CUPÊ GT' },
      { kind: 'CIVIL_SEDAN', color: 0x06b6d4, label: 'SEDÃ EXECUTIVO' },
      { kind: 'CARGO_TRUCK', color: 0xd97706, label: 'CARRETA INDUSTRIAL' },
      { kind: 'POLICE_SUV', color: 0x1e293b, label: 'VIATURA TÁTICA' },
      { kind: 'CITY_BUS', color: 0xf59e0b, label: 'ÔNIBUS INTERMUNICIPAL' },
      { kind: 'CIVIL_SEDAN', color: 0x84cc16, label: 'SEDÃ CIVIL' },
      { kind: 'FIRE_TRUCK', color: 0xb91c1c, label: 'BOMBEIRO APOIO' },
      { kind: 'RUNNER_COUPE', color: 0x38bdf8, label: 'CUPÊ TURBO' },
      { kind: 'CIVIL_SEDAN', color: 0xf43f5e, label: 'SEDÃ CIVIL' },
      { kind: 'CARGO_TRUCK', color: 0x475569, label: 'CAMINHÃO PORTO' },
      { kind: 'CITY_BUS', color: 0x6366f1, label: 'ÔNIBUS METRÔ' },
      { kind: 'CIVIL_SEDAN', color: 0x14b8a6, label: 'SEDÃ CIVIL' },
    ];
    for (let i = 0; i < civilDefs.length; i++) {
      const def = civilDefs[i];
      const laneAxisX = i % 2 === 0;
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const laneDir = i % 4 < 2 ? 1 : -1;
      const offset = laneDir * 3.4;
      const startPos = -140 + ((i * 29) % 280);
      const x = laneAxisX ? startPos : road + offset;
      const z = laneAxisX ? road - offset : startPos;
      const yaw = laneAxisX ? (laneDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : laneDir > 0 ? 0 : Math.PI;
      const m = createVehicleMesh(def.kind, this.textures, def.color);
      m.mesh.position.set(x, this.city.sampleGroundHeight(x, z), z);
      m.mesh.rotation.y = yaw;
      this.scene.add(m.mesh);
      this.vehicles.push({
        id: `civ-${i}`,
        label: def.label,
        ...m,
        x,
        z,
        yaw,
        speed: 8.5,
        velX: 0,
        velZ: 0,
        steerAngle: 0,
        pitch: 0,
        roll: 0,
        suspensionOffset: 0,
        integrity: 100,
        sirenOn: false,
        isTrafficAi: true,
        laneAxisX,
        laneDir,
      });
    }
  }

  private spawnFires() {
    for (const pos of this.city.firePositions) {
      const group = new THREE.Group();
      group.position.copy(pos);

      const core = new THREE.Mesh(
        new THREE.ConeGeometry(1.85, 3.9, 10),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.84 })
      );
      core.position.y = 1.95;
      group.add(core);

      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(1.0, 2.5, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 })
      );
      inner.position.y = 1.3;
      group.add(inner);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.0, 2.6, 20),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.56, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      this.scene.add(group);
      this.fires.push({ pos: pos.clone(), intensity: 100, mesh: group, core, ring });
    }
  }

  private resetFires() {
    for (const f of this.fires) {
      f.intensity = 100;
      f.mesh.visible = true;
    }
  }

  private spawnNpcs() {
    const jackets = [0x9a3412, 0x0f766e, 0x6d28d9, 0xca8a04, 0x475569, 0xbe123c, 0x1d4ed8, 0x4d7c0f, 0x7c2d12, 0x334155, 0x0369a1, 0x9f1239];
    const pants = [0x1e293b, 0x27272a, 0x1e3a5f, 0x3f3f46];
    const skins = [0xffffff, 0xe8be9e, 0xc6865d, 0x9f6443];

    for (let i = 0; i < 40; i++) {
      const char = createArticulatedCharacter();
      char.setNpcOutfit(jackets[i % jackets.length], pants[i % pants.length], skins[i % skins.length]);
      const axisX = i % 2 === 0;
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const side = road + (i % 4 < 2 ? 9.4 : -9.4);
      const along = -138 + ((i * 19) % 276);
      const x = axisX ? along : side;
      const z = axisX ? side : along;
      char.root.position.set(x, 0.16, z);
      this.scene.add(char.root);
      this.npcs.push({
        id: `npc-${i}`,
        char,
        x,
        z,
        yaw: 0,
        axisX,
        dir: i % 2 === 0 ? 1 : -1,
        hp: 100,
        mood: 'CALM',
        attackCd: 0,
      });
    }
  }

  private buildHelicopter() {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.52 });
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 2.8, 6, 12), hullMat);
    hull.rotation.x = Math.PI / 2;
    group.add(hull);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.8, 10), hullMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.18, -3.8);
    group.add(tail);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.72, roughness: 0.16 })
    );
    canopy.position.set(0, 0.05, 1.55);
    group.add(canopy);
    const rotor = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.08, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    rotor.position.y = 1.05;
    group.add(rotor);
    const searchlight = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 22, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    searchlight.position.set(0, -11.5, 2.2);
    group.add(searchlight);
    group.position.set(22, 24, 10);
    return { group, rotor };
  }

  /** Elongated diagonal falling rain streaks (LineSegments) for crisp cinematic storms. */
  private buildRainStreaks(): THREE.LineSegments {
    const count = 900;
    const positions = new Float32Array(count * 2 * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 96;
      const y = Math.random() * 28;
      const z = (Math.random() - 0.5) * 96;
      const b = i * 6;
      positions[b] = x;
      positions[b + 1] = y;
      positions[b + 2] = z;
      positions[b + 3] = x + 0.14;
      positions[b + 4] = y - 1.15;
      positions[b + 5] = z + 0.08;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xc2dfff,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    return new THREE.LineSegments(geo, mat);
  }

  private handleResize = () => {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  applySettings(next: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...next };
    this.applyQuality(this.settings.quality);
    this.sfx.setVolume(this.settings.sfxVolume);
    this.music.setVolume(this.settings.musicVolume);
    this.network.setWsServerUrl(this.settings.wsServerUrl);
  }

  getSettings(): GameSettings {
    return this.settings;
  }

  setQuality(q: GraphicsQuality) {
    this.settings.quality = q;
    this.applyQuality(q);
  }

  private applyQuality(q: GraphicsQuality) {
    const dpr = window.devicePixelRatio || 1;
    if (q === 'BAIXO') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.dirLight.castShadow = false;
      this.camera.far = 280;
    } else if (q === 'MEDIO') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.BasicShadowMap;
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.castShadow = true;
      this.camera.far = 420;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.dirLight.shadow.mapSize.set(2048, 2048);
      this.dirLight.castShadow = true;
      this.camera.far = 520;
    }
    this.camera.updateProjectionMatrix();
  }

  setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    this.applyTimeOfDay(tod);
    this.emitHud();
  }

  private applySkyEnvironment(skyTex: THREE.CanvasTexture) {
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.background = skyTex;
    if (!this.pmremGenerator) return;
    try {
      const prev = this.currentEnvRT;
      this.currentEnvRT = this.pmremGenerator.fromEquirectangular(skyTex);
      this.scene.environment = this.currentEnvRT.texture;
      if (prev) prev.dispose();
    } catch {
      // Gracefully keep skyTex background without PMREM on limited WebView GPUs
    }
  }

  private applyTimeOfDay(tod: TimeOfDay) {
    if (tod === 'NOITE') {
      this.applySkyEnvironment(this.textures.skyNight);
      this.scene.fog = new THREE.FogExp2(0x0c1930, 0.0062);
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 1.1;
      this.dirLight.color.setHex(0xbfdbfe);
      this.dirLight.intensity = 1.25;
      this.rainLines.visible = true;
      this.city.streetLampMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4;
      });
    } else if (tod === 'POR_DO_SOL') {
      this.applySkyEnvironment(this.textures.skySunset);
      this.scene.fog = new THREE.FogExp2(0xb86646, 0.0044);
      this.hemiLight.color.setHex(0xfde68a);
      this.hemiLight.groundColor.setHex(0x451a03);
      this.hemiLight.intensity = 1.1;
      this.dirLight.color.setHex(0xfb923c);
      this.dirLight.intensity = 1.95;
      this.dirLight.position.set(78, 30, 14);
      this.rainLines.visible = false;
      this.city.streetLampMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4;
      });
    } else {
      this.applySkyEnvironment(this.textures.skyDay);
      this.scene.fog = new THREE.FogExp2(0x9bd0f4, 0.0031);
      this.hemiLight.color.setHex(0xf8fafc);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 1.2;
      this.dirLight.color.setHex(0xfffbeb);
      this.dirLight.intensity = 2.0;
      this.dirLight.position.set(48, 76, 30);
      this.rainLines.visible = false;
      this.city.streetLampMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2;
      });
    }
  }

  setOperatorClass(opClass: OperatorClass) {
    this.operatorClass = opClass;
    this.hero.setClassVisual(opClass);
    this.hero.tryLoadExternalModel(`/models/${opClass.toLowerCase()}.glb`);
    if (this.inMenu) {
      const target = this.getClassVehicle();
      if (target) {
        this.playerX = target.x + 2.55;
        this.playerZ = target.z + 1.5;
        this.playerYaw = 0.35;
      }
    }
    this.emitHud();
  }

  private getClassVehicle(): SimVehicle | undefined {
    const kind: VehicleKind =
      this.operatorClass === 'BOMBEIRO'
        ? 'FIRE_TRUCK'
        : this.operatorClass === 'POLICIAL'
        ? 'POLICE_SUV'
        : 'RUNNER_COUPE';
    return this.vehicles.find((v) => v.kind === kind);
  }

  cycleCameraMode() {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.cameraYawOffset = 0;
    this.cameraManualActive = false;
    this.lastManualCamAt = -99;
    this.cameraPitchOffset = this.cameraMode === 'COCKPIT' ? 0.02 : 0.14;
    this.emitHud();
  }

  cycleRadioChannel() {
    const order: RadioChannel[] = ['COMANDO', 'ESQUADRA', 'GERAL'];
    const next = order[(order.indexOf(this.network.radioChannel) + 1) % order.length];
    this.network.setRadioChannel(next);
    this.emitHud();
  }

  startFreeOrMission(missionId: number | null, opClass: OperatorClass, tod: TimeOfDay) {
    this.lastMissionId = missionId;
    this.setOperatorClass(opClass);
    this.setTimeOfDay(tod);
    this.inMenu = false;
    this.isPaused = false;
    this.damageFlash = 0;
    this.sfx.unlock();
    this.playerHp = 100;
    this.playerIntegrity = 100;
    this.nitroOrWater = 100;
    this.activeVehicle = null;
    this.hero.root.visible = true;
    const veh = this.getClassVehicle();
    this.playerX = veh ? veh.x + 3.0 : -0.85;
    this.playerZ = veh ? veh.z + 1.6 : 2.0;
    this.playerYaw = 0.35;
    this.smoothCamYaw = this.playerYaw;
    this.cameraYawOffset = 0;
    this.cameraManualActive = false;
    this.lastManualCamAt = -99;
    this.cameraPitchOffset = 0.14;
    this.bufferedAction = null;
    this.bufferedActionTimer = 0;
    this.resetFires();

    if (missionId !== null) {
      this.missions.startMission(missionId);
    } else {
      this.missions.clearActive();
    }
    this.emitHud();
  }

  togglePause() {
    if (this.inMenu) return;
    this.isPaused = !this.isPaused;
    if (this.isPaused) {
      this.input = {
        moveX: 0,
        moveY: 0,
        throttle: 0,
        brake: 0,
        steer: 0,
        sprintOrDrift: false,
        actionHeld: false,
      };
    }
    this.emitHud();
  }

  restartCurrentMode() {
    this.startFreeOrMission(this.lastMissionId, this.operatorClass, this.timeOfDay);
  }

  returnToMenu() {
    this.inMenu = true;
    this.isPaused = false;
    this.activeVehicle = null;
    this.damageFlash = 0;
    this.hero.root.visible = true;
    this.input = {
      moveX: 0,
      moveY: 0,
      throttle: 0,
      brake: 0,
      steer: 0,
      sprintOrDrift: false,
      actionHeld: false,
    };
    this.emitHud();
  }

  setInput(partial: Partial<InputState>) {
    if (this.isPaused) return;
    this.input = { ...this.input, ...partial };
  }

  adjustCamera360(deltaYawRad: number, deltaPitchRad: number) {
    const sens = this.settings.cameraSensitivity;
    this.cameraYawOffset += deltaYawRad * sens;
    this.cameraPitchOffset = Math.max(
      -0.38,
      Math.min(0.68, this.cameraPitchOffset + deltaPitchRad * sens)
    );
    this.lastManualCamAt = this.elapsed;
    this.cameraManualActive = true;
  }

  /** Steal or enter ANY nearby vehicle (car, SUV, fire truck, cargo truck, city bus!) */
  toggleEnterExitVehicle() {
    if (this.inMenu || this.isPaused) return;
    if (this.animLockTimer > 0) {
      this.bufferedAction = 'ENTER_EXIT';
      this.bufferedActionTimer = 0.18;
      return;
    }
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      this.playerX = v.x - Math.cos(v.yaw) * (v.width * 0.65 + 1.0);
      this.playerZ = v.z + Math.sin(v.yaw) * (v.width * 0.65 + 1.0);
      this.playerYaw = v.yaw;
      this.smoothCamYaw = v.yaw;
      this.activeVehicle = null;
      this.hero.root.visible = true;
      this.animState = 'EXIT_VEHICLE';
      this.animLockTimer = 0.35;
      this.sfx.playDoorSlam();
      this.emitHud();
      return;
    }
    const near = this.findNearestVehicle(6.5);
    if (near) {
      near.isTrafficAi = false;
      this.activeVehicle = near;
      this.smoothCamYaw = near.yaw;
      this.cameraYawOffset = 0;
      this.cameraManualActive = false;
      this.hero.root.visible = false;
      this.animState = 'ENTER_VEHICLE';
      this.animLockTimer = 0.25;
      this.sfx.playDoorSlam();
      this.emitHud();
    }
  }

  toggleSiren() {
    const target = this.activeVehicle || this.findNearestVehicle(8) || this.getClassVehicle();
    if (target && (target.kind === 'POLICE_SUV' || target.kind === 'FIRE_TRUCK')) {
      target.sirenOn = !target.sirenOn;
      this.emitHud();
    }
  }

  /** Real Melee Attack / Punch / Push with forward hitbox against NPCs & peers! */
  triggerAttackOrAction() {
    if (this.inMenu || this.isPaused) return;
    if (this.actionCooldown > 0) {
      this.bufferedAction = 'ATTACK';
      this.bufferedActionTimer = 0.18;
      return;
    }
    this.actionCooldown = 0.35;

    if (!this.activeVehicle) {
      this.hero.triggerAttack();
      this.sfx.playPunch();
      const fx = Math.sin(this.playerYaw);
      const fz = Math.cos(this.playerYaw);

      // Hit check against civil NPCs with knockback + ragdoll + reaction!
      for (const npc of this.npcs) {
        const dx = npc.x - this.playerX;
        const dz = npc.z - this.playerZ;
        const d = Math.hypot(dx, dz);
        if (d < 2.8) {
          const dot = (dx * fx + dz * fz) / (d || 1);
          if (dot > 0.2 || d < 1.3) {
            npc.hp = Math.max(0, npc.hp - 35);
            npc.char.triggerHitRagdoll(dx / (d || 1), dz / (d || 1), 6.5);
            npc.mood = Math.random() > 0.45 ? 'HOSTILE' : 'FLEE';
            this.screenShake = Math.max(this.screenShake, 0.16);
            this.sfx.playImpact(0.5);
            for (let i = 0; i < 6; i++) {
              this.particles.emit(
                npc.x,
                1.2,
                npc.z,
                (Math.random() - 0.5) * 5,
                2 + Math.random() * 2,
                (Math.random() - 0.5) * 5,
                0xfef08a,
                0.35,
                0.35
              );
            }
            this.missions.advanceGoal('STOP_SUSPECTS', 1);
            this.policeScore += 12;
          }
        }
      }
    } else if (this.operatorClass === 'POLICIAL') {
      this.policeScore += 15;
      this.sfx.playImpact(0.45);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.particles.emit(
          this.activeVehicle.x,
          0.9,
          this.activeVehicle.z,
          Math.cos(a) * 6,
          1.4,
          Math.sin(a) * 6,
          0x38bdf8,
          0.8,
          0.5
        );
      }
      this.screenShake = Math.max(this.screenShake, 0.14);
    } else if (this.operatorClass === 'CORREDOR') {
      this.syndicateScore += 12;
      for (let i = 0; i < 12; i++) {
        this.particles.emit(
          this.activeVehicle.x + (Math.random() - 0.5) * 2,
          0.6,
          this.activeVehicle.z + (Math.random() - 0.5) * 2,
          (Math.random() - 0.5) * 3,
          1.4 + Math.random(),
          (Math.random() - 0.5) * 3,
          0x94a3b8,
          1.6,
          1.1
        );
      }
    }
  }

  async setPttActive(active: boolean) {
    if (active) {
      this.pttActive = await this.sensors.startPtt();
    } else {
      this.sensors.stopPtt();
      this.pttActive = false;
    }
    this.emitHud();
  }

  async toggleBodycam(): Promise<MediaStream | null> {
    const next = !this.bodycamOn;
    const stream = await this.sensors.toggleBodycam(next);
    this.bodycamOn = next && stream !== null;
    this.emitHud();
    return stream;
  }

  private findNearestVehicle(maxDist: number): SimVehicle | null {
    let best: SimVehicle | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    // Respect 30 / 60 FPS cap from settings
    const minFrameMs = this.settings.fpsCap === 30 ? 31 : 0;
    if (now - this.lastRenderTs < minFrameMs) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    this.lastRenderTs = now;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    this.fpsSamples++;
    this.fpsAcc += dt;
    if (this.fpsAcc >= 0.5) {
      this.fpsValue = Math.round(this.fpsSamples / this.fpsAcc);
      this.fpsSamples = 0;
      this.fpsAcc = 0;
    }

    if (!this.isPaused) {
      this.stepSimulation(dt);
    } else {
      // Quiet continuous audio stems cleanly when paused
      this.sfx.updateContinuous(dt, false, 0, false, false, false, false, false);
    }
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.1) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dt: number) {
    this.sirenTimer += dt;
    this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    this.animLockTimer = Math.max(0, this.animLockTimer - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 1.6);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);

    // Flush buffered input actions once cooldown/lock ends
    if (this.bufferedAction) {
      this.bufferedActionTimer -= dt;
      if (this.bufferedActionTimer <= 0) {
        this.bufferedAction = null;
      } else if (this.bufferedAction === 'ENTER_EXIT' && this.animLockTimer <= 0) {
        this.bufferedAction = null;
        this.toggleEnterExitVehicle();
      } else if (this.bufferedAction === 'ATTACK' && this.actionCooldown <= 0) {
        this.bufferedAction = null;
        this.triggerAttackOrAction();
      }
    }

    if (!this.inMenu) {
      this.missions.tick(dt);
    }

    // Animate ocean wave ripples, moored cargo ship & skyscraper aviation beacons
    this.textures.waterNormal.offset.x = (this.elapsed * 0.04) % 1;
    this.textures.waterNormal.offset.y = (this.elapsed * 0.025) % 1;
    this.city.cargoShip.rotation.z = Math.sin(this.elapsed * 0.7) * 0.018;
    this.city.cargoShip.position.y = -0.45 + Math.sin(this.elapsed * 1.1) * 0.14;
    const beaconPulse = Math.sin(this.elapsed * 3.6) > 0.3;
    for (const bm of this.city.beaconMeshes) {
      bm.visible = beaconPulse;
    }

    // Rotate overhead patrol helicopter
    const heliAngle = this.elapsed * 0.16;
    this.helicopter.position.set(
      Math.cos(heliAngle) * 78,
      32 + Math.sin(this.elapsed) * 1.6,
      Math.sin(heliAngle) * 78
    );
    this.helicopter.rotation.y = -heliAngle;
    this.heliRotor.rotation.y += dt * 26;

    // Diagonal storm rain streaks & periodic distant lightning/thunder at night
    if (this.rainLines.visible) {
      const posAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const cx = this.activeVehicle ? this.activeVehicle.x : this.playerX;
      const cz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= 36 * dt;
        arr[i + 4] -= 36 * dt;
        if (arr[i + 1] < 0) {
          const rx = cx + (Math.random() - 0.5) * 96;
          const ry = 22 + Math.random() * 10;
          const rz = cz + (Math.random() - 0.5) * 96;
          arr[i] = rx;
          arr[i + 1] = ry;
          arr[i + 2] = rz;
          arr[i + 3] = rx + 0.14;
          arr[i + 4] = ry - 1.25;
          arr[i + 5] = rz + 0.08;
        }
      }
      posAttr.needsUpdate = true;

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0 && !this.inMenu) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 11 + Math.random() * 14;
        this.sfx.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2);
        this.dirLight.intensity = 1.25 + this.lightningFlash * 3.8;
      } else {
        this.dirLight.intensity = 1.25;
      }
    }

    this.lastIsDrifting = false;
    if (!this.inMenu) {
      if (this.activeVehicle) {
        const v = this.activeVehicle;
        const nitroActive = this.input.actionHeld && this.operatorClass === 'CORREDOR' && this.nitroOrWater > 2;
        if (nitroActive) this.nitroOrWater = Math.max(0, this.nitroOrWater - 28 * dt);
        else this.nitroOrWater = Math.min(100, this.nitroOrWater + 10 * dt);

        // Combine dedicated gas/brake/steer pedals with keyboard/joystick fallback cleanly
        const gasVal = this.input.throttle > 0.01 ? this.input.throttle : this.input.moveY;
        const brakeVal = this.input.brake;
        const steerVal =
          Math.abs(this.input.steer) > 0.01 ? -this.input.steer : -this.input.moveX;

        const res = stepSimcadeVehicle(
          v,
          dt,
          gasVal,
          steerVal,
          this.input.sprintOrDrift,
          nitroActive,
          this.timeOfDay === 'NOITE' || this.city.isWetSurface(v.x, v.z),
          this.city.colliders,
          brakeVal
        );
        this.lastIsDrifting = res.drifting;
        if (res.crashed) {
          this.screenShake = Math.min(0.45, this.screenShake + 0.25);
          this.damageFlash = Math.min(1, this.damageFlash + Math.min(0.75, res.impactSpeed * 0.05));
          this.sfx.playImpact(Math.min(1, res.impactSpeed / 18));
          for (let i = 0; i < 6; i++) {
            this.particles.emit(v.x, 1.0, v.z, (Math.random() - 0.5) * 8, 2 + Math.random() * 3, (Math.random() - 0.5) * 8, 0xfbbf24, 0.55, 0.45);
          }
        }
        if (res.drifting && Math.random() < 0.65) {
          this.particles.emit(v.x, 0.2, v.z, (Math.random() - 0.5) * 1.5, 0.9, (Math.random() - 0.5) * 1.5, 0x94a3b8, 0.9, 0.65);
        }
        this.playerX = v.x;
        this.playerZ = v.z;
        this.playerYaw = v.yaw;
        this.playerSpeed = Math.abs(v.speed);
        this.playerIntegrity = v.integrity;
        if (nitroActive) this.syndicateScore += dt * 4;

        // Check speed escape mission goal
        if (this.playerSpeed * 3.6 >= 75) {
          this.missionSpeedTick += dt;
          if (this.missionSpeedTick > 1.5) {
            this.missions.advanceGoal('ESCAPE_SPEED', 1);
            this.missionSpeedTick = 0;
          }
        }
      } else {
        // Vehicle-style heading steering on foot! Left/Right turns playerYaw; Up walks forward; Down steps back!
        const turnInput = Math.abs(this.input.moveX) > 0.08 ? this.input.moveX : 0;
        const moveInput = Math.abs(this.input.moveY) > 0.08 ? this.input.moveY : 0;

        if (turnInput !== 0) {
          const turnRate = 2.65;
          this.playerYaw -= turnInput * turnRate * dt;
        }

        const mag = Math.abs(moveInput);
        const sprinting = this.input.sprintOrDrift && moveInput > 0.15;
        const speed = mag > 0.08 ? (sprinting ? 9.6 : moveInput < 0 ? 3.8 : 5.4) * Math.min(1, mag) : 0;

        if (mag > 0.08) {
          const fwdX = Math.sin(this.playerYaw);
          const fwdZ = Math.cos(this.playerYaw);
          const dir = moveInput >= 0 ? 1 : -1;
          let nx = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, this.playerX + fwdX * dir * speed * dt));
          let nz = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, this.playerZ + fwdZ * dir * speed * dt));

          // Solid push-out against buildings, poles, trees & containers
          const pRad = 0.48;
          for (const c of this.city.colliders) {
            const cx = Math.max(c.minX, Math.min(nx, c.maxX));
            const cz = Math.max(c.minZ, Math.min(nz, c.maxZ));
            const dx = nx - cx;
            const dz = nz - cz;
            const dSq = dx * dx + dz * dz;
            if (dSq < pRad * pRad) {
              const d = Math.sqrt(dSq) || 0.001;
              nx += (dx / d) * (pRad - d);
              nz += (dz / d) * (pRad - d);
            }
          }
          // Solid push-out against parked/moving vehicles (exact rotated OBB — never walk into any car!)
          for (const v of this.vehicles) {
            const pushed = pushPointOutOfVehicleOBB(nx, nz, pRad, v);
            if (pushed.hit) {
              nx = pushed.x;
              nz = pushed.z;
            }
          }
          // Solid push-out against remote LAN/Online peers
          for (const peer of this.network.getPeers()) {
            const dx = nx - peer.x;
            const dz = nz - peer.z;
            const dSq = dx * dx + dz * dz;
            const minD = 0.92;
            if (dSq < minD * minD && dSq > 0.0001) {
              const d = Math.sqrt(dSq);
              nx += (dx / d) * (minD - d);
              nz += (dz / d) * (minD - d);
            }
          }
          this.playerX = nx;
          this.playerZ = nz;
        }

        this.playerSpeed = speed;
        if (this.animLockTimer <= 0) {
          this.animState = this.input.actionHeld
            ? 'ATTACK'
            : mag > 0.1
            ? sprinting
              ? 'RUN'
              : 'WALK'
            : 'IDLE';
        }
        if (!this.input.actionHeld) {
          this.nitroOrWater = Math.min(100, this.nitroOrWater + 14 * dt);
        }
      }
    } else {
      this.animState = 'IDLE';
    }

    // Update hero mesh & real open-cabin vehicle cockpit shell visibility
    this.hero.root.visible = !this.activeVehicle && this.cameraMode !== 'COCKPIT';
    for (const v of this.vehicles) {
      const insideThisCar = v === this.activeVehicle && this.cameraMode === 'COCKPIT';
      v.exteriorMesh.visible = !insideThisCar;
      v.hoodMesh.visible = insideThisCar;
      v.driverFigure.visible = !insideThisCar && (v === this.activeVehicle || v.isTrafficAi);
    }
    const hy = this.city.sampleGroundHeight(this.playerX, this.playerZ);
    this.hero.root.position.set(this.playerX, hy, this.playerZ);
    this.hero.root.rotation.y = this.playerYaw;
    this.hero.updateAnimation(dt, this.animState, this.playerSpeed, this.activeVehicle?.steerAngle ?? 0);

    // Firefighting water jet (Bombeiro on foot or inside Fire Truck)
    const canSpray =
      !this.inMenu &&
      this.input.actionHeld &&
      (this.operatorClass === 'BOMBEIRO' || this.activeVehicle?.kind === 'FIRE_TRUCK') &&
      this.nitroOrWater > 1;
    if (canSpray) {
      this.nitroOrWater = Math.max(0, this.nitroOrWater - 14 * dt);
      const ox = this.playerX + Math.sin(this.playerYaw) * (this.activeVehicle ? 2.6 : 0.8);
      const oz = this.playerZ + Math.cos(this.playerYaw) * (this.activeVehicle ? 2.6 : 0.8);
      const oy = this.activeVehicle ? 2.5 : 1.3;
      this.particles.emit(
        ox,
        oy,
        oz,
        Math.sin(this.playerYaw) * 18 + (Math.random() - 0.5) * 1.4,
        1.2 + (Math.random() - 0.5) * 0.8,
        Math.cos(this.playerYaw) * 18 + (Math.random() - 0.5) * 1.4,
        0x38bdf8,
        0.55,
        0.6
      );
      for (const f of this.fires) {
        if (f.intensity <= 0) continue;
        if (Math.hypot(f.pos.x - ox, f.pos.z - oz) < 16) {
          f.intensity = Math.max(0, f.intensity - 32 * dt);
          this.fireScore += dt * 18;
          if (f.intensity <= 0) {
            this.missions.advanceGoal('EXTINGUISH', 1);
          }
        }
      }
    }

    // Autonomous AI Traffic (brakes smoothly when another vehicle blocks ahead!) + Siren strobe
    const flashRed = Math.floor(this.sirenTimer * 9) % 2 === 0;
    for (const v of this.vehicles) {
      if (v.isTrafficAi) {
        const cruise = v.kind === 'CITY_BUS' ? 7.2 : 8.8;
        const fx = Math.sin(v.yaw);
        const fz = Math.cos(v.yaw);
        let blocked = false;
        for (const other of this.vehicles) {
          if (other === v) continue;
          const dx = other.x - v.x;
          const dz = other.z - v.z;
          const along = dx * fx + dz * fz;
          const side = Math.abs(dx * fz - dz * fx);
          const safeDist = v.length * 0.5 + other.length * 0.5 + 3.2;
          if (along > 0.2 && along < safeDist && side < (v.width + other.width) * 0.52) {
            blocked = true;
            break;
          }
        }
        // Also brake for pedestrian/player standing right in front of the bumper
        if (!blocked && !this.activeVehicle) {
          const dx = this.playerX - v.x;
          const dz = this.playerZ - v.z;
          const along = dx * fx + dz * fz;
          const side = Math.abs(dx * fz - dz * fx);
          if (along > 0.2 && along < v.length * 0.5 + 2.8 && side < v.width * 0.6) {
            blocked = true;
          }
        }

        const spd = blocked ? 0 : cruise;
        if (v.laneAxisX) {
          v.x += v.laneDir * spd * dt;
          v.velX = v.laneDir * spd;
          v.velZ = 0;
          if (Math.abs(v.x) > 154) v.laneDir *= -1;
          v.yaw = v.laneDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          v.z += v.laneDir * spd * dt;
          v.velX = 0;
          v.velZ = v.laneDir * spd;
          if (Math.abs(v.z) > 154) v.laneDir *= -1;
          v.yaw = v.laneDir > 0 ? 0 : Math.PI;
        }
        v.speed = spd;
        v.wheels.forEach((w) => (w.rotation.x += spd * dt * 2.3));
      }
      if (v.sirenRed && v.sirenBlue && v.sirenGlow) {
        const rm = v.sirenRed.material as THREE.MeshStandardMaterial;
        const bm = v.sirenBlue.material as THREE.MeshStandardMaterial;
        const gm = v.sirenGlow.material as THREE.MeshBasicMaterial;
        if (v.sirenOn) {
          rm.emissiveIntensity = flashRed ? 2.8 : 0.25;
          bm.emissiveIntensity = flashRed ? 0.25 : 2.8;
          gm.color.setHex(flashRed ? 0xef4444 : 0x3b82f6);
          gm.opacity = this.timeOfDay === 'NOITE' ? 0.28 : 0.1;
        } else {
          rm.emissiveIntensity = 0.2;
          bm.emissiveIntensity = 0.2;
          gm.opacity = 0;
        }
      }
    }

    // 3-iteration solid OBB Vehicle × Vehicle + World solver (ZERO cars passing inside each other!)
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < this.vehicles.length; i++) {
        for (let j = i + 1; j < this.vehicles.length; j++) {
          const impact = resolveVehiclePairCollision(this.vehicles[i], this.vehicles[j]);
          if (
            iter === 0 &&
            impact > 2.5 &&
            (this.vehicles[i] === this.activeVehicle || this.vehicles[j] === this.activeVehicle)
          ) {
            this.screenShake = Math.max(this.screenShake, Math.min(0.4, impact * 0.04));
            this.damageFlash = Math.min(1, this.damageFlash + Math.min(0.7, impact * 0.045));
            this.sfx.playImpact(Math.min(1, impact / 15));
          }
        }
        pushVehicleOutOfWorld(this.vehicles[i], this.city.colliders);
      }
    }
    // Immediately sync all vehicle meshes & active player coords AFTER solid separation
    for (const v of this.vehicles) {
      v.mesh.position.set(v.x, this.city.sampleGroundHeight(v.x, v.z), v.z);
      v.mesh.rotation.y = v.yaw;
    }
    if (this.activeVehicle) {
      this.playerX = this.activeVehicle.x;
      this.playerZ = this.activeVehicle.z;
    }

    // Mission waypoint check
    const activeMission = this.missions.getActive();
    if (!this.inMenu && activeMission) {
      const md = Math.hypot(this.playerX - activeMission.targetX, this.playerZ - activeMission.targetZ);
      if (md < 10) {
        if (activeMission.goalType === 'REACH_ZONE') {
          this.missions.advanceGoal('REACH_ZONE', 1);
        } else if (activeMission.goalType === 'STEAL_DELIVER') {
          if (!activeMission.targetVehicleKind || this.activeVehicle?.kind === activeMission.targetVehicleKind) {
            this.missions.advanceGoal('STEAL_DELIVER', 1);
          }
        }
      }
    }

    // Update animated fires & particles
    this.particleEmitAcc += dt;
    let firstFire: FireNode | null = null;
    for (const f of this.fires) {
      if (f.intensity <= 0) {
        f.mesh.visible = false;
        continue;
      }
      if (!firstFire) firstFire = f;
      const sc = 0.3 + (f.intensity / 100) * 0.9;
      f.core.scale.set(sc, sc * (0.9 + Math.sin(this.elapsed * 14 + f.pos.x) * 0.14), sc);
      f.ring.scale.setScalar(0.85 + Math.sin(this.elapsed * 4) * 0.12);
      if (this.particleEmitAcc > 0.08) {
        this.particles.emit(
          f.pos.x + (Math.random() - 0.5) * 2.0,
          2.2 * sc,
          f.pos.z + (Math.random() - 0.5) * 2.0,
          (Math.random() - 0.5) * 1.1,
          2.6 + Math.random() * 1.6,
          (Math.random() - 0.5) * 1.1,
          Math.random() > 0.4 ? 0xf97316 : 0x374151,
          0.95 * sc,
          1.15
        );
      }
    }
    if (this.particleEmitAcc > 0.08) this.particleEmitAcc = 0;

    // Position floating green 3D mission chevron
    const markerX = activeMission ? activeMission.targetX : firstFire ? firstFire.pos.x : 0;
    const markerZ = activeMission ? activeMission.targetZ : firstFire ? firstFire.pos.z : 68;
    this.objectiveMarker.position.set(markerX, 7.6 + Math.sin(this.elapsed * 4) * 0.65, markerZ);
    this.objectiveMarker.rotation.y += dt * 2.2;

    // Update organic Civil NPCs (solid Vehicle×NPC knockback/ragdoll + flee/hostile reactions!)
    for (const npc of this.npcs) {
      if (npc.attackCd > 0) npc.attackCd -= dt;

      if (npc.char.ragdollTimer > 0) {
        npc.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.x + npc.char.ragdollVelX * dt));
        npc.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.z + npc.char.ragdollVelZ * dt));
        npc.char.ragdollVelX *= Math.max(0, 1 - 4.2 * dt);
        npc.char.ragdollVelZ *= Math.max(0, 1 - 4.2 * dt);
        npc.char.updateAnimation(dt, 'HIT_RAGDOLL', 0);
        npc.char.root.position.set(npc.x, 0.16, npc.z);
        npc.char.root.rotation.y = npc.yaw;
        continue;
      }

      // Check solid rotated-OBB Vehicle × NPC collision (knockback + ragdoll!)
      let knocked = false;
      for (const v of this.vehicles) {
        const pushed = pushPointOutOfVehicleOBB(npc.x, npc.z, 0.45, v);
        if (pushed.hit) {
          const spd = Math.hypot(v.velX, v.velZ);
          npc.x = pushed.x;
          npc.z = pushed.z;
          if (spd > 2.2) {
            npc.char.triggerHitRagdoll(pushed.nx, pushed.nz, Math.min(12, spd * 1.1));
            npc.mood = 'FLEE';
            knocked = true;
            if (v === this.activeVehicle) {
              this.screenShake = Math.max(this.screenShake, 0.2);
              this.sfx.playImpact(0.6);
              this.missions.advanceGoal('STOP_SUSPECTS', 1);
            }
          }
        }
      }
      if (knocked) continue;

      // Solid symmetric Character × NPC push-out (neither passes through the other!)
      if (!this.activeVehicle) {
        const dx = npc.x - this.playerX;
        const dz = npc.z - this.playerZ;
        const d = Math.hypot(dx, dz);
        if (d < 0.94 && d > 0.001) {
          const push = (0.94 - d) * 0.5;
          npc.x += (dx / d) * push;
          npc.z += (dz / d) * push;
          this.playerX -= (dx / d) * push;
          this.playerZ -= (dz / d) * push;
        }
      }

      // NPC Mood & AI (Hostile retaliates / Flee runs away / Calm walks sidewalk)
      if (npc.mood === 'HOSTILE' && !this.activeVehicle) {
        const dx = this.playerX - npc.x;
        const dz = this.playerZ - npc.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d > 1.8 && d < 22) {
          npc.x += (dx / d) * 5.2 * dt;
          npc.z += (dz / d) * 5.2 * dt;
          npc.yaw = Math.atan2(dx, dz);
          npc.char.updateAnimation(dt, 'RUN', 5.2);
        } else if (d <= 1.8 && npc.attackCd <= 0) {
          npc.attackCd = 1.4;
          npc.char.triggerAttack();
          this.playerHp = Math.max(10, this.playerHp - 8);
          this.damageFlash = Math.min(1, this.damageFlash + 0.55);
          this.screenShake = Math.max(this.screenShake, 0.14);
          this.sfx.playPunch();
        } else if (d >= 22) {
          npc.mood = 'CALM';
        }
      } else if (
        npc.mood === 'FLEE' ||
        (this.activeVehicle?.sirenOn && Math.hypot(npc.x - this.playerX, npc.z - this.playerZ) < 16) ||
        (firstFire && Math.hypot(npc.x - firstFire.pos.x, npc.z - firstFire.pos.z) < 13)
      ) {
        const tx = firstFire && Math.hypot(npc.x - firstFire.pos.x, npc.z - firstFire.pos.z) < 13 ? firstFire.pos.x : this.playerX;
        const tz = firstFire && Math.hypot(npc.x - firstFire.pos.x, npc.z - firstFire.pos.z) < 13 ? firstFire.pos.z : this.playerZ;
        const dx = npc.x - tx || 0.2;
        const dz = npc.z - tz || 0.2;
        const d = Math.hypot(dx, dz) || 1;
        npc.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.x + (dx / d) * 6.8 * dt));
        npc.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.z + (dz / d) * 6.8 * dt));
        npc.yaw = Math.atan2(dx, dz);
        npc.char.updateAnimation(dt, 'RUN', 6.8);
      } else {
        const spd = 2.0;
        if (npc.axisX) {
          npc.x += npc.dir * spd * dt;
          if (Math.abs(npc.x) > 142) npc.dir *= -1;
          npc.yaw = npc.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          npc.z += npc.dir * spd * dt;
          if (Math.abs(npc.z) > 142) npc.dir *= -1;
          npc.yaw = npc.dir > 0 ? 0 : Math.PI;
        }
        npc.char.updateAnimation(dt, 'WALK', spd);
      }

      // Solid NPC × Building/Pole/Tree/Container push-out!
      const npcRad = 0.46;
      for (const c of this.city.colliders) {
        const cx = Math.max(c.minX, Math.min(npc.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(npc.z, c.maxZ));
        const dx = npc.x - cx;
        const dz = npc.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < npcRad * npcRad) {
          const d = Math.sqrt(dSq) || 0.001;
          npc.x += (dx / d) * (npcRad - d);
          npc.z += (dz / d) * (npcRad - d);
        }
      }
      npc.char.root.position.set(npc.x, this.city.sampleGroundHeight(npc.x, npc.z), npc.z);
      npc.char.root.rotation.y = npc.yaw;
    }

    // Solid pairwise NPC × NPC separation (no pedestrians walking inside each other!)
    for (let i = 0; i < this.npcs.length; i++) {
      for (let j = i + 1; j < this.npcs.length; j++) {
        const a = this.npcs[i];
        const b = this.npcs[j];
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        const minD = 0.92;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) * 0.5;
          a.x += (dx / d) * push;
          a.z += (dz / d) * push;
          b.x -= (dx / d) * push;
          b.z -= (dz / d) * push;
          a.char.root.position.set(a.x, this.city.sampleGroundHeight(a.x, a.z), a.z);
          b.char.root.position.set(b.x, this.city.sampleGroundHeight(b.x, b.z), b.z);
        }
      }
    }
    if (!this.activeVehicle) {
      this.hero.root.position.set(this.playerX, this.city.sampleGroundHeight(this.playerX, this.playerZ), this.playerZ);
    }

    // Step LAN/Online peers & autonomous bots (full avatar animation sync!)
    const peers = this.network.stepBots(dt, firstFire ? { x: firstFire.pos.x, z: firstFire.pos.z } : null);
    this.syncPeerMeshes(peers, dt);

    this.lanSyncAcc += dt;
    if (!this.inMenu && this.lanSyncAcc >= 0.12) {
      this.lanSyncAcc = 0;
      this.network.sendLocalState({
        operatorClass: this.operatorClass,
        x: this.playerX,
        y: hy,
        z: this.playerZ,
        yaw: this.playerYaw,
        speed: this.playerSpeed,
        animState: this.animState,
        inVehicle: this.activeVehicle !== null,
        vehicleKind: this.activeVehicle?.kind ?? null,
        vehicleId: this.activeVehicle?.id ?? null,
        sirenOn: this.activeVehicle?.sirenOn ?? false,
        hp: this.playerHp,
      });
    }

    // Update continuous real-time Web Audio engine (RPM, siren, drift, rain, water jet)
    const banner = this.missions.getBanner();
    if (banner && banner !== this.lastBannerText && banner.includes('CONCLUÍDA')) {
      this.sfx.playMissionComplete();
    }
    this.lastBannerText = banner;

    this.sfx.updateContinuous(
      dt,
      !this.inMenu && this.activeVehicle !== null,
      Math.abs(this.playerSpeed) / 28,
      this.lastIsDrifting,
      !this.inMenu && Boolean(this.activeVehicle?.sirenOn),
      !this.inMenu && this.rainLines.visible,
      canSpray,
      !this.inMenu && this.input.actionHeld && this.operatorClass === 'CORREDOR' && this.activeVehicle !== null
    );

    this.particles.update(dt);
  }

  private syncPeerMeshes(peers: LanPeerState[], dt: number) {
    const aliveIds = new Set<string>();
    for (const p of peers) {
      aliveIds.add(p.id);
      let mesh = this.peerMeshes.get(p.id);
      if (!mesh) {
        mesh = createArticulatedCharacter(p.operatorClass);
        this.scene.add(mesh.root);
        this.peerMeshes.set(p.id, mesh);
      }
      if (mesh.operatorClass !== p.operatorClass) {
        mesh.setClassVisual(p.operatorClass);
      }
      const prevX = mesh.root.position.x;
      const prevZ = mesh.root.position.z;
      const nx = prevX + (p.x - prevX) * Math.min(1, dt * 8);
      const nz = prevZ + (p.z - prevZ) * Math.min(1, dt * 8);
      mesh.root.position.set(nx, this.city.sampleGroundHeight(nx, nz), nz);
      mesh.root.rotation.y = p.yaw;
      mesh.updateAnimation(dt, p.animState, p.speed);
    }
    for (const [id, mesh] of this.peerMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh.root);
        this.peerMeshes.delete(id);
      }
    }
  }

  private updateCamera(dt: number) {
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;

    if (this.inMenu) {
      const targetVeh = this.getClassVehicle();
      const fx = targetVeh ? targetVeh.x + 1.15 : this.playerX;
      const fz = targetVeh ? targetVeh.z + 0.9 : this.playerZ;
      const angle = Math.sin(this.elapsed * 0.28) * 0.55 + 0.38;
      const dist = 6.9;
      this.camTargetPos.set(
        fx + Math.sin(angle) * dist,
        2.75 + Math.sin(this.elapsed * 0.5) * 0.2,
        fz + Math.cos(angle) * dist
      );
      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 4));
      this.camLookPos.set(fx - 0.8, 1.35, fz);
      this.camera.lookAt(this.camLookPos);
      this.camera.fov += (54 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      return;
    }

    const groundY = this.city.sampleGroundHeight(this.playerX, this.playerZ);

    // 1) COCKPIT / FIRST PERSON (Real 3D interior dashboard + rotating steering wheel + hands!)
    if (this.cameraMode === 'COCKPIT') {
      if (this.activeVehicle) {
        const v = this.activeVehicle;
        this.tmpEyeWorld.copy(v.driverEyeLocal);
        v.bodyGroup.localToWorld(this.tmpEyeWorld);
        this.camera.position.copy(this.tmpEyeWorld);
        if (this.elapsed - this.lastManualCamAt > 2.2) {
          this.cameraYawOffset *= Math.max(0, 1 - dt * 2.5);
          this.cameraManualActive = false;
        }
        const lookYaw = v.yaw + this.cameraYawOffset;
        this.smoothCamYaw = lookYaw;
        const lookDist = 14;
        this.camLookPos.set(
          this.tmpEyeWorld.x + Math.sin(lookYaw) * Math.cos(this.cameraPitchOffset) * lookDist,
          this.tmpEyeWorld.y - Math.sin(this.cameraPitchOffset) * lookDist * 0.6,
          this.tmpEyeWorld.z + Math.cos(lookYaw) * Math.cos(this.cameraPitchOffset) * lookDist
        );
        this.camera.lookAt(this.camLookPos);
        this.camera.fov = 70;
        this.camera.updateProjectionMatrix();
        return;
      }
      // On-foot 1st person eye level (~1.66m)
      const eyeY = groundY + 1.66;
      this.camera.position.set(this.playerX + shakeX * 0.3, eyeY + shakeY * 0.3, this.playerZ);
      const yaw = this.playerYaw + this.cameraYawOffset;
      this.smoothCamYaw = yaw;
      this.camLookPos.set(
        this.playerX + Math.sin(yaw) * 12,
        eyeY - Math.sin(this.cameraPitchOffset) * 8,
        this.playerZ + Math.cos(yaw) * 12
      );
      this.camera.lookAt(this.camLookPos);
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
      return;
    }

    // 2) CINEMATIC SIDE / ORBIT
    if (this.cameraMode === 'CINEMATIC') {
      const a = this.elapsed * 0.35 + this.cameraYawOffset;
      this.smoothCamYaw = a + Math.PI;
      const dist = this.activeVehicle ? 11.5 : 7.5;
      this.camTargetPos.set(
        this.playerX + Math.sin(a) * dist,
        groundY + 3.8 + this.cameraPitchOffset * 4,
        this.playerZ + Math.cos(a) * dist
      );
      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 6));
      this.camLookPos.set(this.playerX, groundY + 1.4, this.playerZ);
      this.camera.lookAt(this.camLookPos);
      return;
    }

    // 3) TPS_CLOSE & TPS_FAR — Auto-follow & auto-orient behind character/vehicle with velocity look-ahead!
    const inCar = this.activeVehicle !== null;
    const isFar = this.cameraMode === 'TPS_FAR';
    const manualIdle = this.elapsed - this.lastManualCamAt;
    if (manualIdle > 1.8) {
      this.cameraManualActive = false;
      const returnSpeed = inCar ? 2.6 : 2.1;
      this.cameraYawOffset *= Math.max(0, 1 - dt * returnSpeed);
    }

    // Smooth shortest-angle follow behind playerYaw (or vehicle yaw) when not manually dragging
    const targetYaw = this.playerYaw + this.cameraYawOffset;
    let yawDiff = targetYaw - this.smoothCamYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const followRate = this.cameraManualActive
      ? 12.0
      : inCar
      ? 6.6
      : this.playerSpeed > 0.25 || Math.abs(this.input.moveX) > 0.1
      ? 7.8
      : 4.4;
    this.smoothCamYaw += yawDiff * Math.min(1, dt * followRate);

    const yaw = this.smoothCamYaw;
    const dist = inCar ? (isFar ? 12.2 : 8.6) : isFar ? 7.6 : 5.0;
    const height = inCar ? (isFar ? 5.2 : 3.7) : isFar ? 3.5 : 2.4;
    const lookAhead = inCar
      ? Math.min(7.5, Math.abs(this.playerSpeed) * 0.24) + 3.2
      : Math.min(2.6, this.playerSpeed * 0.22) + 1.4;

    this.camTargetPos.set(
      this.playerX - Math.sin(yaw) * dist + shakeX,
      groundY + height + this.cameraPitchOffset * 3.8 + shakeY,
      this.playerZ - Math.cos(yaw) * dist
    );
    this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * (inCar ? 8.0 : 9.5)));

    this.camLookPos.set(
      this.playerX + Math.sin(this.playerYaw) * lookAhead,
      groundY + 1.55 - this.cameraPitchOffset * 2.4,
      this.playerZ + Math.cos(this.playerYaw) * lookAhead
    );
    this.camera.lookAt(this.camLookPos);

    const targetFov = inCar ? Math.min(80, 60 + this.playerSpeed * 0.52) : 60;
    if (Math.abs(targetFov - this.camera.fov) > 0.08) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud() {
    const activeM = this.missions.getActive();
    const remain = activeM ? this.missions.getRemainingSec() : 0;
    const mins = Math.floor(remain / 60);
    const secs = Math.floor(remain % 60);
    const timerText = activeM
      ? `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : 'LIVRE';

    const nearVeh = !this.activeVehicle ? this.findNearestVehicle(6.5) : null;
    const activeFires = this.fires.filter((f) => f.intensity > 0);
    const nearFire = activeFires.some((f) => Math.hypot(f.pos.x - this.playerX, f.pos.z - this.playerZ) < 16);

    const blips: MinimapBlip[] = [];
    for (const f of activeFires) {
      blips.push({ x: f.pos.x, z: f.pos.z, color: '#f97316', size: 4.5, kind: 'FIRE' });
    }
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      blips.push({
        x: v.x,
        z: v.z,
        color:
          v.kind === 'FIRE_TRUCK'
            ? '#ef4444'
            : v.kind === 'POLICE_SUV'
            ? '#38bdf8'
            : v.kind === 'CITY_BUS'
            ? '#eab308'
            : '#22c55e',
        size: v.isTrafficAi ? 2.4 : 3.6,
        kind: 'VEHICLE',
      });
    }
    for (const p of this.network.getPeers()) {
      blips.push({
        x: p.x,
        z: p.z,
        color: p.operatorClass === 'BOMBEIRO' ? '#facc15' : p.operatorClass === 'POLICIAL' ? '#60a5fa' : '#34d399',
        size: 3.4,
        kind: 'PEER',
      });
    }
    if (activeM) {
      blips.push({ x: activeM.targetX, z: activeM.targetZ, color: '#4ade80', size: 5.5, kind: 'OBJECTIVE' });
    } else if (activeFires[0]) {
      blips.push({ x: activeFires[0].pos.x, z: activeFires[0].pos.z, color: '#4ade80', size: 5.2, kind: 'OBJECTIVE' });
    }

    const activeObjective = activeM
      ? activeM.briefing
      : this.operatorClass === 'BOMBEIRO'
      ? activeFires.length > 0
        ? `Apague os ${activeFires.length} focos no Porto`
        : 'Incêndios controlados!'
      : this.operatorClass === 'POLICIAL'
      ? 'Ative a sirene e contenha suspeitos'
      : 'Roube veículos ou faça drift pela cidade';

    const speedKmh = Math.round(this.playerSpeed * 3.6);
    this.onHud({
      inMenu: this.inMenu,
      isPaused: this.isPaused,
      fps: this.fpsValue,
      timerText,
      policeScore: Math.round(this.policeScore),
      fireScore: Math.round(this.fireScore),
      syndicateScore: Math.round(this.syndicateScore),
      pingMs: this.network.getPingMs(),
      networkMode: this.network.mode,
      networkStatus: this.network.getStatus(),
      networkMessage: this.network.getStatusMessage(),
      roomLabel: this.network.roomCode,
      isHost: this.network.isHost,
      playersOnline: 1 + this.network.getPeers().length,
      radioChannel: this.network.radioChannel,
      pttActive: this.pttActive,
      gpsLabel: this.settings.gpsEnabled
        ? `${this.city.districtNameAt(this.playerX, this.playerZ)} • ${this.gpsLabel}`
        : 'GPS OFF',
      bodycamOn: this.bodycamOn,
      cameraMode: this.cameraMode,
      cameraManualActive: this.cameraManualActive,
      timeOfDay: this.timeOfDay,
      operatorClass: this.operatorClass,
      inVehicle: this.activeVehicle !== null,
      activeVehicleLabel: this.activeVehicle ? this.activeVehicle.label : null,
      activeVehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      nearVehicleLabel: nearVeh ? nearVeh.label : null,
      nearFire,
      speedKmh,
      rpmRatio: Math.min(1, (speedKmh % 48) / 48 + speedKmh / 180),
      nitroOrWater: Math.round(this.nitroOrWater),
      integrity: Math.round(this.playerIntegrity),
      hp: Math.round(this.playerHp),
      damageFlash: this.damageFlash,
      sirenOn: this.activeVehicle?.sirenOn ?? false,
      isDrifting: this.lastIsDrifting,
      animState: this.animState,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      cameraYaw: this.smoothCamYaw,
      activeObjective,
      missionLabel: this.missions.getPhaseLabel(),
      missionProgressText: this.missions.getProgressText(),
      missionRewardCredits: activeM?.rewardCredits ?? 0,
      missionBanner: this.missions.getBanner(),
      credits: this.missions.getCredits(),
      blips,
      firesActive: activeFires.length,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.network.disconnect();
    this.music.dispose();
    this.sfx.dispose();
    this.sensors.dispose();
    this.textures.dispose();
    if (this.currentEnvRT) this.currentEnvRT.dispose();
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
  }
}
