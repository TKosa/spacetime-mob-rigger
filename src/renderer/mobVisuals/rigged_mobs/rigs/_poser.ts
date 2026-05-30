import { SHEET_FACINGS, type SheetFacing, type SheetAction } from '../../spriteSheets';
import {
  type PoserPose,
} from './biped';
import {
  type RigClip,
} from './gaits';
import {
  // Types
  type ActionKeyframes,
  type KeyframeStore,
  type KeyframeTemplate,
  type PoserDomainState,
  type PoserMobEntry,
  type ProjectedJointLite,
  type TimelineKeyframe,
  type WorldSnapshot,
  // App state / config
  MOBS,
  // Pure helpers
  touch,
  actionClipToJson,
  applyTopology,
  applyWorld,
  buildPose,
  buildKeyframesFromCurrentClips,
  captureWorld,
  createInitialDomainState,
  hasUserDeltas,
  isJointVisible,
  loadBasePoseIntoEditor,
  loadPoseTemplateIntoEditor,
  loadTimelineKeyframeIntoEditor,
  loadTimelinePreviewIntoEditor,
  loadPoseIntoEditor,
  poseToJson,
  poseToTsSnippet,
  projectAllJoints,
  pushUndo,
  syncAllClipsFromKeyframes,
  worldsEqual,
  // Actions: every UI mutation goes through these so live behavior tracks
  // what the controller tests cover.
  addJoint,
  addPoseTemplate,
  duplicateTimelineKeyframe,
  dragJoint as actionDragJoint,
  dragLimb as actionDragLimb,
  mirrorTimelineKeyframe,
  moveTimelineKeyframe,
  placeKeyframe,
  removeJoint as actionRemoveJoint,
  removePoseTemplate,
  removeTimelineKeyframe,
  replaceSingleTimelineKeyframeFromPose,
  replaceActionKeyframes,
  resetJointEdits,
  resetPose,
} from './poserModel';
import {
  clearMaskCache,
  drawTimeline,
  getTransform,
  hitTest,
  hitTestTimeline,
  pxToT,
  render,
  type TimelineMarker,
} from './poserView';
import {
  beginDrag,
  endDrag,
  updateDrag,
  type DragState,
} from './poserDragController';

const YAW_BY_FACING: Record<SheetFacing, number> = {
  north: 0,
  east: 90,
  south: 180,
};

type TopologyMode = 'select' | 'add-joint' | 'remove-joint';

/** UI-only ephemera owned by the poser app. Domain state (pose deltas,
 * topology overlays, keyframes) lives in `PoserDomainState` from
 * `poserModel.ts`. The full live state is the intersection of both. */
interface PoserUiState {
  showJoints: boolean;
  showBones: boolean;
  showJointLabels: boolean;
  showDepth: boolean;
  showAxis: boolean;
  showCompare: boolean;
  showOnionSkin: boolean;
  animate: boolean;
  speed: number;
  /** Active drag, paired with the world snapshot taken at begin-drag. They
   * have to be set/cleared together — bundling them into one nullable field
   * makes that invariant unrepresentable. */
  dragSession: { drag: DragState; startWorld: WorldSnapshot } | null;
  hoveredPartId: string | null;
  hoveredJointId: string | null;
  undoStack: WorldSnapshot[];
  redoStack: WorldSnapshot[];
  selectedTimelineKeyframeId: number | null;
  selectedTemplateId: number | null;
  timelineDrag:
    | { kind: 'move-keyframe'; keyframeId: number; startWorld: WorldSnapshot; changed: boolean }
    | { kind: 'seek' }
    | null;
  topologyMode: TopologyMode;
}

type PoserState = PoserDomainState & PoserUiState;

