(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BreakoutAudio = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_STORAGE_KEY = 'neon-breakout-muted';

  function getDefaultStorage() {
    try {
      return typeof window !== 'undefined' && window.localStorage
        ? window.localStorage
        : null;
    } catch (err) {
      return null;
    }
  }

  function getDefaultAudioContextFactory() {
    if (typeof window === 'undefined') {
      return null;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    return typeof Ctx === 'function' ? () => new Ctx() : null;
  }

  function loadMuted(storage, key) {
    if (!storage || typeof storage.getItem !== 'function') {
      return false;
    }
    try {
      return storage.getItem(key) === 'true';
    } catch (err) {
      return false;
    }
  }

  function saveMuted(storage, key, muted) {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      storage.setItem(key, muted ? 'true' : 'false');
    } catch (err) {
      // Ignore storage errors (e.g. private browsing or disabled storage)
    }
  }

  function playTone(ctx, options) {
    const {
      type = 'sine',
      freq = 440,
      endFreq = null,
      duration = 0.08,
      volume = 0.12,
      delay = 0,
    } = options;

    const start = (typeof ctx.currentTime === 'number' ? ctx.currentTime : 0) + delay;
    const end = start + duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, end);
    }

    gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(end + 0.01);
  }

  function getComboPitchScale(combo) {
    if (!Number.isFinite(combo) || combo <= 0) {
      return 1;
    }
    const capped = Math.min(combo, 16);
    return Math.pow(1.045, capped);
  }

  function createAudioController(options = {}) {
    const storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
    const storage =
      options.storage !== undefined ? options.storage : getDefaultStorage();
    const audioContextFactory =
      options.audioContextFactory !== undefined
        ? options.audioContextFactory
        : getDefaultAudioContextFactory();

    let muted = loadMuted(storage, storageKey);
    let ctx = null;

    function ensureContext() {
      if (muted || typeof audioContextFactory !== 'function') {
        return null;
      }
      if (!ctx) {
        try {
          ctx = audioContextFactory();
        } catch (err) {
          return null;
        }
      }
      if (!ctx) {
        return null;
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          const result = ctx.resume();
          if (result && typeof result.catch === 'function') {
            result.catch(() => {});
          }
        } catch (err) {
          // Ignore resume errors before user gesture
        }
      }
      return ctx;
    }

    function isMuted() {
      return muted;
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      saveMuted(storage, storageKey, muted);
      return muted;
    }

    function toggleMute() {
      return setMuted(!muted);
    }

    function playWallHit() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      playTone(audioCtx, {
        type: 'sine',
        freq: 210,
        endFreq: 170,
        duration: 0.045,
        volume: 0.08,
      });
      return true;
    }

    function playPaddleHit() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      playTone(audioCtx, {
        type: 'triangle',
        freq: 260,
        endFreq: 440,
        duration: 0.075,
        volume: 0.12,
      });
      return true;
    }

    function playBrickHit(combo = 0) {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      const scale = getComboPitchScale(combo);
      playTone(audioCtx, {
        type: 'triangle',
        freq: 340 * scale,
        endFreq: 420 * scale,
        duration: 0.06,
        volume: 0.1,
      });
      return true;
    }

    function playBrickDestroy(combo = 0) {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      const scale = getComboPitchScale(combo);
      playTone(audioCtx, {
        type: 'square',
        freq: 440 * scale,
        endFreq: 620 * scale,
        duration: 0.075,
        volume: 0.085,
      });
      playTone(audioCtx, {
        type: 'triangle',
        freq: 660 * scale,
        endFreq: 780 * scale,
        duration: 0.085,
        volume: 0.065,
        delay: 0.025,
      });
      return true;
    }

    function playLaunch() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      playTone(audioCtx, {
        type: 'sine',
        freq: 280,
        endFreq: 560,
        duration: 0.11,
        volume: 0.1,
      });
      return true;
    }

    function playLifeLost() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      playTone(audioCtx, {
        type: 'sawtooth',
        freq: 240,
        endFreq: 95,
        duration: 0.26,
        volume: 0.11,
      });
      return true;
    }

    function playLevelCleared() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        playTone(audioCtx, {
          type: 'triangle',
          freq,
          endFreq: freq * 1.02,
          duration: 0.12,
          volume: 0.1,
          delay: idx * 0.075,
        });
      });
      return true;
    }

    function playGameOver() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      const notes = [392, 349.23, 311.13, 261.63];
      notes.forEach((freq, idx) => {
        playTone(audioCtx, {
          type: 'sawtooth',
          freq,
          endFreq: freq * 0.96,
          duration: 0.16,
          volume: 0.09,
          delay: idx * 0.11,
        });
      });
      return true;
    }

    return {
      isMuted,
      setMuted,
      toggleMute,
      playWallHit,
      playPaddleHit,
      playBrickHit,
      playBrickDestroy,
      playLaunch,
      playLifeLost,
      playLevelCleared,
      playGameOver,
    };
  }

  return {
    DEFAULT_STORAGE_KEY,
    getComboPitchScale,
    createAudioController,
  };
});
