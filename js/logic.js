(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BreakoutLogic = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CONFIG = {
    canvasWidth: 800,
    canvasHeight: 600,
    paddleWidth: 110,
    paddleHeight: 14,
    paddleY: 556,
    paddleSpeed: 520,
    ballRadius: 8,
    ballSpeed: 380,
    initialLives: 3,
    brickRows: 5,
    brickCols: 10,
    brickWidth: 66,
    brickHeight: 22,
    brickPadding: 8,
    brickOffsetTop: 64,
    brickOffsetLeft: 34,
    brickHitScore: 50,
    brickDestroyScore: 50,
    comboHitsPerMultiplier: 4,
    maxComboMultiplier: 5,
    ballSpeedPerLevel: 24,
    maxBallSpeed: 560,
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getComboMultiplier(combo) {
    if (!Number.isFinite(combo) || combo <= 0) {
      return 1;
    }
    return Math.min(
      CONFIG.maxComboMultiplier,
      1 + Math.floor(combo / CONFIG.comboHitsPerMultiplier)
    );
  }

  function getBallSpeedForLevel(level) {
    const safeLevel = Number.isFinite(level) && level > 1 ? Math.floor(level) : 1;
    return Math.min(
      CONFIG.maxBallSpeed,
      CONFIG.ballSpeed + (safeLevel - 1) * CONFIG.ballSpeedPerLevel
    );
  }

  function createBricks(rows = CONFIG.brickRows, cols = CONFIG.brickCols) {
    const bricks = [];
    for (let row = 0; row < rows; row++) {
      const hits = row < 2 ? 2 : 1;
      for (let col = 0; col < cols; col++) {
        bricks.push({
          row,
          col,
          x: CONFIG.brickOffsetLeft + col * (CONFIG.brickWidth + CONFIG.brickPadding),
          y: CONFIG.brickOffsetTop + row * (CONFIG.brickHeight + CONFIG.brickPadding),
          width: CONFIG.brickWidth,
          height: CONFIG.brickHeight,
          hits,
          maxHits: hits,
          alive: true,
        });
      }
    }
    return bricks;
  }

  function createPaddle() {
    return {
      x: (CONFIG.canvasWidth - CONFIG.paddleWidth) / 2,
      y: CONFIG.paddleY,
      width: CONFIG.paddleWidth,
      height: CONFIG.paddleHeight,
      speed: CONFIG.paddleSpeed,
    };
  }

  function createBall(paddle) {
    return {
      x: paddle.x + paddle.width / 2,
      y: paddle.y - CONFIG.ballRadius,
      vx: 0,
      vy: 0,
      radius: CONFIG.ballRadius,
      speed: CONFIG.ballSpeed,
      stuck: true,
    };
  }

  function createInitialState() {
    const paddle = createPaddle();
    return {
      width: CONFIG.canvasWidth,
      height: CONFIG.canvasHeight,
      paddle,
      ball: createBall(paddle),
      bricks: createBricks(),
      lives: CONFIG.initialLives,
      score: 0,
      highScore: 0,
      level: 1,
      combo: 0,
      status: 'ready', // 'ready' | 'playing' | 'paused' | 'won' | 'gameover'
    };
  }

  function ensureScoringFields(state) {
    if (!Number.isFinite(state.score)) state.score = 0;
    if (!Number.isFinite(state.highScore)) state.highScore = state.score;
    if (!Number.isFinite(state.level) || state.level < 1) state.level = 1;
    if (!Number.isFinite(state.combo) || state.combo < 0) state.combo = 0;
  }

  function addScore(state, basePoints) {
    ensureScoringFields(state);
    const points = basePoints * getComboMultiplier(state.combo);
    state.score += points;
    if (state.score > state.highScore) {
      state.highScore = state.score;
    }
    return points;
  }

  function launchBall(state, angleRad = Math.PI / 6) {
    if (!state.ball.stuck && state.status !== 'ready') {
      return state;
    }
    state.ball.stuck = false;
    state.ball.vx = state.ball.speed * Math.sin(angleRad);
    state.ball.vy = -state.ball.speed * Math.cos(angleRad);
    state.status = 'playing';
    return state;
  }

  function togglePause(state) {
    if (state.status === 'playing') {
      state.status = 'paused';
    } else if (state.status === 'paused') {
      state.status = 'playing';
    }
    return state;
  }

  function advanceLevel(state) {
    if (!state || state.status !== 'won') {
      return state;
    }
    ensureScoringFields(state);
    state.level += 1;
    state.combo = 0;
    state.bricks = createBricks();
    state.paddle = createPaddle();
    state.ball = createBall(state.paddle);
    state.ball.speed = getBallSpeedForLevel(state.level);
    state.status = 'ready';
    return state;
  }

  function syncStuckBall(state) {
    if (state.ball.stuck) {
      state.ball.x = state.paddle.x + state.paddle.width / 2;
      state.ball.y = state.paddle.y - state.ball.radius;
    }
  }

  function movePaddle(state, direction, dt) {
    if (state.status === 'gameover' || state.status === 'won' || state.status === 'paused') {
      return state;
    }
    const nextX = state.paddle.x + direction * state.paddle.speed * dt;
    state.paddle.x = clamp(nextX, 0, state.width - state.paddle.width);
    syncStuckBall(state);
    return state;
  }

  function setPaddleCenter(state, centerX) {
    if (state.status === 'gameover' || state.status === 'won' || state.status === 'paused') {
      return state;
    }
    const nextX = centerX - state.paddle.width / 2;
    state.paddle.x = clamp(nextX, 0, state.width - state.paddle.width);
    syncStuckBall(state);
    return state;
  }

  function checkCircleRectCollision(ball, rect) {
    const closestX = clamp(ball.x, rect.x, rect.x + rect.width);
    const closestY = clamp(ball.y, rect.y, rect.y + rect.height);
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq > ball.radius * ball.radius) {
      return null;
    }

    return { closestX, closestY, dx, dy };
  }

  function stepGame(state, dt) {
    const events = {
      wallHit: false,
      paddleHit: false,
      brickHit: null,
      brickDestroyed: null,
      lifeLost: false,
      levelCleared: false,
      gameOver: false,
    };

    if (state.status !== 'playing' || state.ball.stuck) {
      return events;
    }

    ensureScoringFields(state);

    const { ball, paddle } = state;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Wall collisions
    if (ball.x - ball.radius < 0) {
      ball.x = ball.radius;
      ball.vx = Math.abs(ball.vx);
      events.wallHit = true;
    } else if (ball.x + ball.radius > state.width) {
      ball.x = state.width - ball.radius;
      ball.vx = -Math.abs(ball.vx);
      events.wallHit = true;
    }

    if (ball.y - ball.radius < 0) {
      ball.y = ball.radius;
      ball.vy = Math.abs(ball.vy);
      events.wallHit = true;
    }

    // Bottom miss
    if (ball.y - ball.radius > state.height) {
      state.lives -= 1;
      state.combo = 0;
      events.lifeLost = true;

      if (state.lives <= 0) {
        state.lives = 0;
        state.status = 'gameover';
        events.gameOver = true;
      } else {
        state.ball = createBall(paddle);
        state.ball.speed = getBallSpeedForLevel(state.level);
        state.status = 'ready';
      }
      return events;
    }

    // Paddle collision
    if (ball.vy > 0 && checkCircleRectCollision(ball, paddle)) {
      const hitOffset = clamp(
        (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2),
        -1,
        1
      );
      const maxBounceAngle = Math.PI / 3; // 60 degrees from vertical
      const bounceAngle = hitOffset * maxBounceAngle;

      ball.vx = ball.speed * Math.sin(bounceAngle);
      ball.vy = -ball.speed * Math.cos(bounceAngle);
      ball.y = paddle.y - ball.radius;
      state.combo = 0;
      events.paddleHit = true;
    }

    // Brick collisions (resolve at most one brick per step)
    for (let i = 0; i < state.bricks.length; i++) {
      const brick = state.bricks[i];
      if (!brick.alive) {
        continue;
      }

      const hit = checkCircleRectCollision(ball, brick);
      if (!hit) {
        continue;
      }

      const absDx = Math.abs(hit.dx);
      const absDy = Math.abs(hit.dy);

      if (absDx > absDy) {
        ball.vx = -ball.vx;
        ball.x += hit.dx >= 0 ? ball.radius - absDx : -(ball.radius - absDx);
      } else {
        ball.vy = -ball.vy;
        ball.y += hit.dy >= 0 ? ball.radius - absDy : -(ball.radius - absDy);
      }

      brick.hits -= 1;
      state.combo += 1;
      events.brickHit = brick;

      if (brick.hits <= 0) {
        brick.alive = false;
        events.brickDestroyed = brick;
        addScore(state, CONFIG.brickHitScore + CONFIG.brickDestroyScore);
      } else {
        addScore(state, CONFIG.brickHitScore);
      }

      break;
    }

    if (state.bricks.every((b) => !b.alive)) {
      state.status = 'won';
      events.levelCleared = true;
    }

    return events;
  }

  return {
    CONFIG,
    createBricks,
    createPaddle,
    createBall,
    createInitialState,
    launchBall,
    togglePause,
    movePaddle,
    setPaddleCenter,
    checkCircleRectCollision,
    stepGame,
    getComboMultiplier,
    getBallSpeedForLevel,
    advanceLevel,
  };
});
