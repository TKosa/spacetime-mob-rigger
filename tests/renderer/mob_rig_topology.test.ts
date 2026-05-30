import { describe, expect, it } from 'vitest';

import { goblinPoserHandle } from '../../src/renderer/mobVisuals/rigged_mobs/mobs/goblinMob';
import { projectJoints, projectSkeleton, type PoserPose } from '../../src/renderer/mobVisuals/rigged_mobs/rigs/biped';
import {
  buildEditableSkeleton,
  createTopology,
  dragJoint,
  dragLimb,
  removeJoint,
} from '../../src/renderer/mobVisuals/rigged_mobs/rigs/topology';

/**
 * Joints live on the limb they anchor. The editor's middle-click drag moves
 * the joint's structural position (TopologyState.jointPositionOverrides), and
 * the part inherits that move via its anchor — so dragging the limb visually
 * drags the joint with it. Removing the joint then bakes the override into
 * the cumulative offset the orphan-part walk uses, so the limb stays put.
 */
describe('rig topology — drag gestures', () => {
  it('drag-limb moves the joint and the body part follows', () => {
    const handle = goblinPoserHandle;
    const topology = createTopology();

    // Baseline screen positions for the joint dot and the part.
    const baseline = buildEditableSkeleton(handle, topology);
    const earJointBaseline = projectJoints(baseline.skeleton, 'south').find((j) => j.id === 'left_ear');
    const earPartBaseline = projectSkeleton(baseline.skeleton, 'south').find((p) => p.id === 'left_ear');
    expect(earJointBaseline).toBeDefined();
    expect(earPartBaseline).toBeDefined();

    dragLimb(handle, topology, 'left_ear', { x: 200, y: 0, z: 0 });

    const after = buildEditableSkeleton(handle, topology);
    const earJointAfter = projectJoints(after.skeleton, 'south').find((j) => j.id === 'left_ear');
    const earPartAfter = projectSkeleton(after.skeleton, 'south').find((p) => p.id === 'left_ear');
    expect(earJointAfter).toBeDefined();
    expect(earPartAfter).toBeDefined();

    // South facing flips body-x onto screen-x, so a +200 body-x drag shows up
    // as a −200 screen-x shift. We don't care about the sign — only that the
    // joint and the part moved together by the same amount.
    const jointShift = earJointAfter!.x - earJointBaseline!.x;
    const partShift = earPartAfter!.x - earPartBaseline!.x;
    expect(Math.abs(jointShift)).toBeGreaterThan(150);
    expect(partShift).toBeCloseTo(jointShift, 1);
  });

  it('drag-joint moves only the joint; everything else stays put', () => {
    const handle = goblinPoserHandle;
    const topology = createTopology();

    // Use the head joint — it has a part directly attached (head) AND
    // descendants (left_ear, right_ear, with their own parts). Dragging the
    // joint must not move the head part, the ear joints, or the ear parts.
    const screenById = (skel: ReturnType<typeof buildEditableSkeleton>) => {
      const joints = projectJoints(skel.skeleton, 'south');
      const parts = projectSkeleton(skel.skeleton, 'south');
      return {
        joint: (id: string) => joints.find((j) => j.id === id)!,
        part: (id: string) => parts.find((p) => p.id === id)!,
      };
    };

    const baseline = screenById(buildEditableSkeleton(handle, topology));
    const headJointBefore = baseline.joint('head');
    const headPartBefore = baseline.part('head');
    const leftEarJointBefore = baseline.joint('left_ear');
    const leftEarPartBefore = baseline.part('left_ear');

    dragJoint(handle, topology, 'head', { x: 200, y: 0, z: 0 });

    const after = screenById(buildEditableSkeleton(handle, topology));
    // The head joint moved.
    expect(Math.abs(after.joint('head').x - headJointBefore.x)).toBeGreaterThan(150);
    // The directly-attached head part stayed put.
    expect(after.part('head').x).toBeCloseTo(headPartBefore.x, 1);
    expect(after.part('head').y).toBeCloseTo(headPartBefore.y, 1);
    // Descendants (the ear joints and their parts) also stayed put — dragging
    // the joint shouldn't drag the rest of the limb tree along.
    expect(after.joint('left_ear').x).toBeCloseTo(leftEarJointBefore.x, 1);
    expect(after.joint('left_ear').y).toBeCloseTo(leftEarJointBefore.y, 1);
    expect(after.part('left_ear').x).toBeCloseTo(leftEarPartBefore.x, 1);
    expect(after.part('left_ear').y).toBeCloseTo(leftEarPartBefore.y, 1);
  });

  it('drag-joint compensates for the joint\'s accumulated rotation', () => {
    const handle = goblinPoserHandle;
    const topology = createTopology();

    // Rotate the head about its own screen-z axis by 90°. With this rotation
    // applied, a naive `lp -= delta` compensation no longer cancels the joint
    // shift on screen — the part's localPosition is rotated through the
    // joint's chain, so the cancellation must happen *after* that rotation.
    const pose: PoserPose = { jointRotationsDeg: { head: 90 } };
    const facing = 'south';

    const screenById = (skel: ReturnType<typeof buildEditableSkeleton>) => {
      const joints = projectJoints(skel.skeleton, facing, pose);
      const parts = projectSkeleton(skel.skeleton, facing, pose);
      return {
        joint: (id: string) => joints.find((j) => j.id === id)!,
        part: (id: string) => parts.find((p) => p.id === id)!,
      };
    };

    const baseline = screenById(buildEditableSkeleton(handle, topology));
    const headJointBefore = baseline.joint('head');
    const headPartBefore = baseline.part('head');
    const leftEarJointBefore = baseline.joint('left_ear');
    const leftEarPartBefore = baseline.part('left_ear');

    dragJoint(handle, topology, 'head', { x: 200, y: 0, z: 0 }, { pose, facing });

    const after = screenById(buildEditableSkeleton(handle, topology));
    // Head joint moved (200 in body-x → ±200 on screen depending on facing).
    expect(Math.abs(after.joint('head').x - headJointBefore.x)).toBeGreaterThan(150);
    // The head part stayed put despite the head's 90° rotation.
    expect(after.part('head').x).toBeCloseTo(headPartBefore.x, 1);
    expect(after.part('head').y).toBeCloseTo(headPartBefore.y, 1);
    // The ear joint and ear part also stayed.
    expect(after.joint('left_ear').x).toBeCloseTo(leftEarJointBefore.x, 1);
    expect(after.joint('left_ear').y).toBeCloseTo(leftEarJointBefore.y, 1);
    expect(after.part('left_ear').x).toBeCloseTo(leftEarPartBefore.x, 1);
    expect(after.part('left_ear').y).toBeCloseTo(leftEarPartBefore.y, 1);
  });
});

