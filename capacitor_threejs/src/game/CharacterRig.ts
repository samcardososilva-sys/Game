import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CharacterAnimState, OperatorClass } from './types';

export interface ArticulatedCharacter {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  hoseNozzle?: THREE.Mesh;
  animState: CharacterAnimState;
  phase: number;
  blendRun: number;
  blendWalk: number;
  blendAction: number;
  operatorClass?: OperatorClass;
  setClassVisual: (opClass: OperatorClass) => void;
  updateAnimation: (dt: number, state: CharacterAnimState, speed: number) => void;
  tryLoadExternalModel: (url: string) => void;
}

const SHARED_GEOS = {
  pelvis: new THREE.BoxGeometry(0.46, 0.20, 0.28),
  torso: new THREE.BoxGeometry(0.54, 0.58, 0.32),
  neck: new THREE.CylinderGeometry(0.08, 0.09, 0.14, 8),
  head: new THREE.SphereGeometry(0.18, 12, 10),
  upperArm: new THREE.CylinderGeometry(0.085, 0.075, 0.32, 8),
  foreArm: new THREE.CylinderGeometry(0.07, 0.06, 0.30, 8),
  hand: new THREE.SphereGeometry(0.065, 8, 8),
  upperLeg: new THREE.CylinderGeometry(0.11, 0.095, 0.42, 8),
  lowerLeg: new THREE.CylinderGeometry(0.09, 0.075, 0.42, 8),
  boot: new THREE.BoxGeometry(0.16, 0.10, 0.28),
  helmet: new THREE.SphereGeometry(0.21, 12, 10),
  visor: new THREE.BoxGeometry(0.28, 0.09, 0.16),
  stripe: new THREE.BoxGeometry(0.57, 0.08, 0.35),
  tank: new THREE.CylinderGeometry(0.11, 0.11, 0.48, 10),
  backpack: new THREE.BoxGeometry(0.38, 0.44, 0.18),
  radio: new THREE.BoxGeometry(0.08, 0.14, 0.06),
  hose: new THREE.CylinderGeometry(0.045, 0.055, 0.72, 8),
};

const SKIN_MAT = new THREE.MeshStandardMaterial({ color: 0xd6a584, roughness: 0.7 });
const BOOT_MAT = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
const VISOR_MAT = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  metalness: 0.7,
  roughness: 0.18,
  transparent: true,
  opacity: 0.75,
});

function createClassMats(opClass: OperatorClass) {
  switch (opClass) {
    case 'BOMBEIRO':
      return {
        suit: new THREE.MeshStandardMaterial({ color: 0x1f1e1d, roughness: 0.72 }),
        pants: new THREE.MeshStandardMaterial({ color: 0x1c1b19, roughness: 0.78 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.25 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0xd9f99d,
          emissive: 0xa3e635,
          emissiveIntensity: 0.55,
          roughness: 0.35,
        }),
      };
    case 'POLICIAL':
      return {
        suit: new THREE.MeshStandardMaterial({ color: 0x12263f, roughness: 0.65 }),
        pants: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.76 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.42, metalness: 0.3 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          emissive: 0x2563eb,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        }),
      };
    case 'CORREDOR':
    default:
      return {
        suit: new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.78 }),
        pants: new THREE.MeshStandardMaterial({ color: 0x3f4e38, roughness: 0.85 }),
        helmet: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 }),
        accent: new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 0.38,
          roughness: 0.5,
        }),
      };
  }
}

