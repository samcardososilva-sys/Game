import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CityTextureBank } from './Textures';
import { CharacterAnimState, OperatorClass } from './types';

export interface ArticulatedCharacter {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftFoot: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightFoot: THREE.Group;
  hoseNozzle: THREE.Mesh;
  animState: CharacterAnimState;
  phase: number;
  blendWalk: number;
  blendRun: number;
  blendAttack: number;
  blendDrive: number;
  ragdollTimer: number;
  ragdollVelX: number;
  ragdollVelZ: number;
  attackTimer: number;
  operatorClass?: OperatorClass;
  setClassVisual: (opClass: OperatorClass) => void;
  setNpcOutfit: (jacketHex: number, pantsHex: number, skinHex?: number) => void;
  triggerAttack: () => void;
  triggerHitRagdoll: (dirX: number, dirZ: number, force: number) => void;
  updateAnimation: (dt: number, state: CharacterAnimState, speed: number, steerAngle?: number) => void;
  tryLoadExternalModel: (url: string) => void;
}

/**
 * Shared organic humanoid geometries (~1.78m realistic proportions — ZERO blocky cubes!).
 * Built using CapsuleGeometry, LatheGeometry, tapered CylinderGeometry & SphereGeometry.
 */
function buildSculptedTorsoGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.155, -0.21), // waist
    new THREE.Vector2(0.165, -0.10), // lower abdomen
    new THREE.Vector2(0.195, 0.06), // ribcage
    new THREE.Vector2(0.225, 0.20), // broad chest / shoulders
    new THREE.Vector2(0.185, 0.28), // trapezius
    new THREE.Vector2(0.075, 0.31), // collar opening
    new THREE.Vector2(0.01, 0.315),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.scale(1.16, 1.0, 0.72); // anatomic width > depth
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedHelmetGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.135, -0.02),
    new THREE.Vector2(0.145, 0.04),
    new THREE.Vector2(0.138, 0.10),
    new THREE.Vector2(0.105, 0.155),
    new THREE.Vector2(0.045, 0.18),
    new THREE.Vector2(0.005, 0.185),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.scale(1.02, 1.0, 1.12);
  geo.computeVertexNormals();
  return geo;
}

const ORGANIC_GEOS = {
  pelvis: new THREE.CapsuleGeometry(0.155, 0.14, 6, 12),
  torso: buildSculptedTorsoGeometry(),
  neck: new THREE.CylinderGeometry(0.056, 0.068, 0.12, 12),
  head: new THREE.SphereGeometry(0.118, 16, 14),
  jaw: new THREE.SphereGeometry(0.088, 12, 10),
  eye: new THREE.SphereGeometry(0.015, 8, 8),
  shoulderCap: new THREE.SphereGeometry(0.072, 10, 10),
  upperArm: new THREE.CapsuleGeometry(0.052, 0.20, 5, 10),
  foreArm: new THREE.CapsuleGeometry(0.044, 0.19, 5, 10),
  hand: new THREE.SphereGeometry(0.046, 10, 8),
  thigh: new THREE.CapsuleGeometry(0.076, 0.27, 6, 12),
  calf: new THREE.CapsuleGeometry(0.060, 0.28, 6, 12),
  shoe: new THREE.CapsuleGeometry(0.052, 0.14, 5, 10),
  helmet: buildSculptedHelmetGeometry(),
  visor: new THREE.CylinderGeometry(0.132, 0.142, 0.085, 14, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
  tank: new THREE.CapsuleGeometry(0.082, 0.32, 6, 12),
  stripe: new THREE.CylinderGeometry(0.205, 0.198, 0.05, 16),
  vest: new THREE.CylinderGeometry(0.21, 0.185, 0.34, 16),
  backpack: new THREE.CapsuleGeometry(0.135, 0.22, 6, 10),
  radio: new THREE.CapsuleGeometry(0.025, 0.06, 4, 8),
  hose: new THREE.CylinderGeometry(0.032, 0.042, 0.68, 10),
  hair: new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
};

ORGANIC_GEOS.pelvis.rotateZ(Math.PI / 2);
ORGANIC_GEOS.pelvis.scale(1.0, 0.85, 0.78);
ORGANIC_GEOS.shoe.rotateX(Math.PI / 2);
ORGANIC_GEOS.shoe.scale(1.0, 0.72, 1.0);
ORGANIC_GEOS.stripe.scale(1.16, 1.0, 0.73);
ORGANIC_GEOS.vest.scale(1.16, 1.0, 0.76);
ORGANIC_GEOS.backpack.scale(1.08, 1.0, 0.68);

const BOOT_MAT = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.78, metalness: 0.12 });
const EYE_MAT = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
const VISOR_MAT = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  metalness: 0.72,
  roughness: 0.16,
  transparent: true,
  opacity: 0.78,
  side: THREE.DoubleSide,
});

