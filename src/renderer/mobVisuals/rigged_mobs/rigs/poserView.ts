/**
 * View layer for the rig editor: pure-canvas drawing + screen-space queries.
 * Knows about Canvas2D, mouse coords, and pixel sampling. Knows nothing about
 * DOM elements, event listeners, or button wiring (that lives in `_poser.ts`).
 *
 * Inputs are snapshots of state (a structural `ViewState` covering domain +
 * the few UI flags rendering reads). The view doesn't mutate state — it just
 * paints what state describes.
 */
import type { SheetFacing } from '../../spriteSheets';
import type { PoserPose, ProjectedPart } from './biped';
import {
  buildEditableSkeleton,
  buildPose,
  effectiveParentId,
  getBasePose,
  projectAllJoints,
  projectAllParts,
  type PoserDomainState,
} from './poserModel';

export const JOINT_HANDLE_RADIUS = 5;
/** Within this distance of a joint dot, joint-handle hit-testing fires
 * regardless of whether a body part is painted there. */
export const JOINT_EXCLUSION_PX = 9;
/** When the cursor sits in background pixels, search outward this far for a
 * nearby part — forgives edge antialiasing / outlines. */
export const EDGE_FORGIVENESS_PX = 6;

const YAW_BY_FACING: Record<SheetFacing, number> = {
  north: 0,
  east: 90,
  south: 180,
};

/** UI flags the view reads. Defined structurally so the live `PoserState`
 * (which includes more drag/timeline ephemera) satisfies it without coupling
 * the view to those extra fields. */
export interface ViewUiFlags {
  showJoints: boolean;
  showBones: boolean;
  showJointLabels: boolean;
  showDepth: boolean;
  showAxis: boolean;
  showCompare: boolean;
  showOnionSkin: boolean;
  animate: boolean;
  hoveredPartId: string | null;
  hoveredJointId: string | null;
  /** Subset the view reads off the live drag session: enough to highlight
   * the joint being rotated/pitched. */
  dragSession: { readonly drag: { readonly kind: string; readonly jointId?: string } } | null;
}

export type ViewState = PoserDomainState & ViewUiFlags;

// --- Coord transform -------------------------------------------------------

export interface Transform {
  readonly toCanvas: (x: number, y: number) => [number, number];
  readonly spriteSize: number;
  readonly spriteScale: number;
  readonly originX: number;
  readonly originY: number;
}

export function getTransform(state: PoserDomainState, canvasW: number, canvasH: number): Transform {
  const spriteSize = state.entry.spriteSize;
  const spriteScale = state.entry.name === 'totem_golem' ? spriteSize / 100 : spriteSize / 200;
  const originX = canvasW / 2;
  const originY = canvasH / 2 + spriteSize * state.entry.verticalBias;
  return {
    spriteSize,
    spriteScale,
    originX,
    originY,
    toCanvas: (x, y) => [originX + x * spriteScale, originY + y * spriteScale],
  };
}

// --- Hit-mask color encoding ----------------------------------------------

function encodePartColor(index: number): string {
  // Reserve (0,0,0) for background. Pack index (1..N) into R channel.
  const v = (index + 1) & 0xff;
  return `rgb(${v}, 0, 0)`;
}

function decodePartIndex(r: number, g: number, b: number, a: number): number | null {
  if (a < 128) return null;
  if (g > 8 || b > 8) return null;
  if (r === 0) return null;
  return r - 1;
}

// --- Axis gizmo ------------------------------------------------------------

export function drawAxisGizmo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rotDeg: number,
  pitchDeg: number,
  facing: SheetFacing,
): void {
  const yaw = YAW_BY_FACING[facing] ?? 0;
  const yawRad = (yaw * Math.PI) / 180;
  const sideMix = Math.abs(Math.sin(yawRad));
  const rotRad = (rotDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const pitchProjRad = pitchRad * sideMix;

  const drawArrow = (angleRad: number, len: number, color: string) => {
    const ex = cx + Math.cos(angleRad) * len;
    const ey = cy + Math.sin(angleRad) * len;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const headA = angleRad + Math.PI - 0.42;
    const headB = angleRad + Math.PI + 0.42;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + Math.cos(headA) * 6, ey + Math.sin(headA) * 6);
    ctx.lineTo(ex + Math.cos(headB) * 6, ey + Math.sin(headB) * 6);
    ctx.closePath();
    ctx.fill();
  };

  drawArrow(rotRad, 26, '#ef4444');
  drawArrow(rotRad + Math.PI / 2, 26, '#22c55e');
  drawArrow(rotRad + pitchProjRad - Math.PI / 2, 20, '#3b82f6');
}

