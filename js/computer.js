// The computer opponent (one-player games). It plays the orange side.
// It aims with the same flight physics as the players (Game.flyStep), then misses on
// purpose: it picks a spot some way off its target and throws at that instead.
(function () {
  "use strict";

  const L = window.Lobbers;
  const { W, H, WEAPONS, Game } = L;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const indexOf = (id) => WEAPONS.findIndex((w) => w.id === id);

  // How far off target each level throws, in game pixels (a player is 22 wide).
  // start = first throw, shrink = what's left of the miss after each throw, floor = never
  // better than this, moved = how far off it gets again when the other player has moved.
  const LEVELS = [
    { id: "easy", name: "Easy", start: 210, shrink: 1, floor: 210, moved: 210, lucky: 0.12 },
    { id: "medium", name: "Medium", start: 170, shrink: 0.68, floor: 62, moved: 100, lucky: 0 },
    { id: "hard", name: "Hard", start: 90, shrink: 0.45, floor: 24, moved: 45, lucky: 0 },
  ];

  // Which weapons it likes. Higher = picked more often. Weapons that aren't listed get 1.
  const TASTE = {
    easy: { rock: 5, shrink: 0.5, block: 0.7, swap: 0.4, disco: 0.3 },
    medium: { rock: 2, bouncer: 2, bomb: 2, grenade: 2, roller: 2, shrink: 0.5, block: 0.2, swap: 0.2, arrow: 0 },
    hard: { rock: 0.4, bomb: 4, piano: 4, tornado: 3, firework: 3, cluster: 3, disco: 2, grenade: 2.5, snowball: 2,
      cow: 2, roller: 2, digger: 2, bouncer: 2, triple: 1.5, whoopee: 1.5, arrow: 0, boulder: 0.6, shrink: 0.4, block: 0, swap: 0 },
  };
  const DIGGERS = ["boulder", "bomb", "digger", "rock"]; // best first, when ground is in the way
  const FROM_ABOVE = ["piano", "airdrop", "disco"]; // no use against someone under a roof

  const TRIES = 260; // practice throws it works out in its head per turn
  const TRIES_PER_STEP = 3; // spread out, so phones stay smooth
  const TURN_SPEED = 70; // degrees per second while it aims
  const POWER_SPEED = 60;

  Object.assign(Game.prototype, {
    // True when the person playing may aim, pick weapons and throw.
    canAct() {
      return this.state === "aiming" && !this.players[this.cur].cpu;
    },

    // Works out where a throw would first touch something, without changing anything.
    tryThrow(p, wi, angle, power) {
      const q = this.makeProj({ ...p, angle, power }, WEAPONS[wi], 0, false);
      q.shooter = p;
      q.sim = true;
      for (let step = 0; step < 1800; step++) {
        const vy = q.vy;
        const hit = this.flyStep(q, 1 / 120);
        if (hit) return { ...hit, rising: vy < 0 };
      }
      return { type: "out", x: q.x, y: q.y };
    },

    // Is there ground right above this player?
    underRoof(pl) {
      for (let y = pl.y - 62 * pl.scale; y > 0; y -= 6) if (this.terrain.solidAt(pl.x, y)) return true;
      return false;
    },

    // Everything the plan depends on. If it changes (cheats in the pause menu), think again.
    planKey() {
      return `${this.g}|${this.terrainVersion}|${JSON.stringify(this.cheats)}`;
    },

    startPlan(p) {
      const foe = this.players[1 - p.i];
      const level = LEVELS.find((l) => l.id === p.cpu);
      const mem = p.mind || (p.mind = { miss: level.start, side: Math.random() < 0.5 ? -1 : 1, x: foe.x });
      if (Math.abs(foe.x - mem.x) > 40) mem.miss = Math.max(mem.miss, level.moved);
      mem.x = foe.x;
      // Where to throw: beside the other player by the size of this turn's miss.
      let off = rand(0.45, 1) * mem.miss * mem.side;
      if (Math.random() < level.lucky) off = 0;
      const dir = this.facing(p);
      const gap = Math.abs(foe.x - p.x);
      if (-off * dir > gap * 0.6) off = -off; // never so short that it lands at its own feet
      const x = clamp(foe.x + off, 12, W - 12);
      let y = foe.y - 27 * foe.scale;
      if (Math.abs(off) > 14) y = Math.min(H - 6, this.terrain.surfaceRow(clamp(Math.floor(x / L.CELL), 0, L.GW - 1)) * L.CELL);
      if (this.underRoof(foe)) y = foe.y - 27 * foe.scale; // in a cave: aim at the cave, not the roof
      p.plan = { t: 0, key: this.planKey(), level, off, x, y, tries: 0, best: null, phase: "think" };
    },

    // One practice throw: random at first, then small changes to the best one.
    practise(p, plan) {
      const b = plan.best;
      const close = plan.tries > TRIES * 0.55 && b;
      const wide = plan.tries > TRIES * 0.8 ? 2 : 6;
      const angle = clamp(Math.round(close ? b.angle + rand(-wide, wide) : rand(12, 86)), 0, 120);
      const power = clamp(Math.round(close ? b.power + rand(-wide, wide) : rand(25, 100)), 5, 100);
      plan.tries++;
      const hit = this.tryThrow(p, 0, angle, power);
      let score = Math.hypot(hit.x - plan.x, hit.y - plan.y);
      if (Math.hypot(hit.x - p.x, hit.y - (p.y - 27)) < 95) score += 400; // too close to its own feet
      if (hit.type === "out") score += 60;
      if (!b || score < b.score) plan.best = { angle, power, score, hit };
    },

    usable(p, foe) {
      const list = [];
      WEAPONS.forEach((w, i) => {
        if (w.super || !this.canUse(p, i)) return;
        if (FROM_ABOVE.includes(w.id) && this.underRoof(foe)) return;
        if (w.id === "shrink" && foe.shrunk) return;
        list.push(i);
      });
      return list;
    },

    // The duck and the nuke end the match on the spot, so they stay rare. Easy never uses supers.
    // Medium and hard only reach for the duck when they're losing, and hard would rather
    // blow up the world than lose.
    wantsSuper(p, foe) {
      if (p.cpu === "easy" || this.isGod(foe)) return -1;
      const share = p.life / p.maxLife;
      const duck = indexOf("duck");
      const nuke = indexOf("nuke");
      const losing = foe.life - p.life > p.maxLife * 0.25 && share < 0.5;
      const jail = indexOf("jail");
      if (!foe.jail && this.canUse(p, jail) && Math.random() < (p.cpu === "hard" ? 0.2 : 0.12)) return jail;
      const ginger = indexOf("ginger");
      if (this.canUse(p, ginger) && Math.random() < (p.cpu === "hard" ? 0.25 : 0.15)) return ginger;
      if (losing && this.canUse(p, duck) && Math.random() < (p.cpu === "hard" ? 0.2 : 0.08)) return duck;
      if (p.cpu === "hard" && share <= 0.15 && losing && this.canUse(p, nuke) && Math.random() < 0.2) return nuke;
      return -1;
    },

    // After the practice throws: choose the weapon and the final aim.
    decide(p, plan) {
      const foe = this.players[1 - p.i];
      const blocked = plan.best.score > 70;
      let { angle, power } = plan.best;
      let w = this.wantsSuper(p, foe);
      if (w < 0 && blocked) {
        // Ground in the way: dig. Under a roof, dig up and out at the steepness that gets farthest.
        const digs = DIGGERS.map(indexOf).filter((i) => this.canUse(p, i));
        w = p.cpu === "easy" ? pick(digs) : digs[0];
        if (this.underRoof(p)) {
          let far = -1;
          for (const a of [50, 58, 66, 74]) {
            const hit = this.tryThrow(p, w, a, 100);
            const d = hit.type === "terrain" && hit.rising ? Math.hypot(hit.x - p.x, hit.y - p.y) : 5000;
            if (d > far) {
              far = d;
              angle = a;
              power = 100;
            }
          }
          if (far >= 5000) ({ angle, power } = plan.best); // it's through: throw at the other player again
        }
      } else if (w < 0) {
        const taste = TASTE[p.cpu];
        const list = this.usable(p, foe);
        const weight = (i) => {
          const id = WEAPONS[i].id;
          let k = id in taste ? taste[id] : 1;
          // Hard knocks the ground away when there's lava or water below.
          if (p.cpu === "hard" && id === "boulder" && (this.terrain.waterRow || this.terrain.lavaRow)) k += 4;
          return k;
        };
        let roll = Math.random() * list.reduce((sum, i) => sum + weight(i), 0);
        w = list.find((i) => (roll -= weight(i)) <= 0);
        if (w === undefined) w = 0;
        // Straight shots need their own aim: the flattest angle that gets closest.
        if (WEAPONS[w].gScale === 0) {
          let best = Infinity;
          for (let a = 0; a <= 60; a++) {
            const hit = this.tryThrow(p, w, a, power);
            const d = Math.hypot(hit.x - foe.x, hit.y - (foe.y - 27 * foe.scale));
            if (d < best) {
              best = d;
              angle = a;
            }
          }
          if (best > 60) {
            w = 0; // no clear line
            angle = plan.best.angle;
          } else {
            angle = clamp(angle + Math.round(((plan.off / Math.max(200, Math.abs(foe.x - p.x))) * 180) / Math.PI / 2), 0, 90);
          }
        }
      }
      plan.weapon = w;
      plan.angle = angle;
      plan.power = power;
      p.weapon = w;
      this.sound.select();
      this.hooks.onAnnounce(`${p.name} picked ${WEAPONS[w].name}.`);
    },

    // Runs every physics step of the computer's turn: think, show the weapon, aim, throw.
    updateComputer(dt) {
      const p = this.players[this.cur];
      if (!p.plan || p.plan.key !== this.planKey()) this.startPlan(p);
      const plan = p.plan;
      plan.t += dt;
      if (plan.phase === "think") {
        for (let i = 0; i < TRIES_PER_STEP && plan.tries < TRIES; i++) this.practise(p, plan);
        if (plan.tries >= TRIES && plan.t > 1.1) {
          this.decide(p, plan);
          plan.phase = "show";
          plan.t = 0;
        }
      } else if (plan.phase === "show") {
        if (plan.t > 0.9) plan.phase = "aim";
      } else if (plan.phase === "aim") {
        const before = Math.round(p.angle) * 1000 + Math.round(p.power);
        const da = plan.angle - p.angle;
        const dp = plan.power - p.power;
        p.angle += clamp(da, -TURN_SPEED * dt, TURN_SPEED * dt);
        p.power += clamp(dp, -POWER_SPEED * dt, POWER_SPEED * dt);
        if (Math.round(p.angle) * 1000 + Math.round(p.power) !== before) this.sound.tick();
        if (Math.abs(da) < 0.01 && Math.abs(dp) < 0.01) {
          plan.phase = "hold";
          plan.t = 0;
        }
      } else if (plan.t > 0.45) {
        if (!this.canUse(p, p.weapon)) p.weapon = 0; // never get stuck on an empty weapon
        const { level } = plan;
        p.mind.miss = Math.max(level.floor, p.mind.miss * level.shrink);
        p.mind.side = Math.random() < 0.7 ? -p.mind.side : p.mind.side; // long, then short
        p.plan = null;
        this.fire();
      }
    },

    // Thought bubble over the computer's head: dots while it thinks, then the weapon it picked.
    drawThought(c) {
      const p = this.players[this.cur];
      if (this.state !== "aiming" || !p.cpu || !p.plan) return;
      const x = clamp(p.x, 60, W - 60);
      const top = Math.max(100, this.tagTop(p) - 66);
      c.save();
      c.fillStyle = "#ffffff";
      c.strokeStyle = "rgba(12,18,34,0.85)";
      c.lineWidth = 2;
      this.roundRect(c, x - 27, top, 54, 42, 12);
      c.stroke();
      if (p.plan.phase === "think") {
        c.fillStyle = "#111827";
        for (let i = 0; i < 3; i++) {
          const up = Math.max(0, Math.sin(this.time * 7 - i * 0.9)) * 5;
          c.fillRect(Math.round(x - 15 + i * 12), Math.round(top + 21 - up), 6, 6);
        }
      } else {
        const id = WEAPONS[p.weapon].id;
        this.icons = this.icons || {};
        let img = this.icons[id];
        if (!img) {
          img = this.icons[id] = new Image();
          img.src = L.weaponIcon(id);
        }
        c.imageSmoothingEnabled = false;
        if (img.complete && img.naturalWidth) c.drawImage(img, x - 18, top + 3, 36, 36);
      }
      c.restore();
    },
  });

  L.COMPUTER_LEVELS = LEVELS;
})();
