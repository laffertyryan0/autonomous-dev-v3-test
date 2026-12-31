const assert = require('assert');
const Logic = require('../js/logic.js');

function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// Helper: place the ball just below a brick, moving up into it.
function hitBrickFromBelow(state, brick) {
  state.ball.x = brick.x + brick.width / 2;
  state.ball.y = brick.y + brick.height + state.ball.radius - 1;
  state.ball.vx = 0;
  state.ball.vy = -200;
  return Logic.stepGame(state, 0.01);
}

test('createInitialState initializes ready state with bricks and lives', () => {
  const state = Logic.createInitialState();
  assert.strictEqual(state.status, 'ready');
  assert.strictEqual(state.lives, Logic.CONFIG.initialLives);
  assert.strictEqual(state.bricks.length, Logic.CONFIG.brickRows * Logic.CONFIG.brickCols);
  assert.strictEqual(state.layoutName, Logic.getLevelLayout(1).name);
  assert.strictEqual(state.ball.stuck, true);
});

test('createInitialState initializes score, level, combo, and high score', () => {
  const state = Logic.createInitialState();
  assert.strictEqual(state.score, 0);
  assert.strictEqual(state.highScore, 0);
  assert.strictEqual(state.level, 1);
  assert.strictEqual(state.combo, 0);
});

test('LEVEL_LAYOUTS defines valid symmetric-width patterns', () => {
  assert.ok(Array.isArray(Logic.LEVEL_LAYOUTS));
  assert.ok(Logic.LEVEL_LAYOUTS.length >= 4);

  for (const layout of Logic.LEVEL_LAYOUTS) {
    assert.strictEqual(typeof layout.name, 'string');
    assert.ok(layout.name.length > 0);
    assert.ok(Array.isArray(layout.pattern) && layout.pattern.length > 0);
    for (const row of layout.pattern) {
      assert.strictEqual(row.length, Logic.CONFIG.brickCols);
      assert.match(row, /^[.123]+$/);
    }
  }
});

test('getLevelLayout cycles across layouts and normalizes invalid levels', () => {
  const count = Logic.LEVEL_LAYOUTS.length;
  const level1 = Logic.getLevelLayout(1);
  const level2 = Logic.getLevelLayout(2);
  const wrapped = Logic.getLevelLayout(count + 1);

  assert.strictEqual(level1.index, 0);
  assert.strictEqual(level1.loop, 0);
  assert.strictEqual(level2.index, 1);
  assert.strictEqual(wrapped.index, 0);
  assert.strictEqual(wrapped.loop, 1);
  assert.strictEqual(wrapped.name, level1.name);

  assert.strictEqual(Logic.getLevelLayout(0).name, level1.name);
  assert.strictEqual(Logic.getLevelLayout(-5).name, level1.name);
  assert.strictEqual(Logic.getLevelLayout(NaN).name, level1.name);
  assert.strictEqual(Logic.getLevelLayout(undefined).name, level1.name);
});

test('createBricksForLevel builds varied in-bounds non-overlapping bricks', () => {
  const signatures = new Set();

  for (let level = 1; level <= Logic.LEVEL_LAYOUTS.length; level++) {
    const bricks = Logic.createBricksForLevel(level);
    assert.ok(bricks.length > 0);

    const coords = [];
    for (const brick of bricks) {
      assert.strictEqual(brick.alive, true);
      assert.strictEqual(brick.hits, brick.maxHits);
      assert.ok(brick.hits >= 1 && brick.hits <= Logic.CONFIG.maxBrickHits);
      assert.ok(brick.x >= 0 && brick.x + brick.width <= Logic.CONFIG.canvasWidth);
      assert.ok(brick.y >= 0 && brick.y + brick.height <= Logic.CONFIG.paddleY);
      coords.push(`${brick.row}:${brick.col}`);
    }

    assert.strictEqual(new Set(coords).size, coords.length);
    signatures.add(coords.sort().join(','));
  }

  assert.strictEqual(signatures.size, Logic.LEVEL_LAYOUTS.length);
});

