import * as THREE from 'three';
import { CityTextureBank } from './Textures';
import { VehicleKind, WorldBoxCollider } from './types';
import { sampleGroundHeight, WORLD_LIMIT } from './CityBuilder';

export interface SimVehicle {
  id: string;
  label: string;
  kind: VehicleKind;
  mass: number;
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  exteriorMesh: THREE.Object3D;
  hoodMesh: THREE.Mesh;
  driverFigure: THREE.Group;
  interiorGroup: THREE.Group;
  steeringWheel: THREE.Group;
  driverHands: THREE.Group;
  wheels: THREE.Object3D[];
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
  steerAngle: number;
  pitch: number;
  roll: number;
  suspensionOffset: number;
  integrity: number;
  sirenOn: boolean;
  isTrafficAi: boolean;
  laneAxisX: boolean;
  laneDir: number;
  width: number;
  length: number;
  driverEyeLocal: THREE.Vector3;
}

const WHEEL_GEO = new THREE.CylinderGeometry(0.41, 0.41, 0.30, 22);
WHEEL_GEO.rotateZ(Math.PI / 2);
const RIM_GEO = new THREE.CylinderGeometry(0.24, 0.24, 0.315, 16);
RIM_GEO.rotateZ(Math.PI / 2);
const DISC_GEO = new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12);
DISC_GEO.rotateZ(Math.PI / 2);
const SPOKE_GEO = new THREE.BoxGeometry(0.325, 0.048, 0.44);
const FENDER_ARCH_GEO = new THREE.TorusGeometry(0.47, 0.068, 8, 16, Math.PI);
FENDER_ARCH_GEO.rotateY(Math.PI / 2);
const EXHAUST_GEO = new THREE.CylinderGeometry(0.052, 0.052, 0.22, 12);
EXHAUST_GEO.rotateX(Math.PI / 2);
const HANDLE_GEO = new THREE.CapsuleGeometry(0.016, 0.12, 4, 6);
HANDLE_GEO.rotateX(Math.PI / 2);

const TIRE_MAT = new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.92, metalness: 0.06 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.88, roughness: 0.18 });
const DISC_MAT = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.82, roughness: 0.38 });
const CHROME_MAT = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x0f2238,
  roughness: 0.05,
  metalness: 0.18,
  clearcoat: 1.0,
  clearcoatRoughness: 0.04,
  transparent: true,
  opacity: 0.44,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const HEADLIGHT_MAT = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 2.0 });
const TAILLIGHT_MAT = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.9 });
const DARK_TRIM_MAT = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.62, metalness: 0.34 });