// --- Part-by-part rendering -----------------------------------------------

/** Draw every visible part using the mob handle's `drawPartLocal`. With
 * `colorByPartId`, each part is painted as a flat-color silhouette into the
 * hit mask; without it, the live mob silhouette is painted. */
export function poserDrawAll(
  state: PoserDomainState,
  ctx: CanvasRenderingContext2D,
  size: number,
  pose: PoserPose,
  colorByPartId?: (partId: string) => string | null,
): void {
  const handle = state.entry.handle;
  const projected = projectAllParts(state, pose);
  ctx.save();
  ctx.scale(size / handle.innerSize, size / handle.innerSize);
  for (const p of projected) {
    const colorOverride = colorByPartId ? colorByPartId(p.id) ?? undefined : undefined;
    if (colorByPartId && !colorOverride) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate((p.rotationDeg * Math.PI) / 180);
    ctx.scale(p.scaleX, p.scaleY);
    handle.drawPartLocal(
      ctx,
      p.id,
      state.facing,
      p as ProjectedPart<string>,
      state.action,
      state.phase,
      colorOverride,
    );
    ctx.restore();
  }
  ctx.restore();
}

// --- Hit mask + sampling --------------------------------------------------
//
// CACHE INVARIANT: the mask cache key must include every input the rendered
// mask depends on. Currently:
//   - `state.entry.name`     — mob handle, drawPartLocal renderers, innerSize, bodyYOffset
//   - `state.facing`         — yaw used by projection
//   - `state.action`         — feeds part renderers' frame data
//   - `animate flag` + phase — controls which base pose the mask reflects
//   - `state.poseVersion`    — bumped by every model mutation (`touch`),
//                              so topology / pose-delta edits invalidate
//   - canvas dimensions       — affect spriteScale + originX/Y
//
// If a future render path depends on something else, it MUST either bump
// `poseVersion` or add a key segment here — otherwise stale masks slip
// through and hit-tests resolve to the wrong part. `clearMaskCache()` is
// the safety hatch for cases where the mob handle itself is swapped at
// runtime (mob switch).

let maskCanvas: HTMLCanvasElement | null = null;
let maskCtx: CanvasRenderingContext2D | null = null;
let maskCache: { key: string; partAtIndex: readonly string[] } | null = null;

/** Drop the cached mask. Call after switching mob entries or at any other
 * boundary that the cache key doesn't already capture. */
export function clearMaskCache(): void {
  maskCache = null;
}

function ensureMaskCanvas(w: number, h: number): CanvasRenderingContext2D {
  if (!maskCanvas) maskCanvas = document.createElement('canvas');
  if (maskCanvas.width !== w || maskCanvas.height !== h) {
    maskCanvas.width = w;
    maskCanvas.height = h;
  }
  if (!maskCtx) maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!maskCtx) throw new Error('mask ctx missing');
  return maskCtx;
}

export function renderMask(
  state: PoserDomainState & { animate: boolean },
  canvasW: number,
  canvasH: number,
): { ctx: CanvasRenderingContext2D; partAtIndex: readonly string[] } {
  const ctx = ensureMaskCanvas(canvasW, canvasH);
  const transform = getTransform(state, canvasW, canvasH);
  const pose = buildPose(state);
  const { skeleton } = buildEditableSkeleton(state);
  const partIds = skeleton.parts.map((p) => p.id);
  const maskKey = `${state.entry.name}|${state.facing}|${state.action}|${state.animate ? 'a' : 's'}|${state.phase.toFixed(4)}|${state.poseVersion}|${canvasW}x${canvasH}`;
  if (maskCache?.key === maskKey) return { ctx, partAtIndex: maskCache.partAtIndex };

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.restore();
  const colorByPartId = (id: string): string | null => {
    const idx = partIds.indexOf(id);
    return idx < 0 ? null : encodePartColor(idx);
  };
  ctx.save();
  ctx.translate(transform.originX, transform.originY);
  poserDrawAll(state, ctx, transform.spriteSize, pose, colorByPartId);
  ctx.restore();

  maskCache = { key: maskKey, partAtIndex: partIds };
  return { ctx, partAtIndex: partIds };
}

