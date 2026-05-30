import type { SheetFacing } from '../../spriteSheets';

export type Facing = SheetFacing;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Vec3Input {
  x?: number;
  y?: number;
  z?: number;
}

export interface JointDef<TJointId extends string> {
  readonly id: TJointId;
  readonly parentId?: TJointId;
  readonly position: Vec3;
}

export interface PartDef<TPartId extends string, TJointId extends string> {
  readonly id: TPartId;
  /** Joint whose animated transform this part inherits. Parts are independent
   * data: location (`localPosition`) and bias/scale belong to the part, not the
   * joint. The joint reference here is purely "which transform to follow". */
  readonly jointId: TJointId;
  readonly depthBias?: number;
  readonly sideScaleX?: number;
  /** Body-frame offset from the anchor joint to this part's render origin.
   * Defaults to zero (part renders at the joint). */
  readonly localPosition?: Vec3Input;
}

export interface Skeleton<TJointId extends string, TPartId extends string> {
  readonly joints: readonly JointDef<TJointId>[];
  readonly parts: readonly PartDef<TPartId, TJointId>[];
}

export interface RigPose<TJointId extends string> {
  readonly rootPosition?: Vec3Input;
  /**
   * Body-z-axis rotation per joint (screen-plane rotation in body frame). Use for sways,
   * tilts, and lateral wobbles that look the same regardless of facing.
   */
  readonly jointRotationsDeg?: Partial<Record<TJointId, number>>;
  /**
   * Body-x-axis rotation per joint ("pitch" — forward swing). Use for limb swings that
   * should read as forward/back motion. In side view (east/west) this becomes a full
   * screen-plane rotation; in front/back view (north/south) it produces foreshortening
   * with no horizontal motion.
   */
  readonly jointPitchDeg?: Partial<Record<TJointId, number>>;
  // jointOffsets intentionally absent: joints are pure rotation pivots — they
  // have a structural position and a parent, no translation channel. Pose-time
  // translation, where needed, lives on parts via PartDef.localPosition (and
  // the editor's TopologyState.partLocalPositions overlay).
}

