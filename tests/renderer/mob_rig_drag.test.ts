import { describe, expect, it } from 'vitest';

import { goblinPoserHandle } from '../../src/renderer/mobVisuals/rigged_mobs/mobs/goblinMob';
import {
  beginDrag,
  endDrag,
  updateDrag,
  type DragState,
  type RotateDragState,
  type TranslatePartDragState,
} from '../../src/renderer/mobVisuals/rigged_mobs/rigs/poserDragController';
import {
  applyWorld,
  buildKeyframesFromCurrentClips,
  buildPose,
  captureWorld,
  createInitialDomainState,
  projectAllJoints,
  projectAllParts,
  type PoserDomainState,
} from '../../src/renderer/mobVisuals/rigged_mobs/rigs/poserModel';
import { getTransform, type HitResult } from '../../src/renderer/mobVisuals/rigged_mobs/rigs/poserView';

const goblinEntry = {
  name: 'goblin',
  label: 'Goblin',
  handle: goblinPoserHandle,
  spriteSize: 320,
  verticalBias: 0.2,
  cycleSeconds: 0.55,
};

const CANVAS_W = 480;
const CANVAS_H = 480;

function makeState(): PoserDomainState {
  return createInitialDomainState(
    goblinEntry,
    'south',
    'idle',
    buildKeyframesFromCurrentClips(1),
  );
}

/** Look up a joint's screen position in canvas coords for crafting test
 * inputs that mimic real mouse hits. */
function jointCanvasPos(state: PoserDomainState, jointId: string): { cx: number; cy: number } {
  const joint = projectAllJoints(state, buildPose(state)).find((j) => j.id === jointId);
  if (!joint) throw new Error(`unknown joint ${jointId}`);
  const t = getTransform(state, CANVAS_W, CANVAS_H);
  const [cx, cy] = t.toCanvas(joint.x, joint.y);
  return { cx, cy };
}

