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
const TOTEM_CYCLE_SECONDS = 1.6;

type Facing = RenderFrameParams['facing'];

type TotemJoint = StandardBipedJoint | 'crown' | 'base';

type TotemPart =
  | 'base'
  | 'torso'
  | 'head'
  | 'crown'
  | 'left_shoulder'
  | 'left_elbow'
  | 'right_shoulder'
  | 'right_elbow'
  | 'left_hip'
  | 'right_hip';

type BlockStyle = 'base' | 'torso' | 'head' | 'upper_arm' | 'lower_arm' | 'crown' | 'leg';

interface BlockSpec {
  readonly w: number;
  readonly h: number;
  readonly style: BlockStyle;
  readonly depthBias: number;
  readonly sideScaleX: number;
}

interface TotemFrame {
  readonly facing: Facing;
}

const PARTS: Record<TotemPart, BlockSpec> = {
  base: { w: 50, h: 30, style: 'base', depthBias: 0, sideScaleX: 0.9 },
  torso: { w: 64, h: 44, style: 'torso', depthBias: 0.01, sideScaleX: 0.96 },
  head: { w: 48, h: 48, style: 'head', depthBias: 0.03, sideScaleX: 1 },
  crown: { w: 60, h: 16, style: 'crown', depthBias: 0.04, sideScaleX: 1.1 },
  left_shoulder: { w: 26, h: 36, style: 'upper_arm', depthBias: -0.04, sideScaleX: 1.04 },
  left_elbow: { w: 28, h: 38, style: 'lower_arm', depthBias: -0.03, sideScaleX: 1.04 },
  right_shoulder: { w: 26, h: 36, style: 'upper_arm', depthBias: 0.03, sideScaleX: 1.04 },
  right_elbow: { w: 28, h: 38, style: 'lower_arm', depthBias: 0.04, sideScaleX: 1.04 },
  left_hip: { w: 28, h: 44, style: 'leg', depthBias: -0.02, sideScaleX: 1.08 },
  right_hip: { w: 28, h: 44, style: 'leg', depthBias: 0.02, sideScaleX: 1.08 },
};

const SKELETON = defineSkeleton<TotemJoint, TotemPart>({
  joints: [
    { id: 'torso', position: { x: 0, y: -10, z: 0 } },
    { id: 'base', parentId: 'torso', position: { x: 0, y: 30, z: 0 } },
    { id: 'head', parentId: 'torso', position: { x: 0, y: -40, z: 4 } },
    { id: 'crown', parentId: 'head', position: { x: 0, y: -30, z: 0 } },
    { id: 'left_shoulder', parentId: 'torso', position: { x: -46, y: 8, z: -8 } },
    { id: 'left_elbow', parentId: 'left_shoulder', position: { x: 0, y: 34, z: -4 } },
    { id: 'right_shoulder', parentId: 'torso', position: { x: 46, y: 8, z: 8 } },
    { id: 'right_elbow', parentId: 'right_shoulder', position: { x: 0, y: 34, z: 4 } },
    { id: 'left_hip', parentId: 'torso', position: { x: -20, y: 58, z: -6 } },
    { id: 'right_hip', parentId: 'torso', position: { x: 20, y: 58, z: 6 } },
  ],
  parts: (Object.keys(PARTS) as TotemPart[]).map((id) => ({
    id,
    jointId: id as TotemJoint,
    depthBias: PARTS[id].depthBias,
    sideScaleX: PARTS[id].sideScaleX,
  })),
});

function setStroke(ctx: CanvasRenderingContext2D, width = 1.5, color = '#000000'): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/**
 * Draws a totem-style stone block centered at (0,0). The framework has already applied
 * translate/rotate/scale, so this only draws part-local geometry.
 */
