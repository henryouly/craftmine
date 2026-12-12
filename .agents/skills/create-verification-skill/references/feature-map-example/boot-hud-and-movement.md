# Boot, HUD, and movement

Boot, HUD, and movement lets a player load the 3D voxel world cleanly, dismiss the start screen, toggle controls help, switch hotbar blocks, and walk or fly around the spawned terrain.

## Sub-features

- `boot-render` loads the WebGL terrain with the start overlay, crosshair, 9-slot hotbar, and live debug HUD.
- `start-play` dismisses the start overlay when the player chooses `Play`.
- `help-toggle` shows and hides the controls reference card via `H`.
- `hotbar-select` switches the active block slot via number keys `1`–`9` or clicking a slot.
- `move-and-fly` moves the player horizontally with `WASD` and toggles flight with `F` + `Space`/`Shift`.

## How to get to it (user POV)

- Open Craftmine in the browser; the `Craftmine` start overlay appears over the live 3D world.
- Choose the `Play` button (`#playBtn`) to enter the world.
- Press `H` to toggle the controls help card (`#help`).
- Press `1`–`9` or click any slot in `#hotbar` to select a block.
- Hold `W`, `A`, `S`, or `D` to move; press `F` to toggle flight, then hold `Space` to ascend or `Shift` to descend.

## Driving it with verify-craftmine

Preconditions:

- Craftmine is healthy at the run's isolated URL (for example `http://127.0.0.1:4173`).
- `verify-craftmine doctor` reports WebGL active (`#startError` absent), 9 hotbar slots, and `#debug` ticking.
- Browser `localStorage` is empty so the default seed (`1337`) spawns the player at `(64.5, ground+2.5, 64.5)`.

- **Verify initial boot.** Inspect `#startOverlay`, `#hotbar`, and `#debug`. Run `verify-craftmine browser snapshot --path artifacts/boot-hud/boot.dom.json` and `verify-craftmine browser screenshot --path artifacts/boot-hud/boot.png`. `#startOverlay` is visible with `Craftmine` and `Play`, `#startError` is absent, `#hotbar .slot` has 9 items (slot 1 selected), and `#debug` displays `<fps> fps | 64.5 <y> 64.5 | <glyph> <HH:MM>`.
- **Dismiss start overlay.** Choose `Play`. Run `verify-craftmine browser click --selector "#playBtn"`. `#startOverlay` gains class `hidden`.
- **Toggle help overlay.** Press `H` twice. Run `verify-craftmine browser press --key "KeyH"`, assert `#help` does not have class `hidden` and contains `Controls`, then run `verify-craftmine browser press --key "KeyH"` and assert `#help` has class `hidden` again.
- **Select hotbar slots.** Press `5` and then click slot 8 (glass). Run `verify-craftmine browser press --key "Digit5"` and assert `#hotbar .slot[data-block="5"]` has class `selected`; then run `verify-craftmine browser click --selector '#hotbar .slot[data-block="8"]'` and assert `#hotbar .slot[data-block="8"]` has class `selected`.
- **Walk and fly.** Record `#debug` coordinates before moving. Run `verify-craftmine browser hold --key "KeyW" --ms 600` and wait for the next `#debug` tick (~500ms); the `z` coordinate decreases from `64.5`. Then run `verify-craftmine browser press --key "KeyF"` and `verify-craftmine browser hold --key "Space" --ms 500`; the `y` coordinate increases above ground height.
- **Proof.** Capture the post-movement HUD and terrain. Run `verify-craftmine browser screenshot --path artifacts/boot-hud/after-move.png` and `verify-craftmine browser console --path artifacts/boot-hud/console.log`. The screenshot shows the updated `#debug` coordinates and selected hotbar slot 8, and `console.log` includes `craftmine boot` with zero errors.

## Gotchas

- `#debug` refreshes every `500ms`; wait for the text to update after movement rather than reading it on the same animation frame.
- Pressing `H` or `1`–`9` while `#seedInput` has focus is ignored by the HUD/hotbar listeners; ensure focus is outside input elements.
- In headless Chromium without hardware GPU, WebGL requires SwiftShader flags (`--use-gl=angle --use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist`), otherwise `#startError` appears and the canvas stays blank.
- Mouse-look (`mousemove`), scroll-wheel hotbar switching, LMB break, and RMB place require real Pointer Lock (`document.pointerLockElement === canvas`). Report those as unverified stand-in gaps if headless Chromium denies Pointer Lock.
