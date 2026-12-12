/**
 * First-person viewmodel (3D pixel-extruded pickaxe + held hotbar block)
 * and walking bob / swing animation math.
 */

import * as THREE from 'three';
import { getTileForBlock, tileUV, type BlockFace } from '../voxel/atlas';
import { WALK_SPEED } from './physics';

// --- Pure walk-bobbing & swing animation state ---

export interface WalkBobState {
  /** Accumulated stride phase in radians. */
  phase: number;
  /** Smoothed bob intensity in [0, 1.35] (0 at idle/air/fly, ~1 walk, ~1.35 sprint). */
  amplitude: number;
  /** Idle breathing clock in seconds. */
  idleTime: number;
}

export function createWalkBobState(): WalkBobState {
  return { phase: 0, amplitude: 0, idleTime: 0 };
}

/** Advance walk-bobbing phase and smoothly blend amplitude toward target movement state. */
export function stepWalkBob(
  state: WalkBobState,
  horizontalSpeed: number,
  onGround: boolean,
  fly: boolean,
  dt: number,
): WalkBobState {
  if (dt <= 0) return state;
  const movingOnGround = onGround && !fly && horizontalSpeed > 0.15;
  const speedRatio = Math.min(1.35, horizontalSpeed / WALK_SPEED);
  const targetAmp = movingOnGround ? speedRatio : 0;

  // Smooth exponential blend so starting/stopping/jumping never snaps.
  const blend = 1 - Math.exp(-10 * dt);
  state.amplitude += (targetAmp - state.amplitude) * blend;
  if (state.amplitude < 0.001 && targetAmp === 0) state.amplitude = 0;

  if (movingOnGround) {
    // ~2.0 steps/sec at walk speed (5 u/s -> ~10 rad/s -> ~1.6 Hz full cycle).
    state.phase += horizontalSpeed * dt * 2.1;
  }
  state.idleTime += dt;
  return state;
}

export interface CameraBobSample {
  /** Local horizontal sway (right = +X). */
  x: number;
  /** Local vertical bounce (up = +Y). */
  y: number;
  /** Subtle camera roll in radians. */
  roll: number;
}

/** Sample first-person camera view-bobbing offset from current walk state. */
export function sampleCameraBob(state: WalkBobState): CameraBobSample {
  const a = state.amplitude;
  if (a <= 0) return { x: 0, y: 0, roll: 0 };
  const s = Math.sin(state.phase);
  const c = Math.cos(state.phase);
  return {
    x: c * 0.035 * a,
    y: Math.abs(s) * 0.055 * a - 0.0275 * a,
    roll: -c * 0.012 * a,
  };
}

export interface HandBobSample {
  x: number;
  y: number;
  rotZ: number;
}

/** Sample held-item figure-8 walk sway + subtle idle breathing. */
export function sampleHandBob(state: WalkBobState): HandBobSample {
  const a = state.amplitude;
  const walkX = a > 0 ? -Math.cos(state.phase) * 0.045 * a : 0;
  const walkY = a > 0 ? -Math.abs(Math.sin(state.phase)) * 0.055 * a : 0;
  const walkRoll = a > 0 ? Math.cos(state.phase) * 0.05 * a : 0;
  // Gentle breathing motion when standing still.
  const idleWeight = Math.max(0, 1 - a);
  const idleY = Math.sin(state.idleTime * 2.0) * 0.007 * idleWeight;
  return {
    x: walkX,
    y: walkY + idleY,
    rotZ: walkRoll,
  };
}

