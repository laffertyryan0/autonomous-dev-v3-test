(function () {
  const Logic = window.BreakoutLogic;
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const HIGH_SCORE_STORAGE_KEY = 'neon-breakout-high-score';

  function loadHighScore() {
    try {
      const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveHighScore(score) {
    try {
      window.localStorage.setItem(
        HIGH_SCORE_STORAGE_KEY,
        String(Math.max(0, Math.floor(score)))
      );
    } catch (err) {
      // Ignore storage errors (e.g. private browsing or disabled storage)
    }
  }

  let highScore = loadHighScore();
  let state = Logic.createInitialState();
  state.highScore = highScore;

  const keys = {
    left: false,
    right: false,
  };

  const ROW_COLORS = ['#ff2e93', '#ff6b35', '#ffd23f', '#00f5d4', '#3a86ff'];

  function persistHighScoreIfNeeded() {
    if (state.highScore > highScore) {
      highScore = state.highScore;
      saveHighScore(highScore);
    }
  }

  function resetGame() {
    persistHighScoreIfNeeded();
    state = Logic.createInitialState();
    state.highScore = highScore;
  }

  function handlePrimaryAction() {
    if (state.status === 'ready') {
      Logic.launchBall(state);
    } else if (state.status === 'playing' || state.status === 'paused') {
      Logic.togglePause(state);
    } else if (state.status === 'won') {
      Logic.advanceLevel(state);
    } else if (state.status === 'gameover') {
      resetGame();
      Logic.launchBall(state);
    }
  }

  function getCanvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * canvas.width;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keys.right = true;
    } else if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      handlePrimaryAction();
    } else if (e.key === 'r' || e.key === 'R') {
      resetGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keys.right = false;
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    Logic.setPaddleCenter(state, getCanvasX(e.clientX));
  });

  canvas.addEventListener('click', () => {
    if (state.status === 'ready' || state.status === 'gameover' || state.status === 'won') {
      handlePrimaryAction();
    }
  });

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 0) {
        e.preventDefault();
        Logic.setPaddleCenter(state, getCanvasX(e.touches[0].clientX));
      }
    },
    { passive: false }
  );

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
      Logic.setPaddleCenter(state, getCanvasX(e.touches[0].clientX));
    }
    if (state.status === 'ready' || state.status === 'gameover' || state.status === 'won') {
      handlePrimaryAction();
    }
  });

  function drawRoundedRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function render() {
    // Background
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(0, 0, state.width, state.height);

    // HUD
    const remainingBricks = state.bricks.filter((b) => b.alive).length;
    const comboMultiplier = Logic.getComboMultiplier(state.combo);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Score: ${state.score}`, 20, 26);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Best: ${state.highScore}`, 20, 44);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Level ${state.level}`, state.width / 2, 26);
    if (comboMultiplier > 1) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Combo x${comboMultiplier}`, state.width / 2, 44);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Lives: ${state.lives}`, state.width - 20, 26);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Bricks: ${remainingBricks}`, state.width - 20, 44);

    // Bricks
    for (const brick of state.bricks) {
      if (!brick.alive) {
        continue;
      }
      const color = ROW_COLORS[brick.row % ROW_COLORS.length];
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = brick.hits < brick.maxHits ? 0.55 : 1;
      drawRoundedRect(brick.x, brick.y, brick.width, brick.height, 4);
      ctx.fill();

      if (brick.hits > 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Paddle
    ctx.save();
    ctx.fillStyle = '#00f5d4';
    drawRoundedRect(
      state.paddle.x,
      state.paddle.y,
      state.paddle.width,
      state.paddle.height,
      7
    );
    ctx.fill();
    ctx.restore();

    // Ball
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(state.ball.x, state.ball.y, state.ball.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Status overlays
    if (state.status !== 'playing') {
      ctx.save();
      ctx.fillStyle = 'rgba(11, 14, 26, 0.55)';
      ctx.fillRect(0, 0, state.width, state.height);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';

      let title = '';
      let subtitle = '';
      if (state.status === 'ready') {
        if (
          state.level === 1 &&
          state.score === 0 &&
          state.lives === Logic.CONFIG.initialLives
        ) {
          title = 'NEON BREAKOUT';
        } else if (state.ball.stuck && remainingBricks === state.bricks.length) {
          title = `LEVEL ${state.level}`;
        } else {
          title = 'READY';
        }
        subtitle = 'Click or press Space to launch';
      } else if (state.status === 'paused') {
        title = 'PAUSED';
        subtitle = 'Press Space to resume';
      } else if (state.status === 'gameover') {
        title = 'GAME OVER';
        subtitle = `Score: ${state.score} • Best: ${state.highScore} • Click or press Space to try again`;
      } else if (state.status === 'won') {
        title = `LEVEL ${state.level} CLEARED!`;
        subtitle = `Score: ${state.score} • Click or press Space for Level ${state.level + 1}`;
      }

      ctx.fillText(title, state.width / 2, state.height / 2 - 12);
      ctx.font = '18px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(subtitle, state.width / 2, state.height / 2 + 24);
      ctx.restore();
    }
  }

  let lastTime = performance.now();

  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    let direction = 0;
    if (keys.left) direction -= 1;
    if (keys.right) direction += 1;
    if (direction !== 0) {
      Logic.movePaddle(state, direction, dt);
    }

    Logic.stepGame(state, dt);
    persistHighScoreIfNeeded();
    render();
    requestAnimationFrame(loop);
  }

  render();
  requestAnimationFrame(loop);
})();
