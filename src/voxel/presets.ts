/** World presets: Wilderness (seeded), Subway Station, and Superflat. No Three.js. */

import { HEIGHT, SIZE, VoxelStore } from './store';
import { generate } from './worldgen';

export type WorldPresetId = 'terrain' | 'subway' | 'harbor' | 'flat';

export interface WorldPresetInfo {
  id: WorldPresetId;
  label: string;
}

export const WORLD_PRESETS: readonly WorldPresetInfo[] = [
  { id: 'terrain', label: 'Wilderness (Seeded)' },
  { id: 'subway', label: 'Subway Station' },
  { id: 'harbor', label: 'Harbor & Lighthouse' },
  { id: 'flat', label: 'Superflat' },
] as const;

export function isWorldPresetId(v: unknown): v is WorldPresetId {
  return v === 'terrain' || v === 'subway' || v === 'harbor' || v === 'flat';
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
 * Generate a two-station Subway Line world:
 * - West Station (x=12..46) & East Station (x=82..116), each with a central
 *   island platform (y=15), tactile yellow safety strips, benches, skylights,
 *   and an unobstructed staircase rising to a surface glass pavilion & plaza
 * - Twin arched underground tunnels (x=47..81 + end buffers) with rails and ties
 *   connecting both stations for the moving 3D shuttle train (src/world/train.ts)
 */
export function generateSubwayWorld(): VoxelStore {
  const store = new VoxelStore(SIZE, HEIGHT, SIZE);

  const SURFACE_Y = 26;
  const TRACK_Y = 13;
  const PLATFORM_Y = 15;
  const CEIL_Y = 24;

  // 1. Solid earth foundation up to surface level (y=26).
  fillBox(store, 0, 0, 0, SIZE - 1, 0, SIZE - 1, BEDROCK);
  fillBox(store, 0, 1, 0, SIZE - 1, 22, SIZE - 1, STONE);
  fillBox(store, 0, 23, 0, SIZE - 1, 25, SIZE - 1, DIRT);
  fillBox(store, 0, SURFACE_Y, 0, SIZE - 1, SURFACE_Y, SIZE - 1, GRASS);

  // 2. Twin underground rail tunnels running full east-west length (x=1..126).
  // North track: z=53..58 (train runs here); South track: z=70..75.
  for (const [zMin, zMax] of [
    [53, 58],
    [70, 75],
  ] as const) {
    // Stone tunnel lining along the entire line
    fillBox(store, 1, TRACK_Y, zMin - 1, 126, 21, zMax + 1, STONE);
    // Carve arched tunnel interior (wide enough for the 4-block-wide train)
    fillBox(store, 1, TRACK_Y + 1, zMin, 126, 19, zMax, AIR);
    fillBox(store, 1, 20, zMin + 1, 126, 20, zMax - 1, AIR);
    // Track ballast floor
    fillBox(store, 1, TRACK_Y, zMin, 126, TRACK_Y, zMax, DIRT);
    // Wooden railroad ties every 3 blocks
    for (let x = 2; x <= 125; x += 3) {
      fillBox(store, x, TRACK_Y, zMin + 1, x, TRACK_Y, zMax - 1, PLANKS);
    }
    // Dark metallic rails along both sides of each track
    fillBox(store, 1, TRACK_Y, zMin + 1, 126, TRACK_Y, zMin + 1, BEDROCK);
    fillBox(store, 1, TRACK_Y, zMax - 1, 126, TRACK_Y, zMax - 1, BEDROCK);
  }

  // Helper to build one complete station hall + surface plaza + pavilion + staircase.
  const buildStation = (x0: number, x1: number, stairDir: 'west' | 'east'): void => {
    // Carve station hall (y=14..24, z=52..76)
    fillBox(store, x0, TRACK_Y + 1, 52, x1, CEIL_Y, 76, AIR);

    // Outer station walls: brick wainscoting + stone upper wall
    fillBox(store, x0, TRACK_Y + 1, 51, x1, 17, 51, BRICK);
    fillBox(store, x0, 18, 51, x1, CEIL_Y, 51, STONE);
    fillBox(store, x0, TRACK_Y + 1, 77, x1, 17, 77, BRICK);
    fillBox(store, x0, 18, 77, x1, CEIL_Y, 77, STONE);

    // End bulkheads framing the twin tunnel portals (brick trim around portals)
    for (const ex of [x0 - 1, x1 + 1]) {
      fillBox(store, ex, TRACK_Y + 1, 59, ex, CEIL_Y, 69, BRICK);
      fillBox(store, ex, 21, 51, ex, CEIL_Y, 77, BRICK);
    }

    // Central island platform (z=59..69, floor y=15)
    fillBox(store, x0, TRACK_Y, 59, x1, PLATFORM_Y, 69, STONE);
    fillBox(store, x0, PLATFORM_Y, 59, x1, PLATFORM_Y, 59, SAND);
    fillBox(store, x0, PLATFORM_Y, 69, x1, PLATFORM_Y, 69, SAND);
    fillBox(store, x0 + 2, PLATFORM_Y, 64, x1 - 2, PLATFORM_Y, 64, BRICK);

    // Waiting benches on the open half of the platform
    const benchXs = stairDir === 'west' ? [34, 41] : [87, 94];
    for (const bx of benchXs) {
      fillBox(store, bx - 1, PLATFORM_Y + 1, 66, bx + 1, PLATFORM_Y + 1, 66, PLANKS);
    }

    // Vaulted ceiling + glass skylight (y=25..26)
    fillBox(store, x0, 25, 51, x1, SURFACE_Y, 77, STONE);
    // Surface plaza deck around the station
    fillBox(store, x0 - 6, SURFACE_Y, 48, x1 + 6, SURFACE_Y, 80, STONE);
    // Large glass skylight over the platform
    fillBox(store, x0 + 4, 25, 57, x1 - 4, SURFACE_Y, 71, GLASS);
    // Ceiling cross-ribs
    for (let x = x0 + 4; x <= x1 - 4; x += 8) {
      fillBox(store, x, CEIL_Y, 52, x, CEIL_Y, 76, STONE);
    }

    // Surface glass entrance pavilion + unobstructed staircase down to platform
    const steps = SURFACE_Y - PLATFORM_Y; // 11 steps (y=16..26)
    if (stairDir === 'west') {
      // Pavilion encloses x=7..23, z=60..68; east doorway at x=7 (west side open to plaza)
      fillBox(store, 7, SURFACE_Y + 1, 60, 23, SURFACE_Y + 4, 68, GLASS);
      fillBox(store, 8, SURFACE_Y + 1, 61, 22, SURFACE_Y + 4, 67, AIR);
      fillBox(store, 7, SURFACE_Y + 1, 62, 7, SURFACE_Y + 3, 66, AIR);
      fillBox(store, 7, SURFACE_Y + 5, 60, 23, SURFACE_Y + 5, 68, STONE);
      for (const px of [7, 23]) {
        for (const pz of [60, 68]) {
          fillBox(store, px, SURFACE_Y + 1, pz, px, SURFACE_Y + 5, pz, LOG);
        }
      }
      // Stairs rise westward: x=22 (y=16) -> x=12 (y=26)
      for (let i = 0; i < steps; i++) {
        const sx = 22 - i;
        const sy = PLATFORM_Y + 1 + i;
        fillBox(store, sx, sy + 1, 62, sx, SURFACE_Y + 4, 66, AIR);
        fillBox(store, sx, PLATFORM_Y + 1, 62, sx, sy, 66, STONE);
        if (sy + 1 <= SURFACE_Y + 1) {
          store.set(sx, sy + 1, 61, BRICK);
          store.set(sx, sy + 1, 67, BRICK);
        }
      }
      fillBox(store, 6, SURFACE_Y + 1, 62, 11, SURFACE_Y + 3, 66, AIR);
    } else {
      // Pavilion encloses x=105..121, z=60..68; east doorway at x=121
      fillBox(store, 105, SURFACE_Y + 1, 60, 121, SURFACE_Y + 4, 68, GLASS);
      fillBox(store, 106, SURFACE_Y + 1, 61, 120, SURFACE_Y + 4, 67, AIR);
      fillBox(store, 121, SURFACE_Y + 1, 62, 121, SURFACE_Y + 3, 66, AIR);
      fillBox(store, 105, SURFACE_Y + 5, 60, 121, SURFACE_Y + 5, 68, STONE);
      for (const px of [105, 121]) {
        for (const pz of [60, 68]) {
          fillBox(store, px, SURFACE_Y + 1, pz, px, SURFACE_Y + 5, pz, LOG);
        }
      }
      // Stairs rise eastward: x=106 (y=16) -> x=116 (y=26)
      for (let i = 0; i < steps; i++) {
        const sx = 106 + i;
        const sy = PLATFORM_Y + 1 + i;
        fillBox(store, sx, sy + 1, 62, sx, SURFACE_Y + 4, 66, AIR);
        fillBox(store, sx, PLATFORM_Y + 1, 62, sx, sy, 66, STONE);
        if (sy + 1 <= SURFACE_Y + 1) {
          store.set(sx, sy + 1, 61, BRICK);
          store.set(sx, sy + 1, 67, BRICK);
        }
      }
      fillBox(store, 117, SURFACE_Y + 1, 62, 122, SURFACE_Y + 3, 66, AIR);
    }
  };

  // Build West Station (Central Park) and East Station (East Terminal).
  buildStation(12, 46, 'west');
  buildStation(82, 116, 'east');

  // Surface stone boulevard connecting West and East station plazas above the tunnel.
  fillBox(store, 52, SURFACE_Y, 62, 76, SURFACE_Y, 66, STONE);

  // Park trees lining both plazas and the surface boulevard.
  const treeCoords: [number, number][] = [
    [16, 44],
    [30, 44],
    [44, 44],
    [60, 56],
    [68, 56],
    [84, 44],
    [98, 44],
    [112, 44],
    [16, 84],
    [30, 84],
    [44, 84],
    [60, 72],
    [68, 72],
    [84, 84],
    [98, 84],
    [112, 84],
  ];
  for (const [tx, tz] of treeCoords) {
    plantParkTree(store, tx, SURFACE_Y, tz);
  }

  return store;
}

/**
 * Generate a Harbor & Lighthouse coastal island world:
 * - Sandy seabed (y=11) beneath the translucent ocean plane (y=14.6 in harbor.ts)
 * - Central coastal island with sandy beaches, grassy headland, and coastal trees
 * - Towering striped brick & stone lighthouse (y=20..44) with walkable interior
 *   spiral staircase, 360-degree glass lantern room, and observation balcony
 * - Lighthouse keeper's cottage, stone quay, wooden T-pier on pilings, boathouse,
 *   and stone breakwater sheltering the harbor basin
 */
export function generateHarborWorld(): VoxelStore {
  const store = new VoxelStore(SIZE, HEIGHT, SIZE);

  const SEABED_Y = 11;
  const PIER_Y = 16;

  // 1. Bedrock + stone + sandy seabed across the whole ocean floor.
  fillBox(store, 0, 0, 0, SIZE - 1, 0, SIZE - 1, BEDROCK);
  fillBox(store, 0, 1, 0, SIZE - 1, SEABED_Y - 2, SIZE - 1, STONE);
  fillBox(store, 0, SEABED_Y - 1, 0, SIZE - 1, SEABED_Y, SIZE - 1, SAND);

  // 2. Sculpt the central coastal island (centered near x=55, z=64).
  const heights = new Int16Array(SIZE * SIZE);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (x - 55) / 1.15;
      const dz = (z - 64) / 0.96;
      const coastWarp = Math.sin(x * 0.14) * 2.0 + Math.cos(z * 0.15) * 2.0;
      const dist = Math.hypot(dx, dz) + coastWarp;
      let h = SEABED_Y;
      if (dist < 28) {
        const t = Math.max(0, 1 - dist / 28);
        // Gentle rise from seabed up to sandy beach (y=15..16) and grassy hills (y=17..20)
        const westBoost = x < 54 ? Math.max(0, 1 - Math.hypot(x - 44, z - 64) / 16) * 3.5 : 0;
        h = Math.round(SEABED_Y + t * 7.5 + westBoost);
      }
      // Flatten the western lighthouse headland plateau around (44, 64) at y=20.
      if (Math.hypot(x - 44, z - 64) <= 6.5) {
        h = 20;
      }
      heights[x + z * SIZE] = h;
      if (h > SEABED_Y) {
        for (let y = SEABED_Y + 1; y <= h; y++) {
          let id: number;
          if (h <= 16) {
            id = SAND; // coastal beach
          } else if (y === h) {
            id = GRASS;
          } else if (y >= h - 2) {
            id = DIRT;
          } else {
            id = STONE;
          }
          store.set(x, y, z, id);
        }
      }
    }
  }

  // 3. Towering striped Brick & Stone Lighthouse at (cx=44, cz=64), y=20..44.
  const LX = 44;
  const LZ = 64;
  const LH_BASE = 20;
  // Stone plinth foundation
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dz * dz <= 17) {
        fillBox(store, LX + dx, LH_BASE - 2, LZ + dz, LX + dx, LH_BASE, LZ + dz, STONE);
      }
    }
  }
  // Hollow striped shaft (y=21..37)
  for (let y = LH_BASE + 1; y <= 37; y++) {
    const stripe = Math.floor((y - (LH_BASE + 1)) / 3) % 2 === 0 ? BRICK : STONE;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const r2 = dx * dx + dz * dz;
        if (r2 <= 13 && r2 >= 5) {
          store.set(LX + dx, y, LZ + dz, stripe);
        } else if (r2 < 5) {
          store.set(LX + dx, y, LZ + dz, AIR);
        }
      }
    }
    // Central log column + spiral wooden stairs climbing around it
    store.set(LX, y, LZ, LOG);
    const stairOffsets: [number, number][] = [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ];
    const [sx, sz] = stairOffsets[(y - (LH_BASE + 1)) % stairOffsets.length];
    store.set(LX + sx, y, LZ + sz, PLANKS);
    // Small coastal lookout windows on alternating bands
    if (y === 25 || y === 31) {
      store.set(LX + 3, y, LZ, GLASS);
      store.set(LX - 3, y, LZ, GLASS);
      store.set(LX, y, LZ + 3, GLASS);
      store.set(LX, y, LZ - 3, GLASS);
    }
  }
  // Open east doorway at ground level (facing the cottage & harbor pier)
  fillBox(store, LX + 2, LH_BASE + 1, LZ, LX + 4, LH_BASE + 3, LZ, AIR);

  // Observation gallery deck at y=38 with corner parapet posts
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const r2 = dx * dx + dz * dz;
      if (r2 <= 18) {
        store.set(LX + dx, 38, LZ + dz, STONE);
        if (r2 >= 13 && (dx === 0 || dz === 0 || Math.abs(dx) === Math.abs(dz))) {
          store.set(LX + dx, 39, LZ + dz, LOG);
        }
      }
    }
  }
  // Hatch opening from spiral stairs up onto the lantern floor & observation balcony:
  // Clear y=38 above the top 3 steps (y=35 at [0,-1], y=36 at [1,-1], y=37 at [1,0])
  // so the player never bumps their head climbing into the lantern room.
  store.set(LX, 38, LZ - 1, AIR);
  store.set(LX + 1, 38, LZ - 1, AIR);
  store.set(LX + 1, 38, LZ, AIR);

  // 360-degree glass lantern room (y=39..41) with glowing beacon core
  for (let y = 39; y <= 41; y++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const r2 = dx * dx + dz * dz;
        if (r2 <= 8 && r2 >= 4) {
          store.set(LX + dx, y, LZ + dz, GLASS);
        } else if (r2 < 4) {
          store.set(LX + dx, y, LZ + dz, AIR);
        }
      }
    }
  }
  // Wide open doorway out onto the observation balcony on the east side
  fillBox(store, LX + 2, 39, LZ, LX + 2, 41, LZ + 1, AIR);
  // Warm beacon lamp core
  fillBox(store, LX, 39, LZ, LX, 41, LZ, SAND);

  // Conical red-brick lighthouse cap (y=42..44)
  for (let dz = -3; dz <= 3; dz++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx * dx + dz * dz <= 10) store.set(LX + dx, 42, LZ + dz, BRICK);
    }
  }
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dz * dz <= 4) store.set(LX + dx, 43, LZ + dz, BRICK);
    }
  }
  store.set(LX, 44, LZ, LOG);

  // 4. Lighthouse Keeper's Cottage (x=53..61, z=54..60, floor y=18).
  const COTTAGE_Y = 18;
  fillBox(store, 53, SEABED_Y + 1, 54, 61, COTTAGE_Y, 60, STONE);
  fillBox(store, 53, COTTAGE_Y + 1, 54, 61, COTTAGE_Y + 3, 60, PLANKS);
  fillBox(store, 54, COTTAGE_Y + 1, 55, 60, COTTAGE_Y + 3, 59, AIR);
  // Corner logs, windows, doorway, and pitched brick roof
  for (const cx of [53, 61]) {
    for (const cz of [54, 60]) {
      fillBox(store, cx, COTTAGE_Y + 1, cz, cx, COTTAGE_Y + 3, cz, LOG);
    }
  }
  fillBox(store, 55, COTTAGE_Y + 2, 60, 56, COTTAGE_Y + 2, 60, GLASS);
  fillBox(store, 59, COTTAGE_Y + 2, 60, 59, COTTAGE_Y + 2, 60, GLASS);
  fillBox(store, 55, COTTAGE_Y + 2, 54, 59, COTTAGE_Y + 2, 54, GLASS);
  fillBox(store, 57, COTTAGE_Y + 1, 60, 57, COTTAGE_Y + 2, 60, AIR); // open door
  fillBox(store, 52, COTTAGE_Y + 4, 53, 62, COTTAGE_Y + 4, 61, BRICK);
  fillBox(store, 53, COTTAGE_Y + 5, 54, 61, COTTAGE_Y + 5, 60, BRICK);
  fillBox(store, 54, COTTAGE_Y + 6, 56, 60, COTTAGE_Y + 6, 58, BRICK);

  // 5. Stone Harbor Quay + Wooden Pier & T-Dock (deck y=16).
  fillBox(store, 68, SEABED_Y + 1, 56, 76, PIER_Y, 74, STONE);
  fillBox(store, 68, PIER_Y + 1, 56, 76, PIER_Y + 6, 74, AIR);
  // Stone steps connecting quay up to the island interior (x=66..67)
  fillBox(store, 66, PIER_Y, 62, 67, PIER_Y + 1, 66, STONE);

  // Main wooden boardwalk pier extending east into the bay (x=77..100, z=62..66)
  fillBox(store, 77, PIER_Y, 62, 100, PIER_Y, 66, PLANKS);
  // Low water-level boarding landings (y=15, top=16.0) on both sides of the pier
  // so swimmers can hop naturally out of the water and step up onto the main pier.
  fillBox(store, 83, PIER_Y - 1, 61, 86, PIER_Y - 1, 61, PLANKS);
  fillBox(store, 83, PIER_Y - 1, 67, 86, PIER_Y - 1, 67, PLANKS);
  // T-shaped finger pier at the end (x=96..100, z=54..74)
  fillBox(store, 96, PIER_Y, 54, 100, PIER_Y, 74, PLANKS);
  // Support pilings down to seabed + mooring bollards along the pier
  for (let px = 78; px <= 100; px += 4) {
    fillBox(store, px, SEABED_Y, 62, px, PIER_Y, 62, LOG);
    fillBox(store, px, SEABED_Y, 66, px, PIER_Y, 66, LOG);
    if (px % 8 === 2) {
      store.set(px, PIER_Y + 1, 62, LOG);
      store.set(px, PIER_Y + 1, 66, LOG);
    }
  }
  for (const pz of [54, 58, 70, 74]) {
    fillBox(store, 96, SEABED_Y, pz, 96, PIER_Y, pz, LOG);
    fillBox(store, 100, SEABED_Y, pz, 100, PIER_Y, pz, LOG);
  }
  store.set(100, PIER_Y + 1, 54, LOG);
  store.set(100, PIER_Y + 1, 74, LOG);

  // 6. Harbor Boathouse on the south quay (x=64..73, z=72..78).
  fillBox(store, 64, SEABED_Y + 1, 72, 73, PIER_Y, 78, STONE);
  fillBox(store, 64, PIER_Y + 1, 72, 73, PIER_Y + 1, 78, BRICK);
  fillBox(store, 64, PIER_Y + 2, 72, 73, PIER_Y + 3, 78, PLANKS);
  fillBox(store, 65, PIER_Y + 1, 73, 72, PIER_Y + 3, 77, AIR);
  fillBox(store, 67, PIER_Y + 1, 72, 70, PIER_Y + 3, 72, AIR); // wide dockside doors
  fillBox(store, 66, PIER_Y + 2, 78, 71, PIER_Y + 2, 78, GLASS);
  fillBox(store, 63, PIER_Y + 4, 71, 74, PIER_Y + 4, 79, STONE);

  // 7. Stone Breakwater sheltering the south harbor basin (z=82..84, x=70..102).
  fillBox(store, 70, SEABED_Y, 82, 102, PIER_Y + 1, 84, STONE);
  // Mini harbor entrance beacon at the tip of the breakwater
  fillBox(store, 101, PIER_Y + 2, 83, 102, PIER_Y + 3, 83, BRICK);
  store.set(102, PIER_Y + 4, 83, GLASS);
  store.set(102, PIER_Y + 5, 83, BRICK);

  // 8. Coastal trees on the grassy hillsides (kept clear of buildings & lighthouse).
  const coastalTrees: [number, number][] = [
    [34, 52],
    [40, 48],
    [52, 46],
    [62, 48],
    [35, 76],
    [44, 79],
    [54, 75],
    [48, 50],
  ];
  for (const [tx, tz] of coastalTrees) {
    const gh = heights[tx + tz * SIZE];
    if (gh >= 17 && store.get(tx, gh, tz) === GRASS) {
      plantParkTree(store, tx, gh, tz);
    }
  }

  return store;
}

/** Generate a world for the given preset and seed. Deterministic. */
export function generateWorld(preset: WorldPresetId, seed: number): VoxelStore {
  switch (preset) {
    case 'subway':
      return generateSubwayWorld();
    case 'harbor':
      return generateHarborWorld();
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
      // Stand on West Station's central platform (floor y=15) looking east-northeast
      // toward the boarding shuttle train on the north track and the eastbound tunnel.
      return { x: 27.5, y: 16.5, z: 64.5, yaw: -Math.PI / 2 + 0.32 };
    case 'harbor':
      // Stand on the wooden harbor pier looking west toward the sandy beach,
      // keeper's cottage, boathouse, and the towering striped lighthouse.
      return { x: 88.5, y: 17.5, z: 64.5, yaw: Math.PI / 2 - 0.08 };
    case 'flat':
      return { x: 64.5, y: 19.5, z: 64.5, yaw: 0 };
    case 'terrain':
    default:
      return { x: 64.5, y: groundHeight(store, 64, 64) + 2.5, z: 64.5, yaw: 0 };
  }
}
