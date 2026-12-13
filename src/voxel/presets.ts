/** World presets: Wilderness (seeded), Subway Station, and Superflat. No Three.js. */

import { HEIGHT, SIZE, VoxelStore } from './store';
import { generate } from './worldgen';

export type WorldPresetId = 'terrain' | 'subway' | 'flat';

export interface WorldPresetInfo {
  id: WorldPresetId;
  label: string;
}

export const WORLD_PRESETS: readonly WorldPresetInfo[] = [
  { id: 'terrain', label: 'Wilderness (Seeded)' },
  { id: 'subway', label: 'Subway Station' },
  { id: 'flat', label: 'Superflat' },
] as const;

export function isWorldPresetId(v: unknown): v is WorldPresetId {
  return v === 'terrain' || v === 'subway' || v === 'flat';
}

// Block ids: 0 air, 1 grass, 2 dirt, 3 stone, 4 log, 5 leaves,
// 6 sand, 7 planks, 8 glass, 9 brick, 10 bedrock.
const AIR = 0;
const GRASS = 1;
const DIRT = 2;
const STONE = 3;
const LOG = 4;
const LEAVES = 5;
const SAND = 6;
const PLANKS = 7;
const GLASS = 8;
const BRICK = 9;
const BEDROCK = 10;

function fillBox(
  store: VoxelStore,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  id: number,
): void {
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(store.sx - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(store.sy - 1, Math.max(y0, y1));
  const minZ = Math.max(0, Math.min(z0, z1));
  const maxZ = Math.min(store.sz - 1, Math.max(z0, z1));
  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        store.set(x, y, z, id);
      }
    }
  }
}

function plantParkTree(store: VoxelStore, x: number, groundY: number, z: number): void {
  for (let dy = 3; dy <= 4; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        store.set(x + dx, groundY + dy, z + dz, LEAVES);
      }
    }
  }
  store.set(x, groundY + 5, z, LEAVES);
  for (let dy = 1; dy <= 4; dy++) {
    store.set(x, groundY + dy, z, LOG);
  }
}

/** Generate a classic Superflat creative world (grass at y=18). */
export function generateFlatWorld(): VoxelStore {
  const store = new VoxelStore(SIZE, HEIGHT, SIZE);
  fillBox(store, 0, 0, 0, SIZE - 1, 0, SIZE - 1, BEDROCK);
  fillBox(store, 0, 1, 0, SIZE - 1, 14, SIZE - 1, STONE);
  fillBox(store, 0, 15, 0, SIZE - 1, 17, SIZE - 1, DIRT);
  fillBox(store, 0, 18, 0, SIZE - 1, 18, SIZE - 1, GRASS);
  return store;
}

/**
 * Generate a detailed Subway Station world:
 * - Surface city park plaza & glass entrance pavilion (y=26)
 * - Central island platform (y=15, z=59..69, x=24..104) with safety strips,
 *   wooden benches, brick pillars, and glass skylight roof
 * - Dual sunken tracks (z=53..58 north, z=70..75 south) with ties, rails, and
 *   east/west arched underground tunnels
 * - Parked 3-car red-brick metro train on the north track you can board
 * - Wide central staircase connecting the platform to the surface plaza
 */
