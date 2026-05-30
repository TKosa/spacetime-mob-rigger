import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../../spriteSheets';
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
} from '../rigs/biped';
import { computeBipedActionPose } from '../rigs/gaits';

const TWO_PI = Math.PI * 2;
const CHILD_ANGEL_CYCLE_SECONDS = 1.256;
const SHADOW_Y = 72;
const BODY_Y_OFFSET = -8;

const ROBE_FILL = '#ffffff';
const ROBE_FOLD = '#e2e8f0';
const SKIN_FILL = '#ffe4c4';
const WING_FILL = '#f8fafc';
const WING_SPINE = '#cbd5e1';
const HALO_COLOR = '#fde047';
const OUTLINE = '#1e293b';
const HAIR_FILL = '#d97706';

type Facing = RenderFrameParams['facing'];
type SheetAction = RenderFrameParams['action'];

type AngelJoint = StandardBipedJoint | 'halo' | 'left_wing' | 'right_wing';

type AngelPart =
  | 'robe'
  | 'head'
  | 'halo'
  | 'left_wing'
  | 'right_wing'
  | 'left_sleeve'
  | 'left_hand'
  | 'right_sleeve'
  | 'right_hand'
  | 'left_lower_leg'
  | 'right_lower_leg';

interface AngelFrame {
  readonly phase: number;
  readonly action: SheetAction;
}

function stroke(ctx: CanvasRenderingContext2D, width = 2, color = OUTLINE): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawRobe(ctx: CanvasRenderingContext2D, facing: Facing, phase: number, moving: boolean): void {
  const flutter = moving ? Math.sin(phase * TWO_PI * 2) * 4 : Math.sin(phase * TWO_PI) * 2;
  const skirtW = 24 + (moving ? Math.abs(Math.sin(phase * TWO_PI)) * 4 : 0);

  ctx.fillStyle = ROBE_FILL;
  stroke(ctx, 2);
  ctx.beginPath();

  if (facing === 'east') {
    ctx.moveTo(-12, -28);
    ctx.lineTo(16, -28);
    ctx.quadraticCurveTo(24, 10, 28 + flutter, 40);
    ctx.quadraticCurveTo(4, 44, -20 - flutter, 40);
    ctx.quadraticCurveTo(-16, 10, -12, -28);
  } else {
    ctx.moveTo(-16, -28);
    ctx.lineTo(16, -28);
    ctx.quadraticCurveTo(skirtW, 10, skirtW + flutter, 40);
    ctx.lineTo(-skirtW - flutter, 40);
    ctx.quadraticCurveTo(-skirtW, 10, -16, -28);
  }

  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fold lines
  stroke(ctx, 1.5, ROBE_FOLD);
  ctx.beginPath();
  if (facing === 'south') {
    ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-12, 10, -16 - flutter * 0.5, 36);
    ctx.moveTo(8, -20);  ctx.quadraticCurveTo(12, 10, 16 + flutter * 0.5, 36);
  } else if (facing === 'east') {
    ctx.moveTo(0, -20);  ctx.quadraticCurveTo(4, 10, 8 + flutter, 36);
    ctx.moveTo(-8, -16); ctx.quadraticCurveTo(-4, 10, -4, 32);
  }
  ctx.stroke();
}

