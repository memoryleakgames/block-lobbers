// Weapon list (stats and descriptions) and the pixel sprites for every projectile.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});

  // blast: crater = ground removed (px), radius = damage reach (px),
  //        damage = max damage at the center / on a direct hit, size = shake and boom size.
  // For weapons that make several blasts (triple, cluster, rain, air drop) damage is per blast,
  // set so a perfect hit lands near a Bomb's 35, and an average hit much less.
  const WEAPONS = [
    { id: "rock", name: "Rock", ammo: Infinity, kind: "impact",
      blast: { crater: 20, radius: 30, damage: 20, size: 1 },
      desc: "Simple and reliable. Never runs out." },
    { id: "bouncer", name: "Bouncer", ammo: 10, kind: "bouncer", bounces: 1,
      blast: { crater: 28, radius: 42, damage: 25, size: 2 },
      desc: "Bounces once, then explodes." },
    { id: "bomb", name: "Bomb", ammo: 5, kind: "impact",
      blast: { crater: 46, radius: 62, damage: 35, size: 3 },
      desc: "Big blast, big crater." },
    { id: "triple", name: "Triple Shot", ammo: 6, kind: "triple", sprite: "pellet",
      blast: { crater: 16, radius: 26, damage: 12, size: 1 },
      desc: "Three small rocks in a spread." },
    { id: "cluster", name: "Cluster Bomb", ammo: 4, kind: "cluster",
      blast: { crater: 18, radius: 30, damage: 12, size: 1 },
      sub: { crater: 16, radius: 28, damage: 10, size: 1 },
      desc: "Bursts into 4 bomblets when it lands." },
    { id: "rain", name: "Sky Rain", ammo: 4, kind: "rain",
      blast: { crater: 16, radius: 26, damage: 9, size: 1 },
      desc: "Splits into 5 drops at the top of its arc." },
    { id: "roller", name: "Roller", ammo: 5, kind: "roller",
      blast: { crater: 32, radius: 46, damage: 28, size: 2 },
      desc: "Lands, rolls along the ground, then explodes." },
    { id: "digger", name: "Digger", ammo: 5, kind: "digger",
      blast: { crater: 34, radius: 46, damage: 28, size: 2 },
      desc: "Drills into the ground, then explodes." },
    { id: "grenade", name: "Timer Grenade", ammo: 5, kind: "grenade", fuse: 3,
      blast: { crater: 38, radius: 54, damage: 30, size: 2 },
      desc: "Bounces around and explodes after 3 seconds." },
    { id: "arrow", name: "Arrow", ammo: 6, kind: "impact", gScale: 0, fixedSpeed: 760,
      blast: { crater: 10, radius: 20, damage: 22, size: 1 },
      desc: "Flies dead straight. Power doesn't matter." },
    { id: "boulder", name: "Big Boulder", ammo: 3, kind: "impact",
      blast: { crater: 64, radius: 50, damage: 18, size: 3 },
      desc: "Low damage, giant crater. Knock the ground away!" },
    { id: "firework", name: "Firework", ammo: 1, kind: "firework",
      blast: { crater: 30, radius: 50, damage: 30, size: 2, colorful: true },
      desc: "After its peak it curves toward the other player." },
    { id: "airdrop", name: "Air Drop", ammo: 2, kind: "airdrop", sprite: "flare",
      blast: { crater: 28, radius: 40, damage: 18, size: 2 },
      desc: "Throw a flare. A plane drops 3 bombs where it lands." },
    { id: "disco", name: "Disco Ball", ammo: 1, kind: "disco", noAim: true,
      blast: { crater: 8, radius: 0, damage: 4, size: 0 },
      desc: "Drops from the sky and fires lasers. No aiming needed!" },
    // Super weapons: they wipe out the whole map and end the round on the spot.
    { id: "duck", name: "Giant Rubber Duck", ammo: 1, kind: "duck", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 100, size: 3 },
      desc: "SUPER! A giant duck squashes everything. You win!" },
    { id: "nuke", name: "Nuke", ammo: 1, kind: "nuke", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 100, size: 3 },
      desc: "SUPER! Blows up the whole world. Everybody loses!" },
  ];

  // Pixel maps for the super weapons (one letter per pixel, "." = empty).
  const DUCK = [
    "......YYYY......",
    ".....YYYYYY.....",
    "....YYYYYWKY....",
    "....YYYYYKKYOO..",
    "....YYYYYYYYOOOO",
    ".....YYYYYYOOO..",
    "......YYYYY.....",
    "Y....YYYYYYY....",
    "YY..YYYYYYYYYY..",
    "YYYYYYDDDDYYYYY.",
    "YYYYYYYDDDDYYYYY",
    ".YYYYYYYYYYYYYYY",
    "..DYYYYYYYYYYYD.",
    "....DDDDDDDDDD..",
  ];
  const NUKE = [
    "..KKKK..",
    ".KKKKKK.",
    "KK.GG.KK",
    "...GG...",
    "..GGGG..",
    ".GGGGGG.",
    ".GYKYKG.",
    ".GKYKYG.",
    ".GYKYKG.",
    ".GGGGGG.",
    ".LGGGGG.",
    "..LGGG..",
    "...LG...",
  ];

  // Draws a pixel map. Facing right, (x, y) is the left edge (right edge when face = -1)
  // and the bottom (alignY = 1) or vertical center (alignY = 0.5).
  function drawMap(c, map, colors, x, y, size, face, alignY) {
    const top = y - map.length * size * alignY;
    map.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const col = colors[row[rx]];
        if (!col) continue;
        c.fillStyle = col;
        const px = face > 0 ? x + rx * size : x - (rx + 1) * size;
        c.fillRect(Math.round(px), Math.round(top + ry * size), Math.ceil(size), Math.ceil(size));
      }
    });
  }

  // Rubber duck centered on x with its bottom at y. alarm = flash red (about to blow).
  function drawDuck(c, x, y, size, face, alarm) {
    const colors = alarm
      ? { Y: "#ef4444", D: "#b91c1c", K: "#1b1b1b", W: "#ffffff", O: "#fde047" }
      : { Y: "#facc15", D: "#eab308", K: "#1b1b1b", W: "#ffffff", O: "#f97316" };
    drawMap(c, DUCK, colors, x - face * 8 * size, y, size, face, 1);
  }

  // Falling nuke (nose down) centered on x, y.
  function drawNuke(c, x, y, size) {
    drawMap(c, NUKE, { K: "#1f2937", G: "#64748b", L: "#94a3b8", Y: "#facc15" }, x - 4 * size, y, size, 1, 0.5);
  }

  // Draws a projectile sprite centered at (x, y). t = time (flicker / spin),
  // ang = flight direction in radians (for pointed things like arrows).
  function drawSprite(c, id, x, y, t, ang) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const box = (s, col, dx = 0, dy = 0) => {
      c.fillStyle = col;
      c.fillRect(rx + dx - s / 2, ry + dy - s / 2, s, s);
    };
    const rect = (x0, y0, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x0, y0, w, h);
    };
    const rotated = (fn) => {
      c.save();
      c.translate(rx, ry);
      c.rotate(ang || 0);
      fn();
      c.restore();
    };

    switch (id) {
      case "rock":
        box(8, "#4b5059");
        box(6, "#8a8f98");
        rect(rx - 3, ry - 3, 2, 2, "#c4c8cf");
        break;
      case "bouncer":
        box(8, "#166534");
        box(6, "#4ade80");
        rect(rx - 3, ry - 3, 2, 2, "#dcfce7");
        break;
      case "bomb":
        box(10, "#0f172a");
        box(8, "#334155");
        rect(rx - 4, ry - 4, 2, 2, "#94a3b8");
        rect(rx, ry - 8, 2, 3, "#78350f");
        rect(rx, ry - 10, 2, 2, Math.floor(t * 20) % 2 ? "#fde047" : "#f97316");
        break;
      case "pellet":
        box(6, "#4b5059");
        box(4, "#9ca3af");
        break;
      case "triple": // menu icon only
        for (const [dx, dy] of [[-5, 3], [0, -3], [5, 3]]) {
          box(6, "#4b5059", dx, dy);
          box(4, "#9ca3af", dx, dy);
        }
        break;
      case "cluster":
        box(10, "#450a0a");
        box(8, "#b91c1c");
        rect(rx - 2, ry - 2, 2, 2, "#fecaca");
        rect(rx + 1, ry + 1, 2, 2, "#fecaca");
        rect(rx, ry - 8, 2, 3, "#78350f");
        rect(rx, ry - 10, 2, 2, Math.floor(t * 20) % 2 ? "#fde047" : "#f97316");
        break;
      case "bomblet":
        box(6, "#450a0a");
        box(4, "#ef4444");
        break;
      case "rain":
        box(9, "#075985");
        box(7, "#38bdf8");
        rect(rx - 3, ry - 3, 2, 2, "#e0f2fe");
        break;
      case "drop":
        box(5, "#0369a1");
        box(3, "#7dd3fc");
        break;
      case "roller":
        c.save();
        c.translate(rx, ry);
        c.rotate(t * 8);
        rect(-6, -6, 12, 12, "#713f12");
        rect(-5, -5, 10, 10, "#ca8a04");
        rect(-5, -1, 10, 2, "#713f12");
        rect(-1, -5, 2, 10, "#713f12");
        rect(-1, -1, 2, 2, "#fde68a");
        c.restore();
        break;
      case "digger":
        rotated(() => {
          rect(-6, -3, 9, 6, "#64748b");
          rect(-4, -3, 2, 6, "#facc15");
          rect(3, -3, 2, 6, "#cbd5e1");
          rect(5, -2, 2, 4, "#cbd5e1");
          rect(7, -1, 2, 2, "#e2e8f0");
        });
        break;
      case "grenade":
        box(10, "#1a2e05");
        box(8, "#4d7c0f");
        rect(rx - 4, ry - 1, 8, 1, "#365314");
        rect(rx - 1, ry - 8, 4, 3, "#94a3b8");
        rect(rx + 3, ry - 9, 3, 2, "#cbd5e1");
        break;
      case "arrow":
        rotated(() => {
          rect(-8, -1, 13, 2, "#92400e");
          rect(5, -2, 4, 4, "#94a3b8");
          rect(9, -1, 2, 2, "#cbd5e1");
          rect(-10, -3, 3, 2, "#ef4444");
          rect(-10, 1, 3, 2, "#ef4444");
        });
        break;
      case "boulder":
        box(16, "#44403c");
        box(14, "#78716c");
        rect(rx - 5, ry - 5, 4, 3, "#a8a29e");
        rect(rx + 1, ry + 1, 3, 1, "#44403c");
        rect(rx - 2, ry + 3, 2, 1, "#44403c");
        break;
      case "firework":
        rotated(() => {
          rect(-12, -1, 6, 2, "#a16207");
          rect(-6, -3, 10, 6, "#dc2626");
          rect(-2, -3, 2, 6, "#fde047");
          rect(4, -2, 3, 4, "#fde047");
          rect(7, -1, 2, 2, "#fde047");
          rect(-8, -2, 2, 4, Math.floor(t * 24) % 2 ? "#fde047" : "#fb923c");
        });
        break;
      case "flare":
        rotated(() => {
          rect(-5, -2, 9, 4, "#b91c1c");
          rect(-5, -2, 9, 1, "#ef4444");
          rect(4, -2, 2, 4, "#fde047");
          rect(6, -1, 2, 2, Math.floor(t * 24) % 2 ? "#fff7cc" : "#f97316");
        });
        break;
      case "airdrop": // menu icon: flare plus a little bomb
        drawSprite(c, "flare", x - 3, y + 4, 0, -Math.PI / 4);
        drawSprite(c, "dropbomb", x + 5, y - 4, 0, 0);
        break;
      case "dropbomb":
        box(8, "#1f2937");
        box(6, "#475569");
        rect(rx - 4, ry - 7, 8, 2, "#94a3b8");
        rect(rx - 1, ry - 5, 2, 1, "#94a3b8");
        break;
      case "disco":
        drawDiscoBall(c, rx, ry, t, 2);
        break;
      case "duck":
        drawDuck(c, x, y + 8, 1.1, 1, false);
        break;
      case "nuke":
        drawNuke(c, x, y, 1.3);
        break;
      default:
        box(6, "#ffffff");
    }
  }

  // Shiny blocky disco ball made of square tiles. tile = tile size in px.
  function drawDiscoBall(c, x, y, spin, tile) {
    const colors = ["#f8fafc", "#cbd5e1", "#94a3b8", "#e2e8f0", "#f472b6", "#38bdf8", "#facc15"];
    for (let ty = -3; ty <= 3; ty++) {
      for (let tx = -3; tx <= 3; tx++) {
        if ((tx + 0.5) ** 2 + (ty + 0.5) ** 2 > 12.5) continue;
        const k = Math.abs(tx * 3 + ty * 5 + Math.floor(spin * 6)) % colors.length;
        c.fillStyle = colors[k];
        c.fillRect(x + tx * tile, y + ty * tile, tile, tile);
      }
    }
    c.fillStyle = "#ffffff";
    c.fillRect(x - 2 * tile, y - 2 * tile, tile, tile);
  }

  // Small picture of a weapon for menus (data: URL).
  const iconCache = new Map();
  function weaponIcon(id) {
    if (iconCache.has(id)) return iconCache.get(id);
    const cv = document.createElement("canvas");
    cv.width = 36;
    cv.height = 36;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.translate(18, 18);
    c.scale(1.8, 1.8);
    drawSprite(c, id, 0, 0, 0, -Math.PI / 4);
    const url = cv.toDataURL();
    iconCache.set(id, url);
    return url;
  }

  Object.assign(L, { WEAPONS, drawSprite, drawDiscoBall, drawDuck, drawNuke, weaponIcon });
})();