export function samplePart(
  ctx: CanvasRenderingContext2D,
  partAtIndex: readonly string[],
  cx: number,
  cy: number,
  radius: number,
): string | null {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + radius) + 1);
  const y1 = Math.min(ctx.canvas.height, Math.ceil(cy + radius) + 1);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return null;
  const data = ctx.getImageData(x0, y0, w, h).data;
  const px = Math.round(cx) - x0;
  const py = Math.round(cy) - y0;
  for (let r = 0; r <= radius; r += 1) {
    const xs = Math.max(0, px - r);
    const xe = Math.min(w - 1, px + r);
    const ys = Math.max(0, py - r);
    const ye = Math.min(h - 1, py + r);
    for (let y = ys; y <= ye; y += 1) {
      for (let x = xs; x <= xe; x += 1) {
        if (r > 0 && x > xs && x < xe && y > ys && y < ye) continue;
        const i = (y * w + x) * 4;
        const idx = decodePartIndex(data[i], data[i + 1], data[i + 2], data[i + 3]);
        if (idx !== null && idx < partAtIndex.length) return partAtIndex[idx];
      }
    }
  }
  return null;
}

// --- Hit-test (screen → model entity) -------------------------------------

export interface HitResult {
  partId: string;
  jointId: string;
  /** True when the cursor was on the joint handle dot (not a painted limb).
   * The joint-handle gesture path uses this to distinguish "drag the joint
   * alone" from "drag the limb". */
  onJoint: boolean;
}

export function hitTest(
  state: PoserDomainState & { animate: boolean },
  canvasW: number,
  canvasH: number,
  cx: number,
  cy: number,
): HitResult | null {
  const pose = buildPose(state);
  const joints = projectAllJoints(state, pose);
  const transform = getTransform(state, canvasW, canvasH);

  let nearestJoint: { id: string; dist: number } | null = null;
  for (const j of joints) {
    const [jx, jy] = transform.toCanvas(j.x, j.y);
    const dist = Math.hypot(cx - jx, cy - jy);
    if (dist >= JOINT_EXCLUSION_PX) continue;
    if (!nearestJoint || dist < nearestJoint.dist) nearestJoint = { id: j.id, dist };
  }
  if (nearestJoint) {
    if (nearestJoint.id === 'root') return { partId: 'root', jointId: 'root', onJoint: true };
    const parts = projectAllParts(state, pose);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (parts[i].jointId === nearestJoint.id) {
        return { partId: parts[i].id, jointId: nearestJoint.id, onJoint: true };
      }
    }
    return { partId: nearestJoint.id, jointId: nearestJoint.id, onJoint: true };
  }

  const { ctx, partAtIndex } = renderMask(state, canvasW, canvasH);
  const partId = samplePart(ctx, partAtIndex, cx, cy, EDGE_FORGIVENESS_PX);
  if (!partId) return null;
  const { partJointMap } = buildEditableSkeleton(state);
  const jointId = partJointMap.get(partId) ?? partId;
  return { partId, jointId, onJoint: false };
}

// --- Pose-canvas rendering ------------------------------------------------

