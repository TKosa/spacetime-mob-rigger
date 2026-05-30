import {
  defineMobSpriteSheet,
  type MobAppearanceSheet,
  type RenderFrameParams,
  type SheetAction,
} from '../../spriteSheets';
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
} from '../rigs/biped';
import { drawSlimeFace } from '../../procedurally_animated_mobs/slimeMob';

const TWO_PI = Math.PI * 2;
const CYCLE_SECONDS = 1;

type Facing = RenderFrameParams['facing'];
type KingSlimeJoint = 'root' | 'body' | 'cape' | 'face' | 'crown';
type KingSlimePart = 'cape' | 'body' | 'face' | 'crown';

interface KingSlimeFrame {
  readonly phase: number;
  readonly action: SheetAction;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly capeSway: number;
  readonly crownBob: number;
}

const SKELETON = defineSkeleton<KingSlimeJoint, KingSlimePart>({
  joints: [
    { id: 'root', position: { x: 0, y: 0, z: 0 } },
    { id: 'body', parentId: 'root', position: { x: 0, y: 0, z: 0 } },
    { id: 'cape', parentId: 'root', position: { x: 0, y: 0, z: 0 } },
    { id: 'face', parentId: 'root', position: { x: 0, y: 0, z: 0 } },
    { id: 'crown', parentId: 'root', position: { x: 0, y: -36, z: 0 } },
  ],
  parts: [
    { id: 'cape', jointId: 'cape', depthBias: -1.2 },
    { id: 'body', jointId: 'body', depthBias: 0 },
    { id: 'face', jointId: 'face', depthBias: 0.8 },
    { id: 'crown', jointId: 'crown', depthBias: 0 },
  ],
});

function computeFrame(action: SheetAction, phase: number): KingSlimeFrame {
  if (action === 'moving') {
    const hop = Math.abs(Math.sin(phase * TWO_PI));
    return {
      phase,
      action,
      scaleX: 1.1 - hop * 0.18,
      scaleY: 0.9 + hop * 0.22,
      capeSway: Math.sin(phase * TWO_PI) * 2.5,
      crownBob: Math.sin(phase * TWO_PI) * 1.4,
    };
  }

  const breathe = Math.sin(phase * TWO_PI) * 0.035;
  return {
    phase,
    action,
    scaleX: 1 + breathe,
    scaleY: 1 - breathe,
    capeSway: Math.sin(phase * TWO_PI) * 2.5,
    crownBob: Math.sin(phase * TWO_PI) * 1.4,
  };
}

function computeRigPose(action: SheetAction, phase: number): RigPose<KingSlimeJoint> {
  const hop = action === 'moving' ? Math.abs(Math.sin(phase * TWO_PI)) : 0;
  const idleSway = action === 'idle' ? Math.sin(phase * TWO_PI) : Math.sin(phase * TWO_PI) * 0.6;
  return {
    rootPosition: { y: -hop * 10 },
    jointRotationsDeg: {
      body: idleSway * 1.2,
      cape: idleSway * 2.2,
      crown: idleSway * 1.5,
    },
  };
}

function applyBodySquash(ctx: CanvasRenderingContext2D, frame: KingSlimeFrame): void {
  ctx.scale(frame.scaleX, frame.scaleY);
}

function drawCape(ctx: CanvasRenderingContext2D, facing: Facing, frame: KingSlimeFrame): void {
  const sway = frame.capeSway;
  applyBodySquash(ctx, frame);
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-30, -10);
    ctx.quadraticCurveTo(-62, 14 + sway, -46, 54);
    ctx.quadraticCurveTo(-19, 45, -10, 20);
    ctx.quadraticCurveTo(-13, 1, -30, -10);
  } else if (facing === 'north') {
    ctx.moveTo(-43, -8);
    ctx.quadraticCurveTo(-62, 24 + sway, -50, 59);
    ctx.quadraticCurveTo(-24, 68, 0, 64);
    ctx.quadraticCurveTo(24, 68, 50, 59);
    ctx.quadraticCurveTo(62, 24 - sway, 43, -8);
    ctx.quadraticCurveTo(0, 11, -43, -8);
  } else {
    ctx.moveTo(-38, -5);
    ctx.quadraticCurveTo(-60, 25 + sway, -48, 58);
    ctx.quadraticCurveTo(-24, 48, -8, 35);
    ctx.lineTo(8, 35);
    ctx.quadraticCurveTo(24, 48, 48, 58);
    ctx.quadraticCurveTo(60, 25 - sway, 38, -5);
    ctx.quadraticCurveTo(0, 11, -38, -5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-31, -7);
    ctx.quadraticCurveTo(-58, 18 + sway, -44, 53);
  } else {
    ctx.moveTo(-43, -3);
    ctx.quadraticCurveTo(-58, 28 + sway, -48, 56);
    ctx.moveTo(43, -3);
    ctx.quadraticCurveTo(58, 28 - sway, 48, 56);
  }
  ctx.stroke();
}

