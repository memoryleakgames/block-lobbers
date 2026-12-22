// Game logic and drawing: turns, aiming, projectiles, weapons, explosions,
// damage, camera and rendering.
(function () {
  "use strict";

  const L = window.Lobbers;
  const { W, H, CELL, GW, GH, LW, LH, THEMES, Terrain, WEAPONS, drawSprite, drawDiscoBall, drawDuck, drawNuke, drawCharacter, getCharacter } = L;

  const GRAVITY = 320; // pixels per second squared
  const MAX_SPEED = 640; // launch speed at 100 power
  const LIFE_OPTIONS = [100, 150, 200, 300]; // health choices on the start screen
  const DEFAULT_LIFE = 150;
  const SUPER_TURNS = 3; // turns a player must take before their super weapons unlock
  const WATER_DAMAGE = 10;
  const STEP = 1 / 120; // fixed physics time step

  // Body sizes at normal scale. Use hw(pl), bodyH(pl) and shoulder(pl), which follow the
  // giant and tiny cheats.
  const HALF_W = 11; // character hitbox half-width
  const BODY_H = 54; // character height
  const SHOULDER = 30; // height of the throwing arm above the feet
  const FLOAT_DEPTH = 18; // how deep the feet hang below the water line in the rubber ring

  const hw = (pl) => HALF_W * pl.scale;
  const bodyH = (pl) => BODY_H * pl.scale;
  const shoulder = (pl) => SHOULDER * pl.scale;

  // Cheats (Cheats menu on the start screen and in the pause menu). They can be mixed and
  // changed in the middle of a match.
  const CHEATS = [
    { id: "god0", name: "God mode: blue", desc: "The blue player can't lose health." },
    { id: "god1", name: "God mode: orange", desc: "The orange player can't lose health." },
    { id: "giant", name: "Giant players", desc: "Twice as big, and easier to hit.", off: "tiny" },
    { id: "tiny", name: "Tiny players", desc: "Half size, and harder to hit.", off: "giant" },
    { id: "moon", name: "Moon gravity", desc: "Everything floats, on any level." },
    { id: "ammo", name: "Endless ammo", desc: "Weapons never run out. Not the supers!" },
    { id: "booms", name: "Big booms", desc: "Explosions are twice as big." },
    { id: "bounce", name: "Everything bounces", desc: "Shots bounce once before they go off." },
    { id: "supers", name: "Supers right away", desc: "Super weapons are ready from the first turn." },
  ];

  const MIN_ZOOM = 0.4; // how far the camera may zoom out to follow a high shot
  const TOP_MARGIN = 90; // keep shots below the top HUD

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
    // On-screen buttons (touch screens) and controllers use the same hold-to-repeat as keys.
    Touch_angleUp: "angleUp",
    Touch_angleDown: "angleDown",
    Touch_powerUp: "powerUp",
    Touch_powerDown: "powerDown",
    Pad_angleUp: "angleUp",
    Pad_angleDown: "angleDown",
    Pad_powerUp: "powerUp",
    Pad_powerDown: "powerDown",
  };

  const PATH_COLORS = ["rgba(191,219,254,0.8)", "rgba(254,215,170,0.85)"];
  const TEAM_COLORS = ["#3b82f6", "#f97316"];
  const RAINBOW = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#38bdf8", "#a78bfa", "#f472b6"];

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FLOOR_ROWS = 4; // rows of ground the super weapons leave behind
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

  class Game {
    constructor(canvas, overlay, sound, hooks) {
      this.canvas = canvas;
      canvas.width = W;
      canvas.height = H;
      this.ctx = canvas.getContext("2d");
      this.overlay = overlay;
      this.octx = overlay.getContext("2d");
      this.sound = sound;
      this.hooks = hooks;

      // The scenery is drawn at half size and shown at 2x, like the characters.
      this.terrainCanvas = this.makeLayer(LW, LH);
      this.edgeCanvas = this.makeLayer(LW, LH); // a darker copy, mirrored past the map edges

      this.state = "title"; // title | aiming | flying | resolving | over
      this.players = [];
      this.cur = 0;
      this.projs = []; // everything in flight
      this.specials = []; // air-drop plane, disco ball
      this.beams = []; // disco laser beams (drawn briefly)
      this.particles = [];
      this.texts = [];
      this.bubbles = []; // speech bubbles: { pl, text, t, life }
      this.cookies = []; // gingerbread men on the loose (see tricks.js)
      this.flashes = [];
      this.shake = 0;
      this.time = 0;
      this.cam = { z: 1 };
      this.keys = new Map(); // held aim key (event.code) -> seconds held
      this.fine = false; // Shift held for fine adjustment
      this.padFine = false; // controller trigger held for fine adjustment
      this.paused = false; // pause menu open: nothing moves
      this.shakeOn = true; // Settings: screen shake
      this.cheats = {}; // cheat id -> true while it is on
      this.assist = 0; // aim assist level 0-3 (how much of the flight path to show)
      this.terrainVersion = 0;

      this.throwPower = 1; // 0.5 while the thrower is shrunk
      this.setupMap("hills");
      this.terrain.decorate([]);

      this.lastFrame = performance.now();
      this.acc = 0;
      this.frame = this.frame.bind(this);
      requestAnimationFrame(this.frame);
    }

    // Marks part of the terrain (a crater at px, py with radius r) to be redrawn.
    markDirty(px, py, r) {
      if (this.dirty === "all") return;
      const m = r + 12; // scorch marks reach a little past the crater
      const a = {
        x0: Math.floor((px - m) / CELL) - 1, y0: Math.floor((py - m) / CELL) - 1,
        x1: Math.ceil((px + m) / CELL) + 1, y1: Math.ceil((py + m) / CELL) + 1,
      };
      const d = this.dirty;
      this.dirty = d
        ? { x0: Math.min(d.x0, a.x0), y0: Math.min(d.y0, a.y0), x1: Math.max(d.x1, a.x1), y1: Math.max(d.y1, a.y1) }
        : a;
    }

    // Call after blocks were removed around (px, py): redraws there, lets things that lost
    // their ground go, and sends dug-up treasures flying.
    changed(px, py, r) {
      this.markDirty(px, py, r);
      this.terrainVersion += 1;
      this.wobbleGround();
      for (const j of this.terrain.settle()) {
        this.particles.push({
          kind: "junk", canvas: j.canvas, x: j.x, y: j.y, vx: rand(-90, 90), vy: rand(-300, -200),
          rot: 0, vr: rand(-7, 7), size: 1, t: 0, life: rand(1.8, 2.4),
        });
      }
    }

    makeLayer(w, h) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    }

    // ---------- Setup ----------

    setupMap(id) {
      this.terrain = new Terrain(id);
      this.theme = THEMES[id];
      this.setGravity();
      this.dirty = "all";
      this.terrainVersion += 1;
      this.renderBackground();
      this.makeClouds();
      this.cam.z = 1;
    }

    setGravity() {
      const level = this.theme.gravity || 1; // the moon has low gravity
      this.g = GRAVITY * (this.cheats.moon ? Math.min(level, 0.5) : level);
    }

    // ---------- Cheats ----------

    // Turns a cheat on or off, also in the middle of a match.
    setCheat(id, on) {
      const def = CHEATS.find((ch) => ch.id === id);
      this.cheats[id] = on;
      if (on && def.off) this.cheats[def.off] = false; // giant and tiny switch each other off
      this.setGravity();
      for (const pl of this.players) {
        const old = pl.scale;
        this.rescale(pl);
        if (pl.scale !== old && this.state === "aiming") this.keepAir(pl);
      }
      // A weapon the player was holding may have just become unavailable.
      for (const pl of this.players) if (!this.canUse(pl, pl.weapon)) pl.weapon = 0;
    }

    playerScale() {
      return this.cheats.giant ? 2 : this.cheats.tiny ? 0.5 : 1;
    }

    // Applies the size cheats and the shrink ray.
    rescale(pl) {
      pl.scale = Math.max(0.3, this.playerScale() * (pl.shrunk ? 0.5 : 1));
      if (pl.floating) pl.y = this.floatY(pl);
      this.makeRoom(pl);
    }

    // Where a floating player's feet are: below the water line, or up on a rock in the lava.
    floatY(pl) {
      const t = this.terrain;
      return t.waterY ? t.waterY + FLOAT_DEPTH * pl.scale : t.lavaY - 4 * pl.scale;
    }

    isGod(pl) {
      return !!this.cheats[`god${pl.i}`];
    }

    // Giants need more space than the levels leave: clear the ground they would be stuck in.
    makeRoom(pl) {
      if (pl.scale <= 1) return;
      const w = 15 * pl.scale;
      const h = 72 * pl.scale;
      if (!this.terrain.clearBox(pl.x - w, pl.y - h, pl.x + w, pl.y)) return;
      this.changed(pl.x, pl.y - h / 2, h / 2 + w);
    }

    // ---------- Ammo and super weapon locks ----------

    ammoLeft(pl, i) {
      const endless = this.cheats.ammo && !WEAPONS[i].super;
      return endless ? Infinity : pl.ammo[i];
    }

    // Turns this player still has to take before a super weapon unlocks (0 = unlocked).
    turnsToUnlock(pl, i) {
      if (!WEAPONS[i].super || this.cheats.supers) return 0;
      return Math.max(0, SUPER_TURNS - pl.turns);
    }

    canUse(pl, i) {
      return this.ammoLeft(pl, i) > 0 && this.turnsToUnlock(pl, i) === 0;
    }

    // computer: null for two people, or "easy", "medium" or "hard" to have it play orange.
    newGame(names, choice, chars, life = DEFAULT_LIFE, computer = null) {
      const ids = Object.keys(THEMES);
      const id = choice in THEMES ? choice : ids[Math.floor(Math.random() * ids.length)];
      this.setupMap(id);
      this.players = [0, 1].map((i) => ({
        i,
        name: names[i],
        char: chars[i],
        cpu: i === 1 ? computer : null, // see computer.js
        x: 0,
        y: 0,
        life,
        maxLife: life,
        scale: this.playerScale(),
        floating: false, // in the water, in a rubber ring (or on a rock in the lava)
        shrunk: 0, // own turns left at half size
        jail: 0, // 2 = will miss a turn, 1 = missed it and still locked up (see tricks.js)
        ash: 0, // seconds since the lava got them
        vx: 0,
        godT: 0,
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
      this.cookies = [];
      this.smacked = false;
      this.lavaMoved = false;
      this.placePlayers();
      this.placeLava();
      this.terrain.decorate(this.players);
      this.wobble = 0;
      this.ghostFull = 0;
      this.throwPower = 1;
      this.projs = [];
      this.specials = [];
      this.beams = [];
      this.particles = [];
      this.texts = [];
      this.bubbles = [];
      this.flashes = [];
      this.winner = null;
      this.result = null;
      this.ending = null; // { title, detail } when a super weapon ended the round
      this.whiteout = 0;
      this.keys.clear();
      this.cur = Math.random() < 0.5 ? 0 : 1;
      this.startTurn();
    }

    placePlayers() {
      const t = this.terrain;
      if (t.spawns) {
        // Levels like caves and castles have fixed starting spots.
        for (const p of this.players) {
          const sp = t.spawns[p.i];
          p.x = sp.cx * CELL + CELL / 2;
          p.y = sp.row * CELL;
          this.makeRoom(p);
        }
        return;
      }
      for (const p of this.players) {
        let cx = 0;
        for (let tries = 0; tries < 300; tries++) {
          const frac = p.i === 0 ? rand(0.07, 0.33) : rand(0.67, 0.93);
          cx = Math.floor(frac * GW);
          const row = t.surfaceRow(cx);
          if (t.waterRow && row >= t.waterRow - 3) continue; // not in the water
          if (row < 22) continue; // leave room above the head
          break;
        }
        const row = t.surfaceRow(cx);
        t.flattenAround(cx, row);
        p.x = cx * CELL + CELL / 2;
        p.y = row * CELL;
        this.makeRoom(p);
      }
      this.dirty = "all";
      this.terrainVersion += 1;
    }

    // again: the other player's turn was skipped, because they're in jail.
    startTurn(again = false) {
      const p = this.players[this.cur];
      if (p.jail) {
        this.openJail(p);
        this.say(p, "free", 0.3, 2.4);
      }
      this.state = "aiming";
      this.players.forEach((pl) => this.keepAir(pl));
      if (!this.canUse(p, p.weapon)) p.weapon = 0;
      const unlocked = p.turns === SUPER_TURNS && !this.cheats.supers;
      this.hooks.onBanner(`${p.name}'s turn`, again ? `${this.players[1 - this.cur].name} is in jail. Go again!` : unlocked ? "Super weapons unlocked!" : `Turn ${p.turns + 1}`, this.cur);
      this.hooks.onAnnounce(`${p.name}'s turn.${unlocked ? " Super weapons unlocked!" : ""}`);
      this.sound.turn();
    }

    // ---------- Input ----------

    // Returns true if the key was used (so the page shouldn't scroll, etc.).
    keyDown(e) {
      if (e.key === "Shift") this.fine = true;
      if (this.state === "title" || this.state === "over") return false;
      const k = e.key;
      const action = ACTIONS[e.code];
      const weaponKey = k === "PageUp" || k === "PageDown" || k === "Tab";
      if (!action && k !== " " && !weaponKey) return false;
      if (!this.canAct()) return true;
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
      this.cycleWeapon(k === "PageUp" || (k === "Tab" && e.shiftKey) ? -1 : 1);
      return true;
    }

    keyUp(e) {
      if (e.key === "Shift") this.fine = false;
      this.keys.delete(e.code);
    }

    // Touch screens: an on-screen aim button pressed (on = true) or let go.
    // Controllers use the same with source "Pad".
    holdButton(action, on, source = "Touch") {
      const code = `${source}_${action}`;
      if (!on) {
        this.keys.delete(code);
      } else if (this.canAct() && !this.keys.has(code)) {
        this.keys.set(code, 0);
        this.adjustAim(action, 1);
      }
    }

    // Touch screens (and mouse): drag to aim like a slingshot. (dx, dy) is the pull,
    // from where the finger is now back to where it started, in game pixels:
    // its direction sets the angle and its length sets the power.
    aimByDrag(dx, dy) {
      if (!this.canAct()) return;
      const len = Math.hypot(dx, dy);
      if (len < 12) return; // a tiny wiggle is not an aim
      const p = this.players[this.cur];
      let sa = (Math.atan2(-dy, dx) * 180) / Math.PI; // 0 = right, 90 = up
      if (sa < 0) sa = sa < -90 ? 180 : 0; // pulling to aim downward: use flat
      const before = Math.round(p.angle) * 1000 + Math.round(p.power);
      p.angle = clamp(this.facing(p) > 0 ? sa : 180 - sa, 0, 180);
      p.power = clamp(len / 2.6, 5, 100);
      if (Math.round(p.angle) * 1000 + Math.round(p.power) !== before) this.sound.tick();
    }

    // Fire button: only while aiming.
    tryFire() {
      if (this.canAct()) this.fire();
    }

    releaseKeys() {
      this.keys.clear();
      this.fine = false;
      this.padFine = false;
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

    // Next weapon that is ready to use (dir = 1) or previous one (dir = -1).
    cycleWeapon(dir) {
      const p = this.players[this.cur];
      const n = WEAPONS.length;
      for (let k = 1; k <= n; k++) {
        const w = (p.weapon + dir * k + n * 2) % n;
        if (this.canUse(p, w)) {
          this.selectWeapon(w);
          return;
        }
      }
    }

    // Public: also called by the clickable weapon menu.
    selectWeapon(w) {
      if (!this.canAct()) return;
      const p = this.players[this.cur];
      if (!this.canUse(p, w)) {
        this.sound.empty();
        const wait = this.turnsToUnlock(p, w);
        this.hooks.onAnnounce(
          wait ? `${WEAPONS[w].name} unlocks in ${wait} ${wait === 1 ? "turn" : "turns"}.` : `No ${WEAPONS[w].name} left.`
        );
        return;
      }
      if (p.weapon !== w) {
        p.weapon = w;
        this.sound.select();
        this.hooks.onAnnounce(`${WEAPONS[w].name} selected.`);
      }
    }

    // ---------- Firing ----------

    // Which way the other player is: 1 = right, -1 = left. (Swap and tornadoes change it.)
    facing(pl) {
      const foe = this.players[1 - pl.i];
      if (!foe || foe.x === pl.x || pl.blown || foe.blown) return pl.i === 0 ? 1 : -1;
      return foe.x > pl.x ? 1 : -1;
    }

    // Direction in screen terms: 0 = right, 90 = up, 180 = left.
    screenAngle(pl) {
      return this.facing(pl) > 0 ? Math.round(pl.angle) : 180 - Math.round(pl.angle);
    }

    // A new projectile leaving player p's hand. Has no side effects, so the aim
    // preview can use it too. offset = extra degrees (for the triple shot spread).
    makeProj(p, w, offset, main) {
      const a = ((this.screenAngle(p) + offset) * Math.PI) / 180;
      const speed = w.fixedSpeed || (Math.round(p.power) / 100) * MAX_SPEED;
      const foe = this.players[1 - p.i];
      return {
        x: p.x + Math.cos(a) * 20 * p.scale,
        y: p.y - shoulder(p) - Math.sin(a) * 20 * p.scale,
        vx: Math.cos(a) * speed,
        vy: -Math.sin(a) * speed,
        w,
        kind: w.kind,
        blast: w.blast,
        sprite: w.sprite || w.id,
        shooter: p,
        leftShooter: false,
        gScale: w.gScale === undefined ? 1 : w.gScale,
        bounces: this.bouncesFor(w.kind, w.bounces),
        target: foe ? { x: foe.x, y: foe.y - bodyH(foe) / 2 } : null,
        age: 0,
        steps: 0,
        trail: [],
        main,
        path: main ? [[p.x, p.y - shoulder(p)]] : null,
      };
    }

    // How often a shot bounces off the ground before it goes off. (Grenades always bounce.)
    bouncesFor(kind, own = 0) {
      if (kind === "grenade") return own;
      return own + (this.cheats.bounce ? 1 : 0) + (this.theme.extraBounce ? 1 : 0);
    }

    fire() {
      const p = this.players[this.cur];
      const w = WEAPONS[p.weapon];
      if (!this.canUse(p, p.weapon)) {
        this.sound.empty();
        return;
      }
      if (this.ammoLeft(p, p.weapon) !== Infinity) p.ammo[p.weapon] -= 1;
      this.hitThisTurn = new Set(); // who got hurt by this shot (for reactions)
      this.turnSuper = w.kind === "duck" || w.kind === "nuke"; // no chatter during the big ones
      this.throwPower = p.shrunk ? 0.5 : 1;
      this.noTaunt = false;
      this.projs = [];
      this.specials = [];
      if (w.kind === "ginger") {
        this.bakeCookie(p);
      } else if (w.kind === "jail") {
        const foe = this.players[1 - p.i];
        this.specials.push({ type: "jail", foe, t: 0, y: Math.min(-20, foe.y - 500), vy: 200 });
        this.noTaunt = true;
        this.sound.drop();
      } else if (w.super) {
        const foe = this.players[1 - p.i];
        const x = w.kind === "duck" ? clamp(foe.x, 120, W - 120) : W / 2;
        const sp = { type: w.kind, shooter: p, foe, w, phase: "in", t: 0, x, y: -260, vy: 120, dir: foe.x > p.x ? 1 : -1 };
        if (w.kind === "nuke") {
          // Starts with a missile launch far away in the background.
          sp.phase = "launch";
          sp.mx = Math.random() < 0.5 ? W * 0.12 : W * 0.88;
          sp.trail = [];
          this.sound.launch();
        } else {
          this.sound.drop();
        }
        this.specials.push(sp);
      } else if (w.kind === "disco") {
        this.specials.push({ type: "disco", shooter: p, w, phase: "down", t: 0, x: W / 2, y: -60, spin: 0, fired: 0, next: 0 });
        this.sound.disco();
      } else if (w.kind === "swap") {
        this.specials.push({ type: "swap", t: 0 });
        this.noTaunt = true;
        this.sound.shrink();
      } else if (w.kind === "triple") {
        for (const off of [-5, 0, 5]) this.projs.push(this.makeProj(p, w, off, off === 0));
        this.sound.fire();
      } else {
        this.projs.push(this.makeProj(p, w, 0, true));
        if (w.kind === "shrink") this.sound.zap();
        else this.sound.fire();
        if (w.kind === "firework") this.sound.whistle();
        if (w.kind === "cow") this.sound.moo();
      }
      this.state = "flying";
      this.keys.clear();
    }

    // A projectile made in mid-air (bomblets, rain drops, dropped bombs).
    spawnChild(x, y, vx, vy, sprite, blast) {
      this.projs.push({
        x, y, vx, vy,
        w: null,
        kind: "impact",
        blast,
        sprite,
        shooter: null,
        leftShooter: true,
        gScale: 1,
        bounces: this.bouncesFor("impact"),
        age: 0,
        steps: 0,
        trail: [],
        main: false,
        path: null,
      });
    }

    // Changes velocity for one step: gravity, plus steering for the firework.
    advance(q, dt) {
      if (q.kind === "firework") {
        if (!q.pastApex && q.vy >= 0) q.pastApex = true;
        if (q.pastApex && q.target) {
          const cur = Math.atan2(q.vy, q.vx);
          const want = Math.atan2(q.target.y - q.y, q.target.x - q.x);
          let d = want - cur;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const a = cur + clamp(d, -2.2 * dt, 2.2 * dt);
          const sp = Math.max(280, Math.hypot(q.vx, q.vy));
          q.vx = Math.cos(a) * sp;
          q.vy = Math.sin(a) * sp;
          return;
        }
      }
      q.vy += this.g * q.gScale * dt;
    }

    // Moves a projectile through one physics step in small sub-steps.
    // Returns null if nothing was hit, or { type, x, y, pl } for what it hit.
    // Used by real shots and by the aim preview, so the two always agree.
    flyStep(q, dt) {
      const t = this.terrain;
      this.advance(q, dt);
      const n = Math.max(1, Math.ceil((Math.hypot(q.vx, q.vy) * dt) / 2));
      for (let s = 0; s < n; s++) {
        const nx = q.x + (q.vx * dt) / n;
        const ny = q.y + (q.vy * dt) / n;
        if (nx < -60 || nx > W + 60 || ny > H + 60 || ny < -3000) return { type: "out", x: nx, y: ny };
        if (t.wetAt(nx, ny)) return { type: "water", x: nx, y: t.wetY };
        const block = q.sim ? null : this.hazardAt(q, nx, ny);
        if (block) return block;
        for (const pl of this.players) {
          if (pl === q.shooter && !q.leftShooter) continue;
          if (this.hitsPlayer(pl, nx, ny)) return { type: "player", x: nx, y: ny, pl };
        }
        if (t.solidAt(nx, ny)) return { type: "terrain", x: nx, y: ny };
        q.x = nx;
        q.y = ny;
        if (q.shooter && !q.leftShooter && Math.hypot(q.x - q.shooter.x, q.y - (q.shooter.y - 28 * q.shooter.scale)) > 40 * q.shooter.scale) {
          q.leftShooter = true;
        }
      }
      return null;
    }

    // Simulates the current player's shot up to where it first touches something.
    // Cached until the aim, weapon, players or terrain change.
    predictPath(p) {
      const w = WEAPONS[p.weapon];
      const spots = this.players.map((pl) => `${Math.round(pl.x)},${Math.round(pl.y)},${pl.scale}`).join("|");
      const key = `${p.i}|${w.id}|${Math.round(p.angle)}|${Math.round(p.power)}|${this.terrainVersion}|${this.g}|${spots}`;
      if (this.prediction && this.prediction.key === key) return this.prediction;
      const q = this.makeProj(p, w, 0, false);
      q.sim = true;
      const pts = [[q.x, q.y]];
      for (let step = 0; step < 15 / STEP; step++) {
        const hit = this.flyStep(q, STEP);
        if (hit) {
          pts.push([hit.x, hit.y]);
          break;
        }
        pts.push([q.x, q.y]);
      }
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

      if (this.paused) {
        this.render();
        if (this.hooks.onFrame) this.hooks.onFrame(this);
        requestAnimationFrame(this.frame);
        return;
      }

      if (this.state === "aiming") {
        for (const [code, held] of this.keys) {
          const t = held + dt;
          this.keys.set(code, t);
          if (t > 0.22) {
            const action = ACTIONS[code];
            const isAngle = action.startsWith("angle");
            const fine = this.fine || this.padFine;
            const rate = isAngle ? (fine ? 10 : 45) : fine ? 8 : 40;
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
      if (this.state === "aiming" && this.players[this.cur].cpu) this.updateComputer(dt);
      if (this.state === "flying") {
        for (const p of [...this.projs]) if (!p.dead) this.updateProj(p, dt);
        this.projs = this.projs.filter((p) => !p.dead);
        for (const s of [...this.specials]) this.updateSpecial(s, dt);
        this.specials = this.specials.filter((s) => !s.done);
        if (!this.projs.length && !this.specials.length) this.beginResolve(1.1);
      }
      this.updateLava(dt);
      this.updatePlayers(dt);
      this.updateCookies(dt);
      this.updateEffects(dt);
      this.updateCamera(dt);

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

    // ---------- Projectiles ----------

    updateProj(p, dt) {
      p.age += dt;
      if (p.rolling) return p.kind === "snowball" ? this.updateSnowball(p, dt) : this.updateRoller(p, dt);
      if (p.digging) return this.updateDigger(p, dt);

      if (p.kind === "grenade") {
        const left = Math.ceil(p.w.fuse - p.age);
        if (left !== p.lastTick) {
          p.lastTick = left;
          this.sound.tickTock();
        }
        if (p.age >= p.w.fuse) return this.detonate(p, p.x, p.y, null);
        if (p.resting) {
          if (this.terrain.solidAt(p.x, p.y + 5)) return;
          p.resting = false;
        }
      }

      if (p.kind === "rain" && p.age > 0.15 && p.vy >= 0) return this.splitRain(p);

      const hit = this.flyStep(p, dt);
      p.steps += 1;
      if (p.main && p.steps % 2 === 0) p.path.push([p.x, p.y]);
      p.trail.push([p.x, p.y]);
      if (p.trail.length > 14) p.trail.shift();
      if (p.kind === "firework" && Math.random() < 0.6) {
        this.particles.push({
          kind: "spark", x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40), size: 2,
          color: RAINBOW[Math.floor(Math.random() * RAINBOW.length)], t: 0, life: rand(0.3, 0.6),
        });
      }
      if (!hit) {
        if (p.age > 15) this.removeProj(p, "miss");
        return;
      }
      this.onHit(p, hit);
    }

    onHit(p, hit) {
      if (hit.type === "out") return this.removeProj(p, "miss");
      if (hit.type === "ghost" || hit.type === "train") return this.hitHazard(p, hit);
      if (hit.type === "terrain" && p.bounces > 0) {
        p.bounces -= 1;
        return this.bounce(p, hit, 0.62);
      }
      if (p.kind === "airdrop") return this.callAirStrike(p, hit.x, hit.y);
      if (this.land(p, hit)) return;
      if (hit.type === "water") return this.removeProj(p, "splash", hit.x, hit.y);
      if (hit.type === "player") return this.detonate(p, hit.x, hit.y, hit.pl);

      // Hit the ground.
      if (p.kind === "grenade") {
        this.bounce(p, hit, 0.5);
        if (Math.hypot(p.vx, p.vy) < 45) {
          p.vx = 0;
          p.vy = 0;
          p.resting = true;
        }
        return;
      }
      if (p.kind === "roller") {
        p.rolling = true;
        p.rollDir = Math.sign(p.vx) || (p.shooter ? this.facing(p.shooter) : 1);
        p.rollT = 0;
        p.vy = 0;
        p.spin = 0;
        this.sound.bounce();
        return;
      }
      if (p.kind === "digger") {
        const s = Math.hypot(p.vx, p.vy) || 1;
        p.digging = true;
        p.dx = p.vx / s;
        p.dy = p.vy / s;
        p.digDist = 0;
        return;
      }
      if (this.theme.sink) {
        // Jello: sinks in first, so the crater is deep.
        const s = Math.hypot(p.vx, p.vy) || 1;
        Object.assign(p, { digging: true, sink: this.theme.sink, dx: p.vx / s, dy: p.vy / s, digDist: 0, x: hit.x, y: hit.y });
        this.wobbleGround();
        this.sound.splat();
        return;
      }
      this.detonate(p, hit.x, hit.y, null);
    }

    bounce(p, hit, damp) {
      const n = this.terrain.normalAt(hit.x, hit.y);
      const dot = p.vx * n.x + p.vy * n.y;
      if (dot < 0) {
        p.vx -= 2 * dot * n.x;
        p.vy -= 2 * dot * n.y;
      }
      p.vx *= damp;
      p.vy *= damp;
      if (Math.hypot(p.vx, p.vy) > 60) {
        this.sound.bounce();
        this.dust(hit.x, hit.y, 5);
      }
    }

    // Rolls along the surface. While rolling, p.y is the bottom of the ball.
    updateRoller(p, dt) {
      const t = this.terrain;
      p.rollT += dt;
      p.spin += p.rollDir * dt * 1.6;
      if (p.rollT > 3) return this.detonate(p, p.x, p.y - 5, null);
      if (!t.solidAt(p.x, p.y + 1)) {
        p.vy += this.g * dt;
        let dy = p.vy * dt;
        while (dy > 0) {
          if (t.solidAt(p.x, p.y + 1)) {
            p.vy = 0;
            break;
          }
          p.y += Math.min(1, dy);
          dy -= 1;
        }
      } else {
        p.vy = 0;
      }
      const nx = p.x + p.rollDir * 140 * dt;
      if (t.solidAt(nx, p.y - 1)) {
        let up = 0;
        while (up <= 10 && t.solidAt(nx, p.y - 1 - up)) up++;
        if (up > 10) return this.detonate(p, p.x, p.y - 5, null); // hit a wall
        p.y -= up;
      }
      p.x = nx;
      if (p.x < -20 || p.x > W + 20 || p.y > H + 20) return this.removeProj(p, "miss");
      if (t.wetY && p.y >= t.wetY) return this.removeProj(p, "splash", p.x, t.wetY);
      for (const pl of this.players) {
        if (pl === p.shooter && p.rollT < 0.4) continue;
        if (this.hitsPlayer(pl, p.x, p.y - 5)) return this.detonate(p, p.x, p.y - 5, pl);
      }
      if (p.main && Math.random() < 0.3) p.path.push([p.x, p.y - 5]);
    }

    // Drills through the ground in a straight line, then explodes. Also used for shots that
    // sink into jello (p.sink = how deep), which don't leave a tunnel.
    updateDigger(p, dt) {
      const t = this.terrain;
      const dist = (p.sink ? 120 : 200) * dt;
      const n = Math.ceil(dist / 2);
      for (let i = 0; i < n; i++) {
        p.x += (p.dx * dist) / n;
        p.y += (p.dy * dist) / n;
        p.digDist += dist / n;
        for (const pl of this.players) {
          if (this.hitsPlayer(pl, p.x, p.y)) return this.detonate(p, p.x, p.y, pl);
        }
        if (p.x < 0 || p.x > W || p.y >= H - CELL * 2 || p.digDist >= (p.sink || 80)) {
          return this.detonate(p, p.x, p.y, null);
        }
      }
      if (p.sink) return;
      const removed = t.carve(p.x, p.y, 7);
      if (removed.length) {
        this.changed(p.x, p.y, 7);
        this.sound.dig();
        const b = removed[0];
        this.particles.push({
          kind: "debris", x: b.x, y: b.y, vx: rand(-60, 60), vy: rand(-140, -60),
          size: 3, color: t.colorOf(b), t: 0, life: rand(0.5, 0.9),
        });
      }
      if (p.main && Math.random() < 0.5) p.path.push([p.x, p.y]);
    }

    splitRain(p) {
      this.finishProj(p, p.x, p.y);
      for (const dvx of [-90, -45, 0, 45, 90]) {
        this.spawnChild(p.x, p.y, p.vx + dvx, p.vy, "drop", p.blast);
      }
      this.sound.pop();
    }

    callAirStrike(p, x, y) {
      this.finishProj(p, x, y);
      for (let n = 0; n < 14; n++) {
        this.particles.push({
          kind: "smoke", x: x + rand(-4, 4), y: y - 4, vx: rand(-10, 10), vy: rand(-90, -40),
          size: rand(5, 9), color: "#ef4444", t: 0, life: rand(1, 1.8),
        });
      }
      const tx = clamp(x, 40, W - 40);
      this.specials.push({ type: "plane", x: -110, y: 120, dir: 1, blast: p.blast, drops: [tx - 55, tx, tx + 55], dropped: 0, t: 0 });
      this.sound.plane();
    }

    // Ends a projectile and, for the player's main shot, keeps its path to draw next turn.
    finishProj(p, x, y) {
      p.dead = true;
      if (p.main && p.path) {
        p.path.push([x, y]);
        p.shooter.lastPath = p.path;
      }
    }

    removeProj(p, why, x = p.x, y = p.y) {
      this.finishProj(p, x, y);
      if (why === "splash" && this.terrain.lavaY) {
        this.sound.sizzle();
        this.puff(x, y - 6, 8, "#4b4453", 6);
        this.sparkle(x, y - 4, 12, ["#fde047", "#fb923c", "#ef4444"]);
        if (p.main) this.texts.push({ x, y: y - 20, text: "Sizzle!", color: "#fdba74", t: 0 });
      } else if (why === "splash") {
        this.sound.splash();
        for (let n = 0; n < 20; n++) {
          this.particles.push({
            kind: "splash", x: x + rand(-6, 6), y, vx: rand(-70, 70), vy: rand(-220, -90),
            size: Math.random() < 0.5 ? 3 : 4, t: 0, life: rand(0.6, 1.1),
          });
        }
        if (p.main) this.texts.push({ x, y: y - 20, text: "Splash!", color: "#e0f2fe", t: 0 });
      } else if (p.main) {
        this.texts.push({ x: clamp(x, 40, W - 40), y: clamp(y, 100, H - 60), text: "Missed!", color: "#e2e8f0", t: 0 });
      }
    }

    detonate(p, x, y, direct) {
      this.finishProj(p, x, y);
      this.explode(x, y, p.blast, direct);
      if (p.kind === "cluster") {
        for (let n = 0; n < 4; n++) {
          this.spawnChild(p.x, p.y - 4, rand(-150, 150), rand(-290, -170), "bomblet", p.w.sub);
        }
        this.sound.pop();
      }
      if (p.kind === "firework") this.sound.crackle();
    }

    hitsPlayer(pl, x, y) {
      return x >= pl.x - hw(pl) && x <= pl.x + hw(pl) && y >= pl.y - bodyH(pl) && y <= pl.y;
    }

    // Distance from a point to the nearest edge of a character (0 if inside).
    distToPlayer(pl, x, y) {
      const dx = Math.max(pl.x - hw(pl) - x, 0, x - (pl.x + hw(pl)));
      const dy = Math.max(pl.y - bodyH(pl) - y, 0, y - pl.y);
      return Math.hypot(dx, dy);
    }

    explode(x, y, blast, direct) {
      // Big booms cheat: twice the reach and crater, same damage.
      const b = this.cheats.booms ? { ...blast, crater: blast.crater * 2, radius: blast.radius * 2 } : blast;
      const removed = this.terrain.carve(x, y, b.crater);
      if (b.crater && this.terrain.knock(x, y, b.crater)) this.puff(x, y - 10, 8, "#d6c7ae", b.crater * 0.6);
      this.changed(x, y, b.crater);
      this.tossCookies(x, y, b.radius);

      // Flying block debris.
      const count = Math.min(removed.length, 30 + b.size * 25);
      for (let n = 0; n < count; n++) {
        const blk = removed[Math.floor(Math.random() * removed.length)];
        const ang = Math.atan2(blk.y - y, blk.x - x) + rand(-0.4, 0.4);
        const sp = rand(80, 220) * (0.7 + b.size * 0.2);
        this.particles.push({
          kind: "debris", x: blk.x, y: blk.y,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - rand(60, 160),
          size: Math.random() < 0.5 ? 4 : 3, color: this.terrain.colorOf(blk), t: 0, life: rand(0.9, 1.6),
        });
      }
      for (let n = 0; n < 6 + b.size * 4; n++) {
        this.particles.push({
          kind: "smoke", x: x + rand(-b.crater, b.crater) * 0.5, y: y + rand(-b.crater, b.crater) * 0.5,
          vx: rand(-20, 20), vy: rand(-50, -15), size: rand(6, 12), t: 0, life: rand(0.8, 1.5),
          color: b.look === "fart" ? "#84cc16" : b.look === "snow" ? "#ffffff" : undefined,
        });
      }
      const sparks = b.colorful ? 60 : 10 + b.size * 6;
      for (let n = 0; n < sparks; n++) {
        const ang = rand(0, Math.PI * 2);
        const sp = b.colorful ? rand(120, 380) : rand(120, 300);
        this.particles.push({
          kind: "spark", x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, size: b.colorful ? 3 : 2,
          color: b.colorful ? RAINBOW[n % RAINBOW.length] : null, t: 0, life: b.colorful ? rand(0.5, 0.9) : rand(0.2, 0.45),
        });
      }
      if (b.look !== "snow") this.flashes.push({ x, y, r: b.radius, t: 0, dur: 0.4, green: b.look === "fart" });
      this.shake = Math.max(this.shake, 3 + b.size * 3);
      if (b.look !== "fart") this.sound.explode(b.size);
      if (b.look === "piano") {
        this.sound.pianoCrash();
        for (let n = 0; n < 22; n++) {
          this.particles.push({
            kind: "debris", x: x + rand(-20, 20), y: y - rand(0, 24), vx: rand(-190, 190), vy: rand(-330, -120),
            size: rand(4, 7), color: n % 3 ? [250, 246, 234] : [30, 26, 38], t: 0, life: rand(1, 1.7),
          });
        }
      }

      // Damage: full at the center (or on a direct hit), less the farther away.
      for (const pl of this.players) {
        const d = pl === direct ? 0 : this.distToPlayer(pl, x, y);
        if (d < b.radius) {
          const dmg = Math.round(b.damage * this.throwPower * (1 - d / b.radius));
          if (dmg > 0) this.damage(pl, dmg, pl === direct ? "Direct hit!" : "");
        }
      }
    }

    // Shows a speech bubble over a player: a random line of that character for this
    // kind of moment (hurt, taunt, fall, self, win, lose), after an optional delay.
    say(pl, kind, delay = 0, life = 2) {
      // Reactions to the cow and the jail are too good to be talked over by an "Ouch!".
      const now = this.bubbles.find((b) => b.pl === pl);
      if (now && now.keep && now.t < 1.6 && kind !== "win" && kind !== "lose" && kind !== "free") return;
      this.sayText(pl, L.characterLine(pl.char, kind), delay, life, kind === "fart" || kind === "jail");
    }

    sayText(pl, text, delay = 0, life = 2, keep = false) {
      if (!pl || pl.blown || pl.squash) return;
      this.bubbles = this.bubbles.filter((b) => b.pl !== pl);
      this.bubbles.push({ pl, text, t: -delay, life, keep });
    }

    damage(pl, dmg, label) {
      if (this.isGod(pl)) return this.shrugOff(pl);
      pl.life = Math.max(0, pl.life - dmg);
      pl.hurtT = 0.6;
      const top = pl.y - bodyH(pl) - 20;
      this.texts.push({ x: pl.x + rand(-6, 6), y: top, text: `-${dmg}`, color: "#ff6b6b", t: 0, big: true });
      if (label) this.texts.push({ x: pl.x, y: top - 22, text: label, color: "#fde047", t: 0 });
      this.sound.hurt();
      if (this.hooks.onHurt) this.hooks.onHurt(pl, dmg);
      this.hooks.onAnnounce(`${pl.name} loses ${dmg} life. ${pl.life} left.`);
      if (this.hitThisTurn) this.hitThisTurn.add(pl);
      if (!this.turnSuper) {
        // React, but don't chatter on every disco laser.
        const busy = this.bubbles.some((b) => b.pl === pl && b.t >= 0 && b.t < 0.9);
        const self = pl === this.players[this.cur] && this.state === "flying";
        if (!busy) this.say(pl, pl.life <= 0 ? "lose" : self ? "self" : "hurt");
      }
    }

    // God mode: a hit does nothing at all, except give them something to say.
    shrugOff(pl) {
      if (this.hitThisTurn) this.hitThisTurn.add(pl);
      if (pl.godT > 0) return; // once is enough for a burst of disco lasers
      pl.godT = 0.5;
      this.texts.push({ x: pl.x, y: pl.y - bodyH(pl) - 20, text: "God mode!", color: "#fde047", t: 0, big: true });
      this.sound.pop();
      const busy = this.bubbles.some((b) => b.pl === pl && b.t < 1.5);
      if (!busy) this.say(pl, "god", 0.1, 2.4);
    }

    // ---------- Specials: air-drop plane and disco ball ----------

    updateSpecial(s, dt) {
      s.t += dt;
      if (s.type === "duck") return this.updateDuck(s, dt);
      if (s.type === "nuke") return this.updateNuke(s, dt);
      if (s.type === "plane") {
        s.x += s.dir * 340 * dt;
        while (s.dropped < s.drops.length && s.x >= s.drops[s.dropped]) {
          this.spawnChild(s.drops[s.dropped], s.y + 14, 0, 30, "dropbomb", s.blast);
          s.dropped += 1;
          this.sound.drop();
        }
        if (s.dropped >= s.drops.length && s.x > W + 120) s.done = true;
        return;
      }

      // Disco ball: lowers on a string, fires lasers, then rises away.
      if (this.updateTrick(s, dt)) return;
      s.spin += dt * 3;
      const partyY = H * 0.3;
      if (s.phase === "down") {
        s.y = -60 + (partyY + 60) * ease(s.t / 1.0);
        if (s.t >= 1) {
          s.phase = "party";
          s.t = 0;
        }
      } else if (s.phase === "party") {
        s.next -= dt;
        while (s.next <= 0 && s.fired < 22) {
          this.fireLaser(s);
          s.fired += 1;
          s.next += 0.11;
        }
        if (s.fired >= 22 && s.t > 2.8) {
          s.phase = "up";
          s.t = 0;
        }
      } else {
        s.y = partyY - (partyY + 80) * ease(s.t / 0.8);
        if (s.t >= 0.8) s.done = true;
      }
    }

    // One laser from the disco ball. Every 4th one aims at the other player;
    // the rest go in random downward directions. The player who fired is never hit.
    fireLaser(s) {
      const t = this.terrain;
      const foe = this.players[1 - s.shooter.i];
      const ang =
        s.fired % 4 === 1
          ? Math.atan2(foe.y - bodyH(foe) / 2 - s.y, foe.x - s.x) + rand(-0.04, 0.04)
          : rand(0.12, 0.88) * Math.PI;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let x = s.x + dx * 18;
      let y = s.y + dy * 18;
      let hitPl = null;
      for (let d = 0; d < 1800; d += 3) {
        x += dx * 3;
        y += dy * 3;
        if (x < -20 || x > W + 20 || y > H) break;
        if (t.wetAt(x, y)) break;
        hitPl = this.players.find((pl) => pl !== s.shooter && this.hitsPlayer(pl, x, y));
        if (hitPl || t.solidAt(x, y)) break;
      }
      const color = RAINBOW[s.fired % RAINBOW.length];
      this.beams.push({ x1: s.x, y1: s.y, x2: x, y2: y, color, t: 0 });
      this.sound.laser();
      if (hitPl) {
        this.damage(hitPl, Math.max(1, Math.round(s.w.blast.damage * this.throwPower)), "");
      } else if (t.solidAt(x, y)) {
        const r = s.w.blast.crater * (this.cheats.booms ? 2 : 1);
        if (t.carve(x, y, r).length) this.changed(x, y, r);
      }
      for (let n = 0; n < 6; n++) {
        this.particles.push({
          kind: "spark", x, y, vx: rand(-120, 120), vy: rand(-140, 40), size: 2, color, t: 0, life: rand(0.2, 0.4),
        });
      }
    }

    // ---------- Super weapons ----------

    // Height of the distant hills on screen, where the background missile launches from.
    horizonY() {
      return ((this.terrain.id === "mountain" ? 250 : 270) * H) / 540;
    }

    // Wipes out the map (except a pillar under `keeper`, if any) and sends the blocks flying.
    wipeWorld(keeper, x, y) {
      const keepCx = keeper ? Math.floor(keeper.x / CELL) : -100;
      const removed = this.terrain.wipe(keepCx, 3, FLOOR_ROWS);
      this.changed(x, y, 0);
      this.dirty = "all";
      const n = Math.min(450, removed.length);
      for (let i = 0; i < n; i++) {
        const b = removed[Math.floor(Math.random() * removed.length)];
        const a = Math.atan2(b.y - y, b.x - x) + rand(-0.3, 0.3);
        const sp = rand(250, 750);
        this.particles.push({
          kind: "debris", x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(100, 320),
          size: Math.random() < 0.5 ? 5 : 4, color: this.terrain.colorOf(b), t: 0, life: rand(1.2, 2.4),
        });
      }
      this.shake = 26;
    }

    // Giant Rubber Duck: falls on the other player, flattens the map, squeaks, waddles off.
    // The player who used it wins.
    updateDuck(s, dt) {
      const foe = s.foe;
      const floorY = (GH - FLOOR_ROWS) * CELL;
      if (s.phase === "in") {
        s.vy += 900 * dt; // slow, so everyone can enjoy it
        s.y += s.vy * dt;
        if (!s.hit && s.y >= foe.y - bodyH(foe)) {
          if (this.isGod(foe)) {
            // Not even a giant duck can squash god mode. It bounces off and the match goes on.
            s.phase = "boing";
            s.y = foe.y - bodyH(foe);
            s.vy = -760;
            this.shake = 12;
            this.sound.squeak();
            this.sound.thud();
            this.shrugOff(foe);
            this.texts.push({ x: clamp(foe.x, 200, W - 200), y: H * 0.32, text: "BOING!", color: "#fde047", t: 0, huge: true, life: 2.2 });
            return;
          }
          s.hit = true;
          this.wipeWorld(s.shooter, foe.x, foe.y);
          this.sound.explode(3);
          this.sound.squeak();
          foe.squash = true;
          foe.y = floorY;
          this.damage(foe, foe.life, "");
          this.texts.push({ x: clamp(foe.x, 280, W - 280), y: H * 0.32, text: "SQUASHED!", color: "#fde047", t: 0, huge: true, life: 3.5 });
          this.say(s.shooter, "win", 1.4, 3);
          this.ending = {
            title: `${s.shooter.name} wins!`,
            detail: `${foe.name} got squashed by a giant rubber duck!`,
          };
        }
        if (s.y >= floorY) {
          s.y = floorY;
          s.phase = "sit";
          s.t = 0;
          this.sound.thud();
          this.dust(s.x - 80, floorY, 12);
          this.dust(s.x + 80, floorY, 12);
        }
      } else if (s.phase === "boing") {
        s.vy += 500 * dt;
        s.y += s.vy * dt;
        s.x += s.dir * 260 * dt;
        if (s.y < -20 || s.t > 6 || s.y > H + 300) s.done = true;
      } else if (s.phase === "sit") {
        // Squeak twice while sitting there, looking pleased with itself.
        for (const at of [1, 2.4]) {
          if (s.t > at && (s.squeaks || 0) < (at === 1 ? 1 : 2)) {
            s.squeaks = (s.squeaks || 0) + 1;
            this.sound.squeak();
            this.texts.push({ x: s.x, y: floorY - 230, text: "Squeak!", color: "#ffffff", t: 0, big: true, life: 1.8 });
          }
        }
        if (s.t > 3.6) {
          s.phase = "out";
          s.t = 0;
        }
      } else {
        s.x += s.dir * 140 * dt; // waddle off the far edge
        if (s.x < -300 || s.x > W + 300) s.done = true;
      }
    }

    // Nuke: drops in the middle and wipes out the whole world. Everybody loses.
    // Timeline: a missile launches far away, a quiet pause, the bomb drifts down very
    // slowly while the players say "oops.", then the big boom.
    updateNuke(s, dt) {
      if (s.phase === "launch") {
        s.my = this.horizonY() - 70 * s.t * s.t;
        if (s.my > -40 && Math.random() < 0.5) s.trail.push({ x: s.mx + rand(-1.5, 1.5), y: s.my + 8, t: 0 });
        for (const puff of s.trail) puff.t += dt;
        if (s.t > 3.6) {
          s.phase = "in";
          s.t = 0;
          s.y = -120;
          s.vy = 70;
          this.sound.longWhistle(4.6);
          this.sayText(s.shooter, "oops.", 1.2, 4);
          this.sayText(s.foe, "oops.", 2.1, 3.1);
        }
        return;
      }
      for (const puff of s.trail) puff.t += dt;
      if (s.phase === "in") {
        s.vy += 25 * dt; // very slow, so everyone can enjoy it
        s.y += s.vy * dt;
        const ground = this.terrain.surfaceRow(Math.floor(s.x / CELL)) * CELL;
        if (s.y >= ground) {
          s.phase = "boom";
          s.t = 0;
          s.gy = (GH - FLOOR_ROWS) * CELL;
          this.wipeWorld(null, s.x, ground);
          this.whiteout = 2.2;
          this.sound.nuke();
          const safe = this.players.filter((pl) => this.isGod(pl));
          for (const pl of this.players) {
            if (safe.includes(pl)) {
              this.shrugOff(pl);
              continue;
            }
            const d = pl.x < s.x ? -1 : 1;
            pl.blown = { vx: d * rand(80, 130), vy: -rand(450, 520), spin: 0 };
            this.damage(pl, pl.life, "");
          }
          this.texts.push({ x: W / 2, y: H * 0.3, text: "KA-BOOOOM!", color: "#fde047", t: 0, huge: true, life: 4 });
          if (!safe.length) {
            this.ending = { title: "Everybody loses!", detail: "The nuke blew up the whole world. Nobody wins!" };
          } else if (safe.length === 1) {
            this.ending = {
              title: `${safe[0].name} wins!`,
              detail: `The nuke blew up the whole world, but ${safe[0].name} was in god mode.`,
            };
          } // both in god mode: the match goes on, on what is left of the map
        }
      } else if (s.t > 7) {
        s.done = true;
      }
    }

    beginResolve(wait) {
      const foe = this.players[1 - this.cur];
      if (!this.turnSuper && !this.noTaunt && foe.life > 0 && this.hitThisTurn && !this.hitThisTurn.has(foe) && Math.random() < 0.65) {
        this.say(foe, "taunt", 0.15);
      }
      this.state = "resolving";
      this.resolveT = 0;
      this.resolveWait = wait;
    }

    endTurn() {
      const p = this.players[this.cur];
      if (!this.lavaMoved && !this.smacked) {
        p.turns += 1;
        this.unshrink(p);
      }
      const alive = this.players.filter((pl) => pl.life > 0);
      if (alive.length < 2) return this.finish(alive[0] || null);
      if (this.raiseLava()) return; // comes back here when it's done
      const next = this.players[1 - this.cur];
      if (this.smackTime(next)) return; // so does this
      this.lavaMoved = false;
      this.smacked = false;
      if (next.jail === 2) {
        next.jail = 1; // misses this turn
        return this.startTurn(true);
      }
      this.cur = next.i;
      this.startTurn();
    }

    finish(winner) {
      this.state = "over";
      this.winner = winner;
      this.overT = 0;
      this.overShown = false;
      const ash = winner && this.players.find((pl) => pl.ash);
      if (ash && !this.ending) this.ending = { title: `${winner.name} wins!`, detail: `${ash.name} touched the lava and is now a small pile of ash.` };
      this.result = { winner, players: this.players, ...(this.ending || {}) };
      if (winner) {
        winner.winT = 0.001;
        if (winner.jail) this.openJail(winner);
        for (const ck of this.cookies) this.say(ck, ck.foe === winner ? "lose" : "win", 1.2, 3);
        this.say(winner, "win", 0.5, 3.5);
        this.sound.win();
      } else {
        this.sound.draw();
      }
    }

    // ---------- Characters, effects and camera ----------

    supported(pl) {
      const t = this.terrain;
      const w = 9 * pl.scale;
      return t.solidAt(pl.x - w, pl.y) || t.solidAt(pl.x, pl.y) || t.solidAt(pl.x + w, pl.y);
    }

    // Into the water: it hurts a little, once, and then the player floats in a rubber ring.
    // They stay there (nobody can walk out) and throw as usual. Lava is less forgiving.
    splashDown(pl) {
      if (this.terrain.lavaY) return this.burnUp(pl);
      const wy = this.terrain.waterY;
      pl.falling = false;
      pl.vx = 0;
      pl.vy = 0;
      pl.floating = true;
      pl.y = this.floatY(pl);
      this.sound.splash();
      for (let n = 0; n < 30; n++) {
        this.particles.push({
          kind: "splash", x: pl.x + rand(-14, 14), y: wy, vx: rand(-110, 110), vy: rand(-280, -110),
          size: Math.random() < 0.5 ? 3 : 4, t: 0, life: rand(0.6, 1.2),
        });
      }
      if (pl.life > 0) this.damage(pl, WATER_DAMAGE, "Splash!");
    }

    updatePlayers(dt) {
      for (const pl of this.players) {
        if (pl.hurtT > 0) pl.hurtT -= dt;
        if (pl.winT > 0) pl.winT += dt;
        if (pl.godT > 0) pl.godT -= dt;
        if (pl.blown) {
          // Launched off the map by a super weapon.
          pl.blown.vy += this.g * 0.1 * dt;
          pl.x += pl.blown.vx * dt;
          pl.y += pl.blown.vy * dt;
          pl.blown.spin += dt * 6;
          continue;
        }
        if (pl.ash) {
          pl.ash += dt;
          continue;
        }
        if (pl.squash || pl.floating) continue;

        if (!pl.falling) {
          if (this.terrain.lavaY && pl.y > this.terrain.lavaY) {
            this.burnUp(pl); // it came up to their feet
          } else if (!this.supported(pl)) {
            pl.falling = true;
            pl.vx = 0;
            pl.vy = 0;
            if (!this.turnSuper && pl.life > 0 && Math.random() < 0.6) this.say(pl, "fall");
            pl.fallStartY = pl.y;
          }
          continue;
        }
        this.movePlayer(pl, dt);
      }
    }

    // Would the ground be in the way of a player standing at x, y?
    blockedAt(pl, x, y) {
      const w = 9 * pl.scale;
      const h = bodyH(pl);
      return [7, h * 0.5, h - 4].some((up) => this.terrain.solidAt(x - w, y - up) || this.terrain.solidAt(x + w, y - up));
    }

    // A player in the air: falling, or tossed by a whoopee cushion or tornado.
    movePlayer(pl, dt) {
      const t = this.terrain;
      pl.vy += this.g * 1.4 * dt;
      for (let dx = Math.abs(pl.vx * dt); dx > 0; dx -= 1) {
        const nx = pl.x + Math.sign(pl.vx) * Math.min(1, dx);
        if (nx < 16 || nx > W - 16 || this.blockedAt(pl, nx, pl.y)) {
          pl.vx *= -0.3;
          break;
        }
        pl.x = nx;
      }
      if (pl.vy < 0) {
        for (let dy = -pl.vy * dt; dy > 0; dy -= 1) {
          const head = pl.y - bodyH(pl) - 1;
          if (t.solidAt(pl.x - 6 * pl.scale, head) || t.solidAt(pl.x + 6 * pl.scale, head)) {
            pl.vy = 0; // bonk
            break;
          }
          pl.y -= Math.min(1, dy);
        }
        pl.fallStartY = Math.min(pl.fallStartY, pl.y);
        return;
      }
      const wy = t.wetY; // 0 = no water or lava on this level
      const deep = t.waterY ? FLOAT_DEPTH * pl.scale : 0;
      let dy = pl.vy * dt;
      while (dy > 0) {
        if (this.supported(pl) || (wy && pl.y >= wy + deep)) break;
        const s = Math.min(1, dy);
        pl.y += s;
        dy -= s;
      }
      if (wy && (pl.y >= wy + deep || (pl.y > wy + 1 && this.supported(pl)))) {
        this.splashDown(pl);
        return;
      }
      if (!this.supported(pl)) return;
      pl.falling = false;
      pl.vx = 0;
      pl.y = Math.floor(pl.y / CELL) * CELL;
      for (let n = 0; n < 4 && t.solidAt(pl.x, pl.y - 1); n++) pl.y -= CELL; // landed against a slope
      this.makeRoom(pl);
      const dist = pl.y - pl.fallStartY;
      if (dist > 8) {
        this.sound.thud();
        this.dust(pl.x, pl.y, 12);
        this.wobbleGround(0.7);
      }
      if (this.theme.extraBounce && dist > 40) {
        pl.falling = true; // boing
        pl.fallStartY = pl.y;
        pl.vy = -Math.sqrt(2 * 1.4 * this.g * dist * 0.35);
        this.sound.boing();
        return;
      }
      if (dist > 30 && pl.life > 0 && !this.theme.softFall) this.damage(pl, Math.min(25, Math.round((dist - 30) / 5)), "Ouch!");
    }

    dust(x, y, n) {
      for (let i = 0; i < n; i++) {
        this.particles.push({
          kind: "smoke", x: x + rand(-10, 10), y: y - 2, vx: rand(-40, 40), vy: rand(-40, -10),
          size: rand(3, 6), t: 0, life: rand(0.4, 0.7),
        });
      }
    }

    spawnConfetti() {
      this.particles.push({
        kind: "confetti", x: rand(0, W), y: -10, vx: rand(-20, 20), vy: rand(60, 120),
        size: Math.random() < 0.5 ? 4 : 5, color: RAINBOW[Math.floor(Math.random() * RAINBOW.length)],
        phase: rand(0, 6.3), t: 0, life: 7,
      });
    }

    updateEffects(dt) {
      const t = this.terrain;
      for (const p of this.particles) {
        p.t += dt;
        if (p.kind === "debris" || p.kind === "splash" || p.kind === "junk") {
          p.vy += this.g * dt;
          if (p.vr) p.rot += p.vr * dt;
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
      if (this.particles.length > 700) this.particles.splice(0, this.particles.length - 700);

      for (const f of this.flashes) f.t += dt;
      this.flashes = this.flashes.filter((f) => f.t < f.dur);
      for (const b of this.beams) b.t += dt;
      this.beams = this.beams.filter((b) => b.t < 0.22);
      for (const b of this.bubbles) b.t += dt;
      this.bubbles = this.bubbles.filter((b) => b.t < b.life && !b.pl.blown && !b.pl.squash);
      for (const tx of this.texts) tx.t += dt;
      this.texts = this.texts.filter((tx) => tx.t < (tx.life || 1.4));
      this.shake = Math.max(0, this.shake - dt * 30);
      this.wobble = Math.max(0, (this.wobble || 0) - dt * 0.9);
      this.whiteout = Math.max(0, (this.whiteout || 0) - dt);
    }

    // Zooms out (keeping the ground at the bottom) when a shot will go above the
    // top of the screen, then eases back in.
    updateCamera(dt) {
      let top = Infinity;
      if (this.state === "flying") {
        for (const p of this.projs) {
          let y = p.y;
          // Look ahead to the top of the arc so the zoom starts early and smoothly.
          if (!p.rolling && !p.digging && !p.resting && p.vy < 0 && p.gScale > 0 && p.kind !== "firework") {
            y = p.y - (p.vy * p.vy) / (2 * this.g * p.gScale);
          }
          top = Math.min(top, y - 20);
        }
        for (const s of this.specials) {
          if (s.type === "tornado") top = Math.min(top, s.y - 140);
          if (s.type === "plane" || (s.type === "disco" && s.phase !== "up")) top = Math.min(top, s.y - 30);
        }
      }
      for (const pl of this.players) {
        if (pl.falling && pl.vy < 0) top = Math.min(top, pl.y - (pl.vy * pl.vy) / (2.8 * this.g) - bodyH(pl) - 20);
      }
      let target = 1;
      if (top < TOP_MARGIN) target = clamp((H - TOP_MARGIN) / (H - top), MIN_ZOOM, 1);
      const rate = target < this.cam.z ? 6 : 2.5;
      this.cam.z += (target - this.cam.z) * (1 - Math.exp(-dt * rate));
    }

    // ---------- Drawing ----------

    renderBackground() {
      this.sky = L.makeSky(this.terrain.id);
      this.far = L.makeFar(this.terrain.id);
      // A few stars twinkle on night levels.
      this.stars = ["moon", "caves", "haunted"].includes(this.terrain.id)
        ? Array.from({ length: 24 }, () => ({
            x: Math.floor(rand(0, W / 2)) * 2, y: Math.floor(rand(0, H * 0.2)) * 2, tw: rand(1, 3), ph: rand(0, 6.3),
          }))
        : null;
    }

    makeClouds() {
      this.clouds = [];
      for (let n = 0; n < 6; n++) {
        const canvas = L.makeCloud(this.terrain.id);
        if (!canvas) return; // none in space or indoors
        this.clouds.push({
          canvas, w: canvas.width * 2, x: ((n + rand(0, 0.8)) / 6) * (W + 200) - 100, y: rand(20, 170), speed: rand(4, 12),
        });
      }
    }

    // Camera transform: world -> canvas. Zoom z keeps the bottom-center fixed.
    camOffset(z, sx, sy) {
      return [(W / 2) * (1 - z) + sx, H * (1 - z) + sy];
    }

    render() {
      const c = this.ctx;
      if (this.dirty) {
        this.terrain.render(this.terrainCanvas.getContext("2d"), this.dirty === "all" ? null : this.dirty);
        this.dirty = null;
        this.edgeStale = true;
      }
      const z = this.cam.z;
      const shaking = this.shake > 0 && this.shakeOn;
      const sx = shaking ? Math.round(rand(-1, 1) * this.shake) : 0;
      const sy = shaking ? Math.round(rand(-1, 1) * this.shake) : 0;
      const [ox, oy] = this.camOffset(z, sx, sy);

      // Sky, sun and clouds stay put on screen.
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = false;
      c.drawImage(this.sky, 0, 0, W, H);
      if (this.stars) {
        for (const st of this.stars) {
          c.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(this.time * st.tw + st.ph)})`;
          c.fillRect(st.x, st.y, 2, 2);
        }
      }
      this.drawClouds(c);

      // Everything else is in the world and zooms with the camera.
      c.setTransform(z, 0, 0, z, ox, oy);
      c.drawImage(this.far, 0, 0, W, H);
      const wide = z < 0.999 || sx || sy;
      if (wide) for (const x of [-W, W]) c.drawImage(this.far, x, 0, W, H);
      if (this.terrain.lavaY) this.drawLava(c); // the ground covers it, except in holes
      if (wide) this.drawEdges(c);
      for (const s of this.specials) if (s.type === "nuke") this.drawLaunch(c, s);
      this.drawGround(c, this.terrainCanvas);
      this.drawTrain(c);
      this.players.forEach((pl) => this.drawPlayer(c, pl));
      this.drawJails(c);
      this.drawCookies(c);
      this.drawGhost(c);
      for (const p of this.projs) this.drawProj(c, p);
      for (const s of this.specials) this.drawSpecial(c, s);
      this.drawParticles(c, false);
      this.drawFlashes(c);
      if (this.terrain.waterY) this.drawWater(c);
      this.players.forEach((pl) => pl.floating && this.terrain.waterY && this.drawRing(c, pl));
      this.drawParticles(c, true);

      c.setTransform(1, 0, 0, 1, 0, 0);
      const nuke = this.specials.find((s) => s.type === "nuke" && s.phase === "in");
      if (nuke) {
        c.fillStyle = `rgba(20,10,40,${0.35 * ease(nuke.t / 3)})`; // the sky darkens as it falls
        c.fillRect(0, 0, W, H);
      }
      if (this.whiteout > 0) {
        c.fillStyle = `rgba(255,252,235,${Math.min(1, this.whiteout)})`;
        c.fillRect(0, 0, W, H);
      }
      for (const p of this.projs) {
        if (oy + p.y * z < 0) this.drawOffscreenMarker(c, ox + p.x * z);
      }
      this.renderOverlay(z, ox, oy);
    }

    // Past the map edges, a zoomed-out view shows the ground mirrored and shaded (out of play).
    drawEdges(c) {
      if (this.edgeStale) {
        this.edgeStale = false;
        const e = this.edgeCanvas.getContext("2d");
        e.globalCompositeOperation = "source-over";
        e.clearRect(0, 0, LW, LH);
        e.drawImage(this.terrainCanvas, 0, 0);
        e.globalCompositeOperation = "source-atop";
        e.fillStyle = "rgba(18,14,40,0.5)";
        e.fillRect(0, 0, LW, LH);
      }
      for (const x of [0, W * 2]) {
        c.save();
        c.translate(x, 0);
        c.scale(-1, 1);
        c.drawImage(this.edgeCanvas, 0, 0, W, H);
        c.restore();
      }
    }

    // Smooth (non-pixel) layer at full screen resolution: name tags, aim line,
    // last shot's path, lasers and floating numbers stay crisp at any size.
    renderOverlay(z, ox, oy) {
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
      if (this.drag && this.state === "aiming") this.drawDrag(c, k);
      c.setTransform(k * z, 0, 0, k * z, k * ox, k * oy);
      if (this.state === "aiming") {
        this.drawLastPath(c);
        this.drawAim(c);
      }
      this.drawBeams(c);
      this.players.forEach((pl) => this.drawNameTag(c, pl));
      this.drawBubbles(c);
      this.drawThought(c);
      this.drawGrenadeTimers(c);
      this.drawTexts(c);
    }

    // Slingshot line while dragging to aim (screen space).
    drawDrag(c, k) {
      const d = this.drag;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.save();
      c.lineCap = "round";
      c.strokeStyle = "rgba(255,255,255,0.7)";
      c.lineWidth = 3;
      c.setLineDash([6, 8]);
      c.beginPath();
      c.moveTo(d.x0, d.y0);
      c.lineTo(d.x1, d.y1);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = "rgba(255,255,255,0.25)";
      c.beginPath();
      c.arc(d.x0, d.y0, 14, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "#facc15";
      c.beginPath();
      c.arc(d.x1, d.y1, 10, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    drawClouds(c) {
      c.globalAlpha = 0.92;
      for (const cl of this.clouds) c.drawImage(cl.canvas, Math.round(cl.x), Math.round(cl.y), cl.w, cl.canvas.height * 2);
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
      c.strokeStyle = PATH_COLORS[p.i];
      c.beginPath();
      p.lastPath.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      const [ex, ey] = p.lastPath[p.lastPath.length - 1];
      c.setLineDash([]);
      c.beginPath();
      c.arc(ex, ey, 5, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    playerY(pl) {
      let y = Math.round(pl.y);
      if (pl.floating) y += Math.round(Math.sin(this.time * 2.2 + pl.i * 2) * 2);
      if (pl.winT > 0) y -= Math.round(Math.abs(Math.sin(pl.winT * 7)) * 24);
      return y;
    }

    // Blocky character, drawn at 2x so each "pixel" is 2x2.
    drawPlayer(c, pl) {
      if (pl.ash) return this.drawAsh(c, pl);
      if (pl.floating && this.terrain.lavaY) this.drawRock(c, pl);
      const face = this.screenAngle(pl) <= 90 ? 1 : -1;
      const flash = pl.hurtT > 0 && Math.floor(pl.hurtT * 20) % 2 === 0;
      const k = pl.scale;
      if (!pl.falling && !pl.blown && !pl.floating) {
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.fillRect(Math.round(pl.x - 13 * k), Math.round(pl.y) - 2, 26 * k, 3);
      }
      c.save();
      c.translate(Math.round(pl.x), this.playerY(pl));
      if (pl.blown) {
        c.translate(0, -bodyH(pl) / 2);
        c.rotate(pl.blown.spin);
        c.translate(0, bodyH(pl) / 2);
      }
      c.scale((pl.squash ? 3.2 : 2) * k, (pl.squash ? 0.5 : 2) * k); // squashed flat by the duck
      drawCharacter(c, pl.char, pl.i, face, this.screenAngle(pl), flash);
      if (this.isGod(pl) && !pl.squash) this.drawHalo(c, getCharacter(pl.char).top);
      c.restore();
    }

    // God mode halo, in character pixels (called inside drawPlayer's scaled context).
    drawHalo(c, top) {
      const y = -top - 4;
      c.fillStyle = "#facc15";
      c.fillRect(-4, y - 1, 8, 1);
      c.fillRect(-4, y + 1, 8, 1);
      c.fillRect(-6, y, 2, 1);
      c.fillRect(4, y, 2, 1);
      c.fillStyle = "#fef9c3";
      c.fillRect(-3, y + 1, 3, 1);
    }

    // Rubber ring around a floating player, drawn over the water.
    drawRing(c, pl) {
      if (pl.blown || pl.squash) return;
      const u = 2 * pl.scale;
      const y = this.playerY(pl) - (FLOAT_DEPTH + 5) * pl.scale;
      for (let i = -6; i < 6; i++) {
        const end = i === -6 || i === 5;
        const x = pl.x + i * 2 * u;
        c.fillStyle = Math.floor((i + 6) / 2) % 2 ? "#ffffff" : TEAM_COLORS[pl.i];
        c.fillRect(x, y + (end ? u : 0), 2 * u, (end ? 3 : 5) * u);
        c.fillStyle = "rgba(255,255,255,0.45)";
        c.fillRect(x, y + (end ? u : 0), 2 * u, u);
        c.fillStyle = "rgba(0,0,0,0.22)";
        c.fillRect(x, y + (end ? 3 : 4) * u, 2 * u, u);
      }
    }

    // Top of a player's name tag: above the head, the hat and any halo.
    tagTop(pl) {
      return this.playerY(pl) - getCharacter(pl.char).top * 2 * pl.scale - (this.isGod(pl) ? 24 + 12 * pl.scale : 30);
    }

    drawNameTag(c, pl) {
      if (pl.blown || pl.squash) return;
      if (pl.ash) return;
      const x = pl.x;
      c.font = "700 13px 'Segoe UI', system-ui, -apple-system, sans-serif";
      const tw = c.measureText(pl.name).width;
      const w = tw + 26;
      const bx = x - w / 2;
      const by = this.tagTop(pl);
      c.fillStyle = "rgba(12,18,34,0.8)";
      this.roundRect(c, bx, by, w, 20, 6);
      c.fillStyle = TEAM_COLORS[pl.i];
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
      if (WEAPONS[p.weapon].noAim) return;
      const path = this.predictPath(p);
      const len =
        this.assist === 0 || p.cpu ? Math.min(path.total, 30 + p.power * 0.9) : path.total * [0, 0.3, 0.6, 0.9][this.assist];
      if (len <= 0) return;
      c.save();
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(path.pts[0][0], path.pts[0][1]);
      for (let i = 1; i < path.pts.length; i++) {
        if (path.dist[i] >= len) {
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

    drawProj(c, p) {
      if (this.drawTrickShot(c, p)) return;
      if (!p.rolling && !p.digging) {
        p.trail.forEach(([x, y], i) => {
          c.globalAlpha = (i / p.trail.length) * 0.5;
          c.fillStyle = "#ffffff";
          c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        });
        c.globalAlpha = 1;
      }
      if (p.rolling) {
        drawSprite(c, "roller", p.x, p.y - 6, p.spin, 0);
      } else {
        const spin = p.kind === "roller" ? p.age : this.time;
        drawSprite(c, p.sprite, p.x, p.y, spin, Math.atan2(p.vy, p.vx));
      }
    }

    drawSpecial(c, s) {
      if (this.drawTrick(c, s)) return;
      if (s.type === "duck") {
        const bob = s.phase === "out" ? -Math.abs(Math.sin(s.t * 10)) * 10 : 0;
        drawDuck(c, s.x, s.y + bob, 14, -s.dir, false);
        return;
      }
      if (s.type === "nuke") {
        if (s.phase === "in") drawNuke(c, s.x + Math.sin(s.t * 2.5) * 4, s.y - 40, 6);
        else this.drawMushroom(c, s.x, s.gy, s.t);
        return;
      }
      if (s.type === "plane") {
        const x = Math.round(s.x);
        const y = Math.round(s.y);
        const R = (dx, dy, w, h, col) => {
          c.fillStyle = col;
          c.fillRect(x + dx, y + dy, w, h);
        };
        R(-26, -16, 7, 12, "#ef4444"); // tail fin
        R(-26, -5, 50, 11, "#e5e7eb");
        R(-26, 3, 50, 3, "#cbd5e1");
        R(6, -10, 10, 5, "#38bdf8");
        R(-8, -2, 22, 4, "#94a3b8");
        R(24, -4, 4, 9, "#ef4444");
        R(28, Math.floor(s.t * 30) % 2 ? -12 : -2, 2, 14, "#334155");
        return;
      }
      // Disco ball on a string, plus colored party lights.
      c.fillStyle = "#cbd5e1";
      c.fillRect(Math.round(s.x) - 1, -400, 2, Math.round(s.y) + 400 - 14);
      const glow = c.createRadialGradient(s.x, s.y, 4, s.x, s.y, 60);
      glow.addColorStop(0, "rgba(255,255,255,0.55)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = glow;
      c.fillRect(s.x - 60, s.y - 60, 120, 120);
      drawDiscoBall(c, Math.round(s.x), Math.round(s.y), s.spin, 4);
      if (s.phase === "party") {
        for (let i = 0; i < 6; i++) {
          const a = this.time * 1.3 + i * 1.05;
          c.fillStyle = RAINBOW[i];
          c.globalAlpha = 0.1;
          c.beginPath();
          c.arc(W / 2 + Math.cos(a) * W * 0.38, H * 0.62 + Math.sin(a * 1.7) * H * 0.2, 110, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
    }

    // Tiny far-away missile rising from behind the distant hills, with a smoke trail.
    drawLaunch(c, s) {
      for (const puff of s.trail) {
        const a = Math.max(0, 0.7 - puff.t * 0.15);
        if (a <= 0) continue;
        const r = Math.round(2 + puff.t * 2.5);
        c.fillStyle = `rgba(235,235,240,${a})`;
        c.fillRect(Math.round(puff.x - r / 2), Math.round(puff.y - puff.t * 4), r, r);
      }
      if (s.phase !== "launch" || s.my < -20) return;
      const x = Math.round(s.mx);
      const y = Math.round(s.my);
      c.fillStyle = "#e5e7eb";
      c.fillRect(x - 1, y - 5, 3, 9);
      c.fillStyle = "#ef4444";
      c.fillRect(x - 1, y - 7, 3, 2);
      c.fillStyle = Math.floor(s.t * 20) % 2 ? "#fde047" : "#f97316";
      c.fillRect(x - 1, y + 4, 3, 3 + Math.floor(Math.random() * 3));
    }

    // Speech bubbles above the players' name tags.
    drawBubbles(c) {
      c.font = "italic 700 15px 'Segoe UI', system-ui, sans-serif";
      for (const b of this.bubbles) {
        if (b.t < 0) continue;
        const pl = b.pl;
        const pop = Math.min(1, b.t / 0.12); // quick pop-in
        const fade = b.t > b.life - 0.3 ? (b.life - b.t) / 0.3 : 1;
        const w = c.measureText(b.text).width + 22;
        const x = clamp(pl.x, w / 2 + 6, W - w / 2 - 6);
        const by = pl.cookie ? pl.y - 86 : this.tagTop(pl) - 40;
        c.save();
        c.globalAlpha = fade;
        c.translate(pl.x, by + 38);
        c.scale(pop, pop);
        c.translate(-pl.x, -(by + 38));
        c.fillStyle = "#ffffff";
        c.strokeStyle = "rgba(12,18,34,0.85)";
        c.lineWidth = 2;
        this.roundRect(c, x - w / 2, by, w, 28, 10);
        c.stroke();
        c.beginPath();
        c.moveTo(pl.x - 6, by + 27);
        c.lineTo(pl.x + 2, by + 38);
        c.lineTo(pl.x + 6, by + 27);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillRect(pl.x - 5, by + 25, 10, 3); // hide the outline where the tail joins
        c.fillStyle = "#111827";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(b.text, x, by + 14.5);
        c.restore();
      }
    }

    // Blocky mushroom cloud that rises, grows and cools from yellow to gray.
    drawMushroom(c, x, gy, t) {
      const B = 16;
      const k = ease(Math.min(1, t / 4));
      const hot = Math.max(0, 1 - t / 3.2);
      const palette = ["#6b7280", "#9ca3af", "#ef4444", "#f97316", "#fde047", "#fff7cc"];
      const block = (bx, by) => {
        const n = Math.abs(Math.sin(bx * 12.9898 + by * 78.233) * 43758.5453) % 1;
        c.fillStyle = palette[clamp(Math.floor(hot * 4 + n * 1.8), 0, 5)];
        c.fillRect(Math.round(x + bx), Math.round(by), B, B);
      };
      c.globalAlpha = t > 5.4 ? Math.max(0, 1 - (t - 5.4) / 1.6) : 1;
      const capY = gy - 160 - 300 * k;
      const rx = 70 + 170 * k;
      const ry = rx * 0.55;
      for (let by = capY; by < gy; by += B) {
        const half = 24 + 30 * k + (gy - by) * 0.1;
        for (let bx = -half; bx < half; bx += B) block(bx, by);
      }
      for (let dy = -ry; dy < ry; dy += B) {
        for (let dx = -rx; dx < rx; dx += B) {
          if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1) block(dx, capY + dy);
        }
      }
      c.globalAlpha = 1;
    }

    drawBeams(c) {
      c.save();
      c.lineCap = "round";
      for (const b of this.beams) {
        const a = 1 - b.t / 0.22;
        c.globalAlpha = a * 0.55;
        c.strokeStyle = b.color;
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(b.x1, b.y1);
        c.lineTo(b.x2, b.y2);
        c.stroke();
        c.globalAlpha = a;
        c.strokeStyle = "#ffffff";
        c.lineWidth = 1.5;
        c.stroke();
      }
      c.restore();
    }

    drawGrenadeTimers(c) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 16px 'Segoe UI', system-ui, sans-serif";
      for (const p of this.projs) {
        if (p.kind !== "grenade") continue;
        const n = String(Math.max(1, Math.ceil(p.w.fuse - p.age)));
        c.lineWidth = 4;
        c.strokeStyle = "rgba(15,23,42,0.85)";
        c.strokeText(n, p.x, p.y - 18);
        c.fillStyle = "#fde047";
        c.fillText(n, p.x, p.y - 18);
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
        } else if (p.kind === "junk") {
          c.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
          c.save();
          c.translate(x, y);
          c.rotate(p.rot);
          c.drawImage(p.canvas, -p.canvas.width, -p.canvas.height, p.canvas.width * 2, p.canvas.height * 2);
          c.restore();
        } else if (p.kind === "smoke") {
          c.globalAlpha = 0.45 * (1 - k);
          c.fillStyle = p.color || "#5b5b66";
          c.fillRect(x - s / 2, y - s / 2, s, s);
        } else if (p.kind === "spark") {
          c.globalAlpha = 1 - k;
          c.fillStyle = p.color || (k < 0.4 ? "#fff7cc" : "#fb923c");
          c.fillRect(x, y, s, s);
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
        g.addColorStop(0.45, `rgba(${f.green ? "150,210,40" : "255,170,60"},${0.75 * (1 - k)})`);
        g.addColorStop(1, f.green ? "rgba(90,160,20,0)" : "rgba(255,90,30,0)");
        c.fillStyle = g;
        c.fillRect(f.x - r, f.y - r, r * 2, r * 2);
      }
    }

    drawWater(c) {
      const wy = this.terrain.waterY;
      c.fillStyle = "rgba(28,110,196,0.62)";
      c.fillRect(-W, wy, W * 3, H - wy);
      c.fillStyle = "rgba(10,60,130,0.25)";
      c.fillRect(-W, wy + 30, W * 3, H - wy - 30);
      for (let x = -W; x < W * 2; x += 6) {
        const off = Math.round(Math.sin(this.time * 2 + x * 0.05) * 1.5);
        c.fillStyle = "rgba(190,235,255,0.75)";
        c.fillRect(x, wy + off - 1, 6, 2);
        if ((x / 6 + Math.floor(this.time * 2)) % 23 === 0) {
          c.fillStyle = "rgba(255,255,255,0.8)";
          c.fillRect(x, wy + 6 + (Math.abs(x * 7) % 20), 4, 1);
        }
      }
    }

    drawTexts(c) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (const t of this.texts) {
        const k = t.t / (t.life || 1.4);
        c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        c.font = `900 ${t.huge ? 64 : t.big ? 24 : 16}px 'Segoe UI', system-ui, sans-serif`;
        c.lineWidth = t.huge ? 8 : 4;
        const y = Math.round(t.y - t.t * 28);
        c.strokeStyle = "rgba(15,23,42,0.85)";
        c.strokeText(t.text, t.x, y);
        c.fillStyle = t.color;
        c.fillText(t.text, t.x, y);
      }
      c.globalAlpha = 1;
    }

    drawOffscreenMarker(c, sx) {
      const x = clamp(Math.round(sx), 8, W - 8);
      c.fillStyle = "rgba(12,18,34,0.75)";
      c.fillRect(x - 6, 2, 12, 10);
      c.fillStyle = "#fde047";
      c.fillRect(x - 1, 4, 2, 2);
      c.fillRect(x - 2, 6, 4, 2);
      c.fillRect(x - 3, 8, 6, 2);
    }
  }

  Object.assign(L, { Game, CHEATS, LIFE_OPTIONS, DEFAULT_LIFE });
})();
