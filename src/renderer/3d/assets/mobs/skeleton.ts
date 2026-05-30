import * as THREE from 'three';
import type { ActorMeshOptions, MobBuilderUtils } from './shared';

export function buildSkeletonMob(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
  utils: MobBuilderUtils,
): void {
  const bodyColor = '#ffffff';
  const boneMaterial = new THREE.MeshToonMaterial({ color: bodyColor });
  materials.push(boneMaterial);

  const shadowMaterial = new THREE.MeshToonMaterial({ color: '#1a1a1a' });
  materials.push(shadowMaterial);

  const outlineMaterial = new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide });
  materials.push(outlineMaterial);

  const skull = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.20, 16, 16), boneMaterial);
  skull.scale.set(0.9, 1.05, 0.95);
  skull.position.set(0, 0.72, 0);
  group.add(skull);
  const skullOutline = new THREE.Mesh(skull.geometry, outlineMaterial);
  skullOutline.scale.setScalar(1.06);
  skull.add(skullOutline);

  const jaw = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.20, 0.12, 0.22), boneMaterial);
  jaw.position.set(0, 0.58, 0.04);
  group.add(jaw);
  const jawOutline = new THREE.Mesh(jaw.geometry, outlineMaterial);
  jawOutline.scale.setScalar(1.08);
  jaw.add(jawOutline);

  const leftEye = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.045, 8, 8), shadowMaterial);
  leftEye.position.set(-0.06, 0.73, 0.18);
  group.add(leftEye);

  const rightEye = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.045, 8, 8), shadowMaterial);
  rightEye.position.set(0.06, 0.73, 0.18);
  group.add(rightEye);

  const nose = new THREE.Mesh(utils.getCachedGeometry('ConeGeometry', 0.03, 0.06, 4), shadowMaterial);
  nose.position.set(0, 0.66, 0.20);
  nose.rotation.x = -0.4;
  group.add(nose);

  const neck = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.03, 0.04, 0.12, 8), boneMaterial);
  neck.position.set(0, 0.52, 0);
  group.add(neck);

  const spine = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.04, 0.04, 0.32, 8), boneMaterial);
  spine.position.set(0, 0.36, -0.02);
  spine.rotation.x = 0.05;
  group.add(spine);
  const spineOutline = new THREE.Mesh(spine.geometry, outlineMaterial);
  spineOutline.scale.set(1.3, 1.05, 1.3);
  spine.add(spineOutline);

  const clavicle = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.36, 0.04, 0.06), boneMaterial);
  clavicle.position.set(0, 0.50, 0);
  group.add(clavicle);
  const clavicleOutline = new THREE.Mesh(clavicle.geometry, outlineMaterial);
  clavicleOutline.scale.set(1.05, 1.3, 1.3);
  clavicle.add(clavicleOutline);

  for (let i = 0; i < 4; i += 1) {
    const rib = new THREE.Mesh(utils.getCachedGeometry('TorusGeometry', 0.14 - i * 0.015, 0.025, 8, 16), boneMaterial);
    rib.scale.set(1.15, 1, 0.85);
    rib.position.set(0, 0.45 - i * 0.06, 0.01);
    rib.rotation.x = -Math.PI / 2 + 0.1;
    group.add(rib);

    const ribOutline = new THREE.Mesh(rib.geometry, outlineMaterial);
    ribOutline.scale.setScalar(1.15);
    rib.add(ribOutline);
  }

  const pelvis = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.28, 0.11, 0.16), boneMaterial);
  pelvis.position.set(0, 0.16, -0.01);
  group.add(pelvis);
  const pelvisOutline = new THREE.Mesh(pelvis.geometry, outlineMaterial);
  pelvisOutline.scale.set(1.05, 1.15, 1.15);
  pelvis.add(pelvisOutline);

  for (const side of [-1, 1] as const) {
    const isJumping = options.pose === 'jumping';

    const upperArm = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.045, 0.025, 0.18, 8), boneMaterial);
    upperArm.position.set(side * 0.21, 0.45, 0);
    upperArm.rotation.z = side * (isJumping ? 0.6 : 0.2);
    if (isJumping) upperArm.rotation.x = -0.4;
    group.add(upperArm);
    const upperArmOutline = new THREE.Mesh(upperArm.geometry, outlineMaterial);
    upperArmOutline.scale.set(1.15, 1.05, 1.15);
    upperArm.add(upperArmOutline);

    const elbow = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.035, 8, 8), boneMaterial);
    elbow.position.set(side * (isJumping ? 0.25 : 0.24), 0.36, isJumping ? 0.04 : 0);
    group.add(elbow);

    const lowerArm = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.035, 0.02, 0.16, 8), boneMaterial);
    lowerArm.position.set(side * (isJumping ? 0.28 : 0.27), isJumping ? 0.33 : 0.29, isJumping ? 0.11 : 0.02);
    lowerArm.rotation.z = side * (isJumping ? 0.3 : 0.1);
    lowerArm.rotation.x = isJumping ? -1.2 : -0.15;
    group.add(lowerArm);
    const lowerArmOutline = new THREE.Mesh(lowerArm.geometry, outlineMaterial);
    lowerArmOutline.scale.set(1.2, 1.06, 1.2);
    lowerArm.add(lowerArmOutline);

    const hand = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.06, 0.08, 0.06), boneMaterial);
    hand.position.set(side * (isJumping ? 0.30 : 0.28), isJumping ? 0.30 : 0.20, isJumping ? 0.19 : 0.04);
    group.add(hand);
    const handOutline = new THREE.Mesh(hand.geometry, outlineMaterial);
    handOutline.scale.setScalar(1.15);
    hand.add(handOutline);
  }

  for (const side of [-1, 1] as const) {
    const isJumping = options.pose === 'jumping';

    const thigh = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.05, 0.03, 0.22, 8), boneMaterial);
    thigh.position.set(side * 0.11, isJumping ? 0.1 : 0.04, 0);
    thigh.rotation.z = side * (isJumping ? 0.3 : 0.05);
    if (isJumping) thigh.rotation.x = -0.6;
    group.add(thigh);
    const thighOutline = new THREE.Mesh(thigh.geometry, outlineMaterial);
    thighOutline.scale.set(1.12, 1.05, 1.12);
    thigh.add(thighOutline);

    const knee = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.04, 8, 8), boneMaterial);
    knee.position.set(side * (isJumping ? 0.14 : 0.12), isJumping ? 0.01 : -0.07, isJumping ? 0.06 : 0);
    group.add(knee);

    const calf = new THREE.Mesh(utils.getCachedGeometry('CylinderGeometry', 0.035, 0.025, 0.20, 8), boneMaterial);
    calf.position.set(side * (isJumping ? 0.14 : 0.12), isJumping ? -0.08 : -0.16, isJumping ? 0.01 : 0);
    if (isJumping) calf.rotation.x = 0.5;
    group.add(calf);
    const calfOutline = new THREE.Mesh(calf.geometry, outlineMaterial);
    calfOutline.scale.set(1.2, 1.05, 1.2);
    calf.add(calfOutline);

    const foot = new THREE.Mesh(utils.getCachedGeometry('BoxGeometry', 0.06, 0.04, 0.14), boneMaterial);
    foot.position.set(side * (isJumping ? 0.14 : 0.12), isJumping ? -0.17 : -0.26, isJumping ? -0.04 : 0.03);
    if (isJumping) foot.rotation.x = 0.5;
    group.add(foot);
    const footOutline = new THREE.Mesh(foot.geometry, outlineMaterial);
    footOutline.scale.setScalar(1.15);
    foot.add(footOutline);
  }

  if (options.pose === 'jumping') {
    group.position.y += 0.3;
  }
}