let sharedTextures: CityTextureBank | null = null;
export function registerCharacterTextures(textures: CityTextureBank) {
  sharedTextures = textures;
}

function getSkinMaterial(tintHex?: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: tintHex ?? 0xffffff,
    map: sharedTextures?.skinTone ?? null,
    roughness: 0.68,
    metalness: 0.04,
  });
}

function createClassMats(opClass: OperatorClass) {
  switch (opClass) {
    case 'BOMBEIRO':
      return {
        suit: new THREE.MeshStandardMaterial({
          map: sharedTextures?.fabricFire ?? null,
          color: 0x262422,
          roughness: 0.72,
          metalness: 0.08,
        }),
        pants: new THREE.MeshStandardMaterial({ color: 0x1e1d1b, roughness: 0.8 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.28 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0xd9f99d,
          emissive: 0xa3e635,
          emissiveIntensity: 0.6,
          roughness: 0.3,
        }),
      };
    case 'POLICIAL':
      return {
        suit: new THREE.MeshStandardMaterial({
          map: sharedTextures?.fabricPolice ?? null,
          color: 0x163154,
          roughness: 0.64,
          metalness: 0.1,
        }),
        pants: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.76 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.38, metalness: 0.25 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        }),
      };
    case 'CORREDOR':
    default:
      return {
        suit: new THREE.MeshStandardMaterial({
          map: sharedTextures?.fabricUrban ?? null,
          color: 0x2b2d33,
          roughness: 0.74,
          metalness: 0.1,
        }),
        pants: new THREE.MeshStandardMaterial({ color: 0x364334, roughness: 0.84 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.42,
          roughness: 0.48,
        }),
      };
  }
}

