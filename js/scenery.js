// How the levels look: storybook pixel art, drawn in code (no image files).
// Everything here works on a half-size picture (LW x LH, 3 pixels per block), shown at 2x,
// so its pixels are the same size as the characters'.
//
// For each level a LOOK says how to draw the sky, the far background, the ground
// (`ground`, by block type), the edge that grows on top (`caps`), what stands on it
// (`props`) and what is buried in it (`junk`).
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});

  // Playfield size in blocks and in half-size pixels. (terrain.js uses the same grid.)
  const GW = 192;
  const GH = 108;
  const C = 3;
  const LW = GW * C;
  const LH = GH * C;

  // Block types.
  const T = {
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3,
    BEDROCK: 4, // bottom rows, can't be destroyed
    SAND: 5, SNOW: 6, CLAY: 7, CLAY_LIGHT: 8, BRICK: 9, FROSTING: 10, CAKE: 11, CREAM: 12, CHEESE: 13, RIND: 14,
    DUST: 15, BASALT: 16, ASH: 17, VINYL: 18, JELLO: 19, WHIP: 20, FLOOR: 21, RUG: 22,
    TOY: 23, DOMINO: 24, MATTRESS: 25, BEDWOOD: 26,
  };

  // ---------- Small helpers ----------

  const hash = (x, y) => {
    let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (t) => t * t * (3 - 2 * t);
  // Smooth noise 0..1. wrap = repeat every that many units across (for backgrounds that tile).
  function noise(x, y, wrap) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = smooth(x - xi);
    const v = smooth(y - yi);
    const a = wrap ? ((xi % wrap) + wrap) % wrap : xi;
    const b = wrap ? (a + 1) % wrap : xi + 1;
    return lerp(lerp(hash(a, yi), hash(b, yi), u), lerp(hash(a, yi + 1), hash(b, yi + 1), u), v);
  }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const cols = (...list) => list.map(hex);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  // Picks a color from a list (v = 0..1), with a dotted blend between neighbors.
  const ramp = (list, v, x, y) => list[clamp(Math.floor(v * (list.length - 1) + dither(x, y)), 0, list.length - 1)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const WHITE = [255, 255, 255];
  const WARM = [255, 220, 175];

  // A small picture we can set pixels in.
  class Pic {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.img = new ImageData(w, h);
      this.d = this.img.data;
    }
    put(x, y, c, a = 1) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = (y * this.w + x) * 4;
      const d = this.d;
      if (a >= 1 || !d[i + 3]) {
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
        d[i + 3] = a >= 1 ? 255 : 255 * a;
      } else {
        d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
      }
    }
    rect(x, y, w, h, c, a) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, a);
    }
    // Shaded, slightly rough ball: c = [light, mid, dark, outline].
    ball(cx, cy, r, c, seed = 0, rough = 2.4) {
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          const d = Math.hypot(x, y) + (hash(((x + 60) >> 1) + seed, (y + 60) >> 1) - 0.5) * rough;
          if (d > r) continue;
          const s = (-y - x * 0.5) / r + (hash(x + seed * 7, y) - 0.5) * 0.5 * (rough / 2.4);
          this.put(cx + x, cy + y, c[d > r - 1.2 ? 3 : s > 0.45 ? 0 : s > -0.25 ? 1 : 2]);
        }
      }
    }
    // Pixel map: one letter per pixel, "." = empty.
    map(rows, pal, x0, y0, flip) {
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const c = pal[row[flip ? row.length - 1 - x : x]];
          if (c) this.put(x0 + x, y0 + y, c);
        }
      });
    }
    canvas() {
      const cv = document.createElement("canvas");
      cv.width = this.w;
      cv.height = this.h;
      cv.getContext("2d").putImageData(this.img, 0, 0);
      return cv;
    }
  }

  // ---------- Things buried in the ground ----------

  const P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hex(v)]));
  const JUNK = {
    floppy: [["kkkkkkkkkkk.", "kbbssssbbbkk", "kbbssskbbbbk", "kbbssskbbbbk", "kbbssssbbbbk", "kbbbbbbbbbbk", "kbwwwwwwwwbk", "kbwggggggwbk", "kbwwwwwwwwbk", "kbwgggggwwbk", "kbwwwwwwwwbk", "kkkkkkkkkkkk"], P({ k: "#1c2340", b: "#3f63c9", s: "#c3cbd8", w: "#f4f1e6", g: "#a3a9b8" })],
    tape: [["kkkkkkkkkkkkkkkk", "kooooooooooooook", "kowwwwwwwwwwwwok", "kowrrrrrrrrrrwok", "kowkkkkkkkkkkwok", "kowkwkddddkwkwok", "kowkkkkkkkkkkwok", "kowwwwwwwwwwwwok", "koooggggggggoook", "kkkkkkkkkkkkkkkk"], P({ k: "#2a1c2b", o: "#e39a3b", w: "#fbf0d2", r: "#d9503f", d: "#7d5a4c", g: "#b87327" })],
    shell: [["....kkkkkk....", "..kkwwwwwwkk..", ".kwwkkkkkkwwk.", ".kwkwwwwwwkwk.", "kwkwwkkkkwwkwk", "kwkwkwwwwkwkwk", "kwkwkwkkwkwkwk", "kwkwkwwkwkwkwk", "kwkwwkkkwkwwk.", ".kwkwwwwkkwk..", ".kwwkkkkwwwk..", "..kkwwwwwkk...", "....kkkkk....."], P({ k: "#7b5a49", w: "#ecd9b4" })],
    bone: [[".kk........kk.", "kwwk......kwwk", "kwwwkkkkkkwwwk", ".kwwwwwwwwwwk.", ".kwwwwwwwwwwk.", "kwwwkkkkkkwwwk", "kwwk......kwwk", ".kk........kk."], P({ k: "#6b4a40", w: "#f3e6c8" })],
    pad: [["kkkkkkkkkkkkkkkkkk", "kggggggggggggggggk", "kgkkkkkkkkkkkkkkgk", "kgkkgkkkkkkkkkkkgk", "kgkgggkkggkkrkrkgk", "kgkkgkkkkkkkrkrkgk", "kgkkkkkkkkkkkkkkgk", "kggggggggggggggggk", "kkkkkkkkkkkkkkkkkk"], P({ k: "#25222d", g: "#c9c4ba", r: "#d8433e" })],
    phone: [["....kk", "....kk", "kkkkkk", "kssssk", "kggggk", "kggggk", "kssssk", "kwswsk", "kswswk", "kwswsk", "kswswk", "kkkkkk"], P({ k: "#22273a", s: "#5d6b92", g: "#9fd36a", w: "#e8ecf5" })],
    skull: [["..kkkkkkkk..", ".kwwwwwwwwk.", "kwwwwwwwwwwk", "kwkkwwwwkkwk", "kwkkkwwkkkwk", "kwwkkwwkkwwk", "kwwwwkkwwwwk", ".kwwwwwwwwk.", "..kwkwwkwk..", "..kwkwwkwk..", "...kkkkkk..."], P({ k: "#4a3b52", w: "#efe6d6" })],
    gem: [["...k......", "..kck...k.", "..kclk.kck", ".kcclk.kck", ".kccllkccl", "kccclkkccl", "kccclkccll", ".kkkkkkkk."], P({ k: "#1b4a62", c: "#4fe0d8", l: "#c8fff6" })],
    ruby: [["...k......", "..kck...k.", "..kclk.kck", ".kcclk.kck", ".kccllkccl", "kccclkkccl", "kccclkccll", ".kkkkkkkk."], P({ k: "#6b1f3a", c: "#ff6d4a", l: "#ffd27a" })],
    cookie: [["...kkkkkk...", ".kkoooooohk.", ".koooddoook.", "kooooddooook", "kodooooooook", "kodoooooddok", "koooooooddok", "kooooddooook", ".koooddoook.", ".kkoooooosk.", "...kkkkkk..."], P({ k: "#7a4420", o: "#e8ae62", h: "#ffd999", s: "#c4833f", d: "#5a2d20" })],
    gummy: [[".kk....kk.", "kggk..kggk", "kggkkkkggk", ".kgggggglk", ".kgkggkglk", ".kggggglk.", "kkggggglkk", "kgggggggllk", ".kkggggkk.", ".kgggggglk", ".kggkkgglk", "..kk..kk.."], P({ k: "#9c2140", g: "#ff5d7c", l: "#ffb3c2" })],
    fish: [["...kkkkkk...kk", ".kkooooookk.ok", "kowkoowoooookk", "kokkoowooooook", "kooooowoooookk", ".kkooooookk.ok", "...kkkkkk...kk"], P({ k: "#7a3410", o: "#ff9a3d", w: "#fff3dc" })],
    marble: [["..kkkkk..", ".kbbbbbk.", "kbwwbbbbk", "kbwbbyybk", "kbbbyyybk", "kbbyyybbk", "kbyybbbbk", ".kbbbbbk.", "..kkkkk.."], P({ k: "#23406e", b: "#5ab4ee", w: "#ffffff", y: "#ffd34d" })],
    berry: [["...ggg....", "..ggggg...", ".krrgrrrk.", "krrrrrwrrk", "krwrrrrrrk", "krrrrwrrrk", ".krrrrrrk.", ".krwrrrrk.", "..krrrrk..", "...kkkk..."], P({ k: "#8a1230", r: "#ff4a5e", w: "#ffd9a0", g: "#4faa3d" })],
    ghosty: [["...kkkkk...", "..kwwwwwk..", ".kwwwwwwwk.", ".kwkkwkkwk.", ".kwkkwkkwk.", ".kwwwwwwwk.", ".kwwkkwwwk.", ".kwwwwwwwk.", ".kwkwwkwwk.", "..k.kk.kk.."], P({ k: "#57507e", w: "#e9e6ff" })],
  };

  // ---------- Things standing on the ground ----------
  // Each returns { pic, bx }: bx is the picture's column that stands on the spot; its bottom
  // row sits just above the ground.

  const LEAF = cols("#a6e35f", "#5fbf4a", "#2f8f4b", "#1d5b45");
  const BLOSSOM = cols("#ffd3e1", "#f59dbd", "#d46a99", "#8a3d6b");
  const FALL = [cols("#ffd96a", "#f2a33a", "#cf6f2a", "#7d3b26"), cols("#ff9d5c", "#e2603a", "#b03d34", "#6b2532"), cols("#ffe27a", "#dcb23c", "#a37c2c", "#5e4a26")];
  const BARK = cols("#a8703f", "#855231", "#5b3627");

  function roundTree(palette, s) {
    const r = Math.round(12 * s);
    const ht = Math.round(18 * s);
    const pic = new Pic(r * 4 + 6, ht + r * 2 + 6);
    const bx = r * 2 + 3;
    const by = pic.h - 1;
    for (let y = by - ht; y <= by; y++) {
      for (let o = -2; o <= 2; o++) pic.put(bx + o + (y > by - 2 ? Math.sign(o) : 0), y, BARK[o < -1 ? 0 : o < 1 ? 1 : 2]);
    }
    const seed = Math.floor(rand(0, 999));
    pic.ball(bx - Math.round(r * 0.6), by - ht - Math.round(r * 0.2), Math.round(r * 0.75), palette, seed);
    pic.ball(bx + Math.round(r * 0.65), by - ht - Math.round(r * 0.15), Math.round(r * 0.7), palette, seed + 9);
    pic.ball(bx, by - ht - Math.round(r * 0.7), r, palette, seed + 20);
    return { pic, bx };
  }

  function pine(palette, s, snowy) {
    const h = Math.round(38 * s);
    const w = Math.round(12 * s);
    const pic = new Pic(w * 2 + 3, h + 2);
    const bx = w + 1;
    pic.rect(bx - 1, h - 6, 3, 8, BARK[2]);
    for (let y = 0; y < h - 5; y++) {
      const tier = Math.max(8, Math.round(h / 4));
      const half = Math.min(w, (Math.floor(y / tier) * 0.7 + (y % tier) / tier + 0.12) * w * 0.38 + 0.8);
      for (let x = -Math.floor(half); x <= half; x++) {
        const edge = Math.abs(x) > half - 1.4 || y % tier === tier - 1;
        let c = palette[edge ? 3 : x < -half * 0.3 ? 0 : x < half * 0.35 ? 1 : 2];
        if (snowy && y % tier < tier * 0.45 && hash(x + 40, y) > 0.2) c = x < half * 0.3 ? [246, 251, 255] : [200, 220, 240];
        pic.put(bx + x, y, c);
      }
    }
    return { pic, bx };
  }

  function cactus(s) {
    const g = cols("#8fc76a", "#4f9a58", "#2c6650");
    const h = Math.round(26 * s);
    const pic = new Pic(23, h + 5);
    const bx = 11;
    const col = (cx, y0, y1, r) => {
      for (let y = y0; y <= y1; y++) {
        for (let o = -r; o <= r; o++) {
          if (y === y0 && Math.abs(o) === r) continue;
          pic.put(cx + o, y, Math.abs(o) === r ? g[2] : o < 0 ? g[0] : g[1]);
        }
      }
    };
    const b = pic.h - 1;
    col(bx, b - h, b, 3);
    const arm = (side, lo, hi) => {
      col(bx + side * 7, b - Math.round(h * hi), b - Math.round(h * lo), 2);
      for (let o = 3; o < 7; o++) for (let k = 0; k < 4; k++) pic.put(bx + side * o, b - Math.round(h * lo) + k - 2, g[k === 3 ? 2 : 1]);
    };
    arm(-1, 0.38, 0.72);
    arm(1, 0.55, 0.9);
    if (Math.random() < 0.6) pic.ball(bx, b - h - 1, 2, BLOSSOM, 3);
    return { pic, bx };
  }

  function palm(s) {
    const h = Math.round(36 * s);
    const pic = new Pic(46, h + 14);
    const bx = 23;
    const lean = Math.random() < 0.5 ? -1 : 1;
    let tx = bx;
    for (let k = 0; k <= h; k++) {
      tx = bx + Math.round(lean * 7 * (k / h) ** 2);
      const y = pic.h - 1 - k;
      const ring = k % 4 === 0;
      pic.put(tx - 1, y, ring ? BARK[2] : BARK[0]);
      pic.put(tx, y, ring ? BARK[2] : BARK[1]);
      pic.put(tx + 1, y, BARK[2]);
    }
    const ty = pic.h - 1 - h;
    for (const [dx, up, len] of [[-1, 0.9, 15], [1, 0.9, 15], [-1, 0.25, 17], [1, 0.25, 17], [-1, 1.7, 9], [1, 1.7, 9]]) {
      for (let k = 0; k <= len; k++) {
        const y = ty - up * k * 0.55 + (k * k) / (len * 1.35);
        for (let w = 0; w < 4 - Math.floor(k / 6); w++) pic.put(tx + dx * k, y + w, LEAF[w === 0 ? 0 : w === 1 ? 1 : 2 + (k & 1)]);
      }
    }
    pic.ball(tx - 2, ty + 3, 2, cols("#c98a4a", "#96592c", "#6b3b20", "#4a2817"), 1, 0.5);
    pic.ball(tx + 3, ty + 3, 2, cols("#c98a4a", "#96592c", "#6b3b20", "#4a2817"), 2, 0.5);
    return { pic, bx };
  }

  function deadTree(s, c) {
    const h = Math.round(34 * s);
    const pic = new Pic(44, h + 10);
    const bx = 22;
    const branch = (x, y, a, len, w) => {
      for (let k = 0; k < len; k++) {
        x += Math.cos(a);
        y += Math.sin(a);
        a += rand(-0.12, 0.12);
        for (let o = 0; o < w; o++) pic.put(x + o, y, c[o === 0 ? 0 : o < w - 1 ? 1 : 2]);
        if (k > len * 0.45 && w > 1 && k % 5 === 0) branch(x, y, a + (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.1), len * 0.5, w - 1);
      }
    };
    branch(bx - 1, pic.h, -Math.PI / 2, h * 0.9, 4);
    return { pic, bx };
  }

  function lollipop(s) {
    const r = Math.round(9 * s);
    const h = Math.round(20 * s);
    const pic = new Pic(r * 2 + 3, h + r * 2 + 1);
    const bx = r + 1;
    pic.rect(bx - 1, r * 2, 2, h + 1, [255, 250, 240]);
    pic.rect(bx + 1, r * 2, 1, h + 1, [222, 196, 214]);
    const a = pick([cols("#ff5d8f", "#fff0f6"), cols("#6fd3ff", "#f3fcff"), cols("#ffb83d", "#fff7dc"), cols("#8fe07a", "#f6fff0")]);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d > r) continue;
        const swirl = Math.floor(((Math.atan2(y, x) / Math.PI) * 3 + d * 0.42 + 20) % 2);
        pic.put(bx + x, r + y, d > r - 1 ? mix(a[0], [90, 20, 70], 0.45) : x + y < -r * 0.8 ? mix(a[swirl], WHITE, 0.4) : a[swirl]);
      }
    }
    return { pic, bx };
  }

  function candyCane(s) {
    const h = Math.round(24 * s);
    const pic = new Pic(16, h + 6);
    const dot = (x, y, k) => {
      const red = Math.floor(k / 4) % 2;
      pic.put(x - 1, y, red ? [255, 120, 130] : WHITE);
      pic.put(x, y, red ? [232, 60, 80] : [246, 236, 244]);
      pic.put(x + 1, y, red ? [180, 36, 66] : [216, 196, 214]);
    };
    for (let k = 0; k < h; k++) dot(4, pic.h - 1 - k, k);
    for (let k = 0; k < 14; k++) {
      const a = Math.PI + (k / 13) * Math.PI;
      dot(4 + 5 + Math.cos(a) * 5, pic.h - h + Math.sin(a) * 5, h + k * 1.2);
    }
    return { pic, bx: 4 };
  }

  function gravestone() {
    const pic = new Pic(16, 19);
    const g = cols("#b7b2c9", "#8d88a6", "#645f80", "#3a3553");
    const cross = Math.random() < 0.35;
    if (cross) {
      pic.rect(6, 0, 5, 19, g[1]); pic.rect(1, 5, 14, 5, g[1]);
      pic.rect(6, 0, 1, 19, g[0]); pic.rect(1, 5, 14, 1, g[0]); pic.rect(10, 0, 1, 19, g[3]); pic.rect(1, 9, 5, 1, g[3]); pic.rect(11, 9, 4, 1, g[3]);
    } else {
      for (let y = 0; y < 19; y++) {
        const half = y < 6 ? Math.sqrt(Math.max(0, 49 - (6.5 - y) ** 2)) : 7;
        for (let x = -Math.floor(half); x <= half; x++) pic.put(8 + x, y, g[Math.abs(x) >= Math.floor(half) ? 3 : x < -half * 0.5 ? 0 : hash(x, y) > 0.9 ? 2 : 1]);
      }
      pic.map(["kk.k.kk", "k.k.k.k", "kk..kkk", "k.k.k..", "k.k.k.."], { k: g[3] }, 5, 6);
    }
    return { pic, bx: 8 };
  }

  function pumpkin(s) {
    const r = Math.round(7 * s);
    const pic = new Pic(r * 2 + 5, r * 2 + 2);
    const c = cols("#ffb45a", "#f0852d", "#c25a22", "#6e2d1c");
    for (let y = -r; y <= r; y++) {
      for (let x = -r - 2; x <= r + 2; x++) {
        const d = Math.hypot(x / (r + 2), y / r);
        if (d > 1) continue;
        pic.put(r + 2 + x, r + 1 + y, c[d > 0.86 ? 3 : Math.abs(x) % 4 === 3 ? 2 : x < 0 ? 0 : 1]);
      }
    }
    pic.rect(r + 2, 0, 2, 3, [86, 122, 60]);
    pic.map(["y...y", "yy.yy", ".....", "y.y.y", "yyyyy"], { y: [255, 236, 110] }, r, r - 1);
    return { pic, bx: r + 2 };
  }

  function flagPole(c, h = 26) {
    const pic = new Pic(20, h);
    pic.rect(1, 0, 2, h, [214, 206, 196]);
    pic.rect(2, 0, 1, h, [128, 116, 120]);
    for (let x = 0; x < 15; x++) {
      const y0 = 2 + Math.round(Math.sin(x * 0.55) * 1.3);
      const half = 9 - Math.floor(x * 0.32);
      for (let y = 0; y < half; y++) pic.put(3 + x, y0 + y + Math.floor(x * 0.16), y === 0 ? mix(c, WHITE, 0.35) : y === half - 1 ? mix(c, [30, 10, 40], 0.4) : c);
    }
    return { pic, bx: 2 };
  }

  function whipSwirl() {
    const pic = new Pic(19, 20);
    const w = cols("#ffffff", "#f7efe6", "#e2d2cf", "#b99fae");
    for (const [y, r] of [[15, 9], [11, 7], [8, 5]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let x = -r; x <= r; x++) {
          const d = Math.hypot(x / r, dy / 4);
          if (d <= 1) pic.put(9 + x, y + dy, w[d > 0.85 ? 3 : dy < -1 ? 0 : dy < 2 ? 1 : 2]);
        }
      }
    }
    pic.ball(9, 3, 3, cols("#ff9aa8", "#ee2f4c", "#b3183a", "#6d0f2c"), 1, 0.4);
    return { pic, bx: 9 };
  }

  function teddy() {
    const pic = new Pic(22, 26);
    const f = cols("#d9a066", "#b9783f", "#8c5530", "#573220");
    pic.ball(6, 4, 3, f, 1, 0.6); pic.ball(16, 4, 3, f, 2, 0.6);
    pic.ball(4, 15, 3, f, 3, 0.6); pic.ball(18, 15, 3, f, 4, 0.6);
    pic.ball(11, 18, 7, f, 5, 0.6);
    pic.ball(5, 23, 3, f, 6, 0.6); pic.ball(17, 23, 3, f, 7, 0.6);
    pic.ball(11, 7, 6, f, 8, 0.6);
    pic.ball(11, 9, 2, cols("#f7dcb0", "#eec793", "#d9a970", "#d9a970"), 9, 0.3);
    pic.rect(8, 6, 1, 2, [40, 24, 30]); pic.rect(13, 6, 1, 2, [40, 24, 30]); pic.rect(10, 8, 3, 1, [40, 24, 30]);
    pic.rect(8, 13, 7, 2, [226, 64, 80]);
    return { pic, bx: 11 };
  }

  function beachBall() {
    const pic = new Pic(19, 19);
    const c = cols("#f2545b", "#fff6e6", "#3d9be9", "#ffd34d");
    for (let y = -9; y <= 9; y++) {
      for (let x = -9; x <= 9; x++) {
        const d = Math.hypot(x, y);
        if (d > 9) continue;
        const seg = Math.floor(((Math.atan2(y + 4, x - 2) + Math.PI) / (Math.PI * 2)) * 6) % 4;
        pic.put(9 + x, 9 + y, d > 8 ? [66, 44, 82] : x + y < -7 ? WHITE : x + y > 7 ? mix(c[seg], [40, 20, 70], 0.25) : c[seg]);
      }
    }
    return { pic, bx: 9 };
  }

  function lander() {
    const pic = new Pic(26, 26);
    pic.rect(8, 2, 10, 9, [214, 219, 232]); pic.rect(8, 2, 2, 9, WHITE); pic.rect(16, 2, 2, 9, [146, 152, 178]);
    pic.rect(11, 5, 4, 4, [70, 160, 220]); pic.rect(12, 0, 1, 2, [230, 80, 70]);
    pic.rect(4, 11, 18, 7, [232, 178, 64]); pic.rect(4, 11, 18, 1, [255, 226, 130]); pic.rect(4, 17, 18, 1, [160, 104, 40]);
    for (let k = 0; k < 8; k++) { pic.put(5 - k * 0.5, 18 + k, [170, 176, 198]); pic.put(20 + k * 0.5, 18 + k, [170, 176, 198]); pic.put(6 - k * 0.5, 18 + k, [120, 126, 152]); pic.put(19 + k * 0.5, 18 + k, [120, 126, 152]); }
    pic.rect(0, 25, 4, 1, [214, 219, 232]); pic.rect(22, 25, 4, 1, [214, 219, 232]);
    return { pic, bx: 13 };
  }

  function boulder(c) {
    const r = Math.round(rand(4, 7));
    const pic = new Pic(r * 2 + 1, r * 2 - 1);
    pic.ball(r, r, r, c, Math.floor(rand(0, 99)), 1.6);
    return { pic, bx: r };
  }

  // ---------- Ground textures ----------
  // Each takes (x, y, d): half-size pixel position, and depth below the original surface.

  // Packed earth: smooth near the top, rounded stones farther down.
  function earth(palette, outline, stony = 1) {
    return (x, y, d) => {
      const s = 11;
      const gx = Math.floor(x / s);
      const gy = Math.floor(y / s);
      let f1 = 99, f2 = 99, id = 0, dx = 0, dy = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const px = (gx + ox + 0.15 + 0.7 * hash(gx + ox, gy + oy)) * s;
          const py = (gy + oy + 0.15 + 0.7 * hash(gx + ox + 99, gy + oy)) * s;
          const q = Math.hypot(x - px, (y - py) * 1.25);
          if (q < f1) {
            f2 = f1; f1 = q; id = hash(gx + ox + 7, gy + oy + 7); dx = x - px; dy = y - py;
          } else if (q < f2) f2 = q;
        }
      }
      const deep = d + 7 * Math.sin(x * 0.05) + 4 * Math.sin(x * 0.13);
      let col = ramp(palette, clamp(deep / 190, 0, 0.85), x, y);
      if (id < 0.25 + stony * clamp((deep - 34) / 60, 0, 1) * 0.75) {
        if (f2 - f1 < 1.6) col = mix(col, outline, 0.32);
        else if (dx + dy * 1.4 < -3.2) col = mix(col, WARM, 0.15 + 0.06 * id);
        else if (dx + dy > 4) col = mix(col, outline, 0.14);
      } else if (hash(x >> 1, y >> 1) > 0.955) col = mix(col, WARM, 0.25);
      return col;
    };
  }

  function strata(palette, outline) {
    return (x, y) => {
      const b = (y + 5 * Math.sin(x * 0.02) + 2.5 * Math.sin(x * 0.09)) / 9;
      const k = Math.floor(b);
      const f = b - k;
      let col = ramp(palette, clamp(clamp((y - 100) / 300, 0, 0.75) + (hash(k, 3) - 0.5) * 0.42 + 0.12, 0, 1), x, y);
      if (f < 0.14) col = mix(col, [255, 214, 150], 0.35);
      if (f > 0.88) col = mix(col, outline, 0.35);
      if (hash(Math.floor(x / 3) + 900, k) > 0.965) col = mix(col, outline, 0.28);
      return col;
    };
  }

  function bricks(palette) {
    return (x, y) => {
      const row = Math.floor(y / 6);
      const bx = x + (row % 2) * 6;
      const ix = bx % 12;
      const iy = y % 6;
      if (iy === 5 || ix === 11) return palette[3];
      const n = hash(Math.floor(bx / 12), row);
      const col = mix(palette[1], n > 0.5 ? palette[0] : palette[2], Math.abs(n - 0.5) * 0.9);
      if (iy === 0 || ix === 0) return mix(col, WHITE, 0.22);
      if (iy === 4 || ix === 10) return mix(col, palette[3], 0.35);
      return hash(x, y) > 0.94 ? mix(col, palette[3], 0.25) : col;
    };
  }

  function cake(crumb, chip) {
    return (x, y) => {
      let c = ramp(crumb, clamp(noise(x * 0.14, y * 0.14) * 0.8 + (hash(x, y) - 0.5) * 0.35, 0, 1), x, y);
      if (hash(x >> 1, y >> 1) > 0.965) c = chip;
      return c;
    };
  }

  const cream = (palette) => (x, y) => ramp(palette, clamp(0.25 + 0.5 * noise(x * 0.09, y * 0.3) + (y % 12) / 40, 0, 1), x, y);

  function cheese(palette) {
    return (x, y, d) => {
      const s = 15;
      const gx = Math.floor(x / s);
      const gy = Math.floor(y / s);
      let c = ramp(palette, clamp(d / 260 + 0.12 * noise(x * 0.06, y * 0.06), 0, 0.8), x, y);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const r = 1.5 + 4 * hash(gx + ox + 31, gy + oy);
          const q = Math.hypot(x - (gx + ox + hash(gx + ox, gy + oy)) * s, y - (gy + oy + hash(gx + ox + 77, gy + oy)) * s);
          if (q < r) c = mix(c, palette[3], y < (gy + oy + hash(gx + ox + 77, gy + oy)) * s ? 0.75 : 0.4); // dimples, lighter than real holes
          else if (q < r + 1) c = mix(c, WHITE, 0.25);
        }
      }
      return c;
    };
  }

  // Cooled lava with glowing cracks deeper down.
  function basalt(palette, hot) {
    const base = earth(palette, [16, 10, 20]);
    return (x, y, d) => {
      const c = base(x, y, d);
      const v = Math.abs(noise(x * 0.055 + 9, y * 0.075) - 0.5) + 0.45 * Math.abs(noise(x * 0.16, y * 0.16 + 5) - 0.5);
      const reach = clamp((d - 14) / 130, 0, 1) * 0.036;
      if (v < reach) return hot[0];
      if (v < reach * 1.9) return hot[1];
      if (v < reach * 3) return mix(c, hot[2], 0.5);
      return c;
    };
  }

  // Bouncy castle: puffy vertical panels with seams.
  function vinyl(palette) {
    return (x, y) => {
      const w = 26;
      const k = Math.floor(x / w);
      const u = (x % w) / w;
      const v = (((y + (k % 2) * 17) % 34) + 34) % 34 / 34;
      if (x % w === 0) return mix(palette[k % palette.length], [40, 16, 60], 0.55);
      const puff = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(v * Math.PI));
      let c = palette[k % palette.length];
      const s = puff + (dither(x, y) - 0.5) * 0.16;
      c = s < 0.34 ? mix(c, [50, 16, 80], 0.32) : s < 0.55 ? mix(c, [50, 16, 80], 0.12) : c;
      if (u > 0.2 && u < 0.36 && v > 0.22 && v < 0.62) c = mix(c, WHITE, u < 0.28 ? 0.6 : 0.3);
      if (v < 0.03) c = mix(c, [40, 16, 60], 0.4);
      return c;
    };
  }

  function jello(layers) {
    return (x, y, d) => {
      const wob = d + 3 * Math.sin(x * 0.045);
      const k = Math.floor(wob / 34);
      const f = wob / 34 - k;
      let c = layers[((k % layers.length) + layers.length) % layers.length];
      if (f < 0.07) c = mix(c, WHITE, 0.45);
      else {
        const s = f + (dither(x, y) - 0.5) * 0.25;
        c = s > 0.8 ? mix(c, [70, 10, 90], 0.22) : s > 0.5 ? mix(c, [70, 10, 90], 0.09) : c;
        const shine = (((x + y * 0.6) % 90) + 90) % 90;
        if (shine < 7 || (shine > 11 && shine < 13)) c = mix(c, WHITE, 0.2);
      }
      const gx = Math.floor(x / 17);
      const gy = Math.floor(y / 17);
      const r = 1 + 2 * hash(gx, gy + 50);
      const q = Math.hypot(x - (gx + 0.2 + 0.6 * hash(gx, gy)) * 17, y - (gy + 0.2 + 0.6 * hash(gx + 9, gy)) * 17);
      if (q < r) c = mix(c, WHITE, 0.32);
      return c;
    };
  }

  const planks = (palette) => (x, y) => {
    const row = Math.floor(y / 9);
    const px = x + Math.floor(hash(row, 1) * 70);
    if (y % 9 === 8 || px % 70 === 0) return palette[3];
    const n = noise(x * 0.05 + row * 9, y * 0.7);
    const c = palette[n > 0.62 ? 0 : n > 0.34 ? 1 : 2];
    return y % 9 === 0 ? mix(c, WHITE, 0.2) : c;
  };

  const rug = (x, y) => {
    const z = Math.abs((x % 16) - 8);
    const k = Math.floor((y + z) / 4) % 4;
    return [[196, 58, 74], [240, 196, 96], [48, 110, 150], [240, 226, 200]][k];
  };

  const LETTERS = {
    A: [".##.", "#..#", "####", "#..#", "#..#"], B: ["###.", "#..#", "###.", "#..#", "###."], C: [".###", "#...", "#...", "#...", ".###"],
    M: ["#..#", "####", "####", "#..#", "#..#"], L: ["#...", "#...", "#...", "#...", "####"], G: [".###", "#...", "#.##", "#..#", ".###"],
    9: [".##.", "#..#", ".###", "...#", ".##."], 0: [".##.", "#..#", "#..#", "#..#", ".##."], S: [".###", "#...", ".##.", "...#", "###."],
  };
  const TOY_COLORS = cols("#e8505b", "#4a90e2", "#f5b82e", "#4fb36a", "#a068d8", "#f08a3c");

  // Things made of one piece (toy blocks, dominoes, the bed) are drawn from their own corner:
  // u, v = pixel inside the piece, t = the piece { w, h (in pixels), n (a random number) }.
  const PIECES = {
    [T.TOY](u, v, t) {
      const c = TOY_COLORS[t.n % TOY_COLORS.length];
      const e = Math.min(u, v, t.w - 1 - u, t.h - 1 - v);
      if (e === 0) return mix(c, [40, 16, 50], 0.55);
      if (e < 3) return u < 3 || v < 3 ? mix(c, WHITE, 0.45) : mix(c, [40, 16, 50], 0.25);
      if (e === 3) return mix(c, [40, 16, 50], 0.35);
      const keys = Object.keys(LETTERS);
      const m = LETTERS[keys[t.n % keys.length]];
      const lx = Math.floor((u - (t.w - 8) / 2) / 2);
      const ly = Math.floor((v - (t.h - 10) / 2) / 2);
      if (m[ly] && m[ly][lx] === "#") return c;
      return hash(u, v + t.n) > 0.93 ? [232, 208, 170] : [250, 232, 200];
    },
    [T.DOMINO](u, v, t) {
      const e = Math.min(u, v, t.w - 1 - u, t.h - 1 - v);
      if (e === 0) return [16, 14, 26];
      if (e === 1) return u === 1 || v === 1 ? [104, 100, 124] : [40, 37, 54];
      const half = t.h / 2;
      if (Math.abs(v - half) < 1) return [214, 208, 196];
      const cv = v < half ? half / 2 : half * 1.5;
      const spots = v < half ? (t.n % 3) + 1 : ((t.n >> 2) % 3) + 1;
      const at = [[[0, 0]], [[-2, -3], [2, 3]], [[-2, -4], [0, 0], [2, 4]]][spots - 1];
      if (at.some(([ax, ay]) => Math.hypot(u - t.w / 2 + 0.5 - ax, v - cv - ay) < 1.6)) return [248, 244, 232];
      return [58, 54, 76];
    },
    [T.MATTRESS](u, v, t) {
      const flip = t.n % 2 ? t.w - 1 - u : u;
      if (flip < 26 && v < 11) return v === 0 || flip === 0 ? [255, 255, 255] : v > 8 ? [196, 208, 232] : [232, 240, 252]; // pillow
      if (v < 15) { // patchwork blanket
        const k = (Math.floor(flip / 11) * 2 + Math.floor(v / 7) * 3) % 5;
        const c = cols("#5a8fd8", "#f0c24e", "#e0626e", "#67b98a", "#f3ead6")[k];
        if (flip % 11 === 0 || v % 7 === 0) return mix(c, WHITE, 0.4);
        return (flip + v) % 5 === 0 ? mix(c, WHITE, 0.18) : c;
      }
      return v % 6 === 0 ? [178, 194, 222] : (u >> 2) % 3 === 0 ? [206, 220, 242] : [236, 242, 250];
    },
    [T.BEDWOOD](u, v, t) {
      const e = Math.min(u, v, t.w - 1 - u, t.h - 1 - v);
      if (e === 0) return [74, 40, 34];
      const n = noise(u * 0.4, v * 0.08 + t.n);
      const c = n > 0.6 ? [190, 122, 70] : n > 0.35 ? [166, 100, 58] : [142, 82, 50];
      return u === 1 || v === 1 ? mix(c, WHITE, 0.25) : c;
    },
  };

  // ---------- Far backgrounds ----------
  // The background picture is as wide as the field and tiles sideways, so only whole
  // numbers of waves are used.

  const TAU = Math.PI * 2;
  const wave = (x, n, ph) => Math.sin((x / LW) * TAU * n + ph);
  const hump = (x, n, ph) => Math.abs(Math.sin((x / LW) * Math.PI * n + ph));

  function layer(pic, top, color) {
    for (let x = 0; x < LW; x++) {
      const y0 = Math.max(0, Math.round(top(x)));
      for (let y = y0; y < LH; y++) pic.put(x, y, color(x, y, y - y0));
    }
  }

  // Rolling hills with soft patches, a lit edge, haze lower down and little trees.
  function farHills(pic, { base, amp, n, col, haze, trees = 0, tree = "round", patch = 0.62 }) {
    const a = rand(0, 6);
    const b = rand(0, 6);
    const top = (x) => base - amp * hump(x, n, a) - 5 * wave(x, 4, b);
    const [body, light] = col;
    const dark = mix(body, [30, 60, 90], 0.22);
    for (let k = 0; k < trees; k++) {
      const x = Math.floor(rand(0, LW));
      const y = Math.round(top(x));
      const r = Math.round(rand(3, 6));
      if (tree === "pine") {
        for (let j = 0; j < r * 3; j++) for (let o = -Math.floor(j / 3); o <= j / 3; o++) wrapPut(pic, x + o, y - r * 3 + j + 2, o < 0 ? body : dark);
      } else {
        for (let j = -r; j <= r; j++) for (let o = -r; o <= r; o++) if (Math.hypot(o, j) <= r) wrapPut(pic, x + o, y - r + 1 + j, j + o * 0.5 < -1 ? light : dark);
      }
    }
    layer(pic, top, (x, y, d) => {
      let c = d < 2 ? light : body;
      if (d > 3 && noise((x / LW) * 52, y * 0.16, 52) > patch) c = light;
      return haze ? mix(c, haze, clamp(d / 160, 0, 0.45)) : c;
    });
  }
  const wrapPut = (pic, x, y, c, a) => pic.put(((Math.round(x) % LW) + LW) % LW, y, c, a);

  function farPeaks(pic, { base, amp, n, rock, snow, snowLine }) {
    const seed = Math.floor(rand(0, 99));
    const pts = [];
    for (let k = 0; k <= n * 2; k++) pts.push(k % 2 ? base - amp * (0.55 + 0.45 * hash(k, seed)) : base - amp * 0.12 * hash(k, seed));
    pts[n * 2] = pts[0];
    const top = (x) => {
      const u = (x / LW) * n * 2;
      const k = Math.floor(u);
      return lerp(pts[k], pts[k + 1], u - k) + 3 * noise((x / LW) * 90, seed, 90);
    };
    layer(pic, top, (x, y, d) => {
      const u = (x / LW) * n;
      const lit = u - Math.floor(u) < 0.5; // left faces catch the light
      const jag = 8 * noise((x / LW) * 120, 3, 120);
      if (snow && y < snowLine + jag) return lit ? snow[0] : snow[1];
      const c = rock[lit ? 0 : 1];
      return d < 1 ? mix(c, WHITE, 0.3) : c;
    });
  }

  function farButtes(pic, pal, haze) {
    for (let l = 0; l < 2; l++) {
      const base = 196 + l * 22;
      const list = [];
      for (let k = 0; k < 6 + l; k++) list.push([k * (100 - l * 14) + rand(0, 34), rand(18, 44), rand(34, 82)]);
      const top = (x) => {
        let t = base + 4 * wave(x, 3, l * 2);
        for (const [bx, bw, bh] of list) {
          let d = Math.abs(x - bx);
          d = Math.min(d, LW - d);
          if (d < bw) t = Math.min(t, base - bh - (hash(Math.floor(x / 5), l) > 0.6 ? 3 : 0));
          else if (d < bw + 18) t = Math.min(t, base - bh * 0.45 * (1 - (d - bw) / 18));
        }
        return t;
      };
      layer(pic, top, (x, y, d) => {
        const c = pal[l][Math.floor((y + 3 * wave(x, 5, 0)) / 7) % 2 ? 1 : 0];
        return d === 0 ? mix(c, [255, 226, 170], 0.55) : mix(c, haze, l ? 0.05 + clamp((y - base) / 200, 0, 0.3) : 0.3);
      });
    }
  }

  const stars = (sky, n, maxY) => {
    for (let k = 0; k < n; k++) sky.put(rand(0, LW), rand(0, maxY), WHITE, rand(0.3, 0.95));
  };

  function sunDisc(sky, x0, y0, r, c, glow = 0.35) {
    for (let y = -r * 2; y <= r * 2; y++) {
      for (let x = -r * 2; x <= r * 2; x++) {
        const d = Math.hypot(x, y);
        if (d <= r) sky.put(x0 + x, y0 + y, c[d > r - 3 ? 1 : 0]);
        else if (d < r * 1.9 && dither(x + 400, y + 400) > (d - r) / (r * 0.9)) sky.put(x0 + x, y0 + y, c[1], glow);
      }
    }
  }

  function bigMoon(sky, x0, y0, r) {
    sunDisc(sky, x0, y0, r, cols("#fbf3d0", "#efe0ac"), 0.16);
    for (const [a, b, q] of [[-0.3, -0.25, 0.22], [0.35, 0.1, 0.16], [-0.1, 0.45, 0.2], [0.25, -0.5, 0.1]]) {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x - a * r, y - b * r) < q * r) sky.put(x0 + x, y0 + y, [226, 210, 160]);
    }
  }

  // The Earth, seen from the moon.
  function planet(sky, x0, y0, r) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d > r) continue;
        const n = noise(x * 0.11 + 5, y * 0.11 + 2);
        let c = n > 0.56 ? [98, 200, 110] : [46, 118, 224];
        if (noise(x * 0.09 + 40, y * 0.24) > 0.66) c = [244, 250, 255];
        const s = (x + y) / r + (dither(x + 99, y + 99) - 0.5) * 0.3;
        sky.put(x0 + x, y0 + y, s > 0.7 ? mix(c, [8, 12, 50], 0.55) : s < -0.8 ? mix(c, WHITE, 0.2) : c);
      }
    }
  }

  // A crooked old house on a hill, with lit windows.
  function hauntedHouse(pic, x0, y0) {
    const w = [44, 32, 66];
    const dk = [28, 20, 46];
    const lit = [255, 206, 92];
    const roof = (x, y, half, h) => { for (let k = 0; k < h; k++) pic.rect(x - Math.round((half * k) / h), y - h + k, Math.round((half * k) / h) * 2 + 1, 1, k % 4 ? dk : [58, 42, 84]); };
    const win = (x, y) => { pic.rect(x - 1, y - 1, 8, 12, dk); pic.rect(x, y, 6, 10, lit); pic.rect(x + 3, y, 1, 10, dk); pic.rect(x, y + 4, 6, 1, dk); };
    pic.rect(x0 - 34, y0 - 44, 68, 60, w);
    pic.rect(x0 - 52, y0 - 78, 24, 94, w);
    pic.rect(x0 + 20, y0 - 62, 20, 78, w);
    for (let y = y0 - 78; y < y0 + 16; y += 5) pic.rect(x0 - 52, y, 92, 1, dk, 0.35);
    roof(x0 - 40, y0 - 77, 17, 32); roof(x0 - 4, y0 - 43, 40, 26); roof(x0 + 30, y0 - 61, 15, 24);
    win(x0 - 44, y0 - 66); win(x0 - 44, y0 - 40); win(x0 - 20, y0 - 30); win(x0 + 4, y0 - 30); win(x0 + 27, y0 - 50);
    pic.rect(x0 - 8, y0 - 12, 12, 28, dk); pic.rect(x0 - 6, y0 - 10, 8, 26, [80, 52, 60]);
  }

  function volcanoCone(pic, x0, base, h, half) {
    for (let x = -half; x <= half; x++) {
      const t = Math.abs(x) / half;
      const top = base - h * (1 - t) ** 1.35;
      const y0 = Math.max(top, base - h + 16 + 2 * hash(x, 1));
      for (let y = Math.round(y0); y < LH; y++) {
        const c = x < 0 ? [92, 46, 66] : [70, 34, 58];
        const flow = Math.abs(x - 7 * Math.sin((y - base) * 0.06)) < 2.5 + (y - base + h) * 0.05;
        pic.put(x0 + x, y, flow ? (hash(x, y) > 0.4 ? [255, 150, 50] : [255, 92, 40]) : y - y0 < 1 ? [170, 84, 76] : c);
      }
    }
  }

  function balloon(pic, x, y, r, c) {
    for (let j = -r; j <= r * 1.35; j++) {
      const half = j < 0 ? Math.sqrt(r * r - j * j) : r * (1 - (j / (r * 1.5)) ** 2);
      for (let i = -Math.floor(half); i <= half; i++) {
        const seg = Math.floor(((i / (half + 0.5)) * 0.5 + 0.5) * 5) % 2;
        pic.put(x + i, y + j, i < -half * 0.75 ? mix(c[seg], WHITE, 0.3) : i > half * 0.7 ? mix(c[seg], [50, 20, 80], 0.25) : c[seg]);
      }
    }
    const b = Math.round(y + r * 1.35);
    pic.rect(x - 3, b, 1, 5, [110, 80, 70]); pic.rect(x + 3, b, 1, 5, [110, 80, 70]);
    pic.rect(x - 3, b + 5, 7, 5, [168, 110, 62]); pic.rect(x - 3, b + 5, 7, 1, [214, 160, 98]);
  }

  function tent(pic, x, y, w, h, a, b) {
    for (let j = 0; j < h; j++) {
      const half = j < h * 0.45 ? (j / (h * 0.45)) ** 0.8 * w : w * 0.86;
      for (let i = -Math.floor(half); i <= half; i++) pic.put(x + i, y - h + j, Math.floor(((i / (half + 1)) * 0.5 + 0.5) * 8) % 2 ? a : b);
    }
    pic.rect(x, y - h - 7, 1, 8, [120, 90, 90]); pic.rect(x + 1, y - h - 7, 5, 3, [250, 210, 80]);
  }

  // ---------- The levels ----------

  const EARTH = cols("#c08449", "#a96d3e", "#8f5837", "#744636", "#5c3a3c", "#483243", "#372a40");
  const GRASS = cols("#d3f36b", "#8fdc4e", "#4fb544", "#2b8246");
  const FLOWERS = cols("#ff6b6b", "#ffd84a", "#ffffff", "#c58bff");
  const DAY = cols("#2f86dc", "#469cea", "#62b4f4", "#86cbf9", "#abdefb", "#cfeffc", "#eafaf6");
  const PUFF = cols("#ffffff", "#dcf0fd", "#b5daf5");
  const PINE = cols("#6fbf7a", "#3f9465", "#286a55", "#174742");
  const EVERYDAY = ["floppy", "tape", "shell", "bone", "pad", "phone"];
  const fillAll = (types, fn) => Object.fromEntries(types.map((t) => [t, fn]));

  // mist = [color, how much]: washes out the far background, so that only ground you can blow
  // up has strong colors and a dark outline. A level's background must never look like its ground.
  const LOOKS = {
    hills: {
      mist: ["#d8f1fb", 0.45],
      sky: DAY, clouds: PUFF, outline: "#2f1d2b",
      extras: (sky) => sunDisc(sky, 462, 46, 17, cols("#fffbe0", "#ffe98a")),
      far(pic) {
        farHills(pic, { base: 150, amp: 34, n: 4, col: cols("#9ed2ee", "#b9e2f3"), haze: DAY[5], patch: 2 });
        farHills(pic, { base: 180, amp: 16, n: 3, col: cols("#82cbb4", "#9cdcc0"), haze: DAY[5], trees: 24 });
        farHills(pic, { base: 206, amp: 16, n: 2, col: cols("#5fb884", "#7dcf92"), haze: DAY[5], trees: 24 });
      },
      ground: fillAll([T.DIRT, T.STONE, T.GRASS], earth(EARTH, hex("#2f1d2b"))),
      caps: { [T.GRASS]: { c: GRASS, depth: 6, tuft: 3, flowers: FLOWERS } },
      props: { n: 8, gap: 34, make: (k) => roundTree(k % 4 === 2 ? BLOSSOM : LEAF, rand(0.75, 1.25)) },
      junk: EVERYDAY,
    },

    mountain: {
      mist: ["#dcebfa", 0.5],
      sky: cols("#2c62b8", "#3f7fd0", "#5f9ee2", "#8abdee", "#b3d8f6", "#d8edfb", "#f2f8fb"), clouds: PUFF, outline: "#1d2338",
      extras: (sky) => sunDisc(sky, 90, 50, 15, cols("#fffbe6", "#fff0b0")),
      far(pic) {
        farPeaks(pic, { base: 190, amp: 120, n: 4, rock: cols("#a9c0e2", "#8fa9d3"), snow: cols("#f4f9ff", "#cfdff3"), snowLine: 116 });
        farPeaks(pic, { base: 220, amp: 84, n: 6, rock: cols("#7f9ac4", "#6680ae"), snow: cols("#e8f2fd", "#b9cde9"), snowLine: 146 });
        farHills(pic, { base: 216, amp: 12, n: 3, col: cols("#5a9a96", "#74b3a6"), haze: hex("#d8edfb"), trees: 40, tree: "pine" });
      },
      ground: fillAll([T.DIRT, T.STONE, T.GRASS, T.SNOW], earth(cols("#9fa9bd", "#8791aa", "#707a96", "#5b6482", "#495070", "#393e5c", "#2c2f4a"), hex("#1d2338"), 1)),
      caps: {
        [T.GRASS]: { c: cols("#b9e88a", "#78c56a", "#469d5c", "#2a6d53"), depth: 5, tuft: 2, flowers: cols("#ffffff", "#8fb8ff", "#ffe27a") },
        [T.SNOW]: { c: cols("#ffffff", "#eef6ff", "#cfe0f5", "#a3bbdd"), depth: 9, tuft: 0 },
      },
      props: { n: 11, gap: 22, make: (k, type) => pine(PINE, rand(0.7, 1.1), type === T.SNOW) },
      junk: ["shell", "bone", "gem", "tape", "floppy", "gem"],
    },

    canyon: {
      mist: ["#ffd79a", 0.62],
      sky: cols("#4b3a86", "#7b4a93", "#b85a8a", "#e87468", "#f99a58", "#ffc46b", "#ffe59c"), clouds: cols("#ffd9a0", "#f7a978", "#d97f7c"), outline: "#3d1c2c",
      extras: (sky) => sunDisc(sky, 288, 128, 34, cols("#fff3c4", "#ffe08a")),
      far: (pic) => farButtes(pic, [cols("#d98a6c", "#c97a66"), cols("#b9605a", "#a5504f")], hex("#ffc46b")),
      ground: fillAll([T.CLAY, T.CLAY_LIGHT, T.STONE, T.DUST], strata(cols("#f3a45e", "#df8149", "#c4633f", "#a64a3d", "#87393f", "#682f3f", "#4c2838"), hex("#3d1c2c"))),
      caps: { [T.DUST]: { c: cols("#fff0b8", "#ffd685", "#f3b061", "#c97a48"), depth: 4, tuft: 0 } },
      props: { n: 9, gap: 34, make: () => cactus(rand(0.75, 1.2)) },
      junk: ["tape", "bone", "shell", "pad", "floppy", "phone"],
    },

    islands: {
      mist: ["#d9f6f7", 0.25],
      sky: cols("#1f8fd6", "#36a9e4", "#58c2ee", "#86d8f4", "#b2e9f7", "#d9f6f7", "#fbfbe4"), clouds: PUFF, outline: "#33261f",
      extras: (sky) => sunDisc(sky, 492, 42, 18, cols("#fffce2", "#ffe98a")),
      far(pic) {
        farHills(pic, { base: 196, amp: 46, n: 5, col: cols("#8fd2dc", "#a9e0e4"), haze: hex("#d9f6f7"), patch: 2 });
        layer(pic, () => 184, (x, y, d) => {
          const c = ramp(cols("#8fe3e6", "#5fcadd", "#3aa9d0", "#2786bd"), clamp(d / 90, 0, 1), x, y);
          return d < 1 ? WHITE : noise((x / LW) * 60, y * 0.8, 60) > 0.76 ? mix(c, WHITE, 0.4) : c;
        });
      },
      ground: {
        ...fillAll([T.DIRT, T.STONE, T.GRASS], earth(cols("#d2a062", "#b98550", "#9a6b48", "#7a5446", "#5f4348", "#4a3648", "#3a2c42"), hex("#33261f"))),
        [T.SAND]: (x, y) => ramp(cols("#ffeeb4", "#f8dc98", "#e9c27c", "#d3a566"), clamp(0.5 * noise(x * 0.12, y * 0.3) + 0.25 + (hash(x, y) - 0.5) * 0.3, 0, 1), x, y),
      },
      caps: {
        [T.GRASS]: { c: cols("#d8f77a", "#86e05c", "#3fbd5a", "#218a58"), depth: 5, tuft: 3, flowers: cols("#ff7fa8", "#ffd84a", "#ffffff") },
        [T.SAND]: { c: cols("#fffbe0", "#ffeeb4", "#f8dc98", "#e9c27c"), depth: 4, tuft: 0 },
      },
      props: { n: 7, gap: 26, make: () => palm(rand(0.75, 1.1)) },
      junk: ["fish", "shell", "phone", "bone", "pad", "fish"],
    },

    caves: {
      mist: ["#a9b8d2", 0.4],
      sky: cols("#232a56", "#344277", "#4d6197", "#7186b2", "#9aabc9", "#c1ccdc", "#e0e4e4"), clouds: cols("#cfd7e6", "#a9b5cf", "#8593b6"), outline: "#15132b",
      extras(sky) { stars(sky, 70, 90); bigMoon(sky, 480, 54, 20); },
      far(pic) {
        farHills(pic, { base: 118, amp: 26, n: 4, col: cols("#6f82ab", "#8294ba"), haze: hex("#9aabc9"), patch: 2 });
        farHills(pic, { base: 142, amp: 18, n: 3, col: cols("#566a96", "#677ba6"), haze: hex("#9aabc9"), trees: 34, tree: "pine" });
      },
      ground: fillAll([T.DIRT, T.STONE, T.GRASS], earth(cols("#8579ab", "#70669a", "#5d5589", "#4c4676", "#3e3a64", "#322f53", "#272544"), hex("#15132b"))),
      caps: { [T.GRASS]: { c: cols("#a8dca0", "#66b184", "#3f8472", "#285a5e"), depth: 6, tuft: 3, flowers: cols("#ffffff", "#b79cff") } },
      props: { n: 9, gap: 26, make: () => pine(cols("#5f9f88", "#3f7a72", "#2b575d", "#1a3a48"), rand(0.6, 0.95)) },
      junk: ["gem", "gem", "skull", "gem", "bone", "tape", "gem", "shell"], junkN: 17,
    },

    castle: {
      mist: ["#f6e2dc", 0.5],
      sky: cols("#4f6fc4", "#7389d2", "#9da5de", "#c8bfe2", "#ead3dc", "#fae3cf", "#fff3d6"), clouds: cols("#fff6ec", "#f6d9dc", "#d9bbd6"), outline: "#2b1e30",
      extras: (sky) => sunDisc(sky, 104, 66, 18, cols("#fff8dc", "#ffe2a0")),
      far(pic) {
        farHills(pic, { base: 168, amp: 40, n: 4, col: cols("#a6acd8", "#b9bce2"), haze: hex("#ead3dc"), patch: 2 });
        const x = 300;
        const c = cols("#8f93c4", "#7a7db2", "#f7d58a");
        for (const [dx, w, h] of [[-26, 10, 40], [-12, 24, 26], [14, 10, 48], [2, 8, 58]]) {
          pic.rect(x + dx, 142 - h, w, h + 30, c[0]); pic.rect(x + dx + w - 3, 142 - h, 3, h + 30, c[1]);
          for (let k = 0; k < w; k += 4) pic.rect(x + dx + k, 142 - h - 3, 2, 3, c[0]);
          pic.rect(x + dx + Math.floor(w / 2) - 1, 142 - h + 8, 2, 4, c[2]);
        }
        farHills(pic, { base: 188, amp: 16, n: 3, col: cols("#7fb49b", "#97c8a6"), haze: hex("#fae3cf"), trees: 26 });
        farHills(pic, { base: 212, amp: 14, n: 2, col: cols("#5da47c", "#78bb88"), haze: hex("#fae3cf"), trees: 20 });
      },
      ground: { ...fillAll([T.DIRT, T.STONE, T.GRASS], earth(EARTH, hex("#2f1d2b"))), [T.BRICK]: bricks(cols("#cdc8d6", "#aaa4ba", "#8b84a2", "#4d4662")) },
      caps: { [T.GRASS]: { c: GRASS, depth: 6, tuft: 3, flowers: FLOWERS } },
      props: { n: 5, gap: 36, make: (k) => roundTree(k % 3 === 1 ? BLOSSOM : LEAF, rand(0.7, 1.05)) },
      flags: [hex("#3b82f6"), hex("#f97316")],
      junk: ["bone", "skull", "gem", "floppy", "shell", "tape"],
    },

    wall: {
      mist: ["#eef0e4", 0.62],
      sky: cols("#3f7fc0", "#5f9ccf", "#86b8dc", "#b0d0e2", "#d8e2dc", "#f3ead0", "#fff2cc"), clouds: cols("#fffaf0", "#f3e6d6", "#d9cbc6"), outline: "#33201f",
      extras: (sky) => sunDisc(sky, 480, 46, 17, cols("#fffbe0", "#ffe390")),
      far(pic) {
        farPeaks(pic, { base: 184, amp: 84, n: 5, rock: cols("#b9c0cf", "#a3acc0") });
        // The rest of the wall, winding over the hills.
        const top = (x) => 170 - 20 * hump(x, 4, 1) - 5 * wave(x, 5, 2);
        for (let x = 0; x < LW; x++) {
          const y = Math.round(top(x));
          const tower = x % 72 < 11;
          pic.rect(x, y - (tower ? 17 : 8) - (x % 4 < 2 ? 2 : 0), 1, 30, x % 6 ? hex("#cbb48c") : hex("#b59c78"));
        }
        layer(pic, top, (x, y, d) => mix(noise((x / LW) * 60, y * 0.16, 60) > 0.6 ? hex("#cfa765") : hex("#b98f58"), hex("#f3ead0"), clamp(d / 160, 0, 0.4)));
        farHills(pic, { base: 214, amp: 16, n: 2, col: cols("#c08a48", "#d9a558"), haze: hex("#f3ead0"), trees: 30 });
      },
      ground: { ...fillAll([T.DIRT, T.STONE, T.GRASS], earth(cols("#cf9a5c", "#b57f4c", "#976643", "#784f3f", "#5d3f40", "#483342", "#382a3c"), hex("#33201f"))), [T.BRICK]: bricks(cols("#eed3a0", "#d5b27c", "#b48e60", "#6b4a3c")) },
      caps: { [T.GRASS]: { c: cols("#f0ea78", "#c8c84e", "#94a03e", "#5f7038"), depth: 6, tuft: 3, flowers: cols("#ff8a4a", "#ffd84a", "#d9503f") } },
      props: { n: 9, gap: 32, make: () => roundTree(pick(FALL), rand(0.7, 1.15)) },
      junk: EVERYDAY,
    },

    candy: {
      mist: ["#fff0f4", 0.55],
      sky: cols("#e06fb0", "#ee8cc0", "#f7a8cd", "#fcc3d8", "#ffdce4", "#fff0ea", "#fffaf0"), clouds: cols("#ffffff", "#ffe3f1", "#f7bfdc"), outline: "#4a1f35",
      extras: (sky) => sunDisc(sky, 480, 56, 18, cols("#fffbe6", "#ffe9a8")),
      far(pic) {
        farHills(pic, { base: 170, amp: 40, n: 6, col: cols("#c9b4f4", "#dccbfb"), haze: hex("#ffdce4"), patch: 2 });
        // Giant cupcakes on the horizon.
        for (const [x, r] of [[80, 26], [214, 20], [396, 30], [520, 20]]) {
          for (let k = 0; k < 4; k++) {
            const w = r * (1.12 - k * 0.27);
            for (let y = -7; y <= 7; y++) for (let o = -w; o <= w; o++) if (Math.hypot(o / w, y / 7) <= 1) pic.put(x + o, 162 - k * 10 + y, y < -2 ? hex("#fff4fa") : y < 4 ? hex("#ffd3e8") : hex("#f0a6cd"));
          }
          pic.ball(x, 121, 4, cols("#ff9aa8", "#ee4f6c", "#c3305a", "#c3305a"), x, 0.4);
          for (let k = 0; k < 40; k++) for (let o = -r + Math.floor(k * 0.12); o <= r - k * 0.12; o++) pic.put(x + o, 170 + k, (o + 100) % 6 < 3 ? hex("#e7a3c8") : hex("#d58cb8"));
        }
        farHills(pic, { base: 206, amp: 20, n: 4, col: cols("#a6e0c8", "#c2f0d8"), haze: hex("#ffdce4") });
      },
      ground: {
        [T.CAKE]: cake(cols("#a4643f", "#8b5136", "#74412f", "#5e342b"), hex("#3f211f")),
        [T.CREAM]: cream(cols("#fffaf0", "#fbeeda", "#f3dcc2", "#dfbfa8")),
        [T.FROSTING]: cream(cols("#ffb3d4", "#ff96c2", "#f07eb0", "#d1619a")),
      },
      caps: { [T.FROSTING]: { c: cols("#fff0f7", "#ffb3d4", "#ff96c2", "#d1619a"), depth: 9, drip: 9, tuft: 0, sprinkles: cols("#fde047", "#60a5fa", "#4ade80", "#ffffff", "#f87171") } },
      props: { n: 9, gap: 30, make: (k) => (k % 3 === 1 ? candyCane(rand(0.9, 1.3)) : lollipop(rand(0.8, 1.25))) },
      junk: ["cookie", "gummy", "cookie", "gummy", "berry"],
    },

    moon: {
      mist: ["#2f376d", 0.25],
      sky: cols("#060818", "#0a0e26", "#111637", "#191f49", "#232a5c", "#2f376d", "#3d467c"), outline: "#4a2a1a",
      extras(sky) { stars(sky, 260, 250); planet(sky, 118, 72, 30); },
      far(pic) {
        farHills(pic, { base: 186, amp: 34, n: 5, col: cols("#4a4f74", "#5d6289"), haze: hex("#2f376d"), patch: 0.7 });
        farHills(pic, { base: 208, amp: 18, n: 3, col: cols("#363b60", "#484d75"), haze: hex("#232a5c"), patch: 0.68 });
      },
      ground: fillAll([T.CHEESE, T.RIND], cheese(cols("#ffe27a", "#fbd052", "#f0b83a", "#dc9c30", "#c07f2c", "#9c6128"))),
      caps: { [T.RIND]: { c: cols("#fff6c0", "#ffe07a", "#f0b83a", "#c9862e"), depth: 4, tuft: 0 } },
      props: { n: 2, gap: 150, make: (k) => (k ? flagPole(hex("#e8505b"), 24) : lander()) },
      junk: ["phone", "tape", "floppy", "pad"], junkN: 7,
      back: 0.3,
    },

    volcano: {
      mist: ["#d9603c", 0.5],
      sky: cols("#1c1028", "#331535", "#571d3e", "#8a2b3f", "#c0453a", "#ea7038", "#ffab4d"), clouds: cols("#6b4454", "#4d2f45", "#352036"), outline: "#120a16",
      far(pic) {
        farPeaks(pic, { base: 200, amp: 70, n: 5, rock: cols("#74374c", "#5e2c45") });
        volcanoCone(pic, 288, 214, 128, 150);
        farHills(pic, { base: 222, amp: 18, n: 3, col: cols("#46203a", "#5e2c45"), patch: 0.75 });
      },
      ground: fillAll([T.BASALT, T.ASH], basalt(cols("#7b6473", "#655065", "#524058", "#41334b", "#33283f", "#271f33", "#1d1828"), cols("#ffe07a", "#ff8a35", "#d8402e"))),
      caps: { [T.ASH]: { c: cols("#d9cbd0", "#ab98a4", "#80707f", "#574b5c"), depth: 4, tuft: 0 } },
      props: { n: 7, gap: 34, make: (k) => (k % 3 === 2 ? boulder(cols("#8d7886", "#66525f", "#463a4a", "#241b2a")) : deadTree(rand(0.7, 1.05), cols("#6e5562", "#4a3746", "#2c202e"))) },
      junk: ["ruby", "bone", "ruby", "skull", "ruby", "phone"], junkN: 12,
    },

    bouncy: {
      mist: ["#e8f5fb", 0.6],
      sky: cols("#3b8fe8", "#55a6f2", "#75bbf7", "#9bd0fa", "#c0e3fb", "#e2f3fb", "#fff8e8"), clouds: PUFF, outline: "#3b1650",
      extras: (sky) => sunDisc(sky, 420, 50, 17, cols("#fffbe0", "#ffe98a")),
      far(pic) {
        balloon(pic, 92, 74, 17, cols("#f2545b", "#ffe9d0"));
        balloon(pic, 250, 52, 12, cols("#8c6ff0", "#ffd34d"));
        balloon(pic, 520, 96, 14, cols("#2fb7a6", "#fff2d6"));
        farHills(pic, { base: 188, amp: 24, n: 4, col: cols("#9fdcae", "#b8eabc"), haze: hex("#e2f3fb"), trees: 20 });
        tent(pic, 150, 214, 40, 70, hex("#e8505b"), hex("#fff3e0"));
        tent(pic, 382, 210, 30, 54, hex("#4a90e2"), hex("#fff3e0"));
        tent(pic, 476, 216, 36, 62, hex("#f5b82e"), hex("#fff3e0"));
        farHills(pic, { base: 214, amp: 10, n: 3, col: cols("#74c67e", "#90da8e"), haze: hex("#e2f3fb"), trees: 16 });
      },
      ground: fillAll([T.VINYL], vinyl(cols("#f2545b", "#ffc93d", "#4a9cf0", "#52c878", "#b06ef0"))),
      caps: {},
      props: { n: 5, gap: 60, make: (k) => (k % 2 ? beachBall() : flagPole(pick(TOY_COLORS), 28)) },
      junk: [],
    },

    haunted: {
      mist: ["#8f74b8", 0.5],
      sky: cols("#120d2e", "#1d1545", "#2e1f61", "#46307c", "#644692", "#8761a2", "#ad80aa"), clouds: cols("#6a5694", "#4c3d78", "#352a5c"), outline: "#120c22",
      extras(sky) { stars(sky, 150, 180); bigMoon(sky, 420, 76, 36); },
      far(pic) {
        farHills(pic, { base: 190, amp: 24, n: 4, col: cols("#4b3a78", "#5a478a"), haze: hex("#8761a2"), patch: 2 });
        hauntedHouse(pic, 160, 190);
        farHills(pic, { base: 208, amp: 14, n: 3, col: cols("#33275a", "#42346c"), haze: hex("#644692"), trees: 26, tree: "pine" });
      },
      ground: { ...fillAll([T.DIRT, T.STONE, T.GRASS], earth(cols("#6f5a78", "#5e4b6b", "#4f3e5f", "#413353", "#352a47", "#2a223b", "#201b30"), hex("#120c22"))), [T.BRICK]: bricks(cols("#8a83a6", "#6d6689", "#544e70", "#2a2440")) },
      caps: { [T.GRASS]: { c: cols("#b4c98c", "#7d9d78", "#527a6c", "#34545a"), depth: 6, tuft: 3, flowers: cols("#c58bff", "#ffffff") } },
      props: { n: 13, gap: 20, make: (k) => (k % 5 === 1 ? deadTree(rand(0.8, 1.2), cols("#6a5a80", "#463a5e", "#2a2240")) : k % 5 === 3 ? pumpkin(rand(0.8, 1.15)) : gravestone()) },
      junk: ["skull", "bone", "ghosty", "bone", "skull", "tape"], junkN: 14,
    },

    toys: {
      sky: cols("#8fc6d8", "#8fc6d8"), outline: "#3a2028", indoor: true,
      extras(sky) {
        // Wallpaper, a window with a night sky, a picture and a shelf.
        for (let y = 0; y < LH; y++) {
          for (let x = 0; x < LW; x++) {
            const stripe = Math.floor(x / 24) % 2;
            let c = stripe ? [150, 206, 214] : [168, 218, 222];
            const u = x % 48;
            const v = (y + (Math.floor(x / 48) % 2) * 24) % 48;
            if (Math.abs(u - 12) + Math.abs(v - 24) < 5) c = [250, 232, 160];
            sky.put(x, y, c);
          }
        }
        const frame = [250, 244, 232];
        sky.rect(228, 40, 120, 92, [120, 84, 70]);
        sky.rect(230, 42, 116, 88, frame);
        for (let y = 48; y < 124; y++) for (let x = 236; x < 340; x++) if (Math.abs(x - 288) > 2 && Math.abs(y - 86) > 2) sky.put(x, y, ramp(cols("#1b2458", "#2c3a80", "#4a5aa8", "#7f86c8"), (y - 48) / 76, x, y));
        for (let k = 0; k < 26; k++) { const x = rand(238, 338); const y = rand(50, 108); if (Math.abs(x - 288) > 4 && Math.abs(y - 86) > 4) sky.put(x, y, WHITE); }
        sky.ball(316, 64, 8, cols("#fffbe0", "#fdf0b8", "#f3dc92", "#f3dc92"), 2, 0.3);
        for (const s of [-1, 1]) {
          for (let y = 36; y < 142; y++) {
            const w = 22 + 6 * Math.sin((y - 36) * 0.03);
            for (let x = 0; x < w; x++) sky.put(288 + s * (68 - x), y, x % 7 < 2 ? [206, 74, 84] : [232, 98, 104]);
          }
        }
        sky.rect(214, 32, 148, 5, [142, 92, 62]);
        sky.rect(430, 104, 92, 5, [166, 108, 70]); sky.rect(430, 109, 92, 2, [112, 70, 52]);
        [[436, 9, 26, 0], [446, 7, 30, 1], [454, 10, 22, 2], [466, 8, 28, 3], [476, 9, 24, 4]].forEach(([x, w, h, k]) => {
          sky.rect(x, 104 - h, w, h, TOY_COLORS[k]); sky.rect(x, 104 - h, 1, h, mix(TOY_COLORS[k], WHITE, 0.4)); sky.rect(x + 2, 104 - h + 5, w - 4, 2, [255, 244, 214]);
        });
        sky.ball(504, 95, 8, cols("#ff9aa0", "#e8505b", "#b8323f", "#7a1f30"), 4, 0.3);
        sky.rect(64, 60, 70, 52, [142, 92, 62]); sky.rect(67, 63, 64, 46, [232, 246, 250]);
        sky.rect(67, 94, 64, 15, [130, 206, 120]); sky.rect(88, 80, 22, 16, [240, 120, 100]);
        for (let k = 0; k < 11; k++) sky.rect(99 - k * 1.4, 69 + k, Math.round(k * 2.8), 1, [150, 70, 70]);
        sky.ball(118, 73, 4, cols("#fff3a8", "#ffd84a", "#ffd84a", "#ffd84a"), 1, 0.3);
      },
      far(pic) {
        layer(pic, () => 214, (x, y, d) => (d < 2 ? [255, 250, 240] : d < 16 ? [232, 222, 208] : d < 18 ? [150, 168, 182] : x % 24 < 2 ? [150, 178, 192] : [176, 202, 212]));
      },
      ground: { [T.FLOOR]: planks(cols("#dba066", "#c78a54", "#b07446", "#7a4a34")), [T.RUG]: rug, [T.TOY]: (x, y) => PIECES[T.TOY](x % 24, y % 24, { w: 24, h: 24, n: Math.floor(hash(Math.floor(x / 24), Math.floor(y / 24)) * 999) }) },
      caps: {},
      props: { n: 3, gap: 60, make: (k) => (k % 2 ? beachBall() : teddy()) },
      junk: ["marble", "floppy", "marble", "tape", "pad"], junkN: 7,
    },

    jello: {
      mist: ["#eefaf2", 0.5],
      sky: cols("#4fbfae", "#6fd0bc", "#93dfcb", "#b7ecd8", "#d8f6e4", "#f2fbe9", "#fff6da"), clouds: cols("#ffffff", "#f2fff6", "#c8efdf"), outline: "#5a1548",
      extras: (sky) => sunDisc(sky, 120, 56, 18, cols("#fffbe0", "#ffe9a0")),
      far(pic) {
        farHills(pic, { base: 184, amp: 44, n: 6, col: cols("#a8d8f0", "#c4e8f8"), haze: hex("#d8f6e4"), patch: 2 });
        // Dessert glasses and a giant spoon.
        for (const [x, c] of [[120, "#ff9eb8"], [330, "#ffcf70"], [500, "#b8e27a"]]) {
          for (let k = 0; k < 40; k++) for (let o = -26 + Math.floor(k * 0.55); o <= 26 - k * 0.55; o++) pic.put(x + o, 132 + k, k < 5 ? [255, 255, 255] : o < -14 + k * 0.5 ? mix(hex(c), WHITE, 0.5) : hex(c));
          pic.rect(x - 2, 172, 5, 26, [226, 244, 250]); pic.rect(x - 14, 196, 29, 4, [226, 244, 250]);
        }
        farHills(pic, { base: 208, amp: 22, n: 4, col: cols("#a9c8ee", "#c2dbf6"), haze: hex("#f2fbe9"), patch: 2 });
      },
      ground: fillAll([T.JELLO, T.WHIP], jello(cols("#ff4f6d", "#ff9238", "#ffd23d", "#5fd068", "#4ab4f0", "#a878f0"))),
      caps: { [T.WHIP]: { c: cols("#ffd0da", "#ff8a9e", "#ff6a84", "#ff4f6d"), depth: 4, tuft: 0 } },
      props: { n: 7, gap: 46, make: () => whipSwirl() },
      junk: ["berry", "gummy", "marble", "berry"], junkN: 10,
    },
  };
  for (const look of Object.values(LOOKS)) look.outline = hex(look.outline);

  // The bottom rows nobody can dig through.
  const bedrock = (x, y) => (hash(Math.floor(x / 6), Math.floor(y / 3)) > 0.5 ? [58, 52, 72] : [43, 38, 56]);

  // ---------- Painter: draws a Terrain's blocks and what grows on them ----------

  class Painter {
    constructor(terrain) {
      this.t = terrain;
      this.look = LOOKS[terrain.id];
      this.img = new ImageData(LW, LH);
      this.mat = new Uint8ClampedArray(LW * LH * 3); // ground texture, filled in as needed
      this.matType = new Uint8Array(GW * GH).fill(255); // block type each texture was made for
      this.props = [];
      this.junk = [];
      this.extra = null; // blocks to redraw because something standing on them fell
      this.top = new Int16Array(GW);
      for (let x = 0; x < GW; x++) this.top[x] = terrain.heights[x]; // before castles and walls were added
    }

    // Texture of one block (3x3 pixels), made once.
    texture(cx, cy, type) {
      const i = cy * GW + cx;
      if (this.matType[i] === type) return;
      this.matType[i] = type;
      const piece = this.t.pieceAt ? this.t.pieces[this.t.pieceAt[i] - 1] : null;
      const inPiece = piece && piece.t === type && PIECES[type];
      const fn = type === T.BEDROCK ? bedrock : this.look.ground[type] || Object.values(this.look.ground)[0];
      const top = this.top[cx] * C;
      for (let sy = 0; sy < C; sy++) {
        for (let sx = 0; sx < C; sx++) {
          const x = cx * C + sx;
          const y = cy * C + sy;
          const c = inPiece ? PIECES[type](x - piece.x * C, y - piece.y * C, piece) : fn(x, y, Math.max(0, y - top));
          const m = (y * LW + x) * 3;
          this.mat[m] = c[0]; this.mat[m + 1] = c[1]; this.mat[m + 2] = c[2];
        }
      }
    }

    // Average-ish color of a block, for flying debris.
    color(cx, cy, type) {
      this.texture(cx, cy, type);
      const m = ((cy * C + 1) * LW + cx * C + 1) * 3;
      return [this.mat[m], this.mat[m + 1], this.mat[m + 2]];
    }

    // Puts trees and junk in place. Call once the players have their spots.
    decorate(players) {
      const { t, look } = this;
      const grid = t.grid;
      this.props = [];
      const near = (lx, d) => players.some((p) => Math.abs(p.x / 2 - lx) < d);
      const taken = [];
      const { n, gap, make } = look.props;
      for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
        const cx = Math.floor(rand(4, GW - 4));
        const lx = cx * C + 1;
        const row = t.surfaceRow(cx);
        const type = grid[row * GW + cx];
        if (row < 16 || row > GH - 6 || type === T.BRICK) continue;
        if (t.waterRow && row >= t.waterRow - 2) continue;
        if (t.lavaRow && row >= t.lavaRow - 2) continue;
        if (Math.abs(t.surfaceRow(cx - 2) - row) > 2 || Math.abs(t.surfaceRow(cx + 2) - row) > 2) continue;
        if (near(lx, 30) || taken.some((q) => Math.abs(q - lx) < gap)) continue;
        if (t.trackRow && Math.abs(cx - GW / 2) < 32) continue; // keep the train's way clear
        const { pic, bx } = make(k, type);
        this.addProp(pic, bx, cx, row);
        taken.push(lx);
        k += 1;
      }
      if (look.flags && t.spawns) {
        t.spawns.forEach((sp, i) => {
          const cx = sp.cx + (i ? 9 : -9);
          this.addProp(flagPole(look.flags[i]).pic, 2, cx, t.surfaceRow(cx));
        });
      }
      this.bury(look.junkN || 11);
    }

    addProp(pic, bx, cx, row) {
      this.props.push({ pic, x: cx * C + 1 - bx, y: row * C - pic.h + 1, cx, row });
    }

    bury(n) {
      this.junk = [];
      const list = this.look.junk;
      const solid = (lx, ly) => {
        const i = Math.floor(ly / C) * GW + Math.floor(lx / C);
        return this.t.grid[i] && this.t.grid[i] !== T.BEDROCK && !(this.t.pieceAt && this.t.pieceAt[i]) && this.t.grid[i] !== T.BRICK;
      };
      for (let k = 0, tries = 0; list.length && k < n && tries < 900; tries++) {
        const [rows, pal] = JUNK[list[k % list.length]];
        const w = rows[0].length;
        const h = rows.length;
        const x = Math.floor(rand(4, LW - w - 4));
        const y = this.top[Math.floor(x / C)] * C + 16 + Math.floor(rand(0, 120));
        if (y + h > LH - 9 || this.junk.some((j) => Math.hypot(j.x - x, j.y - y) < 48)) continue;
        if (![[0, -5], [w, -5], [0, 0], [w, 0], [0, h], [w, h], [w >> 1, h >> 1]].every(([dx, dy]) => solid(x + dx, y + dy))) continue;
        const pic = new Pic(w, h);
        pic.map(rows, pal, 0, 0);
        this.junk.push({ pic, x, y });
        k += 1;
      }
    }

    // A blast (at lx, ly with radius r, half-size pixels) also takes out what stands nearby.
    // Returns how many things went.
    knock(lx, ly, r) {
      const before = this.props.length;
      this.props = this.props.filter((p) => {
        const dx = Math.max(p.x + p.pic.w * 0.25 - lx, 0, lx - p.x - p.pic.w * 0.75);
        const dy = Math.max(p.y - ly, 0, ly - p.y - p.pic.h);
        if (Math.hypot(dx, dy) > r) return true;
        this.redrawAlso(p.x, p.y, p.pic.w, p.pic.h);
        return false;
      });
      return before - this.props.length;
    }

    // Adds a picture's area to what the next partial redraw covers.
    redrawAlso(x, y, w, h) {
      const a = { x0: Math.floor(x / C), y0: Math.floor(y / C), x1: Math.ceil((x + w) / C), y1: Math.ceil((y + h) / C) };
      const e = this.extra;
      this.extra = e ? { x0: Math.min(e.x0, a.x0), y0: Math.min(e.y0, a.y0), x1: Math.max(e.x1, a.x1), y1: Math.max(e.y1, a.y1) } : a;
    }

    // After blocks were removed: things that lost their ground go. Returns the junk that was
    // dug up ({ canvas, x, y } in game pixels), so the game can send it flying.
    settle() {
      const g = this.t.grid;
      this.props = this.props.filter((p) => {
        if (g[p.row * GW + p.cx]) return true;
        this.redrawAlso(p.x, p.y, p.pic.w, p.pic.h);
        return false;
      });
      const out = [];
      this.junk = this.junk.filter((j) => {
        const cx = Math.floor((j.x + j.pic.w / 2) / C);
        const cy = Math.floor((j.y + j.pic.h / 2) / C);
        if (g[cy * GW + cx]) return true;
        this.redrawAlso(j.x, j.y, j.pic.w, j.pic.h);
        out.push({ canvas: j.pic.canvas(), x: (j.x + j.pic.w / 2) * 2, y: (j.y + j.pic.h / 2) * 2 });
        return false;
      });
      return out;
    }

    // Draws the blocks into ctx (a LW x LH canvas). area = { x0, y0, x1, y1 } in blocks
    // redraws just that part, which keeps phones fast; leave it out to redraw everything.
    render(ctx, area) {
      const { t, look, img, mat } = this;
      const g = t.grid;
      const e = this.extra;
      this.extra = null;
      let x0 = 0, y0 = 0, x1 = GW - 1, y1 = GH - 1;
      if (area) {
        const a = e ? { x0: Math.min(e.x0, area.x0), y0: Math.min(e.y0, area.y0), x1: Math.max(e.x1, area.x1), y1: Math.max(e.y1, area.y1) } : area;
        x0 = Math.max(0, a.x0 - 1); y0 = Math.max(0, a.y0 - 2); x1 = Math.min(GW - 1, a.x1 + 1); y1 = Math.min(GH - 1, a.y1 + 4);
      }
      const d = img.data;
      const line = look.outline;
      const backShade = look.back || 0.36;
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const i = cy * GW + cx;
          const type = g[i];
          if (!type) {
            const wall = t.back && t.back[i];
            if (wall) this.texture(cx, cy, wall);
            // A second dark pixel around everything solid, outside its edge.
            const oUp = cy > 0 && g[i - GW], oDown = cy < GH - 1 && g[i + GW], oLeft = cx > 0 && g[i - 1], oRight = cx < GW - 1 && g[i + 1];
            for (let sy = 0; sy < C; sy++) {
              for (let sx = 0; sx < C; sx++) {
                const p = (cy * C + sy) * LW + cx * C + sx;
                if ((oUp && sy === 0) || (oDown && sy === 2) || (oLeft && sx === 0) || (oRight && sx === 2)) {
                  d[p * 4] = line[0]; d[p * 4 + 1] = line[1]; d[p * 4 + 2] = line[2];
                  d[p * 4 + 3] = 255;
                } else if (wall) {
                  d[p * 4] = mat[p * 3] * backShade; d[p * 4 + 1] = mat[p * 3 + 1] * backShade; d[p * 4 + 2] = mat[p * 3 + 2] * (backShade + 0.08);
                  d[p * 4 + 3] = 255;
                } else d[p * 4 + 3] = 0;
              }
            }
            continue;
          }
          this.texture(cx, cy, type);
          const up = cy > 0 ? g[i - GW] : 0;
          const down = cy < GH - 1 ? g[i + GW] : 1;
          const left = cx > 0 ? g[i - 1] : 1;
          const right = cx < GW - 1 ? g[i + 1] : 1;
          // What grows on top reaches a few blocks down from the surface.
          let cap = null;
          let capY = 0;
          for (let k = 0; k < 4 && cy - k >= 0; k++) {
            const q = g[i - k * GW];
            if (!q) break;
            if (look.caps[q] && (cy - k === 0 || !g[i - (k + 1) * GW])) {
              cap = look.caps[q];
              capY = (cy - k) * C;
              break;
            }
          }
          const burnt = 1 - t.scorch[i] * 0.5;
          for (let sy = 0; sy < C; sy++) {
            for (let sx = 0; sx < C; sx++) {
              const x = cx * C + sx;
              const y = cy * C + sy;
              const p = y * LW + x;
              let r = mat[p * 3], gr = mat[p * 3 + 1], b = mat[p * 3 + 2];
              if ((!up && sy === 0) || (!down && sy === 2) || (!left && sx === 0) || (!right && sx === 2)) {
                r = line[0]; gr = line[1]; b = line[2];
              } else if ((!up && sy === 1) || (!left && sx === 1)) {
                r += (255 - r) * 0.28; gr += (226 - gr) * 0.28; b += (176 - b) * 0.28;
              }
              if (cap) {
                const dep = y - capY;
                let reach = cap.depth + Math.floor((cap.depth * 0.66) * noise(x * 0.35, 1) + 2 * hash(x, 2));
                if (cap.drip && noise(x * 0.16, 7) > 0.55) reach += Math.floor(cap.drip * (noise(x * 0.16, 7) - 0.55) * 2.4);
                if (dep < reach) {
                  const c = cap.c[dep === reach - 1 ? 3 : dep < 1 ? 0 : dep < 3 ? 1 : dep < cap.depth * 0.8 + 2 * hash(x, 3) ? 2 : 3];
                  r = c[0]; gr = c[1]; b = c[2];
                  if (cap.sprinkles && dep > 0 && dep < 7 && hash(x >> 1, y) > 0.93) {
                    const s = cap.sprinkles[Math.floor(hash(x >> 1, y + 9) * cap.sprinkles.length)];
                    r = s[0]; gr = s[1]; b = s[2];
                  }
                }
              }
              d[p * 4] = r * burnt; d[p * 4 + 1] = gr * burnt; d[p * 4 + 2] = b * burnt; d[p * 4 + 3] = 255;
            }
          }
        }
      }
      this.stamp(x0, y0, x1, y1);
      ctx.putImageData(img, 0, 0, x0 * C, y0 * C, (x1 - x0 + 1) * C, (y1 - y0 + 1) * C);
    }

    // Junk in the ground, then trees behind grass tufts, inside the redrawn part only.
    stamp(x0, y0, x1, y1) {
      const { t, look } = this;
      const g = t.grid;
      const d = this.img.data;
      const ax = x0 * C, ay = y0 * C, bx = (x1 + 1) * C, by = (y1 + 1) * C;
      const draw = (s, inGround) => {
        if (s.x >= bx || s.y >= by || s.x + s.pic.w <= ax || s.y + s.pic.h <= ay) return;
        for (let y = Math.max(ay, s.y, 0); y < Math.min(by, s.y + s.pic.h, LH); y++) {
          for (let x = Math.max(ax, s.x, 0); x < Math.min(bx, s.x + s.pic.w, LW); x++) {
            const q = ((y - s.y) * s.pic.w + x - s.x) * 4;
            if (!s.pic.d[q + 3]) continue;
            const solid = g[Math.floor(y / C) * GW + Math.floor(x / C)] > 0;
            if (solid !== inGround) continue;
            const p = (y * LW + x) * 4;
            d[p] = s.pic.d[q]; d[p + 1] = s.pic.d[q + 1]; d[p + 2] = s.pic.d[q + 2]; d[p + 3] = 255;
          }
        }
      };
      for (const j of this.junk) draw(j, true);
      for (const p of this.props) draw(p, false);

      const dot = (x, y, c) => {
        if (x < ax || x >= bx || y < ay || y >= by) return;
        const p = (y * LW + x) * 4;
        d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
      };
      for (let cy = Math.max(1, y0); cy <= Math.min(GH - 1, y1 + 2); cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const i = cy * GW + cx;
          const cap = look.caps[g[i]];
          if (!cap || !cap.tuft || g[i - GW] || t.scorch[i] > 0.3) continue;
          for (let sx = 0; sx < C; sx++) {
            const x = cx * C + sx;
            const h = Math.floor(hash(x, 9) * (cap.tuft + 0.4));
            for (let k = 1; k <= h; k++) dot(x, cy * C - k, cap.c[k === h ? 0 : 1]);
            if (cap.flowers && hash(x, 77) > 0.965) {
              const c = cap.flowers[Math.floor(hash(x, 78) * cap.flowers.length)];
              const y = cy * C;
              for (let k = 1; k < 5; k++) dot(x, y - k, cap.c[2]);
              dot(x - 1, y - 5, c); dot(x + 1, y - 5, c); dot(x, y - 6, c); dot(x, y - 4, c); dot(x, y - 5, [255, 200, 69]);
            }
          }
        }
      }
    }
  }

  // ---------- Sky, background and clouds ----------

  function makeSky(id) {
    const look = LOOKS[id];
    const pic = new Pic(LW, LH);
    for (let y = 0; y < LH; y++) {
      const v = clamp(y / (LH * 0.68), 0, 1);
      for (let x = 0; x < LW; x++) pic.put(x, y, ramp(look.sky, v, x, y));
    }
    if (look.extras) look.extras(pic);
    return pic.canvas();
  }

  function makeFar(id) {
    const pic = new Pic(LW, LH);
    const { far, mist } = LOOKS[id];
    far(pic);
    if (mist) {
      const c = hex(mist[0]);
      for (let i = 0; i < pic.d.length; i += 4) if (pic.d[i + 3]) for (let k = 0; k < 3; k++) pic.d[i + k] += (c[k] - pic.d[i + k]) * mist[1];
    }
    return pic.canvas();
  }

  function makeCloud(id) {
    const c = LOOKS[id].clouds;
    if (!c) return null;
    const len = rand(26, 56);
    const w = Math.ceil(len * 2.4);
    const h = Math.ceil(len * 0.9 + 14);
    const pic = new Pic(w, h);
    const by = h - 7;
    const puffs = [];
    for (let k = 0; k < 7; k++) {
      const u = k / 6;
      const s = Math.sin(u * Math.PI);
      puffs.push([w / 2 + (u - 0.5) * len * 1.7, by - s * len * 0.22 - rand(0, 3), 5 + s * len * 0.26 + rand(0, 3)]);
    }
    for (let y = 0; y < by + 5; y++) {
      for (let x = 0; x < w; x++) {
        let best = -9;
        for (const [px, py, r] of puffs) if (Math.hypot(x - px, y - py) < r) best = Math.max(best, (py - y + (px - x) * 0.3) / r + 0.25);
        if (best > -9) pic.put(x, y, c[best > 0.1 ? 0 : best > -0.45 ? 1 : 2]);
      }
    }
    return pic.canvas();
  }

  Object.assign(L, { GW, GH, LW, LH, T, Painter, makeSky, makeFar, makeCloud });
})();
