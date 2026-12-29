import * as THREE from 'three';
import { CityTextureBank } from './Textures';
import { WorldBoxCollider } from './types';
import { sampleGroundHeight, WORLD_LIMIT } from './CityBuilder';

export type VehicleKind = 'FIRE_TRUCK' | 'POLICE_SUV' | 'RUNNER_COUPE' | 'CIVIL_SEDAN' | 'CIVIL_VAN';

export interface SimVehicle {
  id: string;
  label: string;
  kind: VehicleKind;
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  sirenGlow?: THREE.Mesh;
  nitroFlame?: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  velX: number;
  velZ: number;
  pitch: number;
  roll: number;
  integrity: number;
  sirenOn: boolean;
  isTrafficAi: boolean;
  laneAxisX: boolean;
  laneDir: number;
  width: number;
  length: number;
}

const WHEEL_GEO = new THREE.CylinderGeometry(0.40, 0.40, 0.30, 14);
WHEEL_GEO.rotateZ(Math.PI / 2);
const RIM_GEO = new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10);
RIM_GEO.rotateZ(Math.PI / 2);
const TIRE_MAT = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.92 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.25 });
const GLASS_MAT = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.65 });
const HEADLIGHT_MAT = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 2.0 });
const TAILLIGHT_MAT = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.8 });

