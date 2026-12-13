---
name: verify-craftmine
description: "Launch, health-check, drive, and collect reproducible E2E verification evidence for Craftmine (Vite + TypeScript + Three.js WebGL voxel sandbox) using an isolated Vite server and headless Chrome CDP harness. Use when proving Craftmine WebGL boot, HUD/hotbar, movement/flight, save persistence, or UI changes end to end."
---

# Verify Craftmine

This skill drives the real **Craftmine** browser SPA (`index.html`, `canvas#game`, Three.js WebGL renderer, HUD/overlays, `localStorage` save diff) through a zero-dependency Node.js 22 + Chrome DevTools Protocol (CDP) helper at [scripts/verify-craftmine](scripts/verify-craftmine).

Every run is isolated on ephemeral Vite + CDP ports with a disposable Chrome profile (`localStorage` starts empty). Cleanup kills only the PIDs started by that run and never deletes captured evidence.

---

## Prerequisites

- Dependencies installed (`npm ci` if `node_modules/` is missing).
- Node.js 22+ (`node -v`) with native `fetch` and `WebSocket`.
- Chrome/Chromium binary (auto-detected from `CHROME_BIN`, `/opt/google/chrome/google-chrome`, `google-chrome`, or `chromium`).

Optional pre-flight static/unit check:
```bash
./node_modules/.bin/tsc --noEmit && npm test && npm run build
```

---

## Launch

Start an isolated Craftmine instance (Vite + headless Chrome with SwiftShader WebGL):

```bash
.agents/skills/verify-craftmine/scripts/verify-craftmine launch
```

Options:
- `--mode dev|preview` (default `dev`; use `preview` after `npm run build` to verify the production `./dist` bundle)
- `--port <port>` (optional; defaults to an ephemeral free TCP port on `127.0.0.1`)
- `--run-dir <dir>` (optional; defaults to `/tmp/craftmine-verify-<pid>-<ts>`)

**Operational readiness** (enforced automatically by `launch` before returning `0`):
1. Vite answers HTTP `200` on `/`.
2. Headless Chrome connects over CDP and loads `/`.
3. `#startError` is absent (WebGL initialized cleanly).
4. `#hotbar .slot` has 9 rendered slots.
5. `#debug` displays a live `<fps> fps | <x> <y> <z> | <glyph> <HH:MM>` reading (proving the `requestAnimationFrame` loop and Three.js renderer are running).

`launch` writes `manifest.json` and `.pids` inside the run directory and stores the active run path at `/tmp/craftmine-verify-current.json` (or pass `--run-dir <dir>` to every command for concurrent runs).

---

## Doctor

Run this read-only check before driving features or whenever anything looks off:

```bash
.agents/skills/verify-craftmine/scripts/verify-craftmine doctor
```

`doctor` verifies:
- Both recorded PIDs (Vite and Chrome) are alive and owned by this run.
- Vite responds HTTP `200` at the manifest URL.
- Chrome CDP target is reachable.
- `#startError` is absent, `#hotbar .slot` count is `9`, and `#debug` is ticking.
- Reports `pointerLocked` state and current `localStorage` keys (`craftmine-v1`, `craftmine-bak`).

Exits `0` only when the instance is healthy and ready to drive.

---

## Drive

Drive Craftmine through real browser inputs using `verify-craftmine browser <subcommand>`:

```bash
# Capture structured DOM/HUD/storage state
.agents/skills/verify-craftmine/scripts/verify-craftmine browser snapshot --path docs/evidence/<run>/boot.dom.json

# Capture WebGL canvas + HUD PNG screenshot
.agents/skills/verify-craftmine/scripts/verify-craftmine browser screenshot --path docs/evidence/<run>/boot.png

# Click a visible DOM element via real mouse events
.agents/skills/verify-craftmine/scripts/verify-craftmine browser click --selector "#playBtn"

# Press or hold a keyboard key (DOM KeyboardEvent.code values: KeyW, KeyF, KeyH, Digit5, Space, ShiftLeft, Escape)
.agents/skills/verify-craftmine/scripts/verify-craftmine browser press --key "KeyH"
.agents/skills/verify-craftmine/scripts/verify-craftmine browser hold --key "KeyW" --ms 600

# Fill an input and dispatch input + change events
.agents/skills/verify-craftmine/scripts/verify-craftmine browser fill --selector "#seedInput" --value "4242"

# Upload a JSON save file to #importInput
.agents/skills/verify-craftmine/scripts/verify-craftmine browser upload --selector "#importInput" --file /tmp/world.json

# Reload the page and wait for operational readiness
.agents/skills/verify-craftmine/scripts/verify-craftmine browser reload

# Read localStorage key (read-only) and optionally save to a file
.agents/skills/verify-craftmine/scripts/verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/storage.json

# Seed a localStorage fixture (e.g. corrupt JSON recovery test)
.agents/skills/verify-craftmine/scripts/verify-craftmine browser set-storage --key "craftmine-v1" --value "{corrupt"
```

### Pointer Lock behavior

- **Chrome `--headless=new` acquires real Pointer Lock** when clicking `#playBtn` via CDP (`pointerLocked: true`).
- **While unlocked (`pointerLocked: false`):** `#startOverlay`/`#playBtn`, `#help` (`KeyH`), clicking `#hotbar` slots, `Digit1`–`Digit9`, `WASD`/`Space`/`KeyF`/`ShiftLeft`, and `#pauseOverlay` controls all work via DOM/keyboard events.
- **While locked (`pointerLocked: true`):** Mouse clicks route to `canvas#game` (LMB breaks blocks, RMB places blocks, wireframe highlight renders, `mousemove` rotates camera, `wheel` cycles hotbar). Clicking a `#hotbar` slot while locked will break a block instead of switching slots — use `Digit1`–`Digit9` while locked, or unlock with `Escape` first.
- Never bypass a user path with internal setters or synthetic `craftmine:*` events and claim the UI was verified. If a browser environment denies Pointer Lock (`pointerLocked: false` after clicking `#playBtn`), report pointer-lock-gated steps as **unverified (stand-in gap)**.

---

## Evidence

Store proof artifacts in a persistent directory outside the disposable run directory, e.g.:
`docs/evidence/<feature-or-run>/`

Proof standards:
- Exercise the real user path; capture **both the action and the resulting state** (e.g., before/after `#debug` snapshots and screenshots).
- Verify side effects alongside visuals (`localStorage` readback + `reload` to prove persistence; `craftmine-bak` inspection for corrupt-save recovery).
- Check that no uncaught page errors or `#startError` occurred.
- Always list **stand-in gaps** explicitly (e.g., SwiftShader software WebGL vs. hardware GPU; headless Pointer Lock limitation).

---

## Cleanup

Tear down only the processes and disposable scratch directory created by the run:

```bash
.agents/skills/verify-craftmine/scripts/verify-craftmine cleanup
```

Rules:
- Kills **only** PIDs listed in `<run-dir>/.pids` (never `pkill vite` or `pkill chrome`).
- Deletes `<run-dir>` (temporary Chrome profile, logs, manifest).
- **Never** deletes `docs/evidence/` or any captured proof files.
- Always run `cleanup` after failed runs too so no orphan Vite/Chrome processes or ports remain.

---

## Feature Map

See [features/README.md](features/README.md) for the maintained user-facing journeys:
- [Boot, HUD, and movement](features/boot-hud-and-movement.md)
- [Hotbar and block editing](features/hotbar-and-block-editing.md)
- [Preset worlds](features/preset-worlds.md)
- [Save and world management](features/save-and-world-management.md)
- [Day/night cycle and sky](features/day-night-cycle.md)
