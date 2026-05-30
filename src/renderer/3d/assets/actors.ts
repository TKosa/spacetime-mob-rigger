import * as THREE from 'three';
import { buildSkeletonMob } from './mobs/skeleton';
import { buildSlimeMob } from './mobs/slime';
import { buildYetiMob } from './mobs/yeti';
import type { ActorMeshOptions, MobBuilderUtils } from './mobs/shared';

export type { ActorMeshOptions } from './mobs/shared';

export interface ActorMeshBundle {
  group: THREE.Group;
  pickMesh: THREE.Mesh;
  materials: THREE.Material[];
  labelOffset: number;
}

interface Accessories {
  head?: string;
  held?: string;
}

const mobBuilderUtils: MobBuilderUtils = {
  makeMaterial,
  getCachedGeometry,
};

export function createActorMesh(options: ActorMeshOptions): ActorMeshBundle {
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  const renderAsMob = shouldRenderAsMob(options);

  if (renderAsMob) {
    buildMob(group, materials, options);
  } else {
    buildPlayer(group, materials, options);
  }

  const pickMesh = new THREE.Mesh(
    getCachedGeometry('SphereGeometry', 0.42, 10, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  pickMesh.position.y = 0.48;
  group.add(pickMesh);

  return {
    group,
    pickMesh,
    materials,
    labelOffset: renderAsMob ? 1.18 : 1.28,
  };
}

function shouldRenderAsMob(options: ActorMeshOptions): boolean {
  if (options.kind === 'mob') {
    return true;
  }
  const entityType = (options.entityType ?? 'player').toLowerCase();
  return entityType !== 'player';
}

function buildPlayer(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
): void {
  const bodyMaterial = makeMaterial(options.color, materials, {
    emissive: options.kind === 'self' ? '#1d4ed8' : undefined,
    emissiveIntensity: options.kind === 'self' ? 0.22 : 0,
  });
  const coreMaterial = makeMaterial('#f8fafc', materials, { emissive: '#ffffff', emissiveIntensity: 0.16 });
  const body = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.28, 18, 18), bodyMaterial);
  body.position.y = 0.42;
  group.add(body);

  const core = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.14, 14, 14), coreMaterial);
  core.position.y = 0.44;
  group.add(core);

  const eyeMaterial = makeMaterial('#1a1a1a', materials, { emissive: '#1a1a1a', emissiveIntensity: 0.05 });
  const leftEye = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.04, 8, 8), eyeMaterial);
  const rightEye = leftEye.clone();
  leftEye.position.set(-0.08, 0.46, 0.2);
  rightEye.position.set(0.08, 0.46, 0.2);
  group.add(leftEye);
  group.add(rightEye);

  const accessories = parseAccessories(options.accessoriesJson);
  addHeadAccessory(group, materials, accessories.head);
  addHeldAccessory(group, materials, accessories.held);
}

