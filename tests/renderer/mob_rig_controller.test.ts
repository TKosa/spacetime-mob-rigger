import { describe, expect, it } from 'vitest';

import { goblinPoserHandle } from '../../src/renderer/mobVisuals/rigged_mobs/mobs/goblinMob';
import {
  addJoint,
  addPoseTemplate,
  applyWorld,
  buildPose,
  buildKeyframesFromCurrentClips,
  captureWorld,
  createInitialDomainState,
  dragJoint,
  dragLimb,
  duplicateTimelineKeyframe,
  loadPoseIntoEditor,
  mirrorPose,
  mirrorTimelineKeyframe,
  moveTimelineKeyframe,
  placeKeyframe,
  projectAllJoints,
  projectAllParts,
  pushUndo,
  removeJoint,
  removePoseTemplate,
  removeTimelineKeyframe,
  replaceActionKeyframes,
  replaceKeyframeWithTemplate,
  resetJointEdits,
  resetPose,
  type PoserDomainState,
  type WorldSnapshot,
} from '../../src/renderer/mobVisuals/rigged_mobs/rigs/poserModel';

const goblinEntry = {
  name: 'goblin',
  label: 'Goblin',
  handle: goblinPoserHandle,
  spriteSize: 320,
  verticalBias: 0.2,
  cycleSeconds: 0.55,
};

function makeState(): PoserDomainState {
  return createInitialDomainState(
    goblinEntry,
    'south',
    'idle',
    buildKeyframesFromCurrentClips(1),
  );
}