export interface ProjectedPart<TPartId extends string> {
  readonly id: TPartId;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly rotationDeg: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

export interface PartRenderContext<TPartId extends string> {
  readonly facing: Facing;
  readonly part: ProjectedPart<TPartId>;
}

export type PartRenderer<TPartId extends string, TFrame> = (
  ctx: CanvasRenderingContext2D,
  partCtx: PartRenderContext<TPartId> & { readonly frame: TFrame },
) => void;

export const DEFAULT_YAW_BY_FACING: Record<Facing, number> = {
  north: 0,
  east: 90,
  south: 180,
};

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

interface JointScreen {
  x: number;
  y: number;
  depth: number;
  baseDepth: number;
  /** Accumulated screen-plane (z-channel) rotation, applied as ctx.rotate. */
  rotDeg: number;
  /** Accumulated body-x pitch (forward swing, in body frame). */
  pitchDeg: number;
}

function v3(input?: Vec3Input): Vec3 {
  return { x: input?.x ?? 0, y: input?.y ?? 0, z: input?.z ?? 0 };
}

function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function rotateY(v: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

/** Rotate around body +x: (x, y, z) → (x, y*cos − z*sin, y*sin + z*cos). Positive pitch
 * tilts the y axis toward +z, so a leg (0, L, 0) swings forward (+z) by `deg` degrees. */
function rotateX(v: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

function topoSort<TJointId extends string>(
  joints: readonly JointDef<TJointId>[],
): readonly JointDef<TJointId>[] {
  const byId = new Map<string, JointDef<TJointId>>();
  for (const j of joints) byId.set(j.id, j);
  const seen = new Map<string, 0 | 1 | 2>();
  const out: JointDef<TJointId>[] = [];
  const visit = (id: TJointId): void => {
    const s = seen.get(id) ?? 0;
    if (s === 2) return;
    if (s === 1) throw new Error(`Cycle in skeleton at joint '${id}'`);
    const j = byId.get(id);
    if (!j) throw new Error(`Unknown joint '${id}'`);
    seen.set(id, 1);
    if (j.parentId) {
      if (!byId.has(j.parentId)) throw new Error(`Missing parent '${j.parentId}' for joint '${id}'`);
      visit(j.parentId);
    }
    seen.set(id, 2);
    out.push(j);
  };
  for (const j of joints) visit(j.id);
  return out;
}

export interface DefinedSkeleton<TJointId extends string, TPartId extends string> {
  readonly joints: readonly JointDef<TJointId>[];
  readonly parts: readonly PartDef<TPartId, TJointId>[];
  readonly _ordered: readonly JointDef<TJointId>[];
  readonly _jointIndex: ReadonlyMap<string, number>;
}

export function defineSkeleton<TJointId extends string, TPartId extends string>(
  skeleton: Skeleton<TJointId, TPartId>,
): DefinedSkeleton<TJointId, TPartId> {
  const ordered = topoSort(skeleton.joints);
  const idx = new Map<string, number>();
  for (let i = 0; i < ordered.length; i += 1) idx.set(ordered[i].id, i);
  for (const part of skeleton.parts) {
    if (!idx.has(part.jointId)) {
      throw new Error(`Part '${part.id}' references missing joint '${part.jointId}'`);
    }
  }
  return {
    joints: skeleton.joints,
    parts: skeleton.parts,
    _ordered: ordered,
    _jointIndex: idx,
  };
}

/**
 * Project a posed skeleton into screen space for the given facing.
 *
 * Coordinate convention:
 *   - Skeleton is authored in body frame: +x = right, +y = down, +z = forward.
 *   - Two joint rotation channels:
 *       jointPitchDeg — body-x rotation, accumulated through parent chain in body frame.
 *         Tilts limbs forward/back. Visualised per-facing: in side view (yaw=±90°) it
 *         becomes a full screen-plane rotation; in front/back view (yaw=0,180°) it
 *         foreshortens the limb's screen length with no horizontal motion.
 *       jointRotationsDeg — body-z rotation, accumulated as a screen-plane rotation.
 *         Looks the same regardless of facing. Use for sways/tilts.
 *   - Body is yawed around y per facing. Yawed xy is the screen offset, z is depth.
 *   - Output is depth-sorted descending (painter's algorithm): larger depth = further
 *     (drawn first), smaller depth = closer (drawn last, on top).
 */
export function projectSkeleton<TJointId extends string, TPartId extends string>(
  skeleton: DefinedSkeleton<TJointId, TPartId>,
  facing: Facing,
  pose?: RigPose<TJointId>,
  yawByFacing: Record<Facing, number> = DEFAULT_YAW_BY_FACING,
): ProjectedPart<TPartId>[] {
  const ordered = skeleton._ordered;
  const idx = skeleton._jointIndex;
  const yaw = yawByFacing[facing];
  const yawRad = (yaw * Math.PI) / 180;
  const yawSin = Math.sin(yawRad);
  const yawCos = Math.cos(yawRad);
  const sideMix = Math.abs(yawSin);
  const frontMix = Math.abs(Math.cos(yawRad));
  const world: JointScreen[] = new Array(ordered.length);
  const rootOffset = v3(pose?.rootPosition);

  for (let i = 0; i < ordered.length; i += 1) {
    const joint = ordered[i];
    const jointZ = pose?.jointRotationsDeg?.[joint.id] ?? 0;
    const jointPitch = pose?.jointPitchDeg?.[joint.id] ?? 0;
    const localPosition = joint.position;

    if (!joint.parentId) {
      const yawed = rotateY(add3(rootOffset, localPosition), yaw);
      const yawedStatic = rotateY(joint.position, yaw);
      world[i] = {
        x: yawed.x,
        y: yawed.y,
        depth: yawedStatic.z,
        baseDepth: yawedStatic.z,
        rotDeg: jointZ,
        pitchDeg: jointPitch,
      };
      continue;
    }

    const parent = world[idx.get(joint.parentId) as number];
    const yawedBaseOffset = rotateY(joint.position, yaw);
    // 1) Apply parent's accumulated body-x pitch to the local offset (in body frame).
    const pitched = rotateX(localPosition, parent.pitchDeg);
    // 2) Yaw to camera frame; xy is screen offset, z is depth contribution.
    const yawedOffset = rotateY(pitched, yaw);
    // 3) Apply parent's accumulated screen-z rotation using the same convention as
    //    ctx.rotate (canvas y-down, positive = clockwise):
    //    (x,y) → (x*cos - y*sin, x*sin + y*cos).
    const r = (parent.rotDeg * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const rx = yawedOffset.x * c - yawedOffset.y * s;
    const ry = yawedOffset.x * s + yawedOffset.y * c;
    world[i] = {
      x: parent.x + rx,
      y: parent.y + ry,
      // Depth is topology-driven only (bind-pose joint positions), never from
      // animated pitch/rotation, so z-order remains stable across the cycle.
      depth: parent.depth + yawedBaseOffset.z,
      baseDepth: parent.baseDepth + yawedBaseOffset.z,
      rotDeg: parent.rotDeg + jointZ,
      pitchDeg: parent.pitchDeg + jointPitch,
    };
  }

  const out: ProjectedPart<TPartId>[] = [];

  for (let i = 0; i < skeleton.parts.length; i += 1) {
    const part = skeleton.parts[i];
    const jw = world[idx.get(part.jointId) as number];
    const sideScaleX = part.sideScaleX ?? 1;
    const scaleX = frontMix + sideScaleX * sideMix;

    // Apply the part's own body-frame offset, if any. Same chain as a child
    // joint: pitched by parent's accumulated body-x → yawed → rotated by
    // parent's accumulated screen-z. Depth uses the bind-pose yawed offset
    // (topology-driven) so z-order remains stable across animation.
    let partOriginX = jw.x;
    let partOriginY = jw.y;
    let partDepthBase = jw.depth;
    const lp = part.localPosition;
    if (lp && (lp.x || lp.y || lp.z)) {
      const localVec = v3(lp);
      const pitched = rotateX(localVec, jw.pitchDeg);
      const yawedOffset = rotateY(pitched, yaw);
      const rr = (jw.rotDeg * Math.PI) / 180;
      const cc = Math.cos(rr);
      const ss = Math.sin(rr);
      partOriginX = jw.x + yawedOffset.x * cc - yawedOffset.y * ss;
      partOriginY = jw.y + yawedOffset.x * ss + yawedOffset.y * cc;
      partDepthBase = jw.depth + rotateY(localVec, yaw).z;
    }

    // Pitch projects onto screen as: a fraction (yawSin) of the rotation, plus a y-axis
    // foreshortening factor that shortens the part along its long (y) axis when seen
    // from front/back. Derivation: a body-pitched leg (0, L, 0) → (0, L·cos p, L·sin p),
    // then yaw → (L·sin p · sin yaw, L·cos p, L·sin p · cos yaw). The on-screen vector
    // from joint to the part's bottom is (sin p · sin yaw, cos p)·L. We need the
    // ctx.rotate angle θ such that rotating local (0, 1) lands on that direction.
    // ctx.rotate maps (0, 1) → (−sin θ, cos θ), so θ = atan2(−sin p · sin yaw, cos p).
    // At yaw=±90° this collapses to θ = ∓p with scaleY=1; at yaw=0 or 180° it
    // collapses to scaleY=|cos p| with no rotation.
    const pitchRad = (jw.pitchDeg * Math.PI) / 180;
    const sp = Math.sin(pitchRad);
    const cp = Math.cos(pitchRad);
    const screenPitchX = sp * yawSin;
    const screenPitchY = cp;
    const pitchScaleY = Math.sqrt(screenPitchX * screenPitchX + screenPitchY * screenPitchY);
    const pitchRotDeg = (Math.atan2(-screenPitchX, screenPitchY) * 180) / Math.PI;

    out.push({
      id: part.id,
      x: partOriginX,
      y: partOriginY,
      // depthBias is authored in body-forward/back space. Project it through facing
      // so north/south naturally invert ordering from the same part bias.
      depth: partDepthBase + (part.depthBias ?? 0) * yawCos,
      rotationDeg: jw.rotDeg + pitchRotDeg,
      scaleX,
      scaleY: pitchScaleY,
    });
  }

  out.sort((a, b) => b.depth - a.depth);
  return out;
}

/**
 * Apply per-part transforms (translate to projected position, rotate by part angle, squash by
 * scaleX) and call each part's renderer in part-local space. Renderers do not manage their own
 * transform stack and do not branch on facing for limb geometry — only for part-local style.
 */
export function drawSkeletonParts<TPartId extends string, TFrame>(
  ctx: CanvasRenderingContext2D,
  parts: readonly ProjectedPart<TPartId>[],
  facing: Facing,
  renderers: Partial<Record<TPartId, PartRenderer<TPartId, TFrame>>>,
  frame: TFrame,
): void {
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    const renderer = renderers[part.id];
    if (!renderer) continue;
    ctx.save();
    ctx.translate(part.x, part.y);
    ctx.rotate((part.rotationDeg * Math.PI) / 180);
    ctx.scale(part.scaleX, part.scaleY);
    renderer(ctx, { facing, part, frame });
    ctx.restore();
  }
}

export interface ProjectedJoint<TJointId extends string> {
  readonly id: TJointId;
  readonly x: number;
  readonly y: number;
  readonly depth: number;
  readonly rotDeg: number;
  readonly pitchDeg: number;
}

/**
 * Project each joint to screen space for the given facing/pose. Same math as
 * projectSkeleton's first pass, exposed so interactive tools can hit-test joints
 * and bones without reimplementing the transform chain.
 */
export function projectJoints<TJointId extends string, TPartId extends string>(
  skeleton: DefinedSkeleton<TJointId, TPartId>,
  facing: Facing,
  pose?: RigPose<TJointId>,
  yawByFacing: Record<Facing, number> = DEFAULT_YAW_BY_FACING,
): Array<ProjectedJoint<TJointId>> {
  const ordered = skeleton._ordered;
  const idx = skeleton._jointIndex;
  const yaw = yawByFacing[facing];
  const rootOffset = v3(pose?.rootPosition);
  const world: JointScreen[] = new Array(ordered.length);
  const out: ProjectedJoint<TJointId>[] = new Array(ordered.length);

  for (let i = 0; i < ordered.length; i += 1) {
    const joint = ordered[i];
    const jointZ = pose?.jointRotationsDeg?.[joint.id] ?? 0;
    const jointPitch = pose?.jointPitchDeg?.[joint.id] ?? 0;
    const localPosition = joint.position;

    if (!joint.parentId) {
      const yawed = rotateY(add3(rootOffset, localPosition), yaw);
      const yawedStatic = rotateY(joint.position, yaw);
      world[i] = {
        x: yawed.x,
        y: yawed.y,
        depth: yawedStatic.z,
        baseDepth: yawedStatic.z,
        rotDeg: jointZ,
        pitchDeg: jointPitch,
      };
    } else {
      const parent = world[idx.get(joint.parentId) as number];
      const yawedBaseOffset = rotateY(joint.position, yaw);
      const pitched = rotateX(localPosition, parent.pitchDeg);
      const yawedOffset = rotateY(pitched, yaw);
      const r = (parent.rotDeg * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const rx = yawedOffset.x * c - yawedOffset.y * s;
      const ry = yawedOffset.x * s + yawedOffset.y * c;
      world[i] = {
        x: parent.x + rx,
        y: parent.y + ry,
        depth: parent.depth + yawedBaseOffset.z,
        baseDepth: parent.baseDepth + yawedBaseOffset.z,
        rotDeg: parent.rotDeg + jointZ,
        pitchDeg: parent.pitchDeg + jointPitch,
      };
    }
    out[i] = {
      id: joint.id,
      x: world[i].x,
      y: world[i].y,
      depth: world[i].depth,
      rotDeg: world[i].rotDeg,
      pitchDeg: world[i].pitchDeg,
    };
  }
  return out;
}

/**
 * Type-erased handle that interactive tools (e.g. the poser) use to render an arbitrary
 * pose of a rigged mob without needing its internal skeleton/part-renderer generics.
 */
export interface PoserPose {
  readonly rootPosition?: Vec3Input;
  readonly jointRotationsDeg?: Readonly<Record<string, number>>;
  readonly jointPitchDeg?: Readonly<Record<string, number>>;
}

/** Bare-skeleton-and-renderer contract: the poser drives its own projection +
 * rendering against an editable copy of this skeleton, so it can add/remove
 * joints and have those edits flow through *all* downstream effects (correct
 * pitch propagation, parts of removed joints disappear, etc.) without the mob
 * handle needing to know about topology edits. */
export interface PoserRigHandle {
  /** Inner coord-system size (the size argument to `draw` is divided by this). */
  readonly innerSize: number;
  /** Post-projection y nudge in inner coords. Applied by the poser before
   * drawing parts and when projecting joints to canvas. */
  readonly bodyYOffset: number;
  /** Authoritative skeleton — the poser builds an editable derivative at
   * runtime by adding extras and filtering hidden joints. */
  readonly skeletonJoints: ReadonlyArray<JointDef<string>>;
  readonly skeletonParts: ReadonlyArray<PartDef<string, string>>;
  /** Mob's animated base pose at the given action/phase. Used by the poser so the
   * user's manual rotations can stack on top of a live gait without reimplementing
   * the mob's pose pipeline. */
  readonly getBasePose: (facing: Facing, action: 'idle' | 'moving', phase: number) => PoserPose;
  /** Draw a single part's *part-local* geometry. The caller has already applied
   * translate / rotate / scale (the same transform produced by drawSkeletonParts).
   * `colorOverride`, when supplied, recolors every fill/stroke (used for the
   * pixel-accurate hit mask). */
  readonly drawPartLocal: (
    ctx: CanvasRenderingContext2D,
    partId: string,
    facing: Facing,
    projected: ProjectedPart<string>,
    action: 'idle' | 'moving',
    phase: number,
    colorOverride?: string,
  ) => void;
}

/**
 * Wrap a 2D context so that any fillStyle / strokeStyle / shadowColor assignment
 * is coerced to `color`, and shadowBlur / globalAlpha are neutralised. All drawing
 * operations forward to the underlying context unchanged, so the rendered shape is
 * identical to the mob's real silhouette — just recolored. Gradient assignments
 * from the mob renderers are silently discarded.
 */
export function makeColorOverrideProxy(
  ctx: CanvasRenderingContext2D,
  color: string,
): CanvasRenderingContext2D {
  const overrides = new Set(['fillStyle', 'strokeStyle', 'shadowColor']);
  return new Proxy(ctx, {
    set(target, prop: string | symbol, value: unknown): boolean {
      const key = prop as keyof CanvasRenderingContext2D;
      if (typeof prop === 'string' && overrides.has(prop)) {
        (target as unknown as Record<string, unknown>)[prop] = color;
        return true;
      }
      if (prop === 'shadowBlur') {
        (target as unknown as Record<string, unknown>).shadowBlur = 0;
        return true;
      }
      if (prop === 'globalAlpha') {
        (target as unknown as Record<string, unknown>).globalAlpha = 1;
        return true;
      }
      (target as unknown as Record<string, unknown>)[prop as string] = value;
      void key;
      return true;
    },
    get(target, prop: string | symbol): unknown {
      const v = (target as unknown as Record<string, unknown>)[prop as string];
      if (typeof v === 'function') return (v as (...args: unknown[]) => unknown).bind(target);
      return v;
    },
  }) as CanvasRenderingContext2D;
}

/**
 * Standard biped joint set. Mobs that adopt these names get the shared gait library for free.
 * Mobs may extend this union with their own joint ids (crowns, sacks, accessories).
 */
export type StandardBipedJoint =
  | 'torso'
  | 'head'
  | 'left_shoulder'
  | 'left_elbow'
  | 'left_wrist'
  | 'right_shoulder'
  | 'right_elbow'
  | 'right_wrist'
  | 'left_hip'
  | 'left_knee'
  | 'right_hip'
  | 'right_knee';
