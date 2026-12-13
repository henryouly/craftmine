/**
 * Dynamic 2-car Subway Shuttle Train that smoothly runs back and forth
 * between West Station and East Station, and carries players who board it.
 */

import * as THREE from 'three';
import { getTileForBlock, tileUV, type BlockFace } from '../voxel/atlas';

export const STATION_A_X = 29;
export const STATION_B_X = 99;
export const TRAIN_Z_CENTER = 56; // Spans z = 54..58 (adjacent to platform edge z=59)
export const TRAIN_FLOOR_Y = 16; // Top surface of train interior floor (y=15..16)
export const TRAIN_HALF_LEN = 11.5; // Total length 23 blocks (two 11-block cars + 1-block coupler)

export type TrainPhase = 'dwell_a' | 'to_b' | 'dwell_b' | 'to_a';

export interface TrainState {
  x: number;
  vx: number;
  phase: TrainPhase;
  /** Elapsed seconds inside the current phase. */
  phaseTime: number;
}

export const DWELL_SECONDS = 4.5;
export const TRAVEL_SECONDS = 8.0;

export function createTrainState(): TrainState {
  return {
    x: STATION_A_X,
    vx: 0,
    phase: 'dwell_a',
    phaseTime: 0,
  };
}

/** Smooth cubic ease-in-out in [0, 1] with zero velocity at both endpoints. */
function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Advance shuttle train state by dt seconds and return horizontal delta dx. */
export function stepTrain(state: TrainState, dt: number): number {
  if (dt <= 0) return 0;
  const prevX = state.x;
  let remaining = dt;

  // Step through phase transitions cleanly even for large dt in tests.
  while (remaining > 0) {
    const dur =
      state.phase === 'dwell_a' || state.phase === 'dwell_b' ? DWELL_SECONDS : TRAVEL_SECONDS;
    const left = dur - state.phaseTime;
    const step = Math.min(remaining, Math.max(0, left));
    state.phaseTime += step;
    remaining -= step;

    if (state.phase === 'dwell_a') {
      state.x = STATION_A_X;
      if (state.phaseTime >= dur) {
        state.phase = 'to_b';
        state.phaseTime = 0;
      }
    } else if (state.phase === 'to_b') {
      const u = easeInOutCubic(state.phaseTime / dur);
      state.x = STATION_A_X + (STATION_B_X - STATION_A_X) * u;
      if (state.phaseTime >= dur) {
        state.x = STATION_B_X;
        state.phase = 'dwell_b';
        state.phaseTime = 0;
      }
    } else if (state.phase === 'dwell_b') {
      state.x = STATION_B_X;
      if (state.phaseTime >= dur) {
        state.phase = 'to_a';
        state.phaseTime = 0;
      }
    } else {
      const u = easeInOutCubic(state.phaseTime / dur);
      state.x = STATION_B_X + (STATION_A_X - STATION_B_X) * u;
      if (state.phaseTime >= dur) {
        state.x = STATION_A_X;
        state.phase = 'dwell_a';
        state.phaseTime = 0;
      }
    }
  }

  const dx = state.x - prevX;
  state.vx = dx / dt;
  return dx;
}

/** True when player feet (px, py, pz) are inside the walkable train car footprint. */
export function isInsideTrain(px: number, py: number, pz: number, trainX: number): boolean {
  const localX = px - trainX;
  const localZ = pz - TRAIN_Z_CENTER;
  return (
    Math.abs(localX) <= TRAIN_HALF_LEN - 0.5 &&
    Math.abs(localZ) <= 1.25 &&
    py >= TRAIN_FLOOR_Y - 1.0 &&
    py <= TRAIN_FLOOR_Y + 2.2
  );
}

/** True when localX aligns with one of the two wide boarding doorways on the platform side. */
export function isAtTrainDoorway(localX: number): boolean {
  // Car 1 door: grid x=4..6 -> localX in [-7.5, -4.5]; Car 2 door: grid x=16..18 -> [+4.5, +7.5].
  return (localX >= -7.2 && localX <= -4.8) || (localX >= 4.8 && localX <= 7.2);
}

export interface TrainCollisionResult {
  inside: boolean;
  onGround: boolean;
}

/**
 * Resolve player collision against the moving 2-car subway train's floor, roof,
 * interior walls, and exterior side wall (skipped when flying).
 * Allows entering/exiting through the boarding doorways while dwelling at a station.
 */
