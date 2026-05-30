import * as THREE from 'three';
import { createActorMesh } from '../3d/assets/actors';

export const BAKED_MOB_FACING_ANGLES = [0, 60, 90, 120, 180, 240, 270, 300] as const;
export type BakedMobFacingAngle = (typeof BAKED_MOB_FACING_ANGLES)[number];
export type BakedMobSpriteSet = Record<BakedMobFacingAngle, CanvasImageSource>;
export type BakedMobProfileSprite = CanvasImageSource;

const BAKED_MOB_SPRITE_CACHE_BASE_SIZE = 128;
const BAKED_MOB_SPRITE_CACHE_VERSION = 3;
const BAKED_MOB_SPRITE_CACHE_KEY_PREFIX = `mmo:bakedMobSprites:v${BAKED_MOB_SPRITE_CACHE_VERSION}:`;
const BAKED_MOB_PROFILE_CACHE_KEY_PREFIX = `mmo:bakedMobProfile:v${BAKED_MOB_SPRITE_CACHE_VERSION}:`;
const PROFILE_FACING_ANGLE: BakedMobFacingAngle = 180;
const PROFILE_FRAME_FILL = 0.985;
const PROFILE_MIN_DISTANCE = 0.6;
const PROFILE_DISTANCE_PADDING = 0.05;

const bakedMobSpriteCache = new Map<string, BakedMobSpriteSet>();
const bakedMobSpriteHydrationInFlight = new Set<string>();
const bakedMobProfileCache = new Map<string, BakedMobProfileSprite>();
const bakedMobProfileHydrationInFlight = new Set<string>();
let offscreenRenderer: THREE.WebGLRenderer | null = null;
let offscreenScene: THREE.Scene | null = null;
let offscreenCamera: THREE.PerspectiveCamera | null = null;
let currentRendererSize = 0;

interface PersistedBakedMobSpriteSet {
  readonly baseSize: number;
  readonly frames: Record<string, string>;
}

interface PersistedBakedMobProfileSprite {
  readonly baseSize: number;
  readonly frame: string;
}

function dataUrlBase64ByteLength(dataUrl: string): number {
  const marker = 'base64,';
  const markerIndex = dataUrl.indexOf(marker);
  if (markerIndex < 0) return 0;
  const base64 = dataUrl.slice(markerIndex + marker.length);
  if (base64.length === 0) return 0;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function logPersistedPngSizes(cacheKey: string, payload: PersistedBakedMobSpriteSet): void {
  const stats: Record<string, number> = { total: 0 };
  for (let i = 0; i < BAKED_MOB_FACING_ANGLES.length; i += 1) {
    const angle = BAKED_MOB_FACING_ANGLES[i];
    const key = String(angle);
    const bytes = dataUrlBase64ByteLength(payload.frames[key] ?? '');
    stats[`facing_${key}`] = bytes;
    stats.total += bytes;
  }
  // eslint-disable-next-line no-console
  console.log(`[BakedMobSpriteRenderer] persisted PNG bytes for ${cacheKey}`, stats);
}

function normalizeRotation(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function shortestAngleDelta(a: number, b: number): number {
  let delta = normalizeRotation(a) - normalizeRotation(b);
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return Math.abs(delta);
}

export function nearestBakedMobFacingAngle(rotation: number): BakedMobFacingAngle {
  let nearest: BakedMobFacingAngle = BAKED_MOB_FACING_ANGLES[0];
  let best = shortestAngleDelta(rotation, nearest);
  for (let i = 1; i < BAKED_MOB_FACING_ANGLES.length; i += 1) {
    const candidate = BAKED_MOB_FACING_ANGLES[i];
    const distance = shortestAngleDelta(rotation, candidate);
    if (distance < best) {
      best = distance;
      nearest = candidate;
    }
  }
  return nearest;
}

function initOffscreenRenderer(size: number): void {
  if (offscreenRenderer) {
    if (currentRendererSize !== size) {
      offscreenRenderer.setSize(size, size);
      currentRendererSize = size;
    }
    return;
  }

  currentRendererSize = size;
  offscreenRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  offscreenRenderer.setSize(size, size);
  offscreenRenderer.setPixelRatio(1);
  offscreenRenderer.setClearColor(0x000000, 0);

  offscreenScene = new THREE.Scene();

  const ambientLight = new THREE.HemisphereLight('#ffffff', '#444455', 1.0);
  ambientLight.position.set(0, 5, 0);
  offscreenScene.add(ambientLight);

  const mainLight = new THREE.DirectionalLight('#ffffff', 1.8);
  mainLight.position.set(3, 8, 5);
  offscreenScene.add(mainLight);

  offscreenCamera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  offscreenCamera.position.set(0, 0.9, 4.2);
  offscreenCamera.lookAt(0, 0.4, 0);
}

function getCacheScale(): number {
  if (typeof window === 'undefined' || !Number.isFinite(window.devicePixelRatio)) {
    return 1;
  }
  return Math.max(1, Math.ceil(window.devicePixelRatio));
}

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function persistedCacheKey(cacheKey: string): string {
  return `${BAKED_MOB_SPRITE_CACHE_KEY_PREFIX}${cacheKey}`;
}

function persistedProfileCacheKey(cacheKey: string): string {
  return `${BAKED_MOB_PROFILE_CACHE_KEY_PREFIX}${cacheKey}`;
}

function readPersistedSpriteSet(cacheKey: string): PersistedBakedMobSpriteSet | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(persistedCacheKey(cacheKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedBakedMobSpriteSet;
    if (!parsed || typeof parsed.baseSize !== 'number' || !parsed.frames || typeof parsed.frames !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readPersistedProfileSprite(cacheKey: string): PersistedBakedMobProfileSprite | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(persistedProfileCacheKey(cacheKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedBakedMobProfileSprite;
    if (!parsed || typeof parsed.baseSize !== 'number' || typeof parsed.frame !== 'string' || parsed.frame.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writePersistedSpriteSet(cacheKey: string, payload: PersistedBakedMobSpriteSet): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(persistedCacheKey(cacheKey), JSON.stringify(payload));
  } catch {
    // Ignore quota/security failures; memory cache still works.
  }
}

function writePersistedProfileSprite(cacheKey: string, payload: PersistedBakedMobProfileSprite): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(persistedProfileCacheKey(cacheKey), JSON.stringify(payload));
  } catch {
    // Ignore quota/security failures; memory cache still works.
  }
}

function clearPersistedSpriteSet(cacheKey: string): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(persistedCacheKey(cacheKey));
  } catch {
    // Ignore storage failures.
  }
}

function clearPersistedProfileSprite(cacheKey: string): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(persistedProfileCacheKey(cacheKey));
  } catch {
    // Ignore storage failures.
  }
}

