import { describe, expect, it } from 'vitest';
import {
  DWELL_SECONDS,
  STATION_A_X,
  STATION_B_X,
  TRAIN_FLOOR_Y,
  TRAIN_Z_CENTER,
  TRAVEL_SECONDS,
  buildTrainGeometry,
  createTrainState,
  isAtTrainDoorway,
  isInsideTrain,
  resolveTrainCollision,
  stepTrain,
} from '../src/world/train';

describe('moving subway shuttle train', () => {
  it('completes a full round trip between Station A and Station B without overshooting', () => {
    const s = createTrainState();
    expect(s.phase).toBe('dwell_a');
    expect(s.x).toBe(STATION_A_X);

    // Stay parked during dwell at Station A
    stepTrain(s, DWELL_SECONDS - 0.5);
    expect(s.phase).toBe('dwell_a');
    expect(s.x).toBe(STATION_A_X);

    // Depart toward Station B
    stepTrain(s, 0.5 + TRAVEL_SECONDS / 2);
    expect(s.phase).toBe('to_b');
    expect(s.x).toBeCloseTo((STATION_A_X + STATION_B_X) / 2, 1);
    expect(s.vx).toBeGreaterThan(0);

    // Arrive and dwell at Station B
    stepTrain(s, TRAVEL_SECONDS / 2);
    expect(s.phase).toBe('dwell_b');
    expect(s.x).toBe(STATION_B_X);

    // Depart back toward Station A and complete the loop
    stepTrain(s, DWELL_SECONDS + TRAVEL_SECONDS / 2);
    expect(s.phase).toBe('to_a');
    expect(s.vx).toBeLessThan(0);

    stepTrain(s, TRAVEL_SECONDS / 2);
    expect(s.phase).toBe('dwell_a');
    expect(s.x).toBe(STATION_A_X);
  });

  it('detects when a player is inside the walkable train car vs on the platform', () => {
    expect(isInsideTrain(STATION_A_X, TRAIN_FLOOR_Y, TRAIN_Z_CENTER, STATION_A_X)).toBe(true);
    expect(isInsideTrain(STATION_A_X + 5, TRAIN_FLOOR_Y, TRAIN_Z_CENTER + 0.5, STATION_A_X)).toBe(true);
    // Standing on the central island platform (z=64) is outside the train
    expect(isInsideTrain(STATION_A_X, TRAIN_FLOOR_Y, 64.5, STATION_A_X)).toBe(false);
    // Far away at East Station while train is at West Station
    expect(isInsideTrain(STATION_B_X, TRAIN_FLOOR_Y, TRAIN_Z_CENTER, STATION_A_X)).toBe(false);
  });

  it('prevents clipping through car walls, end bulkheads, and closed doors while allowing doorway boarding at stations', () => {
    const s = createTrainState(); // dwell_a at STATION_A_X (29)
    expect(isAtTrainDoorway(-6)).toBe(true);
    expect(isAtTrainDoorway(6)).toBe(true);
    expect(isAtTrainDoorway(0)).toBe(false);

    // Inside car: cannot clip through north wall, south non-door wall, or end bulkheads
    const pos = { x: STATION_A_X + 12, y: TRAIN_FLOOR_Y - 0.2, z: TRAIN_Z_CENTER - 2 };
    const vel = { x: 5, y: -2, z: -5 };
    const r1 = resolveTrainCollision(true, pos, vel, s, 0, false);
    expect(r1.inside).toBe(true);
    expect(r1.onGround).toBe(true);
    expect(pos.x).toBeLessThanOrEqual(STATION_A_X + 10.2);
    expect(pos.z).toBeGreaterThanOrEqual(TRAIN_Z_CENTER - 0.7);
    expect(pos.y).toBe(TRAIN_FLOOR_Y);

    // Moving through tunnel: even at doorway localX, south wall stays sealed so rider cannot fall onto tracks
    const moving = { ...s, phase: 'to_b' as const };
    const pMove = { x: STATION_A_X + 6, y: TRAIN_FLOOR_Y, z: TRAIN_Z_CENTER + 2.0 };
    const vMove = { x: 0, y: 0, z: 5 };
    const rMove = resolveTrainCollision(true, pMove, vMove, moving, 0.2, false);
    expect(rMove.inside).toBe(true);
    expect(pMove.z).toBeLessThanOrEqual(TRAIN_Z_CENTER + 0.7);

    // Stopped at station and aligned with doorway: rider can walk out onto platform
    const pExit = { x: STATION_A_X + 6, y: TRAIN_FLOOR_Y, z: TRAIN_Z_CENTER + 1.5 };
    const rExit = resolveTrainCollision(true, pExit, { x: 0, y: 0, z: 3 }, s, 0, false);
    expect(rExit.inside).toBe(false);

    // Outside on platform hitting closed exterior brick wall: pushed back to z=58.3
    const pExt = { x: STATION_A_X, y: TRAIN_FLOOR_Y, z: TRAIN_Z_CENTER + 1.9 };
    const rExt = resolveTrainCollision(false, pExt, { x: 0, y: 0, z: -3 }, s, 0, false);
    expect(rExt.inside).toBe(false);
    expect(pExt.z).toBeCloseTo(TRAIN_Z_CENTER + 2.3, 2);
  });

  it('builds a valid face-culled 3D BufferGeometry for the 2-car train', () => {
    const g = buildTrainGeometry();
    expect(g.index?.count).toBeGreaterThan(600);
    expect(g.getAttribute('position').count).toBeGreaterThan(400);
    expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count);
    g.dispose();
  });
});
