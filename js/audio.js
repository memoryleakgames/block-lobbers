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
      this.volume = 1; // 0-1, from the studio's shared Settings
      this.lastTick = 0;
    }

    // Browsers only allow audio after a user action, so call this from a tap/click/keypress.
    // iPhone needs extra care: the context must be created and resumed inside the tap, a short
    // silent sound "wakes" the speaker, and it can drop back to "suspended"/"interrupted" later
    // (calls, app switching), so this runs on every tap.
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // Safari 16.4+: play as media, so the ring/silent switch doesn't mute the game.
        try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* older browsers */ }
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : VOLUME * this.volume;
        this.master.connect(this.ctx.destination);
        // Two seconds of white noise, reused for explosions and splashes.
        const len = this.ctx.sampleRate * 2;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== "running") {
        this.ctx.resume().catch(() => {});
        const src = this.ctx.createBufferSource();
        src.buffer = this.ctx.createBuffer(1, 1, 22050);
        src.connect(this.ctx.destination);
        src.start(0);
      }
    }

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : VOLUME * this.volume, this.ctx.currentTime, 0.01);
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      this.setMuted(this.muted);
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

    pop() {
      this.tone({ freq: 420, to: 950, dur: 0.08, vol: 0.12 });
    }

    laser() {
      this.tone({ freq: 1800 + Math.random() * 600, to: 280, dur: 0.12, vol: 0.05 });
    }

    tickTock() {
      this.tone({ freq: 1000, dur: 0.03, type: "triangle", vol: 0.1 });
    }

    dig() {
      const now = performance.now();
      if (now - (this.lastDig || 0) < 90) return;
      this.lastDig = now;
      this.noise({ dur: 0.1, vol: 0.18, from: 500, to: 150 });
    }

    whistle() {
      this.tone({ freq: 600, to: 1500, dur: 0.7, type: "sine", vol: 0.05 });
    }

    crackle() {
      for (let i = 0; i < 8; i++) {
        this.noise({ dur: 0.05, vol: 0.12, filter: "highpass", from: 4000, to: 2500, delay: 0.1 + Math.random() * 0.6 });
      }
    }

    drop() {
      this.tone({ freq: 1200, to: 350, dur: 0.45, type: "sine", vol: 0.06 });
    }

    plane() {
      if (!this.ready) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const f = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(70, t);
      o.frequency.linearRampToValueAtTime(95, t + 1.8);
      o.frequency.linearRampToValueAtTime(65, t + 4.5);
      f.type = "lowpass";
      f.frequency.value = 500;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.8);
      g.gain.setValueAtTime(0.12, t + 3.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6);
      o.connect(f);
      f.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 4.7);
    }

    // A short disco groove: bass on the beat and a bouncy arpeggio.
    disco() {
      const beat = 0.24;
      const bass = [110, 110, 165, 147];
      const arp = [440, 554, 659, 880, 659, 554];
      for (let i = 0; i < 16; i++) {
        this.tone({ freq: bass[Math.floor(i / 4) % 4], dur: 0.16, type: "triangle", vol: 0.16, delay: 1 + i * beat });
        this.tone({ freq: arp[i % arp.length], dur: 0.1, vol: 0.05, delay: 1 + i * beat + beat / 2 });
      }
    }

    // Distant rocket launch: a low rumble that fades away.
    launch() {
      this.noise({ dur: 3, vol: 0.28, from: 420, to: 120 });
    }

    // Falling-bomb whistle that slowly drops in pitch.
    longWhistle(dur) {
      this.tone({ freq: 1500, to: 320, dur, type: "sine", vol: 0.07 });
    }

    squeak() {
      this.tone({ freq: 750, to: 1400, dur: 0.12, vol: 0.14 });
      this.tone({ freq: 1400, to: 820, dur: 0.18, vol: 0.12, delay: 0.12 });
    }

    nuke() {
      this.noise({ dur: 3.5, vol: 0.75, from: 2600, to: 40 });
      this.tone({ freq: 95, to: 24, dur: 3, type: "sine", vol: 0.6 });
      this.noise({ dur: 3, vol: 0.35, from: 500, to: 50, delay: 0.6 });
    }

    moo() {
      this.tone({ freq: 165, to: 130, dur: 0.75, type: "sawtooth", vol: 0.1 });
      this.tone({ freq: 210, to: 168, dur: 0.6, type: "triangle", vol: 0.16, delay: 0.08 });
    }

    // A fluttering raspberry, `dur` seconds long.
    fart(dur) {
      const n = Math.round(dur * 26);
      for (let i = 0; i < n; i++) {
        const f = 95 - (i / n) * 45 + Math.random() * 28;
        this.tone({ freq: f, to: f * 0.7, dur: 0.045, type: "sawtooth", vol: 0.2, delay: (i / n) * dur });
      }
      this.noise({ dur, vol: 0.12, from: 500, to: 160 });
    }

    pianoNote() {
      [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.35, type: "triangle", vol: 0.12, delay: i * 0.07 }));
    }

    pianoCrash() {
      [131, 139, 185, 262, 277, 392, 415, 587, 622].forEach((f, i) =>
        this.tone({ freq: f, dur: 1.1 + Math.random() * 0.5, type: "triangle", vol: 0.09, delay: i * 0.012 })
      );
    }

    zap() {
      this.tone({ freq: 1500, to: 500, dur: 0.3, type: "sawtooth", vol: 0.07 });
      this.tone({ freq: 760, to: 1900, dur: 0.3, type: "sine", vol: 0.08 });
    }

    shrink() {
      [1100, 930, 780, 650, 540, 450].forEach((f, i) => this.tone({ freq: f, to: f * 0.8, dur: 0.09, vol: 0.09, delay: i * 0.07 }));
    }

    // Jail door: a heavy clang that rings.
    clang() {
      this.noise({ dur: 0.12, vol: 0.3, from: 2600, to: 500 });
      for (const [f, v] of [[196, 0.2], [523, 0.1], [811, 0.07], [1240, 0.04]]) this.tone({ freq: f, to: f * 0.98, dur: 0.7, type: "triangle", vol: v });
    }

    // Key turns, door squeaks open.
    unlock() {
      this.tone({ freq: 900, to: 700, dur: 0.05, vol: 0.1 });
      this.tone({ freq: 1200, to: 1000, dur: 0.05, vol: 0.1, delay: 0.1 });
      this.tone({ freq: 420, to: 760, dur: 0.35, type: "sawtooth", vol: 0.05, delay: 0.2 });
    }

    // The gingerbread man's slap.
    slap() {
      this.noise({ dur: 0.07, vol: 0.4, filter: "highpass", from: 1800, to: 900 });
      this.tone({ freq: 320, to: 120, dur: 0.09, type: "triangle", vol: 0.25 });
    }

    giggle() {
      [880, 990, 880, 1100, 990].forEach((f, i) => this.tone({ freq: f, to: f * 1.15, dur: 0.06, type: "sine", vol: 0.09, delay: i * 0.085 }));
    }

    swap() {
      this.tone({ freq: 300, to: 1300, dur: 0.22, type: "sine", vol: 0.16 });
      this.tone({ freq: 1300, to: 300, dur: 0.22, type: "sine", vol: 0.16, delay: 0.2 });
    }

    build() {
      for (let i = 0; i < 6; i++) this.tone({ freq: 130 + i * 28, to: 90, dur: 0.08, type: "triangle", vol: 0.24, delay: i * 0.055 });
      this.noise({ dur: 0.45, vol: 0.2, from: 700, to: 200 });
    }

    wind() {
      for (let i = 0; i < 4; i++) {
        this.noise({ dur: 0.9, vol: 0.28, filter: "bandpass", from: 380 + (i % 2) * 420, to: 800 - (i % 2) * 420, delay: i * 0.68 });
      }
    }

    boing() {
      this.tone({ freq: 170, to: 520, dur: 0.18, type: "sine", vol: 0.24 });
      this.tone({ freq: 520, to: 260, dur: 0.16, type: "sine", vol: 0.12, delay: 0.17 });
    }

    splat() {
      this.noise({ dur: 0.16, vol: 0.24, from: 900, to: 240 });
      this.tone({ freq: 240, to: 90, dur: 0.18, type: "sine", vol: 0.2 });
    }

    boo() {
      this.tone({ freq: 700, to: 180, dur: 0.12, type: "sine", vol: 0.2 }); // gulp
      this.tone({ freq: 310, to: 230, dur: 0.75, type: "sine", vol: 0.2, delay: 0.25 });
      this.tone({ freq: 318, to: 236, dur: 0.75, type: "triangle", vol: 0.12, delay: 0.25 });
    }

    choo() {
      for (const d of [0, 0.24]) for (const f of [587, 740, 880]) this.tone({ freq: f, dur: d ? 0.4 : 0.16, vol: 0.05, delay: d });
    }

    sizzle() {
      this.noise({ dur: 0.9, vol: 0.3, filter: "highpass", from: 5200, to: 2200 });
      this.tone({ freq: 300, to: 60, dur: 0.4, type: "sine", vol: 0.2 });
    }

    rumble() {
      this.noise({ dur: 1.5, vol: 0.4, from: 240, to: 70 });
      this.tone({ freq: 55, to: 38, dur: 1.4, type: "sine", vol: 0.35 });
    }

    draw() {
      [523, 494, 440, 392].forEach((f, i) =>
        this.tone({ freq: f, dur: 0.16, vol: 0.1, delay: i * 0.14 })
      );
    }
  }

  L.Sound = Sound;
})();
