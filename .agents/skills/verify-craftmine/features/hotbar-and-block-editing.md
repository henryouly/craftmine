# Hotbar and block editing

Hotbar and block editing lets a player choose among 9 buildable block types, see a wireframe highlight on the targeted voxel within reach, break non-bedrock blocks with left click, and place new blocks with right click without trapping themselves inside a block.

## Sub-features

- `hotbar-keys-click` selects blocks 1–9 (`grass`, `dirt`, `stone`, `log`, `leaves`, `sand`, `planks`, `glass`, `brick`) via `Digit1`–`Digit9` or slot click.
- `hotbar-wheel` cycles the selected hotbar slot with the mouse wheel while pointer-locked.
- `target-highlight` renders a wireframe outline on the voxel hit by the camera ray (max reach 8).
- `break-block` removes the targeted block on LMB (and skips bedrock / `y === 0`), triggering debounced autosave.
- `place-block` places the selected block adjacent to the targeted face on RMB unless it intersects the player AABB.

## How to get to it (user POV)

- Press `1`–`9` or click a `#hotbar` slot to pick a block; scroll the mouse wheel while locked to cycle slots.
- Click `Play` (and the canvas if needed) to acquire Pointer Lock, aim at a nearby block so the black wireframe highlight appears.
- Press or hold Left Mouse Button (`LMB`) to break blocks; press or hold Right Mouse Button (`RMB`) to place the selected block.

## Driving it with verify-craftmine

Preconditions:

- `verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- For `hotbar-wheel`, `target-highlight`, `break-block`, and `place-block`, `pointerLocked` must be `true` (`document.pointerLockElement === canvas`).

- **Select blocks via keys and click.** Run `verify-craftmine browser click --selector "#playBtn"`, `verify-craftmine browser press --key "Digit3"`, and `verify-craftmine browser snapshot`; `selectedBlock` is `3` (stone). Run `verify-craftmine browser click --selector '#hotbar .slot[data-block="9"]'` and `verify-craftmine browser snapshot`; `selectedBlock` is `9` (brick).
- **Check pointer-lock precondition for voxel edits.** Inspect `pointerLocked` in `verify-craftmine browser snapshot`. If `pointerLocked` is `false` (expected in headless Chrome), stop and report `hotbar-wheel`, `target-highlight`, `break-block`, and `place-block` as **unverified in headless (stand-in gap: Pointer Lock denied)** while citing `tests/raycast.test.ts` and `tests/store.test.ts` only as unit-level coverage, never as browser proof.
- **Verify edit persistence (when Pointer Lock is available).** Aim downward at terrain, break one block with LMB, place a brick block with RMB, wait >1100ms for the 1s debounced autosave, and run `verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/edit-save.json`. Confirm `diff` contains the edited linear voxel index.

## Gotchas

- `mousedown` LMB/RMB, `wheel` hotbar cycling, and wireframe highlight are all gated on `document.pointerLockElement === canvas` in `src/game.ts`.
- Do not dispatch synthetic `craftmine:select-block` or mutate `store` directly to fake editing proof.
- Autosave is debounced by `1000ms` (plus `beforeunload`); reading `craftmine-v1` immediately after a single click may still be empty.
