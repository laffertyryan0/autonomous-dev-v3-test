# Project backlog

## Goal

Increase the autonomy of this repository while building
and continuously improving an interesting HTML game.

## Working rules

- Keep changes small and focused.
- Add or update tests when changing behavior.
- Never store secrets or credentials in the repository.

## Tasks

- [x] Decide on the game to build
- [x] Build the game
- [x] Add core scoring, combo multiplier, and level progression logic (`js/logic.js`)
- [x] Wire score/level HUD, high score persistence, and `advanceLevel` into `js/game.js`
- [x] Improve the visual design
- [x] Expand automated game tests
  - Implemented the scoring/combo/level logic in `js/logic.js` that `js/game.js` already depended on (`score`, `highScore`, `level`, `combo`, `getComboMultiplier`, `advanceLevel`, `getBallSpeedForLevel`) and added tests for scoring, combo thresholds/reset, level progression, pause, paddle centering/clamping, right-wall bounce, non-fatal life loss, and the circle/rect collision helper in `tests/logic.test.js`.
- [x] Add synthesized Web Audio sound effects with a mute toggle
  - Added `js/audio.js` with Web Audio synthesized effects (wall, paddle, combo-scaled brick hit/destroy, launch, life lost, level cleared, game over) and `localStorage`-persisted mute state, wired `#muteToggle` and the `M` key into `index.html` and `js/game.js`, and added unit tests in `tests/audio.test.js`.
- [x] Add varied brick layouts across levels
  - Added 5 named brick layouts (`Classic`, `Pyramid`, `Checkerboard`, `Diamond`, `Fortress`) plus `getLevelLayout` and `createBricksForLevel` in `js/logic.js` (with cycling and durability scaling up to `CONFIG.maxBrickHits` on higher loops), wired layout names and 3-hit brick styling into `js/game.js`, and added layout tests in `tests/logic.test.js`.
- [ ] Add falling power-ups (e.g. wide paddle, multi-ball, extra life)
- [x] Add a single test runner script (e.g. `package.json` `npm test` or `tests/run.js`) that executes all test suites
  - Added `tests/run.js` to discover and execute all `*.test.js` suites sequentially in isolated Node processes with per-suite status, timing, summary output, exit code propagation, and an optional `--dir` flag; added unit and CLI tests in `tests/run.test.js`.