export function resolveTrainCollision(
  wasInside: boolean,
  pos: { x: number; y: number; z: number },
  vel: { x: number; y: number; z: number },
  state: TrainState,
  trainDx: number,
  fly: boolean,
): TrainCollisionResult {
  if (fly) return { inside: false, onGround: false };

  const doorsOpen = state.phase === 'dwell_a' || state.phase === 'dwell_b';
  const minInteriorZ = TRAIN_Z_CENTER - 0.7; // 55.3 (inside north wall at z=55)
  const maxInteriorZ = TRAIN_Z_CENTER + 0.7; // 56.7 (inside south wall at z=57)
  const maxInteriorX = TRAIN_HALF_LEN - 1.3; // 10.2 (inside end bulkheads at +-10.5)
  const exteriorSouthZ = TRAIN_Z_CENTER + 2.3; // 58.3 (outside south wall at z=58)
  const maxHeadFeetY = TRAIN_FLOOR_Y + 0.2; // 16.2 (keeps 1.8m player below y=18 roof)

  if (wasInside) {
    // Carry player smoothly with the train first.
    pos.x += trainDx;

    const localX = pos.x - state.x;
    // Allow stepping out onto the platform only through an open doorway while stopped.
    if (doorsOpen && isAtTrainDoorway(localX) && pos.z > maxInteriorZ + 0.45) {
      return { inside: false, onGround: false };
    }

    // Clamp against end bulkheads and north wall.
    if (localX < -maxInteriorX) {
      pos.x = state.x - maxInteriorX;
      vel.x = 0;
    } else if (localX > maxInteriorX) {
      pos.x = state.x + maxInteriorX;
      vel.x = 0;
    }
    if (pos.z < minInteriorZ) {
      pos.z = minInteriorZ;
      vel.z = 0;
    }
    // Clamp against south wall unless aligned with an open doorway while dwelling.
    const canExitSouth = doorsOpen && isAtTrainDoorway(pos.x - state.x);
    if (!canExitSouth && pos.z > maxInteriorZ) {
      pos.z = maxInteriorZ;
      vel.z = 0;
    }

    // Support feet on car floor and prevent head clipping through car roof.
    let onGround = false;
    if (pos.y <= TRAIN_FLOOR_Y && vel.y <= 0) {
      pos.y = TRAIN_FLOOR_Y;
      vel.y = 0;
      onGround = true;
    } else if (pos.y > maxHeadFeetY) {
      pos.y = maxHeadFeetY;
      if (vel.y > 0) vel.y = 0;
    }
    return { inside: true, onGround };
  }

  // Player was outside the train: check if they are colliding with the exterior side wall.
  const localX = pos.x - state.x;
  const inTrainX = Math.abs(localX) <= TRAIN_HALF_LEN + 0.3;
  const inTrainY = pos.y >= TRAIN_FLOOR_Y - 1.5 && pos.y <= TRAIN_FLOOR_Y + 2.5;
  if (inTrainX && inTrainY && pos.z < exteriorSouthZ && pos.z > TRAIN_Z_CENTER - 2.3) {
    if (doorsOpen && isAtTrainDoorway(localX) && pos.y >= TRAIN_FLOOR_Y - 0.5) {
      // Stepping cleanly through an open boarding door into the car!
      let onGround = false;
      if (pos.y <= TRAIN_FLOOR_Y && vel.y <= 0) {
        pos.y = TRAIN_FLOOR_Y;
        vel.y = 0;
        onGround = true;
      }
      return { inside: isInsideTrain(pos.x, pos.y, pos.z, state.x), onGround };
    }
    // Block walking through the closed exterior brick/glass wall from the platform.
    if (pos.z >= TRAIN_Z_CENTER) {
      pos.z = exteriorSouthZ;
      vel.z = 0;
    }
  }

  return { inside: false, onGround: false };
}

// --- 3D Voxel Train Geometry Builder (reuses Craftmine block atlas) ---

const STONE = 3;
const PLANKS = 7;
const GLASS = 8;
const BRICK = 9;
const BEDROCK = 10;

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
    shade: 0.8,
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
    shade: 0.8,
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
    shade: 0.5,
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
    shade: 0.65,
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
    shade: 0.65,
    face: 'side',
  },
];