function buildMob(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
): void {
  const entityType = (options.entityType ?? 'mob').toLowerCase();

  if (entityType.includes('skeleton')) {
    buildSkeletonMob(group, materials, options, mobBuilderUtils);
    const accessories = parseAccessories(options.accessoriesJson);
    addHeadAccessory(group, materials, accessories.head);
    addHeldAccessory(group, materials, accessories.held);
    return;
  }

  if (entityType.includes('slime')) {
    buildSlimeMob(group, materials, options, mobBuilderUtils);
    return;
  }

  if (entityType.includes('yeti')) {
    buildYetiMob(group, materials, options, mobBuilderUtils);
    return;
  }

  if (entityType === 'ranger') {
    buildRangerBlob(group, materials, options);
    return;
  }

  const bodyMaterial = makeMaterial(options.color, materials, { emissive: options.color, emissiveIntensity: 0.18 });
  const accentMaterial = makeMaterial('#f8fafc', materials, { emissive: '#ffffff', emissiveIntensity: 0.24 });

  if (entityType.includes('ring') || entityType.includes('halo') || entityType.includes('gyre')) {
    const ring = new THREE.Mesh(getCachedGeometry('TorusGeometry', 0.3, 0.09, 10, 24), bodyMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.46;
    group.add(ring);
    const core = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.12, 12, 12), accentMaterial);
    core.position.y = 0.46;
    group.add(core);
    return;
  }

  if (entityType.includes('sun') || entityType.includes('floret')) {
    const core = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.21, 14, 14), bodyMaterial);
    core.position.y = 0.46;
    group.add(core);
    for (let index = 0; index < 8; index += 1) {
      const petal = new THREE.Mesh(getCachedGeometry('ConeGeometry', 0.06, 0.3, 5), accentMaterial);
      const angle = (Math.PI * 2 * index) / 8;
      petal.position.set(Math.cos(angle) * 0.3, 0.46, Math.sin(angle) * 0.3);
      petal.lookAt(0, 0.46, 0);
      petal.rotateX(Math.PI / 2);
      group.add(petal);
    }
    return;
  }

  if (
    entityType.includes('shard')
    || entityType.includes('sigil')
    || entityType.includes('vent')
    || entityType.includes('cluster')
  ) {
    const shard = new THREE.Mesh(getCachedGeometry('OctahedronGeometry', 0.28, 0), bodyMaterial);
    shard.position.y = 0.5;
    group.add(shard);
    const small = new THREE.Mesh(getCachedGeometry('OctahedronGeometry', 0.13, 0), accentMaterial);
    small.position.set(0.18, 0.72, -0.06);
    group.add(small);
    return;
  }

  if (entityType.includes('wisp') || entityType.includes('knot') || entityType.includes('comet')) {
    const head = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.2, 14, 14), bodyMaterial);
    head.position.y = 0.54;
    group.add(head);
    const tail = new THREE.Mesh(getCachedGeometry('ConeGeometry', 0.12, 0.5, 8), accentMaterial);
    tail.position.set(0, 0.22, -0.16);
    tail.rotation.x = Math.PI;
    group.add(tail);
    return;
  }

  const orb = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.26, 16, 16), bodyMaterial);
  orb.position.y = 0.46;
  group.add(orb);

  const orbitMaterial = makeMaterial('#ffffff', materials, { emissive: '#ffffff', emissiveIntensity: 0.5 });
  for (let index = 0; index < 3; index += 1) {
    const spark = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.05, 8, 8), orbitMaterial);
    const angle = (Math.PI * 2 * index) / 3 + Math.PI / 6;
    spark.position.set(Math.cos(angle) * 0.22, 0.52, Math.sin(angle) * 0.22);
    group.add(spark);
  }
}

