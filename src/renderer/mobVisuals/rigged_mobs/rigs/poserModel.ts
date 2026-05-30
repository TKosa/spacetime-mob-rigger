/**
 * Pure model + actions for the rig editor: state shape, snapshot ops, pose
 * math, projection, undo capture/apply, and high-level editor actions
 * (add joint, remove joint, drag limb, drag joint, reset pose, mirror).
 *
 * No DOM, no canvas, no event listeners — testable headlessly. The poser app
 * (`_poser.ts`) wires DOM events to these actions and renders the result.
 */
import { childAngelPoserHandle } from '../mobs/childAngelMob';
import { goblinPoserHandle } from '../mobs/goblinMob';
import { riggedKingSlimePoserHandle } from '../mobs/riggedKingSlimeMob';
import { totemGolemPoserHandle } from '../mobs/totemGolemMob';
import type { SheetFacing, SheetAction } from '../../spriteSheets';
import {
  projectJoints as projectSkeletonJoints,
  projectSkeleton,
  type PoserPose,
  type PoserRigHandle,
  type RigPose,
} from './biped';
import {
  buildEditableSkeleton as buildEditableSkeletonPure,
  dragJoint as topologyDragJoint,
  dragLimb as topologyDragLimb,
  removeJoint as topologyRemoveJoint,
  type DragRotationContext,
  type EditableSkeleton,
  type ExtraJoint,
} from './topology';
import {
  getBipedActionClip,
  setBipedActionClip,
  type RigClip,
} from './gaits';

export const UNDO_LIMIT = 80;

// --- Mob entries -----------------------------------------------------------

export interface PoserMobEntry {
  readonly name: string;
  readonly label: string;
  readonly handle: PoserRigHandle;
  readonly spriteSize: number;
  readonly verticalBias: number;
  readonly cycleSeconds: number;
}

export const MOBS: readonly PoserMobEntry[] = [
  { name: 'goblin', label: 'Goblin', handle: goblinPoserHandle, spriteSize: 320, verticalBias: 0.2, cycleSeconds: 0.55 },
  { name: 'totem_golem', label: 'Totem Golem', handle: totemGolemPoserHandle, spriteSize: 300, verticalBias: 0.18, cycleSeconds: 1.6 },
  { name: 'child_angel', label: 'Child Angel', handle: childAngelPoserHandle, spriteSize: 300, verticalBias: 0.2, cycleSeconds: 1.256 },
  { name: 'rigged_king_slime', label: 'Rigged King Slime', handle: riggedKingSlimePoserHandle, spriteSize: 300, verticalBias: 0.16, cycleSeconds: 1 },
];

// --- Keyframe types --------------------------------------------------------

export interface KeyframeTemplate {
  id: number;
  label: string;
  pose: PoserPose;
  jointPositionOverrides: Record<string, { x: number; y: number; z: number }>;
  partLocalPositions: Record<string, { x: number; y: number; z: number }>;
}

export interface TimelineKeyframe {
  id: number;
  templateId: number | null;
  pose: PoserPose;
  jointPositionOverrides: Record<string, { x: number; y: number; z: number }>;
  partLocalPositions: Record<string, { x: number; y: number; z: number }>;
  t: number;
}

export interface ActionKeyframes {
  templates: KeyframeTemplate[];
  timeline: TimelineKeyframe[];
}

export type KeyframeStore = Record<SheetAction, ActionKeyframes>;

export function cloneKeyframeTemplate(k: KeyframeTemplate): KeyframeTemplate {
  return {
    id: k.id,
    label: k.label,
    pose: clonePose(k.pose),
    jointPositionOverrides: cloneVecMap(k.jointPositionOverrides),
    partLocalPositions: cloneVecMap(k.partLocalPositions),
  };
}

export function cloneTimelineKeyframe(k: TimelineKeyframe): TimelineKeyframe {
  return {
    id: k.id,
    templateId: k.templateId,
    pose: clonePose(k.pose),
    jointPositionOverrides: cloneVecMap(k.jointPositionOverrides),
    partLocalPositions: cloneVecMap(k.partLocalPositions),
    t: k.t,
  };
}

export function cloneKeyframeStore(store: KeyframeStore): KeyframeStore {
  return {
    idle: {
      templates: store.idle.templates.map(cloneKeyframeTemplate),
      timeline: store.idle.timeline.map(cloneTimelineKeyframe),
    },
    moving: {
      templates: store.moving.templates.map(cloneKeyframeTemplate),
      timeline: store.moving.timeline.map(cloneTimelineKeyframe),
    },
  };
}

// --- Snapshot types --------------------------------------------------------

export interface PoseDeltaSnapshot {
  rotations: Record<string, number>;
  pitches: Record<string, number>;
  rootOffset: { x: number; y: number; z: number };
}

export interface TopologySnapshot {
  extras: ExtraJoint[];
  hidden: string[];
  jointPositionOverrides: Record<string, { x: number; y: number; z: number }>;
  partLocalPositions: Record<string, { x: number; y: number; z: number }>;
  nextSeq: number;
}

export interface WorldSnapshot {
  pose: PoseDeltaSnapshot;
  keyframes: KeyframeStore;
  topology: TopologySnapshot;
}

// --- Domain state ---------------------------------------------------------

/** The pure-data slice of the poser app: pose deltas, topology overlays, and
 * authoring keyframes. UI ephemera (drag tracking, hover, view flags, undo
 * stacks, mode flags, timeline cursor) lives in `_poser.ts` alongside the
 * DOM wiring. */
