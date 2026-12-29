import * as THREE from 'three';
import { CityTextureBank } from './Textures';
import { WorldBoxCollider } from './types';

export interface CityBuildResult {
  group: THREE.Group;
  colliders: WorldBoxCollider[];
  streetLampMeshes: THREE.Mesh[];
  firePositions: THREE.Vector3[];
  sampleGroundHeight: (x: number, z: number) => number;
  isWetSurface: (x: number, z: number) => boolean;
}

export const ROAD_COORDS = [-48, 0, 48];
export const WORLD_LIMIT = 86;

export function buildPortoVelhoCity(textures: CityTextureBank): CityBuildResult {
  const group = new THREE.Group();
  const colliders: WorldBoxCollider[] = [];
  const streetLampMeshes: THREE.Mesh[] = [];

  // Base terrain (textured coastal concrete / urban grass strip)
  const baseGeo = new THREE.PlaneGeometry(240, 240);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x24342b,
    roughness: 0.92,
    metalness: 0.05,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.rotation.x = -Math.PI / 2;
  baseMesh.position.y = -0.05;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Port ocean water edge (South harbor bay)
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 62),
    new THREE.MeshStandardMaterial({
      color: 0x0e446b,
      roughness: 0.16,
      metalness: 0.72,
      emissive: 0x062038,
      emissiveIntensity: 0.35,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.18, 118);
  group.add(water);

  // Wide granular asphalt avenues with cracks, manholes & puddles
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltRoad,
    roughness: 0.44,
    metalness: 0.2,
  });
  const roadGeoNS = new THREE.PlaneGeometry(14, 186);
  const roadGeoEW = new THREE.PlaneGeometry(14, 186);
  for (const rc of ROAD_COORDS) {
    const ns = new THREE.Mesh(roadGeoNS, roadMat);
    ns.rotation.x = -Math.PI / 2;
    ns.position.set(rc, 0.01, 0);
    ns.receiveShadow = true;
    group.add(ns);

    const ew = new THREE.Mesh(roadGeoEW, roadMat);
    ew.rotation.x = -Math.PI / 2;
    ew.rotation.z = Math.PI / 2;
    ew.position.set(0, 0.014, rc);
    ew.receiveShadow = true;
    group.add(ew);
  }

  // Zebra crosswalk intersections
  const interGeo = new THREE.PlaneGeometry(14.4, 14.4);
  const interMat = new THREE.MeshStandardMaterial({
    map: textures.intersection,
    roughness: 0.5,
    metalness: 0.16,
  });
  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const m = new THREE.Mesh(interGeo, interMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, 0.024, rz);
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // Raised city blocks (textured sidewalks & curbs)
  const sidewalkGeo = new THREE.BoxGeometry(34, 0.22, 34);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.85,
  });
  const blockCenters = [-24, 24];
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sw.position.set(bx, 0.05, bz);
      sw.receiveShadow = true;
      group.add(sw);
    }
  }

  // Tactical overpass / viaduct ramp along central avenue (z = 16..32)
  const rampSegments = 10;
  const rampMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.72 });
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
  });
  const dz = 16 / rampSegments;
  for (let i = 0; i < rampSegments; i++) {
    const z0 = 16 + i * dz;
    const zMid = z0 + dz * 0.5;
    const h = sampleGroundHeight(0, zMid);
    const hPrev = sampleGroundHeight(0, z0);
    const hNext = sampleGroundHeight(0, z0 + dz);
    const slope = Math.atan2(hPrev - hNext, dz);
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 0.14, dz + 0.12),
      i === 0 || i === rampSegments - 1 ? stripMat : rampMat
    );
    seg.position.set(0, h - 0.05, zMid);
    seg.rotation.x = slope;
    seg.receiveShadow = true;
    group.add(seg);
  }

  // Varied textured buildings with roof parapets, AC units, awnings, baked AO & neon signs
  const facadeMats = [
    new THREE.MeshStandardMaterial({ map: textures.shopFacade, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ map: textures.officeFacade, roughness: 0.52, metalness: 0.28 }),
    new THREE.MeshStandardMaterial({ map: textures.neonTowerFacade, roughness: 0.42, metalness: 0.38 }),
    new THREE.MeshStandardMaterial({ map: textures.industrialFacade, roughness: 0.85 }),
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.4 });
  const aoMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const signGeo = new THREE.BoxGeometry(0.28, 2.0, 5.2);
  const signMatA = new THREE.MeshStandardMaterial({
    map: textures.neonSignPorto,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.8,
  });
  const signMatB = new THREE.MeshStandardMaterial({
    map: textures.neonSign24h,
    emissive: 0xf472b6,
    emissiveIntensity: 0.8,
  });

  const offsets: [number, number][] = [
    [-7.5, -7.5],
    [7.5, -7.5],
    [-7.5, 7.5],
    [7.5, 7.5],
  ];

  let idx = 0;
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      for (const [ox, oz] of offsets) {
        const w = 11.4 + (idx % 3) * 0.7;
        const d = 11.4 + ((idx + 1) % 3) * 0.7;
        const h = idx % 4 === 0 ? 28 : idx % 3 === 0 ? 21 : 14 + (idx % 5) * 2.5;
        const x = bx + ox;
        const z = bz + oz;
        const styleIdx = idx % facadeMats.length;

        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMats[styleIdx]);
        bMesh.position.set(x, h * 0.5 + 0.16, z);
        bMesh.castShadow = true;
        bMesh.receiveShadow = true;
        group.add(bMesh);

        // Roof parapet & AC unit detail
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.6, d + 0.45), roofMat);
        roof.position.set(x, h + 0.44, z);
        group.add(roof);

        const ac = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 1.9), acMat);
        ac.position.set(x + 1.4, h + 1.2, z - 1.2);
        group.add(ac);

        // Baked AO contact skirt
        const ao = new THREE.Mesh(new THREE.PlaneGeometry(w + 2.4, d + 2.4), aoMat);
        ao.rotation.x = -Math.PI / 2;
        ao.position.set(x, 0.175, z);
        group.add(ao);

        if (styleIdx === 0 || styleIdx === 2) {
          const signX = x > 0 ? x - w * 0.5 - 0.18 : x + w * 0.5 + 0.18;
          const sign = new THREE.Mesh(signGeo, idx % 2 === 0 ? signMatA : signMatB);
          sign.position.set(signX, 4.4, z);
          group.add(sign);
        }

        colliders.push({
          minX: x - w * 0.5,
          maxX: x + w * 0.5,
          minZ: z - d * 0.5,
          maxZ: z + d * 0.5,
          kind: 'BUILDING',
        });
        idx++;
      }
    }
  }

  // Port Shipping Containers & Harbor Gantry Crane
  const contGeo = new THREE.BoxGeometry(6.4, 2.7, 2.6);
  const contRedMat = new THREE.MeshStandardMaterial({ map: textures.containerRed, roughness: 0.72 });
  const contBlueMat = new THREE.MeshStandardMaterial({ map: textures.containerBlue, roughness: 0.72 });
  const containers: [number, number, number, boolean][] = [
    [-22, 66, 0, true],
    [-22, 66, 2.7, false],
    [-14, 70, 0, false],
    [16, 68, 0, true],
    [24, 68, 0, false],
    [24, 68, 2.7, true],
  ];
  for (const [cx, cz, cy, isRed] of containers) {
    const cm = new THREE.Mesh(contGeo, isRed ? contRedMat : contBlueMat);
    cm.position.set(cx, 1.35 + cy, cz);
    cm.castShadow = true;
    cm.receiveShadow = true;
    group.add(cm);
    if (cy === 0) {
      colliders.push({ minX: cx - 3.2, maxX: cx + 3.2, minZ: cz - 1.3, maxZ: cz + 1.3, kind: 'CONTAINER' });
    }
  }

  const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5, metalness: 0.42 });
  const legGeo = new THREE.BoxGeometry(0.9, 24, 0.9);
  for (const lx of [-34, -26]) {
    const leg = new THREE.Mesh(legGeo, craneMat);
    leg.position.set(lx, 12, 82);
    group.add(leg);
  }
  const boom = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 36), craneMat);
  boom.position.set(-30, 23, 86);
  group.add(boom);

  // Outer skyline backdrop towers
  for (let i = -3; i <= 3; i++) {
    const p = i * 28;
    const h = 24 + (Math.abs(i) % 3) * 11;
    const nTower = new THREE.Mesh(new THREE.BoxGeometry(20, h, 14), facadeMats[(i + 6) % 3]);
    nTower.position.set(p, h * 0.5, -86);
    group.add(nTower);
    const eTower = new THREE.Mesh(new THREE.BoxGeometry(14, h * 0.9, 20), facadeMats[3]);
    eTower.position.set(86, h * 0.45, p);
    group.add(eTower);
    const wTower = new THREE.Mesh(new THREE.BoxGeometry(14, h, 20), facadeMats[1]);
    wTower.position.set(-86, h * 0.5, p);
    group.add(wTower);
  }

  // Streetlights, Traffic Lights, Hydrants, Benches & Organic Layered Trees
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 7.2, 10);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.65, roughness: 0.35 });
  const lampHeadGeo = new THREE.SphereGeometry(0.28, 10, 10);
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.6,
  });
  const glowPoolGeo = new THREE.PlaneGeometry(5.8, 5.8);
  const glowPoolMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.3 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.85 });

  // Organic tree bark trunk + alpha-cutout layered leaf cards
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 5.2, 10);
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 });
  const branchGeo = new THREE.CylinderGeometry(0.06, 0.12, 2.2, 8);
  const leafCardGeo = new THREE.PlaneGeometry(3.8, 3.8);
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.foliage,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });

  const buildOrganicTree = (tx: number, tz: number) => {
    const t = new THREE.Group();
    t.position.set(tx, 0.16, tz);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 2.6;
    trunk.castShadow = true;
    t.add(trunk);

    // 3 diagonal branches + crossed layered leaf planes (zero blocky spheres!)
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.4;
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.position.set(Math.cos(a) * 0.55, 4.4, Math.sin(a) * 0.55);
      br.rotation.z = -Math.cos(a) * 0.6;
      br.rotation.x = Math.sin(a) * 0.6;
      t.add(br);
    }
    for (let l = 0; l < 4; l++) {
      const card = new THREE.Mesh(leafCardGeo, leafMat);
      card.position.set((l % 2 === 0 ? 0.35 : -0.35), 5.3 + l * 0.48, (l < 2 ? 0.25 : -0.25));
      card.rotation.y = (l / 4) * Math.PI;
      card.rotation.x = (l % 2 === 0 ? 0.35 : -0.35);
      card.castShadow = true;
      t.add(card);
    }
    const topCap = new THREE.Mesh(leafCardGeo, leafMat);
    topCap.rotation.x = -Math.PI / 2;
    topCap.position.y = 6.5;
    t.add(topCap);
    group.add(t);
    colliders.push({ minX: tx - 0.38, maxX: tx + 0.38, minZ: tz - 0.38, maxZ: tz + 0.38, kind: 'TREE' });
  };

  for (const rc of ROAD_COORDS) {
    for (let z = -58; z <= 58; z += 24) {
      for (const side of [-8.2, 8.2]) {
        const lx = rc + side;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(lx, 3.6, z);
        group.add(pole);
        const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
        head.position.set(lx + (side < 0 ? 1.1 : -1.1), 7.1, z);
        group.add(head);
        const pool = new THREE.Mesh(glowPoolGeo, glowPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(lx + (side < 0 ? 1.4 : -1.4), 0.04, z);
        group.add(pool);
        streetLampMeshes.push(head);
        colliders.push({ minX: lx - 0.22, maxX: lx + 0.22, minZ: z - 0.22, maxZ: z + 0.22, kind: 'POLE' });
      }
      if (Math.abs(z) % 48 !== 0) {
        buildOrganicTree(rc - 9.8, z + 8);
        // Street hydrant & bench along central avenue sidewalks
        if (rc === 0) {
          const hyd = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.72, 10), hydrantMat);
          hyd.position.set(8.6, 0.52, z + 6);
          group.add(hyd);
          const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 1.8), benchMat);
          bench.position.set(9.8, 0.38, z + 11);
          group.add(bench);
        }
      }
    }
  }

  // Harbor coastal trees along south promenade
  for (let x = -40; x <= 40; x += 20) {
    if (Math.abs(x) > 8) buildOrganicTree(x, 76);
  }

  const firePositions = [
    new THREE.Vector3(-10.5, 0.2, 32),
    new THREE.Vector3(11.0, 0.2, 44),
    new THREE.Vector3(-18, 0.2, 62),
  ];

  return {
    group,
    colliders,
    streetLampMeshes,
    firePositions,
    sampleGroundHeight,
    isWetSurface: (x: number, z: number) =>
      z > 82 || firePositions.some((f) => Math.hypot(f.x - x, f.z - z) < 10),
  };
}

export function sampleGroundHeight(x: number, z: number): number {
  if (Math.abs(x) < 6.8 && z >= 16 && z <= 32) {
    const t = (z - 16) / 16;
    return Math.sin(t * Math.PI) * 0.72;
  }
  const onRoadX = ROAD_COORDS.some((rc) => Math.abs(x - rc) < 7.0);
  const onRoadZ = ROAD_COORDS.some((rc) => Math.abs(z - rc) < 7.0);
  return onRoadX || onRoadZ ? 0.0 : 0.16;
}