export function createVehicleMesh(
  kind: VehicleKind,
  textures: CityTextureBank,
  colorHex = 0x3b82f6
): Pick<SimVehicle, 'mesh' | 'bodyGroup' | 'wheels' | 'sirenRed' | 'sirenBlue' | 'sirenGlow' | 'nitroFlame' | 'width' | 'length'> {
  const mesh = new THREE.Group();
  const bodyGroup = new THREE.Group();
  mesh.add(bodyGroup);

  const w = kind === 'FIRE_TRUCK' ? 2.5 : kind === 'CIVIL_VAN' ? 2.15 : 2.05;
  const h = kind === 'FIRE_TRUCK' ? 2.25 : kind === 'CIVIL_VAN' ? 1.9 : kind === 'RUNNER_COUPE' ? 1.05 : 1.38;
  const len = kind === 'FIRE_TRUCK' ? 6.9 : kind === 'CIVIL_VAN' ? 5.0 : 4.7;

  // Soft AO shadow underneath vehicle
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.2, len * 1.12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  mesh.add(shadow);

  let chassisMat: THREE.MeshStandardMaterial;
  if (kind === 'POLICE_SUV') {
    chassisMat = new THREE.MeshStandardMaterial({ map: textures.policeLivery, roughness: 0.35, metalness: 0.45 });
  } else if (kind === 'FIRE_TRUCK') {
    chassisMat = new THREE.MeshStandardMaterial({ map: textures.fireLivery, roughness: 0.42, metalness: 0.3 });
  } else {
    chassisMat = new THREE.MeshStandardMaterial({
      color: kind === 'RUNNER_COUPE' ? 0x1e242c : colorHex,
      roughness: kind === 'RUNNER_COUPE' ? 0.55 : 0.38,
      metalness: kind === 'RUNNER_COUPE' ? 0.65 : 0.4,
    });
  }

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.58, len), chassisMat);
  chassis.position.y = 0.72;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Cabin
  const cabLen = kind === 'FIRE_TRUCK' ? len * 0.34 : kind === 'CIVIL_VAN' ? len * 0.76 : len * 0.5;
  const cabZ = kind === 'FIRE_TRUCK' ? len * 0.28 : -0.18;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.48, cabLen), GLASS_MAT);
  cab.position.set(0, 0.72 + h * 0.48, cabZ);
  cab.castShadow = true;
  bodyGroup.add(cab);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.84, 0.09, cabLen * 0.9),
    kind === 'POLICE_SUV'
      ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 })
      : chassisMat
  );
  roof.position.set(0, 0.72 + h * 0.74, cabZ);
  bodyGroup.add(roof);

  // Class-specific equipment
  if (kind === 'POLICE_SUV') {
    const pushBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.52, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.8, roughness: 0.3 })
    );
    pushBar.position.set(0, 0.62, len * 0.52);
    bodyGroup.add(pushBar);
  } else if (kind === 'FIRE_TRUCK') {
    const ladder = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.28, len * 0.68),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.75, roughness: 0.35 })
    );
    ladder.position.set(0, h + 0.14, -0.5);
    bodyGroup.add(ladder);
    const cannon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 })
    );
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, h + 0.38, 1.8);
    bodyGroup.add(cannon);
  } else if (kind === 'RUNNER_COUPE') {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.96, 0.10, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.7 })
    );
    wing.position.set(0, 1.25, -len * 0.44);
    bodyGroup.add(wing);
  }

  // Headlights, Taillights & Volumetric Cone Beams (zero extra dynamic light cost!)
  const hlGeo = new THREE.BoxGeometry(0.42, 0.20, 0.10);
  const beamGeo = new THREE.ConeGeometry(1.45, 7.5, 10, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: kind === 'CIVIL_SEDAN' || kind === 'CIVIL_VAN' ? 0.05 : 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sx of [-w * 0.30, w * 0.30]) {
    const hl = new THREE.Mesh(hlGeo, HEADLIGHT_MAT);
    hl.position.set(sx, 0.72, len * 0.505);
    bodyGroup.add(hl);
    const tl = new THREE.Mesh(hlGeo, TAILLIGHT_MAT);
    tl.position.set(sx, 0.74, -len * 0.505);
    bodyGroup.add(tl);
    if (!kind.startsWith('CIVIL_')) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sx, 0.52, len * 0.505 + 3.6);
      beam.rotation.x = 0.08;
      bodyGroup.add(beam);
    }
  }

  // 4 rotating cylindrical wheels with metallic rims
  const wheels: THREE.Mesh[] = [];
  const wPos: [number, number][] = [
    [-w * 0.48, len * 0.32],
    [w * 0.48, len * 0.32],
    [-w * 0.48, -len * 0.32],
    [w * 0.48, -len * 0.32],
  ];
  for (const [wx, wz] of wPos) {
    const wt = new THREE.Mesh(WHEEL_GEO, TIRE_MAT);
    wt.position.set(wx, 0.40, wz);
    const rim = new THREE.Mesh(RIM_GEO, RIM_MAT);
    wt.add(rim);
    mesh.add(wt);
    wheels.push(wt);
  }

  // Flashing Siren Lightbar (Police & Fire)
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;
  let sirenGlow: THREE.Mesh | undefined;
  if (kind === 'POLICE_SUV' || kind === 'FIRE_TRUCK') {
    const barY = 0.72 + h * 0.84;
    sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.22, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.3 })
    );
    sirenRed.position.set(-0.38, barY, cabZ);
    bodyGroup.add(sirenRed);

    sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.22, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.3 })
    );
    sirenBlue.position.set(0.38, barY, cabZ);
    bodyGroup.add(sirenBlue);

    // Lightweight wet asphalt reflection glow plane (zero extra point light cost!)
    sirenGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0, depthWrite: false })
    );
    sirenGlow.rotation.x = -Math.PI / 2;
    sirenGlow.position.y = 0.045;
    mesh.add(sirenGlow);
  }

  // Nitro Exhaust Flame Cone
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.35, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  nitroFlame.rotation.x = -Math.PI / 2;
  nitroFlame.position.set(0, 0.42, -len * 0.56 - 0.5);
  nitroFlame.visible = false;
  bodyGroup.add(nitroFlame);

  return { mesh, bodyGroup, wheels, sirenRed, sirenBlue, sirenGlow, nitroFlame, width: w, length: len };
}

