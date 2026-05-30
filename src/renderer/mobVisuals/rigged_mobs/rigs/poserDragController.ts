/**
 * Drag state machine for the rig editor: pure begin/update/end functions over
 * `PoserDomainState`. The DOM in `_poser.ts` translates events to controller
 * calls and renders the resulting state — no mutation logic lives there.
 *
 * Three gestures, all entered via `beginDrag` and dispatched on the returned
 * `DragState.kind`:
 *  - `rotate`         — drag mutates `state.rotations[jointId]` (screen-z).
 *  - `pitch`          — drag mutates `state.pitches[jointId]` (body-x).
 *  - `translate_part` — drag mutates topology via `dragLimb` / `dragJoint`,
 *                      using the snapshot-restore + cumulative-action idiom.
 *
 * `endDrag` returns the world snapshot caller should push onto the undo stack
 * (or null if the drag was a no-op).
 */
import type { SheetFacing } from '../../spriteSheets';
import type { PoserPose } from './biped';
import {
  applyTopology,
  buildPose,
  captureWorld,
  dragJoint as actionDragJoint,
  dragLimb as actionDragLimb,
  projectAllJoints,
  touch,
  worldsEqual,
  type PoserDomainState,
  type WorldSnapshot,
} from './poserModel';
import type { HitResult, Transform } from './poserView';

const YAW_BY_FACING: Record<SheetFacing, number> = { north: 0, east: 90, south: 180 };

// --- Drag state types -----------------------------------------------------

export interface RotateDragState {
  kind: 'rotate' | 'pitch';
  jointId: string;
  jointX: number;
  jointY: number;
  startAngleRad: number;
  startValueDeg: number;
}

export interface TranslatePartDragState {
  kind: 'translate_part';
  jointId: string;
  /** True when the user grabbed the joint handle: drag moves the joint
   * while parts and direct children are compensated (`dragJoint`). False
   * when the user grabbed a limb body: drag moves the joint and the limb
   * follows naturally (`dragLimb`). */
  jointOnly: boolean;
  startMouseX: number;
  startMouseY: number;
  /** Pose snapshot used by `dragJoint` to compute the screen-frame
   * compensation. Captured at drag start so it stays consistent across
   * the gesture. Null for limb drag. */
  rotationCtx: { pose: PoserPose; facing: SheetFacing } | null;
  label: string;
}

export type DragState = RotateDragState | TranslatePartDragState;

// --- Begin -----------------------------------------------------------------

export interface BeginDragInput {
  state: PoserDomainState;
  hit: HitResult;
  /** Mouse button that initiated the drag (0 primary, 1 middle). */
  button: 0 | 1;
  altKey: boolean;
  /** Cursor in canvas coords. */
  cx: number;
  cy: number;
  transform: Transform;
}

export interface BeginDragResult {
  drag: DragState;
  /** Snapshot to use as the drag-start baseline. The translate path resets
   * topology to this every onMove; the caller pushes it onto the undo stack
   * at end-of-drag if state changed. */
  startWorld: WorldSnapshot;
  /** Status text the UI may surface. */
  status: string;
}

export function beginDrag(input: BeginDragInput): BeginDragResult | null {
  const { state, hit, button, altKey, cx, cy, transform } = input;
  const startWorld = captureWorld(state);

  // Middle-click → translate. Left-click → rotate (default), Alt = pitch.
  const mode: DragState['kind'] = button === 1 ? 'translate_part' : altKey ? 'pitch' : 'rotate';

  const pose = buildPose(state);
  const joints = projectAllJoints(state, pose);
  const jointScreen = joints.find((j) => j.id === hit.jointId);
  if (!jointScreen) return null;

  if (mode === 'translate_part') {
    const isBaseOrExtra =
      state.entry.handle.skeletonJoints.some((j) => j.id === hit.jointId)
      || state.extraJoints.some((e) => e.id === hit.jointId);
    if (!isBaseOrExtra) return null;
    const jointOnly = hit.onJoint;
    const label = jointOnly ? `joint only: ${hit.jointId}` : `limb: ${hit.partId}`;
    return {
      drag: {
        kind: 'translate_part',
        jointId: hit.jointId,
        jointOnly,
        startMouseX: cx,
        startMouseY: cy,
        rotationCtx: jointOnly ? { pose, facing: state.facing } : null,
        label,
      },
      startWorld,
      status: `Holding: ${hit.partId}  (translate ${label})`,
    };
  }

  const [jx, jy] = transform.toCanvas(jointScreen.x, jointScreen.y);
  return {
    drag: {
      kind: mode,
      jointId: hit.jointId,
      jointX: jx,
      jointY: jy,
      startAngleRad: Math.atan2(cy - jy, cx - jx),
      startValueDeg: mode === 'pitch'
        ? (state.pitches[hit.jointId] ?? 0)
        : (state.rotations[hit.jointId] ?? 0),
    },
    startWorld,
    status: `Holding: ${hit.partId}  (${mode} joint: ${hit.jointId})`,
  };
}

