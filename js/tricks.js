// Weapons that do more than explode (piano, cow, tornado, ...) and the surprises of some
// levels: rising lava, the hungry ghost, the toy train and wobbly jello.
// These are extra methods of the Game class in game.js.
(function () {
  "use strict";

  const L = window.Lobbers;
  const { W, H, CELL, GW, Game, drawSprite, drawCow, drawGinger, drawPiano, TEAMS } = L;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const SHRINK_TURNS = 2; // turns a player stays small
  const LAVA_STEP = 16; // how far the lava rises each round (pixels)
  const LAVA_GAP = 30; // it stops this far below the lower player's starting spot
  const GHOST_R = 30;
  const TRACK_X0 = 66 * CELL; // the toy train's track
  const TRACK_X1 = (GW - 66) * CELL;
  const TRAIN_LEN = 138;
  const TRAIN_H = 40;

  const GHOST = [
    "....WWWWWW....",
    "..WWWWWWWWWW..",
    ".WWWWWWWWWWWW.",
    ".WWWWWWWWWWWW.",
    "WWWKKWWWWKKWWW",
    "WWWKKWWWWKKWWW",
    "WWWWWWWWWWWWWW",
    "WWPWWWMMWWWPWW",
    "WWWWWWMMWWWWWW",
    "WWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWW",
    "WWWWWWWWWWWWWW",
    "WWDWWWDDWWWDWW",
    "WD.DWD..DWD.DW",
  ];

  const methods = {
    // ---------- What happens where the new weapons land ----------

    // Returns true if this kind of shot is handled here. hit = { type, x, y, pl }.
    land(p, hit) {
      const { x, y } = hit;
      if (p.kind === "piano") {
        this.finishProj(p, x, y);
        this.sound.pianoNote();
        this.spawnChild(clamp(x, 10, W - 10), -70, 0, 160, "piano", p.blast);
        this.sound.drop();
        return true;
      }
      if (p.kind === "cow") {
        this.finishProj(p, x, y);
        this.specials.push({ type: "cow", x: clamp(x, 24, W - 24), y: this.above(x, y), vy: 0, dir: Math.sign(p.vx) || 1, phase: "walk", t: 0, turn: rand(0.8, 1.6), moos: 0, blast: p.blast });
        this.sound.bounce();
        return true;
      }
      if (p.kind === "tornado") {
        this.finishProj(p, x, y);
        this.specials.push({ type: "tornado", x, y: this.above(x, y), dir: Math.sign(p.vx) || 1, t: 0, next: 0, hit: new Set(), shooter: p.shooter, blast: p.blast });
        this.sound.wind();
        return true;
      }
      if (hit.type === "water") return false; // the rest just make a splash
      if (p.kind === "whoopee") {
        this.finishProj(p, x, y);
        this.whoopee(x, y, p.blast);
        return true;
      }
      if (p.kind === "shrink") {
        this.finishProj(p, x, y);
        if (hit.pl) this.shrink(hit.pl);
        else this.sparkle(x, y, 14, ["#a78bfa", "#f0abfc", "#ffffff"]);
        return true;
      }
      if (p.kind === "mound") {
        this.finishProj(p, x, y);
        this.buildMound(x, hit.pl ? hit.pl.y : Math.ceil(y / CELL) * CELL);
        return true;
      }
      if (p.kind === "snowball" && hit.type === "terrain") {
        p.rolling = true;
        p.rollDir = Math.sign(p.vx) || 1;
        p.rollT = 0;
        p.rolled = 0;
        p.vy = 0;
        p.spin = 0;
        this.sound.thud();
        return true;
      }
      return false;
    },

    // The nearest free spot above a point that is inside the ground.
    above(x, y) {
      let up = 0;
      while (up < 60 && this.terrain.solidAt(x, y - up)) up += 1;
      return up < 60 ? y - up : y;
    },

    sparkle(x, y, n, colors) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(30, 150);
        this.particles.push({
          kind: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 3,
          color: colors[i % colors.length], t: 0, life: rand(0.4, 0.8),
        });
      }
    },

    puff(x, y, n, color, spread = 14) {
      for (let i = 0; i < n; i++) {
        this.particles.push({
          kind: "smoke", x: x + rand(-spread, spread), y: y + rand(-spread, spread), vx: rand(-35, 35), vy: rand(-45, 5),
          size: rand(8, 16), color, t: 0, life: rand(0.7, 1.4),
        });
      }
    },

    // Tosses a player into the air: vx sideways, about `height` pixels up on any level.
    launch(pl, vx, height) {
      if (pl.blown || pl.squash || pl.ash || pl.life <= 0) return;
      pl.floating = false;
      pl.falling = true;
      pl.vx = vx;
      pl.vy = -Math.sqrt(2 * 1.4 * this.g * height);
      pl.fallStartY = pl.y;
    },

    // ---------- Whoopee Cushion ----------

    whoopee(x, y, blast) {
      const r = blast.radius * (this.cheats.booms ? 2 : 1);
      this.sound.fart(0.5);
      this.puff(x, y - 6, 14, "#d9f99d", 20);
      this.texts.push({ x, y: y - 26, text: "Pfffrt!", color: "#d9f99d", t: 0, big: true });
      this.shake = Math.max(this.shake, 5);
      for (const pl of this.players) {
        const d = this.distToPlayer(pl, x, y);
        if (d >= r) continue;
        const k = 1 - (d / r) * 0.55;
        this.damage(pl, Math.max(1, Math.round(blast.damage * this.throwPower)), "");
        this.launch(pl, (pl.x < x ? -1 : 1) * rand(45, 85) * k, 145 * k);
      }
    },

    // ---------- Shrink Ray ----------

    shrink(pl) {
      // Lasts two of that player's own turns (plus this one, if they hit themselves).
      pl.shrunk = SHRINK_TURNS + (pl === this.players[this.cur] ? 1 : 0);
      this.rescale(pl);
      this.sound.shrink();
      this.sparkle(pl.x, pl.y - 20, 26, ["#a78bfa", "#f0abfc", "#ffffff"]);
      this.texts.push({ x: pl.x, y: pl.y - 80, text: "Shrunk!", color: "#e9d5ff", t: 0, big: true });
      this.hooks.onAnnounce(`${pl.name} is half size for ${SHRINK_TURNS} turns.`);
      if (this.hitThisTurn) this.hitThisTurn.add(pl);
    },

    // Called when a player's own turn is over.
    unshrink(pl) {
      if (!pl.shrunk) return;
      pl.shrunk -= 1;
      if (pl.shrunk) return;
      this.rescale(pl);
      this.sound.pop();
      this.sparkle(pl.x, pl.y - 27, 18, ["#a78bfa", "#ffffff"]);
    },

    // ---------- Block Bomb ----------

    buildMound(x, y) {
      const k = this.cheats.booms ? 1.4 : 1;
      const keep = this.players.map((pl) => ({
        x0: pl.x - 36 * pl.scale, x1: pl.x + 36 * pl.scale,
        y0: pl.y - (54 + 24) * pl.scale, y1: pl.y,
      }));
      this.noTaunt = true;
      this.sound.build();
      this.puff(x, y - 40, 22, "#d6c7ae", 60);
      if (!this.terrain.mound(x, y, 66 * k, 96 * k, keep)) return;
      this.markDirty(x, y - 20, 100 * k);
      this.terrainVersion += 1;
      this.wobbleGround();
    },

    // Nobody can be stuck: clears a little room if a player's throwing arm or head is in the ground.
    keepAir(pl) {
      const t = this.terrain;
      const k = pl.scale;
      if (!t.solidAt(pl.x, pl.y - 30 * k) && !t.solidAt(pl.x, pl.y - 50 * k) && !t.solidAt(pl.x, pl.y - 8 * k)) return;
      if (t.clearBox(pl.x - 34 * k, pl.y - 76 * k, pl.x + 34 * k, pl.y)) this.changed(pl.x, pl.y - 38 * k, 50 * k);
    },

    // ---------- Snowball ----------

    snowR(p) {
      return 5 + 15 * Math.min(1, (p.rolled || 0) / 420);
    },

    // Rolls like the roller, but grows: the farther, the harder it hits. p.y = bottom of the ball.
    updateSnowball(p, dt) {
      const t = this.terrain;
      p.rollT += dt;
      const r = this.snowR(p);
      const speed = 120 + 90 * Math.min(1, p.rollT / 2);
      const boom = (pl) => {
        const k = Math.min(1, p.rolled / 420);
        const blast = { ...p.blast, damage: 10 + (p.blast.damage - 10) * k, crater: p.blast.crater * (0.5 + 0.7 * k), radius: p.blast.radius + r };
        this.detonate({ ...p, blast, kind: "impact" }, p.x, p.y - r, pl);
        p.dead = true;
      };
      p.spin += (p.rollDir * dt * speed) / (r * 8);
      if (p.rollT > 5) return boom(null);
      if (!t.solidAt(p.x, p.y + 1)) {
        p.vy += this.g * dt;
        for (let dy = p.vy * dt; dy > 0; dy -= 1) {
          if (t.solidAt(p.x, p.y + 1)) {
            p.vy = 0;
            break;
          }
          p.y += Math.min(1, dy);
        }
      } else p.vy = 0;
      const nx = p.x + p.rollDir * speed * dt;
      if (t.solidAt(nx, p.y - 1)) {
        let up = 0;
        while (up <= 13 && t.solidAt(nx, p.y - 1 - up)) up += 1;
        if (up > 13) return boom(null);
        p.y -= up;
      }
      p.rolled += Math.abs(nx - p.x);
      p.x = nx;
      if (Math.random() < 0.4) {
        this.particles.push({ kind: "spark", x: p.x, y: p.y - 2, vx: -p.rollDir * rand(20, 70), vy: rand(-60, -10), size: 2, color: "#ffffff", t: 0, life: 0.4 });
      }
      if (p.x < -20 || p.x > W + 20 || p.y > H + 20) return this.removeProj(p, "miss");
      if (t.wetY && p.y >= t.wetY) return this.removeProj(p, "splash", p.x, t.wetY);
      for (const pl of this.players) {
        if (pl === p.shooter && p.rollT < 0.4) continue;
        if (this.hitsPlayer(pl, p.x + p.rollDir * r * 0.7, p.y - r)) return boom(pl);
      }
      if (p.main && Math.random() < 0.3) p.path.push([p.x, p.y - r]);
    },

    // ---------- Things that walk, whirl or swap (this.specials) ----------

    // Returns true if this special is handled here.
    updateTrick(s, dt) {
      if (s.type === "cow") this.updateCow(s, dt);
      else if (s.type === "tornado") this.updateTornado(s, dt);
      else if (s.type === "swap") this.updateSwap(s);
      else if (s.type === "jail") this.updateJail(s, dt);
      else if (s.type === "ginger") s.done = s.t > 2.6; // time to say hello
      else return false;
      return true;
    },

    // Is there something to stand on? Cows can also stand on water (and lava). Don't ask.
    footing(x, y) {
      const wet = this.terrain.wetY;
      return this.terrain.solidAt(x, y + 1) || (wet && y >= wet);
    },

    updateCow(s, dt) {
      const t = this.terrain;
      if (s.phase !== "leave") {
        if (!this.footing(s.x, s.y)) {
          s.vy += this.g * dt;
          for (let dy = s.vy * dt; dy > 0 && !this.footing(s.x, s.y); dy -= 1) s.y += Math.min(1, dy);
          if (s.y > H) s.done = true;
          if (s.t < 8) return; // don't wander off while falling
        }
        s.vy = 0;
      }
      if (s.phase === "walk") {
        if (s.t > 0.25 + s.moos * 1.5) {
          s.moos += 1;
          this.sound.moo();
          this.texts.push({ x: s.x, y: s.y - 44, text: "Moo", color: "#ffffff", t: 0, big: true });
        }
        s.turn -= dt;
        if (s.turn <= 0) {
          s.turn = rand(0.7, 1.7);
          if (Math.random() < 0.5) s.dir *= -1;
        }
        const nx = s.x + s.dir * 48 * dt;
        let up = 0;
        while (up <= 14 && t.solidAt(nx + s.dir * 10, s.y - up)) up += 1;
        if (up > 14 || nx < 24 || nx > W - 24) s.dir *= -1;
        else {
          s.x = nx;
          while (t.solidAt(s.x, s.y)) s.y -= 1;
        }
        if (s.t > 3.2) {
          s.phase = "strain";
          s.t = 0;
          this.texts.push({ x: s.x, y: s.y - 44, text: "...", color: "#ffffff", t: 0, big: true });
        }
      } else if (s.phase === "strain") {
        if (s.t > 0.9) {
          s.phase = "leave";
          s.t = 0;
          s.y0 = s.y;
          this.sound.fart(1.3);
          this.explode(s.x - s.dir * 18, s.y - 10, s.blast, null);
          this.smellIt(s.x);
          this.texts.push({ x: clamp(s.x, 120, W - 120), y: s.y - 70, text: "PFFFFRRRT!", color: "#bef264", t: 0, big: true, life: 2 });
          for (let i = 0; i < 3; i++) this.puff(s.x - s.dir * 24, s.y - 12, 16, ["#a3e635", "#84cc16", "#d9f99d"][i], 46);
        }
      } else {
        // Trots off, very pleased, over anything in the way.
        if (s.t < 0.5) return;
        s.x += s.dir * 330 * dt;
        const cx = clamp(Math.floor(s.x / CELL), 0, GW - 1);
        const ground = Math.min(t.surfaceRow(cx) * CELL, t.wetY || H);
        s.y += (ground - s.y) * Math.min(1, dt * 9);
        if (s.x < -60 || s.x > W + 60) s.done = true;
      }
    },

    // Everybody has something to say about the cow. The closest nose goes first.
    smellIt(x) {
      this.noTaunt = true;
      const noses = this.players.filter((pl) => pl.life > 0).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
      noses.forEach((pl, i) => this.say(pl, "fart", 0.25 + i * 0.9, 2.6));
    },

    // ---------- Gingerbread man (super) ----------

    // He hops around for the rest of the match (this.cookies) and smacks the player he was sent
    // after at the start of each of their turns. Nothing can stop him.
    bakeCookie(p) {
      const foe = this.players[1 - p.i];
      const ck = { cookie: true, char: "ginger", owner: p, foe, x: p.x, y: p.y - 50 * p.scale, vx: 0, vy: 0, dir: foe.x > p.x ? 1 : -1, land: 0, stuck: 0, leap: null, quiet: 9 };
      ck.vx = ck.dir * 110;
      ck.vy = -Math.sqrt(2 * this.g * 90);
      this.cookies.push(ck);
      this.specials.push({ type: "ginger", t: 0 });
      this.noTaunt = true;
      this.sound.giggle();
      this.puff(ck.x, ck.y - 20, 14, "#fde7c7", 16);
      this.say(ck, "arrive", 0.5, 2.2);
      this.hooks.onAnnounce(`A gingerbread man will smack ${foe.name} every turn.`);
    },

    // Called at the end of a turn, for the player who is up next. Returns true while he does it.
    smackTime(next) {
      if (this.smacked) return false;
      const mine = this.cookies.filter((ck) => ck.foe === next);
      if (!mine.length) return false;
      this.smacked = true;
      for (const ck of mine) ck.leap = { t: 0, x: ck.x, y: ck.y, hit: false };
      this.sound.boing();
      this.state = "resolving";
      this.resolveT = 0;
      this.resolveWait = 1.6;
      return true;
    },

    updateCookies(dt) {
      for (const ck of this.cookies) {
        ck.land = Math.max(0, ck.land - dt * 5);
        ck.quiet -= dt;
        if (ck.leap) {
          this.leapCookie(ck, dt);
          continue;
        }
        if (ck.quiet < 0 && this.state === "aiming" && this.players[this.cur] === ck.foe) {
          ck.quiet = rand(9, 15);
          this.say(ck, "roam", 0, 2.4);
        }
        ck.vy = Math.min(ck.vy + this.g * dt, 700);
        const nx = ck.x + ck.vx * dt;
        if (nx < 24 || nx > W - 24 || this.terrain.solidAt(nx + Math.sign(ck.vx) * 10, ck.y - 14)) {
          ck.vx *= -1;
          ck.stuck += 1;
        } else ck.x = nx;
        if (ck.vy < 0) {
          ck.y += ck.vy * dt; // up through anything: he's a cookie, not a physicist
          continue;
        }
        for (let dy = ck.vy * dt; dy > 0; dy -= 1) {
          if (this.footing(ck.x, ck.y)) {
            this.hopCookie(ck);
            break;
          }
          ck.y += Math.min(1, dy);
        }
        if (ck.y > H) ck.y = H - 14;
      }
    },

    hopCookie(ck) {
      ck.y = this.above(ck.x, ck.y);
      ck.land = 1;
      // Higher hops when he keeps bumping into walls, so he gets out of any hole.
      const up = ck.stuck > 1 ? Math.min(260, 60 + ck.stuck * 35) : rand(16, 62);
      ck.stuck = Math.max(0, ck.stuck - 0.5);
      ck.vy = -Math.sqrt(2 * this.g * up);
      if (Math.random() < 0.22) ck.vx *= -1;
      ck.vx = (Math.sign(ck.vx) || 1) * rand(45, 120);
    },

    // One big jump that always reaches the other player, wherever they are.
    leapCookie(ck, dt) {
      const { leap, foe } = ck;
      leap.t += dt;
      const u = Math.min(1, leap.t / 0.75);
      const side = leap.x < foe.x ? -1 : 1;
      const tx = foe.x + side * 20 * foe.scale;
      const ty = foe.y - 22 * foe.scale;
      ck.vx = -side; // look at them
      ck.x = leap.x + (tx - leap.x) * u;
      ck.y = leap.y + (ty - leap.y) * u - Math.sin(u * Math.PI) * 110;
      if (u < 1) return;
      ck.leap = null;
      this.sound.slap();
      this.shake = Math.max(this.shake, 4);
      this.sparkle(foe.x, foe.y - 40 * foe.scale, 10, ["#fde047", "#ffffff", "#c67d3a"]);
      this.texts.push({ x: clamp(foe.x - side * 74, 60, W - 60), y: foe.y - 44 * foe.scale, text: "SMACK!", color: "#fdba74", t: 0, big: true });
      // He does the talking, so they don't get a word in.
      const quiet = this.turnSuper;
      this.turnSuper = true;
      this.damage(foe, L.WEAPONS.find((w) => w.id === "ginger").blast.damage, "");
      this.turnSuper = quiet;
      const away = foe.x + side * 260 < 40 || foe.x + side * 260 > W - 40 ? -side : side; // not into the edge
      ck.vx = away * rand(200, 240);
      ck.vy = -Math.sqrt(2 * this.g * 40);
      ck.quiet = rand(6, 11);
      this.say(ck, "smack", 0.55, 2.4);
    },

    // A blast nearby sends him flying, and he thinks it's funny.
    tossCookies(x, y, r) {
      for (const ck of this.cookies) {
        if (ck.leap || Math.hypot(ck.x - x, ck.y - 18 - y) > r + 24) continue;
        ck.vy = -Math.sqrt(2 * this.g * 130);
        ck.vx = (ck.x < x ? -1 : 1) * rand(120, 190);
        if (ck.quiet < 8) this.say(ck, "boom", 0.3, 2);
        ck.quiet = rand(9, 13);
      }
    },

    drawCookies(c) {
      for (const ck of this.cookies) {
        const squish = ck.land > 0 ? 1 - ck.land * 0.28 : ck.vy < -120 ? 1.08 : 1;
        drawGinger(c, ck.x, ck.y + 1, 2, Math.sign(ck.vx) || 1, TEAMS[ck.owner.i].main, squish);
      }
    },

    // ---------- Jail (super) ----------

    // A cage falls on the other player. pl.jail counts down: 2 = their next turn is skipped,
    // 1 = skipped, and the door opens when their turn comes around again (see endTurn).
    updateJail(s, dt) {
      const foe = s.foe;
      if (!s.landed) {
        s.vy += 1500 * dt;
        s.y += s.vy * dt;
        if (s.y < foe.y) return;
        s.landed = true;
        s.t = 0;
        foe.jail = 2;
        this.shake = 9;
        this.sound.clang();
        this.dust(foe.x - 20 * foe.scale, foe.y, 8);
        this.dust(foe.x + 20 * foe.scale, foe.y, 8);
        this.texts.push({ x: clamp(foe.x, 200, W - 200), y: H * 0.32, text: "LOCKED UP!", color: "#fde047", t: 0, huge: true, life: 1.8 });
        this.hooks.onAnnounce(`${foe.name} is in jail and misses a turn.`);
        this.say(foe, "jail", 0.5, 2.6);
      }
      if (s.t > 2.4) s.done = true;
    },

    openJail(pl) {
      pl.jail = 0;
      this.sound.unlock();
      this.puff(pl.x, pl.y - 27 * pl.scale, 12, "#cbd5e1", 20 * pl.scale);
      for (let i = 0; i < 8; i++) {
        this.particles.push({
          kind: "debris", x: pl.x + (i - 3.5) * 7 * pl.scale, y: pl.y - rand(20, 50) * pl.scale, vx: (i - 3.5) * 40, vy: rand(-300, -160),
          size: 5, color: i % 2 ? [148, 163, 184] : [203, 213, 225], t: 0, life: rand(0.8, 1.3),
        });
      }
    },

    // The cage around a player, bars in front. y = the bottom of the cage.
    drawCage(c, pl, y) {
      const k = pl.scale;
      const u = Math.max(1, Math.round(2 * k)); // one art pixel
      const half = 13 * u;
      const h = Math.round((L.getCharacter(pl.char).top + 3) * 2 * k);
      const x = Math.round(pl.x);
      const R = (dx, dy, w, hh, col) => {
        c.fillStyle = col;
        c.fillRect(x + dx, Math.round(y) + dy, w, hh);
      };
      for (let i = 0; i <= 5; i++) {
        const bx = -half + Math.round((i * (half * 2 - 2 * u)) / 5);
        R(bx, -h, 2 * u, h, "#94a3b8");
        R(bx, -h, u, h, "#e2e8f0");
      }
      for (const [dy, hh] of [[-h - u, 3 * u], [-3 * u, 3 * u]]) {
        R(-half - u, dy, half * 2 + 2 * u, hh, "#475569");
        R(-half - u, dy, half * 2 + 2 * u, u, "#94a3b8");
      }
      R(-2 * u, -Math.round(h * 0.42), 5 * u, 4 * u, "#facc15"); // padlock
      R(0, -Math.round(h * 0.42) + u, u, 2 * u, "#713f12");
    },

    drawJails(c) {
      for (const pl of this.players) if (pl.jail && !pl.blown && !pl.squash && !pl.ash) this.drawCage(c, pl, this.playerY(pl));
    },

    updateTornado(s, dt) {
      const t = this.terrain;
      const big = this.cheats.booms ? 1.6 : 1;
      s.x += s.dir * 165 * dt;
      // Follow the ground just ahead (not the hole it's digging). Walls get torn through.
      const ahead = s.x + s.dir * (12 * big + 6);
      if (this.footing(ahead, s.y)) {
        let up = 0;
        while (up < 26 && t.solidAt(ahead, s.y - up)) up += 1;
        if (up < 26) s.y -= Math.min(up, 420 * dt);
      } else s.y = Math.min(s.y + 260 * dt, H - 12);
      s.next -= dt;
      if (s.next <= 0) {
        s.next = 0.08;
        for (const up of [2, 26]) {
          const removed = t.carve(s.x, s.y - up, 12 * big);
          if (!removed.length) continue;
          this.changed(s.x, s.y - up, 12 * big);
          for (let i = 0; i < 4; i++) {
            const b = removed[Math.floor(Math.random() * removed.length)];
            this.particles.push({
              kind: "debris", x: b.x, y: b.y, vx: rand(-110, 110) + s.dir * 60, vy: rand(-330, -160),
              size: 4, color: t.colorOf(b), t: 0, life: rand(0.8, 1.4),
            });
          }
        }
      }
      for (const pl of this.players) {
        if (s.hit.has(pl) || (pl === s.shooter && s.t < 0.5)) continue;
        if (Math.abs(pl.x - s.x) > 26 * big + 11 * pl.scale || pl.y < s.y - 130 || pl.y - 54 * pl.scale > s.y + 24) continue;
        s.hit.add(pl);
        this.damage(pl, Math.round(s.blast.damage * this.throwPower), "Whoosh!");
        this.launch(pl, s.dir * rand(70, 130), 140);
      }
      if (s.t > 2.9 || s.x < -40 || s.x > W + 40) {
        s.done = true;
        this.puff(s.x, s.y - 40, 14, "#cbd5e1", 30);
      }
    },

    updateSwap(s) {
      const [a, b] = this.players;
      if (!s.swapped && s.t > 0.6) {
        s.swapped = true;
        for (const key of ["x", "y", "floating", "falling", "fallStartY"]) [a[key], b[key]] = [b[key], a[key]];
        for (const pl of this.players) {
          pl.vx = 0;
          pl.vy = 0;
          if (pl.floating) pl.y = this.floatY(pl);
          this.makeRoom(pl);
          this.puff(pl.x, pl.y - 27, 16, "#f0abfc", 18);
          this.sparkle(pl.x, pl.y - 27, 20, ["#f0abfc", "#fde047", "#ffffff"]);
        }
        this.sound.swap();
        this.texts.push({ x: W / 2, y: H * 0.32, text: "SWAP!", color: "#f0abfc", t: 0, huge: true, life: 1.4 });
      }
      if (s.t > 1.3) s.done = true;
    },

    // ---------- Lava ----------

    // Falling (or being caught) in lava: up in flames, and out of the match.
    burnUp(pl) {
      const ly = this.terrain.lavaY;
      pl.falling = false;
      pl.vx = 0;
      pl.vy = 0;
      if (this.isGod(pl)) {
        pl.floating = true; // on a rock
        pl.y = this.floatY(pl);
        this.shrugOff(pl);
        return;
      }
      pl.ash = 0.001;
      pl.y = ly;
      this.sound.sizzle();
      this.damage(pl, pl.life, "Too hot!");
      for (let i = 0; i < 40; i++) {
        this.particles.push({
          kind: "spark", x: pl.x + rand(-12, 12), y: ly - rand(0, 40), vx: rand(-60, 60), vy: rand(-240, -60),
          size: 4, color: ["#fde047", "#fb923c", "#ef4444"][i % 3], t: 0, life: rand(0.5, 1.1),
        });
      }
      this.puff(pl.x, ly - 30, 14, "#4b4453", 16);
    },

    // After both players had a turn the lava comes up a little. Returns true if it does.
    raiseLava() {
      const t = this.terrain;
      if (!t.lavaY || this.lavaMoved || t.lavaY <= this.lavaStop) return false;
      if ((this.players[0].turns + this.players[1].turns) % 2) return false;
      this.lavaMoved = true;
      this.lavaTarget = Math.max(this.lavaStop, t.lavaY - LAVA_STEP);
      this.sound.rumble();
      this.shake = Math.max(this.shake, 6);
      this.texts.push({ x: W / 2, y: t.lavaY - 30, text: "The lava is rising!", color: "#fdba74", t: 0, big: true, life: 1.6 });
      this.hooks.onAnnounce("The lava is rising!");
      this.state = "resolving";
      this.resolveT = 0;
      this.resolveWait = 1.4;
      return true;
    },

    updateLava(dt) {
      const t = this.terrain;
      if (!t.lavaY || !this.lavaTarget || t.lavaY <= this.lavaTarget) return;
      t.lavaY = Math.max(this.lavaTarget, t.lavaY - 14 * dt);
      this.terrainVersion += 1;
      for (const pl of this.players) if (pl.floating) pl.y = this.floatY(pl);
    },

    placeLava() {
      this.lavaMoved = false;
      this.lavaTarget = 0;
      this.lavaStop = Math.max(...this.players.map((pl) => pl.y)) + LAVA_GAP;
    },

    // ---------- The hungry ghost and the toy train ----------

    ghostSpot() {
      if (this.terrain.id !== "haunted" || this.terrain.wiped) return null;
      return {
        x: W / 2 + Math.sin(this.time * 0.42) * W * 0.15,
        y: H * 0.36 + Math.sin(this.time * 0.9 + 1) * 62,
      };
    },

    // Left end of the train, and which way it's going.
    trainSpot() {
      if (this.terrain.id !== "toys" || this.terrain.wiped) return null;
      const room = TRACK_X1 - TRACK_X0 - TRAIN_LEN - 24;
      const u = ((this.time * 58) / room) % 2;
      return { x: TRACK_X0 + 12 + room * (u < 1 ? u : 2 - u), y: this.terrain.trackRow * CELL, dir: u < 1 ? 1 : -1 };
    },

    // Moving things that stop shots. Not part of the aim line, because they'll have moved.
    hazardAt(q, x, y) {
      const g = this.ghostSpot();
      if (g && Math.hypot(x - g.x, y - g.y) < GHOST_R) return { type: "ghost", x, y };
      const tr = this.trainSpot();
      if (tr && !(q.trainT > this.time) && x > tr.x && x < tr.x + TRAIN_LEN && y > tr.y - TRAIN_H && y < tr.y) return { type: "train", x, y };
      return null;
    },

    hitHazard(p, hit) {
      if (hit.type === "ghost") {
        this.finishProj(p, hit.x, hit.y);
        this.ghostFull = this.time + 1.6;
        this.sound.boo();
        this.texts.push({ x: hit.x, y: hit.y - 46, text: "BOO!", color: "#ddd6fe", t: 0, big: true, life: 1.8 });
        this.hooks.onAnnounce("The ghost swallowed it. Boo!");
        return;
      }
      this.sound.choo();
      if (p.kind === "impact" || p.kind === "triple" || p.kind === "cluster" || p.kind === "firework" || p.kind === "bouncer" || p.kind === "digger") {
        this.detonate(p, hit.x, hit.y, null);
        return;
      }
      // Things that need to land bounce off the train first.
      p.vx *= -0.35;
      p.vy = Math.min(p.vy, 0) - 60;
      p.trainT = this.time + 0.7;
    },

    // ---------- Wobbly ground ----------

    wobbleGround(k = 1) {
      if (this.theme.sink) this.wobble = Math.max(this.wobble || 0, k);
    },

    // The ground picture, in wavy strips while jello wobbles.
    drawGround(c, canvas) {
      if (!(this.wobble > 0.02) || !this.shakeOn) {
        c.drawImage(canvas, 0, 0, W, H);
        return;
      }
      const strip = 12;
      for (let y = 0; y < H; y += strip) {
        const dx = Math.sin(this.time * 24 + y * 0.035) * 5 * this.wobble;
        c.drawImage(canvas, 0, y / 2, W / 2, strip / 2, dx, y, W, strip);
      }
    },

    // ---------- Drawing ----------

    drawLava(c) {
      const ly = this.terrain.lavaY;
      const bands = [["#fff0a0", 0, 3], ["#ffc94d", 3, 9], ["#ff9434", 9, 24], ["#f0612c", 24, 54], ["#c93c2c", 54, 700]];
      for (const [color, a, b] of bands) {
        c.fillStyle = color;
        c.fillRect(-W, ly + a, W * 3, b - a);
      }
      const top = Math.round(ly);
      for (let x = -W; x < W * 2; x += 12) {
        const up = Math.round((Math.sin(this.time * 1.7 + x * 0.04) + Math.sin(this.time * 1.1 - x * 0.021)) * 1.2) * 2;
        c.fillStyle = "#ffc94d";
        c.fillRect(x, top - up, 12, 5 + up);
        c.fillStyle = "#fff0a0";
        c.fillRect(x, top - up, 12, 2);
        const n = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
        const cyc = (this.time * (0.3 + n * 0.4) + n * 9) % 1;
        if (n > 0.6) {
          c.fillStyle = "#ffc94d";
          const r = 2 + Math.floor(n * 3) * 2;
          c.fillRect(x, top + 46 - cyc * 44, r, r); // bubbles
        }
      }
    },

    // Everything of the level that moves by itself and stands behind the players.
    drawTrain(c) {
      const tr = this.trainSpot();
      if (!tr) return;
      const t = this.terrain;
      const R = (x, y, w, h, col) => {
        c.fillStyle = col;
        c.fillRect(Math.round(x), Math.round(y), w, h);
      };
      const y = tr.y;
      // Where the floor is gone, wooden posts hold the track up.
      for (let x = TRACK_X0 + 6; x < TRACK_X1; x += 24) {
        let drop = 0;
        while (drop < 200 && y + drop < H && !t.solidAt(x + 3, y + drop)) drop += 6;
        if (drop) {
          R(x, y, 6, drop, "#8a5a38");
          R(x, y, 2, drop, "#b87c4c");
        }
      }
      for (let x = TRACK_X0; x < TRACK_X1; x += 12) R(x, y - 2, 8, 4, "#7a4a30");
      R(TRACK_X0, y - 4, TRACK_X1 - TRACK_X0, 2, "#cbd5e1");
      for (const x of [TRACK_X0, TRACK_X1 - 8]) {
        R(x, y - 18, 8, 16, "#3a2028");
        R(x + 2, y - 16, 4, 12, "#e8505b");
      }
      const chug = Math.floor(this.time * 8) % 2;
      const by = y - 4;
      const flip = tr.dir < 0;
      const X = (dx, w) => (flip ? tr.x + TRAIN_LEN - dx - w : tr.x + dx); // dx from the back
      const P = (dx, dy, w, h, col) => R(X(dx, w), by - dy - chug * (dx > 90 ? 1 : 0), w, h, col);
      const wheel = (dx) => {
        R(X(dx, 10), by - 10, 10, 10, "#2a1c2b");
        R(X(dx + 2, 6), by - 8, 6, 6, "#ffd34d");
        R(X(dx + (chug ? 2 : 5), 3), by - 6, 3, 2, "#2a1c2b");
      };
      [["#4a90e2", "#2f66b0", "#a9d0fa", 0], ["#f5b82e", "#c4831c", "#ffe39a", 44]].forEach(([a, b, hi, dx]) => {
        P(dx, 26, 38, 20, "#2a1c2b");
        P(dx + 2, 24, 34, 16, a);
        P(dx + 2, 24, 34, 3, hi);
        P(dx + 2, 12, 34, 4, b);
        P(dx + 38, 12, 6, 3, "#2a1c2b");
        wheel(dx + 4);
        wheel(dx + 24);
      });
      P(4, 34, 12, 10, "#e8505b"); // cargo: a block and a ball
      P(4, 34, 12, 2, "#ffb0a8");
      P(20, 32, 12, 8, "#4fb36a");
      P(52, 36, 20, 12, "#a068d8");
      P(52, 36, 20, 2, "#dcbcff");
      P(88, 40, 22, 34, "#2a1c2b"); // cab
      P(90, 38, 18, 30, "#e8505b");
      P(93, 33, 12, 11, "#cfeffc");
      P(86, 42, 26, 4, "#7a1f30");
      P(108, 28, 28, 22, "#2a1c2b"); // boiler
      P(108, 26, 26, 18, "#4fb36a");
      P(108, 26, 26, 4, "#a8e8b0");
      P(120, 38, 10, 12, "#2a1c2b");
      P(118, 40, 14, 4, "#ffd34d");
      P(134, 16, 4, 8, "#ffd34d");
      wheel(92);
      wheel(108);
      wheel(124);
      if (!this.paused && Math.random() < 0.08) {
        this.particles.push({
          kind: "smoke", x: X(120, 10) + 5, y: by - 46, vx: rand(-8, 8), vy: rand(-40, -20), size: 5, color: "#ffffff", t: 0, life: 1,
        });
      }
    },

    drawGhost(c) {
      const g = this.ghostSpot();
      if (!g) return;
      const full = this.ghostFull > this.time;
      const k = full ? 5.4 : 4.4;
      const x0 = Math.round(g.x - 7 * k);
      const y0 = Math.round(g.y - 7 * k);
      const colors = { W: "#f1edff", D: "#c9bff0", K: "#2e1f61", P: "#f7b6d6", M: "#2e1f61" };
      c.globalAlpha = 0.88;
      GHOST.forEach((row, y) => {
        const sway = y > 10 ? Math.round(Math.sin(this.time * 5 + y) * 2) : 0;
        for (let x = 0; x < row.length; x++) {
          let ch = row[x];
          if (full && (y === 7 || y === 8 || y === 9) && x > 4 && x < 9) ch = "M"; // big open mouth
          if (!colors[ch]) continue;
          c.fillStyle = colors[ch];
          c.fillRect(Math.round(x0 + x * k) + sway, Math.round(y0 + y * k), Math.ceil(k), Math.ceil(k));
        }
      });
      c.globalAlpha = 1;
    },

    // Returns true if this special was drawn here.
    drawTrick(c, s) {
      if (s.type === "cow") {
        const strain = s.phase === "strain";
        const x = s.x + (strain ? rand(-1.5, 1.5) : 0);
        const hop = s.phase === "leave" && s.t > 0.5 ? Math.abs(Math.sin(s.t * 12)) * 9 : s.phase === "walk" ? Math.abs(Math.sin(s.t * 9)) * 2 : 0;
        drawCow(c, x, s.y - hop, 3, s.dir, strain, s.phase === "strain" ? 0 : s.t);
        return true;
      }
      if (s.type === "tornado") {
        const colors = ["#e2e8f0", "#cbd5e1", "#94a3b8", "#b6c2d4"];
        for (let i = 0; i < 16; i++) {
          const y = s.y - i * 9;
          const half = 7 + i * 2.7;
          const sway = Math.sin(s.t * 7 - i * 0.45) * (3 + i * 0.8);
          c.globalAlpha = 0.78;
          c.fillStyle = colors[(i + Math.floor(s.t * 14)) % 4];
          c.fillRect(Math.round((s.x + sway - half) / 2) * 2, Math.round(y / 2) * 2 - 8, Math.round(half) * 2, 8);
          c.fillStyle = "#64748b";
          const u = ((s.t * 3 + i * 0.37) % 1) * 2 - 1;
          c.fillRect(Math.round((s.x + sway + u * half) / 2) * 2 - 4, Math.round(y / 2) * 2 - 6, 8, 3);
        }
        c.globalAlpha = 1;
        return true;
      }
      if (s.type === "ginger") return true; // drawn by drawCookies
      if (s.type === "jail") {
        if (!s.landed) this.drawCage(c, s.foe, s.y);
        return true;
      }
      if (s.type === "swap") {
        if (!s.swapped) {
          this.players.forEach((pl, i) => {
            c.fillStyle = ["#f0abfc", "#fde047"][i];
            for (let k = 0; k < 8; k++) {
              const a = s.t * 9 + (k * Math.PI) / 4;
              c.fillRect(Math.round(pl.x + Math.cos(a) * 34) - 2, Math.round(pl.y - 27 + Math.sin(a) * 34) - 2, 5, 5);
            }
          });
        }
        return true;
      }
      return false;
    },

    // Shots that aren't drawn as a plain sprite. Returns true if drawn here.
    drawTrickShot(c, p) {
      if (p.kind === "snowball") {
        const r = this.snowR(p);
        const y = p.rolling ? p.y - r : p.y;
        c.save();
        c.translate(Math.round(p.x), Math.round(y));
        c.scale(r / 6, r / 6);
        c.rotate(Math.round((p.spin || 0) * 8 * 2) / 2);
        drawSprite(c, "snowball", 0, 0, 0, 0);
        c.restore();
        return true;
      }
      if (p.sprite === "piano") {
        drawPiano(c, p.x, p.y, 4, Math.sin(this.time * 9) * 0.06);
        return true;
      }
      if (p.kind === "cow") {
        c.save();
        c.translate(Math.round(p.x), Math.round(p.y));
        c.rotate(p.age * 5 * (Math.sign(p.vx) || 1));
        drawCow(c, 0, 14, 2.6, Math.sign(p.vx) || 1, true, 0);
        c.restore();
        return true;
      }
      if (p.kind === "shrink") {
        const n = Math.min(p.trail.length, 14);
        for (let i = 0; i < n; i++) {
          const [x, y] = p.trail[p.trail.length - 1 - i];
          c.fillStyle = ["#ffffff", "#f0abfc", "#a78bfa"][(i + Math.floor(this.time * 30)) % 3];
          const s = 4 + (i % 4) * 2;
          c.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
        }
        return true;
      }
      return false;
    },

    // What's left of a player who met the lava: flames first, then ash with eyes.
    drawAsh(c, pl) {
      const x = Math.round(pl.x);
      const y = Math.round(this.terrain.lavaY || pl.y);
      const R = (dx, dy, w, h, col) => {
        c.fillStyle = col;
        c.fillRect(x + dx, y + dy, w, h);
      };
      R(-22, -4, 44, 10, "#33283f"); // a bit of rock to lie on
      R(-18, -6, 36, 4, "#7b6473");
      [[-16, 32, "#57505f"], [-12, 24, "#6f6878"], [-8, 16, "#8a8393"], [-4, 8, "#a39cab"]].forEach(([dx, w, col], i) => R(dx, -10 - i * 4, w, 4, col));
      if (Math.sin(pl.ash * 2.3) > -0.93) {
        R(-6, -14, 4, 4, "#ffffff");
        R(2, -14, 4, 4, "#ffffff");
        R(-4, -13, 2, 2, "#111827");
        R(4, -13, 2, 2, "#111827");
      }
      if (pl.ash < 1.1) {
        for (let i = 0; i < 9; i++) {
          const h = (1.1 - pl.ash) * rand(24, 64);
          R(-18 + i * 4, -8 - h, 5, h, ["#ef4444", "#fb923c", "#fde047"][i % 3]);
        }
      }
    },

    // The rock a god mode player rides on, in the lava.
    drawRock(c, pl) {
      const u = 2 * pl.scale;
      const y = this.playerY(pl);
      [[-9, 18, 0, "#8d7886"], [-11, 22, 2, "#66525f"], [-10, 20, 5, "#463a4a"], [-7, 14, 7, "#241b2a"]].forEach(([dx, w, dy, col]) => {
        c.fillStyle = col;
        c.fillRect(Math.round(pl.x + dx * u), Math.round(y + dy * u), w * u, 3 * u);
      });
    },
  };

  for (const [name, fn] of Object.entries(methods)) Object.defineProperty(Game.prototype, name, { value: fn, writable: true, configurable: true });
})();