/** Lower solid beltline hull ONLY — leaves cabin greenhouse genuinely open for 360° real windows! */
function buildLowerHullGeometry(kind: VehicleKind, w: number, len: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hl = len * 0.5;
  let minY = 0.32;
  let maxY = 1.0;

  if (kind === 'CITY_BUS') {
    minY = 0.38;
    maxY = 1.48;
    shape.moveTo(-hl, minY);
    shape.lineTo(hl - 0.16, minY);
    shape.quadraticCurveTo(hl, minY, hl, minY + 0.3);
    shape.lineTo(hl, maxY);
    shape.lineTo(-hl, maxY);
    shape.closePath();
  } else if (kind === 'FIRE_TRUCK') {
    minY = 0.44;
    maxY = 2.15;
    shape.moveTo(-hl, minY);
    shape.lineTo(hl - 0.22, minY);
    shape.lineTo(hl, minY + 0.32);
    shape.lineTo(hl, 1.56);
    shape.lineTo(hl * 0.15, 1.56);
    shape.lineTo(hl * 0.15, maxY);
    shape.lineTo(-hl, maxY);
    shape.closePath();
  } else if (kind === 'CARGO_TRUCK') {
    minY = 0.44;
    maxY = 1.58;
    shape.moveTo(hl * 0.18, minY);
    shape.lineTo(hl - 0.18, minY);
    shape.lineTo(hl, minY + 0.36);
    shape.lineTo(hl, maxY);
    shape.lineTo(hl * 0.18, maxY);
    shape.closePath();
  } else if (kind === 'RUNNER_COUPE') {
    minY = 0.32;
    maxY = 0.90;
    shape.moveTo(-hl, minY);
    shape.lineTo(hl - 0.22, minY);
    shape.quadraticCurveTo(hl + 0.08, 0.48, hl - 0.16, 0.78);
    shape.lineTo(hl * 0.44, maxY);
    shape.lineTo(-hl + 0.22, maxY);
    shape.lineTo(-hl, 0.84);
    shape.closePath();
  } else if (kind === 'POLICE_SUV') {
    minY = 0.42;
    maxY = 1.12;
    shape.moveTo(-hl, minY);
    shape.lineTo(hl - 0.18, minY);
    shape.quadraticCurveTo(hl + 0.05, 0.64, hl - 0.1, 1.00);
    shape.lineTo(hl * 0.44, maxY);
    shape.lineTo(-hl + 0.12, maxY);
    shape.lineTo(-hl, 1.04);
    shape.closePath();
  } else {
    // CIVIL_SEDAN
    minY = 0.36;
    maxY = 0.96;
    shape.moveTo(-hl, minY);
    shape.lineTo(hl - 0.2, minY);
    shape.quadraticCurveTo(hl + 0.05, 0.56, hl - 0.14, 0.88);
    shape.lineTo(hl * 0.42, maxY);
    shape.lineTo(-hl * 0.74, maxY);
    shape.lineTo(-hl, 0.84);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.10,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate((w - 0.12) * 0.5, 0, 0);
  geo.computeVertexNormals();

  // Normalize side UVs cleanly so painted liveries (POLÍCIA, BOMBEIROS, PORTO TRANS) read sharply!
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const nrm = geo.getAttribute('normal');
  const ySpan = Math.max(0.2, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i));
    if (nx > 0.45) {
      const u = (pz + hl) / len;
      const v = (py - minY) / ySpan;
      uv.setXY(i, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)));
    } else {
      uv.setXY(i, (px + w * 0.5) / w * 0.12, (pz + hl) / len * 0.12);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Builds a real 3D open-cabin greenhouse with roof panel, slender pillars & translucent FRONT/SIDE/REAR glass. */
function buildVehicleGreenhouse(
  kind: VehicleKind,
  w: number,
  len: number,
  chassisMat: THREE.Material
): { group: THREE.Group; glassY: number; glassZ: number } {
  const g = new THREE.Group();
  const hl = len * 0.5;
  const hw = w * 0.45;

  const addPillar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, thick = 0.068) => {
    const p0 = new THREE.Vector3(x0, y0, z0);
    const p1 = new THREE.Vector3(x1, y1, z1);
    const dir = p1.clone().sub(p0);
    const dist = dir.length();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, dist, thick * 1.15), DARK_TRIM_MAT);
    mesh.position.copy(p0).add(p1).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.add(mesh);
  };

  if (kind === 'CITY_BUS') {
    const beltY = 1.48;
    const roofY = 2.84;
    const fZ = hl - 0.04;
    const rZ = -hl + 0.08;
    const h = roofY - beltY;
    // Roof shell
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.18, len - 0.12), chassisMat);
    roof.position.set(0, roofY + 0.08, 0);
    roof.castShadow = true;
    g.add(roof);
    // Pillars (front, rear + 4 intermediate side mullions)
    for (const sx of [-hw, hw]) {
      for (const pz of [fZ, fZ - 2.1, 0, -2.1, rZ]) {
        addPillar(sx, beltY, pz, sx * 0.96, roofY, pz, 0.09);
      }
      // Continuous panoramic side glass
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(fZ - rZ - 0.08, h - 0.06), GLASS_MAT);
      sg.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      sg.position.set(sx * 0.98, beltY + h * 0.5, (fZ + rZ) * 0.5);
      g.add(sg);
    }
    // Front & rear full-width glass
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, h - 0.08), GLASS_MAT);
    fg.position.set(0, beltY + h * 0.5, fZ + 0.01);
    g.add(fg);
    const rg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, h - 0.16), GLASS_MAT);
    rg.rotation.y = Math.PI;
    rg.position.set(0, beltY + h * 0.52, rZ - 0.01);
    g.add(rg);
    return { group: g, glassY: beltY + h * 0.5, glassZ: fZ };
  }

  if (kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK') {
    const beltY = 1.56;
    const roofY = kind === 'FIRE_TRUCK' ? 2.52 : 2.46;
    const fBaseZ = hl - 0.03;
    const fTopZ = hl - 0.34;
    const rZ = kind === 'FIRE_TRUCK' ? hl * 0.16 : hl * 0.19;
    const cabLen = fTopZ - rZ;
    const h = roofY - beltY;
    // Cab roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.16, cabLen + 0.18), chassisMat);
    roof.position.set(0, roofY + 0.06, (fTopZ + rZ) * 0.5);
    roof.castShadow = true;
    g.add(roof);
    for (const sx of [-hw, hw]) {
      addPillar(sx, beltY, fBaseZ, sx * 0.95, roofY, fTopZ, 0.085);
      addPillar(sx, beltY, rZ, sx * 0.95, roofY, rZ, 0.095);
      const sideH = h - 0.06;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(cabLen + 0.12, sideH), GLASS_MAT);
      sg.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      sg.position.set(sx * 0.97, beltY + sideH * 0.5, (fTopZ + rZ) * 0.5);
      g.add(sg);
    }
    // Sloped front windshield
    const wsLen = Math.hypot(roofY - beltY, fBaseZ - fTopZ);
    const wsTilt = -Math.atan2(fBaseZ - fTopZ, roofY - beltY);
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, wsLen), GLASS_MAT);
    fg.position.set(0, (beltY + roofY) * 0.5, (fBaseZ + fTopZ) * 0.5 + 0.01);
    fg.rotation.x = wsTilt;
    g.add(fg);
    // Rear cab window
    const rg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.72), GLASS_MAT);
    rg.rotation.y = Math.PI;
    rg.position.set(0, beltY + h * 0.52, rZ - 0.01);
    g.add(rg);
    return { group: g, glassY: beltY + h * 0.5, glassZ: (fBaseZ + fTopZ) * 0.5 };
  }

  // Passenger cars (RUNNER_COUPE, POLICE_SUV, CIVIL_SEDAN) — real 360° open-cabin greenhouse!
  const isSuv = kind === 'POLICE_SUV';
  const isCoupe = kind === 'RUNNER_COUPE';
  const beltY = isSuv ? 1.12 : isCoupe ? 0.90 : 0.96;
  const roofY = isSuv ? 1.84 : isCoupe ? 1.37 : 1.50;
  const fBaseZ = hl * (isSuv ? 0.44 : isCoupe ? 0.42 : 0.41);
  const fTopZ = hl * (isSuv ? 0.16 : isCoupe ? 0.06 : 0.13);
  const rTopZ = -hl * (isSuv ? 0.78 : isCoupe ? 0.46 : 0.44);
  const rBaseZ = -hl * (isSuv ? 0.90 : isCoupe ? 0.74 : 0.72);
  const roofW = w * (isSuv ? 0.86 : 0.80);
  const roofHW = roofW * 0.5;
  const roofLen = fTopZ - rTopZ;
  const h = roofY - beltY;

  // Solid painted roof panel
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.10, roofLen + 0.08), chassisMat);
  roof.position.set(0, roofY + 0.03, (fTopZ + rTopZ) * 0.5);
  roof.castShadow = true;
  g.add(roof);

  // Pillars (A, B, C + rear D for SUV) + subtle dark cabin floor lip
  const bBaseZ = (fBaseZ + rBaseZ) * 0.5 + 0.12;
  const bTopZ = (fTopZ + rTopZ) * 0.5 + 0.10;
  for (const sx of [-1, 1]) {
    addPillar(sx * hw, beltY, fBaseZ, sx * roofHW, roofY, fTopZ, 0.062); // A-pillar
    addPillar(sx * hw, beltY, bBaseZ, sx * roofHW, roofY, bTopZ, 0.058); // B-pillar
    addPillar(sx * hw, beltY, rBaseZ, sx * roofHW, roofY, rTopZ, 0.078); // C/D-pillar

    // Custom trapezoid side window geometry for exact flush fit!
    const sideShape = new THREE.Shape();
    sideShape.moveTo(fBaseZ - 0.03, beltY + 0.02);
    sideShape.lineTo(rBaseZ + 0.03, beltY + 0.02);
    sideShape.lineTo(rTopZ + 0.03, roofY - 0.02);
    sideShape.lineTo(fTopZ - 0.03, roofY - 0.02);
    sideShape.closePath();
    const sGeo = new THREE.ShapeGeometry(sideShape);
    // Align shape +X -> +Z so side windows match vehicle profile precisely
    sGeo.rotateY(-Math.PI / 2);
    const sg = new THREE.Mesh(sGeo, GLASS_MAT);
    sg.position.set(sx * ((hw + roofHW) * 0.5), 0, 0);
    // Slight inward tumblehome tilt matching pillars
    sg.rotation.z = sx * Math.atan2(hw - roofHW, h);
    g.add(sg);
  }

  // Front windshield glass pane
  const fLen = Math.hypot(h, fBaseZ - fTopZ);
  const fTilt = -Math.atan2(fBaseZ - fTopZ, h);
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(roofW * 1.04, fLen), GLASS_MAT);
  fg.position.set(0, (beltY + roofY) * 0.5, (fBaseZ + fTopZ) * 0.5);
  fg.rotation.x = fTilt;
  g.add(fg);

  // Rear window glass pane
  const rLen = Math.hypot(h, rTopZ - rBaseZ);
  const rTilt = Math.atan2(rTopZ - rBaseZ, h);
  const rg = new THREE.Mesh(new THREE.PlaneGeometry(roofW * 1.02, rLen), GLASS_MAT);
  rg.position.set(0, (beltY + roofY) * 0.5, (rTopZ + rBaseZ) * 0.5);
  rg.rotation.y = Math.PI;
  rg.rotation.x = -rTilt;
  g.add(rg);

  return { group: g, glassY: (beltY + roofY) * 0.5, glassZ: (fBaseZ + fTopZ) * 0.5 };
}

