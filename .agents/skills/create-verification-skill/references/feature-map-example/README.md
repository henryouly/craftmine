# Craftmine Feature Map (Example)

This example shows the structure of `.agents/skills/verify-craftmine/features/`. Every feature file describes a user-facing Craftmine journey, the exact harness commands to drive it, and the observable proof required.

## Harness conventions

- Treat every command as literal. Keep quoted selectors, keys, and flags unchanged.
- Run browser actions through `verify-craftmine browser` against the run's isolated Vite URL (never hardcode a shared developer session on `5173` without checking ownership).
- Run `verify-craftmine doctor` before driving any feature.
- Restore or discard disposable browser storage during cleanup. Never remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI/WebGL proof includes a screenshot (with `#debug` telemetry and `#hotbar` visible), a DOM/ARIA snapshot, and a zero-error console check.
- Persistence proof includes a read-only second view of the stored value (`localStorage` `craftmine-v1` / `craftmine-bak` or exported `world.json`) plus a page reload confirming the state survived.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable or headless-blocked path (such as real Pointer Lock in headless Chromium) with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with <harness>` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Boot, HUD, and movement](./boot-hud-and-movement.md) covers initial WebGL boot, start overlay dismissal, hotbar selection, help overlay toggle, and player movement/flight.
- [Save and world management](./save-and-world-management.md) covers seed regeneration, `localStorage` persistence across reloads, JSON export/import, and clearing saves.
