import * as THREE from 'three';

export interface ActorMeshOptions {
  kind: 'self' | 'remotePlayer' | 'mob';
  entityType?: string;
  color: string;
  accessoriesJson?: string;
  pose?: 'idle' | 'jumping';
}

export interface MobBuilderUtils {
  makeMaterial(
    color: string,
    materials: THREE.Material[],
    overrides?: Partial<THREE.MeshStandardMaterialParameters>,
  ): THREE.MeshStandardMaterial;
  getCachedGeometry<
    T extends
    | 'SphereGeometry'
    | 'TorusGeometry'
    | 'ConeGeometry'
    | 'OctahedronGeometry'
    | 'CapsuleGeometry'
    | 'CylinderGeometry'
    | 'BoxGeometry'
  >(type: T, ...args: any[]): THREE.BufferGeometry;
}
