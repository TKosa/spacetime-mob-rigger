import * as THREE from 'three';
import type { ActorMeshOptions, MobBuilderUtils } from './shared';

const FUR_COLOR = '#f1f5f9';
const STROKE_COLOR = '#334155';
const SKIN_COLOR = '#93c5fd';
const EYE_COLOR = '#000000';

export function buildYetiMob(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
  utils: MobBuilderUtils,
): void {
  const furMaterial = new THREE.MeshToonMaterial({ color: FUR_COLOR });
  const skinMaterial = new THREE.MeshToonMaterial({ color: SKIN_COLOR });
  const eyeMaterial = new THREE.MeshToonMaterial({ color: EYE_COLOR });
  const outlineMaterial = new THREE.MeshBasicMaterial({ color: STROKE_COLOR, side: THREE.BackSide });
  materials.push(furMaterial, skinMaterial, eyeMaterial, outlineMaterial);

  const pose = options.pose ?? 'idle';
  const isJumping = pose === 'jumping';

  // Vector-driven proportions (from the 2D yeti silhouette):
  // body ~ 18x24, head ~ 12x14, arm segment ~ 8x18, leg segment ~ 9x16, feet broad.
  // Scale these into world units so the rendered footprint stays close to other mobs.
  const body = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.24, 0.44, 12, 18), furMaterial);
  body.position.set(0, isJumping ? 0.45 : 0.40, 0);
  body.scale.set(1.32, isJumping ? 1.08 : 1.17, 1.06);
  group.add(body);
  addOutline(body, outlineMaterial, 1.06);

  const head = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.21, 18, 18), furMaterial);
  head.position.set(0, isJumping ? 0.86 : 0.82, 0.02);
  head.scale.set(1.00, 1.16, 0.92);
  group.add(head);
  addOutline(head, outlineMaterial, 1.06);

  const faceMask = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.14, 14, 14), skinMaterial);
  faceMask.position.set(0, isJumping ? 0.79 : 0.77, 0.17);
  faceMask.scale.set(1.18, 0.92, 0.72);
  group.add(faceMask);

  const brow = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.026, 0.16, 4, 8), furMaterial);
  brow.position.set(0, isJumping ? 0.86 : 0.84, 0.18);
  brow.rotation.z = Math.PI / 2;
  group.add(brow);

  const leftEye = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.024, 8, 8), eyeMaterial);
  const rightEye = leftEye.clone();
  leftEye.position.set(-0.053, isJumping ? 0.79 : 0.77, 0.21);
  rightEye.position.set(0.053, isJumping ? 0.79 : 0.77, 0.21);
  group.add(leftEye, rightEye);

  const nose = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.031, 10, 10), eyeMaterial);
  nose.position.set(0, isJumping ? 0.735 : 0.715, 0.225);
  nose.scale.set(1.0, 0.8, 1.12);
  group.add(nose);

  const smile = new THREE.Mesh(utils.getCachedGeometry('TorusGeometry', 0.048, 0.008, 6, 16, Math.PI), eyeMaterial);
  smile.position.set(0, isJumping ? 0.69 : 0.675, 0.212);
  smile.rotation.z = Math.PI;
  group.add(smile);

  const shoulderSwing = isJumping ? 0.58 : 0.12;
  const elbowBend = isJumping ? -0.42 : -0.20;
  const hipSwing = isJumping ? 0.30 : 0.04;
  const kneeBend = isJumping ? 0.42 : 0.08;
  const legLift = isJumping ? 0.16 : 0;

  const shoulderY = isJumping ? 0.53 : 0.48;
  const hipY = isJumping ? 0.17 : 0.13;

  for (const side of [-1, 1] as const) {
    const armUpper = new THREE.Group();
    armUpper.position.set(side * 0.30, shoulderY, 0.03);
    armUpper.rotation.z = side * shoulderSwing;
    armUpper.rotation.x = isJumping ? -0.26 : -0.04;
    group.add(armUpper);

    const upperArm = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.055, 0.19, 6, 10), furMaterial);
    upperArm.position.set(0, -0.11, 0);
    upperArm.scale.set(1.0, 1.18, 1.0);
    armUpper.add(upperArm);
    addOutline(upperArm, outlineMaterial, 1.08);

    const armLower = new THREE.Group();
    armLower.position.set(0, -0.23, 0.01);
    armLower.rotation.z = side * elbowBend;
    armUpper.add(armLower);

    const lowerArm = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.05, 0.17, 6, 10), furMaterial);
    lowerArm.position.set(0, -0.10, 0);
    lowerArm.scale.set(0.95, 1.12, 0.95);
    armLower.add(lowerArm);
    addOutline(lowerArm, outlineMaterial, 1.08);

    const hand = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.058, 10, 10), skinMaterial);
    hand.position.set(0, -0.22, 0.02);
    hand.scale.set(1.0, 0.8, 1.15);
    armLower.add(hand);

    const legUpper = new THREE.Group();
    legUpper.position.set(side * 0.13, hipY + legLift, -0.01);
    legUpper.rotation.z = side * hipSwing;
    legUpper.rotation.x = isJumping ? -0.44 : 0;
    group.add(legUpper);

    const upperLeg = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.065, 0.15, 6, 10), furMaterial);
    upperLeg.position.set(0, -0.09, 0);
    upperLeg.scale.set(1.0, 1.15, 1.0);
    legUpper.add(upperLeg);
    addOutline(upperLeg, outlineMaterial, 1.08);

    const legLower = new THREE.Group();
    legLower.position.set(0, -0.18, 0.005);
    legLower.rotation.z = side * kneeBend;
    legLower.rotation.x = isJumping ? 0.34 : 0.03;
    legUpper.add(legLower);

    const lowerLeg = new THREE.Mesh(utils.getCachedGeometry('CapsuleGeometry', 0.058, 0.14, 6, 10), furMaterial);
    lowerLeg.position.set(0, -0.08, 0);
    lowerLeg.scale.set(0.95, 1.08, 0.95);
    legLower.add(lowerLeg);
    addOutline(lowerLeg, outlineMaterial, 1.08);

    const foot = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.14, 0.065, 0.20), skinMaterial);
    foot.position.set(0, -0.17, 0.05);
    foot.scale.set(1.0, 0.9, 1.0);
    if (isJumping) foot.rotation.x = 0.42;
    legLower.add(foot);

    const toeA = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.02, 0.014, 0.06), furMaterial);
    const toeB = toeA.clone();
    const toeC = toeA.clone();
    toeA.position.set(-0.035, -0.16, 0.145);
    toeB.position.set(0, -0.16, 0.147);
    toeC.position.set(0.035, -0.16, 0.145);
    legLower.add(toeA, toeB, toeC);
  }

  // Back hump/lower lobe from vector silhouette volume.
  const backLobe = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.14, 14, 12), furMaterial);
  backLobe.position.set(-0.11, isJumping ? 0.40 : 0.33, -0.13);
  backLobe.scale.set(1.0, 0.8, 1.0);
  group.add(backLobe);
  addOutline(backLobe, outlineMaterial, 1.08);

  if (isJumping) {
    group.position.y += 0.22;
  }
}

function addOutline(mesh: THREE.Mesh, outlineMaterial: THREE.Material, scale: number): void {
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial);
  outline.scale.setScalar(scale);
  mesh.add(outline);
}
