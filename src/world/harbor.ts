/**
 * Dynamic props for the Harbor & Lighthouse preset:
 * - Translucent coastal ocean plane tinted by day/night lighting
 * - Voxel wooden sailboat smoothly cruising around the island & pier
 */

import * as THREE from 'three';
import { getTileForBlock, tileUV, type BlockFace } from '../voxel/atlas';

export const WATER_LEVEL_Y = 14.6;
export const BOAT_DECK_OFFSET_Y = 0.9; // Top of upper deck (y=1 -> y+1-1.1 = +0.9 above waterline)
export const BOAT_ORBIT_CX = 64;
export const BOAT_ORBIT_CZ = 64;
export const BOAT_ORBIT_RADIUS = 49; // Clear of island coast (~r<=34) and east pier (x<=102)
export const BOAT_ANGULAR_SPEED = 0.14; // rad/s (~45s full scenic lap around the island)

export interface BoatState {
  angle: number;
  time: number;
  x: number;
  z: number;
  yaw: number;
  bobY: number;
  roll: number;
}

export interface BoatDelta {
  prevX: number;
  prevZ: number;
  dx: number;
  dz: number;
  dyaw: number;
}

export function createBoatState(): BoatState {
  // Start near the east-northeast harbor approach so the player sees it immediately from the pier!
  const angle = -0.35;
  return {
    angle,
    time: 0,
    x: BOAT_ORBIT_CX + Math.cos(angle) * BOAT_ORBIT_RADIUS,
    z: BOAT_ORBIT_CZ + Math.sin(angle) * BOAT_ORBIT_RADIUS,
    yaw: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
    bobY: 0,
    roll: 0,
  };
}

/** World Y height of the sailboat's walkable wooden deck surface. */
export function boatDeckY(state: BoatState): number {
  return WATER_LEVEL_Y + state.bobY + BOAT_DECK_OFFSET_Y;
}

/** True when player feet (px, py, pz) are over the sailboat's walkable deck footprint. */
export function isOnBoat(px: number, py: number, pz: number, state: BoatState): boolean {
  const dx = px - state.x;
  const dz = pz - state.z;
  const cos = Math.cos(state.yaw);
  const sin = Math.sin(state.yaw);
  // Transform world offset into boat-local space (inverse of rotation.y = yaw).
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const deckY = boatDeckY(state);
  return Math.abs(lx) <= 4.3 && Math.abs(lz) <= 2.3 && py >= deckY - 1.1 && py <= deckY + 1.6;
}

/** Advance sailboat orbit & gentle wave bobbing by dt seconds, returning motion delta. */
export function stepBoat(state: BoatState, dt: number): BoatDelta {
  const prevX = state.x;
  const prevZ = state.z;
  const prevYaw = state.yaw;
  if (dt <= 0) return { prevX, prevZ, dx: 0, dz: 0, dyaw: 0 };

  state.time += dt;
  state.angle = (state.angle + BOAT_ANGULAR_SPEED * dt) % (Math.PI * 2);
  state.x = BOAT_ORBIT_CX + Math.cos(state.angle) * BOAT_ORBIT_RADIUS;
  state.z = BOAT_ORBIT_CZ + Math.sin(state.angle) * BOAT_ORBIT_RADIUS;
  // Tangent direction of (cos a, sin a) is (-sin a, cos a); align boat bow (+X local) with heading.
  const vx = -Math.sin(state.angle);
  const vz = Math.cos(state.angle);
  state.yaw = Math.atan2(-vz, vx);
  state.bobY = Math.sin(state.time * 2.1) * 0.12;
  state.roll = Math.sin(state.time * 1.7) * 0.055;

  let dyaw = state.yaw - prevYaw;
  if (dyaw > Math.PI) dyaw -= Math.PI * 2;
  if (dyaw < -Math.PI) dyaw += Math.PI * 2;
  return { prevX, prevZ, dx: state.x - prevX, dz: state.z - prevZ, dyaw };
}

// --- 3D Voxel Sailboat Geometry Builder (reuses Craftmine block atlas) ---

const LOG = 4;
const SAND = 6;
const PLANKS = 7;
const BRICK = 9;

interface FaceDef {
  dir: [number, number, number];
  corners: [number, number, number][];
  shade: number;
  face: BlockFace;
}

const FACES: FaceDef[] = [
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    shade: 0.85,
    face: 'side',
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    shade: 0.85,
    face: 'side',
  },
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    shade: 1.0,
    face: 'top',
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    shade: 0.55,
    face: 'bottom',
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    shade: 0.72,
    face: 'side',
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    shade: 0.72,
    face: 'side',
  },
];

/**
 * Build a face-culled voxel sailboat mesh centered at (0, 0, 0) with bow along +X.
 * Hull sits at waterline y=0..2, mast & canvas sail rise to y=8.
 */
