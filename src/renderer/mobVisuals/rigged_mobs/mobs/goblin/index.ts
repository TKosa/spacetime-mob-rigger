import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../../../spriteSheets';
import {
  defineSkeleton,
  drawSkeletonParts,
  makeColorOverrideProxy,
  projectSkeleton,
  type JointDef,
  type PartDef,
  type PartRenderer,
  type PoserRigHandle,
  type ProjectedPart,
  type RigPose,
  type StandardBipedJoint,
} from '../../rigs/biped';
import { computeBipedActionPose } from '../../rigs/gaits';
import { beginHeadFill, computeEarTwitch, type GoblinHeadDeps } from './facing/common';
import { drawGoblinHeadEast, drawGoblinEarEast } from './facing/east';
import { drawGoblinHeadNorth, drawGoblinEarNorthSouth } from './facing/north';
import { drawGoblinHeadSouth } from './facing/south';

const TWO_PI = Math.PI * 2;
const GOBLIN_CYCLE_SECONDS = 0.55;
const SHADOW_RADIUS_Y = 14;
const BASE_BODY_Y_OFFSET = -26 - SHADOW_RADIUS_Y;
const BODY_EXTRA_LIFT_Y = -25;
const BODY_Y_OFFSET = BASE_BODY_Y_OFFSET + BODY_EXTRA_LIFT_Y;
const SHADOW_CENTER_Y = 94 + BASE_BODY_Y_OFFSET;

type Facing = RenderFrameParams['facing'];
type SheetAction = RenderFrameParams['action'];

type GoblinJoint =
  | StandardBipedJoint
  | 'sack_front'
  | 'loin_back'
  | 'left_ear'
  | 'right_ear'
  | 'left_knee_cap'
  | 'right_knee_cap';
type GoblinPart =
  | 'torso'
  | 'head'
  | 'sack_front'
  | 'loin_back'
  | 'left_ear'
  | 'right_ear'
  | 'left_upper_arm'
  | 'left_lower_arm'
  | 'right_upper_arm'
  | 'right_lower_arm'
  | 'left_hand'
  | 'right_hand'
  | 'left_knee_cap'
  | 'right_knee_cap'
  | 'left_upper_leg'
  | 'left_lower_leg'
  | 'right_upper_leg'
  | 'right_lower_leg';

interface GoblinFrame {
  readonly phase: number;
  readonly action: SheetAction;
}

const SKIN_LIGHT = '#a3e635';
const SKIN_DARK = '#3f6212';
const SKIN_OUTLINE = '#14532d';
const SACK_LIGHT = '#92400e';
const SACK_DARK = '#451a03';
const SACK_OUTLINE = '#291402';
const LOIN_LIGHT = '#57534e';
const LOIN_DARK = '#1c1917';
const HAND_COLOR = '#f1f5f9';
const EYE_BLACK = '#000000';
const EYE_GLOW = '#facc15';

