---
name: create-verification-skill
description: "Generate or update a project-local verification skill (`verify-craftmine`) that launches, drives, and captures reproducible E2E evidence for Craftmine (Vite + TypeScript + Three.js WebGL voxel sandbox, HUD/hotbar/menus, pointer-lock FPS controls, localStorage diff save, and Export/Import JSON). Use for /create-verification-skill, \"make a control skill for this repo\", or when proving Craftmine UI/WebGL/save behavior end to end."
---

# Create a Verification Skill (Craftmine Edition)

Every serious project needs a scripted, reproducible way to drive the real app and prove behavior from a user's perspective: launch it cleanly, exercise features the way a player does, verify real side effects, and capture evidence.

This skill generates and proves a project-local verification skill (`.agents/skills/verify-craftmine/`) tailored to **Craftmine**:
- **Frontend SPA (`index.html`, `src/main.ts`, `src/game.ts`, `src/style.css`)** — Vite 5 + TypeScript 5 + Three.js WebGL renderer (`canvas#game`) with plain HTML/CSS HUD and overlays (no UI framework, no backend).
- **Voxel engine (`src/voxel/`)** — `VoxelStore` (`128×48×128` `Uint8Array`), seeded `worldgen.ts`, face-culled `16×16` `ChunkManager`/`mesher.ts`, and `atlas.ts` (compositing `assets/minecraft/textures/block/*.png` with procedural fallback).
- **Player & Controls (`src/player/`)** — `PlayerController` (pointer-lock mouse look, `WASD`, `Space` jump, `Control` sprint, `F` fly, `Shift` descend), AABB `physics.ts`, and DDA `raycast.ts` (LMB break, RMB place, wireframe highlight).
- **UI (`src/ui/`)** — `#hud`/`#debug` (FPS, XYZ, clock), `#crosshair`, 9-slot `#hotbar` (`1`–`9` / wheel), `#help` (`H`), `#startOverlay` (`#playBtn`), and `#pauseOverlay` (`#resumeBtn`, `#seedInput`, `#regenBtn`, `#exportBtn`, `#importInput`, `#clearBtn`, `#sensInput`).
- **Persistence & World (`src/save/storage.ts`, `src/world/`)** — `localStorage` sparse diff save (`craftmine-v1`, corrupt backup `craftmine-bak`), `world.json` Export/Import, and `daynight.ts`/`sky.ts` 20-minute cycle.

Write the generated skill for the next agent reading it cold mid-task, not as a tutorial for a human.

---

## 1. Interview the Repo, Not the User

Inspect `package.json`, `vite.config.ts`, `index.html`, `src/`, `tests/`, and `docs/plans/2026-09-26-craftmine-design.md` before asking the user anything:

- **Surface:** Primary surface is the browser WebGL SPA (`canvas#game` + DOM HUD/overlays). Secondary observable surfaces are `localStorage` (`craftmine-v1`, `craftmine-bak`), downloaded/uploaded `world.json` files, browser console output (`craftmine boot`), and the Vitest unit suite (`npm test` covering `atlas`, `daynight`, `mesher`, `physics`, `raycast`, `sky`, `smoke`, `storage`, `store`, `worldgen`).
- **Run:** Prefer the repo's own scripts:
  - Dev server: `npm run dev -- --port <port> --strictPort` (default port `5173` in `vite.config.ts`).
  - Production build & preview: `npm run build` (`tsc && vite build`, output `./dist` matching `wrangler.json`) and `npm run preview -- --port <port> --strictPort`.
  - No backend, database, or auth is required; block textures load from `assets/minecraft/textures/block/*.png` (falling back to procedural tiles in `src/voxel/atlas.ts`).
- **Drive:** Prefer real browser automation (Playwright/Chromium or CDP browser harness) with WebGL enabled (in headless Linux, launch Chromium with `--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`). Use stable DOM handles (`#playBtn`, `#resumeBtn`, `#seedInput`, `#regenBtn`, `#exportBtn`, `#importInput`, `#clearBtn`, `#sensInput`, `#hotbar .slot[data-block="1..9"]`, `#debug`, `#help`, `#startOverlay`, `#pauseOverlay`, `#startError`) and real keyboard/mouse inputs rather than pixel coordinates.
- **Observe:** Identify every artifact needed to prove behavior:
  - Visual & DOM: full-page screenshots showing the WebGL terrain, `#hotbar`, `#debug` telemetry (`<fps> fps | <x> <y> <z> | <glyph> <HH:MM>`), and active overlays; DOM/ARIA snapshots; console logs with zero uncaught errors or `#startError`.
  - Persistence & side effects: `localStorage.getItem('craftmine-v1')` (seed, sparse `diff`, `time`), `localStorage.getItem('craftmine-bak')` on corrupt-save recovery, exported `world.json` schema validation, and post-reload state confirmation.
  - Pure logic / build checks: `npx tsc --noEmit`, `npm test`, `npm run build` exit codes.
- **Isolate:** Always run verification against an ephemeral Vite port (`--port <ephemeral> --strictPort`) and a fresh, isolated browser context (empty `localStorage`) so parallel runs never collide with a developer's `localhost:5173` server or overwrite their `craftmine-v1` save.

If the current checkout does not typecheck, pass `npm test`, or boot `canvas#game` without `#startError`, fix or report the exact blocker first — never generate a skill against a broken base.

---

## 2. Generate the Verification Skill (`verify-craftmine`)

Create `.agents/skills/verify-craftmine/SKILL.md` with YAML frontmatter (`name: verify-craftmine` and a `description` naming Craftmine, its WebGL browser surface, and when to reach for it) and these concrete, zero-placeholder sections:

