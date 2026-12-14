/**
 * URL-hash world sharing codec (#w=<base64url>):
 * Compact binary format (preset + seed + time + optional player pose +
 * sorted delta-varint voxel diff) with optional deflate-raw compression.
 */

import { HEIGHT, SIZE } from '../voxel/store';
import type { WorldPresetId } from '../voxel/presets';
import { normalizeTime } from '../world/daynight';

export const SHARE_HASH_PREFIX = '#w=';
export const MAX_SHARE_URL_BYTES = 16 * 1024; // 16 KB safe URL budget

const MAX_VOXEL_INDEX = SIZE * HEIGHT * SIZE; // 786,432
const FLAG_RAW = 0x01;
const FLAG_DEFLATE = 0x02;

const PRESET_ORDER: readonly WorldPresetId[] = ['terrain', 'subway', 'harbor', 'flat'];

export interface SharePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface SharePayload {
  preset: WorldPresetId;
  seed: number;
  time: number;
  diff: Record<string, number>;
  pose?: SharePose;
}

export type BuildShareUrlResult =
  | { ok: true; url: string; length: number; blockCount: number }
  | { ok: false; reason: 'too_large'; length: number; limit: number; blockCount: number };

// --- Base64URL helpers (no padding) ---

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  try {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

// --- Unsigned LEB128 varint helpers ---

function writeVarint(out: number[], value: number): void {
  let v = value >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } | null {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const b = bytes[pos++];
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { value: value >>> 0, next: pos };
    shift += 7;
    if (shift > 28) return null;
  }
  return null;
}

// --- Binary pack / unpack ---

export function packShareBinary(data: SharePayload): Uint8Array {
  const presetIdx = PRESET_ORDER.indexOf(data.preset);
  if (presetIdx < 0) throw new Error(`Unknown preset: ${data.preset}`);

  const entries: [number, number][] = [];
  for (const [k, v] of Object.entries(data.diff)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_VOXEL_INDEX) continue;
    if (!Number.isInteger(v) || v < 0 || v > 255) continue;
    entries.push([idx, v]);
  }
  entries.sort((a, b) => a[0] - b[0]);

  const hasPose = data.pose !== undefined;
  const headerSize = 1 + 4 + 2 + 1 + (hasPose ? 20 : 0);
  const header = new Uint8Array(headerSize);
  const view = new DataView(header.buffer);
  let p = 0;
  view.setUint8(p, presetIdx);
  p += 1;
  view.setInt32(p, Math.floor(data.seed), false);
  p += 4;
  view.setUint16(p, Math.round(normalizeTime(data.time) * 65535), false);
  p += 2;
  view.setUint8(p, hasPose ? 1 : 0);
  p += 1;
  if (data.pose) {
    view.setFloat32(p, data.pose.x, false);
    p += 4;
    view.setFloat32(p, data.pose.y, false);
    p += 4;
    view.setFloat32(p, data.pose.z, false);
    p += 4;
    view.setFloat32(p, data.pose.yaw, false);
    p += 4;
    view.setFloat32(p, data.pose.pitch, false);
    p += 4;
  }

  const body: number[] = [];
  writeVarint(body, entries.length);
  let prev = 0;
  for (const [idx, id] of entries) {
    writeVarint(body, idx - prev);
    body.push(id);
    prev = idx;
  }

  const full = new Uint8Array(header.length + body.length);
  full.set(header, 0);
  full.set(body, header.length);
  return full;
}