function mountPoserApp(): void {
  // Bootstrap order matters: synthesize / load authoring keyframes first, then sync
  // it onto the runtime clips before any mob handle samples a base pose.
  const initialKeyframes = buildKeyframesFromCurrentClips(1, MOBS[0].name);
  const canvas = document.getElementById('poser-canvas') as HTMLCanvasElement | null;
  const beforeCanvas = document.getElementById('poser-before-canvas') as HTMLCanvasElement | null;
  const beforePanel = document.getElementById('poser-before-panel') as HTMLDivElement | null;
  const mobSelect = document.getElementById('poser-mob-select') as HTMLSelectElement | null;
  const facingSelect = document.getElementById('poser-facing-select') as HTMLSelectElement | null;
  const actionSelect = document.getElementById('poser-action-select') as HTMLSelectElement | null;
  const canvasHeading = document.getElementById('poser-canvas-heading');
  const speedInput = document.getElementById('poser-speed') as HTMLInputElement | null;
  const speedLabel = document.getElementById('poser-speed-label');
  const viewMenuBtn = document.getElementById('poser-view-menu-btn') as HTMLButtonElement | null;
  const viewMenuEl = document.getElementById('poser-view-menu') as HTMLDivElement | null;
  const dataMenuBtn = document.getElementById('poser-data-menu-btn') as HTMLButtonElement | null;
  const dataMenuEl = document.getElementById('poser-data-menu') as HTMLDivElement | null;
  const resetClipsBtn = document.getElementById('poser-reset-clips') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('poser-reset') as HTMLButtonElement | null;
  const undoBtn = document.getElementById('poser-undo') as HTMLButtonElement | null;
  const redoBtn = document.getElementById('poser-redo') as HTMLButtonElement | null;
  const topAddBtn = document.getElementById('poser-topology-add-joint') as HTMLButtonElement | null;
  const topRemoveBtn = document.getElementById('poser-topology-remove-joint') as HTMLButtonElement | null;
  const copyJsonBtn = document.getElementById('poser-copy-json') as HTMLButtonElement | null;
  const copyTsBtn = document.getElementById('poser-copy-ts') as HTMLButtonElement | null;
  const importJsonBtn = document.getElementById('poser-import-json') as HTMLButtonElement | null;
  const copyClipJsonBtn = document.getElementById('poser-copy-clip-json') as HTMLButtonElement | null;
  const importClipJsonBtn = document.getElementById('poser-import-clip-json') as HTMLButtonElement | null;
  const compareChk = document.getElementById('poser-compare') as HTMLInputElement | null;
  const showJointsChk = document.getElementById('poser-show-joints') as HTMLInputElement | null;
  const showBonesChk = document.getElementById('poser-show-bones') as HTMLInputElement | null;
  const showJointLabelsChk = document.getElementById('poser-show-joint-labels') as HTMLInputElement | null;
  const showDepthChk = document.getElementById('poser-show-depth') as HTMLInputElement | null;
  const showAxisChk = document.getElementById('poser-show-axis') as HTMLInputElement | null;
  const showOnionChk = document.getElementById('poser-show-onion') as HTMLInputElement | null;
  const statusEl = document.getElementById('poser-status');
  const kfAddBtn = document.getElementById('poser-timeline-add') as HTMLButtonElement | null;
  const poseNameInput = document.getElementById('poser-new-pose-name') as HTMLInputElement | null;
  const poseAddBtn = document.getElementById('poser-add-pose') as HTMLButtonElement | null;
  const kfDuplicateBtn = document.getElementById('poser-timeline-kf-duplicate') as HTMLButtonElement | null;
  const kfUpdateBtn = document.getElementById('poser-timeline-kf-update') as HTMLButtonElement | null;
  const kfDeleteBtn = document.getElementById('poser-timeline-kf-delete') as HTMLButtonElement | null;
  const kfMirrorBtn = document.getElementById('poser-timeline-kf-mirror') as HTMLButtonElement | null;
  const tlPlayBtn = document.getElementById('poser-timeline-play') as HTMLButtonElement | null;
  const tlTimeInput = document.getElementById('poser-timeline-time') as HTMLInputElement | null;
  const tlKfPickSelect = document.getElementById('poser-timeline-kf-pick') as HTMLSelectElement | null;
  const tlKfLibDeleteBtn = document.getElementById('poser-timeline-kf-lib-delete') as HTMLButtonElement | null;
  const tlCanvas = document.getElementById('poser-timeline-canvas') as HTMLCanvasElement | null;
  const kfInspector = document.getElementById('poser-kf-inspector') as HTMLDivElement | null;
  const kfInspectorTitle = document.getElementById('poser-kf-inspector-title');
  const kfInspectorHeading = document.getElementById('poser-kf-inspector-heading') as HTMLElement | null;
  const kfTimeInput = document.getElementById('poser-timeline-kf-time') as HTMLInputElement | null;
  if (!canvas || !beforeCanvas || !beforePanel || !mobSelect || !facingSelect || !actionSelect || !speedInput || !resetBtn || !undoBtn || !redoBtn || !copyJsonBtn || !copyTsBtn || !importJsonBtn || !copyClipJsonBtn || !importClipJsonBtn || !compareChk || !showJointsChk || !showBonesChk || !showJointLabelsChk || !showDepthChk || !showAxisChk || !showOnionChk || !viewMenuBtn || !viewMenuEl || !dataMenuBtn || !dataMenuEl || !resetClipsBtn || !kfAddBtn || !poseNameInput || !poseAddBtn || !kfDuplicateBtn || !kfUpdateBtn || !kfDeleteBtn || !kfMirrorBtn || !tlPlayBtn || !tlTimeInput || !tlCanvas || !kfInspector || !kfTimeInput || !tlKfPickSelect || !tlKfLibDeleteBtn || !topAddBtn || !topRemoveBtn) return;
  const tlCtx = tlCanvas.getContext('2d');
  if (!tlCtx) return;
  const ctx = canvas.getContext('2d');
  const beforeCtx = beforeCanvas.getContext('2d');
  if (!ctx || !beforeCtx) return;

  for (const m of MOBS) {
    const opt = document.createElement('option');
    opt.value = m.name;
    opt.textContent = m.label;
    mobSelect.appendChild(opt);
  }
  for (const f of SHEET_FACINGS) {
    const opt = document.createElement('option');
    opt.value = f;
    opt.textContent = f;
    facingSelect.appendChild(opt);
  }
  facingSelect.value = 'south';

  const state: PoserState = {
    entry: MOBS[0],
    facing: 'south',
    action: 'idle',
    rotations: {},
    pitches: {},
    jointPositionOverrides: {},
    partLocalPositions: {},
    rootOffset: { x: 0, y: 0, z: 0 },
    showJoints: showJointsChk.checked,
    showBones: showBonesChk.checked,
    showJointLabels: showJointLabelsChk.checked,
    showDepth: showDepthChk.checked,
    showAxis: showAxisChk.checked,
    showCompare: compareChk.checked,
    showOnionSkin: showOnionChk.checked,
    animate: false,
    phase: 0,
    speed: parseFloat(speedInput.value),
    dragSession: null,
    hoveredPartId: null,
    hoveredJointId: null,
    undoStack: [],
    redoStack: [],
    keyframes: initialKeyframes.keyframes,
    keyframeIdSeq: initialKeyframes.nextId,
    selectedTimelineKeyframeId: null,
    selectedTemplateId: null,
    timelineDrag: null,
    poseVersion: 0,
    topologyMode: 'select',
    extraJoints: [],
    hiddenJointIds: new Set<string>(),
    topologySeq: 1,
  };
  syncAllClipsFromKeyframes(state);
  loadBasePoseIntoEditor(state);

  const setAnimateUi = () => {
    tlPlayBtn.textContent = state.animate ? 'Pause' : 'Play';
    tlPlayBtn.classList.toggle('playing', state.animate);
  };
  const syncHeading = () => {
    if (canvasHeading) canvasHeading.textContent = `${state.entry.label} rig · ${state.action} · ${state.facing}`;
  };
  const syncSubjectSelects = () => {
    mobSelect.value = state.entry.name;
    facingSelect.value = state.facing;
    actionSelect.value = state.action;
  };
  setAnimateUi();
  syncHeading();
  syncSubjectSelects();
  beforePanel.style.display = state.showCompare ? '' : 'none';

  const setStatus = (text: string, empty = false) => {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.toggle('empty', empty);
  };
  const updateUndoRedoButtons = () => {
    undoBtn.disabled = state.undoStack.length === 0;
    redoBtn.disabled = state.redoStack.length === 0;
  };
  const redraw = () => {
    canvas.classList.toggle('has-deltas', hasUserDeltas(state));
    render(state, canvas, ctx, beforeCanvas, beforeCtx);
  };
  const syncEditorToTimelinePreview = (phase: number) => {
    loadTimelinePreviewIntoEditor(state, state.action, phase);
  };

  mobSelect.addEventListener('change', () => {
    const found = MOBS.find((m) => m.name === mobSelect.value);
    if (!found || found === state.entry) return;
    state.entry = found;
    resetPose(state);
    state.extraJoints = [];
    state.hiddenJointIds = new Set();
    state.jointPositionOverrides = {};
    state.partLocalPositions = {};
    state.topologySeq = 1;
    state.topologyMode = 'select';
    // Mask cache key includes mob name so the live cache will miss + redraw
    // anyway, but clearing makes the boundary explicit and frees the prior
    // mob's mask immediately.
    clearMaskCache();
    state.undoStack = [];
    state.redoStack = [];
    state.hoveredPartId = null;
    state.hoveredJointId = null;
    state.dragSession = null;
    state.selectedTimelineKeyframeId = null;
    state.selectedTemplateId = null;
    const refreshed = buildKeyframesFromCurrentClips(state.keyframeIdSeq, state.entry.name);
    state.keyframes = refreshed.keyframes;
    state.keyframeIdSeq = refreshed.nextId;
    syncHeading();
    refreshKeyframeUI();
    updateUndoRedoButtons();
    redraw();
    setStatus(`Loaded ${state.entry.label}`);
  });
  facingSelect.addEventListener('change', () => {
    state.facing = facingSelect.value as SheetFacing;
    syncHeading();
    redraw();
  });
  actionSelect.addEventListener('change', () => {
    state.action = actionSelect.value as SheetAction;
    state.selectedTimelineKeyframeId = null;
    state.selectedTemplateId = null;
    syncEditorToTimelinePreview(state.phase);
    syncHeading();
    refreshKeyframeUI();
    redraw();
  });
  tlPlayBtn.addEventListener('click', () => {
    if (!state.animate) {
      // Entering playback: render from timeline clip interpolation only.
      syncEditorToTimelinePreview(state.phase);
    }
    state.animate = !state.animate;
    setAnimateUi();
    redraw();
  });
  speedInput.addEventListener('input', () => {
    state.speed = Math.max(0.1, Math.min(1, parseFloat(speedInput.value)));
    speedInput.value = String(state.speed);
    if (speedLabel) speedLabel.textContent = `${state.speed.toFixed(2)}×`;
  });
  const setPhase = (next: number, opts?: { preserveEditorPose?: boolean }) => {
    const clamped = Math.max(0, Math.min(1, next));
    state.phase = clamped;
    if (!opts?.preserveEditorPose) {
      // Transport-driven phase changes should preview authored clip data
      // (exact at keyframes, smooth interpolation between them), not stale
      // editor deltas from a previously selected pose.
      syncEditorToTimelinePreview(clamped);
    }
    if (document.activeElement !== tlTimeInput) tlTimeInput.value = state.phase.toFixed(3);
    drawTimelineCanvas();
    redraw();
  };
  resetBtn.addEventListener('click', () => {
    pushUndo(state.undoStack, captureWorld(state));
    syncEditorToTimelinePreview(state.phase);
    state.redoStack = [];
    updateUndoRedoButtons();
    redraw();
    setStatus('User pose deltas cleared');
  });
  undoBtn.addEventListener('click', () => {
    const prev = state.undoStack.pop();
    if (!prev) return;
    state.redoStack.push(captureWorld(state));
    applyWorld(state, prev);
    updateUndoRedoButtons();
    refreshKeyframeUI();
    redraw();
    setStatus('Undo');
  });
  redoBtn.addEventListener('click', () => {
    const next = state.redoStack.pop();
    if (!next) return;
    state.undoStack.push(captureWorld(state));
    applyWorld(state, next);
    updateUndoRedoButtons();
    refreshKeyframeUI();
    redraw();
    setStatus('Redo');
  });
  copyJsonBtn.addEventListener('click', async () => {
    const payload = poseToJson(state);
    try {
      await navigator.clipboard.writeText(payload);
      setStatus('Copied pose JSON to clipboard');
    } catch {
      setStatus('Clipboard copy failed', true);
    }
  });
  copyTsBtn.addEventListener('click', async () => {
    const payload = poseToTsSnippet(state);
    try {
      await navigator.clipboard.writeText(payload);
      setStatus('Copied TS pose snippet to clipboard');
    } catch {
      setStatus('Clipboard copy failed', true);
    }
  });
  importJsonBtn.addEventListener('click', () => {
    const input = window.prompt('Paste pose JSON');
    if (!input) return;
    try {
      const parsed = JSON.parse(input) as {
        rootOffset?: { x?: number; y?: number; z?: number };
        rootPosition?: { x?: number; y?: number; z?: number };
        rotations?: Record<string, number>;
        pitches?: Record<string, number>;
        jointPositionOverrides?: Record<string, { x?: number; y?: number; z?: number }>;
        partLocalPositions?: Record<string, { x?: number; y?: number; z?: number }>;
        jointRotationsDeg?: Record<string, number>;
        jointPitchDeg?: Record<string, number>;
        phase?: number;
      };
      pushUndo(state.undoStack, captureWorld(state));
      state.rotations = { ...(parsed.rotations ?? parsed.jointRotationsDeg ?? {}) };
      state.pitches = { ...(parsed.pitches ?? parsed.jointPitchDeg ?? {}) };
      const intoVecMap = (src: Record<string, { x?: number; y?: number; z?: number }> | undefined) => {
        const out: Record<string, { x: number; y: number; z: number }> = {};
        for (const [k, v] of Object.entries(src ?? {})) {
          out[k] = { x: Number(v?.x ?? 0), y: Number(v?.y ?? 0), z: Number(v?.z ?? 0) };
        }
        return out;
      };
      state.jointPositionOverrides = intoVecMap(parsed.jointPositionOverrides);
      state.partLocalPositions = intoVecMap(parsed.partLocalPositions);
      const root = parsed.rootOffset ?? parsed.rootPosition ?? {};
      state.rootOffset = {
        x: Number(root.x ?? 0),
        y: Number(root.y ?? 0),
        z: Number(root.z ?? 0),
      };
      if (typeof parsed.phase === 'number' && Number.isFinite(parsed.phase)) {
        state.phase = Math.max(0, Math.min(1, parsed.phase));
      }
      state.redoStack = [];
      touch(state);
      updateUndoRedoButtons();
      redraw();
      setStatus('Imported pose JSON');
    } catch {
      setStatus('Invalid pose JSON', true);
    }
  });
  copyClipJsonBtn.addEventListener('click', async () => {
    const payload = actionClipToJson(state);
    try {
      await navigator.clipboard.writeText(payload);
      setStatus(`Copied ${state.action} clip JSON to clipboard`);
    } catch {
      setStatus('Clipboard copy failed', true);
    }
  });
  importClipJsonBtn.addEventListener('click', () => {
    const input = window.prompt(`Paste ${state.action} clip JSON`);
    if (!input) return;
    try {
      const parsed = JSON.parse(input) as {
        action?: SheetAction;
        clip?: RigClip<string>;
        keyframes?: Array<{ t?: number; pose?: PoserPose }>;
      };
      const clip = (parsed.clip ?? (parsed.keyframes ? { keyframes: parsed.keyframes } : null)) as
        { keyframes: Array<{ t?: number; pose?: PoserPose; label?: string }> } | null;
      if (!clip) throw new Error('missing clip');
      const targetAction = parsed.action ?? state.action;
      pushUndo(state.undoStack, captureWorld(state));
      const inserted = replaceActionKeyframes(state, targetAction, clip.keyframes);
      state.selectedTimelineKeyframeId = null;
      state.selectedTemplateId = null;
      state.redoStack = [];
      updateUndoRedoButtons();
      refreshKeyframeUI();
      redraw();
      setStatus(`Imported ${targetAction} clip JSON (${inserted} entries)`);
    } catch {
      setStatus('Invalid clip JSON', true);
    }
  });
  // --- Popover menus (View ▾ / Data ▾) ---------------------------------------
  const popovers: Array<{ btn: HTMLButtonElement; menu: HTMLDivElement }> = [
    { btn: viewMenuBtn, menu: viewMenuEl },
    { btn: dataMenuBtn, menu: dataMenuEl },
  ];
  const closeAllPopovers = (except?: HTMLDivElement) => {
    for (const p of popovers) {
      if (p.menu === except) continue;
      p.menu.classList.remove('open');
      p.menu.setAttribute('aria-hidden', 'true');
      p.btn.setAttribute('aria-expanded', 'false');
    }
  };
  for (const p of popovers) {
    p.btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = p.menu.classList.toggle('open');
      p.menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      p.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) closeAllPopovers(p.menu);
    });
  }
  // Click outside any popover closes them.
  document.addEventListener('click', (ev) => {
    const t = ev.target as Node | null;
    for (const p of popovers) {
      if (p.menu.contains(t) || p.btn.contains(t)) return;
    }
    closeAllPopovers();
  });

  resetClipsBtn.addEventListener('click', () => {
    if (!window.confirm('Reset clips to bundled defaults? This will reload the page.')) return;
    window.location.reload();
  });

  showJointsChk.addEventListener('change', () => {
    state.showJoints = showJointsChk.checked;
    redraw();
  });
  showBonesChk.addEventListener('change', () => {
    state.showBones = showBonesChk.checked;
    redraw();
  });
  showJointLabelsChk.addEventListener('change', () => {
    state.showJointLabels = showJointLabelsChk.checked;
    redraw();
  });
  showDepthChk.addEventListener('change', () => {
    state.showDepth = showDepthChk.checked;
    redraw();
  });
  showAxisChk.addEventListener('change', () => {
    state.showAxis = showAxisChk.checked;
    redraw();
  });
  showOnionChk.addEventListener('change', () => {
    state.showOnionSkin = showOnionChk.checked;
    redraw();
  });
  compareChk.addEventListener('change', () => {
    state.showCompare = compareChk.checked;
    beforePanel.style.display = state.showCompare ? '' : 'none';
    redraw();
  });
  updateUndoRedoButtons();

  // --- Topology mode -----------------------------------------------------
  const updateTopologyButtons = () => {
    topAddBtn.classList.toggle('active', state.topologyMode === 'add-joint');
    topRemoveBtn.classList.toggle('active', state.topologyMode === 'remove-joint');
  };
  const setTopologyMode = (mode: TopologyMode) => {
    state.topologyMode = mode;
    updateTopologyButtons();
    if (mode === 'select') {
      canvas.style.cursor = 'grab';
      setStatus('Topology: select mode', true);
    } else if (mode === 'add-joint') {
      canvas.style.cursor = 'crosshair';
      setStatus('Topology: click a body part to add a child joint at the cursor');
    } else {
      canvas.style.cursor = 'crosshair';
      setStatus('Topology: click a joint to remove it');
    }
    redraw();
  };
  topAddBtn.addEventListener('click', () => {
    setTopologyMode(state.topologyMode === 'add-joint' ? 'select' : 'add-joint');
  });
  topRemoveBtn.addEventListener('click', () => {
    setTopologyMode(state.topologyMode === 'remove-joint' ? 'select' : 'remove-joint');
  });
  updateTopologyButtons();

  /** Invert the full projection chain (parent rotZ → yaw → parent body-x pitch)
   * so the new joint's body-frame position round-trips at the click facing
   * exactly. One degree of freedom (the unobserved screen-z) is fixed by
   * choosing the body axis aligned with depth at this facing: lz=0 for
   * north/south, lx=0 for east. */
  const clickToBodyPosition = (
    parent: ProjectedJointLite,
    cx: number,
    cy: number,
  ): { x: number; y: number; z: number } => {
    const transform = getTransform(state, canvas.width, canvas.height);
    const rigCx = (cx - transform.originX) / transform.spriteScale;
    const rigCy = (cy - transform.originY) / transform.spriteScale;
    const sdx = rigCx - parent.x;
    const sdy = rigCy - parent.y;
    const r = (parent.rotDeg * Math.PI) / 180;
    const cr = Math.cos(r);
    const sr = Math.sin(r);
    // Undo parent screen rotation -> (yawed.x, yawed.y).
    const yawedX = sdx * cr + sdy * sr;
    const yawedY = -sdx * sr + sdy * cr;
    const yawDeg = YAW_BY_FACING[state.facing] ?? 0;
    const yawRad = (yawDeg * Math.PI) / 180;
    const cy_ = Math.cos(yawRad);
    const sy_ = Math.sin(yawRad);
    const p = (parent.pitchDeg * Math.PI) / 180;
    const cp = Math.cos(p);
    const sp = Math.sin(p);
    // For east-ish facings, lx=0 (depth axis is screen-x). For north/south, lz=0.
    if (Math.abs(cy_) >= Math.abs(sy_)) {
      // lz=0 → pitched.z = yawedY * tan(p) (so rotateX^-1 gives lz=0)
      const pitchedZ = Math.abs(cp) > 1e-6 ? yawedY * (sp / cp) : 0;
      const yawedZ = Math.abs(cy_) > 1e-6 ? (pitchedZ - yawedX * sy_) / cy_ : 0;
      const pitchedX = yawedX * cy_ - yawedZ * sy_;
      const ly = Math.abs(cp) > 1e-6 ? yawedY / cp : yawedY;
      return { x: pitchedX, y: ly, z: 0 };
    }
    // East: lx=0. yawed.x = pitched.z (since cos(yaw)=0, sin(yaw)=±1).
    // Solve linear system for ly, lz:
    //   ly*cos(p) - lz*sin(p) = yawedY
    //   ly*sin(p) + lz*cos(p) = yawedX / sin(yaw)   [pitched.z]
    const pitchedZ = yawedX / sy_;
    const ly = yawedY * cp + pitchedZ * sp;
    const lz = -yawedY * sp + pitchedZ * cp;
    return { x: 0, y: ly, z: lz };
  };

  const performAddJoint = (cx: number, cy: number) => {
    const hit = hitTest(state, canvas.width, canvas.height, cx, cy);
    if (!hit) {
      setStatus('No part under cursor — nothing to attach to', true);
      return;
    }
    const pose = buildPose(state);
    const joints = projectAllJoints(state, pose);
    const parent = joints.find((j) => j.id === hit.jointId);
    if (!parent) {
      setStatus('Parent joint not visible', true);
      return;
    }
    const position = clickToBodyPosition(parent, cx, cy);
    pushUndo(state.undoStack, captureWorld(state));
    const { newJointId } = addJoint(state, parent.id, position);
    state.redoStack = [];
    updateUndoRedoButtons();
    redraw();
    setStatus(`Added joint ${newJointId} (parent: ${parent.id})`);
  };

  const performRemoveJoint = (cx: number, cy: number) => {
    const hit = hitTest(state, canvas.width, canvas.height, cx, cy);
    if (!hit) {
      setStatus('No joint under cursor', true);
      return;
    }
    const targetId = hit.jointId;
    if (targetId === 'root') {
      setStatus('Cannot remove the root joint', true);
      return;
    }
    if (!isJointVisible(state, targetId)) {
      setStatus(`Joint ${targetId} is not visible`, true);
      return;
    }
    pushUndo(state.undoStack, captureWorld(state));
    if (!actionRemoveJoint(state, targetId)) {
      // Should not happen given the visibility check above, but unwind the
      // undo push if the action refuses (e.g. race with another mutation).
      state.undoStack.pop();
      setStatus(`Could not remove ${targetId}`, true);
      return;
    }
    state.redoStack = [];
    updateUndoRedoButtons();
    redraw();
    setStatus(`Removed joint ${targetId}`);
  };

  const canvasPos = (ev: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      cx: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      cy: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    if (ev.button === 1) ev.preventDefault();
    const { cx, cy } = canvasPos(ev);
    if (ev.button === 0 && state.topologyMode === 'add-joint') {
      performAddJoint(cx, cy);
      return;
    }
    if (ev.button === 0 && state.topologyMode === 'remove-joint') {
      performRemoveJoint(cx, cy);
      return;
    }
    const hit = hitTest(state, canvas.width, canvas.height, cx, cy);
    if (!hit) {
      state.hoveredPartId = null;
      state.hoveredJointId = null;
      setStatus('No part under cursor', true);
      return;
    }
    state.hoveredPartId = hit.partId;
    state.hoveredJointId = hit.jointId;
    const transform = getTransform(state, canvas.width, canvas.height);
    const result = beginDrag({
      state,
      hit,
      button: ev.button as 0 | 1,
      altKey: ev.altKey,
      cx,
      cy,
      transform,
    });
    if (!result) return;
    state.dragSession = { drag: result.drag, startWorld: result.startWorld };
    canvas.classList.add('dragging');
    setStatus(result.status);
    redraw();
  });

  canvas.addEventListener('dblclick', (ev) => {
    if (ev.button !== 0) return;
    const { cx, cy } = canvasPos(ev);
    const hit = hitTest(state, canvas.width, canvas.height, cx, cy);
    if (!hit) return;
    const snapshot = captureWorld(state);
    if (!resetJointEdits(state, hit.jointId, hit.partId)) return;
    pushUndo(state.undoStack, snapshot);
    state.redoStack = [];
    updateUndoRedoButtons();
    redraw();
    setStatus(`Reset ${hit.partId} / joint ${hit.jointId}`);
  });

  const onMove = (ev: MouseEvent) => {
    if (!state.dragSession) {
      const { cx, cy } = canvasPos(ev);
      if (cx < 0 || cy < 0 || cx > canvas.width || cy > canvas.height) return;
      const hit = hitTest(state, canvas.width, canvas.height, cx, cy);
      state.hoveredPartId = hit?.partId ?? null;
      state.hoveredJointId = hit?.jointId ?? null;
      if (hit) {
        canvas.style.cursor = 'pointer';
        setStatus(`Hovering: ${hit.partId}  (joint: ${hit.jointId})`);
      } else {
        canvas.style.cursor = 'grab';
        setStatus('No part grabbed', true);
      }
      redraw();
      return;
    }
    const { cx, cy } = canvasPos(ev);
    const transform = getTransform(state, canvas.width, canvas.height);
    const { status } = updateDrag({
      state,
      drag: state.dragSession.drag,
      startWorld: state.dragSession.startWorld,
      cx,
      cy,
      transform,
      shiftKey: ev.shiftKey,
      animate: state.animate,
    });
    setStatus(status);
    redraw();
  };

  const onUp = () => {
    if (!state.dragSession) return;
    const { undoEntry } = endDrag(state, state.dragSession.startWorld);
    if (undoEntry) {
      pushUndo(state.undoStack, undoEntry);
      state.redoStack = [];
      updateUndoRedoButtons();
    }
    state.dragSession = null;
    canvas.classList.remove('dragging');
    canvas.style.cursor = state.hoveredJointId ? 'pointer' : 'grab';
    setStatus('No part grabbed', true);
    redraw();
  };

  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    const tag = (ev.target as Element | null)?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    // Ctrl/Cmd shortcuts: undo/redo.
    if (ev.ctrlKey || ev.metaKey) {
      if (key === 'z' && !ev.shiftKey) {
        ev.preventDefault();
        undoBtn.click();
        return;
      }
      if ((key === 'z' && ev.shiftKey) || key === 'y') {
        ev.preventDefault();
        redoBtn.click();
      }
      return;
    }
    if (isTyping) return;
    // Rig editor is the only view in this page, so unmodified shortcuts always apply.
    if (key === ' ' || key === 'spacebar') {
      ev.preventDefault();
      tlPlayBtn.click();
      return;
    }
    if (key === 'delete' || key === 'backspace') {
      if (state.selectedTimelineKeyframeId !== null) {
        ev.preventDefault();
        kfDeleteBtn.click();
      }
      return;
    }
    if (key === 'd') {
      if (state.selectedTimelineKeyframeId !== null) {
        ev.preventDefault();
        duplicateKeyframe();
      }
      return;
    }
    if (key === 'm') {
      if (state.selectedTimelineKeyframeId !== null) {
        ev.preventDefault();
        mirrorSelectedKeyframe();
      }
      return;
    }
    if (key === 'n' || key === 'p') {
      // Jump to next / previous placed keyframe by phase.
      const placed = timelineKeyframes();
      if (placed.length === 0) return;
      ev.preventDefault();
      let best: TimelineKeyframe | null = null;
      for (const e of placed) {
        const t = e.t;
        if (key === 'n' ? t > state.phase + 1e-6 : t < state.phase - 1e-6) {
          if (!best
              || (key === 'n' && t < best.t)
              || (key === 'p' && t > best.t)) {
            best = e;
          }
        }
      }
      if (best) {
        state.selectedTimelineKeyframeId = best.id;
        setPhase(best.t);
        refreshKeyframeUI();
      }
      return;
    }
  });

  // --- Clip timeline ----------------------------------------------------------
  //
  // Poses are reusable library entries. Timeline keyframes are concrete instances
  // sampled into the runtime RigClip and sorted by t.

  const currentActionKeyframes = (): ActionKeyframes => state.keyframes[state.action];
  const currentTemplates = (): KeyframeTemplate[] => currentActionKeyframes().templates;
  const timelineKeyframes = (): TimelineKeyframe[] =>
    currentActionKeyframes().timeline
      .slice()
      .sort((a, b) => a.t - b.t);
  const templateById = (id: number): KeyframeTemplate | null =>
    currentTemplates().find((e) => e.id === id) ?? null;
  const timelineKeyframeById = (id: number): TimelineKeyframe | null =>
    currentActionKeyframes().timeline.find((e) => e.id === id) ?? null;
  const selectedTimelineKeyframe = (): TimelineKeyframe | null =>
    state.selectedTimelineKeyframeId === null ? null : timelineKeyframeById(state.selectedTimelineKeyframeId);
  const selectedTemplate = (): KeyframeTemplate | null =>
    state.selectedTemplateId === null ? null : templateById(state.selectedTemplateId);
  const timelineKeyframeLabel = (keyframe: TimelineKeyframe): string =>
    keyframe.templateId === null
      ? 'Deleted pose'
      : (templateById(keyframe.templateId)?.label ?? 'Deleted pose');

  const buildTimelineMarkers = (): TimelineMarker[] =>
    timelineKeyframes().map((e) => ({
      id: e.id,
      t: e.t,
      label: timelineKeyframeLabel(e),
      selected: state.selectedTimelineKeyframeId === e.id,
    }));

  const drawTimelineCanvas = () => {
    drawTimeline(tlCtx, tlCanvas.width, tlCanvas.height, {
      phase: state.phase,
      markers: buildTimelineMarkers(),
    });
  };

  const refreshKeyframeUI = () => {
    if (state.selectedTimelineKeyframeId !== null && !timelineKeyframeById(state.selectedTimelineKeyframeId)) {
      state.selectedTimelineKeyframeId = null;
    }
    if (state.selectedTemplateId !== null && !templateById(state.selectedTemplateId)) {
      state.selectedTemplateId = null;
    }
    const sel = selectedTimelineKeyframe();
    const source = selectedTemplate();
    kfAddBtn.disabled = !source;
    tlKfLibDeleteBtn.disabled = !source;
    // Inspector panel + its heading: visible whenever a timeline instance is selected.
    kfInspector.hidden = !sel;
    if (kfInspectorHeading) kfInspectorHeading.hidden = !sel;
    if (sel) {
      if (kfInspectorTitle) {
        kfInspectorTitle.textContent = `${timelineKeyframeLabel(sel)} · t=${sel.t.toFixed(3)}`;
      }
      if (document.activeElement !== kfTimeInput) {
        kfTimeInput.value = sel.t.toFixed(3);
      }
    }
    syncTemplatePickList(currentTemplates());
    drawTimelineCanvas();
  };

  const syncTemplatePickList = (templates: ReadonlyArray<KeyframeTemplate>) => {
    if (document.activeElement === tlKfPickSelect) return;
    tlKfPickSelect.innerHTML = '';
    const none = document.createElement('option');
    none.value = '';
    none.textContent = '(none)';
    tlKfPickSelect.appendChild(none);
    for (const e of templates) {
      const opt = document.createElement('option');
      opt.value = String(e.id);
      opt.textContent = e.label || `#${e.id}`;
      tlKfPickSelect.appendChild(opt);
    }
    tlKfPickSelect.value = state.selectedTemplateId !== null
      ? String(state.selectedTemplateId)
      : '';
  };

  const hitTimelineMarker = (x: number, y: number): number | null =>
    hitTestTimeline(x, y, tlCanvas.width, buildTimelineMarkers());

  const editKeyframes = (label: string, fn: () => void) => {
    pushUndo(state.undoStack, captureWorld(state));
    fn();
    state.redoStack = [];
    updateUndoRedoButtons();
    refreshKeyframeUI();
    redraw();
    if (label) setStatus(label);
  };

  poseAddBtn.addEventListener('click', () => {
    const rawLabel = poseNameInput.value.trim();
    const label = rawLabel || `Pose ${state.keyframeIdSeq}`;
    editKeyframes(`Added pose: ${label}`, () => {
      const newId = addPoseTemplate(state, label, buildPose(state));
      state.selectedTemplateId = newId;
      poseNameInput.value = '';
    });
  });
  poseNameInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      poseAddBtn.click();
    }
  });

  /** Add a new timeline instance of the selected pose at the current phase. */
  kfAddBtn.addEventListener('click', () => {
    const template = selectedTemplate();
    if (!template) {
      setStatus('Select a pose first', true);
      return;
    }
    const insertedT = state.phase;
    editKeyframes(`Added ${template.label || `#${template.id}`} @ t=${insertedT.toFixed(2)}`, () => {
      const newId = placeKeyframe(state, template.id, insertedT);
      if (newId !== null) state.selectedTimelineKeyframeId = newId;
    });
  });

  /** Replace only the selected timeline keyframe from the current live rig pose. */
  const replaceSelectedKeyframePose = () => {
    const sel = selectedTimelineKeyframe();
    if (!sel) {
      setStatus('Select a timeline keyframe first', true);
      return;
    }
    editKeyframes('Replaced selected keyframe from current rig', () => {
      const linkedTemplateId = replaceSingleTimelineKeyframeFromPose(state, sel.id, buildPose(state));
      if (linkedTemplateId !== null) {
        state.selectedTemplateId = linkedTemplateId;
      }
      // The replacement is now baked into timeline/keyframe data. Clear transient
      // editor deltas so playback shows authored keyframes rather than global offsets.
      resetPose(state);
    });
  };
  kfUpdateBtn.addEventListener('click', replaceSelectedKeyframePose);

  tlKfPickSelect.addEventListener('change', () => {
    const v = tlKfPickSelect.value;
    if (v === '') {
      state.selectedTemplateId = null;
    } else {
      const id = parseInt(v, 10);
      const e = templateById(id);
      if (e) {
        pushUndo(state.undoStack, captureWorld(state));
        state.selectedTemplateId = id;
        loadPoseTemplateIntoEditor(state, e);
        state.redoStack = [];
        updateUndoRedoButtons();
        setStatus(`Loaded pose: ${e.label || `#${e.id}`}`);
      }
    }
    refreshKeyframeUI();
    redraw();
  });

  const removeFromTimeline = (keyframeId: number) => {
    if (!timelineKeyframeById(keyframeId)) return;
    editKeyframes(`Removed keyframe from timeline`, () => {
      removeTimelineKeyframe(state, keyframeId);
      if (state.selectedTimelineKeyframeId === keyframeId) state.selectedTimelineKeyframeId = null;
    });
  };
  const removeTemplateFromLibrary = (templateId: number) => {
    if (!templateById(templateId)) return;
    editKeyframes(`Deleted pose`, () => {
      removePoseTemplate(state, templateId);
      if (state.selectedTemplateId === templateId) state.selectedTemplateId = null;
    });
  };
  kfDeleteBtn.addEventListener('click', () => {
    if (state.selectedTimelineKeyframeId === null) return;
    removeFromTimeline(state.selectedTimelineKeyframeId);
  });
  tlKfLibDeleteBtn.addEventListener('click', () => {
    if (state.selectedTemplateId === null) return;
    removeTemplateFromLibrary(state.selectedTemplateId);
  });

  /** Duplicate the selected timeline keyframe at the current phase. */
  const duplicateKeyframe = () => {
    const src = selectedTimelineKeyframe();
    if (!src) return;
    const insertedT = state.phase;
    editKeyframes(`Duplicated keyframe @ t=${insertedT.toFixed(2)}`, () => {
      const newId = duplicateTimelineKeyframe(state, src.id, insertedT);
      if (newId !== null) state.selectedTimelineKeyframeId = newId;
    });
  };
  kfDuplicateBtn.addEventListener('click', duplicateKeyframe);

  const mirrorSelectedKeyframe = () => {
    const sel = selectedTimelineKeyframe();
    if (!sel) return;
    editKeyframes(`Mirrored keyframe`, () => { mirrorTimelineKeyframe(state, sel.id); });
  };
  kfMirrorBtn.addEventListener('click', mirrorSelectedKeyframe);

  const commitKeyframeT = () => {
    const sel = selectedTimelineKeyframe();
    if (!sel) return;
    const raw = kfTimeInput.value.trim();
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed)) return;
    const newT = Math.max(0, Math.min(1, parsed));
    if (Math.abs(newT - sel.t) < 1e-6) return;
    editKeyframes(`Moved keyframe to t=${newT.toFixed(3)}`, () => { moveTimelineKeyframe(state, sel.id, newT); });
  };
  kfTimeInput.addEventListener('change', commitKeyframeT);
  kfTimeInput.addEventListener('blur', commitKeyframeT);
  kfTimeInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') kfTimeInput.blur();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      refreshKeyframeUI();
      kfTimeInput.blur();
    }
  });

  const commitTimelineCursor = () => {
    const parsed = parseFloat(tlTimeInput.value.trim());
    if (Number.isFinite(parsed)) setPhase(parsed);
    tlTimeInput.value = state.phase.toFixed(3);
  };
  tlTimeInput.addEventListener('blur', commitTimelineCursor);
  tlTimeInput.addEventListener('change', commitTimelineCursor);
  tlTimeInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') tlTimeInput.blur();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      tlTimeInput.value = state.phase.toFixed(3);
      tlTimeInput.blur();
    }
  });

  const tlCanvasPos = (ev: MouseEvent) => {
    const rect = tlCanvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * tlCanvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * tlCanvas.height,
    };
  };

  tlCanvas.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0) return;
    const { x, y } = tlCanvasPos(ev);
    const hitId = hitTimelineMarker(x, y);
    if (hitId !== null) {
      const e = timelineKeyframeById(hitId);
      if (!e) return;
      state.selectedTimelineKeyframeId = hitId;
      state.selectedTemplateId = e.templateId;
      state.phase = e.t;
      if (document.activeElement !== tlTimeInput) tlTimeInput.value = state.phase.toFixed(3);
      // Selecting a marker should fully load that keyframe pose into the
      // editor state so transient edits (rotation/position offsets) do not leak.
      loadTimelineKeyframeIntoEditor(state, e);
      drawTimelineCanvas();
      redraw();
      state.timelineDrag = {
        kind: 'move-keyframe',
        keyframeId: hitId,
        startWorld: captureWorld(state),
        changed: false,
      };
      refreshKeyframeUI();
      return;
    }
    // Empty area: seek phase, clear selection.
    state.selectedTimelineKeyframeId = null;
    setPhase(pxToT(x, tlCanvas.width));
    state.timelineDrag = { kind: 'seek' };
    refreshKeyframeUI();
  });

  tlCanvas.addEventListener('contextmenu', (ev) => {
    const { x, y } = tlCanvasPos(ev);
    if (hitTimelineMarker(x, y) !== null) ev.preventDefault();
  });

  // Single window-level mousemove/mouseup pair dispatches on which interaction
  // is active: pose-canvas drag (state.drag), pose-canvas hover, or timeline
  // drag (state.timelineDrag).
  window.addEventListener('mousemove', (ev) => {
    if (state.timelineDrag) {
      const { x } = tlCanvasPos(ev);
      const t = pxToT(x, tlCanvas.width);
      if (state.timelineDrag.kind === 'move-keyframe') {
        const drag = state.timelineDrag;
        if (moveTimelineKeyframe(state, drag.keyframeId, t)) drag.changed = true;
        state.selectedTimelineKeyframeId = drag.keyframeId;
      }
      setPhase(t);
      return;
    }
    onMove(ev);
  });

  window.addEventListener('mouseup', () => {
    if (state.timelineDrag) {
      if (state.timelineDrag.kind === 'move-keyframe' && state.timelineDrag.changed) {
        pushUndo(state.undoStack, state.timelineDrag.startWorld);
        state.redoStack = [];
        updateUndoRedoButtons();
      }
      state.timelineDrag = null;
      refreshKeyframeUI();
      return;
    }
    onUp();
  });

  let lastT = performance.now();
  const tick = (now: number) => {
    const dt = (now - lastT) / 1000;
    lastT = now;
    if (state.animate) {
      const cycle = state.entry.cycleSeconds > 0 ? state.entry.cycleSeconds : 1;
      let next = (state.phase + (dt * state.speed) / cycle) % 1;
      if (next < 0) next += 1;
      setPhase(next);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const initial = () => {
    refreshKeyframeUI();
    redraw();
  };
  initial();
}

mountPoserApp();