/**
 * Build a single merged, face-culled BufferGeometry for the 2-car metro train
 * centered at local x = 0, z = 0, with bottom at y = 14 (on top of y=13 rails).
 */
export function buildTrainGeometry(): THREE.BufferGeometry {
  // Local grid: lx in [0..22] (offset -11.5), ly in [0..4] (offset +14), lz in [0..3] (offset -2)
  const SX = 23;
  const SY = 5;
  const SZ = 4;
  const grid = new Uint8Array(SX * SY * SZ);
  const idx = (x: number, y: number, z: number): number => x + z * SX + y * SX * SZ;
  const get = (x: number, y: number, z: number): number => {
    if (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) return 0;
    return grid[idx(x, y, z)];
  };
  const fill = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    id: number,
  ): void => {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          grid[idx(x, y, z)] = id;
        }
      }
    }
  };

  // Two 11-block cars: [0..10] and [12..22], coupled at x=11.
  for (const [cx0, cx1] of [
    [0, 10],
    [12, 22],
  ] as const) {
    // Undercarriage / wheels (y=0 -> world y=14)
    fill(cx0 + 1, 0, 0, cx0 + 2, 0, 3, BEDROCK);
    fill(cx1 - 2, 0, 0, cx1 - 1, 0, 3, BEDROCK);
    // Floor (y=1 -> world y=15, top surface at y=16 flush with platform)
    fill(cx0, 1, 0, cx1, 1, 3, PLANKS);
    // Exterior walls: brick lower body (y=2), glass windows (y=3), stone roof (y=4)
    fill(cx0, 2, 0, cx1, 2, 3, BRICK);
    fill(cx0, 3, 0, cx1, 3, 3, GLASS);
    fill(cx0, 4, 0, cx1, 4, 3, STONE);
    // Solid brick corner/end bulkheads
    fill(cx0, 2, 0, cx0, 3, 3, BRICK);
    fill(cx1, 2, 0, cx1, 3, 3, BRICK);
    // Hollow interior so player can walk inside!
    fill(cx0 + 1, 2, 1, cx1 - 1, 3, 2, 0);
    // Wide open boarding door on the platform side (z=3 -> world z=57)
    const doorX = cx0 + 4;
    fill(doorX, 2, 3, doorX + 2, 3, 3, 0);
  }
  // Walkable coupler between cars
  fill(11, 1, 1, 11, 1, 2, BEDROCK);
  // Open gangway doorway between car 1 and car 2
  fill(10, 2, 1, 10, 3, 2, 0);
  fill(12, 2, 1, 12, 3, 2, 0);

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
          const nid = get(x + f.dir[0], y + f.dir[1], z + f.dir[2]);
          if (nid !== 0 && !(nid === GLASS && nid !== id)) continue;

          const tile = getTileForBlock(id, f.face);
          const [u0, v0, u1, v1] = tileUV(tile);
          const base = positions.length / 3;
          for (const [cx, cy, cz] of f.corners) {
            positions.push(x + cx - TRAIN_HALF_LEN, y + cy + 14, z + cz - 2);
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

export interface SubwayTrain {
  group: THREE.Group;
  state: TrainState;
  setActive: (active: boolean) => void;
  reset: () => void;
  /** Advance train simulation and return dx moved this frame. */
  update: (dt: number) => number;
  dispose: () => void;
}

export function createSubwayTrain(scene: THREE.Scene, material: THREE.Material): SubwayTrain {
  const group = new THREE.Group();
  const geom = buildTrainGeometry();
  const mesh = new THREE.Mesh(geom, material);
  mesh.frustumCulled = false;
  group.add(mesh);

  const state = createTrainState();
  group.position.set(state.x, 0, TRAIN_Z_CENTER);
  group.visible = false;
  scene.add(group);

  return {
    group,
    state,
    setActive(active: boolean): void {
      group.visible = active;
    },
    reset(): void {
      const fresh = createTrainState();
      state.x = fresh.x;
      state.vx = fresh.vx;
      state.phase = fresh.phase;
      state.phaseTime = fresh.phaseTime;
      group.position.set(state.x, 0, TRAIN_Z_CENTER);
    },
    update(dt: number): number {
      if (!group.visible) return 0;
      const dx = stepTrain(state, dt);
      group.position.set(state.x, 0, TRAIN_Z_CENTER);
      return dx;
    },
    dispose(): void {
      scene.remove(group);
      geom.dispose();
    },
  };
}