export function unpackShareBinary(bytes: Uint8Array): SharePayload | null {
  if (bytes.length < 9) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  const presetIdx = view.getUint8(p++);
  const preset = PRESET_ORDER[presetIdx];
  if (!preset) return null;

  const seed = view.getInt32(p, false);
  p += 4;
  const time = view.getUint16(p, false) / 65535;
  p += 2;
  const hasPoseFlag = view.getUint8(p++);
  if (hasPoseFlag !== 0 && hasPoseFlag !== 1) return null;

  let pose: SharePose | undefined;
  if (hasPoseFlag === 1) {
    if (p + 20 > bytes.length) return null;
    const x = view.getFloat32(p, false);
    const y = view.getFloat32(p + 4, false);
    const z = view.getFloat32(p + 8, false);
    const yaw = view.getFloat32(p + 12, false);
    const pitch = view.getFloat32(p + 16, false);
    p += 20;
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      !Number.isFinite(yaw) ||
      !Number.isFinite(pitch)
    ) {
      return null;
    }
    pose = { x, y, z, yaw, pitch };
  }

  const countRes = readVarint(bytes, p);
  if (!countRes) return null;
  const count = countRes.value;
  p = countRes.next;
  if (count > MAX_VOXEL_INDEX) return null;

  const diff: Record<string, number> = {};
  let idx = 0;
  for (let i = 0; i < count; i++) {
    const deltaRes = readVarint(bytes, p);
    if (!deltaRes) return null;
    idx += deltaRes.value;
    p = deltaRes.next;
    if (idx < 0 || idx >= MAX_VOXEL_INDEX || p >= bytes.length) return null;
    const id = bytes[p++];
    diff[String(idx)] = id;
  }

  if (p !== bytes.length) return null;
  return pose ? { preset, seed, time, diff, pose } : { preset, seed, time, diff };
}

// --- Stream compression (deflate-raw with uncompressed fallback) ---

async function streamTransform(
  input: Uint8Array,
  stream: TransformStream<Uint8Array, Uint8Array>,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(input).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

/** Encode a SharePayload to a compact base64url string (deflate-raw when smaller). */
export async function encodeSharePayload(data: SharePayload): Promise<string> {
  const raw = packShareBinary(data);
  let flag = FLAG_RAW;
  let body = raw;

  if (typeof CompressionStream !== 'undefined') {
    try {
      const deflated = await streamTransform(
        raw,
        new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
      );
      if (deflated.length < raw.length) {
        flag = FLAG_DEFLATE;
        body = deflated;
      }
    } catch {
      // Fall back to uncompressed FLAG_RAW.
    }
  }

  const framed = new Uint8Array(1 + body.length);
  framed[0] = flag;
  framed.set(body, 1);
  return toBase64Url(framed);
}

/** Decode a base64url share token back into a SharePayload, or null if corrupt/invalid. */
export async function decodeSharePayload(token: string): Promise<SharePayload | null> {
  const framed = fromBase64Url(token.trim());
  if (!framed || framed.length < 2) return null;
  const flag = framed[0];
  const body = framed.subarray(1);

  if (flag === FLAG_RAW) {
    return unpackShareBinary(body);
  }
  if (flag === FLAG_DEFLATE) {
    if (typeof DecompressionStream === 'undefined') return null;
    try {
      const inflated = await streamTransform(
        body,
        new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>,
      );
      return unpackShareBinary(inflated);
    } catch {
      return null;
    }
  }
  return null;
}

/** Extract the raw token from a URL hash like `#w=<token>`, or null if not a share hash. */
export function extractShareToken(hash: string): string | null {
  if (!hash.startsWith(SHARE_HASH_PREFIX)) return null;
  return hash.slice(SHARE_HASH_PREFIX.length);
}

/** Build a full shareable URL (`<origin><path>#w=<token>`) enforcing MAX_SHARE_URL_BYTES. */
export async function buildShareUrl(
  baseUrl: string,
  data: SharePayload,
): Promise<BuildShareUrlResult> {
  const token = await encodeSharePayload(data);
  const cleanBase = baseUrl.split('#')[0];
  const url = `${cleanBase}${SHARE_HASH_PREFIX}${token}`;
  const blockCount = Object.keys(data.diff).length;
  if (url.length > MAX_SHARE_URL_BYTES) {
    return {
      ok: false,
      reason: 'too_large',
      length: url.length,
      limit: MAX_SHARE_URL_BYTES,
      blockCount,
    };
  }
  return { ok: true, url, length: url.length, blockCount };
}
