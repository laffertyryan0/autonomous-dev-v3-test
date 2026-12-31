const assert = require('assert');
const Audio = require('../js/audio.js');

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

function createMemoryStorage(initial = {}) {
  const data = Object.assign({}, initial);
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    data,
  };
}

function createFakeAudioContext(initialState = 'running') {
  const oscillators = [];
  const gains = [];
  let resumedCount = 0;

  const ctx = {
    state: initialState,
    currentTime: 1.0,
    destination: { id: 'destination' },
    resume() {
      resumedCount += 1;
      ctx.state = 'running';
      return Promise.resolve();
    },
    createOscillator() {
      const freqCalls = [];
      const osc = {
        type: 'sine',
        startedAt: null,
        stoppedAt: null,
        connectedTo: null,
        freqCalls,
        frequency: {
          setValueAtTime(val, t) {
            freqCalls.push({ fn: 'setValueAtTime', val, t });
          },
          exponentialRampToValueAtTime(val, t) {
            freqCalls.push({ fn: 'exponentialRampToValueAtTime', val, t });
          },
        },
        connect(node) {
          osc.connectedTo = node;
        },
        start(t) {
          osc.startedAt = t;
        },
        stop(t) {
          osc.stoppedAt = t;
        },
      };
      oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gainCalls = [];
      const gain = {
        connectedTo: null,
        gainCalls,
        gain: {
          setValueAtTime(val, t) {
            gainCalls.push({ fn: 'setValueAtTime', val, t });
          },
          exponentialRampToValueAtTime(val, t) {
            gainCalls.push({ fn: 'exponentialRampToValueAtTime', val, t });
          },
        },
        connect(node) {
          gain.connectedTo = node;
        },
      };
      gains.push(gain);
      return gain;
    },
    getStats() {
      return { oscillators, gains, resumedCount };
    },
  };

  return ctx;
}

test('createAudioController defaults to unmuted and persists mute toggles', () => {
  const storage = createMemoryStorage();
  const controller = Audio.createAudioController({
    storage,
    audioContextFactory: null,
  });

  assert.strictEqual(controller.isMuted(), false);
  assert.strictEqual(controller.toggleMute(), true);
  assert.strictEqual(controller.isMuted(), true);
  assert.strictEqual(storage.data[Audio.DEFAULT_STORAGE_KEY], 'true');

  assert.strictEqual(controller.toggleMute(), false);
  assert.strictEqual(controller.isMuted(), false);
  assert.strictEqual(storage.data[Audio.DEFAULT_STORAGE_KEY], 'false');
});

test('createAudioController loads persisted muted state from storage', () => {
  const storage = createMemoryStorage({
    [Audio.DEFAULT_STORAGE_KEY]: 'true',
  });
  const controller = Audio.createAudioController({
    storage,
    audioContextFactory: null,
  });

  assert.strictEqual(controller.isMuted(), true);
});

test('createAudioController tolerates throwing storage', () => {
  const brokenStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  const controller = Audio.createAudioController({
    storage: brokenStorage,
    audioContextFactory: null,
  });

  assert.strictEqual(controller.isMuted(), false);
  assert.strictEqual(controller.setMuted(true), true);
  assert.strictEqual(controller.isMuted(), true);
});

test('playing sounds synthesizes oscillators and resumes suspended context', () => {
  const fakeCtx = createFakeAudioContext('suspended');
  let createdCount = 0;
  const controller = Audio.createAudioController({
    storage: createMemoryStorage(),
    audioContextFactory: () => {
      createdCount += 1;
      return fakeCtx;
    },
  });

  assert.strictEqual(controller.playPaddleHit(), true);
  assert.strictEqual(controller.playWallHit(), true);
  assert.strictEqual(controller.playLaunch(), true);
  assert.strictEqual(controller.playLifeLost(), true);
  assert.strictEqual(controller.playLevelCleared(), true);
  assert.strictEqual(controller.playGameOver(), true);

  const stats = fakeCtx.getStats();
  assert.strictEqual(createdCount, 1);
  assert.strictEqual(stats.resumedCount, 1);
  // 1 paddle + 1 wall + 1 launch + 1 lifeLost + 4 levelCleared + 4 gameOver = 12
  assert.strictEqual(stats.oscillators.length, 12);
  assert.strictEqual(stats.gains.length, 12);
  for (let i = 0; i < stats.oscillators.length; i++) {
    const osc = stats.oscillators[i];
    const gain = stats.gains[i];
    assert.strictEqual(osc.connectedTo, gain);
    assert.strictEqual(gain.connectedTo, fakeCtx.destination);
    assert.ok(osc.stoppedAt > osc.startedAt);
  }
});

test('muted controller does not create AudioContext or play sounds', () => {
  let createdCount = 0;
  const controller = Audio.createAudioController({
    storage: createMemoryStorage({ [Audio.DEFAULT_STORAGE_KEY]: 'true' }),
    audioContextFactory: () => {
      createdCount += 1;
      return createFakeAudioContext();
    },
  });

  assert.strictEqual(controller.playPaddleHit(), false);
  assert.strictEqual(controller.playBrickDestroy(3), false);
  assert.strictEqual(createdCount, 0);
});

test('brick sound pitch scales up with combo and caps cleanly', () => {
  const fakeCtx = createFakeAudioContext('running');
  const controller = Audio.createAudioController({
    storage: createMemoryStorage(),
    audioContextFactory: () => fakeCtx,
  });

  controller.playBrickHit(0);
  controller.playBrickHit(5);
  controller.playBrickDestroy(5);

  const { oscillators } = fakeCtx.getStats();
  const baseFreq = oscillators[0].freqCalls[0].val;
  const comboFreq = oscillators[1].freqCalls[0].val;
  assert.ok(comboFreq > baseFreq);
  assert.strictEqual(Audio.getComboPitchScale(0), 1);
  assert.strictEqual(Audio.getComboPitchScale(-2), 1);
  assert.strictEqual(
    Audio.getComboPitchScale(100),
    Audio.getComboPitchScale(16)
  );
});

test('missing AudioContext gracefully no-ops without throwing', () => {
  const controller = Audio.createAudioController({
    storage: createMemoryStorage(),
    audioContextFactory: null,
  });

  assert.strictEqual(controller.playBrickHit(2), false);
  assert.strictEqual(controller.playGameOver(), false);
});
