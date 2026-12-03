// Game logic and drawing: turns, aiming, projectiles, explosions, damage.
(function () {
  "use strict";

  const L = window.Lobbers;
  const { W, H, CELL, GW, BASE, THEMES, Terrain } = L;

  const GRAVITY = 320; // pixels per second squared
  const MAX_SPEED = 640; // launch speed at 100 power
  const MAX_LIFE = 100;
  const STEP = 1 / 120; // fixed physics time step

  // crater = terrain removed (px), radius = damage reach (px), damage = max damage at the center.
  const WEAPONS = [
    { id: "rock", name: "Rock", ammo: Infinity, crater: 20, radius: 30, damage: 20, bounces: 0, size: 1 },
    { id: "bouncer", name: "Bouncer", ammo: 10, crater: 28, radius: 42, damage: 25, bounces: 1, size: 2 },
    { id: "bomb", name: "Bomb", ammo: 5, crater: 46, radius: 62, damage: 35, bounces: 0, size: 3 },
  ];

  const STYLES = [
    { shirt: "#3b82f6", shirtDark: "#1e4fd0", hair: "#5b3a1e", pants: "#26314a", path: "rgba(191,219,254,0.75)" },
    { shirt: "#f97316", shirtDark: "#c2410c", hair: "#c8902f", pants: "#3f2a1d", path: "rgba(254,215,170,0.8)" },
  ];
  const SKIN = "#f2c28b";
  const HALF_W = 11; // character hitbox half-width
  const BODY_H = 54; // character height
  const SHOULDER = 30; // height of the throwing arm above the feet

  // Keyboard controls, by physical key (event.code).
  // "+" / "-" on the main keyboard also work, for laptops without a number pad.
  const ACTIONS = {
    ArrowRight: "angleUp",
    ArrowUp: "angleUp",
    ArrowLeft: "angleDown",
    ArrowDown: "angleDown",
    NumpadAdd: "powerUp",
    Equal: "powerUp",
    NumpadSubtract: "powerDown",
    Minus: "powerDown",
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class Game {
    constructor(canvas, overlay, sound, hooks) {
      this.canvas = canvas;
      this.overlay = overlay;
      this.octx = overlay.getContext("2d");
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
      this.assist = 0; // aim assist level 0-3 (how much of the flight path to show)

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
      this.terrainVersion = (this.terrainVersion || 0) + 1;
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
        // Angle above the ground toward the other player: 0 = flat, 90 = straight up,
        // over 90 = leaning backwards.
        angle: 45,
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
          if (row < 18) continue; // leave room above the head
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
      this.hooks.onBanner(`${p.name}'s turn`, `Turn ${p.turns + 1}`, this.cur);
      this.hooks.onAnnounce(`${p.name}'s turn.`);
      this.sound.turn();
    }

    // ---------- Input ----------

    // Returns true if the key was used (so the page shouldn't scroll, etc.).
    keyDown(e) {
      if (e.key === "Shift") this.fine = true;
      if (this.state === "title" || this.state === "over") return false;
      const k = e.key;
      const action = ACTIONS[e.code];
      if (action || k === " " || k === "Tab") {
        if (this.state !== "aiming") return true;
      } else if (this.state !== "aiming") {
        return false;
      }
      if (action) {
        if (!this.keys.has(e.code)) {
          this.keys.set(e.code, 0);
          this.adjustAim(action, 1); // a single tap moves by one step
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
      this.keys.delete(e.code);
    }

    releaseKeys() {
      this.keys.clear();
      this.fine = false;
    }

    adjustAim(action, amount) {
      const p = this.players[this.cur];
      const before = Math.round(p.angle) * 1000 + Math.round(p.power);
      if (action === "angleUp") p.angle = clamp(p.angle + amount, 0, 180);
      if (action === "angleDown") p.angle = clamp(p.angle - amount, 0, 180);
      if (action === "powerUp") p.power = clamp(p.power + amount, 5, 100);
      if (action === "powerDown") p.power = clamp(p.power - amount, 5, 100);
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
      const sx = p.x;
      const sy = p.y - SHOULDER;
      this.proj = {
        ...this.launchState(p),
        w,
        shooter: p,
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

    // Starting position and velocity of a shot. Used by both fire() and the
    // aim preview, so the preview matches the real flight exactly.
    launchState(p) {
      const a = (this.screenAngle(p) * Math.PI) / 180;
      const speed = (Math.round(p.power) / 100) * MAX_SPEED;
      return {
        x: p.x + Math.cos(a) * 20,
        y: p.y - SHOULDER - Math.sin(a) * 20,
        vx: Math.cos(a) * speed,
        vy: -Math.sin(a) * speed,
      };
    }

    // Simulates a shot with the same steps as updateProjectile() and returns its
    // points up to where it would first touch ground, water, a player or leave
    // the screen. Cached until the aim, player or terrain changes.
    predictPath(p) {
      const spots = this.players.map((pl) => `${pl.x},${Math.round(pl.y)}`).join("|");
      const key = `${p.i}|${Math.round(p.angle)}|${Math.round(p.power)}|${this.terrainVersion}|${spots}`;
      if (this.prediction && this.prediction.key === key) return this.prediction;
      const t = this.terrain;
      const q = this.launchState(p);
      const pts = [[q.x, q.y]];
      let leftShooter = false;
      let done = false;
      for (let step = 0; step < 15 / STEP && !done; step++) {
        q.vy += GRAVITY * STEP;
        const n = Math.max(1, Math.ceil((Math.hypot(q.vx, q.vy) * STEP) / 2));
        for (let s = 0; s < n; s++) {
          const nx = q.x + (q.vx * STEP) / n;
          const ny = q.y + (q.vy * STEP) / n;
          if (nx < -60 || nx > W + 60) done = true;
          else if (t.waterY && ny >= t.waterY) done = true;
          else if (this.players.some((pl) => (pl !== p || leftShooter) && this.hitsPlayer(pl, nx, ny))) done = true;
          else if (t.solidAt(nx, ny)) done = true;
          if (done) {
            pts.push([nx, ny]);
            break;
          }
          q.x = nx;
          q.y = ny;
          if (!leftShooter && Math.hypot(q.x - p.x, q.y - (p.y - 28)) > 40) leftShooter = true;
        }
        if (!done) pts.push([q.x, q.y]);
      }
      // Running distance along the path, used to show only part of it.
      const dist = [0];
      for (let i = 1; i < pts.length; i++) {
        dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      this.prediction = { key, pts, dist, total: dist[dist.length - 1] };
      return this.prediction;
    }

    // ---------- Main loop ----------

    frame(now) {
      const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
      this.lastFrame = now;

      if (this.state === "aiming") {
        for (const [code, held] of this.keys) {
          const t = held + dt;
          this.keys.set(code, t);
          if (t > 0.22) {
            const action = ACTIONS[code];
            const isAngle = action.startsWith("angle");
            const rate = isAngle ? (this.fine ? 10 : 45) : this.fine ? 8 : 40;
            this.adjustAim(action, rate * dt);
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
        if (!p.leftShooter && Math.hypot(p.x - p.shooter.x, p.y - (p.shooter.y - 28)) > 40) {
          p.leftShooter = true;
        }
      }

      p.steps += 1;
      if (p.steps % 2 === 0) p.path.push([p.x, p.y]);
      p.trail.push([p.x, p.y]);
      if (p.trail.length > 14) p.trail.shift();
      if (p.age > 15) this.endShot(p.x, p.y, "miss"); // safety net
    }

    // Direction in screen terms: 0 = right, 90 = up, 180 = left.
    screenAngle(pl) {
      return pl.i === 0 ? Math.round(pl.angle) : 180 - Math.round(pl.angle);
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
      this.terrainVersion += 1;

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
      this.texts.push({ x: pl.x, y: pl.y - 70, text: `-${dmg}`, color: "#ff6b6b", t: 0, big: true });
      if (label) this.texts.push({ x: pl.x, y: pl.y - 92, text: label, color: "#fde047", t: 0 });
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
      if (alive.length < 2) return this.finish(alive[0] || null);
      this.cur = 1 - this.cur;
      this.startTurn();
    }

    finish(winner) {
      this.state = "over";
      this.winner = winner;
      this.overT = 0;
      this.overShown = false;
      this.result = { winner, players: this.players };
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
      return t.solidAt(pl.x - 9, pl.y) || t.solidAt(pl.x, pl.y) || t.solidAt(pl.x + 9, pl.y);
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
            this.dust(pl.x, pl.y, 12);
          }
          if (dist > 30) this.damage(pl, Math.min(25, Math.round((dist - 30) / 5)), "Ouch!");
        }
      }
    }

    dust(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.particles.push({
          kind: "smoke",
          x: x + rand(-10, 10),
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
      const sx = this.shake > 0 ? Math.round(rand(-1, 1) * this.shake) : 0;
      const sy = this.shake > 0 ? Math.round(rand(-1, 1) * this.shake) : 0;
      c.save();
      c.translate(sx, sy);
      c.drawImage(this.bgCanvas, 0, 0);
      this.drawClouds(c);
      c.drawImage(this.terrainCanvas, 0, 0);
      this.players.forEach((pl) => this.drawPlayer(c, pl));
      if (this.proj) this.drawProjectile(c);
      this.drawParticles(c, false);
      this.drawFlashes(c);
      if (this.terrain.waterY) this.drawWater(c);
      this.drawParticles(c, true);
      if (this.proj && this.proj.y < 0) this.drawOffscreenMarker(c);
      c.restore();
      this.renderOverlay(sx, sy);
    }

    // Smooth (non-pixel) layer at full screen resolution: name tags, aim line,
    // last shot's path and floating numbers stay crisp at any size.
    renderOverlay(sx, sy) {
      const o = this.overlay;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(o.clientWidth * dpr);
      const h = Math.round(o.clientHeight * dpr);
      if (!w || !h) return;
      if (o.width !== w || o.height !== h) {
        o.width = w;
        o.height = h;
      }
      const c = this.octx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      const k = w / W;
      c.setTransform(k, 0, 0, k, sx * k, sy * k);
      if (this.state === "aiming") {
        this.drawLastPath(c);
        this.drawAim(c);
      }
      this.players.forEach((pl) => this.drawNameTag(c, pl));
      this.drawTexts(c);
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
      if (!p.lastPath || p.lastPath.length < 2) return;
      c.save();
      c.lineWidth = 2;
      c.lineJoin = "round";
      c.lineCap = "round";
      c.setLineDash([8, 7]);
      c.strokeStyle = p.style.path;
      c.beginPath();
      p.lastPath.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      // Small ring where it landed.
      const [ex, ey] = p.lastPath[p.lastPath.length - 1];
      c.setLineDash([]);
      c.beginPath();
      c.arc(ex, ey, 5, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    playerY(pl) {
      let y = Math.round(pl.y);
      if (pl.winT > 0) y -= Math.round(Math.abs(Math.sin(pl.winT * 7)) * 24);
      return y;
    }

    // Blocky character, drawn at 2x so each "pixel" is 2x2.
    drawPlayer(c, pl) {
      const s = pl.style;
      const face = this.screenAngle(pl) <= 90 ? 1 : -1;
      const flash = pl.hurtT > 0 && Math.floor(pl.hurtT * 20) % 2 === 0;
      const col = (v) => (flash ? "#ffffff" : v);

      if (!pl.falling) {
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.fillRect(Math.round(pl.x) - 13, Math.round(pl.y) - 2, 26, 3);
      }
      c.save();
      c.translate(Math.round(pl.x), this.playerY(pl));
      c.scale(2, 2);
      // Legs and shoes.
      c.fillStyle = col(s.pants);
      c.fillRect(-5, -9, 4, 9);
      c.fillRect(1, -9, 4, 9);
      c.fillStyle = col("#2b2b2b");
      c.fillRect(-5, -2, 4, 2);
      c.fillRect(1, -2, 4, 2);
      // Body.
      c.fillStyle = col(s.shirt);
      c.fillRect(-6, -18, 12, 10);
      c.fillStyle = col(s.shirtDark);
      c.fillRect(face > 0 ? -6 : 4, -18, 2, 10);
      c.fillRect(-6, -10, 12, 2);
      // Head, hair and eye.
      c.fillStyle = col(SKIN);
      c.fillRect(-5, -27, 10, 9);
      c.fillStyle = col(s.hair);
      c.fillRect(-5, -28, 10, 3);
      c.fillRect(face > 0 ? -5 : 2, -26, 3, 5);
      c.fillStyle = col("#1b1b1b");
      c.fillRect(face > 0 ? 1 : -3, -23, 2, 2);
      // Throwing arm points where the player is aiming.
      c.translate(0, -15);
      c.rotate((-this.screenAngle(pl) * Math.PI) / 180);
      c.fillStyle = col(s.shirtDark);
      c.fillRect(0, -1.5, 8, 3);
      c.fillStyle = col(SKIN);
      c.fillRect(7, -1.5, 3, 3);
      c.restore();
    }

    drawNameTag(c, pl) {
      const x = pl.x;
      const y = this.playerY(pl);
      c.font = "700 13px 'Segoe UI', system-ui, -apple-system, sans-serif";
      const tw = c.measureText(pl.name).width;
      const w = tw + 26;
      const bx = x - w / 2;
      const by = y - BODY_H - 30;
      c.fillStyle = "rgba(12,18,34,0.8)";
      this.roundRect(c, bx, by, w, 20, 6);
      c.fillStyle = pl.style.shirt;
      this.roundRect(c, bx + 7, by + 6, 8, 8, 2);
      c.fillStyle = "#ffffff";
      c.textBaseline = "middle";
      c.textAlign = "left";
      c.fillText(pl.name, bx + 19, by + 10.5);

      // Bouncing arrow over the player whose turn it is.
      if (this.state === "aiming" && pl === this.players[this.cur]) {
        const ay = by - 16 + Math.sin(this.time * 6) * 2.5;
        c.beginPath();
        c.moveTo(x - 8, ay);
        c.lineTo(x + 8, ay);
        c.lineTo(x, ay + 10);
        c.closePath();
        c.fillStyle = "#fde047";
        c.strokeStyle = "rgba(12,18,34,0.8)";
        c.lineWidth = 2;
        c.lineJoin = "round";
        c.stroke();
        c.fill();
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

    // Aim line: follows the real flight path. Assist level 0 shows a short piece
    // whose length grows with power; levels 1-3 show 30%, 60% or 90% of the whole flight.
    drawAim(c) {
      const p = this.players[this.cur];
      const path = this.predictPath(p);
      const len =
        this.assist === 0
          ? Math.min(path.total, 30 + p.power * 0.9)
          : path.total * [0, 0.3, 0.6, 0.9][this.assist];
      if (len <= 0) return;
      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(path.pts[0][0], path.pts[0][1]);
      for (let i = 1; i < path.pts.length; i++) {
        if (path.dist[i] >= len) {
          // Stop partway along this segment.
          const k = (len - path.dist[i - 1]) / (path.dist[i] - path.dist[i - 1]);
          const [ax, ay] = path.pts[i - 1];
          const [bx, by] = path.pts[i];
          c.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k);
          break;
        }
        c.lineTo(path.pts[i][0], path.pts[i][1]);
      }
      c.strokeStyle = "rgba(12,18,34,0.55)";
      c.lineWidth = 6;
      c.stroke();
      c.strokeStyle = "#ffffff";
      c.lineWidth = 3;
      c.stroke();
      c.restore();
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
        c.font = `900 ${t.big ? 24 : 16}px 'Segoe UI', system-ui, sans-serif`;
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

  Object.assign(L, { Game, WEAPONS, MAX_LIFE });
})();
