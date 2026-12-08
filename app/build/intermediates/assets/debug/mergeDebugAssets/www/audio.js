/**
 * BOMBSCOUTER — 8-Bit GameBoy Chiptune Synthesizer & Native Haptics Bridge
 * 100% offline Web Audio API pulse/triangle/noise synthesis + Android Vibrator bridge.
 */
(function (root) {
  'use strict';

  const AudioCtx = root.AudioContext || root.webkitAudioContext;

  const SoundFX = {
    ctx: null,
    sfxEnabled: true,
    hapticEnabled: true,
    noiseBuffer: null,

    ensureContext: function () {
      if (!this.sfxEnabled || !AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    },

    getNoiseBuffer: function (ctx) {
      if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
        return this.noiseBuffer;
      }
      const len = Math.floor(ctx.sampleRate * 0.45);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // 8-bit stepped LFSR-style crunchy noise
      let hold = 0;
      for (let i = 0; i < len; i++) {
        if (i % 6 === 0) {
          hold = Math.random() * 2 - 1;
        }
        data[i] = hold;
      }
      this.noiseBuffer = buffer;
      return buffer;
    },

    tone: function (freq, startOffset, duration, type, volume, endFreq) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + (startOffset || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }

      const vol = volume || 0.12;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    },

    noise: function (startOffset, duration, volume, cutoffHz) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + (startOffset || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz || 1400, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.01);
    },

    vibrate: function (type) {
      if (!this.hapticEnabled) return;
      try {
        if (root.AndroidBridge && typeof root.AndroidBridge.vibrate === 'function') {
          root.AndroidBridge.vibrate(type);
        } else if (root.navigator && typeof root.navigator.vibrate === 'function') {
          const map = {
            tap: 12,
            pickup: 16,
            place: 24,
            invalid: [18, 25, 18],
            explode: [60, 35, 110, 35, 70],
            victory: [35, 45, 35, 45, 90],
            alarm: [85, 60, 85, 60, 120],
          };
          root.navigator.vibrate(map[type] || 15);
        }
      } catch (e) {}
    },

    playBoot: function () {
      // Classic GameBoy "ba-ding!"
      this.tone(1046.5, 0.0, 0.09, 'square', 0.11);
      this.tone(2093.0, 0.085, 0.32, 'square', 0.12);
    },

    playTap: function () {
      this.tone(660, 0, 0.045, 'square', 0.09, 880);
      this.vibrate('tap');
    },

    playPickup: function () {
      this.tone(420, 0, 0.055, 'square', 0.09, 640);
      this.vibrate('pickup');
    },

    playSnap: function () {
      this.tone(520, 0, 0.02, 'triangle', 0.06);
    },

    playPlace: function (safeCount) {
      this.tone(240, 0, 0.05, 'triangle', 0.14, 180);
      const pitch = 523.25 + Math.min(safeCount || 1, 5) * 55;
      this.tone(pitch, 0.035, 0.08, 'square', 0.09, pitch * 1.15);
      this.vibrate('place');
    },

    playInvalid: function () {
      this.tone(190, 0, 0.07, 'square', 0.1, 130);
      this.tone(140, 0.075, 0.08, 'square', 0.1, 100);
      this.vibrate('invalid');
    },

    playFlag: function () {
      this.tone(880, 0, 0.04, 'square', 0.07, 1175);
      this.vibrate('tap');
    },

    playTrayReset: function () {
      this.tone(392, 0.0, 0.06, 'square', 0.09);
      this.tone(523.25, 0.065, 0.06, 'square', 0.09);
      this.tone(659.25, 0.13, 0.11, 'square', 0.1);
      this.vibrate('pickup');
    },

    playExplode: function () {
      // Crunchy 8-bit blast + sub square rumble
      this.noise(0, 0.36, 0.28, 1800);
      this.tone(180, 0, 0.26, 'sawtooth', 0.18, 42);
      this.tone(110, 0.04, 0.32, 'square', 0.14, 34);
      this.vibrate('explode');
    },

    playCountdownTick: function () {
      this.tone(988, 0, 0.045, 'square', 0.08);
    },

    playVictory: function () {
      // Heroic 8-bit chiptune march fanfare
      const notes = [
        [523.25, 0.0, 0.09],
        [659.25, 0.09, 0.09],
        [783.99, 0.18, 0.09],
        [1046.5, 0.28, 0.22],
        [783.99, 0.52, 0.09],
        [1046.5, 0.62, 0.35],
      ];
      for (let i = 0; i < notes.length; i++) {
        this.tone(notes[i][0], notes[i][1], notes[i][2], 'square', 0.12);
        this.tone(notes[i][0] / 2, notes[i][1], notes[i][2], 'triangle', 0.09);
      }
      this.vibrate('victory');
    },

    playAlarm: function () {
      // Urgent 8-bit siren alarm (US-03 Bad Ending)
      for (let i = 0; i < 3; i++) {
        const t = i * 0.28;
        this.tone(740, t, 0.12, 'square', 0.13, 520);
        this.tone(520, t + 0.13, 0.12, 'square', 0.13, 740);
      }
      this.vibrate('alarm');
    },
  };

  root.BombScouterAudio = SoundFX;
})(typeof self !== 'undefined' ? self : this);