export interface PoserDomainState {
  entry: PoserMobEntry;
  facing: SheetFacing;
  action: SheetAction;
  rotations: Record<string, number>;
  pitches: Record<string, number>;
  rootOffset: { x: number; y: number; z: number };
  phase: number;
  extraJoints: ExtraJoint[];
  hiddenJointIds: Set<string>;
  jointPositionOverrides: Record<string, { x: number; y: number; z: number }>;
  partLocalPositions: Record<string, { x: number; y: number; z: number }>;
  topologySeq: number;
  keyframes: KeyframeStore;
  keyframeIdSeq: number;
  /** Monotonic counter bumped on every edit to pose deltas. The mask cache
   * keys on this so it can detect staleness without serialising the pose. */
  poseVersion: number;
}

export function createInitialDomainState(
  entry: PoserMobEntry,
  facing: SheetFacing,
  action: SheetAction,
  initialKeyframes: { keyframes: KeyframeStore; nextId: number },
): PoserDomainState {
  return {
    entry,
    facing,
    action,
    rotations: {},
    pitches: {},
    rootOffset: { x: 0, y: 0, z: 0 },
    phase: 0,
    extraJoints: [],
    hiddenJointIds: new Set<string>(),
    jointPositionOverrides: {},
    partLocalPositions: {},
    topologySeq: 1,
    keyframes: initialKeyframes.keyframes,
    keyframeIdSeq: initialKeyframes.nextId,
    poseVersion: 0,
  };
}

// --- Misc helpers ----------------------------------------------------------

const EPS = 1e-4;

export function touch(state: PoserDomainState): void {
  state.poseVersion += 1;
}

export function cloneVecMap(
  src: Record<string, { x: number; y: number; z: number }>,
): Record<string, { x: number; y: number; z: number }> {
  const out: Record<string, { x: number; y: number; z: number }> = {};
  for (const [k, v] of Object.entries(src)) out[k] = { ...v };
  return out;
}

function vecMapsEqual(
  a: Record<string, { x: number; y: number; z: number }>,
  b: Record<string, { x: number; y: number; z: number }>,
): boolean {
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  for (const k of aKeys) {
    const av = a[k];
    const bv = b[k];
    if (!bv || av.x !== bv.x || av.y !== bv.y || av.z !== bv.z) return false;
  }
  return true;
}

// --- Pose math -------------------------------------------------------------

export function getBasePose(state: PoserDomainState): PoserPose {
  return state.entry.handle.getBasePose(state.facing, state.action, state.phase);
}

export function editorSnapshot(state: PoserDomainState): PoseDeltaSnapshot {
  return {
    rotations: state.rotations,
    pitches: state.pitches,
    rootOffset: state.rootOffset,
  };
}

/** Current editor pose channels (absolute pose in rig space). */
export function buildPose(state: PoserDomainState): PoserPose {
  return completePoseForRig(state, {
    rootPosition: state.rootOffset,
    jointRotationsDeg: state.rotations,
    jointPitchDeg: state.pitches,
  });
}

/** Fill in any missing joint channels with zero so a stored pose has every
 * joint represented. Used when persisting a pose into a keyframe template. */
export function completePoseForRig(state: PoserDomainState, pose: PoserPose): PoserPose {
  const root = pose.rootPosition ?? {};
  const rotations: Record<string, number> = {};
  const pitches: Record<string, number> = {};
  for (const jointId of state.entry.handle.skeletonJoints.map((j) => j.id)) {
    rotations[jointId] = pose.jointRotationsDeg?.[jointId] ?? 0;
    pitches[jointId] = pose.jointPitchDeg?.[jointId] ?? 0;
  }
  return {
    ...pose,
    rootPosition: {
      x: root.x ?? 0,
      y: root.y ?? 0,
      z: root.z ?? 0,
    },
    jointRotationsDeg: rotations,
    jointPitchDeg: pitches,
  };
}

/** Load an absolute pose into the editor working channels. */
export function loadPoseIntoEditor(state: PoserDomainState, pose: PoserPose): void {
  const target = completePoseForRig(state, pose);
  const targetRoot = target.rootPosition ?? {};
  state.rotations = { ...(target.jointRotationsDeg ?? {}) };
  state.pitches = { ...(target.jointPitchDeg ?? {}) };
  state.rootOffset = {
    x: targetRoot.x ?? 0,
    y: targetRoot.y ?? 0,
    z: targetRoot.z ?? 0,
  };
  touch(state);
}

export function loadBasePoseIntoEditor(state: PoserDomainState): void {
  loadPoseIntoEditor(state, getBasePose(state));
}

export function loadPoseTemplateIntoEditor(state: PoserDomainState, template: KeyframeTemplate): void {
  loadPoseIntoEditor(state, template.pose);
  state.jointPositionOverrides = cloneVecMap(template.jointPositionOverrides);
  state.partLocalPositions = cloneVecMap(template.partLocalPositions);
  touch(state);
}

