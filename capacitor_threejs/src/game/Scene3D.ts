import * as THREE from 'three';
import { createCityTextureBank, CityTextureBank } from './Textures';
import { buildPortoVelhoCity, CityBuildResult, ROAD_COORDS, WORLD_LIMIT } from './CityBuilder';
import { ArticulatedCharacter, createArticulatedCharacter } from './CharacterRig';
import { createVehicleMesh, ParticlePool, SimVehicle, stepSimcadeVehicle, VehicleKind } from './VehicleSystem';
import { NetworkLAN } from './NetworkLAN';
import { TacticalSensors } from './Sensors';
import {
  CharacterAnimState,
  GameMode,
  GraphicsQuality,
  HudTelemetry,
  LanPeerState,
  MinimapBlip,
  OperatorClass,
  TimeOfDay,
} from './types';

export interface InputState {
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (up/forward positive)
  sprintOrDrift: boolean;
  actionHeld: boolean;
}

interface FireNode {
  pos: THREE.Vector3;
  intensity: number; // 0..100
  mesh: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
}

interface NpcPed {
  char: ArticulatedCharacter;
  x: number;
  z: number;
  yaw: number;
  axisX: boolean;
  dir: number;
  fleeing: boolean;
}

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
  private rainPoints: THREE.Points;
  private network = new NetworkLAN();
  readonly sensors = new TacticalSensors();

  private quality: GraphicsQuality = 'MEDIO';
  private timeOfDay: TimeOfDay = 'NOITE';
  private operatorClass: OperatorClass = 'BOMBEIRO';
  private mode: GameMode = 'PVPVE';
  private inLobby = true;

  private input: InputState = { moveX: 0, moveY: 0, sprintOrDrift: false, actionHeld: false };
  private cameraYawOffset = 0;
  private playerX = -0.85;
  private playerZ = 2.0;
  private playerYaw = 0.35;
  private playerSpeed = 0;
  private playerIntegrity = 100;
  private nitroOrWater = 100;
  private policeScore = 120;
  private fireScore = 90;
  private syndicateScore = 75;
  private matchSeconds = 300;
  private gpsLabel = 'PORTO SUL • LOCAL';
  private pttActive = false;
  private bodycamOn = false;
  private animState: CharacterAnimState = 'IDLE';
  private animLockTimer = 0;
  private screenShake = 0;
  private sirenTimer = 0;
  private actionCooldown = 0;
  private rainEmitAcc = 0;
  private lanSyncAcc = 0;
  private hudEmitAcc = 0;
  private fpsSamples = 0;
  private fpsAcc = 0;
  private fpsValue = 60;
  private elapsed = 0;
  private rafId = 0;
  private lastTs = 0;
  private disposed = false;

  // Reusable Box3 instances (zero GC allocation per frame)
  private boxA = new THREE.Box3();
  private boxB = new THREE.Box3();
  private camTargetPos = new THREE.Vector3();
  private camLookPos = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, onHud: (hud: HudTelemetry) => void) {
    this.canvas = canvas;
    this.onHud = onHud;

    this.renderer = this.createResilientRenderer(canvas);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.3, 200);

    // Strictly 1 HemisphereLight + 1 DirectionalLight for rock-solid mobile 60 FPS
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfef3c7, 1.35);
    this.dirLight.position.set(38, 62, 24);
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 160;
    const sc = 64;
    this.dirLight.shadow.camera.left = -sc;
    this.dirLight.shadow.camera.right = sc;
    this.dirLight.shadow.camera.top = sc;
    this.dirLight.shadow.camera.bottom = -sc;
    this.scene.add(this.dirLight);

    this.textures = createCityTextureBank();
    this.city = buildPortoVelhoCity(this.textures);
    this.scene.add(this.city.group);

    this.particles = new ParticlePool(160);
    this.scene.add(this.particles.group);

    // Hero articulated 3D operator (+ optional GLTF override if /public/models/*.glb exists)
    this.hero = createArticulatedCharacter(this.operatorClass);
    this.hero.tryLoadExternalModel(`/models/${this.operatorClass.toLowerCase()}.glb`);
    this.hero.root.position.set(this.playerX, this.city.sampleGroundHeight(this.playerX, this.playerZ), this.playerZ);
    this.scene.add(this.hero.root);

    this.spawnVehicles();
    this.spawnFires();
    this.spawnNpcs();
    const heli = this.buildHelicopter();
    this.helicopter = heli.group;
    this.heliRotor = heli.rotor;
    this.scene.add(this.helicopter);

    this.objectiveMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.9, 1.9, 6),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9 })
    );
    this.objectiveMarker.rotation.x = Math.PI;
    this.scene.add(this.objectiveMarker);

    this.rainPoints = this.buildRainStreaks();
    this.scene.add(this.rainPoints);

    this.applyQuality(this.quality);
    this.applyTimeOfDay(this.timeOfDay);
    this.handleResize();

    this.sensors.startGeolocation((label) => {
      this.gpsLabel = label;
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
    const reason = lastError instanceof Error ? lastError.message : 'WebGL indisponível neste dispositivo';
    const bridge = (window as unknown as { AndroidBridge?: { onWebGlFallback?: (r: string) => void } }).AndroidBridge;
    bridge?.onWebGlFallback?.(reason);
    throw lastError instanceof Error ? lastError : new Error(reason);
  }

  private spawnVehicles() {
    const heroDefs: { id: string; label: string; kind: VehicleKind; x: number; z: number; yaw: number }[] = [
      { id: 'v-fire', label: 'CAMINHÃO BOMBEIROS', kind: 'FIRE_TRUCK', x: -3.4, z: 0.5, yaw: 0 },
      { id: 'v-police', label: 'VIATURA SUV', kind: 'POLICE_SUV', x: 3.4, z: -2.0, yaw: 0 },
      { id: 'v-runner', label: 'COUPÉ SINDICATO', kind: 'RUNNER_COUPE', x: -3.4, z: -9.5, yaw: 0 },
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
        kind: d.kind,
        ...m,
        x: d.x,
        z: d.z,
        yaw: d.yaw,
        speed: 0,
        velX: 0,
        velZ: 0,
        pitch: 0,
        roll: 0,
        integrity: 100,
        sirenOn: d.kind === 'POLICE_SUV',
        isTrafficAi: false,
        laneAxisX: false,
        laneDir: 1,
      });
    }

    // Autonomous civil traffic vehicles cruising avenues
    const civilColors = [0xe2e8f0, 0x3b82f6, 0xf59e0b, 0x64748b, 0x10b981, 0xef4444];
    for (let i = 0; i < 8; i++) {
      const kind: VehicleKind = i % 3 === 0 ? 'CIVIL_VAN' : 'CIVIL_SEDAN';
      const laneAxisX = i % 2 === 0;
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const laneDir = i % 4 < 2 ? 1 : -1;
      const offset = laneDir * 3.4;
      const startPos = -64 + (i * 18) % 120;
      const x = laneAxisX ? startPos : road + offset;
      const z = laneAxisX ? road - offset : startPos;
      const yaw = laneAxisX ? (laneDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : laneDir > 0 ? 0 : Math.PI;
      const m = createVehicleMesh(kind, this.textures, civilColors[i % civilColors.length]);
      m.mesh.position.set(x, this.city.sampleGroundHeight(x, z), z);
      m.mesh.rotation.y = yaw;
      this.scene.add(m.mesh);
      this.vehicles.push({
        id: `civ-${i}`,
        label: kind === 'CIVIL_VAN' ? 'VAN CIVIL' : 'SEDÃ CIVIL',
        kind,
        ...m,
        x,
        z,
        yaw,
        speed: 9,
        velX: 0,
        velZ: 0,
        pitch: 0,
        roll: 0,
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
        new THREE.ConeGeometry(1.8, 3.8, 10),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.82 })
      );
      core.position.y = 1.9;
      group.add(core);

      const inner = new THREE.Mesh(
        new THREE.ConeGeometry(1.0, 2.5, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
      );
      inner.position.y = 1.3;
      group.add(inner);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.0, 2.6, 20),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      this.scene.add(group);
      this.fires.push({ pos: pos.clone(), intensity: 100, mesh: group, core, ring });
    }
  }

  private spawnNpcs() {
    const jacketPalette = [0x9a3412, 0x0f766e, 0x6d28d9, 0xca8a04, 0x475569, 0xbe123c, 0x1d4ed8, 0x4d7c0f, 0x7c2d12, 0x334155];
    for (let i = 0; i < 10; i++) {
      const char = createArticulatedCharacter(undefined, jacketPalette[i % jacketPalette.length]);
      const axisX = i % 2 === 0;
      const side = i % 4 < 2 ? 9.2 : -9.2;
      const along = -52 + (i * 11) % 104;
      const x = axisX ? along : side;
      const z = axisX ? side : along;
      char.root.position.set(x, 0.16, z);
      this.scene.add(char.root);
      this.npcs.push({
        char,
        x,
        z,
        yaw: 0,
        axisX,
        dir: i % 2 === 0 ? 1 : -1,
        fleeing: false,
      });
    }
  }

  private buildHelicopter() {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 4.4), hullMat);
    group.add(hull);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 4.8), hullMat);
    tail.position.set(0, 0.2, -4.1);
    group.add(tail);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.18 })
    );
    canopy.position.set(0, 0.05, 1.8);
    group.add(canopy);
    const rotor = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.1, 0.45),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    rotor.position.y = 1.05;
    group.add(rotor);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(0, 0.5, -6.4);
    group.add(beacon);
    const searchlight = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 22, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false })
    );
    searchlight.position.set(0, -11.5, 2.2);
    group.add(searchlight);
    group.position.set(22, 24, 10);
    return { group, rotor };
  }

  private buildRainStreaks(): THREE.Points {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbddcff,
      size: 0.22,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private handleResize = () => {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  setQuality(quality: GraphicsQuality) {
    this.quality = quality;
    this.applyQuality(quality);
  }

  private applyQuality(q: GraphicsQuality) {
    const dpr = window.devicePixelRatio || 1;
    if (q === 'BAIXO') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.dirLight.castShadow = false;
      this.camera.far = 140;
    } else if (q === 'MEDIO') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.25));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.BasicShadowMap;
      this.dirLight.castShadow = true;
      this.camera.far = 190;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.dirLight.castShadow = true;
      this.camera.far = 240;
    }
    this.camera.updateProjectionMatrix();
  }

  setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    this.applyTimeOfDay(tod);
  }

  private applyTimeOfDay(tod: TimeOfDay) {
    if (tod === 'NOITE') {
      this.scene.background = new THREE.Color(0x0f1b2e);
      this.scene.fog = new THREE.FogExp2(0x0f1b2e, 0.0105);
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 1.05;
      this.dirLight.color.setHex(0xbfdbfe);
      this.dirLight.intensity = 1.15;
      this.rainPoints.visible = true;
      this.city.streetLampMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.2;
      });
    } else {
      this.scene.background = new THREE.Color(0x7cc0ee);
      this.scene.fog = new THREE.FogExp2(0x9bd0f4, 0.0052);
      this.hemiLight.color.setHex(0xf8fafc);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 1.1;
      this.dirLight.color.setHex(0xfffbeb);
      this.dirLight.intensity = 1.9;
      this.rainPoints.visible = false;
      this.city.streetLampMeshes.forEach((m) => {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
      });
    }
  }

  setOperatorClass(opClass: OperatorClass) {
    this.operatorClass = opClass;
    this.hero.setClassVisual(opClass);
    this.hero.tryLoadExternalModel(`/models/${opClass.toLowerCase()}.glb`);
    // Place hero in front of their faction's signature vehicle during lobby preview
    if (this.inLobby) {
      const target = this.getClassVehicle();
      if (target) {
        this.playerX = target.x + 2.55;
        this.playerZ = target.z + 1.5;
        this.playerYaw = 0.35;
      }
    }
  }

  private getClassVehicle(): SimVehicle | undefined {
    const kind = this.operatorClass === 'BOMBEIRO' ? 'FIRE_TRUCK' : this.operatorClass === 'POLICIAL' ? 'POLICE_SUV' : 'RUNNER_COUPE';
    return this.vehicles.find((v) => v.kind === kind);
  }

  startMatch(roomCode: string, mode: GameMode, opClass: OperatorClass, tod: TimeOfDay, quality: GraphicsQuality) {
    this.mode = mode;
    this.setOperatorClass(opClass);
    this.setTimeOfDay(tod);
    this.setQuality(quality);
    this.inLobby = false;
    this.matchSeconds = mode === 'LIVRE' ? 999 : 300;
    this.playerIntegrity = 100;
    this.nitroOrWater = 100;
    this.activeVehicle = null;
    this.hero.root.visible = true;
    const veh = this.getClassVehicle();
    this.playerX = veh ? veh.x + 3.2 : -3.8;
    this.playerZ = veh ? veh.z + 1.6 : 6.0;
    this.playerYaw = Math.PI;
    this.cameraYawOffset = 0;

    // Reset fires
    for (const f of this.fires) {
      f.intensity = 100;
      f.mesh.visible = true;
    }

    this.network.connect(roomCode, () => {});
    this.emitHud();
  }

  returnToLobby() {
    this.inLobby = true;
    this.activeVehicle = null;
    this.hero.root.visible = true;
    this.network.disconnect();
    this.emitHud();
  }

  setInput(partial: Partial<InputState>) {
    this.input = { ...this.input, ...partial };
  }

  adjustCameraYaw(deltaRad: number) {
    this.cameraYawOffset += deltaRad;
  }

  toggleEnterExitVehicle() {
    if (this.inLobby) return;
    if (this.activeVehicle) {
      // Exit beside left door
      const v = this.activeVehicle;
      this.playerX = v.x - Math.cos(v.yaw) * 2.6;
      this.playerZ = v.z + Math.sin(v.yaw) * 2.6;
      this.playerYaw = v.yaw;
      this.activeVehicle = null;
      this.hero.root.visible = true;
      this.animState = 'EXIT_VEHICLE';
      this.animLockTimer = 0.35;
      this.emitHud();
      return;
    }
    const near = this.findNearestVehicle(6.0);
    if (near) {
      this.activeVehicle = near;
      this.hero.root.visible = false;
      this.animState = 'ENTER_VEHICLE';
      this.animLockTimer = 0.25;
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

  triggerActionPulse() {
    if (this.inLobby || this.actionCooldown > 0) return;
    this.actionCooldown = 0.35;
    if (this.operatorClass === 'POLICIAL') {
      // Tactical arrest/barricade pulse boosts police score near syndicate or fires
      this.policeScore += 15;
      const sx = this.activeVehicle ? this.activeVehicle.x : this.playerX;
      const sz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        this.particles.emit(sx, 0.8, sz, Math.cos(a) * 6, 1.5, Math.sin(a) * 6, 0x38bdf8, 0.8, 0.5);
      }
      this.screenShake = Math.max(this.screenShake, 0.14);
    } else if (this.operatorClass === 'CORREDOR') {
      // Smoke screen decoy + syndicate bonus
      this.syndicateScore += 12;
      const sx = this.activeVehicle ? this.activeVehicle.x : this.playerX;
      const sz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
      for (let i = 0; i < 12; i++) {
        this.particles.emit(
          sx + (Math.random() - 0.5) * 2,
          0.6,
          sz + (Math.random() - 0.5) * 2,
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

    this.stepSimulation(dt);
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

    if (!this.inLobby && this.mode !== 'LIVRE' && this.matchSeconds > 0) {
      this.matchSeconds = Math.max(0, this.matchSeconds - dt);
    }

    // Rotate overhead helicopter on wide patrol circle
    const heliAngle = this.elapsed * 0.22;
    this.helicopter.position.set(Math.cos(heliAngle) * 34, 24 + Math.sin(this.elapsed) * 1.2, Math.sin(heliAngle) * 34);
    this.helicopter.rotation.y = -heliAngle;
    this.heliRotor.rotation.y += dt * 26;

    // Rain animation at night
    if (this.rainPoints.visible) {
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const cx = this.activeVehicle ? this.activeVehicle.x : this.playerX;
      const cz = this.activeVehicle ? this.activeVehicle.z : this.playerZ;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 28 * dt;
        if (arr[i + 1] < 0) {
          arr[i] = cx + (Math.random() - 0.5) * 56;
          arr[i + 1] = 20 + Math.random() * 8;
          arr[i + 2] = cz + (Math.random() - 0.5) * 56;
        }
      }
      posAttr.needsUpdate = true;
    }

    // Player movement (on foot vs. in Simcade vehicle)
    let isDrifting = false;
    if (!this.inLobby) {
      if (this.activeVehicle) {
        const v = this.activeVehicle;
        const nitroActive = this.input.actionHeld && this.operatorClass === 'CORREDOR' && this.nitroOrWater > 2;
        if (nitroActive) this.nitroOrWater = Math.max(0, this.nitroOrWater - 28 * dt);
        else this.nitroOrWater = Math.min(100, this.nitroOrWater + 10 * dt);

        const res = stepSimcadeVehicle(
          v,
          dt,
          this.input.moveY,
          -this.input.moveX,
          this.input.sprintOrDrift,
          nitroActive,
          this.timeOfDay === 'NOITE' || this.city.isWetSurface(v.x, v.z),
          this.city.colliders
        );
        isDrifting = res.drifting;
        if (res.crashed) {
          this.screenShake = Math.min(0.45, this.screenShake + 0.25);
          this.playerIntegrity = v.integrity;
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
        if (nitroActive && this.mode !== 'LIVRE') this.syndicateScore += dt * 4;
      } else {
        // On-foot articulated character movement relative to camera angle
        const mag = Math.hypot(this.input.moveX, this.input.moveY);
        const sprinting = this.input.sprintOrDrift && mag > 0.15;
        const speed = mag > 0.08 ? (sprinting ? 9.8 : 5.4) * Math.min(1, mag) : 0;

        if (mag > 0.08) {
          const camFwdX = Math.sin(this.cameraYawOffset);
          const camFwdZ = Math.cos(this.cameraYawOffset);
          const camRightX = -camFwdZ;
          const camRightZ = camFwdX;
          const wx = camFwdX * this.input.moveY + camRightX * this.input.moveX;
          const wz = camFwdZ * this.input.moveY + camRightZ * this.input.moveX;
          const wl = Math.hypot(wx, wz) || 1;
          const nx = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, this.playerX + (wx / wl) * speed * dt));
          const nz = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, this.playerZ + (wz / wl) * speed * dt));
          const hitBuilding = this.city.colliders.some(
            (c) => nx + 0.55 > c.minX && nx - 0.55 < c.maxX && nz + 0.55 > c.minZ && nz - 0.55 < c.maxZ
          );
          if (!hitBuilding) {
            this.playerX = nx;
            this.playerZ = nz;
          }
          const targetYaw = Math.atan2(wx, wz);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * Math.min(1, dt * 11);
        }

        this.playerSpeed = speed;
        if (this.animLockTimer <= 0) {
          this.animState = this.input.actionHeld
            ? 'ACTION'
            : mag > 0.12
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

    // Update hero articulated mesh
    const hy = this.city.sampleGroundHeight(this.playerX, this.playerZ);
    this.hero.root.position.set(this.playerX, hy, this.playerZ);
    this.hero.root.rotation.y = this.playerYaw;
    this.hero.updateAnimation(dt, this.animState, this.playerSpeed);

    // Water jet / firefighting logic (Bombeiro on foot or inside Fire Truck!)
    const canSpray =
      !this.inLobby &&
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
        const d = Math.hypot(f.pos.x - ox, f.pos.z - oz);
        if (d < 15) {
          f.intensity = Math.max(0, f.intensity - 30 * dt);
          this.fireScore += dt * 18;
        }
      }
    }

    // Autonomous civil traffic AI + Siren lightbar strobe + Box3 vehicle collisions
    const flashRed = Math.floor(this.sirenTimer * 9) % 2 === 0;
    for (const v of this.vehicles) {
      if (v.isTrafficAi) {
        const spd = 8.5;
        if (v.laneAxisX) {
          v.x += v.laneDir * spd * dt;
          if (Math.abs(v.x) > 76) v.laneDir *= -1;
          v.yaw = v.laneDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          v.z += v.laneDir * spd * dt;
          if (Math.abs(v.z) > 76) v.laneDir *= -1;
          v.yaw = v.laneDir > 0 ? 0 : Math.PI;
        }
        v.mesh.position.set(v.x, this.city.sampleGroundHeight(v.x, v.z), v.z);
        v.mesh.rotation.y = v.yaw;
        v.wheels.forEach((w) => (w.rotation.x += spd * dt * 2.4));
      }
      if (v.sirenRed && v.sirenBlue && v.sirenGlow) {
        const rm = v.sirenRed.material as THREE.MeshStandardMaterial;
        const bm = v.sirenBlue.material as THREE.MeshStandardMaterial;
        const gm = v.sirenGlow.material as THREE.MeshBasicMaterial;
        if (v.sirenOn) {
          rm.emissiveIntensity = flashRed ? 2.8 : 0.25;
          bm.emissiveIntensity = flashRed ? 0.25 : 2.8;
          gm.color.setHex(flashRed ? 0xef4444 : 0x3b82f6);
          gm.opacity = this.timeOfDay === 'NOITE' ? 0.26 : 0.1;
        } else {
          rm.emissiveIntensity = 0.2;
          bm.emissiveIntensity = 0.2;
          gm.opacity = 0;
        }
      }
    }

    // Real THREE.Box3 vehicle-to-vehicle collision bounce when driving
    if (this.activeVehicle) {
      this.boxA.setFromCenterAndSize(
        new THREE.Vector3(this.activeVehicle.x, 1.0, this.activeVehicle.z),
        new THREE.Vector3(this.activeVehicle.width, 1.6, this.activeVehicle.length * 0.72)
      );
      for (const other of this.vehicles) {
        if (other === this.activeVehicle) continue;
        this.boxB.setFromCenterAndSize(
          new THREE.Vector3(other.x, 1.0, other.z),
          new THREE.Vector3(other.width, 1.6, other.length * 0.72)
        );
        if (this.boxA.intersectsBox(this.boxB)) {
          const dx = this.activeVehicle.x - other.x || 0.5;
          const dz = this.activeVehicle.z - other.z || 0.5;
          const len = Math.hypot(dx, dz) || 1;
          this.activeVehicle.x += (dx / len) * 0.45;
          this.activeVehicle.z += (dz / len) * 0.45;
          this.activeVehicle.velX *= 0.45;
          this.activeVehicle.velZ *= 0.45;
          this.screenShake = Math.max(this.screenShake, 0.22);
        }
      }
    }

    // Update animated fires & rising smoke/ember particles
    this.rainEmitAcc += dt;
    let firstActiveFire: FireNode | null = null;
    for (const f of this.fires) {
      if (f.intensity <= 0) {
        f.mesh.visible = false;
        continue;
      }
      if (!firstActiveFire) firstActiveFire = f;
      const sc = 0.3 + (f.intensity / 100) * 0.9;
      f.core.scale.set(sc, sc * (0.9 + Math.sin(this.elapsed * 14 + f.pos.x) * 0.14), sc);
      f.ring.scale.setScalar(0.85 + Math.sin(this.elapsed * 4) * 0.12);
      if (this.rainEmitAcc > 0.08) {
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
    if (this.rainEmitAcc > 0.08) this.rainEmitAcc = 0;

    // Position floating GTA-style green objective marker above active fire or harbor
    const objPos = firstActiveFire ? firstActiveFire.pos : new THREE.Vector3(0, 0.2, 68);
    this.objectiveMarker.position.set(objPos.x, 7.6 + Math.sin(this.elapsed * 4) * 0.65, objPos.z);
    this.objectiveMarker.rotation.y += dt * 2.2;

    // Update Civil NPC pedestrians (flee fast if siren or fire is close!)
    const sirenNearby = this.vehicles.some((v) => v.sirenOn && !v.isTrafficAi);
    for (const npc of this.npcs) {
      let threatX: number | null = null;
      let threatZ: number | null = null;
      if (sirenNearby && this.activeVehicle?.sirenOn && Math.hypot(npc.x - this.playerX, npc.z - this.playerZ) < 16) {
        threatX = this.playerX;
        threatZ = this.playerZ;
      } else if (firstActiveFire && Math.hypot(npc.x - firstActiveFire.pos.x, npc.z - firstActiveFire.pos.z) < 13) {
        threatX = firstActiveFire.pos.x;
        threatZ = firstActiveFire.pos.z;
      }

      if (threatX !== null && threatZ !== null) {
        npc.fleeing = true;
        const dx = npc.x - threatX || 0.2;
        const dz = npc.z - threatZ || 0.2;
        const d = Math.hypot(dx, dz) || 1;
        npc.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.x + (dx / d) * 6.8 * dt));
        npc.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, npc.z + (dz / d) * 6.8 * dt));
        npc.yaw = Math.atan2(dx, dz);
        npc.char.updateAnimation(dt, 'RUN', 6.8);
      } else {
        npc.fleeing = false;
        const spd = 2.1;
        if (npc.axisX) {
          npc.x += npc.dir * spd * dt;
          if (Math.abs(npc.x) > 58) npc.dir *= -1;
          npc.yaw = npc.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          npc.z += npc.dir * spd * dt;
          if (Math.abs(npc.z) > 58) npc.dir *= -1;
          npc.yaw = npc.dir > 0 ? 0 : Math.PI;
        }
        npc.char.updateAnimation(dt, 'WALK', spd);
      }
      npc.char.root.position.set(npc.x, 0.16, npc.z);
      npc.char.root.rotation.y = npc.yaw;
    }

    // Step LAN peers & autonomous AI bots
    const peers = this.network.stepBots(dt, firstActiveFire ? { x: firstActiveFire.pos.x, z: firstActiveFire.pos.z } : null);
    this.syncPeerMeshes(peers, dt);

    this.lanSyncAcc += dt;
    if (!this.inLobby && this.lanSyncAcc >= 0.15) {
      this.lanSyncAcc = 0;
      this.network.sendLocalState(
        this.operatorClass,
        this.playerX,
        this.playerZ,
        this.playerYaw,
        this.activeVehicle !== null,
        this.activeVehicle?.sirenOn ?? false
      );
    }

    this.particles.update(dt);
    void isDrifting;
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
      const prevX = mesh.root.position.x;
      const prevZ = mesh.root.position.z;
      const nx = prevX + (p.x - prevX) * Math.min(1, dt * 8);
      const nz = prevZ + (p.z - prevZ) * Math.min(1, dt * 8);
      const spd = Math.hypot(nx - prevX, nz - prevZ) / Math.max(0.001, dt);
      mesh.root.position.set(nx, this.city.sampleGroundHeight(nx, nz), nz);
      mesh.root.rotation.y = p.yaw;
      mesh.updateAnimation(dt, spd > 1.2 ? 'RUN' : spd > 0.2 ? 'WALK' : 'IDLE', spd);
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

    if (this.inLobby) {
      const targetVeh = this.getClassVehicle();
      const fx = targetVeh ? targetVeh.x + 1.15 : this.playerX;
      const fz = targetVeh ? targetVeh.z + 0.9 : this.playerZ;
      const angle = Math.sin(this.elapsed * 0.28) * 0.55 + 0.38;
      const dist = 6.9;
      this.camTargetPos.set(fx + Math.sin(angle) * dist, 2.75 + Math.sin(this.elapsed * 0.5) * 0.22, fz + Math.cos(angle) * dist);
      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 4));
      this.camLookPos.set(fx - 0.8, 1.35, fz);
      this.camera.lookAt(this.camLookPos);
      this.camera.fov += (54 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      return;
    }

    const inCar = this.activeVehicle !== null;
    if (inCar && Math.abs(this.playerSpeed) > 3.5) {
      this.cameraYawOffset *= Math.max(0, 1 - dt * 1.4);
    }
    const yaw = inCar ? this.playerYaw + this.cameraYawOffset : this.cameraYawOffset;
    const dist = inCar ? 10.6 : 6.4;
    const height = inCar ? 4.8 : 3.2;

    this.camTargetPos.set(
      this.playerX - Math.sin(yaw) * dist + shakeX,
      this.city.sampleGroundHeight(this.playerX, this.playerZ) + height + shakeY,
      this.playerZ - Math.cos(yaw) * dist
    );
    this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * (inCar ? 7.5 : 9.0)));

    this.camLookPos.set(
      this.playerX + Math.sin(yaw) * (inCar ? 4.5 : 2.0),
      this.city.sampleGroundHeight(this.playerX, this.playerZ) + (inCar ? 1.5 : 1.7),
      this.playerZ + Math.cos(yaw) * (inCar ? 4.5 : 2.0)
    );
    this.camera.lookAt(this.camLookPos);

    // Dynamic FOV kick at high speed / nitro
    const targetFov = inCar ? Math.min(78, 60 + this.playerSpeed * 0.48) : 60;
    if (Math.abs(targetFov - this.camera.fov) > 0.08) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud() {
    const mins = Math.floor(this.matchSeconds / 60);
    const secs = Math.floor(this.matchSeconds % 60);
    const timerText = this.mode === 'LIVRE' ? 'LIVRE' : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const nearVeh = !this.activeVehicle ? this.findNearestVehicle(6.0) : null;
    const activeFires = this.fires.filter((f) => f.intensity > 0);
    const nearFire = activeFires.some((f) => Math.hypot(f.pos.x - this.playerX, f.pos.z - this.playerZ) < 15);

    const blips: MinimapBlip[] = [];
    for (const f of activeFires) {
      blips.push({ x: f.pos.x, z: f.pos.z, color: '#f97316', size: 4.5, kind: 'FIRE' });
    }
    for (const v of this.vehicles) {
      if (v.isTrafficAi || v === this.activeVehicle) continue;
      blips.push({
        x: v.x,
        z: v.z,
        color: v.kind === 'FIRE_TRUCK' ? '#ef4444' : v.kind === 'POLICE_SUV' ? '#38bdf8' : '#22c55e',
        size: 3.8,
        kind: 'VEHICLE',
      });
    }
    for (const p of this.network.getPeers()) {
      blips.push({
        x: p.x,
        z: p.z,
        color: p.operatorClass === 'BOMBEIRO' ? '#facc15' : p.operatorClass === 'POLICIAL' ? '#60a5fa' : '#34d399',
        size: 3.2,
        kind: 'PEER',
      });
    }
    if (activeFires[0]) {
      blips.push({ x: activeFires[0].pos.x, z: activeFires[0].pos.z, color: '#4ade80', size: 5.5, kind: 'OBJECTIVE' });
    }

    const activeObjective =
      this.operatorClass === 'BOMBEIRO'
        ? activeFires.length > 0
          ? `Apague os ${activeFires.length} focos no Porto`
          : 'Incêndios controlados!'
        : this.operatorClass === 'POLICIAL'
        ? 'Ative a sirene e contenha o Sindicato'
        : 'Use drift e nitro nas avenidas molhadas';

    this.onHud({
      inLobby: this.inLobby,
      fps: this.fpsValue,
      timerText,
      policeScore: Math.round(this.policeScore),
      fireScore: Math.round(this.fireScore),
      syndicateScore: Math.round(this.syndicateScore),
      pingMs: this.network.getPingMs(),
      playersOnline: 1 + this.network.getPeers().length,
      radioChannel: this.operatorClass === 'BOMBEIRO' ? 'CH-01 BMB' : this.operatorClass === 'POLICIAL' ? 'CH-02 POL' : 'CH-03 SIN',
      pttActive: this.pttActive,
      gpsLabel: this.gpsLabel,
      bodycamOn: this.bodycamOn,
      inVehicle: this.activeVehicle !== null,
      nearVehicleLabel: nearVeh ? nearVeh.label : null,
      nearFire,
      speedKmh: Math.round(this.playerSpeed * 3.6),
      nitroOrWater: Math.round(this.nitroOrWater),
      integrity: Math.round(this.playerIntegrity),
      sirenOn: this.activeVehicle?.sirenOn ?? false,
      isDrifting: false,
      animState: this.animState,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      activeObjective,
      blips,
      firesActive: activeFires.length,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.network.disconnect();
    this.sensors.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}