export function generateSubwayWorld(): VoxelStore {
  const store = new VoxelStore(SIZE, HEIGHT, SIZE);

  const SURFACE_Y = 26;
  const TRACK_Y = 13;
  const PLATFORM_Y = 15;
  const CEIL_Y = 24;

  // 1. Solid earth foundation up to surface plaza level (y=26).
  fillBox(store, 0, 0, 0, SIZE - 1, 0, SIZE - 1, BEDROCK);
  fillBox(store, 0, 1, 0, SIZE - 1, 22, SIZE - 1, STONE);
  fillBox(store, 0, 23, 0, SIZE - 1, 25, SIZE - 1, DIRT);
  fillBox(store, 0, SURFACE_Y, 0, SIZE - 1, SURFACE_Y, SIZE - 1, GRASS);

  // 2. Carve main underground station hall (x=24..104, z=52..76, y=14..24).
  fillBox(store, 24, TRACK_Y + 1, 52, 104, CEIL_Y, 76, AIR);

  // Station outer walls (brick wainscoting + stone upper wall).
  fillBox(store, 24, TRACK_Y + 1, 51, 104, 17, 51, BRICK);
  fillBox(store, 24, 18, 51, 104, CEIL_Y, 51, STONE);
  fillBox(store, 24, TRACK_Y + 1, 77, 104, 17, 77, BRICK);
  fillBox(store, 24, 18, 77, 104, CEIL_Y, 77, STONE);

  // End walls of the station hall (x=23 and x=105) with brick trim.
  fillBox(store, 23, TRACK_Y + 1, 51, 23, CEIL_Y, 77, BRICK);
  fillBox(store, 105, TRACK_Y + 1, 51, 105, CEIL_Y, 77, BRICK);

  // 3. Carve twin underground rail tunnels running full east-west length (x=1..126).
  // North tunnel: z=53..57, y=14..20; South tunnel: z=71..75, y=14..20.
  for (const [zMin, zMax] of [
    [53, 57],
    [71, 75],
  ] as const) {
    // Tunnel lining outside station hall
    fillBox(store, 1, TRACK_Y, zMin - 1, 23, 21, zMax + 1, STONE);
    fillBox(store, 105, TRACK_Y, zMin - 1, 126, 21, zMax + 1, STONE);
    // Carve tunnel interior (arched top: narrow at y=20)
    fillBox(store, 1, TRACK_Y + 1, zMin, 126, 19, zMax, AIR);
    fillBox(store, 1, 20, zMin + 1, 126, 20, zMax - 1, AIR);
    // Track ballast floor
    fillBox(store, 1, TRACK_Y, zMin, 126, TRACK_Y, zMax, DIRT);
    // Wooden railroad ties every 3 blocks
    for (let x = 2; x <= 125; x += 3) {
      fillBox(store, x, TRACK_Y, zMin + 1, x, TRACK_Y, zMax - 1, PLANKS);
    }
    // Dark metallic rails (bedrock texture) along both sides of the track
    fillBox(store, 1, TRACK_Y, zMin + 1, 126, TRACK_Y, zMin + 1, BEDROCK);
    fillBox(store, 1, TRACK_Y, zMax - 1, 126, TRACK_Y, zMax - 1, BEDROCK);
  }

  // 4. Central island platform (x=24..104, z=59..69, floor at y=15).
  fillBox(store, 24, TRACK_Y, 59, 104, PLATFORM_Y, 69, STONE);
  // Yellow tactile safety warning strips along both platform edges.
  fillBox(store, 24, PLATFORM_Y, 59, 104, PLATFORM_Y, 59, SAND);
  fillBox(store, 24, PLATFORM_Y, 69, 104, PLATFORM_Y, 69, SAND);
  // Subtle brick center walkway stripe.
  fillBox(store, 26, PLATFORM_Y, 64, 102, PLATFORM_Y, 64, BRICK);

  // Rhythmic structural pillars along the platform centerline (skipping central stair bay x=56..72).
  for (let x = 30; x <= 98; x += 8) {
    if (x >= 54 && x <= 74) continue;
    fillBox(store, x, PLATFORM_Y + 1, 64, x, CEIL_Y, 64, BRICK);
    // Capital flare at ceiling
    fillBox(store, x - 1, CEIL_Y, 64, x + 1, CEIL_Y, 64, STONE);
    fillBox(store, x, CEIL_Y, 63, x, CEIL_Y, 65, STONE);
  }

  // Waiting benches along the platform (planks seats with log armrests).
  for (const bx of [34, 46, 82, 94]) {
    fillBox(store, bx - 1, PLATFORM_Y + 1, 62, bx + 1, PLATFORM_Y + 1, 62, PLANKS);
    fillBox(store, bx - 1, PLATFORM_Y + 1, 66, bx + 1, PLATFORM_Y + 1, 66, PLANKS);
  }

  // 5. Vaulted ceiling & glass skylights above the station hall (y=25..26).
  fillBox(store, 24, 25, 51, 104, SURFACE_Y, 77, STONE);
  // Three wide glass skylights illuminating the platform with natural sky & day/night light.
  for (const [sx0, sx1] of [
    [28, 48],
    [54, 74],
    [80, 100],
  ] as const) {
    fillBox(store, sx0, 25, 57, sx1, SURFACE_Y, 71, GLASS);
  }
  // Stone ceiling cross-ribs every 8 blocks for visual rhythm.
  for (let x = 30; x <= 98; x += 8) {
    fillBox(store, x, CEIL_Y, 52, x, CEIL_Y, 76, STONE);
  }

  // 6. Parked 3-car subway train on the North Track (z=54..57, y=14..18).
  const cars: [number, number][] = [
    [32, 48],
    [51, 67],
    [70, 86],
  ];
  for (const [cx0, cx1] of cars) {
    // Undercarriage / wheels
    fillBox(store, cx0 + 2, 14, 54, cx0 + 4, 14, 57, BEDROCK);
    fillBox(store, cx1 - 4, 14, 54, cx1 - 2, 14, 57, BEDROCK);
    // Train floor (planks interior)
    fillBox(store, cx0, 15, 54, cx1, 15, 57, PLANKS);
    // Exterior walls: red brick lower body (y=16), panoramic glass windows (y=17), stone roof (y=18)
    fillBox(store, cx0, 16, 54, cx1, 16, 57, BRICK);
    fillBox(store, cx0, 17, 54, cx1, 17, 57, GLASS);
    fillBox(store, cx0, 18, 54, cx1, 18, 57, STONE);
    // Solid brick corner posts & end bulkheads
    for (const ex of [cx0, cx1]) {
      fillBox(store, ex, 16, 54, ex, 17, 57, BRICK);
    }
    // Hollow out train interior so the player can walk inside!
    fillBox(store, cx0 + 1, 16, 55, cx1 - 1, 17, 56, AIR);
    // Open two wide boarding doors facing the central platform (z=57)
    const d1 = cx0 + 4;
    const d2 = cx1 - 5;
    fillBox(store, d1, 16, 57, d1 + 1, 17, 57, AIR);
    fillBox(store, d2, 16, 57, d2 + 1, 17, 57, AIR);
  }
  // Couplers between cars
  fillBox(store, 49, 15, 55, 50, 15, 56, BEDROCK);
  fillBox(store, 68, 15, 55, 69, 15, 56, BEDROCK);

  // 7. Surface city plaza, glass entrance pavilion, and park trees (y=26+).
  // Build the plaza deck and pavilion BEFORE carving the staircase so the
  // stairwell and skylights are never sealed over at SURFACE_Y.
  fillBox(store, 22, SURFACE_Y, 48, 106, SURFACE_Y, 80, STONE);
  // Restore all three glass skylights on the plaza surface.
  for (const [sx0, sx1] of [
    [28, 48],
    [54, 74],
    [80, 100],
  ] as const) {
    fillBox(store, sx0, SURFACE_Y, 57, sx1, SURFACE_Y, 71, GLASS);
  }
  // Glass entrance pavilion enclosing the stairhead (x=67..83, z=60..68, y=27..31).
  fillBox(store, 67, SURFACE_Y + 1, 60, 83, SURFACE_Y + 4, 68, GLASS);
  fillBox(store, 68, SURFACE_Y + 1, 61, 82, SURFACE_Y + 4, 67, AIR);
  // Open front entrance doorway on the east side (x=83, z=62..66).
  fillBox(store, 83, SURFACE_Y + 1, 62, 83, SURFACE_Y + 3, 66, AIR);
  // Pavilion roof + corner log columns.
  fillBox(store, 67, SURFACE_Y + 5, 60, 83, SURFACE_Y + 5, 68, STONE);
  for (const px of [67, 83]) {
    for (const pz of [60, 68]) {
      fillBox(store, px, SURFACE_Y + 1, pz, px, SURFACE_Y + 5, pz, LOG);
    }
  }

  // 8. Wide central staircase rising from platform (x=68..78, z=62..66) up to surface plaza (y=26).
  // Carved AFTER the plaza/pavilion so the stairwell opens cleanly into the glass pavilion.
  const stairStartX = 68;
  const steps = SURFACE_Y - PLATFORM_Y; // 11 steps: y=16..26
  for (let i = 0; i < steps; i++) {
    const sx = stairStartX + i;
    const sy = PLATFORM_Y + 1 + i;
    // Carve generous headroom above the stairs through the ceiling/surface into the pavilion.
    fillBox(store, sx, sy + 1, 62, sx, SURFACE_Y + 4, 66, AIR);
    // Solid step + support beneath.
    fillBox(store, sx, PLATFORM_Y + 1, 62, sx, sy, 66, STONE);
    // Brick side balustrades along the staircase (capped at pavilion floor + 1).
    if (sy + 1 <= SURFACE_Y + 1) {
      store.set(sx, sy + 1, 61, BRICK);
      store.set(sx, sy + 1, 67, BRICK);
    }
  }
  // Clear landing at top of stairs inside the pavilion and through the east doorway.
  fillBox(store, stairStartX + steps, SURFACE_Y + 1, 62, 84, SURFACE_Y + 3, 66, AIR);

  // Park trees framing the surface plaza
  const treeCoords: [number, number][] = [
    [26, 44],
    [40, 44],
    [56, 44],
    [72, 44],
    [88, 44],
    [102, 44],
    [26, 84],
    [40, 84],
    [56, 84],
    [72, 84],
    [88, 84],
    [102, 84],
  ];
  for (const [tx, tz] of treeCoords) {
    plantParkTree(store, tx, SURFACE_Y, tz);
  }

  return store;
}