function buildRangerBlob(
  group: THREE.Group,
  materials: THREE.Material[],
  options: ActorMeshOptions,
): void {
  const hoodOuterMaterial = makeMaterial('#2f6f3e', materials, {
    emissive: '#1f4d2a',
    emissiveIntensity: 0.14,
  });
  const hoodInnerMaterial = makeMaterial('#18311f', materials, {
    roughness: 0.8,
    metalness: 0.03,
  });
  const faceMaterial = makeMaterial(options.color || '#6cc04a', materials, {
    roughness: 0.88,
    metalness: 0.02,
  });
  const trimMaterial = makeMaterial('#88c057', materials, {
    emissive: '#4d7c0f',
    emissiveIntensity: 0.12,
  });
  const eyeMaterial = makeMaterial('#1a1a1a', materials, {
    emissive: '#1a1a1a',
    emissiveIntensity: 0.05,
    roughness: 0.9,
  });
  const baseGlowMaterial = makeMaterial(options.color || '#6cc04a', materials, {
    emissive: options.color || '#6cc04a',
    emissiveIntensity: 0.22,
    roughness: 0.68,
    metalness: 0.05,
  });

  const body = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.31, 24, 20), hoodOuterMaterial);
  body.position.set(0, 0.34, 0);
  body.scale.set(1.05, 0.86, 1.02);
  group.add(body);

  const hoodBack = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.33, 24, 20), hoodOuterMaterial);
  hoodBack.position.set(0, 0.54, -0.03);
  hoodBack.scale.set(1, 1.08, 0.94);
  group.add(hoodBack);

  const hoodPeak = new THREE.Mesh(getCachedGeometry('ConeGeometry', 0.22, 0.42, 18), hoodOuterMaterial);
  hoodPeak.position.set(0, 0.82, -0.02);
  hoodPeak.rotation.x = -0.16;
  group.add(hoodPeak);

  const hoodInner = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.24, 18, 16), hoodInnerMaterial);
  hoodInner.position.set(0, 0.57, 0.14);
  hoodInner.scale.set(1, 0.78, 0.72);
  group.add(hoodInner);

  const face = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.19, 20, 16), faceMaterial);
  face.position.set(0, 0.58, 0.25);
  face.scale.set(1.22, 0.56, 0.38);
  group.add(face);

  const leftEye = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.032, 10, 10), eyeMaterial);
  const rightEye = leftEye.clone();
  leftEye.position.set(-0.085, 0.585, 0.33);
  rightEye.position.set(0.085, 0.585, 0.33);
  group.add(leftEye);
  group.add(rightEye);

  const leftCheek = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.18, 16, 14), hoodOuterMaterial);
  const rightCheek = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.18, 16, 14), hoodOuterMaterial);
  leftCheek.position.set(-0.18, 0.53, 0.08);
  rightCheek.position.set(0.18, 0.53, 0.08);
  leftCheek.scale.set(0.7, 1.1, 0.82);
  rightCheek.scale.copy(leftCheek.scale);
  group.add(leftCheek);
  group.add(rightCheek);

  const leftLap = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.19, 16, 14), hoodOuterMaterial);
  const rightLap = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.19, 16, 14), hoodOuterMaterial);
  leftLap.position.set(-0.12, 0.31, 0.16);
  rightLap.position.set(0.12, 0.31, 0.16);
  leftLap.scale.set(0.72, 1.08, 0.55);
  rightLap.scale.copy(leftLap.scale);
  leftLap.rotation.z = 0.5;
  rightLap.rotation.z = -0.5;
  group.add(leftLap);
  group.add(rightLap);

  const trim = new THREE.Mesh(getCachedGeometry('TorusGeometry', 0.23, 0.038, 10, 24, Math.PI), trimMaterial);
  trim.position.set(0, 0.14, 0.15);
  trim.rotation.z = Math.PI;
  trim.rotation.x = -0.24;
  group.add(trim);

  const knotCenter = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.045, 12, 12), trimMaterial);
  knotCenter.position.set(0, 0.135, 0.21);
  group.add(knotCenter);

  for (const side of [-1, 1] as const) {
    const knotLoop = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.052, 12, 12), trimMaterial);
    knotLoop.position.set(side * 0.055, 0.135, 0.21);
    knotLoop.scale.set(0.95, 0.7, 0.45);
    group.add(knotLoop);

    const ribbon = new THREE.Mesh(getCachedGeometry('CapsuleGeometry', 0.022, 0.16, 4, 10), trimMaterial);
    ribbon.position.set(side * 0.045, 0.04, 0.2);
    ribbon.rotation.z = side * 0.2;
    ribbon.rotation.x = 0.08;
    group.add(ribbon);
  }

  const baseGlow = new THREE.Mesh(getCachedGeometry('CylinderGeometry', 0.27, 0.31, 0.08, 24), baseGlowMaterial);
  baseGlow.position.set(0, 0.05, 0);
  group.add(baseGlow);
}