const SKELETON = defineSkeleton<GoblinJoint, GoblinPart>({
  joints: [
    { id: 'torso', position: { x: 0, y: 30, z: 0 } },
    { id: 'head', parentId: 'torso', position: { x: 0, y: -50, z: 0 } },
    { id: 'left_ear', parentId: 'head', position: { x: -22, y: -8, z: 6 } },
    { id: 'right_ear', parentId: 'head', position: { x: 22, y: -8, z: 6 } },
    { id: 'sack_front', parentId: 'torso', position: { x: 0, y: -2, z: -12 } },
    { id: 'loin_back', parentId: 'torso', position: { x: 0, y: 18, z: -10 } },
    { id: 'left_shoulder', parentId: 'torso', position: { x: -22, y: -20, z: 8 } },
    { id: 'left_elbow', parentId: 'left_shoulder', position: { x: 0, y: 30, z: 0 } },
    { id: 'left_wrist', parentId: 'left_elbow', position: { x: 0, y: 30, z: 0 } },
    { id: 'right_shoulder', parentId: 'torso', position: { x: 22, y: -20, z: 8 } },
    { id: 'right_elbow', parentId: 'right_shoulder', position: { x: 0, y: 30, z: 0 } },
    { id: 'right_wrist', parentId: 'right_elbow', position: { x: 0, y: 30, z: 0 } },
    { id: 'left_hip', parentId: 'torso', position: { x: -12, y: 18, z: -4 } },
    { id: 'left_knee', parentId: 'left_hip', position: { x: 0, y: 32, z: 0 } },
    { id: 'left_knee_cap', parentId: 'left_knee', position: { x: 0, y: 0, z: -1 } },
    { id: 'right_hip', parentId: 'torso', position: { x: 12, y: 18, z: -4 } },
    { id: 'right_knee', parentId: 'right_hip', position: { x: 0, y: 32, z: 0 } },
    { id: 'right_knee_cap', parentId: 'right_knee', position: { x: 0, y: 0, z: -1 } },
  ],
  parts: [
    { id: 'torso', jointId: 'torso', depthBias: 0, sideScaleX: 0.76 },
    { id: 'head', jointId: 'head', depthBias: 0.03, sideScaleX: 0.84 },
    { id: 'left_ear', jointId: 'left_ear', depthBias: 0.14, sideScaleX: 1.12 },
    { id: 'right_ear', jointId: 'right_ear', depthBias: 0.14, sideScaleX: 1.12 },
    { id: 'sack_front', jointId: 'sack_front', depthBias: 0.28, sideScaleX: 0.9 },
    { id: 'loin_back', jointId: 'loin_back', depthBias: -0.34, sideScaleX: 1 },
    { id: 'left_upper_arm', jointId: 'left_shoulder', depthBias: 0.22, sideScaleX: 1.12 },
    { id: 'left_lower_arm', jointId: 'left_elbow', depthBias: 0.9, sideScaleX: 1.12 },
    { id: 'right_upper_arm', jointId: 'right_shoulder', depthBias: 0.22, sideScaleX: 1.12 },
    { id: 'right_lower_arm', jointId: 'right_elbow', depthBias: 0.9, sideScaleX: 1.12 },
    { id: 'left_hand', jointId: 'left_wrist', depthBias: 1.08, sideScaleX: 1.12 },
    { id: 'right_hand', jointId: 'right_wrist', depthBias: 1.08, sideScaleX: 1.12 },
    { id: 'left_upper_leg', jointId: 'left_hip', depthBias: 0.16, sideScaleX: 1.08 },
    { id: 'left_knee_cap', jointId: 'left_knee_cap', depthBias: 0.19, sideScaleX: 1.08 },
    { id: 'left_lower_leg', jointId: 'left_knee', depthBias: 0.17, sideScaleX: 1.08 },
    { id: 'right_upper_leg', jointId: 'right_hip', depthBias: 0.16, sideScaleX: 1.08 },
    { id: 'right_knee_cap', jointId: 'right_knee_cap', depthBias: 0.19, sideScaleX: 1.08 },
    { id: 'right_lower_leg', jointId: 'right_knee', depthBias: 0.17, sideScaleX: 1.08 },
  ],
});

function radialGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  light: string,
  dark: string,
): CanvasGradient {
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 1.2);
  grad.addColorStop(0, light);
  grad.addColorStop(1, dark);
  return grad;
}

