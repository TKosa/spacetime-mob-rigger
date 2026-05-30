/**
 * Pure topology operations for the rig editor: build an "editable" skeleton
 * derived from a mob handle plus a session topology overlay (added joints,
 * hidden joints), and apply structural mutations (remove a joint).
 *
 * Decoupled from the poser UI so it can be unit-tested without DOM.
 */
import {
  defineSkeleton,
  projectJoints,
  type DefinedSkeleton,
  type Facing,
  type JointDef,
  type PartDef,
  type PoserPose,
  type PoserRigHandle,
} from './biped';

const YAW_BY_FACING: Record<Facing, number> = { north: 0, east: 90, south: 180 };

export const TOPOLOGY_YAW_BY_FACING: Readonly<Record<Facing, number>> = YAW_BY_FACING;

/** Project a body-frame vector through `rotateX(pitch) → rotateY(yaw) → rotZ(rotDeg)`
 * and return the resulting screen-2D coordinates. Mirrors the math in
 * `projectSkeleton`. */
export function bodyToScreen2D(
  v: { x: number; y: number; z: number },
  accumPitchDeg: number,
  accumRotDeg: number,
  yawDeg: number,
): { sx: number; sy: number } {
  const p = (accumPitchDeg * Math.PI) / 180;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const px = v.x;
  const py = v.y * cp - v.z * sp;
  const pz = v.y * sp + v.z * cp;
  const yawRad = (yawDeg * Math.PI) / 180;
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const yx = px * cy + pz * sy;
  const yy = py;
  const r = (accumRotDeg * Math.PI) / 180;
  const cr = Math.cos(r);
  const sr = Math.sin(r);
  return {
    sx: yx * cr - yy * sr,
    sy: yx * sr + yy * cr,
  };
}

/** Solve `bodyToScreen2D(lp, pitch, rot, yaw) = target` for a body-frame lp
 * with `lp.z = 0` (the depth degree of freedom is unobserved by screen-2D, so
 * we pick it). Returns zero on a singular system (depth-only mapping). */
export function inverseBodyToScreen2D(
  target: { sx: number; sy: number },
  accumPitchDeg: number,
  accumRotDeg: number,
  yawDeg: number,
): { x: number; y: number; z: number } {
  const ex = bodyToScreen2D({ x: 1, y: 0, z: 0 }, accumPitchDeg, accumRotDeg, yawDeg);
  const ey = bodyToScreen2D({ x: 0, y: 1, z: 0 }, accumPitchDeg, accumRotDeg, yawDeg);
  const det = ex.sx * ey.sy - ex.sy * ey.sx;
  if (Math.abs(det) < 1e-9) return { x: 0, y: 0, z: 0 };
  const a = (target.sx * ey.sy - target.sy * ey.sx) / det;
  const b = (ex.sx * target.sy - ex.sy * target.sx) / det;
  return { x: a, y: b, z: 0 };
}

/** Per-joint accumulated rotation chain at projection time — what
 * `dragJoint` needs to compensate properly when the limb is rotated. */
export interface DragRotationContext {
  pose: PoserPose;
  facing: Facing;
}

export interface ExtraJoint {
  id: string;
  parentId: string;
  position: { x: number; y: number; z: number };
}

export interface TopologyState {
  extraJoints: ExtraJoint[];
  hiddenJointIds: Set<string>;
  /** Override a joint's structural position (relative to its parent joint).
   * The editor's "drag limb" gesture writes here; the part inherits the
   * joint's transform so the limb visually follows. Missing entries fall
   * back to the authored `joint.position` from the mob skeleton. */
  jointPositionOverrides: Record<string, { x: number; y: number; z: number }>;
  /** Override a part's `localPosition` (offset from its anchor joint, in the
   * joint's body frame). The editor's "drag joint only" gesture writes here
   * with the inverse of the joint move, so the part stays put while only the
   * joint moves. Missing entries fall back to the authored `part.localPosition`. */
  partLocalPositions: Record<string, { x: number; y: number; z: number }>;
  topologySeq: number;
}

export function createTopology(): TopologyState {
  return {
    extraJoints: [],
    hiddenJointIds: new Set<string>(),
    jointPositionOverrides: {},
    partLocalPositions: {},
    topologySeq: 1,
  };
}

export interface EditableSkeleton {
  skeleton: DefinedSkeleton<string, string>;
  partJointMap: ReadonlyMap<string, string>;
  extraIds: ReadonlySet<string>;
}

/** Build the editable skeleton for the given topology overlay:
 *  - Hidden joints are removed; their direct children re-parent to the nearest
 *    visible ancestor with the cumulative bind-pose offset baked into
 *    `position` so the descendants stay where they were.
 *  - Parts whose anchor joint is hidden re-anchor to the nearest visible
 *    ancestor with `localPosition` set to the cumulative bind-pose offset, so
 *    removing a joint never deletes its visible silhouette.
 */
