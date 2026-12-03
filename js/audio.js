// Retro sound effects, synthesized live with the Web Audio API (no sound files).
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});
  const VOLUME = 0.45;

  class Sound {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.lastTick = 0;
    }

    // Browsers only allow audio after a user action, so call this from a click/keypress.
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : VOLUME;
        this.master.connect(this.ctx.destination);
        // Two seconds of white noise, reused for explosions and splashes.
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
    }

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : VOLUME, this.ctx.currentTime, 0.01);
    }

    get ready() {
      return this.ctx && !this.muted;
    }

    tone({ freq, to, dur = 0.1, type = "square", vol = 0.15, delay = 0 }) {
      if (!this.ready) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    noise({ dur = 0.3, vol = 0.3, filter = "lowpass", from = 2000, to = 200, delay = 0 }) {
      if (!this.ready) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t, Math.random(), dur + 0.05);
    }

    tick() {
      const now = performance.now();
      if (now - this.lastTick < 60) return;
      this.lastTick = now;
      this.tone({ freq: 1400, dur: 0.025, vol: 0.04 });
    }

    select() {
      this.tone({ freq: 660, to: 990, dur: 0.07, vol: 0.12 });
    }

    empty() {
      this.tone({ freq: 140, dur: 0.14, vol: 0.12 });
    }

    fire() {
      this.tone({ freq: 180, to: 720, dur: 0.18, vol: 0.14 });
      this.noise({ dur: 0.15, vol: 0.12, filter: "highpass", from: 3000, to: 900 });
    }

    bounce() {
      this.tone({ freq: 260, to: 560, dur: 0.1, vol: 0.15 });
    }

    explode(size) {
      this.noise({ dur: 0.35 + size * 0.15, vol: 0.5, from: 1800, to: 70 });
      this.tone({ freq: 150, to: 35, dur: 0.3 + size * 0.12, type: "sine", vol: 0.45 });
    }

    splash() {
      this.noise({ dur: 0.45, vol: 0.3, filter: "bandpass", from: 1600, to: 380 });
      this.tone({ freq: 640, to: 200, dur: 0.2, type: "sine", vol: 0.1 });
    }

    hurt() {
      this.tone({ freq: 520, to: 170, dur: 0.25, vol: 0.13, delay: 0.06 });
    }

    thud() {
      this.tone({ freq: 120, to: 45, dur: 0.14, type: "triangle", vol: 0.3 });
      this.noise({ dur: 0.08, vol: 0.15, from: 600, to: 100 });
    }

    turn() {
      this.tone({ freq: 523, dur: 0.09, vol: 0.1 });
      this.tone({ freq: 784, dur: 0.14, vol: 0.1, delay: 0.09 });
    }

    win() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        this.tone({ freq: f, dur: i === 5 ? 0.4 : 0.12, vol: 0.12, delay: i * 0.11 })
      );
    }

    draw() {
      [523, 494, 440, 392].forEach((f, i) =>
        this.tone({ freq: f, dur: 0.16, vol: 0.1, delay: i * 0.14 })
      );
    }
  }

  L.Sound = Sound;
})();
