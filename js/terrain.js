// Terrain: a grid of square blocks that can be generated in several styles
// and blown apart by explosions. How it looks is in scenery.js.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});

  const { T, GW, GH, LW, LH, Painter } = L; // block types and grid size (scenery.js)

  // The playfield is 1152x648 pixels, built from 6x6 pixel blocks (192 x 108).
  const CELL = 6;
  const W = GW * CELL;
  const H = GH * CELL;
  // Terrain shapes are designed on a 160x90 grid and scaled to the real one.
  const SX = GW / 160;
  const SY = GH / 90;

  // Levels. The colors and drawings are in scenery.js (LOOKS, same ids).
  // gravity = multiplier (1 = normal). top / fill = blocks for ground that gets added.
  // softFall = falling doesn't hurt. extraBounce = thrown things bounce one more time.
  const THEMES = {
    hills: { name: "Rolling Hills", desc: "Gentle green hills. A good place to start." },
    mountain: { name: "Big Mountain", desc: "A huge peak in the middle. Lob over it!", fill: T.STONE },
    canyon: { name: "Canyon", desc: "Two cliffs and a deep canyon between them.", top: T.DUST, fill: T.CLAY },
    islands: { name: "Islands", desc: "Little islands in the sea. Don't fall in!", waterRow: 66 },
    caves: { name: "Underground Caves", desc: "You start underground. Dig your way out!", backWall: true, fill: T.STONE },
    castle: { name: "Castle Siege", desc: "Each player hides in a castle. Knock down the walls!" },
    wall: { name: "The Great Wall", desc: "A giant wall in the middle. Over it or through it?" },
    candy: { name: "Candy Land", desc: "Cake, frosting and sprinkles. Delicious destruction!", top: T.FROSTING, fill: T.CAKE },
    moon: { name: "Cheese Moon", desc: "Low gravity! Shots float in big, slow arcs.", gravity: 0.5, backWall: true, top: T.RIND, fill: T.CHEESE },
    volcano: { name: "Volcano", desc: "The lava rises every round. Don't touch it!", lavaRow: 77, top: T.ASH, fill: T.BASALT },
    bouncy: { name: "Bouncy Castle", desc: "Everything bounces, and falling doesn't hurt.", softFall: true, extraBounce: true, top: T.VINYL, fill: T.VINYL },
    haunted: { name: "Haunted House", desc: "A hungry ghost floats in the middle. Boo!" },
    toys: { name: "Toy Room", desc: "Hide behind the bed, and mind the toy train.", top: T.TOY, fill: T.TOY },
    jello: { name: "Jello World", desc: "Shots sink in before they go off. Wobbly!", softFall: true, sink: 34, top: T.WHIP, fill: T.JELLO },
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (t) => t * t * (3 - 2 * t);

  // Returns the surface row for each column (smaller row = higher ground).
  function makeHeights(id) {
    const p = [rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)];
    const wobble = (x) =>
      Math.sin(x * 0.05 + p[0]) +
      0.6 * Math.sin(x * 0.11 + p[1]) +
      0.3 * Math.sin(x * 0.23 + p[2]);
    const peak = 80 + rand(-8, 8);
    const sea = 75;
    const craters = [0, 1, 2, 3].map(() => ({ c: rand(10, 150), r: rand(5, 11) }));
    const islands = [
      { c: rand(22, 36), hw: rand(18, 23), top: rand(44, 52) },
      { c: 160 - rand(22, 36), hw: rand(18, 23), top: rand(44, 52) },
    ];
    if (Math.random() < 0.6) {
      islands.push({ c: rand(72, 88), hw: rand(6, 10), top: rand(56, 61) });
    }

    const h = [];
    for (let gx = 0; gx < GW; gx++) {
      const x = gx / SX; // position on the 160-wide design grid
      let v;
      if (id === "hills") {
        v =
          56 +
          7 * Math.sin(x * 0.045 + p[0]) +
          4 * Math.sin(x * 0.1 + p[1]) +
          1.5 * Math.sin(x * 0.24 + p[2]);
      } else if (id === "mountain") {
        v = 64 + 2.2 * wobble(x) - 40 * Math.exp(-(((x - peak) / 19) ** 2));
      } else if (id === "canyon") {
        v = 38 + 1.8 * wobble(x) + 38 * Math.exp(-(((x - 80) / 24) ** 2));
      } else if (id === "caves") {
        v = 34 + 1.6 * wobble(x);
      } else if (id === "castle") {
        v = 62 + 3 * Math.sin(x * 0.06 + p[0]) + 1.5 * Math.sin(x * 0.15 + p[1]);
      } else if (id === "wall") {
        v = 64 + 1.5 * wobble(x);
      } else if (id === "candy") {
        // Bumpy, like a row of cupcakes.
        v = 56 + 6 * Math.sin(x * 0.07 + p[0]) - 3 * Math.abs(Math.sin(x * 0.16 + p[1]));
      } else if (id === "moon") {
        v = 58 + 2.5 * wobble(x);
        for (const cr of craters) {
          const d = Math.abs(x - cr.c);
          if (d < cr.r) v += Math.sqrt(cr.r * cr.r - d * d) * 0.6;
        }
      } else if (id === "volcano") {
        // Two rocky shoulders with a lava pit between them.
        v = 50 + 1.8 * wobble(x) - 3 * Math.abs(Math.sin(x * 0.17 + p[2])) + 36 * Math.exp(-(((x - 80) / 17) ** 2));
      } else if (id === "bouncy") {
        v = 63 - 2.2 * Math.abs(Math.sin(x * 0.19));
      } else if (id === "haunted") {
        v = 60 + 2 * wobble(x) - 9 * Math.exp(-(((x - 80) / 15) ** 2));
      } else if (id === "toys") {
        v = 74;
      } else if (id === "jello") {
        v = 66 - 13 * Math.abs(Math.sin((x * Math.PI) / 53 + p[0] * 0.06)) ** 0.55 + 0.8 * Math.sin(x * 0.2 + p[1]);
      } else {
        // islands
        v = sea + Math.sin(x * 0.2 + p[0]);
        for (const s of islands) {
          const t = Math.abs(x - s.c) / s.hw;
          if (t < 1) {
            const edge = t < 0.55 ? 0 : smooth((t - 0.55) / 0.45);
            v = Math.min(v, s.top + wobble(x) * 1.5 + (sea - s.top) * edge);
          }
        }
      }
      h.push(Math.round(Math.max(12, Math.min(84, v)) * SY));
    }
    return h;
  }

  class Terrain {
    constructor(id) {
      this.id = id;
      this.theme = THEMES[id];
      this.waterRow = this.theme.waterRow ? Math.round(this.theme.waterRow * SY) : 0;
      this.waterY = this.waterRow * CELL; // 0 means "no water"
      this.lavaRow = this.theme.lavaRow ? Math.round(this.theme.lavaRow * SY) : 0;
      this.lavaY = this.lavaRow * CELL; // 0 means "no lava". It rises during the match (game.js)
      this.grid = new Uint8Array(GW * GH);
      this.scorch = new Float32Array(GW * GH); // darkening near craters

      this.spawns = null; // fixed player spots, for levels that need them
      const heights = makeHeights(id);
      this.heights = heights; // original surface row of each column
      for (let x = 0; x < GW; x++) {
        const dirtDepth = 3 + Math.floor(Math.random() * 3);
        const top = heights[x];
        for (let y = 0; y < GH; y++) {
          const i = y * GW + x;
          if (y >= GH - 2) this.grid[i] = T.BEDROCK;
          else if (y >= top) this.grid[i] = this.pickType(x, y, y - top, top, dirtDepth);
        }
      }
      // Underground levels: remember the original blocks, so dug-out space shows a
      // dark back wall instead of sky.
      this.back = this.theme.backWall ? this.grid.slice() : null;
      if (id === "caves") this.buildCaves();
      if (id === "castle") this.buildCastles();
      if (id === "wall") this.buildWall();
      if (id === "moon") this.buildCheeseHoles();
      if (id === "bouncy") this.buildBouncyCastle();
      if (id === "haunted") this.buildCrypt();
      if (id === "toys") this.buildToys();
      this.painter = new Painter(this);
    }

    // Trees, buried things and so on, once the players have their places.
    decorate(players) {
      this.painter.decorate(players);
    }

    // After blocks were removed: trees without ground go; returns dug-up treasures.
    settle() {
      return this.painter.settle();
    }

    // A blast at (px, py): trees, gravestones and the like nearby go too.
    knock(px, py, r) {
      return this.painter.knock(px / 2, py / 2, r / 2);
    }

    // Color of a removed block ({ x, y, t } in pixels), for flying debris.
    colorOf(b) {
      return this.painter.color(Math.floor(b.x / CELL), Math.floor(b.y / CELL), b.t);
    }

    set(cx, cy, t) {
      if (cx >= 0 && cx < GW && cy >= 0 && cy < GH - 2) this.grid[cy * GW + cx] = t;
    }

    // Two caves under a thick ceiling; the players start inside them.
    buildCaves() {
      this.spawns = [];
      for (const d of [rand(20, 30), 160 - rand(20, 30)]) {
        const cx = Math.round(d * SX);
        const cy = Math.round(rand(56, 59) * SY);
        const rx = Math.round(rand(12, 14) * SX);
        const ry = Math.round(11 * SY);
        for (let y = cy - ry; y <= cy + 2; y++) {
          for (let x = cx - rx; x <= cx + rx; x++) {
            const dx = (x - cx) / rx;
            const dy = y < cy ? (y - cy) / ry : 0; // round roof, flat floor
            if (dx * dx + dy * dy <= 1) this.set(x, y, T.AIR);
          }
        }
        this.spawns.push({ cx, row: cy + 3 });
      }
    }

    // A small castle (brick floor, thick walls with battlements, open top) around each player.
    buildCastles() {
      this.spawns = [];
      for (const d of [rand(18, 26), 160 - rand(18, 26)]) {
        const cx = Math.round(d * SX);
        const floor = this.surfaceRow(cx);
        for (let x = cx - 11; x <= cx + 11; x++) {
          for (let y = 0; y < floor; y++) this.set(x, y, T.AIR);
          for (let y = floor; y < GH - 2; y++) if (!this.cellAt(x, y)) this.set(x, y, T.DIRT);
        }
        // Walls are low enough that a normal lob clears them, but low shots don't.
        const top = floor - 11;
        for (let x = cx - 10; x <= cx + 10; x++) {
          this.set(x, floor, T.BRICK);
          if (Math.abs(x - cx) < 8) continue;
          for (let y = top; y < floor; y++) this.set(x, y, T.BRICK);
          if ((x - cx) % 2 === 0) this.set(x, top - 1, T.BRICK); // battlements
        }
        this.spawns.push({ cx, row: floor });
      }
    }

    // A huge brick wall in the middle of the map.
    buildWall() {
      const x0 = Math.round(74 * SX);
      const x1 = Math.round(86 * SX);
      const top = Math.round(9 * SY);
      for (let x = x0; x <= x1; x++) {
        const ground = this.surfaceRow(x);
        for (let y = top; y < ground; y++) this.set(x, y, T.BRICK);
        if ((x - x0) % 3 === 0) this.set(x, top - 1, T.BRICK);
      }
    }

    // Two inflatable towers with a low wall between them.
    buildBouncyCastle() {
      const mid = GW / 2;
      const floor = this.surfaceRow(mid);
      const tower = (x0, x1, top) => {
        for (let x = x0; x <= x1; x++) {
          const round = Math.min(x - x0, x1 - x) === 0 ? 1 : 0; // puffy corners
          for (let y = top + round; y < floor + 4; y++) this.set(x, y, T.VINYL);
          if (Math.floor((x - x0) / 2) % 2 === 0) for (let y = top - 3; y < top; y++) this.set(x, y, T.VINYL);
        }
      };
      const high = floor - Math.round(rand(30, 38));
      tower(mid - 22, mid - 13, high);
      tower(mid + 13, mid + 22, high);
      tower(mid - 13, mid + 13, floor - Math.round(rand(14, 20)));
    }

    // An old brick crypt on the hill in the middle.
    buildCrypt() {
      const mid = GW / 2;
      const floor = this.surfaceRow(mid) + 2;
      for (let x = mid - 9; x <= mid + 9; x++) {
        const roof = floor - 14 - Math.round((10 - Math.abs(x - mid)) * 0.7);
        for (let y = roof; y < floor + 3; y++) this.set(x, y, T.BRICK);
        if (Math.abs(x - mid) < 3) for (let y = floor - 8; y < floor; y++) this.set(x, y, T.AIR);
      }
    }

    // Something made of one piece (a toy block, a domino, the bed), so it's drawn as one.
    addPiece(x, y, w, h, t) {
      this.pieces.push({ x, y, w: w * 3, h: h * 3, t, n: Math.floor(Math.random() * 1000) });
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) {
          this.set(i, j, t);
          if (i >= 0 && i < GW && j >= 0) this.pieceAt[j * GW + i] = this.pieces.length;
        }
      }
    }

    // On each side, in a random order: a bed, a pile of toy blocks, dominoes and a player.
    // The middle belongs to the toy train.
    buildToys() {
      this.pieces = [];
      this.pieceAt = new Uint16Array(GW * GH);
      this.spawns = [];
      const floor = this.surfaceRow(0);
      this.trackRow = floor;
      for (let x = 66; x < GW - 66; x++) for (let y = floor; y < floor + 2; y++) this.set(x, y, T.RUG);
      const widths = { player: 12, bed: 24, blocks: 17, dominoes: 12 };
      for (const side of [0, 1]) {
        const order = Object.keys(widths);
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        let at = 1;
        for (const what of order) {
          const w = widths[what];
          const x0 = side ? GW - at - w : at; // the right side is a mirror of the left
          if (what === "player") this.spawns[side] = { cx: x0 + 6, row: floor };
          if (what === "bed") {
            const head = side ? x0 + 21 : x0;
            const foot = side ? x0 : x0 + 21;
            this.addPiece(x0 + 3, floor - 7, 18, 7, T.MATTRESS);
            this.addPiece(head, floor - 14, 3, 14, T.BEDWOOD);
            this.addPiece(foot, floor - 10, 3, 10, T.BEDWOOD);
          }
          if (what === "blocks") {
            this.addPiece(x0, floor - 8, 8, 8, T.TOY);
            this.addPiece(x0 + 8, floor - 8, 8, 8, T.TOY);
            this.addPiece(x0 + 4, floor - 16, 8, 8, T.TOY);
          }
          if (what === "dominoes") for (let k = 0; k < 3; k++) this.addPiece(x0 + 1 + k * 4, floor - 9, 2, 9, T.DOMINO);
          at += w;
        }
      }
    }

    // Swiss-cheese holes inside the moon.
    buildCheeseHoles() {
      for (let n = 0; n < 22; n++) {
        const cx = Math.floor(rand(0, GW));
        const top = this.surfaceRow(cx);
        const cy = Math.floor(rand(top + 7, GH - 6));
        const r = rand(1.6, 3.6);
        for (let y = Math.floor(cy - r); y <= cy + r; y++) {
          for (let x = Math.floor(cx - r); x <= cx + r; x++) {
            if (Math.hypot(x - cx, y - cy) <= r && this.cellAt(x, y) === T.CHEESE) this.set(x, y, T.AIR);
          }
        }
      }
    }

    pickType(x, y, depth, top, dirtDepth) {
      switch (this.id) {
        case "mountain":
          if (top < 32 * SY && depth < 2) return T.SNOW;
          return depth === 0 ? T.GRASS : depth < dirtDepth ? T.DIRT : T.STONE;
        case "canyon":
          if (depth < 1) return T.DUST;
          if (depth > 16 * SY && y > 70 * SY) return T.STONE;
          return Math.floor(y / 3) % 2 ? T.CLAY : T.CLAY_LIGHT; // rock layers
        case "candy":
          if (depth < 2) return T.FROSTING;
          return Math.floor(y / 4) % 3 === 0 ? T.CREAM : T.CAKE; // layer cake
        case "moon":
          return depth < 1 ? T.RIND : T.CHEESE;
        case "volcano":
          return depth < 1 ? T.ASH : T.BASALT;
        case "bouncy":
          return T.VINYL;
        case "toys":
          return T.FLOOR;
        case "jello":
          return depth < 1 ? T.WHIP : T.JELLO;
        case "islands":
          if (top >= this.waterRow - 4) return depth < 3 ? T.SAND : T.STONE;
          return depth === 0 ? T.GRASS : depth < dirtDepth ? T.DIRT : T.STONE;
        default:
          return depth === 0 ? T.GRASS : depth < dirtDepth ? T.DIRT : T.STONE;
      }
    }

    cellAt(cx, cy) {
      if (cx < 0 || cx >= GW || cy < 0) return T.AIR;
      if (cy >= GH) return T.BEDROCK;
      return this.grid[cy * GW + cx];
    }

    solidAt(px, py) {
      return this.cellAt(Math.floor(px / CELL), Math.floor(py / CELL)) !== T.AIR;
    }

    // Height of the water or lava (pixels), 0 = none.
    get wetY() {
      return this.waterY || this.lavaY;
    }

    // Is this point in the water or in open lava? (Lava only fills holes in the ground.)
    wetAt(px, py) {
      return this.wetY > 0 && py >= this.wetY && (this.waterY > 0 || !this.solidAt(px, py));
    }

    surfaceRow(cx) {
      for (let y = 0; y < GH; y++) if (this.grid[y * GW + cx]) return y;
      return GH;
    }

    // Approximate outward surface direction at a point (used for bounces).
    normalAt(px, py) {
      const cx = Math.floor(px / CELL);
      const cy = Math.floor(py / CELL);
      let nx = 0;
      let ny = 0;
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (this.cellAt(cx + ox, cy + oy)) {
            nx -= ox;
            ny -= oy;
          }
        }
      }
      const len = Math.hypot(nx, ny);
      return len < 1e-6 ? { x: 0, y: -1 } : { x: nx / len, y: ny / len };
    }

    // Removes blocks within radius r (pixels). Returns the removed blocks.
    carve(px, py, r) {
      const removed = [];
      const scorchR = r + 10;
      const x0 = Math.max(0, Math.floor((px - scorchR) / CELL));
      const x1 = Math.min(GW - 1, Math.floor((px + scorchR) / CELL));
      const y0 = Math.max(0, Math.floor((py - scorchR) / CELL));
      const y1 = Math.min(GH - 1, Math.floor((py + scorchR) / CELL));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * GW + x;
          const t = this.grid[i];
          if (!t) continue;
          const cx = x * CELL + CELL / 2;
          const cy = y * CELL + CELL / 2;
          const d = Math.hypot(cx - px, cy - py);
          if (d <= r && t !== T.BEDROCK) {
            removed.push({ x: cx, y: cy, t });
            this.grid[i] = T.AIR;
            this.scorch[i] = 0;
          } else if (d <= scorchR) {
            const s = Math.min(1, 0.55 * (1 - (d - r) / 10));
            this.scorch[i] = Math.max(this.scorch[i], s);
          }
        }
      }
      return removed;
    }

    // Block Bomb: a mound of ground standing on (px, py). keep = boxes { x0, y0, x1, y1 }
    // (pixels) that stay empty: the air around the players. Returns true if anything was built.
    mound(px, py, rx, ry, keep) {
      const top = this.theme.top || T.GRASS;
      const fill = this.theme.fill || T.DIRT;
      const x0 = Math.max(0, Math.floor((px - rx) / CELL));
      const x1 = Math.min(GW - 1, Math.floor((px + rx) / CELL));
      let built = false;
      for (let x = x0; x <= x1; x++) {
        const cx = x * CELL + CELL / 2;
        const tall = ry * Math.sqrt(Math.max(0, 1 - ((cx - px) / rx) ** 2));
        const first = Math.max(0, Math.floor((py - tall) / CELL));
        let ground = Math.floor(py / CELL);
        for (let n = 0; n < 14 && ground < GH && !this.cellAt(x, ground); n++) ground += 1; // reach down to the slope
        let covered = false;
        for (let y = first; y < Math.min(ground, GH - 2); y++) {
          const i = y * GW + x;
          const cy = y * CELL + CELL / 2;
          if (this.grid[i] || keep.some((k) => cx > k.x0 && cx < k.x1 && cy > k.y0 && cy < k.y1)) {
            covered = true;
            continue;
          }
          this.grid[i] = covered ? fill : top;
          this.scorch[i] = 0;
          if (this.pieceAt) this.pieceAt[i] = 0;
          covered = true;
          built = true;
        }
      }
      return built;
    }

    // Removes the blocks in a rectangle (pixels), so a giant player fits. Returns how many.
    clearBox(px0, py0, px1, py1) {
      let n = 0;
      for (let y = Math.max(0, Math.floor(py0 / CELL)); y < Math.min(GH, Math.ceil(py1 / CELL)); y++) {
        for (let x = Math.max(0, Math.floor(px0 / CELL)); x < Math.min(GW, Math.ceil(px1 / CELL)); x++) {
          const i = y * GW + x;
          if (!this.grid[i] || this.grid[i] === T.BEDROCK) continue;
          this.grid[i] = T.AIR;
          this.scorch[i] = 0;
          n += 1;
        }
      }
      return n;
    }

    // Super weapons: removes every breakable block except the bottom `floor` rows and a
    // pillar of columns keepCx +/- keepHalf (where the winner stands). Returns the removed blocks.
    wipe(keepCx, keepHalf, floor) {
      const removed = [];
      for (let y = 0; y < GH - floor; y++) {
        for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          const t = this.grid[i];
          if (!t || t === T.BEDROCK || Math.abs(x - keepCx) <= keepHalf) continue;
          this.grid[i] = T.AIR;
          this.scorch[i] = 0;
          removed.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, t });
        }
      }
      this.wiped = true; // no more ghost or train
      if (this.lavaY) this.lavaY = (GH - 2) * CELL;
      return removed;
    }

    // Makes a small flat ledge for a character to stand on.
    flattenAround(cx, row) {
      const fill = this.cellAt(cx, row) || T.DIRT;
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (x < 0 || x >= GW) continue;
        for (let y = Math.max(0, row - 12); y < row; y++) this.grid[y * GW + x] = T.AIR;
        for (let y = row; y < GH; y++) {
          const i = y * GW + x;
          if (this.grid[i]) break;
          this.grid[i] = fill === T.GRASS && y > row ? T.DIRT : fill;
        }
      }
    }

    // Draws the blocks into a LW x LH canvas (shown at 2x). area = { x0, y0, x1, y1 } in block
    // units redraws just that part (much faster on phones); leave it out to redraw everything.
    render(ctx, area) {
      this.painter.render(ctx, area);
    }
  }

  // Small picture of a level (a freshly generated example) for the level menu. data: URL.
  const previews = new Map();
  function levelPreview(id) {
    if (previews.has(id)) return previews.get(id);
    const t = new Terrain(id);
    t.decorate([]);
    const cv = document.createElement("canvas");
    cv.width = LW / 2;
    cv.height = LH / 2;
    const c = cv.getContext("2d");
    c.drawImage(L.makeSky(id), 0, 0, cv.width, cv.height);
    for (const [x, y] of [[0.12, 0.2], [0.55, 0.12]]) {
      const cloud = L.makeCloud(id);
      if (cloud) c.drawImage(cloud, x * cv.width, y * cv.height, cloud.width / 2, cloud.height / 2);
    }
    c.drawImage(L.makeFar(id), 0, 0, cv.width, cv.height);
    if (t.lavaY) {
      c.fillStyle = "#ff7a2e";
      c.fillRect(0, (t.lavaY / H) * cv.height, cv.width, cv.height);
    }
    const ground = document.createElement("canvas");
    ground.width = LW;
    ground.height = LH;
    t.render(ground.getContext("2d"));
    c.drawImage(ground, 0, 0, cv.width, cv.height);
    if (t.waterY) {
      c.fillStyle = "rgba(28,122,196,0.7)";
      c.fillRect(0, (t.waterY / H) * cv.height, cv.width, cv.height);
    }
    const url = cv.toDataURL();
    previews.set(id, url);
    return url;
  }

  Object.assign(L, { W, H, CELL, THEMES, Terrain, levelPreview });
})();