describe('rig topology — joint removal preserves dragged limb position', () => {
  it('keeps the limb in place after dragging then deleting its joint', () => {
    const handle = goblinPoserHandle;
    const topology = createTopology();

    // Drive this through the public action so the test isn't coupled to
    // rig-specific bind coordinates.
    dragLimb(handle, topology, 'left_ear', { x: 200, y: 0, z: 0 });

    const before = buildEditableSkeleton(handle, topology);
    const partsBefore = projectSkeleton(before.skeleton, 'south');
    const earBefore = partsBefore.find((p) => p.id === 'left_ear');
    expect(earBefore, 'left_ear part should exist before removal').toBeDefined();

    // Sanity: the drag moved the ear far from its bind position.
    const baselineTopology = createTopology();
    const baseline = buildEditableSkeleton(handle, baselineTopology);
    const earBaseline = projectSkeleton(baseline.skeleton, 'south').find(
      (p) => p.id === 'left_ear',
    );
    expect(earBaseline).toBeDefined();
    expect(Math.abs(earBefore!.x - earBaseline!.x)).toBeGreaterThan(50);

    // Remove the left_ear joint. The joint's overridden position is baked
    // into the part's anchor offset by buildEditableSkeleton's chain walk,
    // so the ear stays exactly where it was.
    expect(removeJoint(handle, topology, 'left_ear')).toBe(true);

    const after = buildEditableSkeleton(handle, topology);
    const partsAfter = projectSkeleton(after.skeleton, 'south');
    const earAfter = partsAfter.find((p) => p.id === 'left_ear');
    expect(earAfter, 'left_ear part should still render after removal').toBeDefined();

    expect(earAfter!.x).toBeCloseTo(earBefore!.x, 1);
    expect(earAfter!.y).toBeCloseTo(earBefore!.y, 1);
  });
});
