# Boot, HUD, and movement

Boot, HUD, and movement lets a player load the 3D voxel world cleanly with their first-person diamond pickaxe and held hotbar block, dismiss the start screen, toggle controls help, switch hotbar blocks, walk with camera/hand bobbing, jump, fly, or swim in coastal water.

## Sub-features

- `boot-render` loads the WebGL terrain with `#startOverlay` (including `#startPresetSelect` and `#playBtn`), `#crosshair`, 9-slot `#hotbar`, live `#debug` telemetry, and the first-person viewmodel (right-hand 3D diamond pickaxe + left-hand 3D selected block).
- `start-play` dismisses `#startOverlay` when the player clicks `Play`.
- `help-toggle` shows and hides `#help` with `KeyH`.
- `hotbar-select` switches the active block slot via `Digit1`–`Digit9`, clicking a slot while unlocked, or mouse `wheel` while locked, updating the left-hand 3D held block with an equip-dip animation.
- `move-bob-fly-swim` moves with `WASD` (`ControlLeft`/`ControlRight` sprint, `Space` jump) with synchronized camera/hand walk bobbing, toggles flight with `KeyF` (`Space` ascend / `ShiftLeft` or `ShiftRight` descend), and swims in `harbor` water (`y < 14.6`, buoyancy + `Space` swim up + blue underwater fog).

## How to get to it (user POV)

- Open Craftmine in the browser; the `Craftmine` start overlay (`#startPresetSelect` + `#playBtn`) appears over the live 3D world and first-person viewmodel.
- Click `Play` (`#playBtn`) to dismiss the start overlay and lock the pointer.
- Press `H` to toggle the controls help card (`#help`).
- Click any `#hotbar` slot while unlocked, press `1`–`9` anytime, or scroll the mouse wheel while locked.
- Hold `W`/`A`/`S`/`D` to walk (hold `Ctrl` to sprint, `Space` to jump); press `F` to toggle fly mode (`Space` up, `Shift` down); in `Harbor & Lighthouse`, step into the ocean and hold `Space` to swim upward.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` is empty (default preset `terrain`, seed `1337`, player spawned above `(64.5, ground, 64.5)`).

- **Verify initial boot.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/boot.dom.json` and `verify-craftmine browser screenshot --path docs/evidence/<run>/boot.png`. `startOverlayHidden` is `false`, `startPreset` is `"terrain"`, `startError` is `null`, `hotbarSlotCount` is `9`, `selectedBlock` is `1`, `debugText` matches `<fps> fps | 64.5 <y> 64.5 | <glyph> <HH:MM>`, and the screenshot shows the 3D diamond pickaxe (right) and grass block (left).
- **Dismiss start overlay.** Run `verify-craftmine browser click --selector "#playBtn"` and `verify-craftmine browser snapshot`. `startOverlayHidden` becomes `true` (and `pointerLocked` becomes `true` in Chrome `--headless=new`).
- **Toggle help overlay.** Run `verify-craftmine browser press --key "KeyH"` and `verify-craftmine browser snapshot`; `helpHidden` is `false`. Run `verify-craftmine browser press --key "KeyH"` again; `helpHidden` returns to `true`.
- **Select hotbar slot by key.** Run `verify-craftmine browser press --key "Digit5"` and `verify-craftmine browser snapshot`; `selectedBlock` is `5` (and the left-hand 3D held block updates to leaves).
- **Walk and fly.** Run `verify-craftmine browser hold --key "KeyW" --ms 700`, wait ~600ms for `#debug` to refresh, and run `verify-craftmine browser snapshot`; the `z` coordinate changes from `64.5`. Then run `verify-craftmine browser press --key "KeyF"` and `verify-craftmine browser hold --key "Space" --ms 700`, wait ~600ms, and run `verify-craftmine browser snapshot`; the `y` coordinate rises above ground height.
- **Proof.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/after-move.dom.json` and `verify-craftmine browser screenshot --path docs/evidence/<run>/after-move.png`. Both artifacts confirm updated coordinates, selected block `5`, and active WebGL + viewmodel rendering.

## Gotchas

- `#debug` refreshes every `500ms`; allow at least `550ms` after movement before asserting updated coordinates.
- Pressing `H` or `1`–`9` while an `<input>` or `<textarea>` has focus is ignored.
- Clicking `#hotbar .slot[...]` is intercepted by `#startOverlay` (`z-index: 10; inset: 0`) before `#playBtn` is clicked, and routed to `canvas#game` (LMB break) while `pointerLocked` is `true`. Use `Digit1`–`Digit9` for reliable hotbar selection in automated runs.
- Headless Chrome without GPU requires SwiftShader flags (already configured by `verify-craftmine launch`).
