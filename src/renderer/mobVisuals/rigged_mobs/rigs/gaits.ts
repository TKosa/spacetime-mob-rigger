import type { SheetAction } from '../../spriteSheets';
import type { RigPose, StandardBipedJoint, Vec3Input } from './biped';

export interface RigKeyframe<TJointId extends string> {
  readonly t: number;
  readonly pose: RigPose<TJointId>;
  /** Optional human-readable name, surfaced in the poser timeline. */
  readonly label?: string;
}

export interface RigClip<TJointId extends string> {
  readonly keyframes: readonly RigKeyframe<TJointId>[];
}

function normalizePhase(phase: number): number {
  const p = phase % 1;
  return p < 0 ? p + 1 : p;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3Input(a: Vec3Input | undefined, b: Vec3Input | undefined, t: number): Vec3Input | undefined {
  if (!a && !b) return undefined;
  return {
    x: lerp(a?.x ?? 0, b?.x ?? 0, t),
    y: lerp(a?.y ?? 0, b?.y ?? 0, t),
    z: lerp(a?.z ?? 0, b?.z ?? 0, t),
  };
}

function lerpNumberMap<TJointId extends string>(
  a: Partial<Record<TJointId, number>> | undefined,
  b: Partial<Record<TJointId, number>> | undefined,
  t: number,
): Partial<Record<TJointId, number>> | undefined {
  if (!a && !b) return undefined;
  const out: Partial<Record<TJointId, number>> = {};
  const keys = new Set<TJointId>([
    ...(a ? (Object.keys(a) as TJointId[]) : []),
    ...(b ? (Object.keys(b) as TJointId[]) : []),
  ]);
  for (const key of keys) {
    out[key] = lerp(a?.[key] ?? 0, b?.[key] ?? 0, t);
  }
  return out;
}

function lerpPose<TJointId extends string>(a: RigPose<TJointId>, b: RigPose<TJointId>, t: number): RigPose<TJointId> {
  return {
    rootPosition: lerpVec3Input(a.rootPosition, b.rootPosition, t),
    jointRotationsDeg: lerpNumberMap(a.jointRotationsDeg, b.jointRotationsDeg, t),
    jointPitchDeg: lerpNumberMap(a.jointPitchDeg, b.jointPitchDeg, t),
  };
}

export function sampleRigClip<TJointId extends string>(
  clip: RigClip<TJointId>,
  phase: number,
): RigPose<TJointId> {
  if (clip.keyframes.length === 0) return {};
  if (clip.keyframes.length === 1) return clip.keyframes[0].pose;

  const p = normalizePhase(phase);
  const keyframes = clip.keyframes;

  for (let i = 1; i < keyframes.length; i += 1) {
    const prev = keyframes[i - 1];
    const next = keyframes[i];
    if (p > next.t) continue;
    const span = next.t - prev.t;
    if (span <= 0) return next.pose;
    const localT = (p - prev.t) / span;
    return lerpPose(prev.pose, next.pose, localT);
  }

  return keyframes[keyframes.length - 1].pose;
}

function clonePose<TJointId extends string>(pose: RigPose<TJointId>): RigPose<TJointId> {
  return {
    rootPosition: pose.rootPosition ? { x: pose.rootPosition.x, y: pose.rootPosition.y, z: pose.rootPosition.z } : undefined,
    jointRotationsDeg: pose.jointRotationsDeg ? { ...pose.jointRotationsDeg } : undefined,
    jointPitchDeg: pose.jointPitchDeg ? { ...pose.jointPitchDeg } : undefined,
  };
}

function cloneClip<TJointId extends string>(clip: RigClip<TJointId>): RigClip<TJointId> {
  return {
    keyframes: clip.keyframes.map((k) => ({
      t: k.t,
      pose: clonePose(k.pose),
      ...(k.label !== undefined ? { label: k.label } : {}),
    })),
  };
}

/**
 * Clone + clamp + sort. Does NOT pad endpoints — sampleRigClip already holds the
 * first/last keyframe for out-of-range phases, so silently adding duplicate
 * t=0/t=1 markers would only surprise authors in the poser.
 */
function normalizeClip<TJointId extends string>(clip: RigClip<TJointId>): RigClip<TJointId> {
  const sorted = clip.keyframes
    .map((k) => ({
      t: Math.max(0, Math.min(1, Number.isFinite(k.t) ? k.t : 0)),
      pose: clonePose(k.pose),
      ...(k.label !== undefined ? { label: k.label } : {}),
    }))
    .sort((a, b) => a.t - b.t);
  return { keyframes: sorted };
}

const IDLE_CLIP: RigClip<StandardBipedJoint> = {
  keyframes: [
    {
      t: 0,
      label: 'breath-rest',
      pose: {
        rootPosition: { y: 0 },
        jointRotationsDeg: { torso: 0, head: 0, left_shoulder: 0, right_shoulder: 0 },
        jointPitchDeg: {
          torso: 0,
          left_shoulder: 0,
          left_elbow: 15,
          left_wrist: 0,
          right_shoulder: 0,
          right_elbow: 15,
          right_wrist: 0,
          left_hip: 0,
          left_knee: 0,
          right_hip: 0,
          right_knee: 0,
        },
      },
    },
    {
      // Breath peak. Torso pitches backward (chest expands upward), hips counter-rotate
      // to keep legs grounded, shoulders spread outward as chest opens.
      t: 0.5,
      label: 'breath-peak',
      pose: {
        rootPosition: { y: 1.0 },
        jointRotationsDeg: { torso: 0, head: 3.5, left_shoulder: -3.0, right_shoulder: 3.0 },
        jointPitchDeg: {
          torso: -2.5,
          left_shoulder: 1.5,
          left_elbow: 15,
          left_wrist: 0,
          right_shoulder: 1.5,
          right_elbow: 15,
          right_wrist: 0,
          left_hip: 2.5,
          left_knee: 0,
          right_hip: 2.5,
          right_knee: 0,
        },
      },
    },
    {
      t: 1,
      label: 'breath-rest',
      pose: {
        rootPosition: { y: 0 },
        jointRotationsDeg: { torso: 0, head: 0, left_shoulder: 0, right_shoulder: 0 },
        jointPitchDeg: {
          torso: 0,
          left_shoulder: 0,
          left_elbow: 15,
          left_wrist: 0,
          right_shoulder: 0,
          right_elbow: 15,
          right_wrist: 0,
          left_hip: 0,
          left_knee: 0,
          right_hip: 0,
          right_knee: 0,
        },
      },
    },
  ],
};

const MOVING_CLIP: RigClip<StandardBipedJoint> = {
  keyframes: [
    {
      t: 0,
      label: 'left heel-strike',
      pose: {
        rootPosition: { y: 3 },
        jointRotationsDeg: { torso: 0, head: 0 },
        jointPitchDeg: {
          left_shoulder: -18,
          left_elbow: 25,
          left_wrist: -6,
          right_shoulder: 18,
          right_elbow: 45,
          right_wrist: 6,
          left_hip: 25,
          left_knee: 0,
          right_hip: -25,
          right_knee: 0,
        },
      },
    },
    {
      t: 0.25,
      label: 'left mid-stance',
      pose: {
        rootPosition: { y: -3 },
        jointRotationsDeg: { torso: 2, head: -1 },
        jointPitchDeg: {
          left_shoulder: 0,
          left_elbow: 25,
          left_wrist: 0,
          right_shoulder: 0,
          right_elbow: 25,
          right_wrist: 0,
          left_hip: 0,
          left_knee: 0,
          right_hip: 0,
          right_knee: 60,
        },
      },
    },
    {
      t: 0.5,
      label: 'right heel-strike',
      pose: {
        rootPosition: { y: 3 },
        jointRotationsDeg: { torso: 0, head: 0 },
        jointPitchDeg: {
          left_shoulder: 18,
          left_elbow: 45,
          left_wrist: 6,
          right_shoulder: -18,
          right_elbow: 25,
          right_wrist: -6,
          left_hip: -25,
          left_knee: 0,
          right_hip: 25,
          right_knee: 0,
        },
      },
    },
    {
      t: 0.75,
      label: 'right mid-stance',
      pose: {
        rootPosition: { y: -3 },
        jointRotationsDeg: { torso: -2, head: 1 },
        jointPitchDeg: {
          left_shoulder: 0,
          left_elbow: 25,
          left_wrist: 0,
          right_shoulder: 0,
          right_elbow: 25,
          right_wrist: 0,
          left_hip: 0,
          left_knee: 60,
          right_hip: 0,
          right_knee: 0,
        },
      },
    },
    {
      t: 1,
      label: 'left heel-strike',
      pose: {
        rootPosition: { y: 3 },
        jointRotationsDeg: { torso: 0, head: 0 },
        jointPitchDeg: {
          left_shoulder: -18,
          left_elbow: 25,
          left_wrist: -6,
          right_shoulder: 18,
          right_elbow: 45,
          right_wrist: 6,
          left_hip: 25,
          left_knee: 0,
          right_hip: -25,
          right_knee: 0,
        },
      },
    },
  ],
};

let bipedActionClips: Record<SheetAction, RigClip<StandardBipedJoint>> = {
  idle: IDLE_CLIP,
  moving: MOVING_CLIP,
};

const bipedActionClipsByMob: Record<string, Record<SheetAction, RigClip<StandardBipedJoint>>> = {};

function ensureMobActionClips(mobName: string): Record<SheetAction, RigClip<StandardBipedJoint>> {
  if (!bipedActionClipsByMob[mobName]) {
    bipedActionClipsByMob[mobName] = {
      idle: cloneClip(bipedActionClips.idle),
      moving: cloneClip(bipedActionClips.moving),
    };
  }
  return bipedActionClipsByMob[mobName];
}

/**
 * Returns a readonly reference to the module's stored clip. Callers must not
 * mutate the returned object — treat it as frozen. Use setBipedActionClip to
 * write.
 */
export function getBipedActionClip(action: SheetAction, mobName = 'default'): RigClip<StandardBipedJoint> {
  return ensureMobActionClips(mobName)[action];
}

/** Deep-clones, clamps, and sorts the incoming clip before storing. */
export function setBipedActionClip(action: SheetAction, clip: RigClip<StandardBipedJoint>, mobName = 'default'): void {
  ensureMobActionClips(mobName)[action] = normalizeClip(clip);
}

export function computeBipedActionPose(
  action: SheetAction,
  phase: number,
  mobName = 'default',
): RigPose<StandardBipedJoint> {
  return sampleRigClip(ensureMobActionClips(mobName)[action], phase);
}