function buildInteriorCockpit(
  kind: VehicleKind,
  w: number,
  textures: CityTextureBank,
  dashZ: number,
  seatY: number
) {
  const interiorGroup = new THREE.Group();
  const dashW = w * 0.84;

  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(dashW, 0.34, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 })
  );
  dash.position.set(0, seatY + 0.18, dashZ);
  interiorGroup.add(dash);

  const gaugePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(dashW * 0.92, 0.28),
    new THREE.MeshBasicMaterial({ map: textures.dashboard })
  );
  gaugePanel.position.set(0, seatY + 0.20, dashZ - 0.215);
  gaugePanel.rotation.y = Math.PI;
  interiorGroup.add(gaugePanel);

  const consoleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.32, 0.92),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 })
  );
  consoleMesh.position.set(0, seatY - 0.12, dashZ - 0.58);
  interiorGroup.add(consoleMesh);

  const shifter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.025, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
  );
  shifter.position.set(0, seatY + 0.12, dashZ - 0.44);
  interiorGroup.add(shifter);

  const pillarGeo = new THREE.CylinderGeometry(0.038, 0.044, 0.76, 8);
  for (const sx of [-dashW * 0.48, dashW * 0.48]) {
    const pillar = new THREE.Mesh(pillarGeo, DARK_TRIM_MAT);
    pillar.position.set(sx, seatY + 0.56, dashZ - 0.08);
    pillar.rotation.x = kind === 'CITY_BUS' ? 0.06 : 0.44;
    interiorGroup.add(pillar);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(dashW, 0.07, 0.1), DARK_TRIM_MAT);
  topBar.position.set(0, seatY + 0.86, dashZ - 0.24);
  interiorGroup.add(topBar);

  const rvMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.08, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.08 })
  );
  rvMirror.position.set(0, seatY + 0.76, dashZ - 0.26);
  interiorGroup.add(rvMirror);

  const driverX = 0.36;

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, seatY + 0.22, dashZ - 0.28);
  steeringWheel.rotation.x = -0.35;
  interiorGroup.add(steeringWheel);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 10, 24), DARK_TRIM_MAT);
  steeringWheel.add(rim);
  const spoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.036, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
  );
  steeringWheel.add(spoke);
  const spokeV = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.16, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
  );
  spokeV.position.y = -0.08;
  steeringWheel.add(spokeV);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12), DARK_TRIM_MAT);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);

  const driverHands = new THREE.Group();
  steeringWheel.add(driverHands);
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: kind === 'FIRE_TRUCK' ? 0x1e1d1b : kind === 'POLICE_SUV' ? 0x12263f : 0x27272a,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({ map: textures.skinTone, roughness: 0.68 });
  for (const sx of [-1, 1]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
    hand.position.set(sx * 0.165, 0.04, -0.02);
    driverHands.add(hand);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.30, 5, 10), sleeveMat);
    arm.position.set(sx * 0.22, -0.08, -0.18);
    arm.rotation.x = Math.PI * 0.44;
    arm.rotation.z = sx * 0.18;
    driverHands.add(arm);
  }

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x161d29, roughness: 0.78 });
  const doorH = 0.56;
  const doorLen = 1.65;
  for (const sx of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.09, doorH, doorLen), doorMat);
    door.position.set(sx * (dashW * 0.54), seatY - 0.04, dashZ - 0.92);
    interiorGroup.add(door);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, doorLen), DARK_TRIM_MAT);
    sill.position.set(sx * (dashW * 0.54), seatY + 0.25, dashZ - 0.92);
    interiorGroup.add(sill);
  }

  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.85 });
  for (const sx of [-0.36, 0.36]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.12), seatMat);
    back.position.set(sx, seatY + 0.18, dashZ - 1.15);
    back.rotation.x = -0.14;
    interiorGroup.add(back);
  }

  const driverFigure = new THREE.Group();
  const torsoMat = new THREE.MeshStandardMaterial({
    color: kind === 'FIRE_TRUCK' ? 0x1e1d1b : kind === 'POLICE_SUV' ? 0x12263f : 0x27272a,
    roughness: 0.72,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 5, 10), torsoMat);
  torso.position.set(driverX, seatY + 0.28, dashZ - 0.82);
  driverFigure.add(torso);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 10, 10),
    new THREE.MeshStandardMaterial({ map: textures.skinTone, roughness: 0.68 })
  );
  head.position.set(driverX, seatY + 0.63, dashZ - 0.82);
  driverFigure.add(head);
  const hat = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: kind === 'FIRE_TRUCK' ? 0xfacc15 : kind === 'POLICE_SUV' ? 0x0f172a : 0x10b981,
      roughness: 0.35,
    })
  );
  hat.position.set(driverX, seatY + 0.66, dashZ - 0.82);
  driverFigure.add(hat);

  return {
    interiorGroup,
    steeringWheel,
    driverHands,
    driverFigure,
    driverEyeLocal: new THREE.Vector3(driverX, seatY + 0.54, dashZ - 0.66),
  };
}