test('createBricksForLevel increases brick durability on higher loops and caps it', () => {
  const count = Logic.LEVEL_LAYOUTS.length;
  const firstLoop = Logic.createBricksForLevel(1);
  const secondLoop = Logic.createBricksForLevel(count + 1);
  const farLoop = Logic.createBricksForLevel(count * 10 + 1);

  assert.strictEqual(secondLoop.length, firstLoop.length);
  for (let i = 0; i < firstLoop.length; i++) {
    const expected = Math.min(Logic.CONFIG.maxBrickHits, firstLoop[i].maxHits + 1);
    assert.strictEqual(secondLoop[i].maxHits, expected);
    assert.strictEqual(farLoop[i].maxHits, Logic.CONFIG.maxBrickHits);
  }
});

test('createBricks still creates a full rectangular grid', () => {
  const bricks = Logic.createBricks(3, 4);
  assert.strictEqual(bricks.length, 12);
  assert.ok(bricks.every((b) => b.alive));
});

test('movePaddle clamps within canvas bounds and moves stuck ball', () => {
  const state = Logic.createInitialState();
  Logic.movePaddle(state, -1, 10);
  assert.strictEqual(state.paddle.x, 0);
  assert.strictEqual(state.ball.x, state.paddle.width / 2);

  Logic.movePaddle(state, 1, 10);
  assert.strictEqual(state.paddle.x, state.width - state.paddle.width);
  assert.strictEqual(state.ball.x, state.width - state.paddle.width / 2);
});

test('movePaddle does nothing while paused', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  Logic.togglePause(state);
  const x = state.paddle.x;
  Logic.movePaddle(state, 1, 1);
  assert.strictEqual(state.paddle.x, x);
});

test('setPaddleCenter centers and clamps the paddle', () => {
  const state = Logic.createInitialState();
  Logic.setPaddleCenter(state, -100);
  assert.strictEqual(state.paddle.x, 0);
  Logic.setPaddleCenter(state, 10000);
  assert.strictEqual(state.paddle.x, state.width - state.paddle.width);
  Logic.setPaddleCenter(state, state.width / 2);
  assert.strictEqual(state.paddle.x + state.paddle.width / 2, state.width / 2);
  assert.strictEqual(state.ball.x, state.width / 2);
});

test('launchBall unsticks ball and sets status to playing', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  assert.strictEqual(state.status, 'playing');
  assert.strictEqual(state.ball.stuck, false);
  assert.ok(state.ball.vy < 0);
});

test('launchBall does not relaunch a ball already in play', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  const vx = state.ball.vx;
  const vy = state.ball.vy;
  Logic.launchBall(state, Math.PI / 2);
  assert.strictEqual(state.ball.vx, vx);
  assert.strictEqual(state.ball.vy, vy);
});

test('togglePause only toggles between playing and paused', () => {
  const state = Logic.createInitialState();
  Logic.togglePause(state);
  assert.strictEqual(state.status, 'ready');
  Logic.launchBall(state);
  Logic.togglePause(state);
  assert.strictEqual(state.status, 'paused');
  Logic.togglePause(state);
  assert.strictEqual(state.status, 'playing');
});

test('checkCircleRectCollision returns null when far and a hit when close', () => {
  const rect = { x: 100, y: 100, width: 50, height: 20 };
  assert.strictEqual(
    Logic.checkCircleRectCollision({ x: 0, y: 0, radius: 8 }, rect),
    null
  );
  const hit = Logic.checkCircleRectCollision({ x: 125, y: 95, radius: 8 }, rect);
  assert.ok(hit);
  assert.strictEqual(hit.closestX, 125);
  assert.strictEqual(hit.closestY, 100);
});