export function loadTimelineKeyframeIntoEditor(state: PoserDomainState, keyframe: TimelineKeyframe): void {
  loadPoseIntoEditor(state, keyframe.pose);
  state.jointPositionOverrides = cloneVecMap(keyframe.jointPositionOverrides);
  state.partLocalPositions = cloneVecMap(keyframe.partLocalPositions);
  touch(state);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(a: PoserPose, b: PoserPose, t: number): PoserPose {
  const outRoot = {
    x: lerp(a.rootPosition?.x ?? 0, b.rootPosition?.x ?? 0, t),
    y: lerp(a.rootPosition?.y ?? 0, b.rootPosition?.y ?? 0, t),
    z: lerp(a.rootPosition?.z ?? 0, b.rootPosition?.z ?? 0, t),
  };
  const outRot: Record<string, number> = {};
  const outPitch: Record<string, number> = {};
  const rotKeys = new Set<string>([
    ...Object.keys(a.jointRotationsDeg ?? {}),
    ...Object.keys(b.jointRotationsDeg ?? {}),
  ]);
  for (const key of rotKeys) {
    outRot[key] = lerp(a.jointRotationsDeg?.[key] ?? 0, b.jointRotationsDeg?.[key] ?? 0, t);
  }
  const pitchKeys = new Set<string>([
    ...Object.keys(a.jointPitchDeg ?? {}),
    ...Object.keys(b.jointPitchDeg ?? {}),
  ]);
  for (const key of pitchKeys) {
    outPitch[key] = lerp(a.jointPitchDeg?.[key] ?? 0, b.jointPitchDeg?.[key] ?? 0, t);
  }
  return { rootPosition: outRoot, jointRotationsDeg: outRot, jointPitchDeg: outPitch };
}

function lerpVecMap(
  a: Record<string, { x: number; y: number; z: number }>,
  b: Record<string, { x: number; y: number; z: number }>,
  t: number,
  baseline: Record<string, { x: number; y: number; z: number }>,
): Record<string, { x: number; y: number; z: number }> {
  const out: Record<string, { x: number; y: number; z: number }> = {};
  const keys = new Set<string>([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const base = baseline[key] ?? { x: 0, y: 0, z: 0 };
    const av = a[key] ?? base;
    const bv = b[key] ?? base;
    const next = {
      x: lerp(av.x, bv.x, t),
      y: lerp(av.y, bv.y, t),
      z: lerp(av.z, bv.z, t),
    };
    if (Math.abs(next.x - base.x) <= 1e-6 && Math.abs(next.y - base.y) <= 1e-6 && Math.abs(next.z - base.z) <= 1e-6) {
      continue;
    }
    out[key] = next;
  }
  return out;
}

export function sampleTimelineKeyframeAtPhase(
  state: PoserDomainState,
  action: SheetAction,
  phase: number,
): TimelineKeyframe | null {
  const actionStore = state.keyframes[action];
  if (!actionStore?.timeline) return null;

  const jointBaseline: Record<string, { x: number; y: number; z: number }> = {};
  for (const j of state.entry.handle.skeletonJoints) {
    jointBaseline[j.id] = { x: j.position.x, y: j.position.y, z: j.position.z };
  }
  for (const e of state.extraJoints) {
    jointBaseline[e.id] = { x: e.position.x, y: e.position.y, z: e.position.z };
  }
  const partBaseline: Record<string, { x: number; y: number; z: number }> = {};
  for (const p of state.entry.handle.skeletonParts) {
    partBaseline[p.id] = {
      x: p.localPosition?.x ?? 0,
      y: p.localPosition?.y ?? 0,
      z: p.localPosition?.z ?? 0,
    };
  }

  const timeline = actionStore.timeline.slice().sort((a, b) => a.t - b.t);
  if (timeline.length === 0) return null;
  if (timeline.length === 1) return cloneTimelineKeyframe(timeline[0]);
  const p = Math.max(0, Math.min(1, phase));
  if (p <= timeline[0].t) return cloneTimelineKeyframe(timeline[0]);
  for (let i = 1; i < timeline.length; i += 1) {
    const prev = timeline[i - 1];
    const next = timeline[i];
    if (p > next.t) continue;
    const span = next.t - prev.t;
    if (span <= 1e-6) return cloneTimelineKeyframe(next);
    const localT = (p - prev.t) / span;
    return {
      // Synthetic preview keyframe (not persisted in library/timeline).
      id: -1,
      templateId: null,
      t: p,
      pose: completePoseForRig(state, lerpPose(prev.pose, next.pose, localT)),
      jointPositionOverrides: lerpVecMap(prev.jointPositionOverrides, next.jointPositionOverrides, localT, jointBaseline),
      partLocalPositions: lerpVecMap(prev.partLocalPositions, next.partLocalPositions, localT, partBaseline),
    };
  }
  return cloneTimelineKeyframe(timeline[timeline.length - 1]);
}

export function loadTimelinePreviewIntoEditor(
  state: PoserDomainState,
  action: SheetAction,
  phase: number,
): void {
  const sampled = sampleTimelineKeyframeAtPhase(state, action, phase);
  if (!sampled) {
    loadBasePoseIntoEditor(state);
    state.jointPositionOverrides = {};
    state.partLocalPositions = {};
    touch(state);
    return;
  }
  loadTimelineKeyframeIntoEditor(state, sampled);
}

/** Reflect a pose across the sagittal plane: swap left↔right joint values for
 * rotations + pitches, flip the sign of root-x and screen-z rotations. The
 * rig has no joint-translation channel, so there's nothing else to mirror at
 * pose level (topology overrides are mirrored separately if at all). */
export function mirrorPose(pose: PoserPose): PoserPose {
  const swapKey = (k: string) =>
    k.startsWith('left_') ? 'right_' + k.slice(5)
      : k.startsWith('right_') ? 'left_' + k.slice(6)
        : k;
  const swapNumMap = (
    m: Readonly<Record<string, number>> | undefined,
    sign: 1 | -1,
  ): Record<string, number> | undefined => {
    if (!m) return undefined;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(m)) out[swapKey(k)] = v * sign;
    return out;
  };
  const root = pose.rootPosition;
  return {
    ...pose,
    rootPosition: root
      ? { x: -(root.x ?? 0), y: root.y ?? 0, z: root.z ?? 0 }
      : undefined,
    jointRotationsDeg: swapNumMap(pose.jointRotationsDeg, -1),
    jointPitchDeg: swapNumMap(pose.jointPitchDeg, 1),
  };
}

// --- Snapshot ops ----------------------------------------------------------

/** Strip channels that are effectively zero so stored snapshots stay minimal. */
export function pruneSnapshot(snap: PoseDeltaSnapshot): PoseDeltaSnapshot {
  const rotations: Record<string, number> = {};
  for (const [k, v] of Object.entries(snap.rotations)) if (Math.abs(v) > EPS) rotations[k] = v;
  const pitches: Record<string, number> = {};
  for (const [k, v] of Object.entries(snap.pitches)) if (Math.abs(v) > EPS) pitches[k] = v;
  return { rotations, pitches, rootOffset: snap.rootOffset };
}

export function cloneSnapshot(state: PoserDomainState): PoseDeltaSnapshot {
  return pruneSnapshot({
    rotations: { ...state.rotations },
    pitches: { ...state.pitches },
    rootOffset: { ...state.rootOffset },
  });
}

export function applySnapshot(state: PoserDomainState, snapshot: PoseDeltaSnapshot): void {
  state.rotations = { ...snapshot.rotations };
  state.pitches = { ...snapshot.pitches };
  state.rootOffset = { ...snapshot.rootOffset };
  touch(state);
}

export function snapshotsEqual(a: PoseDeltaSnapshot, b: PoseDeltaSnapshot): boolean {
  if (a.rootOffset.x !== b.rootOffset.x || a.rootOffset.y !== b.rootOffset.y || a.rootOffset.z !== b.rootOffset.z) return false;
  const aRot = Object.keys(a.rotations);
  const bRot = Object.keys(b.rotations);
  if (aRot.length !== bRot.length) return false;
  for (const k of aRot) if (a.rotations[k] !== b.rotations[k]) return false;
  const aPitch = Object.keys(a.pitches);
  const bPitch = Object.keys(b.pitches);
  if (aPitch.length !== bPitch.length) return false;
  for (const k of aPitch) if (a.pitches[k] !== b.pitches[k]) return false;
  return true;
}

export function cloneTopology(t: TopologySnapshot): TopologySnapshot {
  return {
    extras: t.extras.map((e) => ({ id: e.id, parentId: e.parentId, position: { ...e.position } })),
    hidden: [...t.hidden],
    jointPositionOverrides: cloneVecMap(t.jointPositionOverrides),
    partLocalPositions: cloneVecMap(t.partLocalPositions),
    nextSeq: t.nextSeq,
  };
}

export function topologiesEqual(a: TopologySnapshot, b: TopologySnapshot): boolean {
  if (a.nextSeq !== b.nextSeq) return false;
  if (a.hidden.length !== b.hidden.length) return false;
  for (let i = 0; i < a.hidden.length; i += 1) if (a.hidden[i] !== b.hidden[i]) return false;
  if (a.extras.length !== b.extras.length) return false;
  for (let i = 0; i < a.extras.length; i += 1) {
    const ae = a.extras[i];
    const be = b.extras[i];
    if (ae.id !== be.id || ae.parentId !== be.parentId) return false;
    if (ae.position.x !== be.position.x || ae.position.y !== be.position.y || ae.position.z !== be.position.z) return false;
  }
  return vecMapsEqual(a.jointPositionOverrides, b.jointPositionOverrides)
    && vecMapsEqual(a.partLocalPositions, b.partLocalPositions);
}

export function captureTopology(state: PoserDomainState): TopologySnapshot {
  return {
    extras: state.extraJoints.map((e) => ({ id: e.id, parentId: e.parentId, position: { ...e.position } })),
    hidden: [...state.hiddenJointIds].sort(),
    jointPositionOverrides: cloneVecMap(state.jointPositionOverrides),
    partLocalPositions: cloneVecMap(state.partLocalPositions),
    nextSeq: state.topologySeq,
  };
}

export function applyTopology(state: PoserDomainState, t: TopologySnapshot): void {
  const cloned = cloneTopology(t);
  state.extraJoints = cloned.extras;
  state.hiddenJointIds = new Set(cloned.hidden);
  state.jointPositionOverrides = cloned.jointPositionOverrides;
  state.partLocalPositions = cloned.partLocalPositions;
  state.topologySeq = cloned.nextSeq;
  touch(state);
}

export function captureWorld(state: PoserDomainState): WorldSnapshot {
  return {
    pose: cloneSnapshot(state),
    keyframes: cloneKeyframeStore(state.keyframes),
    topology: captureTopology(state),
  };
}

export function applyWorld(state: PoserDomainState, w: WorldSnapshot): void {
  applySnapshot(state, w.pose);
  state.keyframes = cloneKeyframeStore(w.keyframes);
  applyTopology(state, w.topology);
  syncAllClipsFromKeyframes(state);
}

export function worldsEqual(a: WorldSnapshot, b: WorldSnapshot): boolean {
  if (!snapshotsEqual(a.pose, b.pose)) return false;
  if (!topologiesEqual(a.topology, b.topology)) return false;
  for (const action of ['idle', 'moving'] as const) {
    const aAction = a.keyframes[action];
    const bAction = b.keyframes[action];
    if (aAction.templates.length !== bAction.templates.length || aAction.timeline.length !== bAction.timeline.length) return false;
    for (let i = 0; i < aAction.templates.length; i += 1) {
      const ak = aAction.templates[i];
      const bk = bAction.templates[i];
      if (ak.id !== bk.id || ak.label !== bk.label || ak.pose !== bk.pose) return false;
    }
    for (let i = 0; i < aAction.timeline.length; i += 1) {
      const ak = aAction.timeline[i];
      const bk = bAction.timeline[i];
      if (ak.id !== bk.id || ak.templateId !== bk.templateId || ak.t !== bk.t || ak.pose !== bk.pose) return false;
    }
  }
  return true;
}

export function pushUndo(stack: WorldSnapshot[], entry: WorldSnapshot): void {
  stack.push(entry);
  if (stack.length > UNDO_LIMIT) stack.shift();
}

// --- Keyframe / clip sync --------------------------------------------------

export function syncClipFromKeyframes(state: PoserDomainState, action: SheetAction): void {
  const placed = state.keyframes[action].timeline
    .slice()
    .sort((a, b) => a.t - b.t);
  setBipedActionClip(action, {
    keyframes: placed.map((e) => ({
      t: e.t,
      pose: e.pose,
      label: e.templateId === null
        ? 'Deleted pose'
        : (state.keyframes[action].templates.find((template) => template.id === e.templateId)?.label ?? 'Deleted pose'),
    })),
  } as unknown as RigClip<string>, state.entry.name);
}

export function syncAllClipsFromKeyframes(state: PoserDomainState): void {
  syncClipFromKeyframes(state, 'idle');
  syncClipFromKeyframes(state, 'moving');
}

export function buildKeyframesFromCurrentClips(seqStart: number, mobName: string): { keyframes: KeyframeStore; nextId: number } {
  let id = seqStart;
  const fromClip = (action: SheetAction): ActionKeyframes => {
    const kfs = getBipedActionClip(action, mobName).keyframes as ReadonlyArray<{ t: number; pose: PoserPose; label?: string }>;
    const templates: KeyframeTemplate[] = [];
    const timeline: TimelineKeyframe[] = [];
    for (let i = 0; i < kfs.length; i += 1) {
      const k = kfs[i];
      const templateId = id++;
      const label = k.label ?? `${action} #${i}`;
      templates.push({
        id: templateId,
        label,
        pose: clonePose(k.pose),
        jointPositionOverrides: {},
        partLocalPositions: {},
      });
      timeline.push({
        id: id++,
        templateId,
        pose: clonePose(k.pose),
        jointPositionOverrides: {},
        partLocalPositions: {},
        t: k.t,
      });
    }
    return { templates, timeline };
  };
  return {
    keyframes: { idle: fromClip('idle'), moving: fromClip('moving') },
    nextId: id,
  };
}

// --- Editable skeleton (cached) -------------------------------------------

const editableSkeletonCache = new WeakMap<PoserRigHandle, { key: string; built: EditableSkeleton }>();

export function buildEditableSkeleton(state: PoserDomainState): EditableSkeleton {
  const handle = state.entry.handle;
  const hiddenList = [...state.hiddenJointIds].sort().join(',');
  const extraKey = state.extraJoints
    .map((e) => `${e.id}:${e.parentId}:${e.position.x},${e.position.y},${e.position.z}`)
    .join('|');
  const serializeMap = (m: Record<string, { x: number; y: number; z: number }>) =>
    Object.keys(m).sort().map((k) => {
      const v = m[k];
      return `${k}:${v.x},${v.y},${v.z}`;
    }).join('|');
  const overrideKey = serializeMap(state.jointPositionOverrides);
  const partLocalKey = serializeMap(state.partLocalPositions);
  const key = `${hiddenList}#${extraKey}#${overrideKey}#${partLocalKey}`;
  const cached = editableSkeletonCache.get(handle);
  if (cached && cached.key === key) return cached.built;
  const built = buildEditableSkeletonPure(handle, {
    extraJoints: state.extraJoints,
    hiddenJointIds: state.hiddenJointIds,
    jointPositionOverrides: state.jointPositionOverrides,
    partLocalPositions: state.partLocalPositions,
    topologySeq: state.topologySeq,
  });
  editableSkeletonCache.set(handle, { key, built });
  return built;
}

export interface ProjectedJointLite {
  id: string;
  x: number;
  y: number;
  depth: number;
  rotDeg: number;
  pitchDeg: number;
  isExtra: boolean;
}

export interface ProjectedPartLite {
  id: string;
  jointId: string;
  x: number;
  y: number;
  depth: number;
  rotationDeg: number;
  scaleX: number;
  scaleY: number;
}

function poseForProjection(pose: PoserPose): RigPose<string> {
  return {
    rootPosition: pose.rootPosition,
    jointRotationsDeg: pose.jointRotationsDeg,
    jointPitchDeg: pose.jointPitchDeg,
  } as RigPose<string>;
}

export function projectAllJoints(state: PoserDomainState, pose: PoserPose): ProjectedJointLite[] {
  const { skeleton, extraIds } = buildEditableSkeleton(state);
  const offset = state.entry.handle.bodyYOffset;
  return projectSkeletonJoints(skeleton, state.facing, poseForProjection(pose)).map((j) => ({
    id: j.id,
    x: j.x,
    y: j.y + offset,
    depth: j.depth,
    rotDeg: j.rotDeg,
    pitchDeg: j.pitchDeg,
    isExtra: extraIds.has(j.id),
  }));
}

export function projectAllParts(state: PoserDomainState, pose: PoserPose): ProjectedPartLite[] {
  const { skeleton, partJointMap } = buildEditableSkeleton(state);
  const offset = state.entry.handle.bodyYOffset;
  const projected = projectSkeleton(skeleton, state.facing, poseForProjection(pose));
  return projected.map((p) => ({
    id: p.id,
    jointId: partJointMap.get(p.id) ?? p.id,
    x: p.x,
    y: p.y + offset,
    depth: p.depth,
    rotationDeg: p.rotationDeg,
    scaleX: p.scaleX,
    scaleY: p.scaleY,
  }));
}

// --- Actions ---------------------------------------------------------------
//
// These are the user-level operations the controller invokes. They mutate
// state in place (mirroring the existing live-drag idiom) and bump the pose
// version so caches invalidate. Snapshot capture/apply for undo is the
// caller's responsibility — most callers do `pushUndo(captureWorld()); act();`.

export function resetPose(state: PoserDomainState): void {
  loadBasePoseIntoEditor(state);
}

/** Drop pose channels for joints that no longer exist (because they were
 * structurally removed). Idempotent. */
export function pruneOrphanChannels(state: PoserDomainState): void {
  const valid = new Set<string>();
  for (const j of state.entry.handle.skeletonJoints) valid.add(j.id);
  for (const e of state.extraJoints) valid.add(e.id);
  for (const id of Object.keys(state.rotations)) if (!valid.has(id)) delete state.rotations[id];
  for (const id of Object.keys(state.pitches)) if (!valid.has(id)) delete state.pitches[id];
}

export interface AddJointResult {
  newJointId: string;
}

/** Add a new editor-only joint as a child of `parentJointId` at `position`
 * (parent's body frame). Returns the generated id. */
export function addJoint(
  state: PoserDomainState,
  parentJointId: string,
  position: { x: number; y: number; z: number },
): AddJointResult {
  const newJointId = `joint_${String(state.topologySeq).padStart(3, '0')}`;
  state.topologySeq += 1;
  state.extraJoints.push({
    id: newJointId,
    parentId: parentJointId,
    position: { ...position },
  });
  touch(state);
  return { newJointId };
}

/** Remove a joint (extra or base) from the editor's topology. Parts
 * attached to it re-anchor at their visible ancestor; descendants
 * re-parent the same way. Returns false if the removal is rejected
 * (root, unknown id, or already hidden). */
export function removeJoint(state: PoserDomainState, jointId: string): boolean {
  const ok = topologyRemoveJoint(state.entry.handle, state, jointId);
  if (!ok) return false;
  pruneOrphanChannels(state);
  touch(state);
  return true;
}

/** "Drag the limb" gesture — moves the joint and its descendants/parts
 * follow naturally. */
export function dragLimb(
  state: PoserDomainState,
  jointId: string,
  delta: { x: number; y: number; z: number },
): void {
  topologyDragLimb(state.entry.handle, state, jointId, delta);
  touch(state);
}

/** "Drag the joint handle only" gesture — the joint moves; attached parts
 * and direct child joints are compensated so the rest of the limb tree
 * stays put. With `rotation` context, the compensation accounts for the
 * joint's accumulated rotation chain. */
export function dragJoint(
  state: PoserDomainState,
  jointId: string,
  delta: { x: number; y: number; z: number },
  rotation?: DragRotationContext,
): void {
  topologyDragJoint(state.entry.handle, state, jointId, delta, rotation);
  touch(state);
}

// --- Topology query helpers -----------------------------------------------

/** Effective parent of a visible joint after re-parenting past hidden ones. */
export function effectiveParentId(state: PoserDomainState, jointId: string): string | null {
  const handle = state.entry.handle;
  const baseById = new Map(handle.skeletonJoints.map((j) => [j.id, j]));
  const extraById = new Map(state.extraJoints.map((e) => [e.id, e]));
  let pid: string | undefined = baseById.get(jointId)?.parentId ?? extraById.get(jointId)?.parentId;
  while (pid && state.hiddenJointIds.has(pid)) {
    pid = baseById.get(pid)?.parentId ?? extraById.get(pid)?.parentId;
  }
  return pid ?? null;
}

export function isJointVisible(state: PoserDomainState, jointId: string): boolean {
  if (state.hiddenJointIds.has(jointId)) return false;
  for (const j of state.entry.handle.skeletonJoints) if (j.id === jointId) return true;
  return state.extraJoints.some((e) => e.id === jointId);
}

/** True iff the user has any pose-delta or topology override set. The view
 * uses this to flip a "modified" indicator on the canvas. */
export function hasUserDeltas(state: PoserDomainState): boolean {
  return Object.keys(state.rotations).length > 0
    || Object.keys(state.pitches).length > 0
    || Object.keys(state.jointPositionOverrides).length > 0
    || Object.keys(state.partLocalPositions).length > 0
    || state.rootOffset.x !== 0
    || state.rootOffset.y !== 0
    || state.rootOffset.z !== 0;
}

// --- JSON serialization ---------------------------------------------------

export function poseToJson(state: PoserDomainState): string {
  return JSON.stringify({
    rootPosition: state.rootOffset,
    jointRotationsDeg: state.rotations,
    jointPitchDeg: state.pitches,
    jointPositionOverrides: state.jointPositionOverrides,
    partLocalPositions: state.partLocalPositions,
    phase: state.phase,
  }, null, 2);
}

export function poseToTsSnippet(state: PoserDomainState): string {
  return [
    '{',
    `  rootPosition: ${JSON.stringify(state.rootOffset)},`,
    `  jointRotationsDeg: ${JSON.stringify(state.rotations, null, 2).replace(/\n/g, '\n  ')},`,
    `  jointPitchDeg: ${JSON.stringify(state.pitches, null, 2).replace(/\n/g, '\n  ')},`,
    `  jointPositionOverrides: ${JSON.stringify(state.jointPositionOverrides, null, 2).replace(/\n/g, '\n  ')},`,
    `  partLocalPositions: ${JSON.stringify(state.partLocalPositions, null, 2).replace(/\n/g, '\n  ')},`,
    '}',
  ].join('\n');
}

export function actionClipToJson(state: PoserDomainState): string {
  return JSON.stringify({
    action: state.action,
    clip: getBipedActionClip(state.action, state.entry.name),
  }, null, 2);
}

// --- Keyframe actions -----------------------------------------------------
//
// Library = pose templates the user authored or imported. Timeline = concrete
// instances of those templates placed at a phase t. Each action mutates state
// in place (keeping the model's idiom) and re-syncs the runtime gait clip
// for the affected action so the live mob renders the change.

export function clonePose(pose: PoserPose): PoserPose {
  return JSON.parse(JSON.stringify(pose));
}

/** Append a pose to the current action's library. Returns the new template id. */
export function addPoseTemplate(state: PoserDomainState, label: string, pose: PoserPose): number {
  const id = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  const finalLabel = label.trim() || `Pose ${id}`;
  state.keyframes[state.action].templates.push({
    id,
    label: finalLabel,
    pose: clonePose(completePoseForRig(state, pose)),
    jointPositionOverrides: cloneVecMap(state.jointPositionOverrides),
    partLocalPositions: cloneVecMap(state.partLocalPositions),
  });
  syncClipFromKeyframes(state, state.action);
  return id;
}

/** Place a new timeline keyframe sampled from a template at phase t.
 * Returns the new keyframe id, or null if the template is missing. */
export function placeKeyframe(state: PoserDomainState, templateId: number, t: number): number | null {
  const action = state.action;
  const template = state.keyframes[action].templates.find((x) => x.id === templateId);
  if (!template) return null;
  const id = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  state.keyframes[action].timeline.push({
    id,
    templateId,
    pose: clonePose(completePoseForRig(state, template.pose)),
    jointPositionOverrides: cloneVecMap(template.jointPositionOverrides),
    partLocalPositions: cloneVecMap(template.partLocalPositions),
    t: Math.max(0, Math.min(1, t)),
  });
  syncClipFromKeyframes(state, action);
  return id;
}

/** Replace a timeline keyframe in place with a new instance of `templateId`,
 * preserving its phase. Returns the new keyframe id, or null on failure. */
export function replaceKeyframeWithTemplate(
  state: PoserDomainState,
  keyframeId: number,
  templateId: number,
): number | null {
  const action = state.action;
  const idx = state.keyframes[action].timeline.findIndex((x) => x.id === keyframeId);
  const template = state.keyframes[action].templates.find((x) => x.id === templateId);
  if (idx < 0 || !template) return null;
  const newId = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  const t = state.keyframes[action].timeline[idx].t;
  state.keyframes[action].timeline.splice(idx, 1, {
    id: newId,
    templateId,
    pose: clonePose(completePoseForRig(state, template.pose)),
    jointPositionOverrides: cloneVecMap(template.jointPositionOverrides),
    partLocalPositions: cloneVecMap(template.partLocalPositions),
    t,
  });
  syncClipFromKeyframes(state, action);
  return newId;
}

/** Replace a timeline keyframe with a concrete live pose snapshot, preserving phase.
 * The replaced keyframe is detached from pose templates (`templateId = null`). */
export function replaceKeyframeWithPose(
  state: PoserDomainState,
  keyframeId: number,
  pose: PoserPose,
): number | null {
  const action = state.action;
  const idx = state.keyframes[action].timeline.findIndex((x) => x.id === keyframeId);
  if (idx < 0) return null;
  const newId = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  const t = state.keyframes[action].timeline[idx].t;
  state.keyframes[action].timeline.splice(idx, 1, {
    id: newId,
    templateId: null,
    pose: clonePose(completePoseForRig(state, pose)),
    jointPositionOverrides: cloneVecMap(state.jointPositionOverrides),
    partLocalPositions: cloneVecMap(state.partLocalPositions),
    t,
  });
  syncClipFromKeyframes(state, action);
  return newId;
}

/** Replace only the selected timeline keyframe from a live pose while keeping
 * template linkage semantics:
 * - if its template is unique to that keyframe, overwrite that template pose;
 * - if shared by multiple keyframes, fork a new template for this keyframe;
 * - if unlinked, create a new template and link it. */
export function replaceSingleTimelineKeyframeFromPose(
  state: PoserDomainState,
  keyframeId: number,
  pose: PoserPose,
): number | null {
  const action = state.action;
  const nextPose = clonePose(completePoseForRig(state, pose));
  const nextJointOverrides = cloneVecMap(state.jointPositionOverrides);
  const nextPartLocals = cloneVecMap(state.partLocalPositions);

  const keyframe = state.keyframes[action].timeline.find((x) => x.id === keyframeId);
  if (!keyframe) return null;

  const linkedTemplateId = keyframe.templateId;
  if (linkedTemplateId === null) {
    const newTemplateId = state.keyframeIdSeq;
    state.keyframeIdSeq += 1;
    state.keyframes[action].templates.push({
      id: newTemplateId,
      label: `Pose ${newTemplateId}`,
      pose: clonePose(nextPose),
      jointPositionOverrides: cloneVecMap(nextJointOverrides),
      partLocalPositions: cloneVecMap(nextPartLocals),
    });
    keyframe.templateId = newTemplateId;
    keyframe.pose = clonePose(nextPose);
    keyframe.jointPositionOverrides = cloneVecMap(nextJointOverrides);
    keyframe.partLocalPositions = cloneVecMap(nextPartLocals);
    syncClipFromKeyframes(state, action);
    return newTemplateId;
  }

  const template = state.keyframes[action].templates.find((x) => x.id === linkedTemplateId);
  if (!template) return null;

  const usageCount = state.keyframes[action].timeline.reduce(
    (count, entry) => count + (entry.templateId === linkedTemplateId ? 1 : 0),
    0,
  );

  if (usageCount <= 1) {
    template.pose = clonePose(nextPose);
    template.jointPositionOverrides = cloneVecMap(nextJointOverrides);
    template.partLocalPositions = cloneVecMap(nextPartLocals);
    keyframe.pose = clonePose(nextPose);
    keyframe.jointPositionOverrides = cloneVecMap(nextJointOverrides);
    keyframe.partLocalPositions = cloneVecMap(nextPartLocals);
    syncClipFromKeyframes(state, action);
    return linkedTemplateId;
  }

  const forkedTemplateId = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  state.keyframes[action].templates.push({
    id: forkedTemplateId,
    label: template.label,
    pose: clonePose(nextPose),
    jointPositionOverrides: cloneVecMap(nextJointOverrides),
    partLocalPositions: cloneVecMap(nextPartLocals),
  });
  keyframe.templateId = forkedTemplateId;
  keyframe.pose = clonePose(nextPose);
  keyframe.jointPositionOverrides = cloneVecMap(nextJointOverrides);
  keyframe.partLocalPositions = cloneVecMap(nextPartLocals);
  syncClipFromKeyframes(state, action);
  return forkedTemplateId;
}

/** Duplicate a timeline keyframe at a new phase t (typically the playhead). */
export function duplicateTimelineKeyframe(
  state: PoserDomainState,
  keyframeId: number,
  t: number,
): number | null {
  const action = state.action;
  const src = state.keyframes[action].timeline.find((x) => x.id === keyframeId);
  if (!src) return null;
  const id = state.keyframeIdSeq;
  state.keyframeIdSeq += 1;
  state.keyframes[action].timeline.push({
    id,
    templateId: src.templateId,
    pose: clonePose(completePoseForRig(state, src.pose)),
    jointPositionOverrides: cloneVecMap(src.jointPositionOverrides),
    partLocalPositions: cloneVecMap(src.partLocalPositions),
    t: Math.max(0, Math.min(1, t)),
  });
  syncClipFromKeyframes(state, action);
  return id;
}

/** Remove a timeline keyframe instance. Returns true if removed. */
export function removeTimelineKeyframe(state: PoserDomainState, keyframeId: number): boolean {
  const action = state.action;
  const idx = state.keyframes[action].timeline.findIndex((x) => x.id === keyframeId);
  if (idx < 0) return false;
  state.keyframes[action].timeline.splice(idx, 1);
  syncClipFromKeyframes(state, action);
  return true;
}

/** Delete a pose template from the library. Existing timeline keyframes that
 * referenced it have their `templateId` nulled — their pose copy still
 * applies, but they show as "Deleted pose". */
export function removePoseTemplate(state: PoserDomainState, templateId: number): boolean {
  const action = state.action;
  const idx = state.keyframes[action].templates.findIndex((x) => x.id === templateId);
  if (idx < 0) return false;
  state.keyframes[action].templates.splice(idx, 1);
  for (const kf of state.keyframes[action].timeline) {
    if (kf.templateId === templateId) kf.templateId = null;
  }
  syncClipFromKeyframes(state, action);
  return true;
}

/** Mirror the selected timeline keyframe's pose in place (L↔R swap, root flip). */
export function mirrorTimelineKeyframe(state: PoserDomainState, keyframeId: number): boolean {
  const action = state.action;
  const kf = state.keyframes[action].timeline.find((x) => x.id === keyframeId);
  if (!kf) return false;
  kf.pose = completePoseForRig(state, mirrorPose(kf.pose));
  syncClipFromKeyframes(state, action);
  return true;
}

/** Move a timeline keyframe to a new phase t (clamped to [0, 1]).
 * Returns true if t changed. */
export function moveTimelineKeyframe(state: PoserDomainState, keyframeId: number, t: number): boolean {
  const action = state.action;
  const kf = state.keyframes[action].timeline.find((x) => x.id === keyframeId);
  if (!kf) return false;
  const clamped = Math.max(0, Math.min(1, t));
  if (kf.t === clamped) return false;
  kf.t = clamped;
  syncClipFromKeyframes(state, action);
  return true;
}

/** Replace an action's whole library + timeline (used for clip JSON import).
 * Returns the number of timeline entries inserted. */
export function replaceActionKeyframes(
  state: PoserDomainState,
  action: SheetAction,
  imported: ReadonlyArray<{ t?: number; pose?: PoserPose; label?: string }>,
): number {
  const fresh: ActionKeyframes = { templates: [], timeline: [] };
  for (const k of imported) {
    const templateId = state.keyframeIdSeq;
    state.keyframeIdSeq += 1;
    const instanceId = state.keyframeIdSeq;
    state.keyframeIdSeq += 1;
    const label = k.label ?? `Imported ${templateId}`;
    const pose = clonePose(completePoseForRig(state, k.pose ?? {}));
    fresh.templates.push({
      id: templateId,
      label,
      pose,
      jointPositionOverrides: {},
      partLocalPositions: {},
    });
    fresh.timeline.push({
      id: instanceId,
      templateId,
      pose,
      jointPositionOverrides: {},
      partLocalPositions: {},
      t: typeof k.t === 'number' ? Math.max(0, Math.min(1, k.t)) : 0,
    });
  }
  state.keyframes[action] = fresh;
  syncClipFromKeyframes(state, action);
  return fresh.timeline.length;
}

/** Reset edits for a single joint (rotations, pitches, and the part's
 * localPosition override). */
export function resetJointEdits(state: PoserDomainState, jointId: string, partId: string): boolean {
  const had =
    state.rotations[jointId] !== undefined
    || state.pitches[jointId] !== undefined
    || state.jointPositionOverrides[jointId] !== undefined
    || state.partLocalPositions[partId] !== undefined;
  if (!had) return false;
  delete state.rotations[jointId];
  delete state.pitches[jointId];
  delete state.jointPositionOverrides[jointId];
  delete state.partLocalPositions[partId];
  touch(state);
  return true;
}