function drawHead(ctx: CanvasRenderingContext2D, facing: Facing): void {
  // Hair base behind face
  ctx.fillStyle = HAIR_FILL;
  stroke(ctx, 2);
  ctx.beginPath();
  ctx.arc(0, 0, 20, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  // Face
  ctx.fillStyle = SKIN_FILL;
  ctx.beginPath();
  ctx.arc(0, 2, 18, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = OUTLINE;
  if (facing === 'south') {
    ctx.beginPath(); ctx.arc(-7, 2, 2.4, 0, TWO_PI); ctx.fill();
    ctx.beginPath(); ctx.arc(7, 2, 2.4, 0, TWO_PI); ctx.fill();
  } else if (facing === 'east') {
    ctx.beginPath(); ctx.arc(8, 2, 2.4, 0, TWO_PI); ctx.fill();
  }

  // Hair front / bangs
  ctx.fillStyle = HAIR_FILL;
  stroke(ctx, 1.5);
  if (facing === 'south') {
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-8, -12, 0, -16);
    ctx.quadraticCurveTo(8, -12, 18, 0);
    ctx.quadraticCurveTo(0, -10, -18, 0);
    ctx.fill();
    ctx.stroke();
  } else if (facing === 'east') {
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.quadraticCurveTo(4, -18, 18, -4);
    ctx.quadraticCurveTo(6, -10, -8, -14);
    ctx.fill();
    ctx.stroke();
  } else {
    // north: full back-of-head hair covers the face
    ctx.beginPath();
    ctx.arc(0, 2, 18, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
  }
}

function drawHalo(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = HALO_COLOR;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = HALO_COLOR;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 7, 0, 0, TWO_PI);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function drawWing(ctx: CanvasRenderingContext2D, side: 'left' | 'right'): void {
  const d = side === 'left' ? -1 : 1;

  ctx.fillStyle = WING_FILL;
  stroke(ctx, 1.5);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(12 * d, -20, 32 * d, -24, 44 * d, -12);
  ctx.quadraticCurveTo(48 * d, 0, 36 * d, 4);
  ctx.quadraticCurveTo(38 * d, 12, 26 * d, 16);
  ctx.quadraticCurveTo(28 * d, 24, 16 * d, 28);
  ctx.quadraticCurveTo(16 * d, 36, 6 * d, 34);
  ctx.quadraticCurveTo(4 * d, 20, 0, 0);
  ctx.fill();
  ctx.stroke();

  // Feather spines
  stroke(ctx, 1, WING_SPINE);
  ctx.beginPath();
  ctx.moveTo(6 * d, -4);   ctx.quadraticCurveTo(20 * d, -12, 42 * d, -6);
  ctx.moveTo(4 * d, 0);    ctx.quadraticCurveTo(18 * d, -2, 34 * d, 8);
  ctx.moveTo(2 * d, 4);    ctx.quadraticCurveTo(14 * d, 8, 24 * d, 20);
  ctx.moveTo(0, 8);         ctx.quadraticCurveTo(8 * d, 16, 14 * d, 30);
  ctx.stroke();
}

function drawSleeve(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = ROBE_FILL;
  stroke(ctx, 2);
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-4, 20);
  ctx.lineTo(4, 20);
  ctx.lineTo(8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHand(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = SKIN_FILL;
  stroke(ctx, 1.5);
  ctx.beginPath();
  ctx.ellipse(0, 4, 6, 7, 0, 0, TWO_PI);
  ctx.fill();
  ctx.stroke();
}

function drawFoot(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = SKIN_FILL;
  stroke(ctx, 1.5);
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(6, 4, 10, 5, 0, 0, TWO_PI);
  } else {
    ctx.ellipse(0, 4, 6, 8, 0, 0, TWO_PI);
  }
  ctx.fill();
  ctx.stroke();
}

const SKELETON = defineSkeleton<AngelJoint, AngelPart>({
  joints: [
    { id: 'torso', position: { x: 0, y: 0, z: 0 } },
    { id: 'head', parentId: 'torso', position: { x: 0, y: -48, z: 0 } },
    { id: 'halo', parentId: 'head', position: { x: 0, y: -24, z: 0 } },
    // Wings sit behind the torso (z: -8) so depth-sort hides them when facing south
    { id: 'left_wing', parentId: 'torso', position: { x: -8, y: -10, z: -8 } },
    { id: 'right_wing', parentId: 'torso', position: { x: 8, y: -10, z: -8 } },
    { id: 'left_shoulder', parentId: 'torso', position: { x: -20, y: -20, z: 6 } },
    { id: 'left_elbow', parentId: 'left_shoulder', position: { x: 0, y: 26, z: 0 } },
    { id: 'right_shoulder', parentId: 'torso', position: { x: 20, y: -20, z: 6 } },
    { id: 'right_elbow', parentId: 'right_shoulder', position: { x: 0, y: 26, z: 0 } },
    { id: 'left_hip', parentId: 'torso', position: { x: -10, y: 22, z: 0 } },
    { id: 'left_knee', parentId: 'left_hip', position: { x: 0, y: 24, z: 0 } },
    { id: 'right_hip', parentId: 'torso', position: { x: 10, y: 22, z: 0 } },
    { id: 'right_knee', parentId: 'right_hip', position: { x: 0, y: 24, z: 0 } },
  ],
  parts: [
    { id: 'left_wing', jointId: 'left_wing', depthBias: 0, sideScaleX: 0.6 },
    { id: 'right_wing', jointId: 'right_wing', depthBias: 0, sideScaleX: 0.6 },
    { id: 'left_sleeve', jointId: 'left_shoulder', depthBias: 0.1, sideScaleX: 0.9 },
    { id: 'left_hand', jointId: 'left_elbow', depthBias: 0.15, sideScaleX: 0.9 },
    { id: 'right_sleeve', jointId: 'right_shoulder', depthBias: 0.1, sideScaleX: 0.9 },
    { id: 'right_hand', jointId: 'right_elbow', depthBias: 0.15, sideScaleX: 0.9 },
    { id: 'robe', jointId: 'torso', depthBias: 0.02, sideScaleX: 0.8 },
    { id: 'head', jointId: 'head', depthBias: 0.05, sideScaleX: 0.85 },
    { id: 'halo', jointId: 'halo', depthBias: 0.06, sideScaleX: 1 },
    { id: 'left_lower_leg', jointId: 'left_knee', depthBias: 0.08, sideScaleX: 0.9 },
    { id: 'right_lower_leg', jointId: 'right_knee', depthBias: 0.08, sideScaleX: 0.9 },
  ],
});

const PART_RENDERERS: Partial<Record<AngelPart, PartRenderer<AngelPart, AngelFrame>>> = {
  robe: (ctx, { facing, frame }) => drawRobe(ctx, facing, frame.phase, frame.action === 'moving'),
  head: (ctx, { facing }) => drawHead(ctx, facing),
  halo: (ctx) => drawHalo(ctx),
  left_wing: (ctx, { frame }) => {
    const flap = Math.sin(frame.phase * TWO_PI * 2) * (frame.action === 'moving' ? 25 : 8);
    ctx.save();
    ctx.rotate((-flap * Math.PI) / 180);
    drawWing(ctx, 'left');
    ctx.restore();
  },
  right_wing: (ctx, { facing, frame }) => {
    const flap = Math.sin(frame.phase * TWO_PI * 2) * (frame.action === 'moving' ? 25 : 8);
    ctx.save();
    // When facing east the wing projects to the left of the body on screen, so
    // mirror it so it extends leftward rather than cutting through the torso.
    if (facing === 'east') ctx.scale(-1, 1);
    ctx.rotate((flap * Math.PI) / 180);
    drawWing(ctx, 'right');
    ctx.restore();
  },
  left_sleeve: (ctx) => drawSleeve(ctx),
  left_hand: (ctx) => drawHand(ctx),
  right_sleeve: (ctx) => drawSleeve(ctx),
  right_hand: (ctx) => drawHand(ctx),
  left_lower_leg: (ctx, { facing }) => drawFoot(ctx, facing),
  right_lower_leg: (ctx, { facing }) => drawFoot(ctx, facing),
};

function renderChildAngelFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const pose = computeBipedActionPose(action, phase, 'child_angel') as RigPose<AngelJoint>;
  const projected = projectSkeleton(SKELETON, facing, pose);

  ctx.save();
  ctx.scale(size / 200, size / 200);

  // Shadow stays grounded while body hovers
  const bobY = pose.rootPosition?.y ?? 0;
  const shadowScale = 1 - Math.abs(bobY) * 0.015;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, SHADOW_Y, 36 * shadowScale, 10 * shadowScale, 0, 0, TWO_PI);
  ctx.fill();

  ctx.save();
  ctx.translate(0, BODY_Y_OFFSET);
  drawSkeletonParts<AngelPart, AngelFrame>(ctx, projected, facing, PART_RENDERERS, { phase, action });
  ctx.restore();

  ctx.restore();
}

