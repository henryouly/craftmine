# Day/night cycle and sky

Day/night cycle and sky advances an in-game 20-minute clock, updating the HUD time readout (`☀`/`☾` + `HH:MM`), sky/fog color, sun/moon/star positions, first-person viewmodel lighting, and (in `Harbor & Lighthouse`) ocean and underwater daylight tinting continuously as the player explores.

## Sub-features

- `hud-clock-format` displays the day/night glyph (`☀` when `daylight > 0.15`, else `☾`) and `HH:MM` clock in `#debug`.
- `saved-time-render` renders morning (`0.1`, `☀ 08:24`), noon (`0.25`, bright sky + `☀ 12:00`), and midnight (`0.75`, dark starry sky + `☾ 00:00`) accurately from saved state.
- `viewmodel-and-ocean-lighting` tints the first-person viewmodel light (with midnight floor clamps so pickaxe/block stay legible) and tints the `harbor` ocean plane and underwater fog with `daylight`.
- `pause-time-controls` lets the player jump to Noon/Sunset/Mid or pause the cycle from `#pauseOverlay` (when present in the DOM).

## How to get to it (user POV)

- Observe the top-right `#debug` readout (`<fps> fps | <x> <y> <z> | ☀ HH:MM`) and the sky, sun/moon/stars, viewmodel lighting, and harbor ocean color while playing.
- Load a world saved at noon (`0.25`) vs. midnight (`0.75`) to observe daytime blue sky vs. dark starry night sky.

## Driving it with verify-craftmine

Preconditions:

- `.agents/skills/verify-craftmine/scripts/verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.

- **Verify default morning clock.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/morning.dom.json`. `debugText` ends with `☀ 08:24` (default `time = 0.1`) or slightly later.
- **Verify midnight sky, stars, HUD glyph, and legible viewmodel.** Run `verify-craftmine browser set-storage --key "craftmine-v1" --value '{"seed":1337,"preset":"terrain","diff":{},"time":0.75}'`, run `verify-craftmine browser reload`, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/midnight.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/midnight.png`. `debugText` displays `☾ 00:00` (or `00:01`) and the screenshot shows a dark starry night sky with legible dimmed viewmodel.
- **Verify noon + harbor ocean daylight tint.** Run `verify-craftmine browser set-storage --key "craftmine-v1" --value '{"seed":1337,"preset":"harbor","diff":{},"time":0.25}'`, run `verify-craftmine browser reload`, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/harbor-noon.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/harbor-noon.png`. `debugText` displays `☀ 12:00` (or `12:01`) and the screenshot shows bright blue sky and coastal-azure ocean.
- **Check pause-menu time controls.** Static `index.html` currently omits `#noonBtn`, `#sunsetBtn`, `#midnightBtn`, and `#cycleBox`; if verifying `pause-time-controls`, assert their presence and report a failure if missing rather than skipping silently.

## Gotchas

- A full day/night cycle takes 20 real-time minutes (`DAY_LENGTH_MS = 1_200_000`), so one in-game minute takes ~`833ms` real time at 60 fps (slower in SwiftShader headless Chrome due to `dt` clamping).
- `index.html` defines a static `#pauseOverlay` without `#noonBtn`/`#sunsetBtn`/`#midnightBtn`/`#cycleBox`, so `src/ui/menu.ts` does not inject them at runtime.
- Custom events `craftmine:set-time` and `craftmine:toggle-cycle` exist in `src/game.ts`, but do not use them as a substitute for testing missing pause-menu buttons.