function drawTorso(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = radialGradient(ctx, 0, 0, 28, SKIN_LIGHT, SKIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(2, 0, 30, 36, 0.18, 0, TWO_PI);
  } else {
    ctx.ellipse(0, 0, 32, 36, 0, 0, TWO_PI);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = radialGradient(ctx, 0, 18, 22, LOIN_LIGHT, LOIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 2;
  if (facing === 'east') {
    // Profile uses the dedicated loin_back part for cloth layering.
    return;
  }
  ctx.beginPath();
  ctx.moveTo(-28, 14);
  ctx.lineTo(28, 14);
  ctx.lineTo(22, 38);
  ctx.lineTo(0, 28);
  ctx.lineTo(-22, 38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawBackLoincloth(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = radialGradient(ctx, 0, 18, 22, LOIN_LIGHT, LOIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    // Single profile cloth layer that should read over the upper leg.
    // Keep profile nudge centralized so tuning is one translation value.
    const eastNudgeX = 19;
    const eastNudgeY = 0;
    ctx.save();
    ctx.translate(eastNudgeX, eastNudgeY);
    ctx.moveTo(-34, -4);
    ctx.lineTo(18, -4);
    ctx.lineTo(12, 20);
    ctx.lineTo(-18, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  } else {
    // Match legacy south/north silhouette exactly (translated by the loin_back joint).
    ctx.moveTo(-28, -4);
    ctx.lineTo(28, -4);
    ctx.lineTo(18, 22);
    ctx.lineTo(-18, 22);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
): void {
  const deps: GoblinHeadDeps = {
    twoPi: TWO_PI,
    radialGradient,
    palette: {
      skinLight: SKIN_LIGHT,
      skinDark: SKIN_DARK,
      outline: SKIN_OUTLINE,
      eyeBlack: EYE_BLACK,
      eyeGlow: EYE_GLOW,
    },
  };
  beginHeadFill(ctx, deps);
  if (facing === 'east') {
    drawGoblinHeadEast(ctx, deps);
    return;
  }
  if (facing === 'south') {
    drawGoblinHeadSouth(ctx, deps);
    return;
  }
  drawGoblinHeadNorth(ctx, deps);
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
  frame: GoblinFrame,
  side: 'left' | 'right',
): void {
  const deps: GoblinHeadDeps = {
    twoPi: TWO_PI,
    radialGradient,
    palette: {
      skinLight: SKIN_LIGHT,
      skinDark: SKIN_DARK,
      outline: SKIN_OUTLINE,
      eyeBlack: EYE_BLACK,
      eyeGlow: EYE_GLOW,
    },
  };
  const twitch = computeEarTwitch(frame, TWO_PI);
  ctx.fillStyle = radialGradient(ctx, 0, 0, 16, SKIN_LIGHT, SKIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 3;
  if (facing === 'east') {
    drawGoblinEarEast(ctx, deps, twitch);
  } else {
    drawGoblinEarNorthSouth(ctx, side, twitch);
  }
}

function drawSack(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
  frame: GoblinFrame,
): void {
  const phaseRad = frame.phase * TWO_PI;
  const bob =
    frame.action === 'moving'
      ? Math.sin(phaseRad * 2) * 2
      : Math.sin(phaseRad * 0.5);
  const sackCenterY = bob - 2;

  ctx.fillStyle = radialGradient(ctx, 0, sackCenterY, 19.2, SACK_LIGHT, SACK_DARK);
  ctx.strokeStyle = SACK_OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(-10, sackCenterY, 16, 16, 0, 0, TWO_PI);
  } else {
    ctx.ellipse(0, sackCenterY, 18, 19.2, 0, 0, TWO_PI);
  }
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-13.8, sackCenterY - 6);
    ctx.lineTo(-6.2, sackCenterY - 6);
  } else {
    ctx.moveTo(-4.8, sackCenterY - 6);
    ctx.lineTo(4.8, sackCenterY - 6);
  }
  ctx.stroke();
}

function drawArmSegment(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
): void {
  ctx.fillStyle = radialGradient(ctx, 0, length / 2, width, SKIN_LIGHT, SKIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-width / 2, 0, width, length, width / 2);
  ctx.fill();
  ctx.stroke();
}

function drawHand(ctx: CanvasRenderingContext2D, atY: number): void {
  ctx.fillStyle = HAND_COLOR;
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, atY);
  ctx.lineTo(-7, atY + 12);
  ctx.lineTo(0, atY + 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, atY);
  ctx.lineTo(7, atY + 12);
  ctx.lineTo(0, atY + 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, atY);
  ctx.lineTo(0, atY + 14);
  ctx.lineTo(2, atY + 2);
  ctx.fill();
  ctx.stroke();
}

function drawLegSegment(
  ctx: CanvasRenderingContext2D,
  length: number,
  width: number,
): void {
  ctx.fillStyle = radialGradient(ctx, 0, length / 2, width, SKIN_LIGHT, SKIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-width / 2, 0, width, length, width / 2);
  ctx.fill();
  ctx.stroke();
}

function drawFoot(ctx: CanvasRenderingContext2D, atY: number, facing: Facing): void {
  ctx.fillStyle = SKIN_DARK;
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(5, atY, 14, 7, 0, 0, TWO_PI);
  } else {
    ctx.ellipse(0, atY, 11, 8, 0, 0, TWO_PI);
  }
  ctx.fill();
  ctx.stroke();
}

function drawKneeCap(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = radialGradient(ctx, 0, 0, 8, SKIN_LIGHT, SKIN_DARK);
  ctx.strokeStyle = SKIN_OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(2, 0, 8, 6, 0.2, 0, TWO_PI);
  } else {
    ctx.ellipse(0, 0, 7, 6, 0, 0, TWO_PI);
  }
  ctx.fill();
  ctx.stroke();
}

const UPPER_ARM_LEN = 30;
const UPPER_ARM_W = 14;
const LOWER_ARM_LEN = 30;
const LOWER_ARM_W = 11;
const UPPER_LEG_LEN = 32;
const UPPER_LEG_W = 18;
const LOWER_LEG_LEN = 30;
const LOWER_LEG_W = 14;

const PART_RENDERERS: Partial<Record<GoblinPart, PartRenderer<GoblinPart, GoblinFrame>>> = {
  torso: (ctx, { facing }) => drawTorso(ctx, facing),
  head: (ctx, { facing }) => drawHead(ctx, facing),
  sack_front: (ctx, { facing, frame }) => drawSack(ctx, facing, frame),
  left_ear: (ctx, { facing, frame }) => drawEar(ctx, facing, frame, 'left'),
  right_ear: (ctx, { facing, frame }) => drawEar(ctx, facing, frame, 'right'),
  loin_back: (ctx, { facing }) => drawBackLoincloth(ctx, facing),
  left_upper_arm: (ctx) => drawArmSegment(ctx, UPPER_ARM_LEN, UPPER_ARM_W),
  right_upper_arm: (ctx) => drawArmSegment(ctx, UPPER_ARM_LEN, UPPER_ARM_W),
  left_lower_arm: (ctx) => drawArmSegment(ctx, LOWER_ARM_LEN, LOWER_ARM_W),
  right_lower_arm: (ctx) => drawArmSegment(ctx, LOWER_ARM_LEN, LOWER_ARM_W),
  left_hand: (ctx) => drawHand(ctx, 0),
  right_hand: (ctx) => drawHand(ctx, 0),
  left_upper_leg: (ctx) => drawLegSegment(ctx, UPPER_LEG_LEN, UPPER_LEG_W),
  left_knee_cap: (ctx, { facing }) => drawKneeCap(ctx, facing),
  right_upper_leg: (ctx) => drawLegSegment(ctx, UPPER_LEG_LEN, UPPER_LEG_W),
  right_knee_cap: (ctx, { facing }) => drawKneeCap(ctx, facing),
  left_lower_leg: (ctx, { facing }) => {
    drawLegSegment(ctx, LOWER_LEG_LEN, LOWER_LEG_W);
    drawFoot(ctx, LOWER_LEG_LEN + 2, facing);
  },
  right_lower_leg: (ctx, { facing }) => {
    drawLegSegment(ctx, LOWER_LEG_LEN, LOWER_LEG_W);
    drawFoot(ctx, LOWER_LEG_LEN + 2, facing);
  },
};

function computeGoblinPose(facing: Facing, action: SheetAction, phase: number) {
  void facing;
  return computeBipedActionPose(action, phase, 'goblin') as RigPose<GoblinJoint>;
}

function renderGoblinFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const pose = computeGoblinPose(facing, action, phase);
  const projected = projectSkeleton(SKELETON, facing, pose);

  ctx.save();
  ctx.scale(size / 200, size / 200);

  // shadow (kept anchored at feet)
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  const bobY = pose.rootPosition?.y ?? 0;
  const shadowScale = 1 - Math.abs(bobY) * 0.02;
  ctx.ellipse(0, SHADOW_CENTER_Y, 46 * shadowScale, SHADOW_RADIUS_Y * shadowScale, 0, 0, TWO_PI);
  ctx.fill();

  // body (lifted independently from shadow)
  ctx.save();
  ctx.translate(0, BODY_Y_OFFSET);
  drawSkeletonParts<GoblinPart, GoblinFrame>(
    ctx,
    projected,
    facing,
    PART_RENDERERS,
    { phase, action },
  );
  ctx.restore();

  ctx.restore();
}