export interface SwingOffset {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

/**
 * Evaluate Minecraft-style swing arc for normalized progress t in [0, 1].
 * Returns zero offset outside (0, 1).
 */
export function sampleSwingArc(t: number): SwingOffset {
  if (t <= 0 || t >= 1) {
    return { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0 };
  }
  const s = Math.sin(t * Math.PI);
  const s2 = Math.sin(Math.sqrt(t) * Math.PI);
  return {
    x: -0.22 * s2,
    y: 0.09 * Math.sin(t * Math.PI * 2) - 0.05 * s,
    z: -0.24 * s,
    rotX: -0.95 * s2,
    rotY: 0.45 * s,
    rotZ: 0.35 * s,
  };
}

// --- Pure 3D geometry builders (no DOM required) ---

interface CubeFace {
  dir: [number, number, number];
  corners: [number, number, number][];
  shade: number;
  face: BlockFace;
}

const CUBE_FACES: CubeFace[] = [
  {
    dir: [1, 0, 0],
    corners: [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
    shade: 0.82,
    face: 'side',
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
    shade: 0.82,
    face: 'side',
  },
  {
    dir: [0, 1, 0],
    corners: [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
    shade: 1.0,
    face: 'top',
  },
  {
    dir: [0, -1, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
    shade: 0.55,
    face: 'bottom',
  },
  {
    dir: [0, 0, 1],
    corners: [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
    shade: 0.9,
    face: 'side',
  },
  {
    dir: [0, 0, -1],
    corners: [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
    shade: 0.65,
    face: 'side',
  },
];

/** Build a centered unit cube BufferGeometry textured with the given blockId's atlas tiles. */
export function buildHeldBlockGeometry(blockId: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (const f of CUBE_FACES) {
    const tile = getTileForBlock(blockId, f.face);
    const [u0, v0, u1, v1] = tileUV(tile);
    const base = positions.length / 3;

    for (const [cx, cy, cz] of f.corners) {
      positions.push(cx, cy, cz);
      normals.push(f.dir[0], f.dir[1], f.dir[2]);
      colors.push(f.shade, f.shade, f.shade);
    }
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

/**
 * Extrude an RGBA pixel grid (e.g. 16x16 Minecraft item sprite) into a crisp
 * 3D voxel mesh centered at the origin, 1 pixel thick, with per-vertex colors.
 */
export function buildPixelExtrudeGeometry(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  size = 0.62,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cell = size / Math.max(width, height);
  const halfW = (width * cell) / 2;
  const halfH = (height * cell) / 2;
  const halfD = cell / 2;

  const isOpaque = (px: number, py: number): boolean => {
    if (px < 0 || py < 0 || px >= width || py >= height) return false;
    return rgba[(py * width + px) * 4 + 3] > 127;
  };

  const pushQuad = (
    c0: [number, number, number],
    c1: [number, number, number],
    c2: [number, number, number],
    c3: [number, number, number],
    n: [number, number, number],
    r: number,
    g: number,
    b: number,
    shade: number,
  ): void => {
    const base = positions.length / 3;
    positions.push(...c0, ...c1, ...c2, ...c3);
    for (let i = 0; i < 4; i++) {
      normals.push(n[0], n[1], n[2]);
      colors.push(r * shade, g * shade, b * shade);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      if (!isOpaque(px, py)) continue;
      const idx = (py * width + px) * 4;
      // Convert sRGB 0..255 to linear 0..1 for Three.js vertex colors.
      const r = Math.pow(rgba[idx] / 255, 2.2);
      const g = Math.pow(rgba[idx + 1] / 255, 2.2);
      const b = Math.pow(rgba[idx + 2] / 255, 2.2);

      const x0 = px * cell - halfW;
      const x1 = x0 + cell;
      // Image row 0 is top (+Y).
      const y1 = halfH - py * cell;
      const y0 = y1 - cell;
      const z0 = -halfD;
      const z1 = halfD;

      // Front (+Z) & Back (-Z)
      pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], r, g, b, 1.0);
      pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], r, g, b, 0.85);

      // Exposed pixel side rims
      if (!isOpaque(px + 1, py)) {
        pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], r, g, b, 0.78);
      }
      if (!isOpaque(px - 1, py)) {
        pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], r, g, b, 0.78);
      }
      if (!isOpaque(px, py - 1)) {
        pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], r, g, b, 1.0);
      }
      if (!isOpaque(px, py + 1)) {
        pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], r, g, b, 0.62);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  return geom;
}

