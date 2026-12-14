import * as THREE from 'three';
import { loadAtlasTexture } from './voxel/atlas';
import {
  generateWorld,
  getPresetSpawn,
  type WorldPresetId,
} from './voxel/presets';
import { VoxelStore } from './voxel/store';
import { ChunkManager } from './voxel/chunks';
import { PlayerController } from './player/controls';
import { EYE_HEIGHT, HALF_WIDTH, PLAYER_HEIGHT } from './player/physics';
import { raycastVoxel } from './player/raycast';
import { createViewModel, type ViewModel } from './player/viewmodel';
import { initHotbar } from './ui/hotbar';
import { initHud } from './ui/hud';
import { initMenu } from './ui/menu';
import {
  applyDiff,
  collectDiff,
  loadGame,
  parseSave,
  saveGame,
} from './save/storage';
import {
  buildShareUrl,
  decodeSharePayload,
  extractShareToken,
  type BuildShareUrlResult,
} from './save/share';
import {
  advanceTime,
  formatTime,
  normalizeTime,
  sampleDayNight,
  sunOrbitAngle,
  timeGlyph,
} from './world/daynight';
import { createSky } from './world/sky';
import {
  createSubwayTrain,
  isInsideTrain,
  resolveTrainCollision,
} from './world/train';
import {
  WATER_LEVEL_Y,
  boatDeckY,
  createHarborProps,
  isOnBoat,
} from './world/harbor';

export const REACH = 8;
export const REPEAT_MS = 200;
export const BEDROCK_ID = 10;

export interface World {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  store: VoxelStore;
  chunks: ChunkManager;
  material: THREE.Material;
  seed: number;
  preset: WorldPresetId;
  player: PlayerController;
  viewmodel: ViewModel;
  /** Block id placed by RMB. Hotbar wiring (Task 9) mutates this. */
  selectedBlock: number;
  /** Regenerate terrain from a seed (and optional preset), rebuild chunks, respawn the player. */
  regen: (seed: number, preset?: WorldPresetId) => void;
  /** Day/night clock controls (wired to the pause menu). */
  getTime: () => number;
  setTime: (t: number) => void;
  setCyclePaused: (paused: boolean) => void;
  /** Shared URL sandbox state & actions. */
  isShared: () => boolean;
  shareError: string | null;
  createShareUrl: () => Promise<BuildShareUrlResult>;
  saveToLocal: () => void;
}

let world: World | null = null;

/** Current world, available after startGame() resolves (used by later tasks). */
export function getWorld(): World | null {
  return world;
}

/** Adjust look sensitivity on the active player (used by the pause menu slider). */
export function setSensitivity(s: number): void {
  world?.player.setSensitivity(s);
}