function hydrateSpriteSetFromPersisted(cacheKey: string, payload: PersistedBakedMobSpriteSet): void {
  if (bakedMobSpriteHydrationInFlight.has(cacheKey)) return;
  bakedMobSpriteHydrationInFlight.add(cacheKey);

  const entries = BAKED_MOB_FACING_ANGLES.map((angle) => ({
    angle,
    dataUrl: payload.frames[String(angle)],
  })).filter((entry) => typeof entry.dataUrl === 'string' && entry.dataUrl.length > 0);

  if (entries.length !== BAKED_MOB_FACING_ANGLES.length) {
    bakedMobSpriteHydrationInFlight.delete(cacheKey);
    clearPersistedSpriteSet(cacheKey);
    return;
  }

  const hydratedSet = {} as BakedMobSpriteSet;
  let remaining = entries.length;
  let failed = false;

  for (const entry of entries) {
    const image = new Image();
    image.onload = () => {
      if (failed) return;
      hydratedSet[entry.angle] = image;
      remaining -= 1;
      if (remaining === 0) {
        bakedMobSpriteCache.set(cacheKey, hydratedSet);
        bakedMobSpriteHydrationInFlight.delete(cacheKey);
      }
    };
    image.onerror = () => {
      failed = true;
      bakedMobSpriteHydrationInFlight.delete(cacheKey);
      clearPersistedSpriteSet(cacheKey);
    };
    image.src = entry.dataUrl;
  }
}

function hydrateProfileSpriteFromPersisted(cacheKey: string, payload: PersistedBakedMobProfileSprite): void {
  if (bakedMobProfileHydrationInFlight.has(cacheKey)) return;
  bakedMobProfileHydrationInFlight.add(cacheKey);
  const image = new Image();
  image.onload = () => {
    bakedMobProfileCache.set(cacheKey, image);
    bakedMobProfileHydrationInFlight.delete(cacheKey);
  };
  image.onerror = () => {
    bakedMobProfileHydrationInFlight.delete(cacheKey);
    clearPersistedProfileSprite(cacheKey);
  };
  image.src = payload.frame;
}

function profileRenderCameraForObject(object: THREE.Object3D): THREE.PerspectiveCamera {
  if (!offscreenCamera) {
    throw new Error('Offscreen camera not initialized');
  }

  const bounds = new THREE.Box3().setFromObject(object);
  if (bounds.isEmpty()) {
    const fallback = offscreenCamera.clone();
    fallback.position.set(0, 0.44, 4.2);
    fallback.lookAt(0, 0.44, 0);
    fallback.updateProjectionMatrix();
    return fallback;
  }

  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  bounds.getCenter(center);
  bounds.getSize(size);

  const halfWidth = Math.max(size.x * 0.5, 0.001);
  const halfHeight = Math.max(size.y * 0.5, 0.001);
  const halfDepth = Math.max(size.z * 0.5, 0);

  const camera = offscreenCamera.clone();
  const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
  const tanVerticalHalfFov = Math.tan(verticalHalfFov);
  const tanHorizontalHalfFov = tanVerticalHalfFov * camera.aspect;

  const distanceForHeight = halfHeight / (tanVerticalHalfFov * PROFILE_FRAME_FILL);
  const distanceForWidth = halfWidth / (tanHorizontalHalfFov * PROFILE_FRAME_FILL);
  const fitDistance = Math.max(distanceForHeight, distanceForWidth);
  const distance = Math.max(PROFILE_MIN_DISTANCE, fitDistance + halfDepth + PROFILE_DISTANCE_PADDING);

  camera.position.set(center.x, center.y, center.z + distance);
  camera.lookAt(center);
  return camera;
}