function drawTotemBlock(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: BlockStyle,
  facing: Facing,
): void {
  ctx.fillStyle = '#78716c';
  setStroke(ctx, 3, '#292524');
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#44403c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (w > 20 && h > 20) {
    ctx.rect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);
  }

  if (style === 'torso') {
    ctx.moveTo(-w / 2 + 12, -h / 2 + 12);
    ctx.lineTo(-w / 2 + 12, h / 2 - 12);
    ctx.moveTo(w / 2 - 12, -h / 2 + 12);
    ctx.lineTo(w / 2 - 12, h / 2 - 12);
    ctx.moveTo(-w / 2 + 5, -4);
    ctx.lineTo(w / 2 - 5, -4);
    ctx.moveTo(-w / 2 + 5, 4);
    ctx.lineTo(w / 2 - 5, 4);
  } else if (style === 'head') {
    ctx.moveTo(-w / 2 + 8, -h / 2 + 8);
    ctx.lineTo(-w / 2 + 8, -h / 2 + 16);
    ctx.lineTo(w / 2 - 8, -h / 2 + 16);
    ctx.lineTo(w / 2 - 8, -h / 2 + 8);
    ctx.moveTo(-w / 4, h / 2 - 8);
    ctx.lineTo(w / 4, h / 2 - 8);
  } else if (style === 'upper_arm' || style === 'lower_arm') {
    ctx.moveTo(-w / 2 + 5, -h / 4);
    ctx.lineTo(w / 2 - 5, -h / 4);
    ctx.moveTo(-w / 2 + 5, 0);
    ctx.lineTo(w / 2 - 5, 0);
    ctx.moveTo(-w / 2 + 5, h / 4);
    ctx.lineTo(w / 2 - 5, h / 4);
  } else if (style === 'crown') {
    ctx.moveTo(-w / 2 + 6, h / 2);
    ctx.lineTo(-w / 2 + 14, -h / 2 + 5);
    ctx.moveTo(w / 2 - 6, h / 2);
    ctx.lineTo(w / 2 - 14, -h / 2 + 5);
  } else if (style === 'leg') {
    ctx.moveTo(-w / 2 + 4, h / 2 - 10);
    ctx.lineTo(w / 2 - 4, h / 2 - 10);
    if (facing === 'south') {
      ctx.moveTo(-w / 4, h / 2 - 10);
      ctx.lineTo(-w / 4, h / 2);
      ctx.moveTo(w / 4, h / 2 - 10);
      ctx.lineTo(w / 4, h / 2);
    }
    ctx.moveTo(-w / 2 + 4, -h / 4);
    ctx.lineTo(w / 2 - 4, -h / 4);
  }
  ctx.stroke();

  // Moss patches: dark in upper-left, light in lower-right.
  ctx.fillStyle = '#3f6212';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(-w / 2 + w * 0.45, -h / 2);
  ctx.bezierCurveTo(
    -w / 2 + w * 0.35, -h / 2 + 8,
    -w / 2 + 12, -h / 2 + 14,
    -w / 2, -h / 2 + h * 0.5,
  );
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4d7c0f';
  ctx.beginPath();
  ctx.moveTo(w / 2, h / 2);
  ctx.lineTo(w / 2 - w * 0.4, h / 2);
  ctx.bezierCurveTo(
    w / 2 - w * 0.3, h / 2 - 6,
    w / 2 - 8, h / 2 - 12,
    w / 2, h / 2 - h * 0.4,
  );
  ctx.closePath();
  ctx.fill();

  if (h > 20) {
    ctx.strokeStyle = '#3f6212';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + w * 0.2, -h / 2 + 4);
    ctx.quadraticCurveTo(
      -w / 2 + w * 0.25, -h / 2 + 16,
      -w / 2 + w * 0.15, -h / 2 + 22,
    );
    ctx.stroke();
  }

  if (facing !== 'north') {
    ctx.fillStyle = '#06b6d4';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 15;

    if (style === 'torso' && facing === 'south') {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-14, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -24, 4, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 24, 4, 0, TWO_PI);
      ctx.fill();
    } else if (style === 'torso' && facing === 'east') {
      ctx.fillRect(w / 2 - 14, -12, 6, 24);
    } else if (style === 'head') {
      if (facing === 'south') {
        ctx.fillRect(-18, -6, 12, 8);
        ctx.fillRect(6, -6, 12, 8);
        ctx.beginPath();
        ctx.arc(0, -20, 5, 0, TWO_PI);
        ctx.fill();
      } else {
        ctx.fillRect(10, -6, 12, 8);
      }
    } else if (style === 'lower_arm' && facing === 'south') {
      ctx.fillRect(-6, h / 2 - 16, 12, 4);
      ctx.fillRect(-2, h / 2 - 24, 4, 20);
    } else if (style === 'crown' && facing === 'south') {
      ctx.beginPath();
      ctx.arc(-w / 4, 0, 3, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w / 4, 0, 3, 0, TWO_PI);
      ctx.fill();
    } else if (style === 'leg' && facing === 'south') {
      ctx.fillRect(-4, -h / 4 - 6, 8, 4);
      ctx.beginPath();
      ctx.arc(0, -h / 4 - 12, 2.5, 0, TWO_PI);
      ctx.fill();
    }

    ctx.shadowBlur = 0;
  }
}

const PART_RENDERERS: Partial<Record<TotemPart, PartRenderer<TotemPart, TotemFrame>>> = (
  Object.keys(PARTS) as TotemPart[]
).reduce(
  (acc, id) => {
    acc[id] = (ctx, { facing }) => {
      const spec = PARTS[id];
      drawTotemBlock(ctx, spec.w, spec.h, spec.style, facing);
    };
    return acc;
  },
  {} as Partial<Record<TotemPart, PartRenderer<TotemPart, TotemFrame>>>,
);


function renderTotemFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const pose = computeBipedActionPose(action, phase, 'totem_golem') as RigPose<TotemJoint>;
  const projected = projectSkeleton(SKELETON, facing, pose);

  ctx.save();
  ctx.scale(size / 100, size / 100);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  const bobY = pose.rootPosition?.y ?? 0;
  const shadowW = action === 'moving' ? 55 - Math.abs(bobY) * 0.6 : 55;
  ctx.ellipse(0, 75, shadowW, 14, 0, 0, TWO_PI);
  ctx.fill();

  drawSkeletonParts<TotemPart, TotemFrame>(
    ctx,
    projected,
    facing,
    PART_RENDERERS,
    { facing },
  );

  ctx.restore();
}

export const totemGolemAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.44,
  footAnchorRatio: 0.43,
  cycleSeconds: TOTEM_CYCLE_SECONDS,
  overscan: 1.58,
  render: renderTotemFrame,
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

export const totemGolemPoserHandle: PoserRigHandle = {
  innerSize: 100,
  bodyYOffset: 0,
  skeletonJoints: SKELETON.joints as ReadonlyArray<JointDef<string>>,
  skeletonParts: SKELETON.parts as ReadonlyArray<PartDef<string, string>>,
  getBasePose: (_facing, action, phase) => computeBipedActionPose(action, phase, 'totem_golem') as unknown as ReturnType<PoserRigHandle['getBasePose']>,
  drawPartLocal: (ctx, partId, facing, projected, _action, _phase, colorOverride) => {
    const renderer = PART_RENDERERS[partId as TotemPart];
    if (!renderer) return;
    const target = colorOverride ? makeColorOverrideProxy(ctx, colorOverride) : ctx;
    renderer(target, {
      facing,
      part: { ...STUB_PROJECTED, ...projected, id: partId } as ProjectedPart<TotemPart>,
      frame: { facing },
    });
  },
};
