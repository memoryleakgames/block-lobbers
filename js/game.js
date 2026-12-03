// Game logic and drawing: turns, aiming, projectiles, explosions, damage.
(function () {
  "use strict";

  const L = window.Lobbers;
  const { W, H, CELL, GW, BASE, THEMES, Terrain } = L;

  const GRAVITY = 320; // pixels per second squared
  const MAX_SPEED = 640; // launch speed at 100 power
  const TURNS = 5; // turns per player
  const MAX_LIFE = 100;
  const STEP = 1 / 120; // fixed physics time step

  // crater = terrain removed (px), radius = damage reach (px), damage = max damage at the center.
  const WEAPONS = [
    { id: "rock", name: "Rock", ammo: Infinity, crater: 20, radius: 30, damage: 20, bounces: 0, size: 1 },
    { id: "bouncer", name: "Bouncer", ammo: 3, crater: 28, radius: 42, damage: 25, bounces: 1, size: 2 },
    { id: "bomb", name: "Bomb", ammo: 2, crater: 46, radius: 62, damage: 35, bounces: 0, size: 3 },
  ];

  const STYLES = [
    { shirt: "#3b82f6", shirtDark: "#1e4fd0", hair: "#5b3a1e", pants: "#26314a", path: "rgba(191,219,254,0.75)" },
    { shirt: "#f97316", shirtDark: "#c2410c", hair: "#c8902f", pants: "#3f2a1d", path: "rgba(254,215,170,0.8)" },
  ];
  const SKIN = "#f2c28b";
  const HALF_W = 6; // character hitbox half-width
  const BODY_H = 27; // character height

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class Game {
    constructor(canvas, sound, hooks) {
      this.canvas = canvas;
      canvas.width = W;
      canvas.height = H;
      this.ctx = canvas.getContext("2d");
      this.sound = sound;
      this.hooks = hooks;

      this.bgCanvas = this.makeLayer();
      this.terrainCanvas = this.makeLayer();

      this.state = "title"; // title | aiming | flying | resolving | over
      this.players = [];
      this.cur = 0;
      this.proj = null;
      this.particles = [];
      this.texts = [];
      this.flashes = [];
      this.shake = 0;
      this.time = 0;
      this.keys = new Map(); // held arrow key -> seconds held
      this.fine = false; // Shift held for fine adjustment

      this.setupMap("hills");

      this.lastFrame = performance.now();
      this.acc = 0;
      this.frame = this.frame.bind(this);
      requestAnimationFrame(this.frame);
    }

    makeLayer() {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      return c;
    }

    // ---------- Setup ----------

    setupMap(id) {
      this.terrain = new Terrain(id);
      this.theme = THEMES[id];
      this.terrainDirty = true;
      this.renderBackground();
      this.makeClouds();
    }

    newGame(names, choice) {
      const ids = Object.keys(THEMES);
      const id = choice in THEMES ? choice : ids[Math.floor(Math.random() * ids.length)];
      this.setupMap(id);
      this.players = [0, 1].map((i) => ({
        i,
        name: names[i],
        style: STYLES[i],
        x: 0,
        y: 0,
        life: MAX_LIFE,
        angle: i === 0 ? 45 : 135, // degrees: 0 = right, 90 = straight up, 180 = left
        power: 55,
        weapon: 0,
        ammo: WEAPONS.map((w) => w.ammo),
        turns: 0,
        lastPath: null,
        falling: false,
        vy: 0,
        fallStartY: 0,
        hurtT: 0,
        winT: 0,
      }));
      this.placePlayers();
      this.proj = null;
      this.particles = [];
      this.texts = [];
      this.flashes = [];
      this.winner = null;
      this.result = null;
      this.keys.clear();
      this.cur = Math.random() < 0.5 ? 0 : 1;
      this.startTurn();
    }

    placePlayers() {
      const t = this.terrain;
      for (const p of this.players) {
        let cx = 0;
        for (let tries = 0; tries < 300; tries++) {
          const frac = p.i === 0 ? rand(0.07, 0.33) : rand(0.67, 0.93);
          cx = Math.floor(frac * GW);
          const row = t.surfaceRow(cx);
          if (t.waterRow && row >= t.waterRow - 3) continue; // not in the water
          if (row < 12) continue; // not squashed against the top
          break;
        }
        const row = t.surfaceRow(cx);
        t.flattenAround(cx, row);
        p.x = cx * CELL + CELL / 2;
        p.y = row * CELL;
      }
      this.terrainDirty = true;
    }

    startTurn() {
      const p = this.players[this.cur];
      this.state = "aiming";
      if (p.ammo[p.weapon] <= 0) p.weapon = 0;
      this.hooks.onBanner(`${p.name}'s turn`, `Turn ${p.turns + 1} of ${TURNS}`, this.cur);
      this.hooks.onAnnounce(`${p.name}'s turn. Turn ${p.turns + 1} of ${TURNS}.`);
      this.sound.turn();
    }

    // ---------- Input ----------

    // Returns true if the key was used (so the page shouldn't scroll, etc.).
    keyDown(e) {
      if (e.key === "Shift") this.fine = true;
      if (this.state === "title" || this.state === "over") return false;
      const k = e.key;
      const isArrow = k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown";
      if (isArrow || k === " " || k === "Tab") {
        if (this.state !== "aiming") return true;
      } else if (this.state !== "aiming") {
        return false;
      }
      if (isArrow) {
        if (!this.keys.has(k)) {
          this.keys.set(k, 0);
          this.adjustAim(k, 1); // a single tap moves by one step
        }
        return true;
      }
      if (k === " ") {
        if (!e.repeat) this.fire();
        return true;
      }
      if (k === "1" || k === "2" || k === "3") {
        this.selectWeapon(Number(k) - 1);
        return true;
      }
      if (k === "Tab") {
        const p = this.players[this.cur];
        const dir = e.shiftKey ? -1 : 1;
        for (let n = 1; n <= WEAPONS.length; n++) {
          const w = (p.weapon + dir * n + WEAPONS.length * 2) % WEAPONS.length;
          if (p.ammo[w] > 0) {
            this.selectWeapon(w);
            break;
          }
        }
        return true;
      }
      return false;
    }

    keyUp(e) {
      if (e.key === "Shift") this.fine = false;
      this.keys.delete(e.key);
    }

    releaseKeys() {
      this.keys.clear();
      this.fine = false;
    }

    adjustAim(k, amount) {
      const p = this.players[this.cur];
      const before = Math.round(p.angle) * 1000 + Math.round(p.power);
      if (k === "ArrowLeft") p.angle = clamp(p.angle + amount, 0, 180);
      if (k === "ArrowRight") p.angle = clamp(p.angle - amount, 0, 180);
      if (k === "ArrowUp") p.power = clamp(p.power + amount, 5, 100);
      if (k === "ArrowDown") p.power = clamp(p.power - amount, 5, 100);
      if (Math.round(p.angle) * 1000 + Math.round(p.power) !== before) this.sound.tick();
    }

    selectWeapon(w) {
      const p = this.players[this.cur];
      if (p.ammo[w] <= 0) {
        this.sound.empty();
        this.hooks.onAnnounce(`No ${WEAPONS[w].name}s left.`);
        return;
      }
      if (p.weapon !== w) {
        p.weapon = w;
        this.sound.select();
        this.hooks.onAnnounce(`${WEAPONS[w].name} selected.`);
      }
    }

    fire() {
      const p = this.players[this.cur];
      const w = WEAPONS[p.weapon];
      if (p.ammo[p.weapon] <= 0) {
        this.sound.empty();
        return;
      }
      p.ammo[p.weapon] -= 1;
      const a = (Math.round(p.angle) * Math.PI) / 180;
      const speed = (Math.round(p.power) / 100) * MAX_SPEED;
      const sx = p.x;
      const sy = p.y - 15;
      this.proj = {
        w,
        shooter: p,
        x: sx + Math.cos(a) * 10,
        y: sy - Math.sin(a) * 10,
        vx: Math.cos(a) * speed,
        vy: -Math.sin(a) * speed,
        bounces: w.bounces,
        leftShooter: false,
        age: 0,
        steps: 0,
        trail: [],
        path: [[sx, sy]],
      };
      this.state = "flying";
      this.keys.clear();
      this.sound.fire();
    }

    // ---------- Main loop ----------

    frame(now) {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;

      if (this.state === "aiming") {
        for (const [k, held] of this.keys) {
          const t = held + dt;
          this.keys.set(k, t);
          if (t > 0.22) {
            const isAngle = k === "ArrowLeft" || k === "ArrowRight";
            const rate = isAngle ? (this.fine ? 10 : 45) : this.fine ? 8 : 40;
            this.adjustAim(k, rate * dt);
          }
        }
      }

      this.acc += dt;
      while (this.acc >= STEP) {
        this.step(STEP);
        this.acc -= STEP;
      }
      this.render();
      if (this.hooks.onFrame) this.hooks.onFrame(this);
      requestAnimationFrame(this.frame);
    }

    step(dt) {
      this.time += dt;
      if (this.state === "flying" && this.proj) this.updateProjectile(dt);
      this.updatePlayers(dt);
      this.updateEffects(dt);

      if (this.state === "resolving") {
        this.resolveT += dt;
        const settling = this.players.some((p) => p.falling);
        if (this.resolveT > this.resolveWait && !settling) this.endTurn();
      }

      if (this.state === "over") {
        this.overT += dt;
        if (this.winner && this.overT < 5) {
          for (let n = 0; n < 2; n++) if (Math.random() < 0.35) this.spawnConfetti();
        }
        if (!this.overShown && this.overT > 1.4) {
          this.overShown = true;
          this.hooks.onGameOver(this.result);
        }
      }

      for (const c of this.clouds) {
        c.x += c.speed * dt;
        if (c.x > W + 20) c.x = -c.w - 20;
      }
    }

    updateProjectile(dt) {
      const p = this.proj;
      const t = this.terrain;
      p.age += dt;
      p.vy += GRAVITY * dt;
      const n = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 2));

      for (let s = 0; s < n; s++) {
        const nx = p.x + (p.vx * dt) / n;
        const ny = p.y + (p.vy * dt) / n;

        if (nx < -60 || nx > W + 60) return this.endShot(nx, ny, "miss");
        if (t.waterY && ny >= t.waterY) return this.endShot(nx, t.waterY, "splash");

        for (const pl of this.players) {
          if (pl === p.shooter && !p.leftShooter) continue;
          if (this.hitsPlayer(pl, nx, ny)) return this.explode(nx, ny, p.w, pl);
        }

        if (t.solidAt(nx, ny)) {
          if (p.bounces > 0) {
            const nrm = t.normalAt(nx, ny);
            const dot = p.vx * nrm.x + p.vy * nrm.y;
            if (dot < 0) {
              p.vx -= 2 * dot * nrm.x;
              p.vy -= 2 * dot * nrm.y;
            }
            p.vx *= 0.62;
            p.vy *= 0.62;
            p.bounces -= 1;
            this.sound.bounce();
            this.dust(nx, ny, 6);
            break; // stay at the last open position
          }
          return this.explode(nx, ny, p.w, null);
        }

        p.x = nx;
        p.y = ny;
        if (!p.leftShooter && Math.hypot(p.x - p.shooter.x, p.y - (p.shooter.y - 14)) > 20) {
          p.leftShooter = true;
        }
      }

      p.steps += 1;
      if (p.steps % 2 === 0) p.path.push([p.x, p.y]);
      p.trail.push([p.x, p.y]);
      if (p.trail.length > 14) p.trail.shift();
      if (p.age > 15) this.endShot(p.x, p.y, "miss"); // safety net
    }

    hitsPlayer(pl, x, y) {
      return x >= pl.x - HALF_W && x <= pl.x + HALF_W && y >= pl.y - BODY_H && y <= pl.y;
    }

    // Distance from a point to the nearest edge of a character (0 if inside).
    distToPlayer(pl, x, y) {
      const dx = Math.max(pl.x - HALF_W - x, 0, x - (pl.x + HALF_W));
      const dy = Math.max(pl.y - BODY_H - y, 0, y - pl.y);
      return Math.hypot(dx, dy);
    }

    saveShotPath(x, y) {
      const p = this.proj;
      if (!p) return;
      p.path.push([x, y]);
      p.shooter.lastPath = p.path;
      this.proj = null;
    }

    explode(x, y, w, direct) {
      this.saveShotPath(x, y);

      const removed = this.terrain.carve(x, y, w.crater);
      this.terrainDirty = true;

      // Flying block debris.
      const count = Math.min(removed.length, 30 + w.size * 25);
      for (let n = 0; n < count; n++) {
        const b = removed[Math.floor(Math.random() * removed.length)];
        const ang = Math.atan2(b.y - y, b.x - x) + rand(-0.4, 0.4);
        const sp = rand(80, 220) * (0.7 + w.size * 0.2);
        this.particles.push({
          kind: "debris",
          x: b.x,
          y: b.y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - rand(60, 160),
          size: Math.random() < 0.5 ? 4 : 3,
          color: BASE[b.t],
          t: 0,
          life: rand(0.9, 1.6),
        });
      }
      for (let n = 0; n < 6 + w.size * 4; n++) {
        this.particles.push({
          kind: "smoke",
          x: x + rand(-w.crater, w.crater) * 0.5,
          y: y + rand(-w.crater, w.crater) * 0.5,
          vx: rand(-20, 20),
          vy: rand(-50, -15),
          size: rand(6, 12),
          t: 0,
          life: rand(0.8, 1.5),
        });
      }
      for (let n = 0; n < 10 + w.size * 6; n++) {
        const ang = rand(0, Math.PI * 2);
        const sp = rand(120, 300);
        this.particles.push({
          kind: "spark",
          x,
          y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          size: 2,
          t: 0,
          life: rand(0.2, 0.45),
        });
      }
      this.flashes.push({ x, y, r: w.radius, t: 0, dur: 0.4 });
      this.shake = Math.max(this.shake, 3 + w.size * 3);
      this.sound.explode(w.size);

      // Damage: full at the center (or on a direct hit), less the farther away.
      for (const pl of this.players) {
        const d = pl === direct ? 0 : this.distToPlayer(pl, x, y);
        if (d < w.radius) {
          const dmg = Math.round(w.damage * (1 - d / w.radius));
          if (dmg > 0) this.damage(pl, dmg, pl === direct ? "Direct hit!" : "");
        }
      }
      this.beginResolve(1.3);
    }

    endShot(x, y, kind) {
      this.saveShotPath(x, y);
      if (kind === "splash") {
        this.sound.splash();
        for (let n = 0; n < 24; n++) {
          this.particles.push({
            kind: "splash",
            x: x + rand(-6, 6),
            y,
            vx: rand(-70, 70),
            vy: rand(-220, -90),
            size: Math.random() < 0.5 ? 3 : 4,
            t: 0,
            life: rand(0.6, 1.1),
          });
        }
        this.texts.push({ x, y: y - 20, text: "Splash!", color: "#e0f2fe", t: 0 });
      } else {
        const tx = clamp(x, 40, W - 40);
        this.texts.push({ x: tx, y: clamp(y, 60, H - 60), text: "Missed!", color: "#e2e8f0", t: 0 });
      }
      this.beginResolve(kind === "splash" ? 1.0 : 0.7);
    }

    damage(pl, dmg, label) {
      pl.life = Math.max(0, pl.life - dmg);
      pl.hurtT = 0.6;
      this.texts.push({ x: pl.x, y: pl.y - 40, text: `-${dmg}`, color: "#ff6b6b", t: 0, big: true });
      if (label) this.texts.push({ x: pl.x, y: pl.y - 58, text: label, color: "#fde047", t: 0 });
      this.sound.hurt();
      this.hooks.onAnnounce(`${pl.name} loses ${dmg} life. ${pl.life} left.`);
    }

    beginResolve(wait) {
      this.state = "resolving";
      this.resolveT = 0;
      this.resolveWait = wait;
    }

    endTurn() {
      const p = this.players[this.cur];
      p.turns += 1;
      const alive = this.players.filter((pl) => pl.life > 0);
      if (alive.length < 2) return this.finish(alive[0] || null, "ko");
      if (this.players.every((pl) => pl.turns >= TURNS)) {
        const [a, b] = this.players;
        return this.finish(a.life === b.life ? null : a.life > b.life ? a : b, "turns");
      }
      this.cur = 1 - this.cur;
      this.startTurn();
    }

    finish(winner, how) {
      this.state = "over";
      this.winner = winner;
      this.overT = 0;
      this.overShown = false;
      this.result = { winner, how, players: this.players };
      if (winner) {
        winner.winT = 0.001;
        this.sound.win();
      } else {
        this.sound.draw();
      }
    }

    // ---------- Characters and effects ----------

    supported(pl) {
      const t = this.terrain;
      return t.solidAt(pl.x - 5, pl.y) || t.solidAt(pl.x, pl.y) || t.solidAt(pl.x + 5, pl.y);
    }

    updatePlayers(dt) {
      for (const pl of this.players) {
        if (pl.hurtT > 0) pl.hurtT -= dt;
        if (pl.winT > 0) pl.winT += dt;

        if (!pl.falling) {
          if (!this.supported(pl)) {
            pl.falling = true;
            pl.vy = 0;
            pl.fallStartY = pl.y;
          }
          continue;
        }
        pl.vy += GRAVITY * 1.4 * dt;
        let dy = pl.vy * dt;
        while (dy > 0) {
          if (this.supported(pl)) break;
          const s = Math.min(1, dy);
          pl.y += s;
          dy -= s;
        }
        if (this.supported(pl)) {
          pl.falling = false;
          pl.y = Math.floor(pl.y / CELL) * CELL;
          const dist = pl.y - pl.fallStartY;
          if (dist > 8) {
            this.sound.thud();
            this.dust(pl.x, pl.y, 8);
          }
          if (dist > 30) this.damage(pl, Math.min(25, Math.round((dist - 30) / 5)), "Ouch!");
        }
      }
    }

    dust(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.particles.push({
          kind: "smoke",
          x: x + rand(-6, 6),
          y: y - 2,
          vx: rand(-40, 40),
          vy: rand(-40, -10),
          size: rand(3, 6),
          t: 0,
          life: rand(0.4, 0.7),
        });
      }
    }

    spawnConfetti() {
      const colors = ["#f87171", "#facc15", "#4ade80", "#60a5fa", "#c084fc", "#fb923c"];
      this.particles.push({
        kind: "confetti",
        x: rand(0, W),
        y: -10,
        vx: rand(-20, 20),
        vy: rand(60, 120),
        size: Math.random() < 0.5 ? 4 : 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        phase: rand(0, 6.3),
        t: 0,
        life: 6,
      });
    }

    updateEffects(dt) {
      const t = this.terrain;
      for (const p of this.particles) {
        p.t += dt;
        if (p.kind === "debris" || p.kind === "splash") {
          p.vy += GRAVITY * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.kind === "debris" && p.vy > 0 && t.solidAt(p.x, p.y)) {
            p.y -= p.vy * dt;
            p.vy *= -0.25;
            p.vx *= 0.5;
          }
        } else if (p.kind === "smoke") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.size += dt * 8;
        } else if (p.kind === "spark") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
        } else if (p.kind === "confetti") {
          p.x += (p.vx + Math.sin(p.t * 4 + p.phase) * 40) * dt;
          p.y += p.vy * dt;
          if (p.y > H + 10) p.t = p.life;
        }
      }
      this.particles = this.particles.filter((p) => p.t < p.life);
      if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);

      for (const f of this.flashes) f.t += dt;
      this.flashes = this.flashes.filter((f) => f.t < f.dur);
      for (const tx of this.texts) tx.t += dt;
      this.texts = this.texts.filter((tx) => tx.t < 1.4);
      this.shake = Math.max(0, this.shake - dt * 30);
    }

    // ---------- Drawing ----------

    renderBackground() {
      const c = this.bgCanvas.getContext("2d");
      const th = this.theme;
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, th.sky[0]);
      sky.addColorStop(1, th.sky[1]);
      c.fillStyle = sky;
      c.fillRect(0, 0, W, H);

      // Blocky sun with a soft glow.
      const [sx, sy] = th.sun;
      const glow = c.createRadialGradient(sx, sy, 10, sx, sy, 110);
      glow.addColorStop(0, "rgba(255,248,200,0.75)");
      glow.addColorStop(1, "rgba(255,248,200,0)");
      c.fillStyle = glow;
      c.fillRect(sx - 110, sy - 110, 220, 220);
      c.fillStyle = "#fff6c2";
      c.fillRect(sx - 18, sy - 18, 36, 36);
      c.fillStyle = "#fffbe6";
      c.fillRect(sx - 18, sy - 18, 36, 6);

      // Two layers of distant blocky hills.
      const block = 8;
      for (let layer = 0; layer < 2; layer++) {
        const p1 = rand(0, 6.3);
        const p2 = rand(0, 6.3);
        const base = this.terrain.id === "mountain" ? 250 + layer * 50 : 270 + layer * 45;
        const amp = this.terrain.id === "mountain" ? 70 : 34;
        c.fillStyle = th.far[layer];
        for (let x = 0; x < W; x += block) {
          let h = base - amp * Math.abs(Math.sin(x * 0.006 + p1)) - 14 * Math.sin(x * 0.021 + p2);
          h = Math.round(h / block) * block;
          c.fillRect(x, h, block, H - h);
          c.fillStyle = "rgba(255,255,255,0.18)";
          c.fillRect(x, h, block, 2);
          c.fillStyle = th.far[layer];
        }
      }
    }

    makeClouds() {
      this.clouds = [];
      for (let n = 0; n < 6; n++) {
        const cols = 4 + Math.floor(Math.random() * 5);
        const blocks = [];
        for (let x = 0; x < cols; x++) {
          const tall = x === 0 || x === cols - 1 ? 1 : 1 + Math.floor(Math.random() * 2);
          for (let y = 0; y < tall; y++) blocks.push([x, -y]);
          blocks.push([x, 1]);
        }
        this.clouds.push({
          x: rand(-100, W),
          y: rand(30, 170),
          speed: rand(4, 12),
          w: cols * 12,
          blocks,
          alpha: rand(0.65, 0.9),
        });
      }
    }

    render() {
      const c = this.ctx;
      if (this.terrainDirty) {
        this.terrain.render(this.terrainCanvas.getContext("2d"));
        this.terrainDirty = false;
      }
      c.imageSmoothingEnabled = false;
      c.fillStyle = this.theme.sky[1];
      c.fillRect(0, 0, W, H);
      c.save();
      if (this.shake > 0) {
        c.translate(Math.round(rand(-1, 1) * this.shake), Math.round(rand(-1, 1) * this.shake));
      }
      c.drawImage(this.bgCanvas, 0, 0);
      this.drawClouds(c);
      c.drawImage(this.terrainCanvas, 0, 0);

      if (this.state === "aiming") this.drawLastPath(c);
      this.players.forEach((pl) => this.drawPlayer(c, pl));
      if (this.state === "aiming") this.drawAim(c);
      if (this.proj) this.drawProjectile(c);
      this.drawParticles(c, false);
      this.drawFlashes(c);
      if (this.terrain.waterY) this.drawWater(c);
      this.drawParticles(c, true);
      this.drawTexts(c);
      if (this.proj && this.proj.y < 0) this.drawOffscreenMarker(c);
      c.restore();
    }

    drawClouds(c) {
      const s = 12;
      for (const cl of this.clouds) {
        c.globalAlpha = cl.alpha;
        for (const [bx, by] of cl.blocks) {
          c.fillStyle = by === 1 ? "#e3edf7" : "#ffffff";
          c.fillRect(Math.round(cl.x + bx * s), Math.round(cl.y + by * s), s, s);
        }
      }
      c.globalAlpha = 1;
    }

    drawLastPath(c) {
      const p = this.players[this.cur];
      if (!p.lastPath) return;
      c.fillStyle = p.style.path;
      p.lastPath.forEach(([x, y], i) => {
        if (i % 3 === 0 && y > -10) c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      });
    }

    drawPlayer(c, pl) {
      const s = pl.style;
      const x = Math.round(pl.x);
      let y = Math.round(pl.y);
      if (pl.winT > 0) y -= Math.round(Math.abs(Math.sin(pl.winT * 7)) * 14);
      const face = pl.angle <= 90 ? 1 : -1;
      const flash = pl.hurtT > 0 && Math.floor(pl.hurtT * 20) % 2 === 0;
      const col = (v) => (flash ? "#ffffff" : v);

      // Soft shadow on the ground.
      if (!pl.falling) {
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.fillRect(x - 7, Math.round(pl.y) - 1, 14, 2);
      }
      // Legs and shoes.
      c.fillStyle = col(s.pants);
      c.fillRect(x - 5, y - 9, 4, 9);
      c.fillRect(x + 1, y - 9, 4, 9);
      c.fillStyle = col("#2b2b2b");
      c.fillRect(x - 5, y - 2, 4, 2);
      c.fillRect(x + 1, y - 2, 4, 2);
      // Body.
      c.fillStyle = col(s.shirt);
      c.fillRect(x - 6, y - 18, 12, 10);
      c.fillStyle = col(s.shirtDark);
      c.fillRect(face > 0 ? x - 6 : x + 4, y - 18, 2, 10);
      c.fillRect(x - 6, y - 10, 12, 2);
      // Head, hair and eye.
      c.fillStyle = col(SKIN);
      c.fillRect(x - 5, y - 27, 10, 9);
      c.fillStyle = col(s.hair);
      c.fillRect(x - 5, y - 28, 10, 3);
      c.fillRect(face > 0 ? x - 5 : x + 2, y - 26, 3, 5);
      c.fillStyle = col("#1b1b1b");
      c.fillRect(face > 0 ? x + 1 : x - 3, y - 23, 2, 2);
      // Throwing arm points where the player is aiming.
      c.save();
      c.translate(x, y - 15);
      c.rotate((-pl.angle * Math.PI) / 180);
      c.fillStyle = col(s.shirtDark);
      c.fillRect(0, -1.5, 8, 3);
      c.fillStyle = col(SKIN);
      c.fillRect(7, -1.5, 3, 3);
      c.restore();

      // Name tag.
      c.font = "bold 11px 'Segoe UI', system-ui, sans-serif";
      const tw = Math.ceil(c.measureText(pl.name).width);
      const bx = x - Math.round(tw / 2) - 9;
      const by = y - 48;
      c.fillStyle = "rgba(12,18,34,0.78)";
      this.roundRect(c, bx, by, tw + 18, 15, 4);
      c.fillStyle = s.shirt;
      c.fillRect(bx + 5, by + 5, 5, 5);
      c.fillStyle = "#ffffff";
      c.textBaseline = "middle";
      c.textAlign = "left";
      c.fillText(pl.name, bx + 13, by + 8);

      // Bouncing arrow over the player whose turn it is.
      if (this.state === "aiming" && pl === this.players[this.cur]) {
        const ay = by - 10 + Math.round(Math.sin(this.time * 6) * 2);
        c.fillStyle = "#fde047";
        c.fillRect(x - 4, ay, 8, 2);
        c.fillRect(x - 3, ay + 2, 6, 2);
        c.fillRect(x - 2, ay + 4, 4, 2);
        c.fillRect(x - 1, ay + 6, 2, 2);
      }
    }

    roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
      c.fill();
    }

    drawAim(c) {
      const p = this.players[this.cur];
      const a = (Math.round(p.angle) * Math.PI) / 180;
      const ox = p.x;
      const oy = p.y - 15;
      const dots = 3 + Math.round(p.power / 12);
      for (let i = 0; i < dots; i++) {
        const d = 16 + i * 7;
        const x = Math.round(ox + Math.cos(a) * d);
        const y = Math.round(oy - Math.sin(a) * d);
        c.globalAlpha = 1 - (i / dots) * 0.6;
        c.fillStyle = "rgba(15,23,42,0.6)";
        c.fillRect(x - 2, y - 2, 4, 4);
        c.fillStyle = "#ffffff";
        c.fillRect(x - 1, y - 1, 2, 2);
      }
      c.globalAlpha = 1;
    }

    drawProjectile(c) {
      const p = this.proj;
      p.trail.forEach(([x, y], i) => {
        c.globalAlpha = (i / p.trail.length) * 0.5;
        c.fillStyle = "#ffffff";
        c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      });
      c.globalAlpha = 1;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (p.w.id === "rock") {
        c.fillStyle = "#4b5059";
        c.fillRect(x - 4, y - 4, 8, 8);
        c.fillStyle = "#8a8f98";
        c.fillRect(x - 3, y - 3, 6, 6);
        c.fillStyle = "#c4c8cf";
        c.fillRect(x - 3, y - 3, 2, 2);
      } else if (p.w.id === "bouncer") {
        c.fillStyle = "#166534";
        c.fillRect(x - 4, y - 4, 8, 8);
        c.fillStyle = "#4ade80";
        c.fillRect(x - 3, y - 3, 6, 6);
        c.fillStyle = "#dcfce7";
        c.fillRect(x - 3, y - 3, 2, 2);
      } else {
        c.fillStyle = "#0f172a";
        c.fillRect(x - 5, y - 5, 10, 10);
        c.fillStyle = "#334155";
        c.fillRect(x - 4, y - 4, 8, 8);
        c.fillStyle = "#94a3b8";
        c.fillRect(x - 4, y - 4, 2, 2);
        c.fillStyle = "#78350f";
        c.fillRect(x, y - 8, 2, 3);
        c.fillStyle = Math.floor(this.time * 20) % 2 ? "#fde047" : "#f97316";
        c.fillRect(x, y - 10, 2, 2);
      }
    }

    drawParticles(c, onTop) {
      for (const p of this.particles) {
        const top = p.kind === "confetti" || p.kind === "splash";
        if (top !== onTop) continue;
        const k = p.t / p.life;
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        const s = Math.round(p.size);
        if (p.kind === "debris") {
          c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          c.fillStyle = `rgb(${p.color[0]},${p.color[1]},${p.color[2]})`;
          c.fillRect(x, y, s, s);
          c.fillStyle = "rgba(0,0,0,0.25)";
          c.fillRect(x, y + s - 1, s, 1);
        } else if (p.kind === "smoke") {
          c.globalAlpha = 0.45 * (1 - k);
          c.fillStyle = "#5b5b66";
          c.fillRect(x - s / 2, y - s / 2, s, s);
        } else if (p.kind === "spark") {
          c.globalAlpha = 1 - k;
          c.fillStyle = k < 0.4 ? "#fff7cc" : "#fb923c";
          c.fillRect(x, y, 2, 2);
        } else if (p.kind === "splash") {
          c.globalAlpha = 1 - k;
          c.fillStyle = "#bae6fd";
          c.fillRect(x, y, s, s);
        } else if (p.kind === "confetti") {
          c.globalAlpha = 1;
          c.fillStyle = p.color;
          const wob = Math.abs(Math.sin(p.t * 6 + p.phase));
          c.fillRect(x, y, Math.max(1, Math.round(s * wob)), s);
        }
      }
      c.globalAlpha = 1;
    }

    drawFlashes(c) {
      for (const f of this.flashes) {
        const k = f.t / f.dur;
        const r = f.r * (0.45 + 0.75 * Math.sqrt(k));
        const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        g.addColorStop(0, `rgba(255,250,220,${0.95 * (1 - k)})`);
        g.addColorStop(0.45, `rgba(255,170,60,${0.75 * (1 - k)})`);
        g.addColorStop(1, "rgba(255,90,30,0)");
        c.fillStyle = g;
        c.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      }
    }

    drawWater(c) {
      const wy = this.terrain.waterY;
      c.fillStyle = "rgba(28,110,196,0.62)";
      c.fillRect(0, wy, W, H - wy);
      c.fillStyle = "rgba(10,60,130,0.25)";
      c.fillRect(0, wy + 30, W, H - wy - 30);
      for (let x = 0; x < W; x += 6) {
        const off = Math.round(Math.sin(this.time * 2 + x * 0.05) * 1.5);
        c.fillStyle = "rgba(190,235,255,0.75)";
        c.fillRect(x, wy + off - 1, 6, 2);
        if ((x / 6 + Math.floor(this.time * 2)) % 23 === 0) {
          c.fillStyle = "rgba(255,255,255,0.8)";
          c.fillRect(x, wy + 6 + ((x * 7) % 20), 4, 1);
        }
      }
    }

    drawTexts(c) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (const t of this.texts) {
        const k = t.t / 1.4;
        c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        c.font = `900 ${t.big ? 20 : 14}px 'Segoe UI', system-ui, sans-serif`;
        const y = Math.round(t.y - t.t * 28);
        c.lineWidth = 4;
        c.strokeStyle = "rgba(15,23,42,0.85)";
        c.strokeText(t.text, t.x, y);
        c.fillStyle = t.color;
        c.fillText(t.text, t.x, y);
      }
      c.globalAlpha = 1;
    }

    drawOffscreenMarker(c) {
      const x = clamp(Math.round(this.proj.x), 8, W - 8);
      c.fillStyle = "rgba(12,18,34,0.75)";
      c.fillRect(x - 6, 2, 12, 10);
      c.fillStyle = "#fde047";
      c.fillRect(x - 1, 4, 2, 2);
      c.fillRect(x - 2, 6, 4, 2);
      c.fillRect(x - 3, 8, 6, 2);
    }
  }

  Object.assign(L, { Game, WEAPONS, TURNS, MAX_LIFE });
})();
