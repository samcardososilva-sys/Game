import * as THREE from 'three';
import { CityTextureBank } from './Textures';
import { WorldBoxCollider } from './types';

export interface CityBuildResult {
  group: THREE.Group;
  colliders: WorldBoxCollider[];
  streetLampMeshes: THREE.Mesh[];
  beaconMeshes: THREE.Mesh[];
  waterMesh: THREE.Mesh;
  cargoShip: THREE.Group;
  firePositions: THREE.Vector3[];
  sampleGroundHeight: (x: number, z: number) => number;
  isWetSurface: (x: number, z: number) => boolean;
  districtNameAt: (x: number, z: number) => string;
}

export const ROAD_COORDS = [-96, -48, 0, 48, 96];
export const WORLD_LIMIT = 140;

/** Ensures trees, poles, hydrants, and benches stay strictly on sidewalks (never inside roads or intersections). */
function isSafeSidewalkSpot(x: number, z: number, clearance = 8.9): boolean {
  for (const rc of ROAD_COORDS) {
    if (Math.abs(x - rc) < clearance) return false;
    if (Math.abs(z - rc) < clearance) return false;
  }
  return true;
}

export function buildPortoVelhoCity(textures: CityTextureBank): CityBuildResult {
  const group = new THREE.Group();
  const colliders: WorldBoxCollider[] = [];
  const streetLampMeshes: THREE.Mesh[] = [];
  const beaconMeshes: THREE.Mesh[] = [];

  // Base coastal terrain
  const baseMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(460, 460),
    new THREE.MeshStandardMaterial({
      color: 0x223026,
      roughness: 0.94,
      metalness: 0.04,
    })
  );
  baseMesh.rotation.x = -Math.PI / 2;
  baseMesh.position.y = -0.08;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Harbor concrete quay / seawall promenade along South waterfront
  const pierMesh = new THREE.Mesh(
    new THREE.BoxGeometry(280, 1.4, 24),
    new THREE.MeshStandardMaterial({
      map: textures.harborPier,
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  pierMesh.position.set(0, -0.52, 114);
  pierMesh.receiveShadow = true;
  group.add(pierMesh);

  // Animated South Harbor Ocean with normal-mapped ripples & specular sky reflections
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0a3c63,
    roughness: 0.14,
    metalness: 0.85,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: 0x04182b,
    emissiveIntensity: 0.35,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(460, 180), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.55, 206);
  group.add(waterMesh);

  // Moored Cargo Ship at the Port Quay (gently rocks in Scene3D loop)
  const cargoShip = buildCargoShip(textures);
  cargoShip.position.set(22, -0.45, 138);
  group.add(cargoShip);

  // Wide PBR granular asphalt avenues with normal map + puddle roughness map!
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltRoad,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.92,
    metalness: 0.24,
  });
  const roadGeoNS = new THREE.PlaneGeometry(14, 224);
  const roadGeoEW = new THREE.PlaneGeometry(14, 224);
  for (const rc of ROAD_COORDS) {
    const ns = new THREE.Mesh(roadGeoNS, roadMat);
    ns.rotation.x = -Math.PI / 2;
    ns.position.set(rc, 0.01, 0);
    ns.receiveShadow = true;
    group.add(ns);

    const ew = new THREE.Mesh(roadGeoEW, roadMat);
    ew.rotation.x = -Math.PI / 2;
    ew.rotation.z = Math.PI / 2;
    ew.position.set(0, 0.016, rc);
    ew.receiveShadow = true;
    group.add(ew);
  }

  // Zebra crosswalk intersections (5x5 = 25 major intersections)
  const interGeo = new THREE.PlaneGeometry(14.4, 14.4);
  const interMat = new THREE.MeshStandardMaterial({
    map: textures.intersection,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.56,
    metalness: 0.2,
  });
  const trafficPostGeo = new THREE.CylinderGeometry(0.1, 0.12, 6.2, 8);
  const trafficArmGeo = new THREE.BoxGeometry(4.6, 0.14, 0.14);
  const trafficHeadGeo = new THREE.BoxGeometry(0.42, 1.15, 0.34);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.32 });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const yellowLightMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const m = new THREE.Mesh(interGeo, interMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, 0.026, rz);
      m.receiveShadow = true;
      group.add(m);

      // Overhead traffic light gantries at inner avenues
      if (Math.abs(rx) <= 48 && Math.abs(rz) <= 48) {
        const gantry = new THREE.Group();
        gantry.position.set(rx + 7.8, 0, rz - 7.8);
        const post = new THREE.Mesh(trafficPostGeo, poleMat);
        post.position.y = 3.1;
        gantry.add(post);
        const arm = new THREE.Mesh(trafficArmGeo, poleMat);
        arm.position.set(-2.2, 5.8, 0);
        gantry.add(arm);
        const head = new THREE.Mesh(trafficHeadGeo, poleMat);
        head.position.set(-3.4, 5.5, 0);
        gantry.add(head);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          (rx + rz) % 96 === 0 ? greenLightMat : redLightMat
        );
        bulb.position.set(-3.4, 5.2, 0.18);
        gantry.add(bulb);
        const amber = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), yellowLightMat);
        amber.position.set(-3.4, 5.5, 0.18);
        gantry.add(amber);
        group.add(gantry);
      }
    }
  }

  // Raised city blocks (16 distinct blocks across 4 districts!)
  const sidewalkGeo = new THREE.BoxGeometry(34, 0.22, 34);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    normalMap: textures.sidewalkNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.84,
  });

  // Shared materials for buildings & details
  const facadeMats = [
    new THREE.MeshStandardMaterial({
      map: textures.shopFacade,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.76,
    }),
    new THREE.MeshStandardMaterial({
      map: textures.officeFacade,
      normalMap: textures.facadeNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.46,
      metalness: 0.34,
    }),
    new THREE.MeshStandardMaterial({
      map: textures.neonTowerFacade,
      roughness: 0.38,
      metalness: 0.46,
    }),
    new THREE.MeshStandardMaterial({
      map: textures.industrialFacade,
      roughness: 0.84,
      metalness: 0.2,
    }),
    new THREE.MeshStandardMaterial({
      map: textures.glassTowerFacade,
      roughness: 0.18,
      metalness: 0.78,
    }),
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const aoMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const signGeo = new THREE.BoxGeometry(0.32, 2.2, 5.8);
  const billboardGeo = new THREE.BoxGeometry(0.4, 4.4, 11.2);
  const signMatA = new THREE.MeshStandardMaterial({
    map: textures.neonSignPorto,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.85,
  });
  const signMatB = new THREE.MeshStandardMaterial({
    map: textures.neonSign24h,
    emissive: 0xf472b6,
    emissiveIntensity: 0.85,
  });
  const billMatA = new THREE.MeshStandardMaterial({
    map: textures.billboardA,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.65,
  });
  const billMatB = new THREE.MeshStandardMaterial({
    map: textures.billboardB,
    emissive: 0xd97706,
    emissiveIntensity: 0.6,
  });
  const contGeo = new THREE.BoxGeometry(6.4, 2.7, 2.6);
  const contRedMat = new THREE.MeshStandardMaterial({ map: textures.containerRed, roughness: 0.72 });
  const contBlueMat = new THREE.MeshStandardMaterial({ map: textures.containerBlue, roughness: 0.72 });
  const contYellowMat = new THREE.MeshStandardMaterial({ map: textures.containerYellow, roughness: 0.72 });

  // Organic layered tree assets
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 5.4, 10);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.92,
  });
  const branchGeo = new THREE.CylinderGeometry(0.06, 0.12, 2.4, 8);
  const leafCardGeo = new THREE.PlaneGeometry(4.1, 4.1);
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.foliage,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.84,
  });

  const buildOrganicTree = (tx: number, tz: number, scale = 1.0) => {
    const t = new THREE.Group();
    t.position.set(tx, 0.16, tz);
    t.scale.setScalar(scale);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 2.7;
    trunk.castShadow = true;
    t.add(trunk);
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.4;
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.position.set(Math.cos(a) * 0.58, 4.5, Math.sin(a) * 0.58);
      br.rotation.z = -Math.cos(a) * 0.6;
      br.rotation.x = Math.sin(a) * 0.6;
      t.add(br);
    }
    for (let l = 0; l < 4; l++) {
      const card = new THREE.Mesh(leafCardGeo, leafMat);
      card.position.set(l % 2 === 0 ? 0.38 : -0.38, 5.4 + l * 0.5, l < 2 ? 0.28 : -0.28);
      card.rotation.y = (l / 4) * Math.PI;
      card.rotation.x = l % 2 === 0 ? 0.32 : -0.32;
      card.castShadow = true;
      t.add(card);
    }
    const topCap = new THREE.Mesh(leafCardGeo, leafMat);
    topCap.rotation.x = -Math.PI / 2;
    topCap.position.y = 6.7;
    t.add(topCap);
    group.add(t);
    colliders.push({
      minX: tx - 0.4 * scale,
      maxX: tx + 0.4 * scale,
      minZ: tz - 0.4 * scale,
      maxZ: tz + 0.4 * scale,
      kind: 'TREE',
    });
  };

  const blockCenters = [-72, -24, 24, 72];
  const offsets: [number, number][] = [
    [-7.6, -7.6],
    [7.6, -7.6],
    [-7.6, 7.6],
    [7.6, 7.6],
  ];

  let idx = 0;
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sw.position.set(bx, 0.05, bz);
      sw.receiveShadow = true;
      group.add(sw);

      // Special Central Fountain Plaza at (-24, -24)
      if (bx === -24 && bz === -24) {
        buildCentralPlaza(group, colliders, bx, bz, textures, buildOrganicTree);
        continue;
      }

      // District flavor
      const isFinancial = bx >= 0 && bz <= 0;
      const isPort = bz >= 48;
      const isCommercial = bx < 0 && bz >= 0 && bz < 48;

      if (isPort && (bx === -24 || bx === 24)) {
        // Container yard blocks right next to harbor
        const yardLayout: [number, number, number, THREE.Material][] = [
          [-9, -6, 0, contRedMat],
          [-9, -6, 2.7, contYellowMat],
          [0, -6, 0, contBlueMat],
          [9, -6, 0, contRedMat],
          [-8, 6, 0, contYellowMat],
          [2, 6, 0, contRedMat],
          [2, 6, 2.7, contBlueMat],
          [9, 6, 0, contBlueMat],
        ];
        for (const [ox, oz, oy, mat] of yardLayout) {
          const cx = bx + ox;
          const cz = bz + oz;
          const cm = new THREE.Mesh(contGeo, mat);
          cm.position.set(cx, 1.51 + oy, cz);
          cm.castShadow = true;
          cm.receiveShadow = true;
          group.add(cm);
          if (oy === 0) {
            colliders.push({
              minX: cx - 3.2,
              maxX: cx + 3.2,
              minZ: cz - 1.3,
              maxZ: cz + 1.3,
              kind: 'CONTAINER',
            });
          }
        }
        continue;
      }

      for (const [ox, oz] of offsets) {
        const w = 11.4 + (idx % 3) * 0.7;
        const d = 11.4 + ((idx + 1) % 3) * 0.7;
        const h = isFinancial
          ? 28 + (idx % 4) * 11
          : isPort
          ? 12 + (idx % 3) * 5
          : isCommercial
          ? 16 + (idx % 4) * 4.5
          : 18 + (idx % 5) * 5;
        const x = bx + ox;
        const z = bz + oz;

        const styleIdx = isFinancial
          ? idx % 2 === 0
            ? 4
            : 1
          : isPort
          ? 3
          : isCommercial
          ? idx % 2 === 0
            ? 0
            : 2
          : idx % 4;

        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMats[styleIdx]);
        bMesh.position.set(x, h * 0.5 + 0.16, z);
        bMesh.castShadow = true;
        bMesh.receiveShadow = true;
        group.add(bMesh);

        // Roof parapet, AC unit, optional water tower & aviation beacon
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.65, d + 0.5), roofMat);
        roof.position.set(x, h + 0.44, z);
        group.add(roof);

        const ac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.0), acMat);
        ac.position.set(x + 1.4, h + 1.25, z - 1.3);
        group.add(ac);

        if (h >= 34) {
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 6.5, 6), poleMat);
          spire.position.set(x, h + 3.8, z);
          group.add(spire);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), beaconMat);
          beacon.position.set(x, h + 7.2, z);
          group.add(beacon);
          beaconMeshes.push(beacon);
        } else if (idx % 5 === 0) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 10), acMat);
          tank.position.set(x - 1.8, h + 2.1, z + 1.4);
          group.add(tank);
        }

        // Baked AO contact skirt
        const ao = new THREE.Mesh(new THREE.PlaneGeometry(w + 2.8, d + 2.8), aoMat);
        ao.rotation.x = -Math.PI / 2;
        ao.position.set(x, 0.175, z);
        group.add(ao);

        // Neon storefronts & big rooftop billboards
        if (styleIdx === 0 || styleIdx === 2) {
          const signX = x > 0 ? x - w * 0.5 - 0.18 : x + w * 0.5 + 0.18;
          const sign = new THREE.Mesh(signGeo, idx % 2 === 0 ? signMatA : signMatB);
          sign.position.set(signX, 4.6, z);
          group.add(sign);
        }
        if (idx % 9 === 0 && h < 26) {
          const bb = new THREE.Mesh(billboardGeo, idx % 18 === 0 ? billMatA : billMatB);
          bb.position.set(x, h + 3.1, z);
          bb.rotation.y = (idx % 2) * Math.PI * 0.5;
          group.add(bb);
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

  // Twin Harbor Gantry Cranes along the dock quay
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.5 });
  const legGeo = new THREE.BoxGeometry(1.1, 28, 1.1);
  for (const cx of [-34, 34]) {
    for (const lx of [cx - 4.5, cx + 4.5]) {
      const leg = new THREE.Mesh(legGeo, craneMat);
      leg.position.set(lx, 14, 108);
      leg.castShadow = true;
      group.add(leg);
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 42), craneMat);
    boom.position.set(cx, 27, 114);
    group.add(boom);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 3.0), acMat);
    cabin.position.set(cx + 2.2, 18, 110);
    group.add(cabin);
  }

  // Waterfront safety railing bollards
  const bollardGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.95, 8);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5, metalness: 0.35 });
  for (let x = -112; x <= 112; x += 14) {
    if (Math.abs(x) < 12) continue;
    const bol = new THREE.Mesh(bollardGeo, bollardMat);
    bol.position.set(x, 0.6, 106);
    group.add(bol);
  }

  // Tactical overpass / viaduct ramp along central avenue (z = 16..32) with yellow guardrails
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
      new THREE.BoxGeometry(13.2, 0.16, dz + 0.14),
      i === 0 || i === rampSegments - 1 ? stripMat : rampMat
    );
    seg.position.set(0, h - 0.06, zMid);
    seg.rotation.x = slope;
    seg.receiveShadow = true;
    group.add(seg);
    // Low side curbs
    for (const sx of [-6.45, 6.45]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, dz + 0.12), stripMat);
      curb.position.set(sx, h + 0.16, zMid);
      curb.rotation.x = slope;
      group.add(curb);
    }
  }

  // Outer skyline backdrop silhouettes (distant metro horizon)
  for (let i = -5; i <= 5; i++) {
    const p = i * 32;
    const h = 30 + (Math.abs(i * 3) % 4) * 14;
    const nTower = new THREE.Mesh(new THREE.BoxGeometry(24, h, 16), facadeMats[(i + 10) % 5]);
    nTower.position.set(p, h * 0.5, -148);
    group.add(nTower);
    const eTower = new THREE.Mesh(new THREE.BoxGeometry(16, h * 0.9, 24), facadeMats[(i + 7) % 5]);
    eTower.position.set(148, h * 0.45, p);
    group.add(eTower);
    const wTower = new THREE.Mesh(new THREE.BoxGeometry(16, h, 24), facadeMats[(i + 9) % 5]);
    wTower.position.set(-148, h * 0.5, p);
    group.add(wTower);
  }

  // Streetlights, Hydrants, Benches & Coastal Trees along main avenues
  const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.14, 7.2, 10);
  const lampHeadGeo = new THREE.SphereGeometry(0.28, 10, 10);
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 1.7,
  });
  const glowPoolGeo = new THREE.PlaneGeometry(7.2, 7.2);
  const glowPoolMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.85 });

  for (const rc of ROAD_COORDS) {
    if (Math.abs(rc) > 96) continue;
    for (let z = -88; z <= 88; z += 32) {
      // Never place streetlamp poles across perpendicular cross-streets!
      const crossClear = ROAD_COORDS.every((cross) => Math.abs(z - cross) >= 8.2);
      if (!crossClear) continue;

      for (const side of [-8.2, 8.2]) {
        const lx = rc + side;
        const pole = new THREE.Mesh(lampPoleGeo, poleMat);
        pole.position.set(lx, 3.6, z);
        group.add(pole);
        const head = new THREE.Mesh(lampHeadGeo, lampHeadMat);
        head.position.set(lx + (side < 0 ? 1.1 : -1.1), 7.1, z);
        group.add(head);
        const pool = new THREE.Mesh(glowPoolGeo, glowPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(lx + (side < 0 ? 1.5 : -1.5), 0.04, z);
        group.add(pool);
        streetLampMeshes.push(head);
        colliders.push({ minX: lx - 0.22, maxX: lx + 0.22, minZ: z - 0.22, maxZ: z + 0.22, kind: 'POLE' });
      }

      if (Math.abs(rc) <= 48) {
        const treeX = rc - 9.9;
        const treeZ = z + 10;
        if (isSafeSidewalkSpot(treeX, treeZ, 9.0)) {
          buildOrganicTree(treeX, treeZ, 0.95);
        }
        if (rc === 0) {
          if (isSafeSidewalkSpot(8.9, z + 6, 8.2)) {
            const hyd = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.72, 10), hydrantMat);
            hyd.position.set(8.9, 0.52, z + 6);
            group.add(hyd);
          }
          if (isSafeSidewalkSpot(9.8, z + 12, 8.5)) {
            const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 1.9), benchMat);
            bench.position.set(9.8, 0.38, z + 12);
            group.add(bench);
          }
        }
      }
    }
  }

  // Harbor coastal promenade trees — strictly clear of all north-south avenues!
  for (let x = -88; x <= 88; x += 22) {
    if (Math.abs(x) > 10 && isSafeSidewalkSpot(x, 107, 9.2)) {
      buildOrganicTree(x, 107, 1.15);
    }
  }

  const firePositions = [
    new THREE.Vector3(-10.5, 0.2, 32),
    new THREE.Vector3(11.0, 0.2, 44),
    new THREE.Vector3(-18, 0.2, 62),
    new THREE.Vector3(38, 0.2, -32),
    new THREE.Vector3(-58, 0.2, 22),
  ];

  return {
    group,
    colliders,
    streetLampMeshes,
    beaconMeshes,
    waterMesh,
    cargoShip,
    firePositions,
    sampleGroundHeight,
    isWetSurface: (x: number, z: number) =>
      z > 98 || firePositions.some((f) => Math.hypot(f.x - x, f.z - z) < 11),
    districtNameAt: (x: number, z: number) => {
      if (z >= 48) return 'PORTO INDUSTRIAL';
      if (x >= 0 && z <= 0) return 'CENTRO FINANCEIRO';
      if (x < 0 && z < 0) return 'PRAÇA CENTRAL';
      return 'ZONA COMERCIAL';
    },
  };
}

