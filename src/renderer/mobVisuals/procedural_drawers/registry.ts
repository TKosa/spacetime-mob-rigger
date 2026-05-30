import {
  drawBlobArcherProcedural,
  drawBlobClericProcedural,
  drawBlobCrystalKnightProcedural,
  drawBlobCrystalWizardProcedural,
  drawBlobKnightProcedural,
  drawBlobMageProcedural,
  drawBlobPaladinProcedural,
  drawBlobRogueProcedural,
  drawBlobSlimeProcedural,
  drawBlobWarlockProcedural,
} from './blobMobs';
import {
  drawCoralBloomProcedural,
  drawCrimsonSunProcedural,
  drawFrostShardProcedural,
  drawPrismHaloProcedural,
  drawSolarFloretProcedural,
  drawVoidEyeProcedural,
} from './elementalMobs';
import { drawTotemGolemProcedural } from './totemGolemMob';

export type ProceduralMobDrawFn = (
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation?: number
) => void;

// Legacy fallback path. New production mobs should export a MobAppearanceSheet
// and be registered in appearanceRegistry.ts instead.
const PROCEDURAL_MOB_DRAWERS: Record<string, ProceduralMobDrawFn> = {
  triangle: drawBlobMageProcedural,
  zombie: drawBlobSlimeProcedural,
  warrior: drawBlobKnightProcedural,
  ranger: drawBlobArcherProcedural,
  cleric: drawBlobClericProcedural,
  rogue: drawBlobRogueProcedural,
  paladin: drawBlobPaladinProcedural,
  warlock: drawBlobWarlockProcedural,
  crystal_knight: drawBlobCrystalKnightProcedural,
  crystal_wizard: drawBlobCrystalWizardProcedural,
  crimson_sun: drawCrimsonSunProcedural,
  prism_halo: drawPrismHaloProcedural,
  void_eye: drawVoidEyeProcedural,
  solar_floret: drawSolarFloretProcedural,
  frost_shard: drawFrostShardProcedural,
  coral_bloom: drawCoralBloomProcedural,
  totem_golem: drawTotemGolemProcedural,
};

export const PROCEDURAL_ENTITY_TYPES = Object.keys(PROCEDURAL_MOB_DRAWERS);

export function isProceduralMobType(entityType: string): boolean {
  return entityType in PROCEDURAL_MOB_DRAWERS;
}

export function drawProceduralMobType(
  entityType: string,
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  spriteSize: number,
  rotation: number
): void {
  const draw = PROCEDURAL_MOB_DRAWERS[entityType];
  if (!draw) {
    return;
  }
  draw(ctx, centerX, centerY, spriteSize, 1, rotation);
}