export function createVehicleMesh(
  kind: VehicleKind,
  textures: CityTextureBank,
  colorHex = 0x3b82f6
): Omit<
  SimVehicle,
  | 'id'
  | 'label'
  | 'x'
  | 'z'
  | 'yaw'
  | 'speed'
  | 'velX'
  | 'velZ'
  | 'steerAngle'
  | 'pitch'
  | 'roll'
  | 'suspensionOffset'
  | 'integrity'
  | 'sirenOn'
  | 'isTrafficAi'
  | 'laneAxisX'
  | 'laneDir'
> {
  const mesh = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const exteriorGroup = new THREE.Group();
  bodyGroup.add(exteriorGroup);
  mesh.add(bodyGroup);

  const w = kind === 'CITY_BUS' ? 2.55 : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK' ? 2.48 : 2.08;
  const len = kind === 'CITY_BUS' ? 9.4 : kind === 'CARGO_TRUCK' ? 7.8 : kind === 'FIRE_TRUCK' ? 7.2 : 4.75;
  const mass =
    kind === 'CITY_BUS'
      ? 6.5
      : kind === 'FIRE_TRUCK'
      ? 5.2
      : kind === 'CARGO_TRUCK'
      ? 5.8
      : kind === 'POLICE_SUV'
      ? 2.2
      : 1.5;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.24, len * 1.12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.032;
  mesh.add(shadow);

  let chassisMat: THREE.MeshPhysicalMaterial;
  if (kind === 'POLICE_SUV') {
    chassisMat = new THREE.MeshPhysicalMaterial({
      map: textures.policeLivery,
      roughness: 0.24,
      metalness: 0.5,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
  } else if (kind === 'FIRE_TRUCK') {
    chassisMat = new THREE.MeshPhysicalMaterial({
      map: textures.fireLivery,
      roughness: 0.28,
      metalness: 0.36,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
    });
  } else if (kind === 'CITY_BUS') {
    chassisMat = new THREE.MeshPhysicalMaterial({
      map: textures.busLivery,
      roughness: 0.36,
      metalness: 0.28,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    });
  } else if (kind === 'CARGO_TRUCK') {
    chassisMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.38,
      metalness: 0.42,
      clearcoat: 0.5,
    });
  } else {
    chassisMat = new THREE.MeshPhysicalMaterial({
      color: kind === 'RUNNER_COUPE' ? 0x1e242c : colorHex,
      roughness: kind === 'RUNNER_COUPE' ? 0.2 : 0.28,
      metalness: kind === 'RUNNER_COUPE' ? 0.78 : 0.52,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
  }

  // Sculpted 2-tier exterior: lower solid beltline hull + open greenhouse with real 360° glass & pillars!
  const bodyGeo = buildLowerHullGeometry(kind, w, len);
  const bodyMesh = new THREE.Mesh(bodyGeo, chassisMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  exteriorGroup.add(bodyMesh);

  const greenhouse = buildVehicleGreenhouse(kind, w, len, chassisMat);
  exteriorGroup.add(greenhouse.group);
  const glassY = greenhouse.glassY;
  const glassZ = greenhouse.glassZ;

  // Curved front & rear bumpers + chrome front grille slats
  const bumperGeo = new THREE.CapsuleGeometry(0.11, w * 0.88, 4, 10);
  bumperGeo.rotateZ(Math.PI / 2);
  const frontBumper = new THREE.Mesh(bumperGeo, DARK_TRIM_MAT);
  frontBumper.position.set(0, 0.44, len * 0.515);
  exteriorGroup.add(frontBumper);
  const rearBumper = new THREE.Mesh(bumperGeo, DARK_TRIM_MAT);
  rearBumper.position.set(0, 0.46, -len * 0.515);
  exteriorGroup.add(rearBumper);

  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.28, 0.08), DARK_TRIM_MAT);
  grilleFrame.position.set(0, 0.68, len * 0.518);
  exteriorGroup.add(grilleFrame);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.025, 0.09), CHROME_MAT);
    slat.position.set(0, 0.68 + i * 0.075, len * 0.522);
    exteriorGroup.add(slat);
  }

  // Dual chrome exhaust tips at rear
  for (const sx of [-w * 0.28, w * 0.28]) {
    const ex = new THREE.Mesh(EXHAUST_GEO, CHROME_MAT);
    ex.position.set(sx, 0.36, -len * 0.53);
    exteriorGroup.add(ex);
  }

  // Chrome door handles for passenger cars & SUVs
  if (kind !== 'CITY_BUS' && kind !== 'CARGO_TRUCK' && kind !== 'FIRE_TRUCK') {
    const handleY = kind === 'POLICE_SUV' ? 0.96 : kind === 'RUNNER_COUPE' ? 0.78 : 0.84;
    for (const sx of [-1, 1]) {
      const handle = new THREE.Mesh(HANDLE_GEO, CHROME_MAT);
      handle.position.set(sx * (w * 0.51), handleY, 0.05);
      exteriorGroup.add(handle);
    }
  }

  // SUV roof rails
  if (kind === 'POLICE_SUV') {
    for (const sx of [-w * 0.36, w * 0.36]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len * 0.48), CHROME_MAT);
      rail.position.set(sx, 1.94, -0.35);
      exteriorGroup.add(rail);
    }
  }

  // Dedicated painted hood / cowl deck visible outside the windshield inside COCKPIT mode!
  const hoodY =
    kind === 'CITY_BUS'
      ? 1.56
      : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK'
      ? 1.62
      : kind === 'POLICE_SUV'
      ? 1.12
      : 0.92;
  const hoodLen =
    kind === 'CITY_BUS' ? 0.55 : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK' ? 0.95 : len * 0.32;
  const hoodZ =
    kind === 'CITY_BUS' ? len * 0.44 : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK' ? len * 0.43 : len * 0.33;
  const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, hoodLen), chassisMat);
  hoodMesh.position.set(0, hoodY, hoodZ);
  hoodMesh.visible = false;
  bodyGroup.add(hoodMesh);

  // Cargo box behind Cargo Truck cab
  if (kind === 'CARGO_TRUCK') {
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 2.5, len * 0.66),
      new THREE.MeshStandardMaterial({ map: textures.truckLivery, roughness: 0.56, metalness: 0.22 })
    );
    cargo.position.set(0, 1.92, -len * 0.16);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    exteriorGroup.add(cargo);
  }

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.12, 0.10);
  for (const sx of [-w * 0.54, w * 0.54]) {
    const mirror = new THREE.Mesh(mirrorGeo, DARK_TRIM_MAT);
    mirror.position.set(sx, glassY - 0.18, glassZ - 0.22);
    exteriorGroup.add(mirror);
  }

  // License plates front & back
  const plateGeo = new THREE.PlaneGeometry(0.54, 0.18);
  const plateMat = new THREE.MeshBasicMaterial({ map: textures.licensePlate });
  const plateF = new THREE.Mesh(plateGeo, plateMat);
  plateF.position.set(0, 0.48, len * 0.562);
  exteriorGroup.add(plateF);
  const plateB = new THREE.Mesh(plateGeo, plateMat);
  plateB.rotation.y = Math.PI;
  plateB.position.set(0, 0.54, -len * 0.562);
  exteriorGroup.add(plateB);

  // Special equipment per vehicle class
  if (kind === 'POLICE_SUV') {
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 0.22), DARK_TRIM_MAT);
    pushBar.position.set(0, 0.62, len * 0.55);
    exteriorGroup.add(pushBar);
  } else if (kind === 'FIRE_TRUCK') {
    const ladder = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.28, len * 0.62),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.78, roughness: 0.3 })
    );
    ladder.position.set(0, 2.38, -0.8);
    exteriorGroup.add(ladder);
    const cannon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 1.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.65, roughness: 0.28 })
    );
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 2.72, 1.8);
    exteriorGroup.add(cannon);
  } else if (kind === 'RUNNER_COUPE') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.08, 0.42), DARK_TRIM_MAT);
    wing.position.set(0, 1.24, -len * 0.45);
    exteriorGroup.add(wing);
    for (const sx of [-w * 0.36, w * 0.36]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.12), DARK_TRIM_MAT);
      strut.position.set(sx, 1.09, -len * 0.44);
      exteriorGroup.add(strut);
    }
  }

  // Headlights, Taillights & Volumetric Cone Beams
  const hlGeo = new THREE.BoxGeometry(0.42, 0.18, 0.10);
  const beamGeo = new THREE.ConeGeometry(1.45, 8.0, 10, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: kind === 'CIVIL_SEDAN' ? 0.05 : 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sx of [-w * 0.32, w * 0.32]) {
    const hl = new THREE.Mesh(hlGeo, HEADLIGHT_MAT);
    hl.position.set(sx, 0.72, len * 0.522);
    exteriorGroup.add(hl);
    const tl = new THREE.Mesh(hlGeo, TAILLIGHT_MAT);
    tl.position.set(sx, 0.74, -len * 0.518);
    exteriorGroup.add(tl);
    if (kind === 'POLICE_SUV' || kind === 'FIRE_TRUCK' || kind === 'RUNNER_COUPE' || kind === 'CITY_BUS') {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sx, 0.52, len * 0.54 + 3.9);
      beam.rotation.x = 0.07;
      bodyGroup.add(beam);
    }
  }

  // Rotating multi-part wheels (tire + brake disc + alloy rim + 2 crossed spokes = 4-spoke look) + flared fenders
  const wheels: THREE.Object3D[] = [];
  const wPos: [number, number][] =
    kind === 'CITY_BUS' || kind === 'CARGO_TRUCK' || kind === 'FIRE_TRUCK'
      ? [
          [-w * 0.49, len * 0.34],
          [w * 0.49, len * 0.34],
          [-w * 0.49, -len * 0.16],
          [w * 0.49, -len * 0.16],
          [-w * 0.49, -len * 0.34],
          [w * 0.49, -len * 0.34],
        ]
      : [
          [-w * 0.49, len * 0.31],
          [w * 0.49, len * 0.31],
          [-w * 0.49, -len * 0.31],
          [w * 0.49, -len * 0.31],
        ];
  for (const [wx, wz] of wPos) {
    const wt = new THREE.Group();
    wt.position.set(wx, 0.41, wz);
    const tire = new THREE.Mesh(WHEEL_GEO, TIRE_MAT);
    const rim = new THREE.Mesh(RIM_GEO, RIM_MAT);
    const disc = new THREE.Mesh(DISC_GEO, DISC_MAT);
    const spokeA = new THREE.Mesh(SPOKE_GEO, RIM_MAT);
    const spokeB = new THREE.Mesh(SPOKE_GEO, RIM_MAT);
    spokeB.rotation.x = Math.PI / 2;
    wt.add(tire, disc, rim, spokeA, spokeB);
    mesh.add(wt);
    wheels.push(wt);

    const arch = new THREE.Mesh(FENDER_ARCH_GEO, DARK_TRIM_MAT);
    arch.position.set(wx > 0 ? w * 0.49 : -w * 0.49, 0.41, wz);
    exteriorGroup.add(arch);
  }

  // Siren Lightbar (Police SUV & Fire Truck)
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;
  let sirenGlow: THREE.Mesh | undefined;
  if (kind === 'POLICE_SUV' || kind === 'FIRE_TRUCK') {
    const barY = kind === 'FIRE_TRUCK' ? 2.66 : 1.98;
    const barZ = kind === 'FIRE_TRUCK' ? 2.0 : 0.0;
    sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.20, 0.30),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35 })
    );
    sirenRed.position.set(-0.38, barY, barZ);
    exteriorGroup.add(sirenRed);

    sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.20, 0.30),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.35 })
    );
    sirenBlue.position.set(0.38, barY, barZ);
    exteriorGroup.add(sirenBlue);

    sirenGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 7.6),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.0, depthWrite: false })
    );
    sirenGlow.rotation.x = -Math.PI / 2;
    sirenGlow.position.y = 0.045;
    mesh.add(sirenGlow);
  }

  // Nitro Exhaust Flame Cone
  const nitroFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.30, 1.4, 8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
  );
  nitroFlame.rotation.x = -Math.PI / 2;
  nitroFlame.position.set(0, 0.42, -len * 0.56 - 0.5);
  nitroFlame.visible = false;
  bodyGroup.add(nitroFlame);

  const dashZ =
    kind === 'CITY_BUS'
      ? len * 0.42
      : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK'
      ? len * 0.39
      : 0.58;
  const seatY =
    kind === 'CITY_BUS'
      ? 1.52
      : kind === 'FIRE_TRUCK' || kind === 'CARGO_TRUCK'
      ? 1.46
      : kind === 'POLICE_SUV'
      ? 1.05
      : 0.82;
  const cockpit = buildInteriorCockpit(kind, w, textures, dashZ, seatY);
  bodyGroup.add(cockpit.interiorGroup);
  bodyGroup.add(cockpit.driverFigure);

  return {
    kind,
    mesh,
    bodyGroup,
    exteriorMesh: exteriorGroup,
    hoodMesh,
    driverFigure: cockpit.driverFigure,
    interiorGroup: cockpit.interiorGroup,
    steeringWheel: cockpit.steeringWheel,
    driverHands: cockpit.driverHands,
    wheels,
    sirenRed,
    sirenBlue,
    sirenGlow,
    nitroFlame,
    width: w,
    length: len,
    mass,
    driverEyeLocal: cockpit.driverEyeLocal,
  };
}

