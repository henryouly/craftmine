# Save and world management

Save and world management lets a player persist world state across reloads via `localStorage`, recover cleanly from corrupt saved data, regenerate the world from a custom seed, export/import `world.json`, and clear saved data.

## Sub-features

- `corrupt-save-recovery` detects invalid JSON in `craftmine-v1` on boot, backs it up to `craftmine-bak`, clears `craftmine-v1`, and boots a clean world.
- `save-reload` restores a persisted `{ seed, diff, time }` from `craftmine-v1` across page reloads.
- `seed-regen` regenerates terrain from `#seedInput` via `#regenBtn` and persists the new seed.
- `export-import-json` exports `world.json` via `#exportBtn` and restores it via `#importInput`.
- `clear-save` deletes `craftmine-v1` via `#clearBtn`.

## How to get to it (user POV)

- Boot with an existing or corrupt `craftmine-v1` save in `localStorage`.
- While playing with Pointer Lock active, press `Esc` to open the `Paused` overlay (`#pauseOverlay`) and use `Seed` + `Regenerate`, `Export JSON`, `Import JSON`, or `Clear Save`.

## Driving it with verify-craftmine

Preconditions:

- `verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` starts empty.

- **Prove corrupt-save recovery.** Seed corrupt JSON via `verify-craftmine browser set-storage --key "craftmine-v1" --value "{corrupt-json"`, then run `verify-craftmine browser reload`. Run `verify-craftmine browser storage --key "craftmine-bak" --path docs/evidence/<run>/backup.json` and `verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/cleared.json`. `craftmine-bak` equals `"{corrupt-json"`, `craftmine-v1` is `null`, and the world renders with `#startError` absent and `#debug` ticking.
- **Prove valid save reload.** Seed a valid save `{"seed":4242,"diff":{},"time":0.25}` via `verify-craftmine browser set-storage --key "craftmine-v1" --value '{"seed":4242,"diff":{},"time":0.25}'`, run `verify-craftmine browser reload`, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/reloaded-save.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/reloaded-save.png`. `#debug` shows noon clock (`☀ 12:00` or just past `12:00`) and `craftmine-v1` remains intact.
- **Pause-menu controls (`seed-regen`, `export-import-json`, `clear-save`).** Enter `#pauseOverlay` via `Play` -> Pointer Lock -> `Escape`. If `pointerLocked` is `false` in headless Chrome (so `Escape` cannot open `#pauseOverlay`), report the pause-menu entry point as **unverified in headless (stand-in gap: Pointer Lock required to open `#pauseOverlay` via `Esc`)** rather than mutating DOM classes.

## Gotchas

- `Clear Save` deletes `craftmine-v1` immediately but does not rebuild the live terrain until reload or `Regenerate`.
- In `src/ui/menu.ts`, `#pauseOverlay` only opens on `pointerlockchange` after `started === true` (i.e. Pointer Lock was previously acquired).
- `index.html` static `#pauseOverlay` does not include the time buttons (`#noonBtn`, `#sunsetBtn`, `#midnightBtn`, `#cycleBox`) that exist in `src/ui/menu.ts`'s fallback HTML.