describe('poserModel — pure controller actions', () => {
  it('addJoint registers a new extra and projects it', () => {
    const state = makeState();
    expect(state.extraJoints).toHaveLength(0);

    const { newJointId } = addJoint(state, 'head', { x: 5, y: -10, z: 0 });

    expect(state.extraJoints).toHaveLength(1);
    expect(state.extraJoints[0].id).toBe(newJointId);
    expect(state.extraJoints[0].parentId).toBe('head');
    expect(state.extraJoints[0].position).toEqual({ x: 5, y: -10, z: 0 });

    // Project: the new joint shows up alongside the base joints, flagged as extra.
    const joints = projectAllJoints(state, buildPose(state));
    const created = joints.find((j) => j.id === newJointId);
    expect(created).toBeDefined();
    expect(created!.isExtra).toBe(true);
  });

  it('removeJoint hides a base joint and prunes orphan pose channels', () => {
    const state = makeState();
    // Authored some pose deltas on left_ear before removal.
    state.rotations['left_ear'] = 25;
    state.pitches['left_ear'] = -10;

    expect(removeJoint(state, 'left_ear')).toBe(true);

    expect(state.hiddenJointIds.has('left_ear')).toBe(true);
    // pruneOrphanChannels: left_ear is still in skeletonJoints, just hidden,
    // so its channels remain (so undoing the hide restores them). Joint id
    // that isn't in handle.skeletonJoints OR extras should be pruned —
    // exercise that by adding+removing an extra with channels.
    expect(state.rotations['left_ear']).toBe(25);

    const { newJointId } = addJoint(state, 'torso', { x: 0, y: 0, z: 0 });
    state.rotations[newJointId] = 12;
    expect(removeJoint(state, newJointId)).toBe(true);
    expect(state.rotations[newJointId]).toBeUndefined();
  });

  it('removeJoint refuses root, unknown ids, and already-hidden joints', () => {
    const state = makeState();
    expect(removeJoint(state, 'root')).toBe(false);
    expect(removeJoint(state, 'no_such_joint')).toBe(false);
    expect(removeJoint(state, 'left_ear')).toBe(true);
    expect(removeJoint(state, 'left_ear')).toBe(false);
  });

  it('dragLimb moves the joint and the part follows', () => {
    const state = makeState();
    const earBefore = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;
    dragLimb(state, 'left_ear', { x: 200, y: 0, z: 0 });
    const earAfter = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;
    expect(Math.abs(earAfter.x - earBefore.x)).toBeGreaterThan(150);
  });

  it('dragJoint moves the joint and leaves attached parts + descendants in place', () => {
    const state = makeState();
    const before = projectAllParts(state, buildPose(state));
    const headPartBefore = before.find((p) => p.id === 'head')!;
    const earPartBefore = before.find((p) => p.id === 'left_ear')!;

    dragJoint(state, 'head', { x: 200, y: 0, z: 0 });

    const after = projectAllParts(state, buildPose(state));
    const headPartAfter = after.find((p) => p.id === 'head')!;
    const earPartAfter = after.find((p) => p.id === 'left_ear')!;
    expect(headPartAfter.x).toBeCloseTo(headPartBefore.x, 1);
    expect(headPartAfter.y).toBeCloseTo(headPartBefore.y, 1);
    expect(earPartAfter.x).toBeCloseTo(earPartBefore.x, 1);
    expect(earPartAfter.y).toBeCloseTo(earPartBefore.y, 1);
  });

  it('resetPose clears rotations/pitches/rootOffset and leaves topology alone', () => {
    const state = makeState();
    state.rotations['head'] = 30;
    state.pitches['left_shoulder'] = -45;
    state.rootOffset = { x: 5, y: 0, z: 0 };
    addJoint(state, 'torso', { x: 0, y: 0, z: 0 });
    const extrasBefore = state.extraJoints.length;

    resetPose(state);

    expect(state.rotations).toEqual({});
    expect(state.pitches).toEqual({});
    expect(state.rootOffset).toEqual({ x: 0, y: 0, z: 0 });
    expect(state.extraJoints).toHaveLength(extrasBefore);
  });

  it('resetJointEdits clears every per-joint channel + the part override', () => {
    const state = makeState();
    state.rotations['head'] = 30;
    state.pitches['head'] = -10;
    state.jointPositionOverrides['head'] = { x: 5, y: 0, z: 0 };
    state.partLocalPositions['head'] = { x: 1, y: 2, z: 3 };

    expect(resetJointEdits(state, 'head', 'head')).toBe(true);
    expect(state.rotations['head']).toBeUndefined();
    expect(state.pitches['head']).toBeUndefined();
    expect(state.jointPositionOverrides['head']).toBeUndefined();
    expect(state.partLocalPositions['head']).toBeUndefined();

    // Idempotent: nothing left to clear → returns false, no-op.
    expect(resetJointEdits(state, 'head', 'head')).toBe(false);
  });

  it('captureWorld + applyWorld round-trips topology, pose, and keyframes', () => {
    const state = makeState();
    // Pose
    state.rotations['head'] = 30;
    // Topology
    addJoint(state, 'torso', { x: 1, y: 2, z: 3 });
    state.partLocalPositions['head'] = { x: 5, y: 0, z: 0 };
    // Keyframes
    const templatesBefore = state.keyframes.idle.templates.length;
    const timelineBefore = state.keyframes.idle.timeline.length;
    const templateId = addPoseTemplate(state, 'Snapshot pose', { jointRotationsDeg: { head: 45 } });
    const placedId = placeKeyframe(state, templateId, 0.42);
    expect(placedId).not.toBeNull();

    const snap: WorldSnapshot = captureWorld(state);

    // Mutate every layer.
    state.rotations['head'] = 90;
    delete state.partLocalPositions['head'];
    state.extraJoints = [];
    removeTimelineKeyframe(state, placedId!);
    removePoseTemplate(state, templateId);

    applyWorld(state, snap);
    // Pose restored
    expect(state.rotations['head']).toBe(30);
    // Topology restored
    expect(state.extraJoints).toHaveLength(1);
    expect(state.partLocalPositions['head']).toEqual({ x: 5, y: 0, z: 0 });
    // Keyframes restored
    expect(state.keyframes.idle.templates.length).toBe(templatesBefore + 1);
    expect(state.keyframes.idle.timeline.length).toBe(timelineBefore + 1);
    expect(state.keyframes.idle.templates.find((t) => t.id === templateId)?.label).toBe('Snapshot pose');
    expect(state.keyframes.idle.timeline.find((k) => k.id === placedId)?.t).toBe(0.42);
  });

  it('undo stack: pushUndo + applyWorld restores prior state', () => {
    const state = makeState();
    const stack: WorldSnapshot[] = [];

    pushUndo(stack, captureWorld(state));
    dragLimb(state, 'left_ear', { x: 100, y: 0, z: 0 });
    expect(state.jointPositionOverrides['left_ear']).toBeDefined();

    const prior = stack.pop();
    expect(prior).toBeDefined();
    applyWorld(state, prior!);
    expect(state.jointPositionOverrides['left_ear']).toBeUndefined();
  });

  it('mirrorPose swaps left↔right rotations + flips screen-z signs', () => {
    const mirrored = mirrorPose({
      jointRotationsDeg: { left_shoulder: 30, right_shoulder: -40 },
      jointPitchDeg: { left_shoulder: 10, right_shoulder: 20 },
      rootPosition: { x: 5, y: 0, z: 0 },
    });
    // L/R swap on rotations, sign flip (screen-z mirrors).
    expect(mirrored.jointRotationsDeg).toEqual({ right_shoulder: -30, left_shoulder: 40 });
    // Pitch swaps but doesn't flip sign (forward swing is symmetric).
    expect(mirrored.jointPitchDeg).toEqual({ right_shoulder: 10, left_shoulder: 20 });
    // Root x flips.
    expect(mirrored.rootPosition).toEqual({ x: -5, y: 0, z: 0 });
  });

  it('long drag-limb (200 steps) converges exactly to the one-shot result', () => {
    const state = makeState();
    const startSnapshot = captureWorld(state);

    for (let i = 1; i <= 200; i += 1) {
      applyWorld(state, startSnapshot);
      dragLimb(state, 'left_ear', { x: i, y: 0, z: 0 });
    }
    const fromIncremental = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    applyWorld(state, startSnapshot);
    dragLimb(state, 'left_ear', { x: 200, y: 0, z: 0 });
    const fromOneShot = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    // These paths should be mathematically identical.
    expect(fromIncremental.x).toBe(fromOneShot.x);
    expect(fromIncremental.y).toBe(fromOneShot.y);
  });

  it('long drag-joint (100 steps) with rotation converges exactly to one-shot', () => {
    // The joint-only gesture has a more complex compensation path (parts +
    // direct children + screen-frame rotation inverse). Stress it to confirm
    // no drift over many steps when rotation context is in play.
    const state = makeState();
    const pose = { jointRotationsDeg: { head: 45 } };
    state.rotations.head = 45;
    const startSnapshot = captureWorld(state);

    for (let i = 1; i <= 100; i += 1) {
      applyWorld(state, startSnapshot);
      dragJoint(state, 'head', { x: i, y: 0, z: 0 }, { pose, facing: state.facing });
    }
    const incHead = projectAllParts(state, buildPose(state)).find((p) => p.id === 'head')!;
    const incEar = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    applyWorld(state, startSnapshot);
    dragJoint(state, 'head', { x: 100, y: 0, z: 0 }, { pose, facing: state.facing });
    const oneHead = projectAllParts(state, buildPose(state)).find((p) => p.id === 'head')!;
    const oneEar = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    expect(incHead.x).toBe(oneHead.x);
    expect(incHead.y).toBe(oneHead.y);
    expect(incEar.x).toBe(oneEar.x);
    expect(incEar.y).toBe(oneEar.y);
  });

  it('snapshot-restore + cumulative action mirrors the live-drag idiom', () => {
    // The poser UI's onMove handler resets topology to the drag-start
    // snapshot then re-applies dragJoint/dragLimb with the cumulative
    // delta from drag-start. Verify that idiom converges: applying many
    // small deltas must equal one big delta.
    const state = makeState();
    const startSnapshot = captureWorld(state);

    // Simulate 20 incremental mouse moves accumulating to delta.x = 200.
    for (let i = 1; i <= 20; i += 1) {
      applyWorld(state, startSnapshot);
      dragLimb(state, 'left_ear', { x: i * 10, y: 0, z: 0 });
    }
    const fromIncremental = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    // Reset and apply the full delta in one go.
    applyWorld(state, startSnapshot);
    dragLimb(state, 'left_ear', { x: 200, y: 0, z: 0 });
    const fromOneShot = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    expect(fromIncremental.x).toBe(fromOneShot.x);
    expect(fromIncremental.y).toBe(fromOneShot.y);
  });

  it('addPoseTemplate appends to the current action library', () => {
    const state = makeState();
    const beforeIdle = state.keyframes.idle.templates.length;
    const beforeMoving = state.keyframes.moving.templates.length;
    const id = addPoseTemplate(state, 'Wave', { jointRotationsDeg: { left_shoulder: 60 } });
    expect(state.keyframes.idle.templates.length).toBe(beforeIdle + 1);
    expect(state.keyframes.moving.templates.length).toBe(beforeMoving);
    const created = state.keyframes.idle.templates.find((t) => t.id === id);
    expect(created?.label).toBe('Wave');
    // Pose is filled out (completePoseForRig) so every joint has a value.
    expect(created?.pose.jointRotationsDeg?.left_shoulder).toBe(60);
    expect(created?.pose.jointRotationsDeg?.head).toBe(0);
  });

  it('placeKeyframe + removeTimelineKeyframe round-trip', () => {
    const state = makeState();
    const templateId = addPoseTemplate(state, 'A', {});
    const beforeCount = state.keyframes.idle.timeline.length;
    const id = placeKeyframe(state, templateId, 0.5);
    expect(id).not.toBeNull();
    expect(state.keyframes.idle.timeline.length).toBe(beforeCount + 1);
    expect(state.keyframes.idle.timeline.find((k) => k.id === id)?.t).toBe(0.5);

    expect(removeTimelineKeyframe(state, id!)).toBe(true);
    expect(state.keyframes.idle.timeline.length).toBe(beforeCount);
    expect(removeTimelineKeyframe(state, id!)).toBe(false); // already gone
  });

  it('placeKeyframe clamps t to [0, 1]', () => {
    const state = makeState();
    const tid = addPoseTemplate(state, 'A', {});
    const a = placeKeyframe(state, tid, -0.5);
    const b = placeKeyframe(state, tid, 2);
    expect(state.keyframes.idle.timeline.find((k) => k.id === a)?.t).toBe(0);
    expect(state.keyframes.idle.timeline.find((k) => k.id === b)?.t).toBe(1);
  });

  it('replaceKeyframeWithTemplate keeps t but swaps the source pose', () => {
    const state = makeState();
    const tA = addPoseTemplate(state, 'A', { jointRotationsDeg: { head: 10 } });
    const tB = addPoseTemplate(state, 'B', { jointRotationsDeg: { head: 80 } });
    const kid = placeKeyframe(state, tA, 0.4)!;
    const newId = replaceKeyframeWithTemplate(state, kid, tB);
    expect(newId).not.toBeNull();
    const replaced = state.keyframes.idle.timeline.find((k) => k.id === newId);
    expect(replaced?.t).toBe(0.4);
    expect(replaced?.templateId).toBe(tB);
    expect(replaced?.pose.jointRotationsDeg?.head).toBe(80);
  });

  it('removePoseTemplate nulls templateId on existing instances', () => {
    const state = makeState();
    const tid = addPoseTemplate(state, 'X', {});
    const kid = placeKeyframe(state, tid, 0.2)!;
    expect(removePoseTemplate(state, tid)).toBe(true);
    const kf = state.keyframes.idle.timeline.find((k) => k.id === kid);
    expect(kf?.templateId).toBeNull();
    expect(state.keyframes.idle.templates.find((t) => t.id === tid)).toBeUndefined();
  });

  it('duplicateTimelineKeyframe clones pose at a new t', () => {
    const state = makeState();
    const tid = addPoseTemplate(state, 'A', { jointRotationsDeg: { head: 30 } });
    const kid = placeKeyframe(state, tid, 0.1)!;
    const dupId = duplicateTimelineKeyframe(state, kid, 0.7);
    expect(dupId).not.toBeNull();
    expect(dupId).not.toBe(kid);
    const dup = state.keyframes.idle.timeline.find((k) => k.id === dupId);
    expect(dup?.t).toBe(0.7);
    expect(dup?.pose.jointRotationsDeg?.head).toBe(30);
  });

  it('mirrorTimelineKeyframe swaps L↔R in place', () => {
    const state = makeState();
    const tid = addPoseTemplate(state, 'A', {
      jointRotationsDeg: { left_shoulder: 20, right_shoulder: -30 },
    });
    const kid = placeKeyframe(state, tid, 0.5)!;
    expect(mirrorTimelineKeyframe(state, kid)).toBe(true);
    const kf = state.keyframes.idle.timeline.find((k) => k.id === kid);
    // After mirror, original left value (20, sign-flipped to -20) lands on right_shoulder.
    expect(kf?.pose.jointRotationsDeg?.right_shoulder).toBe(-20);
    expect(kf?.pose.jointRotationsDeg?.left_shoulder).toBe(30);
  });

  it('moveTimelineKeyframe clamps and reports change', () => {
    const state = makeState();
    const tid = addPoseTemplate(state, 'A', {});
    const kid = placeKeyframe(state, tid, 0.5)!;
    expect(moveTimelineKeyframe(state, kid, 0.5)).toBe(false); // unchanged
    expect(moveTimelineKeyframe(state, kid, 2)).toBe(true);
    expect(state.keyframes.idle.timeline.find((k) => k.id === kid)?.t).toBe(1);
  });

  it('replaceActionKeyframes wholesale-imports a clip', () => {
    const state = makeState();
    const inserted = replaceActionKeyframes(state, 'idle', [
      { t: 0, pose: { jointRotationsDeg: { head: 0 } }, label: 'first' },
      { t: 0.5, pose: { jointRotationsDeg: { head: 45 } }, label: 'mid' },
      { t: 1, pose: { jointRotationsDeg: { head: 90 } }, label: 'last' },
    ]);
    expect(inserted).toBe(3);
    expect(state.keyframes.idle.templates).toHaveLength(3);
    expect(state.keyframes.idle.timeline).toHaveLength(3);
    expect(state.keyframes.idle.timeline.map((k) => k.t)).toEqual([0, 0.5, 1]);
  });

  it('keyframe actions are undoable via captureWorld + applyWorld', () => {
    const state = makeState();
    const stack: WorldSnapshot[] = [];
    const before = state.keyframes.idle.templates.length;

    pushUndo(stack, captureWorld(state));
    addPoseTemplate(state, 'Throwaway', {});
    expect(state.keyframes.idle.templates.length).toBe(before + 1);

    applyWorld(state, stack.pop()!);
    expect(state.keyframes.idle.templates.length).toBe(before);
  });

  it('loadPoseIntoEditor sets pose deltas so buildPose matches the target pose', () => {
    const state = makeState();
    const target = { jointRotationsDeg: { head: 45 }, jointPitchDeg: { left_shoulder: 20 } };
    loadPoseIntoEditor(state, target);
    const built = buildPose(state);
    expect(built.jointRotationsDeg?.head).toBeCloseTo(45, 5);
    expect(built.jointPitchDeg?.left_shoulder).toBeCloseTo(20, 5);
  });
});
