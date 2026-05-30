import * as THREE from 'three';
import { createActorMesh, type ActorMeshBundle } from '../assets/actors';

export type StudioPose = 'idle' | 'jumping';

export interface StudioActorProfile {
  entityType: string;
  color: string;
  accessoriesJson: string;
}

export interface StudioSceneLights {
  ambient: THREE.AmbientLight;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
}

export function createStudioCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0.9, 4.4);
  camera.lookAt(0, 0.7, 0);
  return camera;
}

export function createStudioLights(): StudioSceneLights {
  const ambient = new THREE.AmbientLight('#dbeafe', 2.4);
  const key = new THREE.DirectionalLight('#fff7ed', 2.2);
  key.position.set(2.8, 4.2, 3.8);
  const rim = new THREE.DirectionalLight('#86efac', 0.8);
  rim.position.set(-2.5, 2.6, -3.4);
  return { ambient, key, rim };
}

export function buildStudioActor(profile: StudioActorProfile, pose: StudioPose): ActorMeshBundle {
  const bundle = createActorMesh({
    kind: profile.entityType.toLowerCase() === 'player' ? 'self' : 'mob',
    entityType: profile.entityType,
    color: profile.color,
    accessoriesJson: profile.accessoriesJson,
    pose,
  });
  bundle.group.position.set(0, -0.42, 0);
  return bundle;
}

// Project convention: 0° = North, clockwise (see utils/rotation.ts).
// Studio camera looks from +Z toward origin; actor's neutral orientation means
// a "South" (180°) facing should present its front to the camera.
export function facingDegreesToYaw(facingDegrees: number): number {
  return (3 * Math.PI) / 2 - (facingDegrees * Math.PI) / 180;
}

export function disposeObject3D(object: THREE.Object3D): void {
  const disposed = new Set<THREE.Material>();
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const material = mesh.material;
    if (Array.isArray(material)) {
      for (const entry of material) {
        if (!disposed.has(entry)) {
          entry.dispose();
          disposed.add(entry);
        }
      }
      return;
    }
    if (material && !disposed.has(material)) {
      material.dispose();
      disposed.add(material);
    }
  });
}
