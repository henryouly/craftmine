# Day/night cycle and sky

Day/night cycle and sky advances an in-game 20-minute clock, updating the HUD time readout (`☀`/`☾` + `HH:MM`), sky/fog color, sun/moon position, and night stars continuously as the player explores.

## Sub-features

- `hud-clock-format` displays the day/night glyph (`☀` or `☾`) and `HH:MM` clock in `#debug`.
- `saved-time-render` renders noon (`time: 0.25`, bright sky + `☀ 12:00`) and midnight (`time: 0.75`, dark starry sky + `☾ 00:00`) accurately from saved state.
- `pause-time-controls` lets the player jump to Noon/Sunset/Mid or pause the cycle from `#pauseOverlay` (when present in the DOM).

## How to get to it (user POV)

- Observe the top-right `#debug` readout (`<fps> fps | <x> <y> <z> | ☀ HH:MM`) and the sky/lighting while playing.
- Load a world saved at noon (`0.25`) vs. midnight (`0.75`) to observe daytime blue sky vs. night sky with stars and moon.

## Driving it with verify-craftmine

Preconditions:

- `verify-craftmine launch` succeeded and `doctor` reports `healthy: true`.

- **Verify default morning clock.** Run `verify-craftmine browser snapshot --path docs/evidence/<run>/morning.dom.json`. `debugText` ends with `☀ 08:24` (default `time = 0.1` = 08:24) or slightly later.
- **Verify midnight sky and HUD glyph.** Run `verify-craftmine browser set-storage --key "craftmine-v1" --value '{"seed":1337,"diff":{},"time":0.75}'`, run `verify-craftmine browser reload`, and run `verify-craftmine browser snapshot --path docs/evidence/<run>/midnight.dom.json` + `verify-craftmine browser screenshot --path docs/evidence/<run>/midnight.png`. `debugText` displays `☾ 00:00` (or `00:01`) and the screenshot shows a dark night sky.
- **Check pause-menu time controls.** Note that static `index.html` currently omits `#noonBtn`, `#sunsetBtn`, `#midnightBtn`, and `#cycleBox`; if verifying `pause-time-controls`, assert their presence and report a failure if missing rather than skipping silently.

## Gotchas

- A full day/night cycle takes 20 real-time minutes (`DAY_LENGTH_MS = 1_200_000`), so one in-game minute takes ~`833ms` real time; wait >1s to observe a 1-minute clock tick.
- `index.html` defines a static `#pauseOverlay` without `#noonBtn`/`#sunsetBtn`/`#midnightBtn`/`#cycleBox`, so `src/ui/menu.ts` does not inject them at runtime.