export function createArticulatedCharacter(
  initialClass?: OperatorClass,
  npcJacketHex?: number
): ArticulatedCharacter {
  const root = new THREE.Group();

  // Soft contact AO shadow disc under feet
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Realistic ~1.78m proportions: hip center at y = 0.94m
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: npcJacketHex ?? 0x29486f,
    roughness: 0.72,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 });
  const skinMat = getSkinMaterial();

  const pelvisMesh = new THREE.Mesh(ORGANIC_GEOS.pelvis, pantsMat);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Spine -> Torso
  const spine = new THREE.Group();
  spine.position.y = 0.12;
  hips.add(spine);

  const torso = new THREE.Group();
  torso.position.y = 0.18;
  spine.add(torso);

  const torsoMesh = new THREE.Mesh(ORGANIC_GEOS.torso, jacketMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  const gearGroup = new THREE.Group();
  torso.add(gearGroup);

  // Neck + Sculpted Head (with jaw, eyes, hair/helmet pivot)
  const neck = new THREE.Group();
  neck.position.y = 0.31;
  torso.add(neck);
  const neckMesh = new THREE.Mesh(ORGANIC_GEOS.neck, skinMat);
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = 0.12;
  neck.add(head);

  const headMesh = new THREE.Mesh(ORGANIC_GEOS.head, skinMat);
  headMesh.position.y = 0.075;
  headMesh.scale.set(0.92, 1.08, 0.98);
  headMesh.castShadow = true;
  head.add(headMesh);

  const jawMesh = new THREE.Mesh(ORGANIC_GEOS.jaw, skinMat);
  jawMesh.position.set(0, 0.015, 0.036);
  jawMesh.scale.set(0.9, 0.78, 0.95);
  head.add(jawMesh);

  const eyeL = new THREE.Mesh(ORGANIC_GEOS.eye, EYE_MAT);
  eyeL.position.set(0.038, 0.09, 0.106);
  head.add(eyeL);
  const eyeR = new THREE.Mesh(ORGANIC_GEOS.eye, EYE_MAT);
  eyeR.position.set(-0.038, 0.09, 0.106);
  head.add(eyeR);

  const headGearGroup = new THREE.Group();
  headGearGroup.position.y = 0.06;
  head.add(headGearGroup);

  // Default hair cap for NPCs
  const defaultHair = new THREE.Mesh(
    ORGANIC_GEOS.hair,
    new THREE.MeshStandardMaterial({ color: 0x1e1916, roughness: 0.9 })
  );
  defaultHair.position.set(0, 0.04, -0.01);
  headGearGroup.add(defaultHair);

  // Organic arms: shoulder -> cap -> upperArm -> elbow -> foreArm -> hand
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.22, 0);
    torso.add(shoulder);

    const cap = new THREE.Mesh(ORGANIC_GEOS.shoulderCap, jacketMat);
    shoulder.add(cap);

    const upper = new THREE.Mesh(ORGANIC_GEOS.upperArm, jacketMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(ORGANIC_GEOS.foreArm, jacketMat);
    fore.position.y = -0.14;
    fore.castShadow = true;
    elbow.add(fore);

    const hand = new THREE.Group();
    hand.position.y = -0.28;
    elbow.add(hand);

    const handMesh = new THREE.Mesh(ORGANIC_GEOS.hand, skinMat);
    handMesh.scale.set(0.88, 1.15, 0.72);
    hand.add(handMesh);

    return { shoulder, cap, upper, elbow, fore, hand };
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  // Organic legs: hip -> thigh -> knee -> calf -> foot/shoe
  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, -0.04, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(ORGANIC_GEOS.thigh, pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);

    const calf = new THREE.Mesh(ORGANIC_GEOS.calf, pantsMat);
    calf.position.y = -0.21;
    calf.castShadow = true;
    knee.add(calf);

    const foot = new THREE.Group();
    foot.position.y = -0.42;
    knee.add(foot);

    const shoe = new THREE.Mesh(ORGANIC_GEOS.shoe, BOOT_MAT);
    shoe.position.set(0, -0.015, 0.055);
    shoe.castShadow = true;
    foot.add(shoe);

    return { hip, thigh, knee, calf, foot };
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // Firefighter hose nozzle mounted in right hand
  const hoseNozzle = new THREE.Mesh(
    ORGANIC_GEOS.hose,
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7, metalness: 0.55 })
  );
  hoseNozzle.rotation.x = Math.PI / 2;
  hoseNozzle.position.set(0, 0, 0.30);
  hoseNozzle.visible = false;
  rightArm.hand.add(hoseNozzle);

  const applySuitMats = (suit: THREE.MeshStandardMaterial, pants: THREE.MeshStandardMaterial) => {
    torsoMesh.material = suit;
    pelvisMesh.material = pants;
    leftArm.cap.material = suit;
    leftArm.upper.material = suit;
    leftArm.fore.material = suit;
    rightArm.cap.material = suit;
    rightArm.upper.material = suit;
    rightArm.fore.material = suit;
    leftLeg.thigh.material = pants;
    leftLeg.calf.material = pants;
    rightLeg.thigh.material = pants;
    rightLeg.calf.material = pants;
  };

  const character: ArticulatedCharacter = {
    root,
    hips,
    spine,
    torso,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightHand: rightArm.hand,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    leftFoot: leftLeg.foot,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightFoot: rightLeg.foot,
    hoseNozzle,
    animState: 'IDLE',
    phase: Math.random() * Math.PI * 2,
    blendWalk: 0,
    blendRun: 0,
    blendAttack: 0,
    blendDrive: 0,
    ragdollTimer: 0,
    ragdollVelX: 0,
    ragdollVelZ: 0,
    attackTimer: 0,
    operatorClass: initialClass,

    setClassVisual(opClass: OperatorClass) {
      this.operatorClass = opClass;
      const mats = createClassMats(opClass);
      applySuitMats(mats.suit, mats.pants);
      gearGroup.clear();
      headGearGroup.clear();

      if (opClass === 'BOMBEIRO') {
        const s1 = new THREE.Mesh(ORGANIC_GEOS.stripe, mats.accent);
        s1.position.y = -0.06;
        gearGroup.add(s1);
        const s2 = new THREE.Mesh(ORGANIC_GEOS.stripe, mats.accent);
        s2.position.y = 0.12;
        gearGroup.add(s2);
        const tank = new THREE.Mesh(
          ORGANIC_GEOS.tank,
          new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 })
        );
        tank.position.set(0, 0.04, -0.21);
        gearGroup.add(tank);
        const helm = new THREE.Mesh(ORGANIC_GEOS.helmet, mats.helmet);
        helm.position.set(0, 0.02, -0.01);
        headGearGroup.add(helm);
        const visor = new THREE.Mesh(ORGANIC_GEOS.visor, VISOR_MAT);
        visor.position.set(0, 0.04, 0.015);
        headGearGroup.add(visor);
      } else if (opClass === 'POLICIAL') {
        const vest = new THREE.Mesh(
          ORGANIC_GEOS.vest,
          new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.52, metalness: 0.18 })
        );
        vest.position.y = 0.05;
        gearGroup.add(vest);
        const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 10), mats.accent);
        badge.rotation.x = Math.PI / 2;
        badge.position.set(0.11, 0.14, 0.165);
        gearGroup.add(badge);
        const radio = new THREE.Mesh(
          ORGANIC_GEOS.radio,
          new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x22c55e, emissiveIntensity: 0.55 })
        );
        radio.position.set(-0.18, 0.22, 0.12);
        gearGroup.add(radio);
        const cap = new THREE.Mesh(ORGANIC_GEOS.helmet, mats.helmet);
        cap.scale.set(0.95, 0.72, 1.0);
        cap.position.set(0, 0.055, 0);
        headGearGroup.add(cap);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), mats.helmet);
        brim.scale.set(0.95, 1.0, 0.85);
        brim.position.set(0, 0.045, 0.11);
        headGearGroup.add(brim);
      } else {
        const pack = new THREE.Mesh(
          ORGANIC_GEOS.backpack,
          new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.82 })
        );
        pack.position.set(0, 0.03, -0.185);
        gearGroup.add(pack);
        const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.20, 4, 8), mats.accent);
        strip.rotation.z = Math.PI / 2;
        strip.position.set(0, -0.02, -0.27);
        gearGroup.add(strip);
        const hair = new THREE.Mesh(ORGANIC_GEOS.hair, mats.helmet);
        hair.position.set(0, 0.04, -0.01);
        headGearGroup.add(hair);
      }
    },

    setNpcOutfit(jacketHex: number, pantsHex: number, skinHex?: number) {
      const sMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.76 });
      const pMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.84 });
      applySuitMats(sMat, pMat);
      if (skinHex !== undefined) {
        const sk = getSkinMaterial(skinHex);
        headMesh.material = sk;
        jawMesh.material = sk;
        neckMesh.material = sk;
      }
    },

    triggerAttack() {
      this.attackTimer = 0.38;
    },

    triggerHitRagdoll(dirX: number, dirZ: number, force: number) {
      this.ragdollTimer = 0.95;
      this.ragdollVelX = dirX * force;
      this.ragdollVelZ = dirZ * force;
    },

    updateAnimation(dt: number, state: CharacterAnimState, speed: number, steerAngle = 0) {
      if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
      if (this.ragdollTimer > 0) this.ragdollTimer = Math.max(0, this.ragdollTimer - dt);

      const effective: CharacterAnimState =
        this.ragdollTimer > 0 ? 'HIT_RAGDOLL' : this.attackTimer > 0 ? 'ATTACK' : state;
      this.animState = effective;

      const lerp = Math.min(1, dt * 11);
      this.blendWalk += ((effective === 'WALK' ? 1 : 0) - this.blendWalk) * lerp;
      this.blendRun += ((effective === 'RUN' ? 1 : 0) - this.blendRun) * lerp;
      this.blendAttack += ((effective === 'ATTACK' ? 1 : 0) - this.blendAttack) * lerp;
      this.blendDrive += ((effective === 'DRIVE' ? 1 : 0) - this.blendDrive) * lerp;

      if (effective === 'HIT_RAGDOLL') {
        const fall = Math.min(1, (0.95 - this.ragdollTimer) * 3.8);
        hips.position.y = 0.94 - fall * 0.62;
        hips.rotation.x = -fall * 1.45;
        hips.rotation.z = Math.sin(this.ragdollTimer * 18) * 0.25;
        leftArm.shoulder.rotation.set(-2.2, 0, 0.7);
        rightArm.shoulder.rotation.set(-2.1, 0, -0.8);
        leftLeg.hip.rotation.x = 0.4;
        rightLeg.hip.rotation.x = -0.3;
        hoseNozzle.visible = false;
        return;
      }

      hips.rotation.x = 0;
      hips.rotation.z = 0;

      if (effective === 'DRIVE') {
        hips.position.y = 0.60;
        spine.rotation.x = 0.08;
        torso.rotation.set(0.10, 0, 0);
        // Hands forward gripping & rotating with steering wheel
        leftArm.shoulder.rotation.set(-1.12 - steerAngle * 0.28, 0.24, 0.14);
        leftArm.elbow.rotation.x = -0.45;
        rightArm.shoulder.rotation.set(-1.12 + steerAngle * 0.28, -0.24, -0.14);
        rightArm.elbow.rotation.x = -0.45;
        leftLeg.hip.rotation.x = -1.35;
        leftLeg.knee.rotation.x = 1.25;
        rightLeg.hip.rotation.x = -1.35;
        rightLeg.knee.rotation.x = 1.25;
        hoseNozzle.visible = false;
        return;
      }

      const freq = effective === 'RUN' ? 12.2 : effective === 'WALK' ? 7.6 : 2.1;
      const strideCoupling =
        effective === 'IDLE' ? 1 : Math.max(0.55, Math.min(1.55, speed / (effective === 'RUN' ? 9.5 : 4.8)));
      this.phase = (this.phase + dt * freq * strideCoupling) % (Math.PI * 2);

      const s = Math.sin(this.phase);
      const c = Math.cos(this.phase);
      const amp = this.blendWalk * 0.56 + this.blendRun * 0.96;

      // Grounded vertical hip bounce (prevents skating!) + idle breathing
      const breathe = Math.sin(this.phase) * 0.012 * (1 - Math.min(1, amp));
      hips.position.y = 0.94 + Math.abs(s) * (this.blendWalk * 0.036 + this.blendRun * 0.072) + breathe;

      const baseLean = this.operatorClass === 'CORREDOR' ? 0.07 : 0.02;
      spine.rotation.x = baseLean + this.blendRun * 0.18 + this.blendAttack * 0.16;
      torso.rotation.x = this.blendRun * 0.12;
      torso.rotation.y = s * amp * 0.16 + this.blendAttack * Math.sin(this.attackTimer * 16) * 0.55;

      // Leg stride with real knee & ankle articulation
      leftLeg.hip.rotation.x = s * amp;
      rightLeg.hip.rotation.x = -s * amp;
      leftLeg.knee.rotation.x = Math.max(0, -c) * (this.blendWalk * 0.44 + this.blendRun * 0.92);
      rightLeg.knee.rotation.x = Math.max(0, c) * (this.blendWalk * 0.44 + this.blendRun * 0.92);
      leftLeg.foot.rotation.x = -leftLeg.knee.rotation.x * 0.35;
      rightLeg.foot.rotation.x = -rightLeg.knee.rotation.x * 0.35;

      if (effective === 'ATTACK') {
        const punch = Math.sin((1 - this.attackTimer / 0.38) * Math.PI);
        rightArm.shoulder.rotation.set(-1.55 * punch - 0.3, 0, -0.15);
        rightArm.elbow.rotation.x = -0.18 * (1 - punch) - 0.9 * (1 - punch);
        leftArm.shoulder.rotation.set(-0.65, 0, 0.2);
        leftArm.elbow.rotation.x = -0.85;
        hoseNozzle.visible = false;
      } else if (state === 'ENTER_VEHICLE' || state === 'EXIT_VEHICLE') {
        hips.position.y = 0.72;
        spine.rotation.x = 0.32;
        rightArm.shoulder.rotation.set(-1.1, 0, 0);
        hoseNozzle.visible = false;
      } else if (this.operatorClass === 'BOMBEIRO' && speed < 0.25 && state === 'IDLE') {
        leftArm.shoulder.rotation.set(-0.1, 0, 0.08);
        rightArm.shoulder.rotation.set(-0.1, 0, -0.08);
        leftArm.elbow.rotation.x = -0.22;
        rightArm.elbow.rotation.x = -0.22;
        hoseNozzle.visible = false;
      } else {
        leftArm.shoulder.rotation.set(-s * amp * 0.85, 0, 0.06);
        rightArm.shoulder.rotation.set(s * amp * 0.85, 0, -0.06);
        leftArm.elbow.rotation.x = -0.18 - this.blendRun * 0.68;
        rightArm.elbow.rotation.x = -0.18 - this.blendRun * 0.68;
        hoseNozzle.visible = false;
      }
    },

    tryLoadExternalModel(url: string) {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          hips.visible = false;
          const m = gltf.scene;
          m.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.castShadow = true;
            }
          });
          root.add(m);
        },
        undefined,
        () => {
          // Retain high-detail organic procedural humanoid when no external .glb exists
        }
      );
    },
  };

  if (initialClass) {
    character.setClassVisual(initialClass);
  }
  return character;
}
