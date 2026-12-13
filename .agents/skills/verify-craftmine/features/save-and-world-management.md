# Save and world management

Save and world management lets a player switch presets, regenerate the world from a custom seed, persist `{ seed, diff, time, preset }` across reloads via `localStorage`, recover cleanly from corrupt saved data, export/import `world.json`, and clear saved data.

## Sub-features

- `corrupt-save-recovery` detects invalid JSON or unknown `preset` values in `craftmine-v1` on boot, backs up the raw string to `craftmine-bak`, clears `craftmine-v1`, and boots a clean default world.
- `save-reload` restores a persisted `{ seed, diff, time?, preset? }` from `craftmine-v1` across page reloads and spawns at the preset's landing point.
- `preset-and-seed-regen` regenerates terrain immediately when changing `#startPresetSelect` (no Pointer Lock needed) or `#presetSelect`, or when clicking `#regenBtn` with `#seedInput`, persisting the new `seed` and `preset`.
- `export-import-json` exports `{ seed, preset, diff, time }` as `world.json` via `#exportBtn` and restores it via `#importInput`.
- `clear-save` deletes `craftmine-v1` via `#clearBtn`.

## How to get to it (user POV)

- Boot with an existing or corrupt `craftmine-v1` save in `localStorage`.
- On `#startOverlay`, choose a preset from `#startPresetSelect` to regenerate and save immediately.
- While playing with Pointer Lock active, press `Esc` to open `#pauseOverlay` and use `#presetSelect`, `#seedInput` + `#regenBtn`, `#exportBtn`, `#importInput`, or `#clearBtn`.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` starts empty.

- **Prove corrupt-save recovery.** Seed corrupt JSON via `verify-craftmine browser set-storage --key "craftmine-v1" --value "{corrupt-json"`, then run `verify-craftmine browser reload`. Run `verify-craftmine browser storage --key "craftmine-bak" --path docs/evidence/<run>/backup.json` and `verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/cleared.json`. `craftmine-bak` equals `"{corrupt-json"`, `craftmine-v1` is `null`, and the world renders with `#startError` absent and `#debug` ticking.
- **Prove start-overlay preset save & reload.** Run `verify-craftmine browser fill --selector "#startPresetSelect" --value "subway"`, run `verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/subway-save.json` (contains `"preset":"subway"`), then `verify-craftmine browser reload` and `verify-craftmine browser snapshot`. `startPreset` is `"subway"` and `#debug` shows West Station spawn near `27.5 16.0 64.5`.
- **Prove full save reload (seed + preset + time).** Seed `{"seed":4242,"preset":"harbor","diff":{},"time":0.25}` via `verify-craftmine browser set-storage --key "craftmine-v1" --value '{"seed":4242,"preset":"harbor","diff":{},"time":0.25}'`, run `verify-craftmine browser reload`, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/reloaded-save.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/reloaded-save.png`. `startPreset` is `"harbor"`, `#debug` shows noon (`☀ 12:00`+) at pier spawn (`88.5 17.0 64.5`), and `craftmine-v1` remains intact.
- **Pause-menu controls (`#presetSelect`, `#seedInput` + `#regenBtn`, `#importInput`, `#clearBtn`).** Click `#playBtn` to acquire Pointer Lock, then press `Escape` to open `#pauseOverlay`. If `pauseOverlayHidden` becomes `false`, test `#presetSelect`, `#seedInput` + `#regenBtn`, `#importInput`, and `#clearBtn` and verify `craftmine-v1` after each action; if headless Chrome does not trigger `pointerlockchange` on synthetic `Escape`, report pause-menu entry as a stand-in gap rather than mutating DOM classes.

## Gotchas

- `Clear Save` deletes `craftmine-v1` immediately but does not rebuild live terrain until reload or `Regenerate`.
- `parseSave()` rejects unknown `preset` strings (anything outside `terrain`, `subway`, `harbor`, `flat`), triggering the same `craftmine-bak` recovery path as corrupt JSON.
- `craftmine:import` updates the live world and `craftmine-v1`, but does not re-sync `#seedInput`, `#startPresetSelect`, or `#presetSelect` DOM values until reload.
- `index.html` static `#pauseOverlay` omits `#noonBtn`, `#sunsetBtn`, `#midnightBtn`, and `#cycleBox` (those exist only in `src/ui/menu.ts`'s fallback template).
