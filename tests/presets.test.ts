import { describe, expect, it } from 'vitest';
import {
  WORLD_PRESETS,
  generateFlatWorld,
  generateHarborWorld,
  generateSubwayWorld,
  generateWorld,
  getPresetSpawn,
} from '../src/voxel/presets';
import { parseSave } from '../src/save/storage';
import {
  BOAT_ORBIT_CX,
  BOAT_ORBIT_CZ,
  BOAT_ORBIT_RADIUS,
  boatDeckY,
  buildBoatGeometry,
  createBoatState,
  isOnBoat,
  stepBoat,
} from '../src/world/harbor';

describe('world presets', () => {
  it('exposes terrain, subway, harbor, and flat presets', () => {
    expect(WORLD_PRESETS.map((p) => p.id)).toEqual(['terrain', 'subway', 'harbor', 'flat']);
  });

  it('builds a valid Superflat world with grass at y=18 and open sky above', () => {
    const s = generateFlatWorld();
    expect(s.get(64, 0, 64)).toBe(10); // bedrock
    expect(s.get(64, 10, 64)).toBe(3); // stone
    expect(s.get(64, 16, 64)).toBe(2); // dirt
    expect(s.get(64, 18, 64)).toBe(1); // grass
    expect(s.get(64, 19, 64)).toBe(0); // air
    const sp = getPresetSpawn('flat', s);
    expect(sp.y).toBeGreaterThan(18);
  });

  it('builds two connected Subway Stations with clear tunnel, skylights, safe spawn, and open staircases', () => {
    const s = generateSubwayWorld();
    const sp = getPresetSpawn('subway', s);
    const sx = Math.floor(sp.x);
    const sy = Math.floor(sp.y);
    const sz = Math.floor(sp.z);

    // Spawn stands above solid West Station platform (y=15) with open headroom
    expect(s.isSolid(sx, 15, sz)).toBe(true);
    expect(s.get(sx, sy, sz)).toBe(0);
    expect(s.get(sx, sy + 1, sz)).toBe(0);

    // Tactile yellow sand safety strips at both West Station (x=30) and East Station (x=98)
    for (const px of [30, 98]) {
      expect(s.get(px, 15, 59)).toBe(6); // sand
      expect(s.get(px, 15, 69)).toBe(6); // sand
    }

    // Dark rails on both north and south tracks across the tunnel
    expect(s.get(64, 13, 54)).toBe(10); // bedrock rail
    expect(s.get(64, 13, 71)).toBe(10); // bedrock rail

    // North track tunnel (z=54..57, y=14..19) is completely clear for the moving train between both stations
    for (let x = 14; x <= 114; x += 5) {
      for (let z = 54; z <= 57; z++) {
        for (let y = 14; y <= 19; y++) {
          expect(s.get(x, y, z)).toBe(0);
        }
      }
    }

    // Glass skylights above both stations
    expect(s.get(30, 26, 64)).toBe(8);
    expect(s.get(98, 26, 64)).toBe(8);

    // Unobstructed staircase passage at West Station (x=23 -> x=6) and East Station (x=105 -> x=122)
    for (let x = 23; x >= 6; x--) {
      const floorY = x >= 23 ? 15 : x >= 12 ? 15 + (23 - x) : 26;
      for (let z = 62; z <= 66; z++) {
        expect(s.isSolid(x, floorY, z)).toBe(true);
        expect(s.get(x, floorY + 1, z)).toBe(0);
        expect(s.get(x, floorY + 2, z)).toBe(0);
        expect(s.get(x, floorY + 3, z)).toBe(0);
      }
    }
    for (let x = 105; x <= 122; x++) {
      const floorY = x <= 105 ? 15 : x <= 116 ? 15 + (x - 105) : 26;
      for (let z = 62; z <= 66; z++) {
        expect(s.isSolid(x, floorY, z)).toBe(true);
        expect(s.get(x, floorY + 1, z)).toBe(0);
        expect(s.get(x, floorY + 2, z)).toBe(0);
        expect(s.get(x, floorY + 3, z)).toBe(0);
      }
    }
  });

  it('round-trips valid preset in parseSave and rejects unknown presets', () => {
    const ok = parseSave(JSON.stringify({ seed: 1337, diff: {}, preset: 'subway', time: 0.25 }));
    expect(ok).toEqual({ seed: 1337, diff: {}, preset: 'subway', time: 0.25 });

    const bad = parseSave(JSON.stringify({ seed: 1337, diff: {}, preset: 'mars' }));
    expect(bad).toBeNull();

    // generateWorld dispatches deterministically
    const a = generateWorld('subway', 1);
    const b = generateWorld('subway', 999);
    expect(a.get(52, 15, 59)).toBe(b.get(52, 15, 59));
  });

  it('builds Harbor & Lighthouse with pier spawn, striped lighthouse, lantern room, and cruising sailboat', () => {
    const s = generateHarborWorld();
    const sp = getPresetSpawn('harbor', s);
    const sx = Math.floor(sp.x);
    const sy = Math.floor(sp.y);
    const sz = Math.floor(sp.z);

    // Spawn stands safely on the wooden harbor pier (y=16 planks) with open sky above
    expect(s.get(sx, 16, sz)).toBe(7); // planks
    expect(s.get(sx, sy, sz)).toBe(0);
    expect(s.get(sx, sy + 1, sz)).toBe(0);

    // Striped lighthouse shaft at (44, y, 64): brick band at y=22, stone band at y=25, glass lantern at y=40
    expect(s.get(44, 22, 61)).toBe(9); // brick stripe
    expect(s.get(44, 25, 61)).toBe(8); // glass lookout window on stone band
    expect(s.get(44, 40, 62)).toBe(8); // glass lantern room
    expect(s.get(44, 40, 64)).toBe(6); // warm sand beacon core
    expect(s.get(44, 42, 64)).toBe(9); // brick roof cap

    // Every spiral stair step (y=21..37) must have >=2 blocks of open air headroom,
    // and the top step (45, 37, 64) must lead unobstructed out onto the observation balcony (46..47, 38, 64).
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
    for (let y = 21; y <= 37; y++) {
      const [dx, dz] = stairOffsets[(y - 21) % stairOffsets.length];
      expect(s.get(44 + dx, y, 64 + dz)).toBe(7); // planks step
      expect(s.get(44 + dx, y + 1, 64 + dz)).toBe(0);
      expect(s.get(44 + dx, y + 2, 64 + dz)).toBe(0);
    }
    // Balcony doorway & observation gallery floor
    for (const bx of [46, 47]) {
      expect(s.isSolid(bx, 38, 64)).toBe(true);
      expect(s.get(bx, 39, 64)).toBe(0);
      expect(s.get(bx, 40, 64)).toBe(0);
    }

    // Low water-level boarding landings along both sides of the pier (y=15 planks)
    expect(s.get(84, 15, 61)).toBe(7);
    expect(s.get(84, 15, 67)).toBe(7);

    // Sailboat orbits cleanly at BOAT_ORBIT_RADIUS, returns motion delta, supports standing on deck, and builds valid 3D mesh
    const boat = createBoatState();
    const delta = stepBoat(boat, 2.5);
    const r = Math.hypot(boat.x - BOAT_ORBIT_CX, boat.z - BOAT_ORBIT_CZ);
    expect(r).toBeCloseTo(BOAT_ORBIT_RADIUS, 2);
    expect(Math.hypot(delta.dx, delta.dz)).toBeGreaterThan(0);
    expect(isOnBoat(boat.x, boatDeckY(boat), boat.z, boat)).toBe(true);
    expect(isOnBoat(boat.x + 10, boatDeckY(boat), boat.z, boat)).toBe(false);
    const g = buildBoatGeometry();
    expect(g.index?.count).toBeGreaterThan(200);
    g.dispose();
  });
});
