# Save and world management

Save and world management lets a player regenerate the world from a custom seed, persist world state across reloads via `localStorage`, export and re-import a `world.json` snapshot, and clear saved data.

## Sub-features

- `seed-regen` generates a deterministic world from a user-entered seed and respawns the player at center.
- `save-persist` saves the active seed, sparse voxel diff, and time of day to `localStorage` (`craftmine-v1`) and restores them on reload.
- `export-json` downloads the current world snapshot as `world.json`.
- `import-json` loads a valid `world.json` file, rebuilds terrain, and persists it.
- `clear-save` removes `craftmine-v1` from `localStorage`.

## How to get to it (user POV)

- While playing with pointer lock active, press `Esc` to unlock the mouse and open the `Paused` overlay (`#pauseOverlay`).
- Enter a number in `Seed` (`#seedInput`) and choose `Regenerate` (`#regenBtn`).
- Choose `Export JSON` (`#exportBtn`) to download `world.json`.
- Choose `Import JSON` (`#importInput`) and select a `.json` world file.
- Choose `Clear Save` (`#clearBtn`) to delete the saved world from `localStorage`.

## Driving it with verify-craftmine

Preconditions:

- Craftmine is healthy at the run's isolated URL and `verify-craftmine doctor` passes.
- The `Paused` overlay (`#pauseOverlay`) is open (entered via `Play` -> pointer lock -> `Esc`; if headless Chromium cannot acquire Pointer Lock to trigger `Esc`, report the entry point as blocked rather than mutating DOM classes directly).
- Browser `localStorage` starts empty.

- **Regenerate with custom seed.** Fill `Seed` with `4242` and choose `Regenerate`. Run `verify-craftmine browser fill --selector "#seedInput" --value "4242"` and `verify-craftmine browser click --selector "#regenBtn"`. `localStorage.getItem("craftmine-v1")` is populated with `"seed":4242` and `#debug` shows the player respawned at `(64.5, <y>, 64.5)`.
- **Confirm persistence across reload.** Reload the page. Run `verify-craftmine browser reload` and read `localStorage.getItem("craftmine-v1")`. The stored JSON still has `"seed":4242` and the world renders without `#startError`.
- **Export JSON.** Open the pause menu and choose `Export JSON`. Run `verify-craftmine browser click --selector "#exportBtn" --save-download artifacts/save-world/world.json`. `artifacts/save-world/world.json` is written, parses as valid JSON, and contains `"seed":4242`, a `"diff"` object, and numeric `"time"` in `[0, 1)`.
- **Clear save.** Choose `Clear Save`. Run `verify-craftmine browser click --selector "#clearBtn"`. `localStorage.getItem("craftmine-v1")` returns `null`.
- **Import JSON.** Upload the previously exported snapshot via `#importInput`. Run `verify-craftmine browser upload --selector "#importInput" --file artifacts/save-world/world.json`. `localStorage.getItem("craftmine-v1")` is repopulated with `"seed":4242`.
- **Proof.** Capture the pause menu and persisted storage proof. Run `verify-craftmine browser screenshot --path artifacts/save-world/pause-menu.png` and `verify-craftmine browser storage --key "craftmine-v1" --path artifacts/save-world/storage.json`. Both artifacts and `artifacts/save-world/world.json` confirm seed `4242`.

## Gotchas

- `Clear Save` removes `craftmine-v1` from `localStorage` immediately but does not regenerate the live in-memory terrain until reload or `Regenerate`.
- Corrupt JSON in `craftmine-v1` on boot is moved to `craftmine-bak` and replaced by a clean default world; verify `craftmine-bak` when testing corrupt-save recovery.
- `index.html` defines a static `#pauseOverlay` that currently omits `#noonBtn`, `#sunsetBtn`, `#midnightBtn`, and `#cycleBox` (those exist only in `src/ui/menu.ts`'s fallback template). Do not assert time-preset buttons exist in the pause overlay until `index.html` is updated.
- In headless Chromium, `Esc` only opens `#pauseOverlay` if Pointer Lock was previously acquired (`started === true`). If Pointer Lock is denied in headless mode, report the pause-menu entry point as blocked by Pointer Lock.
