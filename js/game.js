(function () {
  const Logic = window.BreakoutLogic;
  const audio = window.BreakoutAudio
    ? window.BreakoutAudio.createAudioController()
    : null;
  const canvas = document.getElementById('gameCanvas');
  const muteButton = document.getElementById('muteToggle');
  const ctx = canvas.getContext('2d');

  const HIGH_SCORE_STORAGE_KEY = 'neon-breakout-high-score';
  const HUD_HEIGHT = 56;
  const MAX_TRAIL_POINTS = 10;
  const MAX_PARTICLES = 180;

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

  function updateMuteButton() {
    if (!muteButton || !audio) {
      return;
    }
    const muted = audio.isMuted();
    muteButton.textContent = muted ? 'Sound: Off' : 'Sound: On';
    muteButton.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteButton.classList.toggle('is-muted', muted);
  }

  function toggleMute() {
    if (!audio) {
      return;
    }
    audio.toggleMute();
    updateMuteButton();
  }

  updateMuteButton();

  let highScore = loadHighScore();
  let state = Logic.createInitialState();
  state.highScore = highScore;

  const keys = {
    left: false,
    right: false,
  };

  const ROW_COLORS = ['#ff2e93', '#ff6b35', '#ffd23f', '#00f5d4', '#3a86ff'];

  const effects = {
    particles: [],
    popups: [],
    trail: [],
    shakeTime: 0,
    shakeDuration: 0,
    shakeMagnitude: 0,
    paddleFlash: 0,
    damageFlash: 0,
    elapsed: 0,
  };

  function clearEffects() {
    effects.particles.length = 0;
    effects.popups.length = 0;
    effects.trail.length = 0;
    effects.shakeTime = 0;
    effects.shakeDuration = 0;
    effects.shakeMagnitude = 0;
    effects.paddleFlash = 0;
    effects.damageFlash = 0;
  }

  function triggerShake(magnitude, duration) {
    if (magnitude >= effects.shakeMagnitude || effects.shakeTime <= 0) {
      effects.shakeMagnitude = magnitude;
      effects.shakeDuration = duration;
      effects.shakeTime = duration;
    }
  }

  function spawnParticles(x, y, color, count, speedMin, speedMax) {
    for (let i = 0; i < count; i++) {
      if (effects.particles.length >= MAX_PARTICLES) {
        effects.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.28 + Math.random() * 0.34;
      effects.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 1.8 + Math.random() * 2.6,
        color,
        life: maxLife,
        maxLife,
      });
    }
  }

  function spawnPopup(x, y, text, color) {
    effects.popups.push({
      x,
      y,
      text,
      color,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  function getBrickCenter(brick) {
    if (
      brick &&
      typeof brick.x === 'number' &&
      typeof brick.y === 'number' &&
      typeof brick.width === 'number' &&
      typeof brick.height === 'number'
    ) {
      return {
        x: brick.x + brick.width / 2,
        y: brick.y + brick.height / 2,
      };
    }
    return { x: state.ball.x, y: state.ball.y };
  }

  function getBrickColor(brick) {
    if (brick && typeof brick.row === 'number') {
      return ROW_COLORS[brick.row % ROW_COLORS.length];
    }
    return '#00f5d4';
  }

  function handleStepEvents(events, scoreDelta) {
    if (!events) {
      return;
    }

    if (events.paddleHit) {
      effects.paddleFlash = 1;
      spawnParticles(
        state.ball.x,
        state.paddle.y,
        '#00f5d4',
        7,
        55,
        150
      );
      if (audio) {
        audio.playPaddleHit();
      }
    }

    if (events.wallHit) {
      spawnParticles(state.ball.x, state.ball.y, '#94a3b8', 5, 40, 120);
      if (audio) {
        audio.playWallHit();
      }
    }

    if (events.brickDestroyed) {
      const center = getBrickCenter(events.brickDestroyed);
      const color = getBrickColor(events.brickDestroyed);
      spawnParticles(center.x, center.y, color, 16, 70, 230);
      triggerShake(3.2, 0.12);
      if (scoreDelta > 0) {
        spawnPopup(center.x, center.y - 4, `+${scoreDelta}`, color);
      }
      if (audio) {
        audio.playBrickDestroy(state.combo);
      }
    } else if (events.brickHit) {
      const center = getBrickCenter(events.brickHit);
      const color = getBrickColor(events.brickHit);
      spawnParticles(center.x, center.y, color, 8, 50, 150);
      if (scoreDelta > 0) {
        spawnPopup(center.x, center.y - 4, `+${scoreDelta}`, '#e2e8f0');
      }
      if (audio) {
        audio.playBrickHit(state.combo);
      }
    }

    if (events.lifeLost) {
      effects.damageFlash = 1;
      effects.trail.length = 0;
      triggerShake(6.5, 0.24);
      if (audio) {
        if (events.gameOver) {
          audio.playGameOver();
        } else {
          audio.playLifeLost();
        }
      }
    }

    if (events.levelCleared) {
      effects.trail.length = 0;
      spawnParticles(state.width / 2, state.height / 2, '#00f5d4', 24, 90, 280);
      spawnParticles(state.width / 2, state.height / 2, '#ffd23f', 24, 90, 280);
      if (audio) {
        audio.playLevelCleared();
      }
    }
  }

  function updateEffects(dt) {
    effects.elapsed += dt;

    if (effects.shakeTime > 0) {
      effects.shakeTime = Math.max(0, effects.shakeTime - dt);
      if (effects.shakeTime === 0) {
        effects.shakeMagnitude = 0;
      }
    }

    if (effects.paddleFlash > 0) {
      effects.paddleFlash = Math.max(0, effects.paddleFlash - dt * 5.5);
    }

    if (effects.damageFlash > 0) {
      effects.damageFlash = Math.max(0, effects.damageFlash - dt * 2.8);
    }

    if (state.status === 'playing' && !state.ball.stuck) {
      effects.trail.push({ x: state.ball.x, y: state.ball.y });
      if (effects.trail.length > MAX_TRAIL_POINTS) {
        effects.trail.shift();
      }
    } else if (state.ball.stuck) {
      effects.trail.length = 0;
    }

    for (let i = effects.particles.length - 1; i >= 0; i--) {
      const p = effects.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        effects.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.25, dt);
      p.vy = p.vy * Math.pow(0.25, dt) + 180 * dt;
    }

    for (let i = effects.popups.length - 1; i >= 0; i--) {
      const popup = effects.popups[i];
      popup.life -= dt;
      if (popup.life <= 0) {
        effects.popups.splice(i, 1);
        continue;
      }
      popup.y -= 36 * dt;
    }
  }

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
    clearEffects();
  }

  function handlePrimaryAction() {
    if (state.status === 'ready') {
      Logic.launchBall(state);
      if (audio) {
        audio.playLaunch();
      }
    } else if (state.status === 'playing' || state.status === 'paused') {
      Logic.togglePause(state);
    } else if (state.status === 'won') {
      Logic.advanceLevel(state);
      effects.trail.length = 0;
    } else if (state.status === 'gameover') {
      resetGame();
      Logic.launchBall(state);
      if (audio) {
        audio.playLaunch();
      }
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
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keys.right = false;
    }
  });

  if (muteButton) {
    muteButton.addEventListener('click', () => {
      toggleMute();
      muteButton.blur();
    });
  }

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

  function drawBackground() {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, state.height);
    bgGrad.addColorStop(0, '#090d1b');
    bgGrad.addColorStop(0.55, '#0c1124');
    bgGrad.addColorStop(1, '#111633');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, state.width, state.height);

    // Subtle neon grid below HUD
    ctx.save();
    ctx.strokeStyle = 'rgba(58, 134, 255, 0.065)';
    ctx.lineWidth = 1;
    const gridSize = 40;

    for (let x = gridSize; x < state.width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, HUD_HEIGHT);
      ctx.lineTo(x + 0.5, state.height);
      ctx.stroke();
    }
    for (let y = HUD_HEIGHT + gridSize; y < state.height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(state.width, y + 0.5);
      ctx.stroke();
    }

    // Soft bottom glow beneath paddle zone
    const floorGlow = ctx.createRadialGradient(
      state.width / 2,
      state.height + 20,
      20,
      state.width / 2,
      state.height + 20,
      360
    );
    floorGlow.addColorStop(0, 'rgba(0, 245, 212, 0.12)');
    floorGlow.addColorStop(1, 'rgba(0, 245, 212, 0)');
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, state.height - 160, state.width, 160);
    ctx.restore();
  }

  function drawHud(remainingBricks) {
    const comboMultiplier = Logic.getComboMultiplier(state.combo);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 22, 0.82)';
    ctx.fillRect(0, 0, state.width, HUD_HEIGHT);

    const lineGrad = ctx.createLinearGradient(0, HUD_HEIGHT, state.width, HUD_HEIGHT);
    lineGrad.addColorStop(0, 'rgba(255, 46, 147, 0.55)');
    lineGrad.addColorStop(0.5, 'rgba(0, 245, 212, 0.7)');
    lineGrad.addColorStop(1, 'rgba(58, 134, 255, 0.55)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(0, HUD_HEIGHT - 1, state.width, 1.5);

    // Left: Score & Best
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`SCORE  ${state.score}`, 20, 25);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`BEST  ${state.highScore}`, 20, 44);

    // Center: Level & Combo badge
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`LEVEL ${state.level}`, state.width / 2, 25);

    if (comboMultiplier > 1) {
      const pulse = 0.85 + 0.15 * Math.sin(effects.elapsed * 10);
      ctx.save();
      ctx.shadowColor = '#ffd23f';
      ctx.shadowBlur = 10 * pulse;
      ctx.fillStyle = '#ffd23f';
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(`COMBO x${comboMultiplier}`, state.width / 2, 44);
      ctx.restore();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(`BRICKS  ${remainingBricks}`, state.width / 2, 44);
    }

    // Right: Life orbs & Bricks count when combo is shown
    const maxVisiblePips = 5;
    const pipCount = Math.min(state.lives, maxVisiblePips);
    const pipSpacing = 16;
    const rightEdge = state.width - 20;

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    if (state.lives > maxVisiblePips) {
      ctx.fillText(`LIVES x${state.lives}`, rightEdge, 24);
    } else {
      for (let i = 0; i < pipCount; i++) {
        const cx = rightEdge - 6 - i * pipSpacing;
        const cy = 20;
        ctx.save();
        ctx.shadowColor = '#ff2e93';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ff2e93';
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd6ea';
        ctx.beginPath();
        ctx.arc(cx - 1.5, cy - 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'LIVES',
        rightEdge - pipCount * pipSpacing - 8,
        24
      );
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`BRICKS  ${remainingBricks}`, rightEdge, 44);
    ctx.restore();
  }

  function drawBricks() {
    for (const brick of state.bricks) {
      if (!brick.alive) {
        continue;
      }
      const color = ROW_COLORS[brick.row % ROW_COLORS.length];
      const isDamaged = brick.hits < brick.maxHits;

      ctx.save();
      ctx.globalAlpha = isDamaged ? 0.68 : 1;
      ctx.shadowColor = color;
      ctx.shadowBlur = isDamaged ? 6 : 12;

      drawRoundedRect(brick.x, brick.y, brick.width, brick.height, 5);
      ctx.fillStyle = color;
      ctx.fill();

      // Top glossy bevel highlight
      ctx.shadowBlur = 0;
      const bevelGrad = ctx.createLinearGradient(
        brick.x,
        brick.y,
        brick.x,
        brick.y + brick.height
      );
      bevelGrad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
      bevelGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
      bevelGrad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
      ctx.fillStyle = bevelGrad;
      ctx.fill();

      // Armored border for multi-hit bricks
      if (brick.hits > 1) {
        ctx.strokeStyle = brick.hits >= 3 ? '#ffffff' : 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = brick.hits >= 3 ? 2.4 : 1.6;
        ctx.stroke();

        if (brick.hits >= 3) {
          ctx.strokeStyle = 'rgba(11, 14, 26, 0.5)';
          ctx.lineWidth = 1;
          drawRoundedRect(brick.x + 3, brick.y + 3, brick.width - 6, brick.height - 6, 3);
          ctx.stroke();
        }
      }

      // Crack lines on damaged bricks
      if (isDamaged) {
        const cx = brick.x + brick.width * 0.5;
        const cy = brick.y + brick.height * 0.5;
        ctx.strokeStyle = 'rgba(11, 14, 26, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - 10, brick.y + 2);
        ctx.lineTo(cx - 2, cy + 1);
        ctx.lineTo(cx + 6, cy - 3);
        ctx.lineTo(cx + 12, brick.y + brick.height - 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawPaddle() {
    const p = state.paddle;
    ctx.save();
    ctx.shadowColor = effects.paddleFlash > 0 ? '#ffffff' : '#00f5d4';
    ctx.shadowBlur = 16 + effects.paddleFlash * 12;

    const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.width, p.y);
    grad.addColorStop(0, '#00f5d4');
    grad.addColorStop(0.5, effects.paddleFlash > 0.2 ? '#ffffff' : '#7efce9');
    grad.addColorStop(1, '#3a86ff');

    drawRoundedRect(p.x, p.y, p.width, p.height, 7);
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner specular strip
    ctx.shadowBlur = 0;
    drawRoundedRect(p.x + 8, p.y + 2.5, p.width - 16, 3.5, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
    ctx.restore();
  }

  function drawBallAndTrail() {
    // Motion trail
    for (let i = 0; i < effects.trail.length; i++) {
      const point = effects.trail[i];
      const t = (i + 1) / (effects.trail.length + 1);
      ctx.save();
      ctx.globalAlpha = t * 0.35;
      ctx.fillStyle = '#00f5d4';
      ctx.beginPath();
      ctx.arc(point.x, point.y, state.ball.radius * (0.45 + 0.45 * t), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ball orb
    const b = state.ball;
    ctx.save();
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 16;
    const ballGrad = ctx.createRadialGradient(
      b.x - b.radius * 0.3,
      b.y - b.radius * 0.3,
      1,
      b.x,
      b.y,
      b.radius
    );
    ballGrad.addColorStop(0, '#ffffff');
    ballGrad.addColorStop(0.65, '#e0fffa');
    ballGrad.addColorStop(1, '#00f5d4');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEffects() {
    // Particles
    for (const p of effects.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score popups
    for (const popup of effects.popups) {
      const alpha = Math.max(0, popup.life / popup.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.font = '700 14px system-ui, -apple-system, sans-serif';
      ctx.shadowColor = popup.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
      ctx.restore();
    }

    // Life lost vignette flash
    if (effects.damageFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 46, 147, ${effects.damageFlash * 0.28})`;
      ctx.fillRect(0, 0, state.width, state.height);
      ctx.restore();
    }
  }

  function drawOverlay(remainingBricks) {
    if (state.status === 'playing') {
      return;
    }

    let title = '';
    let subtitle = '';
    let accent = '#00f5d4';

    if (state.status === 'ready') {
      if (
        state.level === 1 &&
        state.score === 0 &&
        state.lives === Logic.CONFIG.initialLives
      ) {
        title = 'NEON BREAKOUT';
        subtitle = 'Click or press Space to launch';
      } else if (state.ball.stuck && remainingBricks === state.bricks.length) {
        title = `LEVEL ${state.level}`;
        subtitle = state.layoutName
          ? `${state.layoutName}  •  Click or press Space to launch`
          : 'Click or press Space to launch';
      } else {
        title = 'READY';
        subtitle = 'Click or press Space to launch';
      }
      accent = '#00f5d4';
    } else if (state.status === 'paused') {
      title = 'PAUSED';
      subtitle = 'Press Space to resume';
      accent = '#3a86ff';
    } else if (state.status === 'gameover') {
      title = 'GAME OVER';
      subtitle = `Score: ${state.score}  •  Best: ${state.highScore}  •  Click or press Space to try again`;
      accent = '#ff2e93';
    } else if (state.status === 'won') {
      const nextLayout =
        typeof Logic.getLevelLayout === 'function'
          ? Logic.getLevelLayout(state.level + 1)
          : null;
      title = `LEVEL ${state.level} CLEARED!`;
      subtitle = nextLayout
        ? `Score: ${state.score}  •  Next: ${nextLayout.name}  •  Space to continue`
        : `Score: ${state.score}  •  Click or press Space for Level ${state.level + 1}`;
      accent = '#ffd23f';
    }

    ctx.save();
    ctx.fillStyle = 'rgba(6, 9, 20, 0.62)';
    ctx.fillRect(0, HUD_HEIGHT, state.width, state.height - HUD_HEIGHT);

    const cardWidth = Math.min(state.width - 80, 520);
    const cardHeight = 144;
    const cardX = (state.width - cardWidth) / 2;
    const cardY = (state.height - cardHeight) / 2 + 12;

    ctx.shadowColor = accent;
    ctx.shadowBlur = 24;
    drawRoundedRect(cardX, cardY, cardWidth, cardHeight, 14);
    ctx.fillStyle = 'rgba(11, 16, 34, 0.92)';
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, state.width / 2, cardY + 62);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, state.width / 2, cardY + 104);
    ctx.restore();
  }

  function render() {
    const remainingBricks = state.bricks.filter((b) => b.alive).length;

    ctx.save();
    if (effects.shakeTime > 0 && effects.shakeDuration > 0) {
      const decay = effects.shakeTime / effects.shakeDuration;
      const offsetX = (Math.random() * 2 - 1) * effects.shakeMagnitude * decay;
      const offsetY = (Math.random() * 2 - 1) * effects.shakeMagnitude * decay;
      ctx.translate(offsetX, offsetY);
    }

    drawBackground();
    drawBricks();
    drawPaddle();
    drawBallAndTrail();
    drawEffects();
    ctx.restore();

    drawHud(remainingBricks);
    drawOverlay(remainingBricks);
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

    const prevScore = state.score;
    const events = Logic.stepGame(state, dt);
    const scoreDelta = state.score - prevScore;

    handleStepEvents(events, scoreDelta);
    updateEffects(dt);
    persistHighScoreIfNeeded();
    render();
    requestAnimationFrame(loop);
  }

  render();
  requestAnimationFrame(loop);
})();
