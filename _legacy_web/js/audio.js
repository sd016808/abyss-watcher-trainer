/* =========================================================
   深淵討伐 — 程序化音效引擎（Web Audio API，零外部音檔）
   ========================================================= */
(function () {
  'use strict';

  class AbyssAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.muted = false;
      this.droneStarted = false;
    }

    /* 第一次使用者互動時建立 AudioContext（避開瀏覽器自動播放限制） */
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        try {
          this.ctx = new AC();
        } catch (err) {
          return false;
        }
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);

        const len = Math.floor(this.ctx.sampleRate * 1.6);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;

        this.startDrone();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.55, t + 0.09);
      }
    }

    /* 低沉的深淵環境持續音 */
    startDrone() {
      if (this.droneStarted || !this.ctx) return;
      this.droneStarted = true;
      const c = this.ctx;
      const t = c.currentTime;
      const bus = c.createGain();
      bus.gain.value = 0.05;

      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 148;
      filter.Q.value = 0.7;

      const voices = [
        { f: 55, type: 'sawtooth', g: 0.22 },
        { f: 55.7, type: 'sawtooth', g: 0.16 },
        { f: 82.41, type: 'sine', g: 0.22 }
      ];
      for (const v of voices) {
        const osc = c.createOscillator();
        osc.type = v.type;
        osc.frequency.value = v.f;
        const og = c.createGain();
        og.gain.value = v.g;
        osc.connect(og);
        og.connect(filter);
        osc.start(t);
      }

      const lfo = c.createOscillator();
      lfo.frequency.value = 0.065;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 0.018;
      lfo.connect(lfoGain);
      lfoGain.connect(bus.gain);
      lfo.start(t);

      filter.connect(bus);
      bus.connect(this.master);
    }

    /* 單一振盪器音色 */
    tone(opts) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx;
      const t0 = c.currentTime + (opts.delay || 0);
      const dur = opts.dur || 0.2;
      const vol = opts.vol || 0.08;
      const attack = opts.attack !== undefined ? opts.attack : 0.006;

      const osc = c.createOscillator();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, opts.freq), t0);
      if (opts.freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
      }

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.06);
    }

    /* 濾波噪音 */
    noise(opts) {
      if (!this.ctx || this.muted || !this.noiseBuf) return;
      const c = this.ctx;
      const t0 = c.currentTime + (opts.delay || 0);
      const dur = opts.dur || 0.2;
      const vol = opts.vol || 0.08;
      const attack = opts.attack !== undefined ? opts.attack : 0.01;

      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const flt = c.createBiquadFilter();
      flt.type = opts.filter || 'bandpass';
      flt.frequency.setValueAtTime(Math.max(20, opts.freq || 900), t0);
      if (opts.freqEnd) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + dur);
      }
      flt.Q.value = opts.q !== undefined ? opts.q : 1;

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.06);
    }

    /* ---------------- 實際音效 ---------------- */
    uiClick() {
      this.tone({ freq: 880, freqEnd: 1240, type: 'sine', dur: 0.06, vol: 0.035 });
    }

    battleStart() {
      this.noise({ filter: 'highpass', freq: 1800, freqEnd: 3200, dur: 0.55, vol: 0.035, q: 0.6 });
      this.tone({ freq: 98, freqEnd: 49, type: 'sawtooth', dur: 0.9, vol: 0.09 });
      this.tone({ freq: 293.66, freqEnd: 196, type: 'triangle', dur: 0.55, vol: 0.04, delay: 0.05 });
      this.tone({ freq: 587.33, freqEnd: 587.33, type: 'sine', dur: 0.5, vol: 0.03, delay: 0.14 });
    }

    dash() {
      this.noise({ filter: 'bandpass', freq: 480, freqEnd: 1750, dur: 0.17, vol: 0.11, q: 0.8, attack: 0.015 });
      this.tone({ freq: 430, freqEnd: 880, type: 'sine', dur: 0.14, vol: 0.04 });
    }

    dashDeny() {
      this.tone({ freq: 150, freqEnd: 95, type: 'triangle', dur: 0.09, vol: 0.06 });
    }

    throwNormal() {
      this.noise({ filter: 'bandpass', freq: 1550, freqEnd: 820, dur: 0.12, vol: 0.045, q: 1.6, attack: 0.004 });
      this.tone({ freq: 760, freqEnd: 470, type: 'triangle', dur: 0.09, vol: 0.022 });
    }

    spinTele() {
      this.tone({ freq: 54, freqEnd: 92, type: 'sawtooth', dur: 0.86, vol: 0.07, attack: 0.2 });
      this.noise({ filter: 'lowpass', freq: 170, freqEnd: 680, dur: 0.88, vol: 0.055, q: 0.8, attack: 0.25 });
    }

    spinStart() {
      this.noise({ filter: 'bandpass', freq: 260, freqEnd: 1600, dur: 0.62, vol: 0.14, q: 0.7, attack: 0.03 });
      this.tone({ freq: 58, freqEnd: 178, type: 'sawtooth', dur: 0.5, vol: 0.07, attack: 0.03 });
      this.tone({ freq: 1480, freqEnd: 2100, type: 'triangle', dur: 0.28, vol: 0.026, delay: 0.06 });
    }

    guardAlert() {
      this.tone({ freq: 520, freqEnd: 760, type: 'triangle', dur: 0.1, vol: 0.04 });
    }

    guardThrust() {
      this.noise({ filter: 'bandpass', freq: 1500, freqEnd: 620, dur: 0.15, vol: 0.08, q: 1.2, attack: 0.004 });
      this.tone({ freq: 235, freqEnd: 140, type: 'triangle', dur: 0.1, vol: 0.04 });
    }

    spearWarn() {
      this.tone({ freq: 98, freqEnd: 82, type: 'sawtooth', dur: 0.52, vol: 0.045, attack: 0.05 });
      this.noise({ filter: 'lowpass', freq: 260, dur: 0.48, vol: 0.035, q: 0.7, attack: 0.05 });
    }

    spearFire() {
      this.noise({ filter: 'bandpass', freq: 820, freqEnd: 2500, dur: 0.24, vol: 0.085, q: 0.7, attack: 0.008 });
      this.tone({ freq: 300, freqEnd: 640, type: 'triangle', dur: 0.13, vol: 0.024 });
    }

    blockStance() {
      this.tone({ freq: 980, freqEnd: 1320, type: 'triangle', dur: 0.08, vol: 0.022 });
    }

    blockDeny() {
      this.tone({ freq: 230, freqEnd: 150, type: 'triangle', dur: 0.08, vol: 0.04 });
    }

    blockSuccess() {
      this.tone({ freq: 155, freqEnd: 70, type: 'sine', dur: 0.22, vol: 0.14 });
      this.noise({ filter: 'highpass', freq: 3600, dur: 0.24, vol: 0.04, attack: 0.005 });
      [880, 1174.66, 1567.98, 2093].forEach((f, i) => {
        this.tone({ freq: f, type: i % 2 ? 'triangle' : 'sine', dur: 0.34 + i * 0.04, vol: 0.052 - i * 0.007, delay: i * 0.042 });
      });
    }

    goldAwaken() {
      this.noise({ filter: 'highpass', freq: 3200, dur: 0.32, vol: 0.04, attack: 0.02 });
      [659.25, 987.77, 1318.51].forEach((f, i) => {
        this.tone({ freq: f, type: 'triangle', dur: 0.34, vol: 0.048 - i * 0.006, delay: i * 0.055 });
      });
      this.tone({ freq: 246.94, freqEnd: 329.63, type: 'sine', dur: 0.35, vol: 0.04 });
    }

    pickup() {
      this.noise({ filter: 'highpass', freq: 3000, dur: 0.12, vol: 0.028, attack: 0.004 });
      this.tone({ freq: 698.46, type: 'triangle', dur: 0.13, vol: 0.055 });
      this.tone({ freq: 1046.5, type: 'triangle', dur: 0.18, vol: 0.052, delay: 0.075 });
    }

    fireShield() {
      this.noise({ filter: 'bandpass', freq: 560, freqEnd: 1850, dur: 0.2, vol: 0.12, q: 0.9, attack: 0.012 });
      this.tone({ freq: 320, freqEnd: 760, type: 'sawtooth', dur: 0.15, vol: 0.035 });
      this.tone({ freq: 1568, freqEnd: 2093, type: 'sine', dur: 0.13, vol: 0.028, delay: 0.02 });
    }

    chargeStart() {
      this.tone({ freq: 294, freqEnd: 440, type: 'triangle', dur: 0.16, vol: 0.04, attack: 0.02 });
      this.noise({ filter: 'lowpass', freq: 420, freqEnd: 900, dur: 0.22, vol: 0.03, q: 0.8, attack: 0.03 });
    }

    chargeTick(step) {
      const f = 466.16 * Math.pow(1.12246, step);
      this.tone({ freq: f, type: 'triangle', dur: 0.08, vol: 0.034, attack: 0.005 });
    }

    chargeReady() {
      this.tone({ freq: 987.77, freqEnd: 1318.51, type: 'triangle', dur: 0.14, vol: 0.055, attack: 0.004 });
      this.noise({ filter: 'highpass', freq: 3600, dur: 0.14, vol: 0.03, attack: 0.005 });
    }

    chargeCancel() {
      this.tone({ freq: 340, freqEnd: 190, type: 'triangle', dur: 0.13, vol: 0.04 });
    }

    chargeInterrupted() {
      this.tone({ freq: 420, freqEnd: 120, type: 'triangle', dur: 0.22, vol: 0.055 });
      this.noise({ filter: 'bandpass', freq: 700, freqEnd: 260, dur: 0.18, vol: 0.045, q: 1.1 });
    }

    shieldLand() {
      this.noise({ filter: 'bandpass', freq: 540, freqEnd: 250, dur: 0.17, vol: 0.075, q: 1.2, attack: 0.004 });
      this.tone({ freq: 300, freqEnd: 140, type: 'triangle', dur: 0.16, vol: 0.07 });
    }

    bossHit() {
      this.tone({ freq: 108, freqEnd: 36, type: 'sine', dur: 0.62, vol: 0.32, attack: 0.004 });
      this.noise({ filter: 'lowpass', freq: 1100, freqEnd: 130, dur: 0.58, vol: 0.2, q: 0.7, attack: 0.004 });
      this.tone({ freq: 220, freqEnd: 55, type: 'sawtooth', dur: 0.4, vol: 0.085 });
      this.tone({ freq: 1760, freqEnd: 1320, type: 'triangle', dur: 0.26, vol: 0.028, delay: 0.02 });
    }

    phaseRoar() {
      this.tone({ freq: 70, freqEnd: 46, type: 'sawtooth', dur: 0.9, vol: 0.08, attack: 0.05, delay: 0.1 });
      this.noise({ filter: 'lowpass', freq: 430, freqEnd: 150, dur: 0.85, vol: 0.06, q: 0.8, attack: 0.08, delay: 0.1 });
    }

    hurt() {
      this.tone({ freq: 195, freqEnd: 60, type: 'sine', dur: 0.3, vol: 0.2 });
      this.noise({ filter: 'bandpass', freq: 950, freqEnd: 420, dur: 0.16, vol: 0.1, q: 1.2 });
      this.tone({ freq: 1046.5, freqEnd: 523.25, type: 'square', dur: 0.15, vol: 0.022 });
      this.tone({ freq: 660, freqEnd: 330, type: 'triangle', dur: 0.2, vol: 0.045 });
    }

    hitCC(kind) {
      this.tone({ freq: 150, freqEnd: 48, type: 'sine', dur: 0.34, vol: 0.23, attack: 0.004 });
      this.noise({ filter: 'lowpass', freq: 760, freqEnd: 160, dur: 0.3, vol: 0.13, q: 0.8, attack: 0.004 });
      this.tone({ freq: 65, freqEnd: 42, type: 'sawtooth', dur: 0.3, vol: 0.06 });
      this.tone({ freq: 1320, freqEnd: 660, type: 'triangle', dur: 0.16, vol: 0.03, delay: 0.02 });
    }

    death() {
      this.tone({ freq: 330, freqEnd: 82, type: 'sawtooth', dur: 0.9, vol: 0.09 });
      this.tone({ freq: 246.94, freqEnd: 61.74, type: 'sawtooth', dur: 0.95, vol: 0.08, delay: 0.08 });
      this.tone({ freq: 196, freqEnd: 49, type: 'triangle', dur: 1.1, vol: 0.07, delay: 0.16 });
      this.noise({ filter: 'lowpass', freq: 900, freqEnd: 100, dur: 1.05, vol: 0.13, q: 0.7, attack: 0.02 });
      this.tone({ freq: 65, freqEnd: 34, type: 'sine', dur: 0.95, vol: 0.2 });
    }

    victory() {
      const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((f, i) => {
        this.tone({ freq: f, type: 'triangle', dur: 0.95, vol: 0.055 - i * 0.004, delay: i * 0.115, attack: 0.012 });
        this.tone({ freq: f * 2, type: 'sine', dur: 0.75, vol: 0.018, delay: i * 0.115 + 0.02, attack: 0.012 });
      });
      this.tone({ freq: 98, freqEnd: 49, type: 'sine', dur: 1.3, vol: 0.1, attack: 0.03 });
      this.noise({ filter: 'highpass', freq: 4200, dur: 1.0, vol: 0.022, attack: 0.15, delay: 0.15 });
    }
  }

  window.AbyssAudio = AbyssAudio;
})();