function addHeadAccessory(
  group: THREE.Group,
  materials: THREE.Material[],
  accessory?: string,
): void {
  if (!accessory) {
    return;
  }

  if (accessory === 'hood') {
    const hood = new THREE.Mesh(
      getCachedGeometry('SphereGeometry', 0.22, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      makeMaterial('#115e59', materials),
    );
    hood.position.set(0, 0.62, 0);
    group.add(hood);
    return;
  }

  if (accessory === 'wizard_hat') {
    const hat = new THREE.Mesh(getCachedGeometry('ConeGeometry', 0.18, 0.36, 12), makeMaterial('#4338ca', materials));
    hat.position.set(0, 0.78, 0);
    group.add(hat);
    const brim = new THREE.Mesh(getCachedGeometry('CylinderGeometry', 0.24, 0.24, 0.03, 16), makeMaterial('#312e81', materials));
    brim.position.set(0, 0.58, 0);
    group.add(brim);
    return;
  }

  if (accessory === 'helm') {
    const helm = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.22, 12, 12), makeMaterial('#64748b', materials));
    helm.position.set(0, 0.62, 0);
    group.add(helm);
    return;
  }

  if (accessory === 'horns') {
    for (const side of [-1, 1] as const) {
      const horn = new THREE.Mesh(getCachedGeometry('ConeGeometry', 0.05, 0.24, 6), makeMaterial('#92400e', materials));
      horn.position.set(side * 0.16, 0.76, -0.02);
      horn.rotation.z = side * 0.5;
      group.add(horn);
    }
  }
}

function addHeldAccessory(
  group: THREE.Group,
  materials: THREE.Material[],
  accessory?: string,
): void {
  if (!accessory) {
    return;
  }

  if (accessory === 'bow') {
    const bow = new THREE.Mesh(getCachedGeometry('TorusGeometry', 0.14, 0.02, 8, 18, Math.PI), makeMaterial('#86efac', materials));
    bow.position.set(0.24, 0.42, 0);
    bow.rotation.z = Math.PI / 2;
    group.add(bow);
    return;
  }

  if (accessory === 'staff') {
    const shaft = new THREE.Mesh(getCachedGeometry('CylinderGeometry', 0.02, 0.02, 0.42, 8), makeMaterial('#e2e8f0', materials));
    shaft.position.set(0.24, 0.42, 0);
    shaft.rotation.z = 0.15;
    group.add(shaft);
    const orb = new THREE.Mesh(getCachedGeometry('SphereGeometry', 0.05, 10, 10), makeMaterial('#c4b5fd', materials, { emissive: '#c4b5fd', emissiveIntensity: 0.45 }));
    orb.position.set(0.27, 0.64, 0);
    group.add(orb);
    return;
  }

  if (accessory === 'shield') {
    const shield = new THREE.Mesh(getCachedGeometry('BoxGeometry', 0.16, 0.22, 0.06), makeMaterial('#94a3b8', materials));
    shield.position.set(0.23, 0.4, 0);
    group.add(shield);
    return;
  }

  if (accessory === 'sword') {
    const blade = new THREE.Mesh(getCachedGeometry('BoxGeometry', 0.04, 0.34, 0.04), makeMaterial('#e2e8f0', materials));
    blade.position.set(0.24, 0.48, 0);
    blade.rotation.z = -0.35;
    group.add(blade);
    const hilt = new THREE.Mesh(getCachedGeometry('BoxGeometry', 0.12, 0.03, 0.05), makeMaterial('#854d0e', materials));
    hilt.position.set(0.18, 0.34, 0);
    hilt.rotation.z = -0.35;
    group.add(hilt);
  }
}

function parseAccessories(accessoriesJson?: string): Accessories {
  if (!accessoriesJson) {
    return {};
  }
  try {
    const parsed = JSON.parse(accessoriesJson) as { head?: unknown; held?: unknown };
    return {
      head: typeof parsed.head === 'string' ? parsed.head : undefined,
      held: typeof parsed.held === 'string' ? parsed.held : undefined,
    };
  } catch {
    return {};
  }
}

function makeMaterial(
  color: string,
  materials: THREE.Material[],
  overrides?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.15,
    transparent: true,
    ...overrides,
  });
  materials.push(material);
  return material;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();

function getCachedGeometry<
  T extends
  | 'SphereGeometry'
  | 'TorusGeometry'
  | 'ConeGeometry'
  | 'OctahedronGeometry'
  | 'CapsuleGeometry'
  | 'CylinderGeometry'
  | 'BoxGeometry'
>(type: T, ...args: any[]): THREE.BufferGeometry {
  const key = `${type}-${args.join('-')}`;
  let geo = geometryCache.get(key);
  if (!geo) {
    geo = new (THREE[type] as any)(...args) as THREE.BufferGeometry;
    geometryCache.set(key, geo);
  }
  return geo!;
}