export function stepSimcadeVehicle(
  v: SimVehicle,
  dt: number,
  throttleInput: number,
  steer: number,
  handbrake: boolean,
  nitro: boolean,
  wetSurface: boolean,
  colliders: WorldBoxCollider[],
  brakeInput = 0
): { drifting: boolean; crashed: boolean; impactSpeed: number } {
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = -Math.cos(v.yaw);
  const rightZ = Math.sin(v.yaw);

  let vFwd = v.velX * fwdX + v.velZ * fwdZ;
  let vLat = v.velX * rightX + v.velZ * rightZ;

  const baseGrip = wetSurface ? 6.2 : 10.6;
  const grip = handbrake ? baseGrip * 0.26 : baseGrip;
  const boost = nitro ? 1.48 : 1.0;
  const maxSpd =
    (v.kind === 'RUNNER_COUPE'
      ? 38
      : v.kind === 'POLICE_SUV'
      ? 31
      : v.kind === 'CITY_BUS'
      ? 20
      : v.kind === 'CARGO_TRUCK'
      ? 22
      : v.kind === 'FIRE_TRUCK'
      ? 24
      : 27) * boost;

  const engineForce = (v.kind === 'RUNNER_COUPE' ? 28 : v.kind === 'POLICE_SUV' ? 22 : v.kind === 'CITY_BUS' ? 14 : 18) * boost;
  let accelSigned = 0;

  if (handbrake) {
    vFwd *= Math.max(0, 1 - 4.8 * dt);
    accelSigned = -14 * Math.sign(vFwd || 1);
  } else if (brakeInput > 0.05) {
    if (vFwd > 0.8) {
      // Progressive hydraulic service braking before engaging reverse!
      const brakeDecel = 34 * brakeInput;
      vFwd = Math.max(0, vFwd - brakeDecel * dt);
      accelSigned = -brakeDecel;
    } else {
      // Smooth calibrated reverse gear
      vFwd -= brakeInput * engineForce * 0.62 * dt;
      accelSigned = -brakeInput * engineForce * 0.62;
    }
  } else if (throttleInput > 0.05) {
    if (vFwd < -0.5) {
      vFwd = Math.min(0, vFwd + 32 * throttleInput * dt);
      accelSigned = 32 * throttleInput;
    } else {
      vFwd += throttleInput * engineForce * dt;
      accelSigned = throttleInput * engineForce;
    }
  } else if (throttleInput < -0.05) {
    // Backwards joystick/keyboard S fallback
    if (vFwd > 0.8) {
      vFwd = Math.max(0, vFwd - 30 * Math.abs(throttleInput) * dt);
      accelSigned = -30 * Math.abs(throttleInput);
    } else {
      vFwd += throttleInput * engineForce * 0.62 * dt;
      accelSigned = throttleInput * engineForce * 0.62;
    }
  } else {
    // Natural rolling & aerodynamic coasting drag
    vFwd *= Math.max(0, 1 - (1.45 + Math.abs(vFwd) * 0.018) * dt);
  }
  vFwd = Math.max(-12, Math.min(maxSpd, vFwd));

  // Calibrated speed-sensitive Ackermann steering + fast self-centering when released
  const absSpd = Math.abs(vFwd);
  const lowSpdAuthority = Math.min(1, absSpd / 5.2);
  const highSpdDamp = 1 / (1 + absSpd * 0.022);
  const dirSign = vFwd >= -0.2 ? 1 : -1;
  const targetSteer = steer * 0.56 * highSpdDamp;
  const steerLerp = Math.abs(steer) > 0.05 ? 9.5 : 13.5;
  v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * steerLerp);

  const yawScale = v.kind === 'CITY_BUS' ? 1.52 : v.kind === 'CARGO_TRUCK' || v.kind === 'FIRE_TRUCK' ? 1.78 : 2.38;
  v.yaw += (v.steerAngle / 0.56) * yawScale * dirSign * lowSpdAuthority * (handbrake ? 1.38 : 1) * dt;

  const nFwdX = Math.sin(v.yaw);
  const nFwdZ = Math.cos(v.yaw);
  const nRightX = -Math.cos(v.yaw);
  const nRightZ = Math.sin(v.yaw);

  vLat *= Math.max(0, 1 - grip * dt);
  v.velX = nFwdX * vFwd + nRightX * vLat;
  v.velZ = nFwdZ * vFwd + nRightZ * vLat;
  v.speed = vFwd;

  let nx = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.x + v.velX * dt));
  let nz = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.z + v.velZ * dt));

  const rad = Math.max(v.width * 0.56, v.length * 0.28);
  let crashed = false;
  let impactSpeed = 0;

  for (const c of colliders) {
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < rad * rad) {
      const dist = Math.sqrt(distSq) || 0.001;
      const push = rad - dist;
      const px = dx / dist;
      const pz = dz / dist;
      nx += px * push;
      nz += pz * push;

      const vn = v.velX * px + v.velZ * pz;
      if (vn < 0) {
        impactSpeed = Math.max(impactSpeed, Math.abs(vn));
        v.velX -= 1.32 * vn * px;
        v.velZ -= 1.32 * vn * pz;
        v.velX *= 0.72;
        v.velZ *= 0.72;
        if (Math.abs(vn) > 4.2) {
          crashed = true;
          v.integrity = Math.max(10, v.integrity - Math.min(12, Math.abs(vn) * 0.4));
        }
      }
    }
  }

  v.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, nx));
  v.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, nz));

  const targetPitch = Math.max(-0.08, Math.min(0.08, -accelSigned * 0.0028));
  const targetRoll = Math.max(-0.12, Math.min(0.12, vLat * 0.014 + steer * lowSpdAuthority * 0.055));
  v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 8);
  v.roll += (targetRoll - v.roll) * Math.min(1, dt * 9);
  const bumpTarget = crashed ? -0.09 : Math.sin(v.x * 0.8 + v.z * 0.8) * Math.min(0.03, Math.abs(vFwd) * 0.0012);
  v.suspensionOffset += (bumpTarget - v.suspensionOffset) * Math.min(1, dt * 12);

  const groundY = sampleGroundHeight(v.x, v.z);
  v.mesh.position.set(v.x, groundY, v.z);
  v.mesh.rotation.y = v.yaw;
  v.bodyGroup.position.y = v.suspensionOffset;
  v.bodyGroup.rotation.x = v.pitch;
  v.bodyGroup.rotation.z = v.roll;

  v.steeringWheel.rotation.z = -v.steerAngle * 2.15;

  v.wheels.forEach((wt, i) => {
    wt.rotation.x += vFwd * dt * 2.35;
    if (i < 2) wt.rotation.y = v.steerAngle;
  });
  if (v.nitroFlame) v.nitroFlame.visible = nitro && vFwd > 4.5;

  const slip = Math.abs(vLat) / (Math.abs(vFwd) + 3);
  return { drifting: (handbrake && Math.abs(vFwd) > 4.2) || slip > 0.25, crashed, impactSpeed };
}