export function stepSimcadeVehicle(
  v: SimVehicle,
  dt: number,
  throttle: number,
  steer: number,
  handbrake: boolean,
  nitro: boolean,
  wetSurface: boolean,
  colliders: WorldBoxCollider[]
): { drifting: boolean; crashed: boolean } {
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = -Math.cos(v.yaw);
  const rightZ = Math.sin(v.yaw);

  let vFwd = v.velX * fwdX + v.velZ * fwdZ;
  let vLat = v.velX * rightX + v.velZ * rightZ;

  const baseGrip = wetSurface ? 5.6 : 9.4;
  const grip = handbrake ? baseGrip * 0.24 : baseGrip;
  const boost = nitro ? 1.48 : 1.0;
  const maxSpd = (v.kind === 'RUNNER_COUPE' ? 36 : v.kind === 'FIRE_TRUCK' ? 23 : 29) * boost;

  let accelSigned = 0;
  if (handbrake) {
    vFwd *= Math.max(0, 1 - 4.2 * dt);
    accelSigned = -14 * Math.sign(vFwd || 1);
  } else if (Math.abs(throttle) > 0.05) {
    const force = (v.kind === 'RUNNER_COUPE' ? 28 : v.kind === 'FIRE_TRUCK' ? 16 : 22) * boost;
    vFwd += throttle * force * dt;
    accelSigned = throttle * force;
  } else {
    vFwd *= Math.max(0, 1 - 1.8 * dt);
  }
  vFwd = Math.max(-13, Math.min(maxSpd, vFwd));

  const speedNorm = Math.min(1, Math.abs(vFwd) / 7.5);
  const dirSign = vFwd >= -0.2 ? 1 : -1;
  v.yaw += steer * 2.35 * dirSign * speedNorm * (handbrake ? 1.35 : 1) * dt;

  const nFwdX = Math.sin(v.yaw);
  const nFwdZ = Math.cos(v.yaw);
  const nRightX = -Math.cos(v.yaw);
  const nRightZ = Math.sin(v.yaw);

  vLat *= Math.max(0, 1 - grip * dt);
  v.velX = nFwdX * vFwd + nRightX * vLat;
  v.velZ = nFwdZ * vFwd + nRightZ * vLat;
  v.speed = vFwd;

  const nx = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.x + v.velX * dt));
  const nz = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.z + v.velZ * dt));

  let crashed = false;
  const pad = 1.9;
  const hits = colliders.some(
    (c) => nx + pad > c.minX && nx - pad < c.maxX && nz + pad > c.minZ && nz - pad < c.maxZ
  );
  if (hits) {
    const mag = Math.hypot(v.velX, v.velZ);
    v.velX *= -0.35;
    v.velZ *= -0.35;
    v.speed *= -0.35;
    v.integrity = Math.max(10, v.integrity - Math.min(12, mag * 0.4));
    crashed = mag > 5;
  } else {
    v.x = nx;
    v.z = nz;
  }

  // Weight transfer pitch & anti-roll bar body lean
  const targetPitch = Math.max(-0.08, Math.min(0.08, -accelSigned * 0.0028));
  const targetRoll = Math.max(-0.12, Math.min(0.12, (vLat * 0.015 + steer * speedNorm * 0.06)));
  v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 8);
  v.roll += (targetRoll - v.roll) * Math.min(1, dt * 9);

  const groundY = sampleGroundHeight(v.x, v.z);
  v.mesh.position.set(v.x, groundY, v.z);
  v.mesh.rotation.y = v.yaw;
  v.bodyGroup.rotation.x = v.pitch;
  v.bodyGroup.rotation.z = v.roll;

  v.wheels.forEach((wt, i) => {
    wt.rotation.x += vFwd * dt * 2.4;
    if (i < 2) wt.rotation.y = steer * 0.42;
  });
  if (v.nitroFlame) v.nitroFlame.visible = nitro && vFwd > 5;

  const slip = Math.abs(vLat) / (Math.abs(vFwd) + 3);
  return { drifting: (handbrake && Math.abs(vFwd) > 4.5) || slip > 0.25, crashed };
}

/** Lightweight Object-Pooled Particle System (Zero GC pressure at 60 FPS on mobile!) */
export interface PooledParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class ParticlePool {
  readonly group = new THREE.Group();
  private pool: PooledParticle[] = [];
  private cursor = 0;

  constructor(count = 140) {
    const geo = new THREE.SphereGeometry(0.32, 6, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.pool.push({ mesh, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
    }
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, colorHex: number, scale: number, maxLife: number) {
    const p = this.pool[this.cursor % this.pool.length];
    this.cursor++;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale);
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.88;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p.life / p.maxLife) * 0.85;
    }
  }
}