function drawBody(ctx: CanvasRenderingContext2D, _facing: Facing, frame: KingSlimeFrame): void {
  applyBodySquash(ctx, frame);
  const alpha0 = ctx.globalAlpha;
  const bodyGradient = ctx.createRadialGradient(-18, -4, 8, 2, 20, 58);
  bodyGradient.addColorStop(0, '#86efac');
  bodyGradient.addColorStop(0.45, '#22c55e');
  bodyGradient.addColorStop(1, '#15803d');
  ctx.fillStyle = bodyGradient;
  ctx.globalAlpha = alpha0 * 0.92;
  ctx.beginPath();
  ctx.ellipse(0, 17, 47, 40, 0, 0, TWO_PI);
  ctx.fill();

  ctx.fillStyle = '#14532d';
  ctx.globalAlpha = alpha0 * 0.48;
  ctx.beginPath();
  ctx.ellipse(0, 37, 36, 12, 0, 0, TWO_PI);
  ctx.fill();

  ctx.fillStyle = '#bbf7d0';
  ctx.globalAlpha = alpha0 * 0.5;
  ctx.beginPath();
  ctx.ellipse(-17, -3, 13, 8, -0.35, 0, TWO_PI);
  ctx.fill();
  ctx.globalAlpha = alpha0;
}

function drawFace(ctx: CanvasRenderingContext2D, facing: Facing, frame: KingSlimeFrame): void {
  applyBodySquash(ctx, frame);
  drawSlimeFace(ctx, facing);
}

function drawCrown(ctx: CanvasRenderingContext2D, _facing: Facing, frame: KingSlimeFrame): void {
  ctx.translate(0, frame.crownBob);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-28, 9);
  ctx.lineTo(-22, -13);
  ctx.lineTo(-8, 2);
  ctx.lineTo(0, -19);
  ctx.lineTo(8, 2);
  ctx.lineTo(22, -13);
  ctx.lineTo(28, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(-30, 6, 60, 13, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(0, 11, 5, 4, 0, 0, TWO_PI);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.ellipse(-9, -7, 3, 2, -0.5, 0, TWO_PI);
  ctx.ellipse(9, -7, 3, 2, 0.5, 0, TWO_PI);
  ctx.fill();
}

const PART_RENDERERS: Record<KingSlimePart, PartRenderer<KingSlimePart, KingSlimeFrame>> = {
  cape: (ctx, { facing, frame }) => drawCape(ctx, facing, frame),
  body: (ctx, { facing, frame }) => drawBody(ctx, facing, frame),
  face: (ctx, { facing, frame }) => drawFace(ctx, facing, frame),
  crown: (ctx, { facing, frame }) => drawCrown(ctx, facing, frame),
};

function renderRiggedKingSlimeFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const frame = computeFrame(action, phase);
  const pose = computeRigPose(action, phase);
  const projected = projectSkeleton(SKELETON, facing, pose);
  const bodyParts = projected.filter((part) => part.id !== 'crown');
  const crownParts = projected.filter((part) => part.id === 'crown');
  const bobY = pose.rootPosition?.y ?? 0;

  ctx.save();
  ctx.scale(size / 100, size / 100);

  ctx.fillStyle = 'rgba(15,23,42,0.16)';
  ctx.beginPath();
  const shadowW = action === 'moving' ? 50 - Math.abs(bobY) * 0.6 : 50;
  ctx.ellipse(0, 51, shadowW, 11, 0, 0, TWO_PI);
  ctx.fill();

  drawSkeletonParts<KingSlimePart, KingSlimeFrame>(
    ctx,
    bodyParts,
    facing,
    PART_RENDERERS,
    frame,
  );

  drawSkeletonParts<KingSlimePart, KingSlimeFrame>(
    ctx,
    crownParts,
    facing,
    PART_RENDERERS,
    frame,
  );

  ctx.restore();
}

export const riggedKingSlimeAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.9,
  footAnchorRatio: 0.34,
  cycleSeconds: CYCLE_SECONDS,
  bakeSize: 160,
  overscan: 1.55,
  render: renderRiggedKingSlimeFrame,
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

export const riggedKingSlimePoserHandle: PoserRigHandle = {
  innerSize: 100,
  bodyYOffset: 0,
  skeletonJoints: SKELETON.joints as ReadonlyArray<JointDef<string>>,
  skeletonParts: SKELETON.parts as ReadonlyArray<PartDef<string, string>>,
  getBasePose: (_facing, action, phase) =>
    computeRigPose(action, phase) as unknown as ReturnType<PoserRigHandle['getBasePose']>,
  drawPartLocal: (ctx, partId, facing, projected, action, phase, colorOverride) => {
    const renderer = PART_RENDERERS[partId as KingSlimePart];
    if (!renderer) return;
    const target = colorOverride ? makeColorOverrideProxy(ctx, colorOverride) : ctx;
    renderer(target, {
      facing,
      part: { ...STUB_PROJECTED, ...projected, id: partId } as ProjectedPart<KingSlimePart>,
      frame: computeFrame(action, phase),
    });
  },
};
