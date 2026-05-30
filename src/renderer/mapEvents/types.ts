export interface PointPayload {
  x?: number;
  y?: number;
}

export interface ChainAnimationPayload {
  bounces?: string[];
  points?: PointPayload[];
}

export interface ExplosionAnimationPayload {
  x?: number;
  y?: number;
  radius?: number;
}

export interface SmiteAnimationPayload {
  x?: number;
  y?: number;
}

export interface LineShotAnimationPayload {
  fromX?: number;
  fromY?: number;
  toX?: number;
  toY?: number;
}

export interface YellowFlashAnimationPayload {
  tiles?: PointPayload[];
}

export interface StrikeAnimationPayload {
  x?: number;
  y?: number;
  source?: PointPayload;
  tiles?: PointPayload[];
  rotation?: number;
  widthTiles?: number;
  depthTiles?: number;
  color?: string;
  durationMs?: number;
}

export interface DashTrailAnimationPayload {
  from?: PointPayload;
  to?: PointPayload;
  tiles?: PointPayload[];
  rotation?: number;
  color?: string;
  durationMs?: number;
}

export interface SkillCastStartPayload {
  skillId?: string;
  targetX?: number;
  targetY?: number;
  resolveTick?: number;
}

export interface WildfireTilePayload {
  x?: number;
  y?: number;
}

export interface WildfireSpreadPayload {
  tiles?: WildfireTilePayload[];
}