export function createArticulatedCharacter(
  initialClass?: OperatorClass,
  npcJacketHex?: number
): ArticulatedCharacter {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.90;
  root.add(hips);

  // Soft contact shadow disk underneath operator
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: npcJacketHex ?? 0x1e3a5f,
    roughness: 0.72,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.82 });

  const pelvisMesh = new THREE.Mesh(SHARED_GEOS.pelvis, pantsMat);
  hips.add(pelvisMesh);

  // Torso
  const torso = new THREE.Group();
  torso.position.y = 0.36;
  hips.add(torso);
  const torsoMesh = new THREE.Mesh(SHARED_GEOS.torso, jacketMat);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Class Gear Container (swapped dynamically when player changes class)
  const gearGroup = new THREE.Group();
  torso.add(gearGroup);

  // Neck + Head
  const head = new THREE.Group();
  head.position.y = 0.42;
  torso.add(head);
  const neckMesh = new THREE.Mesh(SHARED_GEOS.neck, SKIN_MAT);
  neckMesh.position.y = -0.06;
  head.add(neckMesh);
  const headMesh = new THREE.Mesh(SHARED_GEOS.head, SKIN_MAT);
  headMesh.position.y = 0.12;
  headMesh.castShadow = true;
  head.add(headMesh);
  const headGearGroup = new THREE.Group();
  headGearGroup.position.y = 0.16;
  head.add(headGearGroup);

  // Build hierarchical arms (shoulder -> upperArm -> elbow -> foreArm -> hand)
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.22, 0);
    torso.add(shoulder);
    const uMesh = new THREE.Mesh(SHARED_GEOS.upperArm, jacketMat);
    uMesh.position.y = -0.15;
    uMesh.castShadow = true;
    shoulder.add(uMesh);
    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);
    const fMesh = new THREE.Mesh(SHARED_GEOS.foreArm, jacketMat);
    fMesh.position.y = -0.14;
    elbow.add(fMesh);
    const hMesh = new THREE.Mesh(SHARED_GEOS.hand, SKIN_MAT);
    hMesh.position.y = -0.30;
    elbow.add(hMesh);
    return { shoulder, elbow };
  };
  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  // Build hierarchical legs (hip -> upperLeg -> knee -> lowerLeg -> boot)
  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, -0.08, 0);
    hips.add(hip);
    const uMesh = new THREE.Mesh(SHARED_GEOS.upperLeg, pantsMat);
    uMesh.position.y = -0.21;
    uMesh.castShadow = true;
    hip.add(uMesh);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);
    const lMesh = new THREE.Mesh(SHARED_GEOS.lowerLeg, pantsMat);
    lMesh.position.y = -0.20;
    lMesh.castShadow = true;
    knee.add(lMesh);
    const boot = new THREE.Mesh(SHARED_GEOS.boot, BOOT_MAT);
    boot.position.set(0, -0.42, 0.06);
    knee.add(boot);
    return { hip, knee };
  };
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // Optional water hose nozzle held in front during ACTION state
  const hoseNozzle = new THREE.Mesh(
    SHARED_GEOS.hose,
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7, metalness: 0.5 })
  );
  hoseNozzle.rotation.x = Math.PI / 2;
  hoseNozzle.position.set(0, -0.28, 0.34);
  hoseNozzle.visible = false;
  rightArm.elbow.add(hoseNozzle);

  const character: ArticulatedCharacter = {
    root,
    hips,
    torso,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    hoseNozzle,
    animState: 'IDLE',
    phase: Math.random() * Math.PI * 2,
    blendRun: 0,
    blendWalk: 0,
    blendAction: 0,
    operatorClass: initialClass,

    setClassVisual(opClass: OperatorClass) {
      this.operatorClass = opClass;
      const mats = createClassMats(opClass);
      torsoMesh.material = mats.suit;
      pelvisMesh.material = mats.pants;
      leftArm.shoulder.children[0] && ((leftArm.shoulder.children[0] as THREE.Mesh).material = mats.suit);
      leftArm.elbow.children[0] && ((leftArm.elbow.children[0] as THREE.Mesh).material = mats.suit);
      rightArm.shoulder.children[0] && ((rightArm.shoulder.children[0] as THREE.Mesh).material = mats.suit);
      rightArm.elbow.children[0] && ((rightArm.elbow.children[0] as THREE.Mesh).material = mats.suit);
      leftLeg.hip.children[0] && ((leftLeg.hip.children[0] as THREE.Mesh).material = mats.pants);
      leftLeg.knee.children[0] && ((leftLeg.knee.children[0] as THREE.Mesh).material = mats.pants);
      rightLeg.hip.children[0] && ((rightLeg.hip.children[0] as THREE.Mesh).material = mats.pants);
      rightLeg.knee.children[0] && ((rightLeg.knee.children[0] as THREE.Mesh).material = mats.pants);

      gearGroup.clear();
      headGearGroup.clear();

      if (opClass === 'BOMBEIRO') {
        const s1 = new THREE.Mesh(SHARED_GEOS.stripe, mats.accent);
        s1.position.y = -0.10;
        gearGroup.add(s1);
        const s2 = new THREE.Mesh(SHARED_GEOS.stripe, mats.accent);
        s2.position.y = 0.08;
        gearGroup.add(s2);
        const tank = new THREE.Mesh(SHARED_GEOS.tank, new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.55, roughness: 0.3 }));
        tank.position.set(0, 0.02, -0.26);
        gearGroup.add(tank);
        const helm = new THREE.Mesh(SHARED_GEOS.helmet, mats.helmet);
        helm.scale.set(1.06, 0.85, 1.15);
        helm.position.y = 0.04;
        headGearGroup.add(helm);
        const visor = new THREE.Mesh(SHARED_GEOS.visor, VISOR_MAT);
        visor.position.set(0, -0.02, 0.16);
        headGearGroup.add(visor);
      } else if (opClass === 'POLICIAL') {
        const vest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.36), new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.5 }));
        vest.position.y = 0.04;
        gearGroup.add(vest);
        const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.04), mats.accent);
        badge.position.set(0.14, 0.14, 0.19);
        gearGroup.add(badge);
        const radio = new THREE.Mesh(SHARED_GEOS.radio, new THREE.MeshStandardMaterial({ color: 0x111827, emissive: 0x22c55e, emissiveIntensity: 0.5 }));
        radio.position.set(-0.22, 0.24, 0.14);
        gearGroup.add(radio);
        const cap = new THREE.Mesh(SHARED_GEOS.helmet, mats.helmet);
        cap.scale.set(0.98, 0.62, 1.05);
        cap.position.y = 0.06;
        headGearGroup.add(cap);
        const brim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.22), mats.helmet);
        brim.position.set(0, 0.03, 0.18);
        headGearGroup.add(brim);
      } else {
        const pack = new THREE.Mesh(SHARED_GEOS.backpack, new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85 }));
        pack.position.set(0, 0.02, -0.22);
        gearGroup.add(pack);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.05), mats.accent);
        strip.position.set(0, -0.06, -0.32);
        gearGroup.add(strip);
        const hair = new THREE.Mesh(SHARED_GEOS.helmet, mats.helmet);
        hair.scale.set(0.96, 0.56, 0.98);
        hair.position.y = 0.08;
        headGearGroup.add(hair);
      }
    },

    updateAnimation(dt: number, state: CharacterAnimState, speed: number) {
      this.animState = state;
      const targetWalk = state === 'WALK' ? 1 : 0;
      const targetRun = state === 'RUN' ? 1 : 0;
      const targetAction = state === 'ACTION' ? 1 : 0;

      const lerpRate = Math.min(1, dt * 10);
      this.blendWalk += (targetWalk - this.blendWalk) * lerpRate;
      this.blendRun += (targetRun - this.blendRun) * lerpRate;
      this.blendAction += (targetAction - this.blendAction) * lerpRate;

      const freq = state === 'RUN' ? 12.5 : state === 'WALK' ? 7.8 : 2.1;
      const speedMul = state === 'IDLE' ? 1 : Math.max(0.6, Math.min(1.6, speed / (state === 'RUN' ? 9 : 5)));
      this.phase = (this.phase + dt * freq * speedMul) % (Math.PI * 2);

      const s = Math.sin(this.phase);
      const c = Math.cos(this.phase);
      const amp = this.blendWalk * 0.55 + this.blendRun * 0.96;

      // Root-motion synced vertical hip bounce + idle breathing
      hips.position.y = 0.90 + (Math.abs(s) * (this.blendWalk * 0.04 + this.blendRun * 0.08)) + Math.sin(this.phase) * (1 - Math.min(1, amp)) * 0.015;

      // Torso forward lean during run / aggressive posture
      const baseLean = this.operatorClass === 'CORREDOR' ? 0.08 : 0.02;
      torso.rotation.x = baseLean + this.blendRun * 0.24 + this.blendAction * 0.14;
      torso.rotation.y = s * amp * 0.16;

      // Hip & Knee articulation (real bend!)
      leftLeg.hip.rotation.x = s * amp;
      rightLeg.hip.rotation.x = -s * amp;
      leftLeg.knee.rotation.x = Math.max(0, -c) * (this.blendWalk * 0.42 + this.blendRun * 0.92);
      rightLeg.knee.rotation.x = Math.max(0, c) * (this.blendWalk * 0.42 + this.blendRun * 0.92);

      // Shoulder & Elbow articulation (opposite arm swing vs. Action pose pointing hose/radio)
      if (this.blendAction > 0.25) {
        leftArm.shoulder.rotation.x = -1.15 * this.blendAction;
        leftArm.elbow.rotation.x = -0.35;
        rightArm.shoulder.rotation.x = -1.25 * this.blendAction;
        rightArm.elbow.rotation.x = -0.25;
        hoseNozzle.visible = this.operatorClass === 'BOMBEIRO' || state === 'ACTION';
      } else {
        leftArm.shoulder.rotation.x = -s * amp * 0.85;
        rightArm.shoulder.rotation.x = s * amp * 0.85;
        leftArm.elbow.rotation.x = -0.18 - this.blendRun * 0.65;
        rightArm.elbow.rotation.x = -0.18 - this.blendRun * 0.65;
        hoseNozzle.visible = false;
      }

      // Entering / exiting crouch transition
      if (state === 'ENTER_VEHICLE' || state === 'EXIT_VEHICLE') {
        hips.position.y = 0.72;
        torso.rotation.x = 0.38;
        rightArm.shoulder.rotation.x = -1.1;
      }
    },

    tryLoadExternalModel(url: string) {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          // Optional hook: replace procedural mesh if user drops .glb models in /public/models/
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
          // Keep high-detail articulated procedural character silently if no .glb exists
        }
      );
    },
  };

  if (initialClass) {
    character.setClassVisual(initialClass);
  }
  return character;
}