/** Hotbar wiring (Task 9): set the active block id for RMB placement. */
export function setSelectedBlock(id: number): void {
  if (world) {
    world.selectedBlock = id;
    world.viewmodel.setSelectedBlock(id);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('craftmine:select-block', ((e: Event) => {
    const detail = (e as CustomEvent<number>).detail;
    if (typeof detail === 'number') setSelectedBlock(detail);
  }) as EventListener);
}

/** True when AABB [min,max) overlaps the target unit voxel. */
export function voxelIntersectsAABB(
  tx: number,
  ty: number,
  tz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): boolean {
  return (
    tx < maxX && tx + 1 > minX && ty < maxY && ty + 1 > minY && tz < maxZ && tz + 1 > minZ
  );
}

/** True when placing a block at (tx,ty,tz) would collide with the player. */
export function placeIntersectsPlayer(
  tx: number,
  ty: number,
  tz: number,
  px: number,
  py: number,
  pz: number,
  halfW = HALF_WIDTH,
  height = PLAYER_HEIGHT,
): boolean {
  return voxelIntersectsAABB(
    tx,
    ty,
    tz,
    px - halfW,
    py,
    pz - halfW,
    px + halfW,
    py + height,
    pz + halfW,
  );
}
export async function startGame(canvas: HTMLCanvasElement): Promise<World> {
  const scene = new THREE.Scene();
  const bg = new THREE.Color(0x87ceeb);
  scene.background = bg;
  const fog = new THREE.Fog(0x87ceeb, 60, 180);
  scene.fog = fog;

  // Day/night lighting: orbit + colors driven per-frame by the clock.
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x8a7a5a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.target.position.set(64, 0, 64);
  scene.add(sun);
  scene.add(sun.target);

  const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000,
  );

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.autoClear = false;

  const atlas = await loadAtlasTexture();
  const material = new THREE.MeshLambertMaterial({
    map: atlas,
    vertexColors: true,
    alphaTest: 0.5,
    side: THREE.FrontSide,
  });

  const shareToken = extractShareToken(window.location.hash);
  let sharedMode = false;
  let shareError: string | null = null;
  let sharedPayload = null as Awaited<ReturnType<typeof decodeSharePayload>>;
  if (shareToken !== null) {
    sharedPayload = await decodeSharePayload(shareToken);
    if (sharedPayload) {
      sharedMode = true;
    } else {
      shareError = 'Share link is invalid or corrupted. Loaded local world instead.';
    }
  }

  const saved = sharedPayload ? null : loadGame();
  const seed = sharedPayload?.seed ?? saved?.seed ?? 1337;
  const preset: WorldPresetId = sharedPayload?.preset ?? saved?.preset ?? 'terrain';
  // Day/night clock: resume shared or saved time, otherwise start in the morning.
  let timeOfDay = normalizeTime(sharedPayload?.time ?? saved?.time ?? 0.1);
  let cyclePaused = false;
  const store = generateWorld(preset, seed);
  // Pristine snapshot for diff-based saves. Edits only touch `store`,
  // so diffing against this stays correct between regens.
  let base = generateWorld(preset, seed);
  if (sharedPayload) applyDiff(store, sharedPayload.diff);
  else if (saved) applyDiff(store, saved.diff);
  const chunks = new ChunkManager();

  let dirtySinceSave = false;
  let lastSaveAt = 0;
  const onEdit = (): void => {
    dirtySinceSave = true;
  };
  // Reset the onDirty chain before each buildAll so regen/import never
  // accumulate stale wrappers: save listener first, chunk forwarder chained.
  function rewireChunks(): void {
    store.onDirty = onEdit;
    chunks.buildAll(scene, store, material);
  }
  rewireChunks();

  // FPS player spawned at shared viewpoint or the preset's landing point.
  const initialSpawn = getPresetSpawn(preset, store);
  const startPose = sharedPayload?.pose;
  const player = new PlayerController(
    canvas,
    camera,
    store,
    new THREE.Vector3(
      startPose ? startPose.x : initialSpawn.x,
      startPose ? startPose.y : initialSpawn.y,
      startPose ? startPose.z : initialSpawn.z,
    ),
  );
  player.yaw = startPose ? startPose.yaw : initialSpawn.yaw;
  player.pitch = startPose ? startPose.pitch : 0;

  canvas.addEventListener('click', () => {
    try {
      const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {
        // Pointer lock denied (e.g. permissions/headless); game still renders.
      });
    } catch {
      // Pointer lock unavailable (e.g. headless); game still renders.
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Target-block wireframe highlight.
  const highlight = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
    new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }),
  );
  highlight.visible = false;
  scene.add(highlight);

  // Visible sun + moon sprites and night stars.
  const sky = createSky(scene);

  // First-person viewmodel (3D pickaxe + selected hotbar block) rendered in an overlay pass.
  const viewmodel = createViewModel(material, window.innerWidth / window.innerHeight);

  // Dynamic two-station shuttle train (active only in the 'subway' preset).
  const train = createSubwayTrain(scene, material);
  train.setActive(preset === 'subway');

  // Dynamic ocean plane + cruising sailboat (active only in the 'harbor' preset).
  const harborProps = createHarborProps(scene, material);
  harborProps.setActive(preset === 'harbor');
  player.waterLevel = preset === 'harbor' ? WATER_LEVEL_Y : null;

  function clearShareHash(): void {
    if (extractShareToken(window.location.hash) !== null) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function respawnForPreset(nextPreset: WorldPresetId): void {
    const sp = getPresetSpawn(nextPreset, store);
    player.pos.set(sp.x, sp.y, sp.z);
    player.vel.set(0, 0, 0);
    player.yaw = sp.yaw;
    player.pitch = 0;
    player.fly = false;
    player.waterLevel = nextPreset === 'harbor' ? WATER_LEVEL_Y : null;
    train.setActive(nextPreset === 'subway');
    if (nextPreset === 'subway') train.reset();
    harborProps.setActive(nextPreset === 'harbor');
    if (nextPreset === 'harbor') harborProps.reset();
  }

  const w: World = {
    scene,
    camera,
    renderer,
    store,
    chunks,
    material,
    seed,
    preset,
    player,
    viewmodel,
    selectedBlock: 1,
    shareError,
    isShared: () => sharedMode,
    createShareUrl: () =>
      buildShareUrl(window.location.href, {
        preset: w.preset,
        seed: w.seed,
        time: timeOfDay,
        diff: collectDiff(base, store),
        pose: {
          x: player.pos.x,
          y: player.pos.y,
          z: player.pos.z,
          yaw: player.yaw,
          pitch: player.pitch,
        },
      }),
    saveToLocal: () => {
      sharedMode = false;
      clearShareHash();
      saveGame(w.seed, store, base, timeOfDay, w.preset);
      dirtySinceSave = false;
      lastSaveAt = performance.now();
    },
    getTime: () => timeOfDay,
    setTime: (t: number) => {
      timeOfDay = normalizeTime(t);
    },
    setCyclePaused: (paused: boolean) => {
      cyclePaused = paused;
    },
    regen: (nextSeed: number, nextPreset?: WorldPresetId) => {
      sharedMode = false;
      clearShareHash();
      const targetPreset = nextPreset ?? w.preset;
      const fresh = generateWorld(targetPreset, nextSeed);
      store.data.set(fresh.data);
      base = fresh;
      w.seed = nextSeed;
      w.preset = targetPreset;
      rewireChunks();
      respawnForPreset(targetPreset);
      saveGame(w.seed, store, base, timeOfDay, w.preset);
      dirtySinceSave = false;
      lastSaveAt = performance.now();
    },
  };

  window.addEventListener('craftmine:export', () => {
    if (!sharedMode) {
      saveGame(w.seed, store, base, timeOfDay, w.preset);
      dirtySinceSave = false;
      lastSaveAt = performance.now();
    }
    const payload = JSON.stringify({
      seed: w.seed,
      preset: w.preset,
      diff: collectDiff(base, store),
      time: timeOfDay,
    });
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'world.json';
    a.click();
    URL.revokeObjectURL(url);
  });
  window.addEventListener('craftmine:import', ((e: Event) => {
    const text = (e as CustomEvent<{ text: string }>).detail?.text;
    if (typeof text !== 'string') return;
    const parsed = parseSave(text);
    if (!parsed) return;
    sharedMode = false;
    clearShareHash();
    timeOfDay = normalizeTime(parsed.time ?? timeOfDay);
    const nextPreset: WorldPresetId = parsed.preset ?? 'terrain';
    const fresh = generateWorld(nextPreset, parsed.seed);
    store.data.set(fresh.data);
    applyDiff(store, parsed.diff);
    base = fresh;
    w.seed = parsed.seed;
    w.preset = nextPreset;
    rewireChunks();
    respawnForPreset(nextPreset);
    saveGame(w.seed, store, base, timeOfDay, w.preset);
    dirtySinceSave = false;
    lastSaveAt = performance.now();
  }) as EventListener);
  window.addEventListener('craftmine:set-time', ((e: Event) => {
    const t = (e as CustomEvent<number>).detail;
    if (typeof t === 'number') {
      timeOfDay = normalizeTime(t);
      if (!sharedMode) saveGame(w.seed, store, base, timeOfDay, w.preset);
    }
  }) as EventListener);
  window.addEventListener('craftmine:toggle-cycle', ((e: Event) => {
    const paused = (e as CustomEvent<boolean>).detail;
    if (typeof paused === 'boolean') cyclePaused = paused;
  }) as EventListener);
  window.addEventListener('beforeunload', () => {
    if (!sharedMode && dirtySinceSave) saveGame(w.seed, store, base, timeOfDay, w.preset);
  });

  initHotbar();
  initHud();
  initMenu(w);

  const isLocked = (): boolean => document.pointerLockElement === canvas;

  const aimDir = new THREE.Vector3();
  function aimHit(): ReturnType<typeof raycastVoxel> {
    camera.getWorldDirection(aimDir);
    return raycastVoxel(
      store,
      { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      { x: aimDir.x, y: aimDir.y, z: aimDir.z },
      REACH,
    );
  }

  /** LMB: remove the targeted block unless bedrock or the y==0 floor. */
  function doBreak(): void {
    viewmodel.triggerBreakSwing();
    const hit = aimHit();
    if (!hit) return;
    if (hit.y === 0) return;
    const id = store.get(hit.x, hit.y, hit.z);
    if (id === 0 || id === BEDROCK_ID) return;
    store.set(hit.x, hit.y, hit.z, 0);
  }

  /** RMB: place the selected block against the targeted face. */
  function doPlace(): void {
    const hit = aimHit();
    if (!hit) return;
    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;
    if (store.get(tx, ty, tz) !== 0) return;
    const p = player.pos;
    if (placeIntersectsPlayer(tx, ty, tz, p.x, p.y, p.z)) return;
    store.set(tx, ty, tz, w.selectedBlock);
    viewmodel.triggerPlaceSwing();
  }

  const held = new Set<number>();
  let lastBreakAt = 0;
  let lastPlaceAt = 0;

  document.addEventListener('mousedown', (e) => {
    if (!isLocked()) return;
    if (e.button !== 0 && e.button !== 2) return;
    held.add(e.button);
    const now = performance.now();
    if (e.button === 0) {
      doBreak();
      lastBreakAt = now;
    } else {
      doPlace();
      lastPlaceAt = now;
    }
  });
  document.addEventListener('mouseup', (e) => {
    held.delete(e.button);
  });
  document.addEventListener('pointerlockchange', () => {
    if (!isLocked()) held.clear();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    viewmodel.resize(window.innerWidth, window.innerHeight);
  });

  const debugEl = document.getElementById('debug');
  let last = performance.now();
  let frames = 0;
  let lastFpsT = last;

  function frame(now: number): void {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    // Day/night: advance the clock and drive sun + sky.
    if (!cyclePaused) timeOfDay = advanceTime(timeOfDay, dt * 1000);
    const s = sampleDayNight(timeOfDay);

    const wasInTrain =
      w.preset === 'subway' &&
      isInsideTrain(player.pos.x, player.pos.y, player.pos.z, train.state.x);
    const trainDx = w.preset === 'subway' ? train.update(dt) : 0;
    const boatDelta = w.preset === 'harbor' ? harborProps.update(dt, s.daylight) : null;
    player.update(dt);
    if (w.preset === 'subway') {
      const prevX = player.pos.x;
      const prevY = player.pos.y;
      const prevZ = player.pos.z;
      const res = resolveTrainCollision(
        wasInTrain,
        player.pos,
        player.vel,
        train.state,
        trainDx,
        player.fly,
      );
      if (res.onGround) player.onGround = true;
      camera.position.x += player.pos.x - prevX;
      camera.position.y += player.pos.y - prevY;
      camera.position.z += player.pos.z - prevZ;
    }
    if (
      boatDelta &&
      isOnBoat(player.pos.x, player.pos.y, player.pos.z, harborProps.boatState)
    ) {
      const deckY = boatDeckY(harborProps.boatState);
      if (!player.fly && player.pos.y <= deckY && player.vel.y <= 0) {
        player.pos.y = deckY;
        player.vel.y = 0;
        player.onGround = true;
      }
      const rx = player.pos.x - boatDelta.prevX;
      const rz = player.pos.z - boatDelta.prevZ;
      const c = Math.cos(boatDelta.dyaw);
      const sn = Math.sin(boatDelta.dyaw);
      const nx = harborProps.boatState.x + rx * c + rz * sn;
      const nz = harborProps.boatState.z - rx * sn + rz * c;
      const moveX = nx - player.pos.x;
      const moveZ = nz - player.pos.z;
      player.pos.x = nx;
      player.pos.z = nz;
      camera.position.x += moveX;
      camera.position.z += moveZ;
      if (player.pos.y === deckY) {
        camera.position.y = player.pos.y + EYE_HEIGHT;
      }
    }

    // Hold-to-repeat edits (200ms) while the button is held + pointer locked.
    if (isLocked()) {
      if (held.has(0) && now - lastBreakAt >= REPEAT_MS) {
        doBreak();
        lastBreakAt = now;
      }
      if (held.has(2) && now - lastPlaceAt >= REPEAT_MS) {
        doPlace();
        lastPlaceAt = now;
      }
    }

    // Block highlight follows the camera ray.
    if (isLocked()) {
      const hit = aimHit();
      if (hit) {
        highlight.visible = true;
        highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      } else {
        highlight.visible = false;
      }
    } else {
      highlight.visible = false;
    }

    // Debounced autosave: at most once per second, only after edits (disabled in shared sandbox mode).
    // (Clock time is saved on set-time events, so the 1s loop skips it.)
    if (!sharedMode && dirtySinceSave && now - lastSaveAt > 1000) {
      saveGame(w.seed, store, base, timeOfDay, w.preset);
      dirtySinceSave = false;
      lastSaveAt = now;
    }

    {
      // Eased orbit: lingers at rise/set, sweeps fast at noon/midnight.
      // sunOrbitAngle(t) = 0 east-horizon, π/2 overhead, π west-horizon.
      const orbit = sunOrbitAngle(timeOfDay);
      sun.position.set(
        64 + Math.cos(orbit) * 90,
        // Clamp above the horizon: at night the dim light reads as moonlight.
        Math.max(8, Math.sin(orbit) * 90 + 10),
        64 + 20,
      );
      sun.intensity = s.sunIntensity;
      sun.color.setRGB(s.sunColor[0] / 255, s.sunColor[1] / 255, s.sunColor[2] / 255);
      hemi.intensity = s.hemiIntensity;
      if (w.preset === 'harbor' && camera.position.y < WATER_LEVEL_Y) {
        const d = 0.35 + 0.65 * s.daylight;
        bg.setRGB((16 * d) / 255, (62 * d) / 255, (104 * d) / 255);
        fog.color.copy(bg);
        fog.near = 2;
        fog.far = 34;
      } else {
        bg.setRGB(s.sky[0] / 255, s.sky[1] / 255, s.sky[2] / 255);
        fog.color.copy(bg);
        fog.near = 60;
        fog.far = 180;
      }
      sky.update(timeOfDay);
      viewmodel.setLighting(s.sunColor, s.sunIntensity, s.hemiIntensity);
    }

    // Apply any pending chunk remeshes (no-ops until edits exist).
    chunks.rebuildDirty();
    viewmodel.update(dt, player.walkBob);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(viewmodel.scene, viewmodel.camera);

    frames++;
    if (now - lastFpsT >= 500) {
      const fps = (frames * 1000) / (now - lastFpsT);
      frames = 0;
      lastFpsT = now;
      if (debugEl) {
        const p = player.pos;
        debugEl.textContent =
          `${fps.toFixed(0)} fps | ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)} | ${timeGlyph(timeOfDay)} ${formatTime(timeOfDay)}`;
      }
    }
  }
  requestAnimationFrame(frame);

  world = w;
  return world;
}