export function buildBoatGeometry(): THREE.BufferGeometry {
  const SX = 9; // x: 0..8 (bow at x=8)
  const SY = 9; // y: 0..8
  const SZ = 5; // z: 0..4
  const grid = new Uint8Array(SX * SY * SZ);
  const idx = (x: number, y: number, z: number): number => x + z * SX + y * SX * SZ;
  const get = (x: number, y: number, z: number): number => {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return 0;
    return grid[idx(x, y, z)];
  };
  const set = (x: number, y: number, z: number, id: number): void => {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return;
    grid[idx(x, y, z)] = id;
  };

  // Keel & lower hull (y=0)
  for (let x = 1; x <= 7; x++) {
    for (let z = 1; z <= 3; z++) set(x, 0, z, LOG);
  }
  // Upper deck & gunwales (y=1)
  for (let x = 0; x <= 8; x++) {
    const zMin = x === 0 || x === 8 ? 2 : x === 7 ? 1 : 0;
    const zMax = x === 0 || x === 8 ? 2 : x === 7 ? 3 : 4;
    for (let z = zMin; z <= zMax; z++) {
      const rim = z === zMin || z === zMax || x === 0 || x === 8;
      set(x, 1, z, rim ? LOG : PLANKS);
    }
  }
  // Small stern cabin (x=1..2, y=2, z=1..3)
  for (let x = 1; x <= 2; x++) {
    for (let z = 1; z <= 3; z++) set(x, 2, z, BRICK);
  }
  // Tall wooden mast (x=5, z=2, y=2..8)
  for (let y = 2; y <= 8; y++) set(5, y, 2, LOG);
  // Crisp billowing sail (sand texture reads as warm cream canvas!)
  for (let y = 3; y <= 7; y++) {
    for (let z = 0; z <= 4; z++) {
      const sailX = z === 2 ? 6 : 5;
      set(sailX, y, z, SAND);
    }
  }
  // Red pennant at masthead
  set(4, 8, 2, BRICK);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      for (let y = 0; y < SY; y++) {
        const id = get(x, y, z);
        if (id === 0) continue;
        for (const f of FACES) {
          if (get(x + f.dir[0], y + f.dir[1], z + f.dir[2]) !== 0) continue;
          const tile = getTileForBlock(id, f.face);
          const [u0, v0, u1, v1] = tileUV(tile);
          const base = positions.length / 3;
          for (const [cx, cy, cz] of f.corners) {
            positions.push(x + cx - SX / 2, y + cy - 1.1, z + cz - SZ / 2);
            normals.push(f.dir[0], f.dir[1], f.dir[2]);
            colors.push(f.shade, f.shade, f.shade);
          }
          uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

export interface HarborProps {
  group: THREE.Group;
  boatState: BoatState;
  setActive: (active: boolean) => void;
  reset: () => void;
  update: (dt: number, daylight: number) => BoatDelta;
  dispose: () => void;
}

export function createHarborProps(scene: THREE.Scene, blockMaterial: THREE.Material): HarborProps {
  const group = new THREE.Group();
  group.visible = false;

  // Translucent coastal ocean plane spanning the entire 128x128 world.
  // DoubleSide ensures the water surface remains visible when swimming underwater.
  const waterGeom = new THREE.PlaneGeometry(128, 128);
  waterGeom.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshLambertMaterial({
    color: 0x2679b8,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waterMesh = new THREE.Mesh(waterGeom, waterMat);
  waterMesh.position.set(64, WATER_LEVEL_Y, 64);
  group.add(waterMesh);

  // Cruising voxel sailboat.
  const boatGeom = buildBoatGeometry();
  const boatMesh = new THREE.Mesh(boatGeom, blockMaterial);
  boatMesh.frustumCulled = false;
  group.add(boatMesh);

  const boatState = createBoatState();
  const syncBoat = (): void => {
    boatMesh.position.set(boatState.x, WATER_LEVEL_Y + boatState.bobY, boatState.z);
    boatMesh.rotation.set(boatState.roll, boatState.yaw, 0);
  };
  syncBoat();

  scene.add(group);

  return {
    group,
    boatState,
    setActive(active: boolean): void {
      group.visible = active;
    },
    reset(): void {
      const fresh = createBoatState();
      Object.assign(boatState, fresh);
      syncBoat();
    },
    update(dt: number, daylight: number): BoatDelta {
      if (!group.visible) {
        return { prevX: boatState.x, prevZ: boatState.z, dx: 0, dz: 0, dyaw: 0 };
      }
      const delta = stepBoat(boatState, dt);
      syncBoat();
      // Deepen ocean color at night, brighten to coastal azure by day.
      const r = (14 + 28 * daylight) / 255;
      const g = (38 + 86 * daylight) / 255;
      const b = (72 + 116 * daylight) / 255;
      waterMat.color.setRGB(r, g, b);
      return delta;
    },
    dispose(): void {
      scene.remove(group);
      waterGeom.dispose();
      waterMat.dispose();
      boatGeom.dispose();
    },
  };
}