- **Launch:** Exact command to start Vite (`npm run dev -- --port <port> --strictPort` or `npm run preview` after `npm run build`) and record its PID in a run-scoped `.pids` file, paired with a fresh browser context (empty `localStorage`). Define **ready** operationally — not just HTTP `200`:
  1. Page loads with `craftmine boot` in console and zero uncaught page errors.
  2. `#startError` does not exist (WebGL initialized cleanly).
  3. `#hotbar .slot` has 9 slots rendered.
  4. `#debug` updates within ~1s with valid `fps | x y z | glyph HH:MM` text (proving the `requestAnimationFrame` loop and Three.js renderer are running).
  Include teardown.
- **Doctor:** One read-only check that answers "is this instance worth driving?" — Vite PID alive and owned by this run, port responding `200`, WebGL canvas active (`#startError` absent), `#debug` ticking, and `localStorage` matching the expected clean or seeded state.
- **Drive:** Harness recipes using real Craftmine selectors, keyboard codes (`KeyW`, `KeyA`, `KeyS`, `KeyD`, `Space`, `KeyF`, `KeyH`, `Digit1`–`Digit9`), and file inputs (`#importInput`). Explicitly document the **Pointer Lock boundary**:
  - Works without Pointer Lock: `#playBtn`, `#startOverlay`, `#help` (`H`), `#hotbar` click & `1`–`9`, `WASD`/`Space`/`F`/`Shift` movement, `#debug` telemetry, and pause menu controls when visible.
  - Gated on `document.pointerLockElement === canvas`: `mousemove` camera look, `wheel` hotbar cycling, LMB block break, RMB block place, target wireframe highlight, and `Esc` unlocking to reveal `#pauseOverlay`.
  - Never use internal setters or synthetic `window` custom events (`craftmine:*`) as a substitute for a real user path when proving UI controls.
- **Evidence:** Name the persistent evidence location (e.g., `docs/evidence/<run-id>/`) and state proof standards:
  - Exercise the real user path; capture both the action and the resulting state (before/after `#debug` coordinates or screenshot, plus `localStorage` / `world.json` readback).
  - Verify side effects alongside visuals (e.g., reload the page after save/import/regen to prove persistence, inspect `craftmine-bak` after corrupt save recovery).
  - If headless Chromium cannot acquire real Pointer Lock, report pointer-lock-gated checks as **unverified in headless (stand-in gap)** — never silently fake pointer lock and claim real browser proof.
- **Cleanup:** Kill **only** PIDs recorded in the run's `.pids` file (never `pkill vite` or `pkill node`). Remove temporary scratch files and browser profiles, **never** delete the captured evidence directory.
- **Helpers:** Any helper script shipped under `.agents/skills/verify-craftmine/scripts/` must be executable (`chmod +x`) with its exact subcommands documented in `SKILL.md`.

---

## 3. Seed the Feature Map

Create `.agents/skills/verify-craftmine/features/README.md` plus one feature file per user-facing feature (start with the top 3–5 core Craftmine journeys):
- Boot, HUD & Help Overlay (`#startOverlay`, `#playBtn`, `#debug`, `#hotbar`, `#help`)
- Movement, Jumping & Flight (`WASD`, `Space`, `Control` sprint, `F` fly, `Shift` descend, AABB collision)
- Hotbar & Block Editing (`1`–`9`, wheel, LMB break / bedrock guard, RMB place / player AABB guard, wireframe highlight)
- World Regeneration & Save Persistence (`#seedInput` + `#regenBtn`, `localStorage` `craftmine-v1` autosave & reload, corrupt save backup to `craftmine-bak`, `#exportBtn` / `#importInput` `world.json`, `#clearBtn`)
- Day/Night Cycle & Sky (HUD clock progression, sun/moon/stars lighting)

Follow the exact shape in [`references/feature-map-example/`](references/feature-map-example/):
- H1 title + one-paragraph user-POV summary.
- Exactly four H2 sections in order:
  1. `Sub-features`
  2. `How to get to it (user POV)`
  3. `Driving it with <harness>` (starting with `Preconditions:`)
  4. `Gotchas`
- If a feature or control is missing from `index.html` or blocked by a precondition (for example, `#noonBtn`/`#sunsetBtn`/`#midnightBtn`/`#cycleBox` exist only in `src/ui/menu.ts`'s fallback template and not in static `index.html`), report the failure honestly and document it under `Gotchas` — never weaken the journey to make it pass.

---

## 4. Prove the Generated Skill Before Handing It Over

Execute the generated `verify-craftmine` skill end to end at least once:
1. Run **Launch** on an ephemeral port with a fresh browser context.
2. Run **Doctor** and confirm Vite, WebGL, and `#debug` are healthy.
3. **Drive** at least one mapped feature end to end through the real harness.
4. Capture its proof artifacts into the named evidence directory.
5. Run **Cleanup** (and also run Cleanup after any failed iteration so no orphan Vite/browser processes or ports are left behind).
6. Confirm after Cleanup that spawned PIDs are gone **and** all proof artifacts still exist and are non-empty.
7. Explicitly list any **stand-in gaps** (e.g., SwiftShader software WebGL vs. hardware GPU, or headless Chromium Pointer Lock limitations) so unverified paths stay visible.

---

## 5. Offer the Maintenance Loop

Point the user at `/maintain-verification-skill` (or updating `.agents/skills/verify-craftmine/features/` alongside feature PRs) to keep the feature map honest as Craftmine evolves. Suggest a cadence only if they ask.
