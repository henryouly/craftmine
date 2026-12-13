# Hotbar and block editing

Hotbar and block editing lets a player choose among 9 buildable block types (updating the left-hand 3D held block), see a wireframe highlight on the targeted voxel within reach, break non-bedrock blocks with left click (swinging the right-hand diamond pickaxe), and place new blocks with right click (swinging the left-hand block) without trapping themselves inside a block.

## Sub-features

- `hotbar-keys-click` selects blocks 1–9 (`grass`, `dirt`, `stone`, `log`, `leaves`, `sand`, `planks`, `glass`, `brick`) via `Digit1`–`Digit9` or clicking a slot while unlocked, syncing the left-hand 3D held block with a `0.16s` equip-dip animation.
- `hotbar-wheel` cycles the selected hotbar slot with the mouse wheel while pointer-locked (`src/ui/hotbar.ts`).
- `target-highlight` renders a black wireframe outline on the voxel hit by the camera ray (max reach `8`) while pointer-locked.
- `break-block` triggers the right-hand pickaxe `0.24s` swing on LMB and removes the targeted block (skipping bedrock / `y === 0`), repeating every `200ms` while held and triggering debounced autosave.
- `place-block` places the selected block adjacent to the targeted face on RMB (unless it intersects the player AABB), triggering the left-hand `0.22s` placement swing on valid placement, repeating every `200ms` while held.

## How to get to it (user POV)

- Click a `#hotbar` slot while unlocked, press `1`–`9` anytime, or scroll the mouse wheel while pointer-locked.
- Click `Play` (or the canvas) to acquire Pointer Lock and aim at a nearby block so the black wireframe highlight appears.
- Press or hold Left Mouse Button (`LMB`) to break blocks; press or hold Right Mouse Button (`RMB`) to place the selected block.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.
- `localStorage` starts empty.

- **Enter play and switch hotbar slots via keys.** Run `verify-craftmine browser click --selector "#playBtn"`, `verify-craftmine browser press --key "Digit9"`, and `verify-craftmine browser snapshot` + `verify-craftmine browser screenshot --path docs/evidence/<run>/hotbar-brick.png`. `pointerLocked` is `true` (in Chrome `--headless=new`), `selectedBlock` is `9`, and the left-hand 3D held block shows brick. Then run `verify-craftmine browser press --key "Digit3"` and `verify-craftmine browser snapshot`; `selectedBlock` updates to `3` (stone).
- **Verify LMB break and autosave while locked.** While `pointerLocked` is `true` and a block is in reach (or after aiming at terrain), dispatch a click on `#game`, wait `>1100ms` for debounced autosave, and run `verify-craftmine browser storage --key "craftmine-v1" --path docs/evidence/<run>/edit-save.json` to inspect `diff`.
- **Harness-limited paths (`hotbar-wheel`, aimed `mousemove`, RMB `place-block`).** The current `verify-craftmine` CLI does not yet expose `wheel`, `mousemove`, or RMB click subcommands; report those sub-features as **harness-limited** unless driven via a dedicated CDP/Playwright script, and cite `tests/raycast.test.ts`, `tests/store.test.ts`, and `tests/viewmodel.test.ts` only as unit coverage.

## Gotchas

- Clicking `#hotbar .slot[...]` is intercepted by `#startOverlay` (`z-index: 10; inset: 0`) before `#playBtn` is clicked, and routed to `canvas#game` (LMB break) while `pointerLocked` is `true`. Use `Digit1`–`Digit9` for reliable hotbar selection in automated runs.
- `mousedown` LMB/RMB and wireframe highlight are gated on `document.pointerLockElement === canvas` in `src/game.ts`; `wheel` hotbar cycling is gated on `document.pointerLockElement != null` in `src/ui/hotbar.ts`.
- Do not dispatch synthetic `craftmine:select-block` or mutate `store` directly to fake editing proof.
- Autosave is debounced by `1000ms` (plus `beforeunload`); wait `>1100ms` after a voxel edit before reading `craftmine-v1`.