function obbOverlapMTV(
  ax: number,
  az: number,
  ayaw: number,
  aHalfW: number,
  aHalfL: number,
  bx: number,
  bz: number,
  byaw: number,
  bHalfW: number,
  bHalfL: number
): { nx: number; nz: number; overlap: number } | null {
  const aFwdX = Math.sin(ayaw);
  const aFwdZ = Math.cos(ayaw);
  const aRightX = Math.cos(ayaw);
  const aRightZ = -Math.sin(ayaw);

  const bFwdX = Math.sin(byaw);
  const bFwdZ = Math.cos(byaw);
  const bRightX = Math.cos(byaw);
  const bRightZ = -Math.sin(byaw);

  const dx = ax - bx;
  const dz = az - bz;

  const maxR = Math.hypot(aHalfW, aHalfL) + Math.hypot(bHalfW, bHalfL);
  if (dx * dx + dz * dz > maxR * maxR) return null;

  const axes: [number, number][] = [
    [aRightX, aRightZ],
    [aFwdX, aFwdZ],
    [bRightX, bRightZ],
    [bFwdX, bFwdZ],
  ];

  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  for (const [ux, uz] of axes) {
    const ra = Math.abs(aRightX * ux + aRightZ * uz) * aHalfW + Math.abs(aFwdX * ux + aFwdZ * uz) * aHalfL;
    const rb = Math.abs(bRightX * ux + bRightZ * uz) * bHalfW + Math.abs(bFwdX * ux + bFwdZ * uz) * bHalfL;
    const dist = dx * ux + dz * uz;
    const overlap = ra + rb - Math.abs(dist);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const sign = dist >= 0 ? 1 : -1;
      bestNx = ux * sign;
      bestNz = uz * sign;
    }
  }
  return { nx: bestNx, nz: bestNz, overlap: minOverlap };
}