function buildCentralPlaza(
  group: THREE.Group,
  colliders: WorldBoxCollider[],
  bx: number,
  bz: number,
  textures: CityTextureBank,
  addTree: (x: number, z: number, scale?: number) => void
) {
  // Green manicured lawn inner square
  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.14, 28),
    new THREE.MeshStandardMaterial({ color: 0x265934, roughness: 0.94 })
  );
  lawn.position.set(bx, 0.18, bz);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Circular stone fountain basin
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.7 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.2, 0.75, 20), stoneMat);
  basin.position.set(bx, 0.56, bz);
  basin.receiveShadow = true;
  group.add(basin);
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.2, 0.6, 20),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.1,
      metalness: 0.85,
      emissive: 0x0369a1,
      emissiveIntensity: 0.4,
    })
  );
  fWater.position.set(bx, 0.68, bz);
  group.add(fWater);

  // Central harbor obelisk monument
  const obelisk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 1.15, 7.6, 4),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.25 })
  );
  obelisk.position.set(bx, 4.4, bz);
  obelisk.castShadow = true;
  group.add(obelisk);
  colliders.push({ minX: bx - 5.8, maxX: bx + 5.8, minZ: bz - 5.8, maxZ: bz + 5.8, kind: 'BUILDING' });

  // 4 corner park trees & benches
  for (const [ox, oz] of [
    [-11, -11],
    [11, -11],
    [-11, 11],
    [11, 11],
  ]) {
    addTree(bx + ox, bz + oz, 1.1);
  }
}