test('ball bounces off left, right, and top walls', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);

  // Left wall
  state.ball.x = 5;
  state.ball.y = 300;
  state.ball.vx = -200;
  state.ball.vy = 0;
  let events = Logic.stepGame(state, 0.05);
  assert.strictEqual(events.wallHit, true);
  assert.ok(state.ball.vx > 0);

  // Right wall
  state.ball.x = state.width - 5;
  state.ball.y = 300;
  state.ball.vx = 200;
  state.ball.vy = 0;
  events = Logic.stepGame(state, 0.05);
  assert.strictEqual(events.wallHit, true);
  assert.ok(state.ball.vx < 0);
  assert.strictEqual(state.ball.x, state.width - state.ball.radius);

  // Top wall
  state.ball.x = 400;
  state.ball.y = 5;
  state.ball.vx = 0;
  state.ball.vy = -200;
  events = Logic.stepGame(state, 0.05);
  assert.strictEqual(events.wallHit, true);
  assert.ok(state.ball.vy > 0);
});

test('ball bounces off paddle upward', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  state.ball.x = state.paddle.x + state.paddle.width / 2;
  state.ball.y = state.paddle.y - state.ball.radius + 1;
  state.ball.vx = 0;
  state.ball.vy = 200;

  const events = Logic.stepGame(state, 0.01);
  assert.strictEqual(events.paddleHit, true);
  assert.ok(state.ball.vy < 0);
});

test('paddle hit resets the combo', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  state.combo = 6;
  state.ball.x = state.paddle.x + state.paddle.width / 2;
  state.ball.y = state.paddle.y - state.ball.radius + 1;
  state.ball.vx = 0;
  state.ball.vy = 200;

  Logic.stepGame(state, 0.01);
  assert.strictEqual(state.combo, 0);
});

test('ball hits and destroys a 1-hit brick', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  const brick = state.bricks.find((b) => b.hits === 1);
  state.ball.x = brick.x + brick.width / 2;
  state.ball.y = brick.y + brick.height + state.ball.radius - 1;
  state.ball.vx = 0;
  state.ball.vy = -200;

  const events = Logic.stepGame(state, 0.01);
  assert.strictEqual(events.brickHit, brick);
  assert.strictEqual(events.brickDestroyed, brick);
  assert.strictEqual(brick.alive, false);
  assert.ok(state.ball.vy > 0);
});

test('destroying a brick awards hit + destroy score and updates high score', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  const brick = state.bricks.find((b) => b.hits === 1);
  const expected =
    Logic.CONFIG.brickHitScore + Logic.CONFIG.brickDestroyScore;

  hitBrickFromBelow(state, brick);
  assert.strictEqual(state.score, expected);
  assert.strictEqual(state.highScore, expected);
  assert.strictEqual(state.combo, 1);
});

test('hitting a multi-hit brick awards only hit score and leaves it alive', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  const brick = state.bricks.find((b) => b.hits === 2);

  const events = hitBrickFromBelow(state, brick);
  assert.strictEqual(events.brickHit, brick);
  assert.strictEqual(events.brickDestroyed, null);
  assert.strictEqual(brick.alive, true);
  assert.strictEqual(brick.hits, 1);
  assert.strictEqual(state.score, Logic.CONFIG.brickHitScore);
});

test('getComboMultiplier grows with combo, caps, and handles invalid input', () => {
  assert.strictEqual(Logic.getComboMultiplier(0), 1);
  assert.strictEqual(Logic.getComboMultiplier(-3), 1);
  assert.strictEqual(Logic.getComboMultiplier(NaN), 1);
  assert.strictEqual(Logic.getComboMultiplier(undefined), 1);
  assert.strictEqual(
    Logic.getComboMultiplier(Logic.CONFIG.comboHitsPerMultiplier),
    2
  );
  assert.strictEqual(
    Logic.getComboMultiplier(1000),
    Logic.CONFIG.maxComboMultiplier
  );
});

