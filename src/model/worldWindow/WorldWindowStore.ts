import type { PlacedMapScene, WorldWindowBounds, WorldWindowSnapshot } from '../gamestate/GameState';

export function computeWorldWindowBounds(scenes: readonly PlacedMapScene[]): WorldWindowBounds | null {
  if (scenes.length === 0) {
    return null;
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const scene of scenes) {
    minX = Math.min(minX, scene.originX);
    minY = Math.min(minY, scene.originY);
    maxX = Math.max(maxX, scene.originX + Math.max(0, scene.width - 1));
    maxY = Math.max(maxY, scene.originY + Math.max(0, scene.height - 1));
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}

function findAnchorScene(scenes: readonly PlacedMapScene[]): PlacedMapScene | null {
  return scenes.find((scene) => scene.role === 'current') ?? null;
}

export function adoptWorldWindowAnchorScene(
  scenes: readonly PlacedMapScene[],
  anchorSceneId: string | null,
  options?: { preferAnchorSceneId?: boolean },
): { scenes: PlacedMapScene[]; anchorSceneId: string | null } {
  if (scenes.length === 0) {
    return { scenes: [], anchorSceneId: null };
  }
  const preferAnchorSceneId = options?.preferAnchorSceneId === true;
  if (preferAnchorSceneId && anchorSceneId && scenes.some((scene) => scene.sceneId === anchorSceneId)) {
    return {
      anchorSceneId,
      scenes: scenes.map((scene) => ({
        ...scene,
        role: scene.sceneId === anchorSceneId ? 'current' : 'adjacent',
      })),
    };
  }
  const explicitCurrent = findAnchorScene(scenes);
  if (explicitCurrent) {
    const nextAnchorSceneId = explicitCurrent.sceneId;
    return {
      anchorSceneId: nextAnchorSceneId,
      scenes: scenes.map((scene) => ({
        ...scene,
        role: scene.sceneId === nextAnchorSceneId ? 'current' : 'adjacent',
      })),
    };
  }
  if (anchorSceneId && scenes.some((scene) => scene.sceneId === anchorSceneId)) {
    return {
      anchorSceneId,
      scenes: scenes.map((scene) => ({
        ...scene,
        role: scene.sceneId === anchorSceneId ? 'current' : 'adjacent',
      })),
    };
  }
  const fallbackAnchor = [...scenes].sort((left, right) => left.sceneId.localeCompare(right.sceneId))[0] ?? null;
  if (!fallbackAnchor) {
    return { scenes: [], anchorSceneId: null };
  }
  const nextAnchorSceneId = fallbackAnchor.sceneId;
  return {
    anchorSceneId: nextAnchorSceneId,
    scenes: scenes.map((scene) => ({
      ...scene,
      role: scene.sceneId === nextAnchorSceneId ? 'current' : 'adjacent',
    })),
  };
}

export class WorldWindowStore {
  private anchorSceneId: string | null = null;

  public reset(): void {
    this.anchorSceneId = null;
  }

  public ingest(scenes: readonly PlacedMapScene[]): WorldWindowSnapshot {
    const normalized = adoptWorldWindowAnchorScene(scenes, this.anchorSceneId);
    this.anchorSceneId = normalized.anchorSceneId;
    const bounds = computeWorldWindowBounds(normalized.scenes);
    return {
      scenes: normalized.scenes,
      bounds,
    };
  }
}
