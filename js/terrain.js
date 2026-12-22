// Terrain: a grid of square blocks that can be generated in several styles
// and blown apart by explosions.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});

  // The playfield is 1152x648 pixels, built from 6x6 pixel blocks.
  const W = 1152;
  const H = 648;
  const CELL = 6;
  const GW = W / CELL; // 192 columns
  const GH = H / CELL; // 108 rows
  // Terrain shapes are designed on a 160x90 grid and scaled to the real one.
  const SX = GW / 160;
  const SY = GH / 90;

  const T = {
    AIR: 0,
    GRASS: 1,
    DIRT: 2,
    STONE: 3,
    BEDROCK: 4, // bottom rows, can't be destroyed
    SAND: 5,
    SNOW: 6,
    CLAY: 7,
    CLAY_LIGHT: 8,
    BRICK: 9,
    FROSTING: 10,
    CAKE: 11,
    CREAM: 12,
    CHEESE: 13,
    RIND: 14,
  };

  // Base RGB color for each block type (indexed by type number).
  const BASE = [
    null,
    [94, 178, 72], // grass
    [139, 99, 64], // dirt
    [122, 125, 136], // stone
    [50, 48, 60], // bedrock
    [226, 203, 140], // sand
    [238, 244, 252], // snow
    [181, 92, 60], // clay
    [214, 140, 88], // light clay
    [168, 162, 158], // castle brick
    [244, 143, 177], // pink frosting
    [125, 78, 55], // chocolate cake
    [250, 236, 210], // cream filling
    [252, 211, 77], // cheese
    [222, 165, 40], // cheese rind
  ];

  // Levels. sun = sun position on a 960x540 design screen. gravity = multiplier (1 = normal).
  const THEMES = {
    hills: {
      name: "Rolling Hills",
      desc: "Gentle green hills. A good place to start.",
      sky: ["#5aaef0", "#d4f0ff"],
      far: ["#a9dbb2", "#86c697"],
      sun: [780, 90],
    },
    mountain: {
      name: "Big Mountain",
      desc: "A huge peak in the middle. Lob over it!",
      sky: ["#3f84d8", "#dcecff"],
      far: ["#bccbe2", "#9cb0cf"],
      sun: [150, 80],
    },
    canyon: {
      name: "Canyon",
      desc: "Two cliffs and a deep canyon between them.",
      sky: ["#ef8354", "#ffe3ad"],
      far: ["#eab08a", "#d48a6c"],
      sun: [480, 170],
    },
    islands: {
      name: "Islands",
      desc: "Little islands in the sea. Don't fall in!",
      sky: ["#38b2e6", "#cdf6ff"],
      far: ["#93dbd3", "#73c8c2"],
      sun: [820, 70],
      waterRow: 66,
    },
    caves: {
      name: "Underground Caves",
      desc: "You start underground. Dig your way out!",
      sky: ["#56688a", "#b4c2d6"],
      far: ["#8592ab", "#6d7a94"],
      sun: [800, 70],
      backWall: true,
    },
    castle: {
      name: "Castle Siege",
      desc: "Each player hides in a castle. Knock down the walls!",
      sky: ["#6aa7e0", "#e5f2ff"],
      far: ["#9fc7a8", "#7fb08b"],
      sun: [170, 80],
    },
    wall: {
      name: "The Great Wall",
      desc: "A giant wall in the middle. Over it or through it?",
      sky: ["#5aa0d8", "#f3f0e4"],
      far: ["#d3c4a3", "#bba98a"],
      sun: [800, 70],
    },
    candy: {
      name: "Candy Land",
      desc: "Cake, frosting and sprinkles. Delicious destruction!",
      sky: ["#f9a8d4", "#fdeef6"],
      far: ["#d8c7fe", "#b9a2f8"],
      sun: [800, 90],
    },
    moon: {
      name: "Cheese Moon",
      desc: "Low gravity! Shots float in big, slow arcs.",
      sky: ["#070b1f", "#25295a"],
      far: ["#4b5068", "#383c52"],
      sun: [190, 90],
      earth: true,
      stars: true,
      gravity: 0.5,
      backWall: true,
    },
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

  function rgb(base, k) {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${c(base[0])},${c(base[1])},${c(base[2])})`;
  }

  class Terrain {
    constructor(id) {
      this.id = id;
      this.theme = THEMES[id];
      this.waterRow = this.theme.waterRow ? Math.round(this.theme.waterRow * SY) : 0;
      this.waterY = this.waterRow * CELL; // 0 means "no water"
      this.grid = new Uint8Array(GW * GH);
      this.noise = new Float32Array(GW * GH); // fixed per-block shading
      this.scorch = new Float32Array(GW * GH); // darkening near craters

      this.spawns = null; // fixed player spots, for levels that need them
      const heights = makeHeights(id);
      for (let x = 0; x < GW; x++) {
        const dirtDepth = 3 + Math.floor(Math.random() * 3);
        const top = heights[x];
        for (let y = 0; y < GH; y++) {
          const i = y * GW + x;
          this.noise[i] = Math.random() * 2 - 1;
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
          if (depth < 1) return T.CLAY_LIGHT;
          if (depth > 16 * SY && y > 70 * SY) return T.STONE;
          return Math.floor(y / 3) % 2 ? T.CLAY : T.CLAY_LIGHT; // rock layers
        case "candy":
          if (depth < 2) return T.FROSTING;
          return Math.floor(y / 4) % 3 === 0 ? T.CREAM : T.CAKE; // layer cake
        case "moon":
          return depth < 1 ? T.RIND : T.CHEESE;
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

    // Draws the blocks with simple shading so the terrain reads as 3D-ish blocks.
    // area = { x0, y0, x1, y1 } in block units redraws just that part (much faster on
    // phones); leave it out to redraw everything.
    render(ctx, area) {
      const g = this.grid;
      const x0 = area ? Math.max(0, area.x0) : 0;
      const y0 = area ? Math.max(0, area.y0) : 0;
      const x1 = area ? Math.min(GW - 1, area.x1) : GW - 1;
      const y1 = area ? Math.min(GH - 1, area.y1) : GH - 1;
      ctx.clearRect(x0 * CELL, y0 * CELL, (x1 - x0 + 1) * CELL, (y1 - y0 + 1) * CELL);
      // One extra row below: its grass tufts reach up into the cleared area.
      for (let y = y0; y <= Math.min(GH - 1, y1 + 1); y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * GW + x;
          const t = g[i];
          if (!t) {
            if (this.back && this.back[i]) {
              ctx.fillStyle = rgb(BASE[this.back[i]], 0.32 + this.noise[i] * 0.03);
              ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
            }
            continue;
          }
          const base = BASE[t];
          const n = this.noise[i];
          const k = (1 + n * 0.06 - (y / GH) * 0.1) * (1 - this.scorch[i] * 0.55);
          const px = x * CELL;
          const py = y * CELL;
          const up = y > 0 ? g[i - GW] : 0;
          const down = y < GH - 1 ? g[i + GW] : 1;
          const left = x > 0 ? g[i - 1] : 1;
          const right = x < GW - 1 ? g[i + 1] : 1;

          ctx.fillStyle = rgb(base, k);
          ctx.fillRect(px, py, CELL, CELL);
          if (!up) {
            ctx.fillStyle = rgb(base, k * 1.22);
            ctx.fillRect(px, py, CELL, 2);
          }
          // Faint block grid lines.
          ctx.fillStyle = "rgba(0,0,0,0.10)";
          ctx.fillRect(px, py + CELL - 1, CELL, 1);
          ctx.fillRect(px + CELL - 1, py, 1, CELL);
          if (!left) {
            ctx.fillStyle = "rgba(255,255,255,0.10)";
            ctx.fillRect(px, py, 1, CELL);
          }
          if (!right) {
            ctx.fillStyle = "rgba(0,0,0,0.18)";
            ctx.fillRect(px + CELL - 1, py, 1, CELL);
          }
          if (!down) {
            ctx.fillStyle = "rgba(0,0,0,0.30)";
            ctx.fillRect(px, py + CELL - 1, CELL, 1);
          }
          if (t === T.BRICK) {
            // Staggered mortar lines make it read as bricks.
            ctx.fillStyle = "rgba(60,50,45,0.35)";
            ctx.fillRect(px, py + CELL - 1, CELL, 1);
            if ((x + y) % 2 === 0) ctx.fillRect(px + CELL - 1, py, 1, CELL);
          }
          if (t === T.FROSTING && !up) {
            const sprinkle = ["#fde047", "#60a5fa", "#4ade80", "#ffffff", "#f87171"][Math.floor((n + 1) * 2.49)];
            ctx.fillStyle = sprinkle;
            ctx.fillRect(px + 1 + Math.floor((n + 1) * 1.5), py + 1, 2, 1);
          }
          if (t === T.STONE && n > 0.7) {
            ctx.fillStyle = rgb(base, k * 0.75);
            ctx.fillRect(px + 2, py + 2, 2, 2);
          }
          if (t === T.GRASS && !up) {
            if (n > 0.2) {
              ctx.fillStyle = rgb(base, k * 1.15);
              ctx.fillRect(px + 1, py - 2, 1, 2);
              ctx.fillRect(px + 4, py - 3, 1, 3);
            } else if (n < -0.85) {
              ctx.fillStyle = n < -0.93 ? "#f87171" : "#fde047";
              ctx.fillRect(px + 2, py - 3, 2, 2);
            }
          }
        }
      }
    }
  }

  // Small picture of a level (a freshly generated example) for the level menu. data: URL.
  const previews = new Map();
  function levelPreview(id) {
    if (previews.has(id)) return previews.get(id);
    const th = THEMES[id];
    const t = new Terrain(id);
    const ground = document.createElement("canvas");
    ground.width = W;
    ground.height = H;
    t.render(ground.getContext("2d"));
    const cv = document.createElement("canvas");
    cv.width = 288;
    cv.height = 162;
    const c = cv.getContext("2d");
    const g = c.createLinearGradient(0, 0, 0, cv.height);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(1, th.sky[1]);
    c.fillStyle = g;
    c.fillRect(0, 0, cv.width, cv.height);
    if (th.stars) {
      c.fillStyle = "#ffffff";
      for (let i = 0; i < 40; i++) c.fillRect(Math.floor(rand(0, 288)), Math.floor(rand(0, 90)), 1, 1);
    }
    c.drawImage(ground, 0, 0, cv.width, cv.height);
    if (t.waterY) {
      c.fillStyle = "rgba(28,110,196,0.7)";
      c.fillRect(0, (t.waterY / H) * cv.height, cv.width, cv.height);
    }
    const url = cv.toDataURL();
    previews.set(id, url);
    return url;
  }

  Object.assign(L, { W, H, CELL, GW, GH, T, BASE, THEMES, Terrain, levelPreview });
})();