export function renderSurface(
  state: ViewState,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  pose: PoserPose,
  showInteractiveOverlays: boolean,
): void {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const transform = getTransform(state, canvas.width, canvas.height);
  const projectedParts = projectAllParts(state, pose);
  const joints = projectAllJoints(state, pose);
  const jointById = new Map(joints.map((j) => [j.id, j]));

  // Ground shadow.
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(transform.originX, transform.originY + transform.spriteSize * 0.28, transform.spriteSize * 0.22, transform.spriteSize * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (showInteractiveOverlays && state.showOnionSkin) {
    const drawGhost = (phaseOffset: number, alpha: number) => {
      const ghostT = (state.phase + phaseOffset + 1) % 1;
      const ghostPose = state.entry.handle.getBasePose(state.facing, state.action, ghostT);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(transform.originX, transform.originY);
      poserDrawAll(state, ctx, transform.spriteSize, ghostPose);
      ctx.restore();
    };
    drawGhost(-0.1, 0.22);
    drawGhost(0.1, 0.22);
  }

  ctx.save();
  ctx.translate(transform.originX, transform.originY);
  poserDrawAll(state, ctx, transform.spriteSize, pose);
  ctx.restore();

  if (!showInteractiveOverlays) return;

  if (state.hoveredPartId) {
    const hovered = projectedParts.find((p) => p.id === state.hoveredPartId);
    if (hovered) {
      const [hx, hy] = transform.toCanvas(hovered.x, hovered.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (state.showBones) {
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.lineWidth = 1.5;
    for (const j of joints) {
      const parentId = effectiveParentId(state, j.id);
      if (!parentId) continue;
      const parent = jointById.get(parentId);
      if (!parent) continue;
      const [x0, y0] = transform.toCanvas(parent.x, parent.y);
      const [x1, y1] = transform.toCanvas(j.x, j.y);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (state.showDepth) {
    ctx.save();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const p of projectedParts) {
      const [px, py] = transform.toCanvas(p.x, p.y);
      const label = p.depth.toFixed(2);
      const w = ctx.measureText(label).width + 6;
      ctx.fillStyle = 'rgba(14,16,19,0.72)';
      ctx.fillRect(px - w / 2, py - 14, w, 12);
      ctx.fillStyle = '#facc15';
      ctx.fillText(label, px, py - 4);
    }
    ctx.restore();
  }

  const activeDrag = state.dragSession?.drag;
  const dragRotJointId = activeDrag?.kind === 'rotate' || activeDrag?.kind === 'pitch'
    ? activeDrag.jointId ?? null
    : null;

  if (state.showJoints) {
    ctx.save();
    for (const j of joints) {
      const [jx, jy] = transform.toCanvas(j.x, j.y);
      ctx.beginPath();
      ctx.arc(jx, jy, JOINT_HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = dragRotJointId === j.id
        ? '#facc15'
        : state.hoveredJointId === j.id
          ? '#fb923c'
          : j.isExtra
            ? 'rgba(167, 243, 208, 0.95)'
            : 'rgba(125, 211, 252, 0.85)';
      ctx.strokeStyle = '#0e1013';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (state.showJointLabels) {
    ctx.save();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const j of joints) {
      const [jx, jy] = transform.toCanvas(j.x, j.y);
      ctx.fillStyle = 'rgba(14,16,19,0.72)';
      ctx.fillRect(jx + 8, jy - 8, ctx.measureText(j.id).width + 8, 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(j.id, jx + 12, jy);
    }
    ctx.restore();
  }

  const axisJointId = dragRotJointId ?? state.hoveredJointId;
  if (state.showAxis && axisJointId) {
    const axisJoint = joints.find((j) => j.id === axisJointId);
    if (axisJoint) {
      const [jx, jy] = transform.toCanvas(axisJoint.x, axisJoint.y);
      ctx.save();
      drawAxisGizmo(ctx, jx, jy, axisJoint.rotDeg, axisJoint.pitchDeg, state.facing);
      ctx.restore();
    }
  }
}

/** Draw the working pose into `poseCanvas`; if compare mode is on, draw the
 * un-edited base pose into `beforeCanvas`. */
export function render(
  state: ViewState,
  poseCanvas: HTMLCanvasElement,
  poseCtx: CanvasRenderingContext2D,
  beforeCanvas: HTMLCanvasElement | null,
  beforeCtx: CanvasRenderingContext2D | null,
): void {
  const basePose = getBasePose(state);
  const posedPose = buildPose(state);
  if (state.showCompare && beforeCanvas && beforeCtx) {
    renderSurface(state, beforeCanvas, beforeCtx, basePose, false);
  } else if (beforeCanvas && beforeCtx) {
    beforeCtx.clearRect(0, 0, beforeCanvas.width, beforeCanvas.height);
  }
  renderSurface(state, poseCanvas, poseCtx, posedPose, true);
}

// --- Timeline rendering ---------------------------------------------------

export const TL_PAD_X = 12;
export const TL_TRACK_Y = 28;
export const TL_TRACK_H = 26;
export const TL_MARKER_HIT_PX = 8;

/** Map phase (0..1) to a screen-x within the timeline canvas. */
export function tToPx(t: number, canvasW: number): number {
  const w = canvasW - TL_PAD_X * 2;
  return TL_PAD_X + Math.max(0, Math.min(1, t)) * w;
}

/** Inverse of `tToPx`, clamped to [0, 1]. */
export function pxToT(x: number, canvasW: number): number {
  const w = canvasW - TL_PAD_X * 2;
  return Math.max(0, Math.min(1, (x - TL_PAD_X) / w));
}

export interface TimelineMarker {
  id: number;
  t: number;
  label: string;
  selected: boolean;
}

export function drawTimeline(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  data: { phase: number; markers: ReadonlyArray<TimelineMarker> },
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#0e1013';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#151a22';
  ctx.fillRect(TL_PAD_X, TL_TRACK_Y, canvasW - TL_PAD_X * 2, TL_TRACK_H);

  // Phase ruler at 0, 0.25, 0.5, 0.75, 1.0.
  ctx.strokeStyle = '#2c3240';
  ctx.fillStyle = '#64748b';
  ctx.font = '10px ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    const x = tToPx(t, canvasW);
    ctx.beginPath();
    ctx.moveTo(x, TL_TRACK_Y - 6);
    ctx.lineTo(x, TL_TRACK_Y + TL_TRACK_H + 4);
    ctx.stroke();
    ctx.fillText(t.toFixed(2), x, 2);
  }

  for (const marker of data.markers) {
    const x = tToPx(marker.t, canvasW);
    ctx.fillStyle = marker.selected ? '#fbbf24' : '#3b82f6';
    ctx.strokeStyle = marker.selected ? '#fde68a' : '#1e3a8a';
    ctx.lineWidth = 1.5;
    const cy = TL_TRACK_Y + TL_TRACK_H / 2;
    ctx.beginPath();
    ctx.moveTo(x, cy - 9);
    ctx.lineTo(x + 7, cy);
    ctx.lineTo(x, cy + 9);
    ctx.lineTo(x - 7, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (marker.label) {
      ctx.fillStyle = marker.selected ? '#fde68a' : '#cbd5e1';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      ctx.fillText(marker.label, x, TL_TRACK_Y + TL_TRACK_H + 6);
    }
  }

  // Playhead.
  const px = tToPx(data.phase, canvasW);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, TL_TRACK_Y - 8);
  ctx.lineTo(px, TL_TRACK_Y + TL_TRACK_H + 8);
  ctx.stroke();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(px - 5, TL_TRACK_Y - 8);
  ctx.lineTo(px + 5, TL_TRACK_Y - 8);
  ctx.lineTo(px, TL_TRACK_Y - 3);
  ctx.closePath();
  ctx.fill();
}

/** Hit-test a screen point against timeline markers. Returns the id of the
 * nearest marker within `TL_MARKER_HIT_PX`, or null. */
export function hitTestTimeline(
  x: number,
  y: number,
  canvasW: number,
  markers: ReadonlyArray<TimelineMarker>,
): number | null {
  if (y < TL_TRACK_Y - 4 || y > TL_TRACK_Y + TL_TRACK_H + 4) return null;
  let best: { id: number; dist: number } | null = null;
  for (const m of markers) {
    const d = Math.abs(x - tToPx(m.t, canvasW));
    if (d <= TL_MARKER_HIT_PX && (!best || d < best.dist)) best = { id: m.id, dist: d };
  }
  return best ? best.id : null;
}