function applyFacing(group: THREE.Group, angle: BakedMobFacingAngle): void {
  group.rotation.y = (-angle * Math.PI) / 180 + Math.PI;
}

function disposeBundleMaterials(bundle: { materials: THREE.Material[] }): void {
  for (const mat of bundle.materials) {
    if (Array.isArray(mat)) {
      mat.forEach((material) => material.dispose());
    } else {
      mat.dispose();
    }
  }
}

export function getOrCreateBakedMobSpriteSet(
  entityType: string,
  color: string,
  accessoriesJson?: string,
  pose: 'idle' | 'jumping' = 'idle',
): BakedMobSpriteSet | null {
  const normalizedEntityType = entityType.toLowerCase();
  const cacheScale = getCacheScale();
  const cacheKey = `${normalizedEntityType}::${color}::${accessoriesJson ?? ''}::${pose}::${cacheScale}`;

  const existing = bakedMobSpriteCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const persisted = readPersistedSpriteSet(cacheKey);
  if (persisted) {
    hydrateSpriteSetFromPersisted(cacheKey, persisted);
    return null;
  }

  if (typeof document === 'undefined') {
    return null;
  }

  const baseSize = BAKED_MOB_SPRITE_CACHE_BASE_SIZE * cacheScale;
  initOffscreenRenderer(baseSize);

  const bundle = createActorMesh({
    kind: 'mob',
    entityType: normalizedEntityType,
    color,
    accessoriesJson,
    pose,
  });
  offscreenScene!.add(bundle.group);

  const spriteSet = {} as BakedMobSpriteSet;
  const persistedFrames: Record<string, string> = {};
  for (let i = 0; i < BAKED_MOB_FACING_ANGLES.length; i += 1) {
    const angle = BAKED_MOB_FACING_ANGLES[i];
    applyFacing(bundle.group, angle);

    offscreenRenderer!.clear();
    offscreenRenderer!.render(offscreenScene!, offscreenCamera!);

    const canvas = document.createElement('canvas');
    canvas.width = baseSize;
    canvas.height = baseSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      continue;
    }
    ctx.drawImage(offscreenRenderer!.domElement, 0, 0);
    spriteSet[angle] = canvas;
    persistedFrames[String(angle)] = canvas.toDataURL('image/png');
  }

  offscreenScene!.remove(bundle.group);
  disposeBundleMaterials(bundle);

  bakedMobSpriteCache.set(cacheKey, spriteSet);
  const persistedPayload = {
    baseSize,
    frames: persistedFrames,
  };
  writePersistedSpriteSet(cacheKey, persistedPayload);
  logPersistedPngSizes(cacheKey, persistedPayload);
  return spriteSet;
}

export function getOrCreateBakedMobProfileSprite(
  entityType: string,
  color: string,
  accessoriesJson?: string,
  pose: 'idle' | 'jumping' = 'idle',
): BakedMobProfileSprite | null {
  const normalizedEntityType = entityType.toLowerCase();
  const cacheScale = getCacheScale();
  const cacheKey = `${normalizedEntityType}::${color}::${accessoriesJson ?? ''}::${pose}::${cacheScale}`;

  const existing = bakedMobProfileCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const persisted = readPersistedProfileSprite(cacheKey);
  if (persisted) {
    hydrateProfileSpriteFromPersisted(cacheKey, persisted);
    return null;
  }

  if (typeof document === 'undefined') {
    return null;
  }

  const baseSize = BAKED_MOB_SPRITE_CACHE_BASE_SIZE * cacheScale;
  initOffscreenRenderer(baseSize);

  const bundle = createActorMesh({
    kind: 'mob',
    entityType: normalizedEntityType,
    color,
    accessoriesJson,
    pose,
  });
  offscreenScene!.add(bundle.group);
  applyFacing(bundle.group, PROFILE_FACING_ANGLE);

  offscreenRenderer!.clear();
  offscreenRenderer!.render(offscreenScene!, profileRenderCameraForObject(bundle.group));

  const canvas = document.createElement('canvas');
  canvas.width = baseSize;
  canvas.height = baseSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    offscreenScene!.remove(bundle.group);
    disposeBundleMaterials(bundle);
    return null;
  }
  ctx.drawImage(offscreenRenderer!.domElement, 0, 0);

  offscreenScene!.remove(bundle.group);
  disposeBundleMaterials(bundle);

  const dataUrl = canvas.toDataURL('image/png');
  const persistedPayload = { baseSize, frame: dataUrl };
  bakedMobProfileCache.set(cacheKey, canvas);
  writePersistedProfileSprite(cacheKey, persistedPayload);

  const profileBytes = dataUrlBase64ByteLength(dataUrl);
  // eslint-disable-next-line no-console
  console.log(`[BakedMobSpriteRenderer] persisted profile PNG bytes for ${cacheKey}`, {
    total: profileBytes,
    profile: profileBytes,
  });

  return canvas;
}