describe('poserDragController — gesture state machine', () => {
  it('beginDrag with left-click on a limb body sets up a rotate gesture', () => {
    const state = makeState();
    const { cx, cy } = jointCanvasPos(state, 'left_shoulder');
    const hit: HitResult = { partId: 'left_upper_arm', jointId: 'left_shoulder', onJoint: false };
    const result = beginDrag({
      state,
      hit,
      button: 0,
      altKey: false,
      cx: cx + 30,
      cy: cy + 5,
      transform: getTransform(state, CANVAS_W, CANVAS_H),
    });
    expect(result).not.toBeNull();
    expect(result!.drag.kind).toBe('rotate');
    if (result!.drag.kind !== 'rotate') throw new Error('narrow');
    expect(result!.drag.jointId).toBe('left_shoulder');
    expect(result!.startWorld).toBeDefined();
  });

  it('beginDrag with alt+left-click sets up a pitch gesture', () => {
    const state = makeState();
    const { cx, cy } = jointCanvasPos(state, 'left_shoulder');
    const hit: HitResult = { partId: 'left_upper_arm', jointId: 'left_shoulder', onJoint: false };
    const result = beginDrag({
      state,
      hit,
      button: 0,
      altKey: true,
      cx: cx + 30,
      cy: cy + 5,
      transform: getTransform(state, CANVAS_W, CANVAS_H),
    });
    expect(result?.drag.kind).toBe('pitch');
  });

  it('beginDrag with middle-click on a limb body sets up a "drag the limb" gesture', () => {
    const state = makeState();
    const { cx, cy } = jointCanvasPos(state, 'left_ear');
    const hit: HitResult = { partId: 'left_ear', jointId: 'left_ear', onJoint: false };
    const result = beginDrag({
      state,
      hit,
      button: 1,
      altKey: false,
      cx,
      cy,
      transform: getTransform(state, CANVAS_W, CANVAS_H),
    });
    expect(result?.drag.kind).toBe('translate_part');
    const drag = result!.drag as TranslatePartDragState;
    expect(drag.jointOnly).toBe(false);
    expect(drag.rotationCtx).toBeNull();
    expect(drag.label).toContain('limb');
  });

  it('beginDrag with middle-click on the joint handle sets up a "drag the joint only" gesture', () => {
    const state = makeState();
    const { cx, cy } = jointCanvasPos(state, 'head');
    const hit: HitResult = { partId: 'head', jointId: 'head', onJoint: true };
    const result = beginDrag({
      state,
      hit,
      button: 1,
      altKey: false,
      cx,
      cy,
      transform: getTransform(state, CANVAS_W, CANVAS_H),
    });
    expect(result?.drag.kind).toBe('translate_part');
    const drag = result!.drag as TranslatePartDragState;
    expect(drag.jointOnly).toBe(true);
    // Rotation context is captured for joint-only drags so the screen-frame
    // compensation stays correct as the user drags.
    expect(drag.rotationCtx).not.toBeNull();
    expect(drag.label).toContain('joint only');
  });

  it('updateDrag with translate_part applies the cumulative body-frame delta', () => {
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'left_ear');
    const begin = beginDrag({
      state,
      hit: { partId: 'left_ear', jointId: 'left_ear', onJoint: false },
      button: 1,
      altKey: false,
      cx,
      cy,
      transform,
    });
    expect(begin).not.toBeNull();
    const earBaseline = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    // Drag 100 px in screen-x.
    updateDrag({
      state,
      drag: begin!.drag,
      startWorld: begin!.startWorld,
      cx: cx + 100,
      cy,
      transform,
      shiftKey: false,
      animate: false,
    });

    const earAfter = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;
    // South facing: 100px → ±100 on screen-x (sign depends on yaw direction).
    expect(Math.abs(earAfter.x - earBaseline.x)).toBeGreaterThan(50);
  });

  it('updateDrag with rotate writes to state.rotations', () => {
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'left_shoulder');
    const begin = beginDrag({
      state,
      hit: { partId: 'left_upper_arm', jointId: 'left_shoulder', onJoint: false },
      button: 0,
      altKey: false,
      cx: cx + 50,
      cy,
      transform,
    });
    expect(begin).not.toBeNull();
    const before = state.rotations['left_shoulder'] ?? 0;

    updateDrag({
      state,
      drag: begin!.drag,
      startWorld: begin!.startWorld,
      cx: cx + 50,
      cy: cy + 50, // sweep down ~ +π/4 from start
      transform,
      shiftKey: false,
      animate: false,
    });
    expect(state.rotations['left_shoulder']).not.toBe(before);
  });

  it('updateDrag with shiftKey snaps rotation to 5° increments', () => {
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'left_shoulder');
    const begin = beginDrag({
      state,
      hit: { partId: 'left_upper_arm', jointId: 'left_shoulder', onJoint: false },
      button: 0,
      altKey: false,
      cx: cx + 50,
      cy,
      transform,
    });
    updateDrag({
      state,
      drag: begin!.drag,
      startWorld: begin!.startWorld,
      cx: cx + 50,
      cy: cy + 47,
      transform,
      shiftKey: true,
      animate: false,
    });
    const v = state.rotations['left_shoulder'] ?? 0;
    expect(v % 5).toBeCloseTo(0, 5);
  });

  it('endDrag returns no undo entry if state did not change', () => {
    const state = makeState();
    const startWorld = captureWorld(state);
    const result = endDrag(state, startWorld);
    expect(result.undoEntry).toBeNull();
  });

  it('endDrag returns the drag-start snapshot when state changed', () => {
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'left_ear');
    const begin = beginDrag({
      state,
      hit: { partId: 'left_ear', jointId: 'left_ear', onJoint: false },
      button: 1,
      altKey: false,
      cx,
      cy,
      transform,
    });
    updateDrag({
      state,
      drag: begin!.drag,
      startWorld: begin!.startWorld,
      cx: cx + 100,
      cy,
      transform,
      shiftKey: false,
      animate: false,
    });
    const result = endDrag(state, begin!.startWorld);
    expect(result.undoEntry).not.toBeNull();
  });

  it('end-to-end gesture: begin → many onMove steps → end → undo restores', () => {
    // Full lifecycle that mirrors what the UI does on every drag.
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'head');
    const earBaseline = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;

    const undoStack: import('../../src/renderer/mobVisuals/rigged_mobs/rigs/poserModel').WorldSnapshot[] = [];

    const begin = beginDrag({
      state,
      hit: { partId: 'head', jointId: 'head', onJoint: true },
      button: 1,
      altKey: false,
      cx,
      cy,
      transform,
    });
    expect(begin).not.toBeNull();
    let dragState: DragState = begin!.drag;
    for (let i = 1; i <= 50; i += 1) {
      updateDrag({
        state,
        drag: dragState,
        startWorld: begin!.startWorld,
        cx: cx + i * 4,
        cy,
        transform,
        shiftKey: false,
        animate: false,
      });
    }
    // Joint-only drag: head joint moved a lot, but ear should hold its place.
    const earDuring = projectAllParts(state, buildPose(state)).find((p) => p.id === 'left_ear')!;
    expect(earDuring.x).toBeCloseTo(earBaseline.x, 1);

    const { undoEntry } = endDrag(state, begin!.startWorld);
    expect(undoEntry).not.toBeNull();
    undoStack.push(undoEntry!);

    // Undo: restore the snapshot the controller produced.
    applyWorld(state, undoStack.pop()!);
    expect(state.jointPositionOverrides['head']).toBeUndefined();
    expect(state.partLocalPositions['head']).toBeUndefined();
  });

  it('rotate drag with animate=true re-anchors the pivot live', () => {
    // The animate path mutates drag in place (pivot, startAngle, startValue
    // get recomputed each frame). Smoke-test that the mutations happen.
    // `animate` is a UI flag; we pass it explicitly to `updateDrag` below.
    const state = makeState();
    const transform = getTransform(state, CANVAS_W, CANVAS_H);
    const { cx, cy } = jointCanvasPos(state, 'left_shoulder');
    const begin = beginDrag({
      state,
      hit: { partId: 'left_upper_arm', jointId: 'left_shoulder', onJoint: false },
      button: 0,
      altKey: false,
      cx: cx + 50,
      cy,
      transform,
    });
    const drag = begin!.drag as RotateDragState;
    const startAngle = drag.startAngleRad;
    const startValue = drag.startValueDeg;

    // Move the rig phase (would happen in an animated run).
    state.phase = 0.5;

    updateDrag({
      state,
      drag,
      startWorld: begin!.startWorld,
      cx: cx + 50,
      cy: cy + 30,
      transform,
      shiftKey: false,
      animate: true,
    });

    // Either the pivot moved or the startAngle re-anchored — at least one
    // should differ when phase changed and animate=true.
    const reanchored = drag.startAngleRad !== startAngle || drag.startValueDeg !== startValue;
    expect(reanchored).toBe(true);
  });
});