/** Procedural 16x16 diamond pickaxe fallback when texture PNG is unavailable. */
export function makeFallbackPickaxePixels(): Uint8ClampedArray {
  const pattern = [
    '................',
    '......DDDDDD....',
    '.....DCCCCCCDD..',
    '....DCBBBBCCCDD.',
    '..........BCCCD.',
    '.........W.BCCD.',
    '........W...CCD.',
    '.......W....CDD.',
    '......W......DD.',
    '.....W.......D..',
    '....W...........',
    '...W............',
    '..W.............',
    '.W..............',
    '................',
    '................',
  ];
  const palette: Record<string, [number, number, number, number]> = {
    D: [14, 118, 114, 255],
    C: [51, 235, 203, 255],
    B: [130, 248, 228, 255],
    W: [137, 103, 55, 255],
  };
  const out = new Uint8ClampedArray(16 * 16 * 4);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const ch = pattern[y][x];
      const rgba = palette[ch];
      if (!rgba) continue;
      const i = (y * 16 + x) * 4;
      out[i] = rgba[0];
      out[i + 1] = rgba[1];
      out[i + 2] = rgba[2];
      out[i + 3] = rgba[3];
    }
  }
  return out;
}

const PICKAXE_URL = new URL(
  '../../assets/minecraft/textures/item/diamond_pickaxe.png',
  import.meta.url,
).href;

async function loadPickaxePixels(): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width || 16;
      canvas.height = img.height || 16;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('2d context unavailable'));
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      resolve({ rgba: data.data, width: canvas.width, height: canvas.height });
    };
    img.onerror = () => reject(new Error('failed to load pickaxe texture'));
    img.src = PICKAXE_URL;
  });
}

// --- Overlay Scene ViewModel ---

export interface ViewModel {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Update the off-hand 3D block to match the selected hotbar block id. */
  setSelectedBlock: (blockId: number) => void;
  /** Trigger right-hand pickaxe break swing animation. */
  triggerBreakSwing: () => void;
  /** Trigger left-hand block placement swing animation. */
  triggerPlaceSwing: () => void;
  /** Sync viewmodel lights with the world's day/night lighting. */
  setLighting: (sunColor: [number, number, number], sunIntensity: number, hemiIntensity: number) => void;
  /** Advance animations and apply walk-bob + swing transforms. */
  update: (dt: number, walkState: WalkBobState) => void;
  /** Update camera aspect ratio on window resize. */
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const BREAK_SWING_DUR = 0.24;
const PLACE_SWING_DUR = 0.22;
const EQUIP_DIP_DUR = 0.16;

// Base resting poses in viewmodel camera space (camera at origin looking down -Z).
const RIGHT_BASE = new THREE.Vector3(0.56, -0.36, -0.82);
const LEFT_BASE = new THREE.Vector3(-0.66, -0.42, -0.88);

export function createViewModel(blockMaterial: THREE.Material, aspect: number): ViewModel {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, aspect, 0.05, 10);

  const hemi = new THREE.HemisphereLight(0xd8e8ff, 0x6f6350, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.05);
  sun.position.set(1.5, 2.5, 2.0);
  scene.add(sun);

  // Right hand: 3D pixel-extruded diamond pickaxe (swaps from fallback once PNG loads).
  const toolMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const toolPivot = new THREE.Group();
  toolPivot.position.copy(RIGHT_BASE);
  const toolMesh = new THREE.Mesh(
    buildPixelExtrudeGeometry(makeFallbackPickaxePixels(), 16, 16),
    toolMaterial,
  );
  // Classic Minecraft first-person pickaxe angle: handle down-back, blade pointing forward-up.
  toolMesh.rotation.set(-0.12, 1.15, 0.14);
  toolPivot.add(toolMesh);
  scene.add(toolPivot);