function buildCargoShip(textures: CityTextureBank): THREE.Group {
  const ship = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.68, metalness: 0.25 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });

  // Hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(58, 7.2, 13.5), hullMat);
  hull.position.y = 1.6;
  hull.castShadow = true;
  ship.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(8.2, 14, 4), hullMat);
  bow.rotation.z = -Math.PI / 2;
  bow.rotation.x = Math.PI / 4;
  bow.position.set(34, 1.8, 0);
  ship.add(bow);

  // Deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(56, 0.8, 13.0), deckMat);
  deck.position.y = 5.4;
  ship.add(deck);

  // Stacked shipping containers on deck
  const cGeo = new THREE.BoxGeometry(8.4, 3.0, 3.2);
  const cMats = [
    new THREE.MeshStandardMaterial({ map: textures.containerRed, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ map: textures.containerBlue, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ map: textures.containerYellow, roughness: 0.72 }),
  ];
  for (let i = 0; i < 4; i++) {
    for (let row = 0; row < 2; row++) {
      for (let zOff of [-3.4, 0, 3.4]) {
        const cm = new THREE.Mesh(cGeo, cMats[(i + row + (zOff > 0 ? 1 : 0)) % 3]);
        cm.position.set(-8 + i * 9.2, 7.3 + row * 3.0, zOff);
        ship.add(cm);
      }
    }
  }

  // White superstructure bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 11.5, 11.5), bridgeMat);
  bridge.position.set(-22, 11.2, 0);
  ship.add(bridge);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(10.3, 1.8, 9.6),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 })
  );
  glass.position.set(-21.8, 15.2, 0);
  ship.add(glass);

  return ship;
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
