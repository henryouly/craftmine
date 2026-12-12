import { describe, expect, it } from 'vitest';
import {
  buildHeldBlockGeometry,
  buildPixelExtrudeGeometry,
  createWalkBobState,
  makeFallbackPickaxePixels,
  sampleCameraBob,
  sampleHandBob,
  sampleSwingArc,
  stepWalkBob,
} from '../src/player/viewmodel';

describe('viewmodel walk bobbing & swing', () => {
  it('ramps amplitude and advances phase while walking on ground, then damps when stopped or flying', () => {
    const s = createWalkBobState();
    expect(sampleCameraBob(s)).toEqual({ x: 0, y: 0, roll: 0 });

    for (let i = 0; i < 20; i++) stepWalkBob(s, 5, true, false, 0.05);
    expect(s.phase).toBeGreaterThan(5);
    expect(s.amplitude).toBeGreaterThan(0.9);

    const cam = sampleCameraBob(s);
    expect(Math.abs(cam.x) + Math.abs(cam.y)).toBeGreaterThan(0);

    // Flying or stopping smoothly damps amplitude to 0
    for (let i = 0; i < 40; i++) stepWalkBob(s, 5, false, true, 0.05);
    expect(s.amplitude).toBeLessThan(0.01);
  });

  it('produces gentle idle breathing and stronger walking sway for hands', () => {
    const idle = createWalkBobState();
    stepWalkBob(idle, 0, true, false, 0.4);
    const idleBob = sampleHandBob(idle);
    expect(idleBob.x).toBe(0);
    expect(Math.abs(idleBob.y)).toBeGreaterThan(0);
    expect(Math.abs(idleBob.y)).toBeLessThan(0.01);

    const walk = createWalkBobState();
    for (let i = 0; i < 15; i++) stepWalkBob(walk, 5, true, false, 0.05);
    const walkBob = sampleHandBob(walk);
    expect(Math.hypot(walkBob.x, walkBob.y)).toBeGreaterThan(0.01);
  });

  it('evaluates swing arc to zero at boundaries and non-zero mid-swing', () => {
    expect(sampleSwingArc(0)).toEqual({ x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0 });
    expect(sampleSwingArc(1)).toEqual({ x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0 });
    const mid = sampleSwingArc(0.45);
    expect(mid.rotX).toBeLessThan(-0.5);
    expect(mid.z).toBeLessThan(-0.1);
  });
});

describe('viewmodel 3D geometry builders', () => {
  it('builds a 6-face textured cube for held blocks', () => {
    const g = buildHeldBlockGeometry(1);
    expect(g.index?.count).toBe(36);
    expect(g.getAttribute('position').count).toBe(24);
    expect(g.getAttribute('uv').count).toBe(24);
    g.dispose();
  });

  it('extrudes opaque pixels and culls shared internal edges', () => {
    // 2x1 opaque pixels -> 2 front + 2 back + 6 outer rim faces = 10 quads = 60 indices
    const twoAdj = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
    ]);
    const g = buildPixelExtrudeGeometry(twoAdj, 2, 1);
    expect(g.index?.count).toBe(60);
    g.dispose();

    const pickaxe = buildPixelExtrudeGeometry(makeFallbackPickaxePixels(), 16, 16);
    expect(pickaxe.index?.count).toBeGreaterThan(200);
    pickaxe.dispose();
  });
});
