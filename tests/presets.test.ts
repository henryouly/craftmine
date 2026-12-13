import { describe, expect, it } from 'vitest';
import {
  WORLD_PRESETS,
  generateFlatWorld,
  generateSubwayWorld,
  generateWorld,
  getPresetSpawn,
} from '../src/voxel/presets';
import { parseSave } from '../src/save/storage';

describe('world presets', () => {
  it('exposes terrain, subway, and flat presets', () => {
    expect(WORLD_PRESETS.map((p) => p.id)).toEqual(['terrain', 'subway', 'flat']);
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

  it('builds Subway Station with platform, rails, walkable metro train, skylights, and safe spawn', () => {
    const s = generateSubwayWorld();
    const sp = getPresetSpawn('subway', s);
    const sx = Math.floor(sp.x);
    const sy = Math.floor(sp.y);
    const sz = Math.floor(sp.z);

    // Spawn stands above solid platform (y=15) with open headroom
    expect(s.isSolid(sx, 15, sz)).toBe(true);
    expect(s.get(sx, sy, sz)).toBe(0);
    expect(s.get(sx, sy + 1, sz)).toBe(0);

    // Tactile yellow sand safety strips along both platform edges
    expect(s.get(52, 15, 59)).toBe(6); // sand
    expect(s.get(52, 15, 69)).toBe(6); // sand

    // Dark rails on both north and south tracks
    expect(s.get(40, 13, 54)).toBe(10); // bedrock rail
    expect(s.get(40, 13, 72)).toBe(10); // bedrock rail

    // Parked metro train car on north track: brick body, glass windows, hollow walkable interior, open door
    expect(s.get(52, 16, 54)).toBe(9); // brick hull
    expect(s.get(52, 17, 54)).toBe(8); // glass window
    expect(s.get(55, 16, 55)).toBe(0); // hollow interior
    expect(s.get(55, 16, 57)).toBe(0); // open boarding door facing platform

    // Glass skylight above platform
    expect(s.get(38, 26, 64)).toBe(8); // glass

    // Unobstructed walkable passage from platform (x=67, y=15) up every stair (x=68..78)
    // through the glass pavilion (x=79..83) and out onto the surface plaza (x=84, y=26).
    for (let x = 67; x <= 84; x++) {
      const floorY = x <= 67 ? 15 : x <= 78 ? 15 + (x - 67) : 26;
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
});