export function buildEditableSkeleton(
  handle: PoserRigHandle,
  topology: TopologyState,
): EditableSkeleton {
  const hidden = topology.hiddenJointIds;
  const baseById = new Map(handle.skeletonJoints.map((j) => [j.id, j]));
  const extraById = new Map(topology.extraJoints.map((e) => [e.id, e]));
  /** A joint's effective body-frame position relative to its parent: editor
   * override > authored joint.position. */
  const positionOf = (id: string): { x: number; y: number; z: number } => {
    const override = topology.jointPositionOverrides[id];
    if (override) return override;
    const src = baseById.get(id) ?? extraById.get(id);
    return src?.position ?? { x: 0, y: 0, z: 0 };
  };
  const lookup = (id: string): { parentId?: string } | undefined =>
    baseById.get(id) ?? extraById.get(id);
  const rawParent = (id: string): string | undefined => lookup(id)?.parentId;
  const visibleParent = (id: string): string | undefined => {
    let pid = rawParent(id);
    while (pid && hidden.has(pid)) pid = rawParent(pid);
    return pid;
  };
  /** Cumulative body-frame offset from the nearest visible ancestor down to
   * `id`. Bind-pose vector sum: legitimate because joint.position is authored
   * in body frame and rig rotations only come from poses, not structure. */
  const offsetToVisibleAncestor = (id: string): { x: number; y: number; z: number } => {
    const acc = { x: 0, y: 0, z: 0 };
    let curId: string | undefined = id;
    while (curId) {
      const cur = lookup(curId);
      if (!cur) break;
      const pos = positionOf(curId);
      acc.x += pos.x;
      acc.y += pos.y;
      acc.z += pos.z;
      const pid = cur.parentId;
      if (!pid || !hidden.has(pid)) break;
      curId = pid;
    }
    return acc;
  };

  const joints: JointDef<string>[] = [];
  for (const j of handle.skeletonJoints) {
    if (hidden.has(j.id)) continue;
    const parentId = visibleParent(j.id);
    // If the visible chain has hidden ancestors, bake them in via the
    // override-aware cumulative walk; otherwise just use the joint's own
    // (possibly overridden) position.
    const position = j.parentId && hidden.has(j.parentId)
      ? offsetToVisibleAncestor(j.id)
      : positionOf(j.id);
    joints.push({ id: j.id, parentId, position });
  }
  for (const e of topology.extraJoints) {
    if (hidden.has(e.id)) continue;
    const parentId = visibleParent(e.id);
    const position = e.parentId && hidden.has(e.parentId)
      ? offsetToVisibleAncestor(e.id)
      : positionOf(e.id);
    joints.push({ id: e.id, parentId, position });
  }

  const partOverride = (id: string): { x: number; y: number; z: number } | undefined =>
    topology.partLocalPositions[id];
  const partAuthored = (p: PartDef<string, string>): { x: number; y: number; z: number } => {
    const lp = p.localPosition;
    return { x: lp?.x ?? 0, y: lp?.y ?? 0, z: lp?.z ?? 0 };
  };
  const parts: PartDef<string, string>[] = handle.skeletonParts.map((p) => {
    const effective = partOverride(p.id) ?? partAuthored(p);
    if (!hidden.has(p.jointId)) {
      return { ...p, localPosition: { ...effective } };
    }
    const newAnchor = visibleParent(p.jointId);
    if (!newAnchor) return { ...p, localPosition: { ...effective } };
    const baked = offsetToVisibleAncestor(p.jointId);
    return {
      ...p,
      jointId: newAnchor,
      localPosition: {
        x: effective.x + baked.x,
        y: effective.y + baked.y,
        z: effective.z + baked.z,
      },
    };
  });

  const skeleton = defineSkeleton({ joints, parts });
  const partJointMap = new Map(parts.map((p) => [p.id, p.jointId]));
  const extraIds = new Set(topology.extraJoints.map((e) => e.id));
  return { skeleton, partJointMap, extraIds };
}

/** Look up a joint's authored body-frame position relative to its parent (from
 * either the base skeleton or the topology's extras). */
function authoredJointPosition(
  handle: PoserRigHandle,
  topology: TopologyState,
  jointId: string,
): { x: number; y: number; z: number } | null {
  const base = handle.skeletonJoints.find((j) => j.id === jointId);
  if (base) return { x: base.position.x, y: base.position.y, z: base.position.z };
  const extra = topology.extraJoints.find((e) => e.id === jointId);
  if (extra) return { x: extra.position.x, y: extra.position.y, z: extra.position.z };
  return null;
}

/** Translate a limb. The joint that anchors the limb moves by `delta` in
 * body-frame; parts attached to that joint inherit the joint's transform, so
 * the whole limb (and any descendant joints/parts) translates with it.
 *
 * Use this for "drag the body part" gestures. */
