import * as THREE from 'three';
import {
  buildStudioActor,
  createStudioCamera,
  createStudioLights,
  disposeObject3D,
  facingDegreesToYaw,
  type StudioActorProfile,
  type StudioPose,
} from './studioScene';

export interface StudioExportOptions {
  profile: StudioActorProfile;
  pose: StudioPose;
  facingDegrees: number;
  size?: number;
}

let exportRenderer: THREE.WebGLRenderer | null = null;
let exportScene: THREE.Scene | null = null;
let exportCamera: THREE.PerspectiveCamera | null = null;
let currentSize = 0;

function getExportContext(size: number): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} {
  if (!exportRenderer) {
    exportRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    exportRenderer.setPixelRatio(1);
    exportRenderer.outputColorSpace = THREE.SRGBColorSpace;
    exportRenderer.setClearColor(0x000000, 0);
  }
  if (currentSize !== size) {
    exportRenderer.setSize(size, size, false);
    currentSize = size;
  }
  if (!exportScene) {
    exportScene = new THREE.Scene();
    const lights = createStudioLights();
    exportScene.add(lights.ambient, lights.key, lights.rim);
  }
  if (!exportCamera) {
    exportCamera = createStudioCamera();
  }
  return { renderer: exportRenderer, scene: exportScene, camera: exportCamera };
}

export function renderStudioFrameToDataUrl(options: StudioExportOptions): string {
  const size = options.size ?? 256;
  const { renderer, scene, camera } = getExportContext(size);
  const bundle = buildStudioActor(options.profile, options.pose);
  bundle.group.rotation.y = facingDegreesToYaw(options.facingDegrees);
  scene.add(bundle.group);
  try {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    scene.remove(bundle.group);
    disposeObject3D(bundle.group);
  }
}

export function triggerStudioDownload(url: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function disposeStudioExporter(): void {
  if (exportRenderer) {
    exportRenderer.dispose();
    exportRenderer = null;
  }
  exportScene = null;
  exportCamera = null;
  currentSize = 0;
}