  void loadPickaxePixels()
    .then(({ rgba, width, height }) => {
      const next = buildPixelExtrudeGeometry(rgba, width, height);
      toolMesh.geometry.dispose();
      toolMesh.geometry = next;
    })
    .catch(() => {
      // Keep procedural fallback pickaxe.
    });

  // Left hand: 3D textured cube matching the selected hotbar block.
  const blockCache = new Map<number, THREE.BufferGeometry>();
  const getBlockGeom = (id: number): THREE.BufferGeometry => {
    let g = blockCache.get(id);
    if (!g) {
      g = buildHeldBlockGeometry(id);
      blockCache.set(id, g);
    }
    return g;
  };

  let currentBlockId = 1;
  const blockPivot = new THREE.Group();
  blockPivot.position.copy(LEFT_BASE);
  const blockMesh = new THREE.Mesh(getBlockGeom(currentBlockId), blockMaterial);
  blockMesh.scale.setScalar(0.28);
  blockMesh.rotation.set(0.22, 0.65, -0.1);
  blockPivot.add(blockMesh);
  scene.add(blockPivot);

  let breakSwingT = 1;
  let placeSwingT = 1;
  let equipDipT = 1;

  return {
    scene,
    camera,

    setSelectedBlock(blockId: number): void {
      if (blockId === currentBlockId) return;
      currentBlockId = blockId;
      blockMesh.geometry = getBlockGeom(blockId);
      equipDipT = 0;
    },

    triggerBreakSwing(): void {
      breakSwingT = 0;
    },

    triggerPlaceSwing(): void {
      placeSwingT = 0;
    },

    setLighting(sunColor, sunIntensity, hemiIntensity): void {
      sun.color.setRGB(sunColor[0] / 255, sunColor[1] / 255, sunColor[2] / 255);
      // Keep held tool/block slightly legible even at midnight.
      sun.intensity = Math.max(0.35, sunIntensity);
      hemi.intensity = Math.max(0.45, hemiIntensity);
    },

    update(dt: number, walkState: WalkBobState): void {
      if (breakSwingT < 1) breakSwingT = Math.min(1, breakSwingT + dt / BREAK_SWING_DUR);
      if (placeSwingT < 1) placeSwingT = Math.min(1, placeSwingT + dt / PLACE_SWING_DUR);
      if (equipDipT < 1) equipDipT = Math.min(1, equipDipT + dt / EQUIP_DIP_DUR);

      const bob = sampleHandBob(walkState);
      const bSwing = sampleSwingArc(breakSwingT);
      const pSwing = sampleSwingArc(placeSwingT);
      const equipDip = equipDipT < 1 ? Math.sin(equipDipT * Math.PI) * -0.16 : 0;

      toolPivot.position.set(
        RIGHT_BASE.x + bob.x + bSwing.x,
        RIGHT_BASE.y + bob.y + bSwing.y,
        RIGHT_BASE.z + bSwing.z,
      );
      toolPivot.rotation.set(bSwing.rotX, bSwing.rotY, bob.rotZ + bSwing.rotZ);

      // Mirror horizontal bob slightly on the off-hand for natural counterweight.
      blockPivot.position.set(
        LEFT_BASE.x - bob.x * 0.7 - pSwing.x * 0.7,
        LEFT_BASE.y + bob.y * 0.85 + pSwing.y + equipDip,
        LEFT_BASE.z + pSwing.z * 0.85,
      );
      blockPivot.rotation.set(pSwing.rotX * 0.8, -pSwing.rotY * 0.7, -bob.rotZ * 0.7 - pSwing.rotZ * 0.6);
    },

    resize(width: number, height: number): void {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },

    dispose(): void {
      toolMesh.geometry.dispose();
      toolMaterial.dispose();
      for (const g of blockCache.values()) g.dispose();
      blockCache.clear();
    },
  };
}
