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
- [ ] Add synthesized Web Audio sound effects with a mute toggle