export function resolveVehiclePairCollision(a: SimVehicle, b: SimVehicle): number {
  const mtv = obbOverlapMTV(
    a.x,
    a.z,
    a.yaw,
    a.width * 0.5 + 0.06,
    a.length * 0.5 + 0.06,
    b.x,
    b.z,
    b.yaw,
    b.width * 0.5 + 0.06,
    b.length * 0.5 + 0.06
  );
  if (!mtv) return 0;

  const { nx, nz, overlap } = mtv;
  const totalMass = a.mass + b.mass;
  const aShare = a.isTrafficAi && !b.isTrafficAi ? 0.65 : b.isTrafficAi && !a.isTrafficAi ? 0.35 : b.mass / totalMass;
  const bShare = 1 - aShare;

  a.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, a.x + nx * overlap * aShare));
  a.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, a.z + nz * overlap * aShare));
  b.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, b.x - nx * overlap * bShare));
  b.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, b.z - nz * overlap * bShare));

  const rvx = a.velX - b.velX;
  const rvz = a.velZ - b.velZ;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    const restitution = 0.25;
    const j = -(1 + restitution) * vn;
    a.velX += j * aShare * nx;
    a.velZ += j * aShare * nz;
    b.velX -= j * bShare * nx;
    b.velZ -= j * bShare * nz;

    a.speed = a.velX * Math.sin(a.yaw) + a.velZ * Math.cos(a.yaw);
    b.speed = b.velX * Math.sin(b.yaw) + b.velZ * Math.cos(b.yaw);
    return Math.abs(vn);
  }
  return 0;
}