// --- Update ----------------------------------------------------------------

export interface UpdateDragInput {
  state: PoserDomainState;
  drag: DragState;
  startWorld: WorldSnapshot;
  cx: number;
  cy: number;
  transform: Transform;
  /** Shift held: rotation drags snap to 5° increments. */
  shiftKey: boolean;
  /** When true, the rig is animating (phase advancing) — rotate/pitch drags
   * re-anchor their pivot live so the gesture stays intuitive. */
  animate: boolean;
}

export interface UpdateDragResult {
  status: string;
}

export function updateDrag(input: UpdateDragInput): UpdateDragResult {
  const { state, drag, startWorld, cx, cy, transform, shiftKey, animate } = input;

  if (drag.kind === 'translate_part') {
    const dxRig = (cx - drag.startMouseX) / transform.spriteScale;
    const dyRig = (cy - drag.startMouseY) / transform.spriteScale;
    const yawDeg = YAW_BY_FACING[state.facing] ?? 0;
    const yawRad = (yawDeg * Math.PI) / 180;
    // Body-frame delta from screen mouse delta — yaw maps body x↔z onto screen-x.
    const delta = {
      x: dxRig * Math.cos(yawRad),
      y: dyRig,
      z: dxRig * Math.sin(yawRad),
    };
    // Reset topology to the drag-start baseline, then re-apply the action
    // with the cumulative delta. Same code path as the model's actions —
    // no duplicated mutation logic in the live drag.
    applyTopology(state, startWorld.topology);
    if (drag.jointOnly) {
      actionDragJoint(state, drag.jointId, delta, drag.rotationCtx ?? undefined);
    } else {
      actionDragLimb(state, drag.jointId, delta);
    }
    return {
      status: `Holding: ${drag.label}  (Δx:${delta.x.toFixed(1)}, Δy:${delta.y.toFixed(1)}, Δz:${delta.z.toFixed(1)})`,
    };
  }

  // rotate / pitch
  if (animate) {
    // Re-anchor pivot live: the *current* angle must be measured relative
    // to the *current* pivot, or the delta jumps by (oldPivot → newPivot)
    // each animated frame.
    const pose = buildPose(state);
    const joints = projectAllJoints(state, pose);
    const jointScreen = joints.find((j) => j.id === drag.jointId);
    if (jointScreen) {
      const [jx, jy] = transform.toCanvas(jointScreen.x, jointScreen.y);
      drag.jointX = jx;
      drag.jointY = jy;
      drag.startAngleRad = Math.atan2(cy - jy, cx - jx);
      drag.startValueDeg = drag.kind === 'pitch'
        ? (state.pitches[drag.jointId] ?? 0)
        : (state.rotations[drag.jointId] ?? 0);
    }
  }
  let deltaRad = Math.atan2(cy - drag.jointY, cx - drag.jointX) - drag.startAngleRad;
  while (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
  while (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
  const deltaDeg = (deltaRad * 180) / Math.PI;
  let nextValue = drag.startValueDeg + deltaDeg;
  if (shiftKey) nextValue = Math.round(nextValue / 5) * 5;
  if (drag.kind === 'pitch') {
    state.pitches[drag.jointId] = nextValue;
  } else {
    state.rotations[drag.jointId] = nextValue;
  }
  touch(state);
  return {
    status: `Holding: ${drag.jointId}  (${drag.kind} Δ ${nextValue.toFixed(1)}°)`,
  };
}

// --- End -------------------------------------------------------------------

export interface EndDragResult {
  /** Snapshot to push onto the undo stack, or null if the drag was a no-op
   * (mouse pressed and released without crossing the equality threshold). */
  undoEntry: WorldSnapshot | null;
}

export function endDrag(state: PoserDomainState, startWorld: WorldSnapshot): EndDragResult {
  const now = captureWorld(state);
  return worldsEqual(startWorld, now) ? { undoEntry: null } : { undoEntry: startWorld };
}
