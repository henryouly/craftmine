# Preset worlds

Preset worlds lets a player choose among four built-in Craftmine worlds (`Wilderness (Seeded)`, `Subway Station`, `Harbor & Lighthouse`, and `Superflat`) from either the start screen or the pause menu, previewing the selected world immediately and persisting the choice across reloads.

## Sub-features

- `preset-select-start` switches presets directly from `#startPresetSelect` on `#startOverlay` without needing Pointer Lock, immediately rendering the new world and persisting `preset` to `craftmine-v1`.
- `preset-subway` loads the two-station Subway Line (West Station & East Station connected by twin arched tunnels, glass skylights, open staircases to surface pavilions) with the animated 2-car shuttle train running between stations and carrying players who walk aboard.
- `preset-harbor` loads the Harbor & Lighthouse coastal island (wooden T-pier, boathouse, keeper's cottage, breakwater, striped brick/stone lighthouse with interior spiral staircase to the 360° glass lantern room and balcony, DoubleSide ocean with underwater fog/swimming, and cruising voxel sailboat).
- `preset-flat` loads a classic Superflat creative world (grass at `y = 18`).
- `preset-persist` restores the chosen preset and spawn point automatically on page reload.

## How to get to it (user POV)

- On the `Craftmine` start screen (`#startOverlay`), pick a world from the `Preset` dropdown (`#startPresetSelect`) and click `Play` (`#playBtn`).
- While playing, press `Esc` to open `#pauseOverlay`, choose a preset from `#presetSelect` (or click `Regenerate`), and click `Resume`.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` starts empty (`startPreset: "terrain"`).

- **Switch to Subway Station from start overlay.** Run `verify-craftmine browser fill --selector "#startPresetSelect" --value "subway"`, wait ~600ms, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/subway.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/subway.png`. `startPreset` is `"subway"`, `debugText` shows West Station platform spawn near `27.5 16.0 64.5`, and the screenshot shows the 2-car red-brick shuttle train, glass skylight, and tunnel portal.
- **Verify preset persistence across reload.** Run `verify-craftmine browser storage --key "craftmine-v1"` (contains `"preset":"subway"`) and `verify-craftmine browser reload`, then `verify-craftmine browser snapshot`. `startPreset` remains `"subway"` and the player spawns back on West Station's platform (`27.5 16.0 64.5`).
- **Switch to Harbor & Lighthouse.** Run `verify-craftmine browser fill --selector "#startPresetSelect" --value "harbor"`, wait ~600ms, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/harbor.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/harbor.png`. `startPreset` is `"harbor"`, `debugText` shows pier spawn near `88.5 17.0 64.5`, and the screenshot shows the wooden pier, translucent blue ocean, boathouse, cottage, and striped lighthouse.
- **Switch to Superflat.** Run `verify-craftmine browser fill --selector "#startPresetSelect" --value "flat"`, wait ~600ms, and run `verify-craftmine browser snapshot`. `startPreset` is `"flat"` and `debugText` shows flat spawn near `64.5 19.0 64.5`.

## Gotchas

- Changing `#startPresetSelect` or `#presetSelect` immediately regenerates the world, resets `player.fly = false`, and overwrites `craftmine-v1` with an empty `diff` for the new preset.
- In SwiftShader headless Chrome (~3–6 fps), `dt` is clamped to `0.05s` per frame, so time-based animations like the Subway shuttle train's `4.5s` station dwell advance slower in wall-clock time than at 60 fps.
- In `harbor`, stepping below `y = 14.6` activates swimming buoyancy (`Space` swims up) and deep-blue underwater fog; the ocean surface stays visible from below via `THREE.DoubleSide`.
