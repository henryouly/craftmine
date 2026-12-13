# Craftmine Feature Map

Maintained user-facing verification map for Craftmine. Drive every journey through `.agents/skills/verify-craftmine/scripts/verify-craftmine`.

## Harness conventions

- Treat every command as literal. Keep quoted selectors, keys, and flags unchanged.
- Run `verify-craftmine launch` and `verify-craftmine doctor` before driving any feature.
- Store proof artifacts outside the disposable run directory (e.g., `docs/evidence/<run-id>/`).
- Always run `verify-craftmine cleanup` after a run (even on failure); cleanup never deletes `docs/evidence/`.

## Proof and skip reporting

- Capture both the user action and the resulting state (before/after `#debug` snapshot + WebGL screenshot).
- Verify side effects alongside visuals (`localStorage` readback + page reload for persistence; `craftmine-bak` for corrupt-save recovery).
- Report any pointer-lock-gated step that headless Chrome cannot execute as an **unverified stand-in gap** with the exact unmet precondition — never fake Pointer Lock or weaken a journey.

## Feature entry contract

Each feature file has an H1 title, a one-paragraph user-POV summary, and exactly four H2 sections in order:
1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with verify-craftmine` (starting with `Preconditions:`)
4. `Gotchas`

## Features

- [Boot, HUD, and movement](./boot-hud-and-movement.md) covers WebGL startup, first-person viewmodel, start overlay, help card, hotbar selection, walking/bobbing, jumping, flight, and harbor swimming.
- [Hotbar and block editing](./hotbar-and-block-editing.md) covers hotbar slot selection, 3D held block syncing, break/place swing animations, wireframe target highlight, block breaking, and placement.
- [Preset worlds](./preset-worlds.md) covers switching between `Wilderness (Seeded)`, `Subway Station` (two stations + moving shuttle train), `Harbor & Lighthouse` (ocean, swimming, sailboat, striped lighthouse), and `Superflat`.
- [Save and world management](./save-and-world-management.md) covers preset & seed regeneration, `localStorage` persistence across reloads, corrupt-save backup, JSON export/import, and clearing saves.
- [Day/night cycle and sky](./day-night-cycle.md) covers the 20-minute HUD clock progression, sky/viewmodel/ocean lighting transitions, and pause-menu time controls.