/** Generate a world for the given preset and seed. Deterministic. */
export function generateWorld(preset: WorldPresetId, seed: number): VoxelStore {
  switch (preset) {
    case 'subway':
      return generateSubwayWorld();
    case 'flat':
      return generateFlatWorld();
    case 'terrain':
    default:
      return generate(seed);
  }
}

/** Top solid block at (x,z), or 0 if empty. */
function groundHeight(store: VoxelStore, x: number, z: number): number {
  for (let y = HEIGHT - 1; y > 0; y--) {
    if (store.isSolid(x, y, z)) return y;
  }
  return 0;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Compute the ideal player spawn point for a preset world. */
export function getPresetSpawn(preset: WorldPresetId, store: VoxelStore): SpawnPoint {
  switch (preset) {
    case 'subway':
      // Stand on the central island platform (floor y=15) looking east-northeast
      // toward the parked red-brick metro train, skylights, and central staircase.
      return { x: 52.5, y: 16.5, z: 64.5, yaw: -Math.PI / 2 + 0.22 };
    case 'flat':
      return { x: 64.5, y: 19.5, z: 64.5, yaw: 0 };
    case 'terrain':
    default:
      return { x: 64.5, y: groundHeight(store, 64, 64) + 2.5, z: 64.5, yaw: 0 };
  }
}
