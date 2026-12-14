import { setSensitivity, type World } from '../game';
import { WORLD_PRESETS, isWorldPresetId, type WorldPresetId } from '../voxel/presets';

export const SAVE_KEY = 'craftmine-v1';

let initialized = false;

function lockPointer(): void {
  const canvas = document.getElementById('game') as HTMLCanvasElement | null;
  try {
    const r = canvas?.requestPointerLock() as unknown as Promise<void> | undefined;
    r?.catch?.(() => {
      // Denied (permissions/headless); overlays still work.
    });
  } catch {
    // Headless / unsupported: overlays still work.
  }
}

function presetOptionsHtml(): string {
  return WORLD_PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
}

/**
 * Start overlay (title + preset + Play) and pause overlay (Resume / Preset /
 * seed+Regen / Export / Import / Clear Save / sensitivity). Task 10 wires
 * persistence: Export dispatches `craftmine:export`, Import dispatches
 * `craftmine:import` with `{ text }`.
 */
export function initMenu(world: World): void {
  if (initialized) return;
  initialized = true;

  let start = document.getElementById('startOverlay');
  if (!start) {
    start = document.createElement('div');
    start.id = 'startOverlay';
    start.className = 'overlay';
    start.innerHTML = `<div class="card"><h1>Craftmine</h1><label>Preset <select id="startPresetSelect">${presetOptionsHtml()}</select></label><button id="playBtn">Play</button></div>`;
    document.body.appendChild(start);
  }

  let pause = document.getElementById('pauseOverlay');
  if (!pause) {
    pause = document.createElement('div');
    pause.id = 'pauseOverlay';
    pause.className = 'overlay hidden';
    pause.innerHTML = `<div class="card">
<h1>Paused</h1>
<button id="resumeBtn">Resume</button>
<label>Preset <select id="presetSelect">${presetOptionsHtml()}</select></label>
<label>Seed <input id="seedInput" type="number" value="${world.seed}" /></label>
<button id="regenBtn">Regenerate</button>
<button id="exportBtn">Export JSON</button>
<label class="file">Import JSON <input id="importInput" type="file" accept="application/json" /></label>
 <button id="clearBtn">Clear Save</button>
<label>Sensitivity <input id="sensInput" type="range" min="0.0005" max="0.01" step="0.0005" value="0.0025" /></label>
<label>Time <button id="noonBtn">Noon</button> <button id="sunsetBtn">Sunset</button> <button id="midnightBtn">Mid</button></label>
<label><input id="cycleBox" type="checkbox" checked /> Day/night cycle</label>
</div>`;
    document.body.appendChild(pause);
  }
  const startEl = start;
  const pauseEl = pause;

  const playBtn = document.getElementById('playBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const startTitle = document.getElementById('startTitle');
  const startNotice = document.getElementById('startNotice');
  const startPresetLabel = document.getElementById('startPresetLabel');
  const startPresetSelect = document.getElementById('startPresetSelect') as HTMLSelectElement | null;
  const presetSelect = document.getElementById('presetSelect') as HTMLSelectElement | null;
  const shareBtn = document.getElementById('shareBtn');
  const saveLocalBtn = document.getElementById('saveLocalBtn');
  const shareStatus = document.getElementById('shareStatus');
  const seedInput = document.getElementById('seedInput') as HTMLInputElement | null;
  const regenBtn = document.getElementById('regenBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importInput = document.getElementById('importInput') as HTMLInputElement | null;
  const clearBtn = document.getElementById('clearBtn');
  const sensInput = document.getElementById('sensInput') as HTMLInputElement | null;
  const noonBtn = document.getElementById('noonBtn');
  const sunsetBtn = document.getElementById('sunsetBtn');
  const midnightBtn = document.getElementById('midnightBtn');
  const cycleBox = document.getElementById('cycleBox') as HTMLInputElement | null;

  const setShareStatus = (msg: string, warn = false): void => {
    if (!shareStatus) return;
    shareStatus.textContent = msg;
    shareStatus.classList.toggle('warn', warn);
    shareStatus.classList.toggle('hidden', msg === '');
  };

  const syncSharedUi = (): void => {
    if (world.isShared()) {
      if (startTitle) startTitle.textContent = 'Shared World';
      startPresetLabel?.classList.add('hidden');
      saveLocalBtn?.classList.remove('hidden');
    } else {
      if (startTitle) startTitle.textContent = 'Craftmine';
      startPresetLabel?.classList.remove('hidden');
      saveLocalBtn?.classList.add('hidden');
    }
  };

  if (world.shareError && startNotice) {
    startNotice.textContent = world.shareError;
    startNotice.classList.add('warn');
    startNotice.classList.remove('hidden');
  }

  const syncPresets = (preset: WorldPresetId): void => {
    if (startPresetSelect) startPresetSelect.value = preset;
    if (presetSelect) presetSelect.value = preset;
  };
  syncPresets(world.preset);
  syncSharedUi();
  if (seedInput) seedInput.value = String(world.seed);

  const applyPreset = (raw: string): void => {
    if (!isWorldPresetId(raw)) return;
    const seed = Number(seedInput?.value ?? world.seed);
    world.regen(Number.isFinite(seed) ? Math.floor(seed) : world.seed, raw);
    syncPresets(world.preset);
    syncSharedUi();
    setShareStatus('');
  };

  startPresetSelect?.addEventListener('change', () => applyPreset(startPresetSelect.value));
  presetSelect?.addEventListener('change', () => applyPreset(presetSelect.value));

  shareBtn?.addEventListener('click', () => {
    void world.createShareUrl().then(async (res) => {
      if (!res.ok) {
        const kb = Math.ceil(res.length / 1024);
        const limitKb = Math.round(res.limit / 1024);
        setShareStatus(
          `World too large for URL (${kb} KB > ${limitKb} KB). Use Export JSON instead.`,
          true,
        );
        return;
      }
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(res.url);
          copied = true;
        }
      } catch {
        // Fallback below.
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = res.url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        document.body.removeChild(ta);
      }
      if (copied) {
        setShareStatus(`Copied! (${res.blockCount} edited blocks)`);
      } else {
        setShareStatus(`Share URL ready (${res.blockCount} blocks). Copy from address bar.`, true);
        history.replaceState(null, '', res.url);
      }
    });
  });

  saveLocalBtn?.addEventListener('click', () => {
    world.saveToLocal();
    syncSharedUi();
    setShareStatus('Saved to local storage!');
  });

  playBtn?.addEventListener('click', () => {
    startEl.classList.add('hidden');
    lockPointer();
  });
  resumeBtn?.addEventListener('click', () => lockPointer());
  regenBtn?.addEventListener('click', () => {
    const seed = Number(seedInput?.value ?? world.seed);
    const chosen = presetSelect?.value;
    const nextPreset = isWorldPresetId(chosen) ? chosen : world.preset;
    if (Number.isFinite(seed)) {
      world.regen(Math.floor(seed), nextPreset);
      syncPresets(world.preset);
      syncSharedUi();
      setShareStatus('');
    }
  });
  exportBtn?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('craftmine:export'));
  });
  importInput?.addEventListener('change', () => {
    const file = importInput.files?.[0];
    if (!file) return;
    void file.text().then((text) => {
      window.dispatchEvent(new CustomEvent('craftmine:import', { detail: { text } }));
    });
    importInput.value = '';
  });
  clearBtn?.addEventListener('click', () => {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Storage unavailable; nothing to clear.
    }
  });
  sensInput?.addEventListener('input', () => {
    const v = Number(sensInput.value);
    if (Number.isFinite(v)) setSensitivity(v);
  });
  const setTime = (t: number): void => {
    window.dispatchEvent(new CustomEvent('craftmine:set-time', { detail: t }));
  };
  noonBtn?.addEventListener('click', () => setTime(0.25));
  sunsetBtn?.addEventListener('click', () => setTime(0.5));
  midnightBtn?.addEventListener('click', () => setTime(0.75));
  cycleBox?.addEventListener('change', () => {
    window.dispatchEvent(
      new CustomEvent('craftmine:toggle-cycle', { detail: !cycleBox.checked }),
    );
  });

  // Esc unlock shows pause; re-lock hides menus.
  let started = false;
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement != null;
    if (locked) {
      started = true;
      startEl.classList.add('hidden');
      pauseEl.classList.add('hidden');
    } else if (started) {
      pauseEl.classList.remove('hidden');
    }
  });
}
