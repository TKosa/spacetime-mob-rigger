import * as THREE from 'three';
import type { ActorMeshOptions, MobBuilderUtils } from './shared';

export function buildSlimeMob(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
  utils: MobBuilderUtils,
): void {
  const isJumping = options.pose === 'jumping';
  const bodyMaterial = utils.makeMaterial(options.color || '#7ccf63', materials, {
    emissive: options.color || '#7ccf63',
    emissiveIntensity: 0.24,
    roughness: 0.28,
    metalness: 0.02,
    opacity: 0.84,
  });
  const coreMaterial = utils.makeMaterial('#d8ffd0', materials, {
    emissive: '#ecfccb',
    emissiveIntensity: 0.34,
    roughness: 0.18,
    metalness: 0.03,
    opacity: 0.58,
  });
  const eyeMaterial = utils.makeMaterial('#1b2216', materials, {
    emissive: '#1b2216',
    emissiveIntensity: 0.08,
    roughness: 0.9,
    metalness: 0,
  });
  const mouthMaterial = utils.makeMaterial('#365629', materials, {
    roughness: 0.9,
    metalness: 0,
    opacity: 0.9,
  });
  const highlightMaterial = utils.makeMaterial('#f7fee7', materials, {
    emissive: '#fefce8',
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.02,
    opacity: 0.68,
  });

  const body = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.32, 24, 20), bodyMaterial);
  body.position.set(0, isJumping ? 0.48 : 0.39, 0);
  body.scale.set(
    isJumping ? 0.88 : 1.06,
    isJumping ? 1.28 : 0.98,
    isJumping ? 0.92 : 1.02,
  );
  group.add(body);

  const core = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.11, 18, 16), coreMaterial);
  core.position.set(0.02, isJumping ? 0.52 : 0.42, 0.06);
  core.scale.set(isJumping ? 0.96 : 1.08, isJumping ? 1.14 : 0.98, 0.82);
  group.add(core);

  const leftEye = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.038, 10, 10), eyeMaterial);
  const rightEye = leftEye.clone();
  leftEye.position.set(-0.082, isJumping ? 0.43 : 0.41, isJumping ? 0.285 : 0.29);
  rightEye.position.set(0.082, isJumping ? 0.43 : 0.41, isJumping ? 0.285 : 0.29);
  group.add(leftEye);
  group.add(rightEye);

  const mouth = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.045, 12, 10), mouthMaterial);
  mouth.position.set(0, isJumping ? 0.31 : 0.3, isJumping ? 0.275 : 0.305);
  mouth.scale.set(isJumping ? 1.26 : 1.56, isJumping ? 0.28 : 0.26, 0.36);
  group.add(mouth);

  const brow = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.12, 14, 10), highlightMaterial);
  brow.position.set(isJumping ? 0 : -0.05, isJumping ? 0.62 : 0.49, 0.18);
  brow.scale.set(isJumping ? 0.78 : 1.04, isJumping ? 0.24 : 0.24, 0.28);
  brow.rotation.z = isJumping ? 0 : -0.24;
  group.add(brow);

  const sideHighlight = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.08, 12, 10), highlightMaterial);
  sideHighlight.position.set(isJumping ? 0 : 0.12, isJumping ? 0.46 : 0.36, 0.2);
  sideHighlight.scale.set(isJumping ? 0.42 : 0.55, isJumping ? 0.72 : 0.9, 0.34);
  sideHighlight.rotation.z = isJumping ? 0 : 0.32;
  group.add(sideHighlight);

  const backLobe = new THREE.Mesh(utils.getCachedGeometry('SphereGeometry', 0.12, 14, 10), bodyMaterial);
  backLobe.position.set(isJumping ? 0 : -0.15, isJumping ? 0.39 : 0.3, -0.13);
  backLobe.scale.set(isJumping ? 0.68 : 0.84, isJumping ? 0.58 : 0.66, 0.74);
  group.add(backLobe);

  if (isJumping) {
    group.position.y += 0.22;
  }
}