export const childAngelAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.5,
  footAnchorRatio: 0.72,
  cycleSeconds: CHILD_ANGEL_CYCLE_SECONDS,
  overscan: 2.0,
  render: renderChildAngelFrame,
});

const STUB_PROJECTED: ProjectedPart<string> = {
  id: '', x: 0, y: 0, depth: 0, rotationDeg: 0, scaleX: 1, scaleY: 1,
};

export const childAngelPoserHandle: PoserRigHandle = {
  innerSize: 200,
  bodyYOffset: BODY_Y_OFFSET,
  skeletonJoints: SKELETON.joints as ReadonlyArray<JointDef<string>>,
  skeletonParts: SKELETON.parts as ReadonlyArray<PartDef<string, string>>,
  getBasePose: (_facing, action, phase) => computeBipedActionPose(action, phase, 'child_angel') as unknown as ReturnType<PoserRigHandle['getBasePose']>,
  drawPartLocal: (ctx, partId, facing, projected, action, phase, colorOverride) => {
    const renderer = PART_RENDERERS[partId as AngelPart];
    if (!renderer) return;
    const target = colorOverride ? makeColorOverrideProxy(ctx, colorOverride) : ctx;
    renderer(target, {
      facing,
      part: { ...STUB_PROJECTED, ...projected, id: partId } as ProjectedPart<AngelPart>,
      frame: { phase, action },
    });
  },
};
