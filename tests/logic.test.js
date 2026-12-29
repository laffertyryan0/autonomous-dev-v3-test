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

test('createInitialState initializes ready state with bricks and lives', () => {
  const state = Logic.createInitialState();
  assert.strictEqual(state.status, 'ready');
  assert.strictEqual(state.lives, Logic.CONFIG.initialLives);
  assert.strictEqual(state.bricks.length, Logic.CONFIG.brickRows * Logic.CONFIG.brickCols);
  assert.strictEqual(state.ball.stuck, true);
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

test('launchBall unsticks ball and sets status to playing', () => {
  const state = Logic.createInitialState();
  Logic.launchBall(state);
  assert.strictEqual(state.status, 'playing');
  assert.strictEqual(state.ball.stuck, false);
  assert.ok(state.ball.vy < 0);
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
