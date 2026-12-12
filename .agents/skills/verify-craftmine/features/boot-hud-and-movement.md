# Boot, HUD, and movement

Boot, HUD, and movement lets a player load the 3D voxel world cleanly, dismiss the start screen, toggle controls help, switch hotbar blocks, and walk or fly around the spawned terrain.

## Sub-features

- `boot-render` loads the WebGL terrain with `#startOverlay`, `#crosshair`, 9-slot `#hotbar`, and live `#debug` telemetry.
- `start-play` dismisses `#startOverlay` when the player clicks `Play`.
- `help-toggle` shows and hides `#help` with `KeyH`.
- `hotbar-select` switches the active block slot via `Digit1`–`Digit9` or clicking a slot.
- `move-and-fly` moves the player horizontally with `WASD` and toggles flight with `KeyF` + `Space`/`ShiftLeft`.

## How to get to it (user POV)

- Open Craftmine in the browser; the `Craftmine` start overlay appears over the rendered 3D world.
- Click `Play` (`#playBtn`) to dismiss the start overlay.
- Press `H` to toggle the controls help card (`#help`).
- Press `1`–`9` or click any slot in `#hotbar`.
- Hold `W`/`A`/`S`/`D` to move; press `F` to toggle fly mode, then hold `Space` to ascend or `Shift` to descend.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` is empty (default seed `1337`, player spawned above `(64.5, ground, 64.5)`).

- **Verify initial boot.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/boot.dom.json` and `verify-craftmine browser screenshot --path docs/evidence/<run>/boot.png`. `startOverlayHidden` is `false`, `startError` is `null`, `hotbarSlotCount` is `9`, `selectedBlock` is `1`, and `debugText` matches `<fps> fps | 64.5 <y> 64.5 | <glyph> <HH:MM>`.
- **Select hotbar slot by click (unlocked) and by key (locked).** Before clicking `#playBtn` (while unlocked), run `verify-craftmine browser click --selector '#hotbar .slot[data-block="8"]'` and `verify-craftmine browser snapshot`; `selectedBlock` is `8`.
- **Dismiss start overlay.** Run `verify-craftmine browser click --selector "#playBtn"` and `verify-craftmine browser snapshot`. `startOverlayHidden` becomes `true` (and `pointerLocked` becomes `true` in Chrome `--headless=new`).
- **Toggle help overlay.** Run `verify-craftmine browser press --key "KeyH"` and `verify-craftmine browser snapshot`; `helpHidden` is `false`. Run `verify-craftmine browser press --key "KeyH"` again; `helpHidden` returns to `true`.
- **Select hotbar slot by key (locked).** Run `verify-craftmine browser press --key "Digit5"` and `verify-craftmine browser snapshot`; `selectedBlock` is `5`.
- **Walk and fly.** Run `verify-craftmine browser hold --key "KeyW" --ms 700`, wait for the next `#debug` tick (~600ms), and run `verify-craftmine browser snapshot`; the `z` coordinate changes from `64.5`. Then run `verify-craftmine browser press --key "KeyF"` and `verify-craftmine browser hold --key "Space" --ms 700`, wait ~600ms, and run `verify-craftmine browser snapshot`; the `y` coordinate rises above ground height.
- **Proof.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/after-move.dom.json` and `verify-craftmine browser screenshot --path docs/evidence/<run>/after-move.png`. Both artifacts confirm updated coordinates, selected block `5`, and active WebGL rendering.

## Gotchas

- `#debug` refreshes every `500ms`; allow at least `550ms` after movement before asserting updated coordinates.
- Pressing `H` or `1`–`9` while an `<input>` has focus is ignored.
- Clicking `#hotbar .slot[...]` only works while `pointerLocked` is `false`; once `#playBtn` locks the pointer, mouse clicks go to `canvas#game` (LMB break) instead of `#hotbar`. Use `Digit1`–`Digit9` while locked.
- Headless Chrome without GPU requires SwiftShader flags (already configured by `verify-craftmine launch`).
