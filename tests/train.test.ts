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
  isInsideTrain,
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
    expect(isInsideTrain(STATION_A_X + 5, TRAIN_FLOOR_Y, TRAIN_Z_CENTER + 1, STATION_A_X)).toBe(true);
    // Standing on the central island platform (z=64) is outside the train
    expect(isInsideTrain(STATION_A_X, TRAIN_FLOOR_Y, 64.5, STATION_A_X)).toBe(false);
    // Far away at East Station while train is at West Station
    expect(isInsideTrain(STATION_B_X, TRAIN_FLOOR_Y, TRAIN_Z_CENTER, STATION_A_X)).toBe(false);
  });

  it('builds a valid face-culled 3D BufferGeometry for the 2-car train', () => {
    const g = buildTrainGeometry();
    expect(g.index?.count).toBeGreaterThan(600);
    expect(g.getAttribute('position').count).toBeGreaterThan(400);
    expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count);
    g.dispose();
  });
});