export const goblinAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.7,
  footAnchorRatio: 0.44,
  hoverHitbox: {
    widthScale: 0.46,
    heightScale: 0.66,
    offsetYScale: -0.29,
  },
  cycleSeconds: GOBLIN_CYCLE_SECONDS,
  bakeSize: 160,
  overscan: 1.95,
  render: renderGoblinFrame,
});

const STUB_PROJECTED: ProjectedPart<string> = {
  id: '',
  x: 0,
  y: 0,
  depth: 0,
  rotationDeg: 0,
  scaleX: 1,
  scaleY: 1,
};

export const goblinPoserHandle: PoserRigHandle = {
  innerSize: 200,
  bodyYOffset: BODY_Y_OFFSET,
  skeletonJoints: SKELETON.joints as ReadonlyArray<JointDef<string>>,
  skeletonParts: SKELETON.parts as ReadonlyArray<PartDef<string, string>>,
  getBasePose: (facing, action, phase) => computeGoblinPose(facing, action, phase) as unknown as ReturnType<PoserRigHandle['getBasePose']>,
  drawPartLocal: (ctx, partId, facing, projected, action, phase, colorOverride) => {
    const renderer = PART_RENDERERS[partId as GoblinPart];
    if (!renderer) return;
    const target = colorOverride ? makeColorOverrideProxy(ctx, colorOverride) : ctx;
    renderer(target, {
      facing,
      part: { ...STUB_PROJECTED, ...projected, id: partId } as ProjectedPart<GoblinPart>,
      frame: { phase, action },
    });
  },
};