export function pushPointOutOfVehicleOBB(
  px: number,
  pz: number,
  pRad: number,
  v: SimVehicle
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = Math.cos(v.yaw);
  const rightZ = -Math.sin(v.yaw);

  const relX = px - v.x;
  const relZ = pz - v.z;
  const localX = relX * rightX + relZ * rightZ;
  const localZ = relX * fwdX + relZ * fwdZ;

  const hw = v.width * 0.5 + 0.08;
  const hl = v.length * 0.5 + 0.08;
  const cx = Math.max(-hw, Math.min(hw, localX));
  const cz = Math.max(-hl, Math.min(hl, localZ));

  const dx = localX - cx;
  const dz = localZ - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= pRad * pRad) {
    return { x: px, z: pz, hit: false, nx: 0, nz: 0 };
  }

  let lnx = 0;
  let lnz = 0;
  let push = 0;
  if (dSq > 0.00001) {
    const d = Math.sqrt(dSq);
    lnx = dx / d;
    lnz = dz / d;
    push = pRad - d;
  } else {
    const ox = hw - Math.abs(localX);
    const oz = hl - Math.abs(localZ);
    if (ox < oz) {
      lnx = localX >= 0 ? 1 : -1;
      push = ox + pRad;
    } else {
      lnz = localZ >= 0 ? 1 : -1;
      push = oz + pRad;
    }
  }

  const wnx = lnx * rightX + lnz * fwdX;
  const wnz = lnx * rightZ + lnz * fwdZ;
  return { x: px + wnx * push, z: pz + wnz * push, hit: true, nx: wnx, nz: wnz };
}

export function pushVehicleOutOfWorld(v: SimVehicle, colliders: WorldBoxCollider[]) {
  const rad = Math.max(v.width * 0.52, v.length * 0.28);
  for (const c of colliders) {
    const cx = Math.max(c.minX, Math.min(v.x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(v.z, c.maxZ));
    const dx = v.x - cx;
    const dz = v.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < rad * rad) {
      const d = Math.sqrt(dSq) || 0.001;
      v.x += (dx / d) * (rad - d);
      v.z += (dz / d) * (rad - d);
    }
  }
  v.x = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.x));
  v.z = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, v.z));
}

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

  constructor(count = 160) {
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