export function dragLimb(
  handle: PoserRigHandle,
  topology: TopologyState,
  jointId: string,
  delta: { x: number; y: number; z: number },
): void {
  const cur = topology.jointPositionOverrides[jointId]
    ?? authoredJointPosition(handle, topology, jointId);
  if (!cur) return;
  topology.jointPositionOverrides[jointId] = {
    x: cur.x + delta.x,
    y: cur.y + delta.y,
    z: cur.z + delta.z,
  };
}

/** Translate a joint without moving anything else. The joint's structural
 * position shifts by `delta`; everything that hangs off it gets a
 * compensating shift so it visually stays put:
 *  - parts directly attached (`part.jointId === jointId`) get the
 *    compensation on their `localPosition`;
 *  - direct child joints get the compensation on their `position`. Their
 *    own descendants are relative to them, so pinning the direct children
 *    holds the whole subtree.
 *
 * Without a `rotation` context, the compensation is plain `-delta` (correct
 * when the joint isn't rotated). With it, the compensation accounts for the
 * joint's accumulated rotation chain — without that, a rotated limb shifts
 * on screen because its `localPosition` rotates through the chain and a
 * naive `-delta` doesn't cancel.
 *
 * Use this for "drag the joint handle" gestures. */
export function dragJoint(
  handle: PoserRigHandle,
  topology: TopologyState,
  jointId: string,
  delta: { x: number; y: number; z: number },
  rotation?: DragRotationContext,
): void {
  dragLimb(handle, topology, jointId, delta);

  let compensation = { x: -delta.x, y: -delta.y, z: -delta.z };
  if (rotation) {
    // Need: chain_J(lp_diff) = -parent_chain(delta), in screen 2D.
    const yawDeg = YAW_BY_FACING[rotation.facing];
    const baseSkel = buildEditableSkeleton(handle, topology).skeleton;
    const projected = projectJoints(baseSkel, rotation.facing, rotation.pose);
    const target = projected.find((j) => j.id === jointId);
    const parentId = handle.skeletonJoints.find((j) => j.id === jointId)?.parentId
      ?? topology.extraJoints.find((e) => e.id === jointId)?.parentId;
    const parent = parentId ? projected.find((j) => j.id === parentId) : null;
    const targetPitch = target?.pitchDeg ?? 0;
    const targetRot = target?.rotDeg ?? 0;
    const parentPitch = parent?.pitchDeg ?? 0;
    const parentRot = parent?.rotDeg ?? 0;
    const jointShift = bodyToScreen2D(delta, parentPitch, parentRot, yawDeg);
    compensation = inverseBodyToScreen2D(
      { sx: -jointShift.sx, sy: -jointShift.sy },
      targetPitch,
      targetRot,
      yawDeg,
    );
  }

  // Compensate parts attached to this joint.
  for (const part of handle.skeletonParts) {
    if (part.jointId !== jointId) continue;
    const cur = topology.partLocalPositions[part.id]
      ?? { x: part.localPosition?.x ?? 0, y: part.localPosition?.y ?? 0, z: part.localPosition?.z ?? 0 };
    topology.partLocalPositions[part.id] = {
      x: cur.x + compensation.x,
      y: cur.y + compensation.y,
      z: cur.z + compensation.z,
    };
  }
  // Compensate direct child joints (base + extras).
  const compensateChild = (childId: string) => {
    const cur = topology.jointPositionOverrides[childId] ?? authoredJointPosition(handle, topology, childId);
    if (!cur) return;
    topology.jointPositionOverrides[childId] = {
      x: cur.x + compensation.x,
      y: cur.y + compensation.y,
      z: cur.z + compensation.z,
    };
  };
  for (const j of handle.skeletonJoints) {
    if (j.parentId === jointId) compensateChild(j.id);
  }
  for (const e of topology.extraJoints) {
    if (e.parentId === jointId) compensateChild(e.id);
  }
}

/** Remove a joint from the topology. For an extra joint: splice and re-parent
 * any child extras to its parent. For a base joint: hide it. Returns false if
 * the removal is rejected (root, unknown id, or already hidden). */
export function removeJoint(
  handle: PoserRigHandle,
  topology: TopologyState,
  jointId: string,
): boolean {
  if (jointId === 'root') return false;
  const extraIdx = topology.extraJoints.findIndex((e) => e.id === jointId);
  if (extraIdx >= 0) {
    const removed = topology.extraJoints[extraIdx];
    for (const e of topology.extraJoints) {
      if (e.parentId === removed.id) e.parentId = removed.parentId;
    }
    topology.extraJoints.splice(extraIdx, 1);
    return true;
  }
  if (topology.hiddenJointIds.has(jointId)) return false;
  if (!handle.skeletonJoints.some((j) => j.id === jointId)) return false;
  topology.hiddenJointIds.add(jointId);
  return true;
}