test('combo multiplier increases the score awarded for a brick', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  // One more consecutive hit reaches the x2 threshold.
  state.combo = Logic.CONFIG.comboHitsPerMultiplier - 1;
  const brick = state.bricks.find((b) => b.hits === 1);

  hitBrickFromBelow(state, brick);
  assert.strictEqual(state.combo, Logic.CONFIG.comboHitsPerMultiplier);
  assert.strictEqual(
    state.score,
    (Logic.CONFIG.brickHitScore + Logic.CONFIG.brickDestroyScore) * 2
  );
});

test('missing the ball costs a life and ends the game at zero lives', () => {
  const state = Logic.createInitialState();
  state.lives = 1;
  Logic.launchBall(state);
  state.ball.x = 400;
  state.ball.y = state.height + state.ball.radius + 5;
  state.ball.vx = 0;
  state.ball.vy = 200;

  const events = Logic.stepGame(state, 0.01);
  assert.strictEqual(events.lifeLost, true);
  assert.strictEqual(events.gameOver, true);
  assert.strictEqual(state.lives, 0);
  assert.strictEqual(state.status, 'gameover');
});

test('missing the ball with lives left resets to ready and clears combo', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  state.combo = 5;
  state.score = 200;
  state.ball.x = 400;
  state.ball.y = state.height + state.ball.radius + 5;
  state.ball.vx = 0;
  state.ball.vy = 200;

  const events = Logic.stepGame(state, 0.01);
  assert.strictEqual(events.lifeLost, true);
  assert.strictEqual(events.gameOver, false);
  assert.strictEqual(state.lives, Logic.CONFIG.initialLives - 1);
  assert.strictEqual(state.status, 'ready');
  assert.strictEqual(state.ball.stuck, true);
  assert.strictEqual(state.combo, 0);
  assert.strictEqual(state.score, 200);
});

test('destroying the last brick clears the level', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  state.bricks.forEach((b, idx) => {
    if (idx > 0) b.alive = false;
  });
  const lastBrick = state.bricks[0];
  lastBrick.hits = 1;
  state.ball.x = lastBrick.x + lastBrick.width / 2;
  state.ball.y = lastBrick.y + lastBrick.height + state.ball.radius - 1;
  state.ball.vx = 0;
  state.ball.vy = -200;

  const events = Logic.stepGame(state, 0.01);
  assert.strictEqual(events.levelCleared, true);
  assert.strictEqual(state.status, 'won');
});

test('advanceLevel loads the next layout, keeps score/lives, and speeds up the ball', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  state.score = 250;
  state.highScore = 250;
  state.lives = 2;
  state.combo = 7;
  state.bricks.forEach((b) => {
    b.alive = false;
  });
  state.status = 'won';

  Logic.advanceLevel(state);
  assert.strictEqual(state.level, 2);
  assert.strictEqual(state.status, 'ready');
  assert.strictEqual(state.score, 250);
  assert.strictEqual(state.highScore, 250);
  assert.strictEqual(state.lives, 2);
  assert.strictEqual(state.combo, 0);
  assert.strictEqual(state.layoutName, Logic.getLevelLayout(2).name);
  assert.strictEqual(
    state.bricks.length,
    Logic.createBricksForLevel(2).length
  );
  assert.ok(state.bricks.every((b) => b.alive));
  assert.strictEqual(state.ball.stuck, true);
  assert.strictEqual(state.ball.speed, Logic.getBallSpeedForLevel(2));
  assert.ok(state.ball.speed > Logic.CONFIG.ballSpeed);
});

test('advanceLevel is a no-op unless the level was won', () => {
  const state = Logic.createInitialState();
  Logic.advanceLevel(state);
  assert.strictEqual(state.level, 1);
  assert.strictEqual(state.status, 'ready');
});

test('getBallSpeedForLevel increases per level and is capped', () => {
  assert.strictEqual(Logic.getBallSpeedForLevel(1), Logic.CONFIG.ballSpeed);
  assert.ok(Logic.getBallSpeedForLevel(3) > Logic.getBallSpeedForLevel(2));
  assert.strictEqual(
    Logic.getBallSpeedForLevel(1000),
    Logic.CONFIG.maxBallSpeed
  );
});
