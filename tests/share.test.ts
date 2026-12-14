import { describe, expect, it } from 'vitest';
import {
  MAX_SHARE_URL_BYTES,
  SHARE_HASH_PREFIX,
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  extractShareToken,
  packShareBinary,
  unpackShareBinary,
  type SharePayload,
} from '../src/save/share';

describe('URL world sharing codec', () => {
  it('round-trips preset, seed, time, pose, and sparse voxel diff', async () => {
    const input: SharePayload = {
      preset: 'harbor',
      seed: 4242,
      time: 0.25,
      pose: { x: 88.5, y: 17.25, z: 64.5, yaw: 1.49, pitch: -0.15 },
      diff: {
        '100': 9,
        '101': 9,
        '50000': 8,
        '700000': 0,
      },
    };
    const token = await encodeSharePayload(input);
    const decoded = await decodeSharePayload(token);
    expect(decoded).not.toBeNull();
    expect(decoded!.preset).toBe('harbor');
    expect(decoded!.seed).toBe(4242);
    expect(decoded!.time).toBeCloseTo(0.25, 4);
    expect(decoded!.diff).toEqual(input.diff);
    expect(decoded!.pose?.x).toBeCloseTo(88.5, 3);
    expect(decoded!.pose?.y).toBeCloseTo(17.25, 3);
    expect(decoded!.pose?.z).toBeCloseTo(64.5, 3);
    expect(decoded!.pose?.yaw).toBeCloseTo(1.49, 3);
    expect(decoded!.pose?.pitch).toBeCloseTo(-0.15, 3);
  });

  it('compresses repetitive builds compactly under the 16KB URL budget', async () => {
    const diff: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      diff[String(10000 + i * 2)] = (i % 9) + 1;
    }
    const res = await buildShareUrl('https://craftmine.example/', {
      preset: 'subway',
      seed: 1337,
      time: 0.5,
      diff,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.url.startsWith(`https://craftmine.example/${SHARE_HASH_PREFIX}`)).toBe(true);
      expect(res.length).toBeLessThan(MAX_SHARE_URL_BYTES);
      expect(res.blockCount).toBe(400);
      const token = extractShareToken(new URL(res.url).hash);
      expect(token).not.toBeNull();
      const decoded = await decodeSharePayload(token!);
      expect(decoded?.preset).toBe('subway');
      expect(Object.keys(decoded?.diff ?? {}).length).toBe(400);
    }
  });

  it('returns too_large when encoded share URL exceeds 16KB', async () => {
    // High-entropy pseudo-random diff that cannot compress under 16KB
    const diff: Record<string, number> = {};
    let x = 123456789;
    for (let i = 0; i < 8000; i++) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      const idx = x % 700000;
      diff[String(idx)] = (x >>> 24) % 10;
    }
    const res = await buildShareUrl('https://craftmine.example/', {
      preset: 'terrain',
      seed: 1337,
      time: 0.1,
      diff,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('too_large');
      expect(res.length).toBeGreaterThan(MAX_SHARE_URL_BYTES);
    }
  });

  it('safely rejects corrupt tokens, invalid presets, and truncated binaries without throwing', async () => {
    expect(extractShareToken('')).toBeNull();
    expect(extractShareToken('#other=123')).toBeNull();
    expect(extractShareToken('#w=abc')).toBe('abc');

    expect(await decodeSharePayload('')).toBeNull();
    expect(await decodeSharePayload('!!!not-base64!!!')).toBeNull();
    expect(await decodeSharePayload('AAAA')).toBeNull(); // bad version flag 0x00

    const validBin = packShareBinary({ preset: 'flat', seed: 1, time: 0.1, diff: {} });
    expect(unpackShareBinary(validBin)?.preset).toBe('flat');
    // Corrupt preset index
    const badPreset = validBin.slice();
    badPreset[0] = 99;
    expect(unpackShareBinary(badPreset)).toBeNull();
    // Truncated buffer
    expect(unpackShareBinary(validBin.subarray(0, 4))).toBeNull();
  });
});
