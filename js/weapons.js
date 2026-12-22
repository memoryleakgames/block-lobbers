// Weapon list (stats and descriptions) and the pixel sprites for every projectile.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});

  // blast: crater = ground removed (px), radius = damage reach (px),
  //        damage = max damage at the center / on a direct hit, size = shake and boom size.
  // For weapons that make several blasts (triple, cluster, rain, air drop) damage is per blast,
  // set so a perfect hit lands near a Bomb's 35, and an average hit much less.
  const WEAPONS = [
    // Booms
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
    { id: "grenade", name: "Timer Grenade", ammo: 5, kind: "grenade", fuse: 3,
      blast: { crater: 38, radius: 54, damage: 30, size: 2 },
      desc: "Bounces around and explodes after 3 seconds." },
    // Movers
    { id: "roller", name: "Roller", ammo: 5, kind: "roller",
      blast: { crater: 32, radius: 46, damage: 28, size: 2 },
      desc: "Lands, rolls along the ground, then explodes." },
    { id: "digger", name: "Digger", ammo: 5, kind: "digger",
      blast: { crater: 34, radius: 46, damage: 28, size: 2 },
      desc: "Drills into the ground, then explodes." },
    { id: "arrow", name: "Arrow", ammo: 6, kind: "impact", gScale: 0, fixedSpeed: 760,
      blast: { crater: 10, radius: 20, damage: 22, size: 1 },
      desc: "Flies dead straight. Power doesn't matter." },
    { id: "boulder", name: "Big Boulder", ammo: 3, kind: "impact",
      blast: { crater: 64, radius: 50, damage: 18, size: 3 },
      desc: "Low damage, giant crater. Knock the ground away!" },
    { id: "snowball", name: "Snowball", ammo: 4, kind: "snowball",
      blast: { crater: 26, radius: 34, damage: 35, size: 2, look: "snow" },
      desc: "Rolls and grows. The farther, the harder it hits." },
    { id: "cow", name: "Cow", ammo: 3, kind: "cow",
      blast: { crater: 40, radius: 78, damage: 30, size: 3, look: "fart" },
      desc: "Wanders around, then lets out a giant fart." },
    // From the sky
    { id: "rain", name: "Sky Rain", ammo: 4, kind: "rain",
      blast: { crater: 16, radius: 26, damage: 9, size: 1 },
      desc: "Splits into 5 drops at the top of its arc." },
    { id: "firework", name: "Firework", ammo: 1, kind: "firework",
      blast: { crater: 30, radius: 50, damage: 30, size: 2, colorful: true },
      desc: "After its peak it curves toward the other player." },
    { id: "airdrop", name: "Air Drop", ammo: 2, kind: "airdrop", sprite: "flare",
      blast: { crater: 28, radius: 40, damage: 18, size: 2 },
      desc: "Throw a flare. A plane drops 3 bombs where it lands." },
    { id: "disco", name: "Disco Ball", ammo: 1, kind: "disco", noAim: true,
      blast: { crater: 8, radius: 0, damage: 4, size: 0 },
      desc: "Drops from the sky and fires lasers. No aiming needed!" },
    { id: "piano", name: "Piano Drop", ammo: 2, kind: "piano", sprite: "note",
      blast: { crater: 34, radius: 54, damage: 35, size: 3, look: "piano" },
      desc: "Throw a note. A piano falls where it lands." },
    { id: "tornado", name: "Tornado", ammo: 2, kind: "tornado",
      blast: { crater: 12, radius: 0, damage: 15, size: 1 },
      desc: "Tears along the ground and tosses players." },
    // Tricks
    { id: "whoopee", name: "Whoopee Cushion", ammo: 3, kind: "whoopee",
      blast: { crater: 0, radius: 80, damage: 5, size: 1 },
      desc: "Launches whoever is near into the air." },
    { id: "shrink", name: "Shrink Ray", ammo: 2, kind: "shrink", gScale: 0, fixedSpeed: 900, sprite: "ray",
      blast: { crater: 0, radius: 0, damage: 0, size: 0 },
      desc: "Straight beam. Half size and half damage for 2 turns." },
    { id: "block", name: "Block Bomb", ammo: 4, kind: "mound",
      blast: { crater: 0, radius: 0, damage: 0, size: 0 },
      desc: "Builds a hill. Hide behind it, or bury someone." },
    { id: "swap", name: "Swap", ammo: 2, kind: "swap", noAim: true,
      blast: { crater: 0, radius: 0, damage: 0, size: 0 },
      desc: "You and the other player trade places." },
    // Super weapons. The duck and the nuke wipe out the whole map and end the round on the spot.
    { id: "jail", name: "Jail", ammo: 1, kind: "jail", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 0, size: 0 },
      desc: "SUPER! Locks up the other player. They miss a turn!" },
    { id: "ginger", name: "Gingerbread Man", ammo: 1, kind: "ginger", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 5, size: 0 },
      desc: "SUPER! Bounces around all match and smacks them every turn." },
    { id: "duck", name: "Giant Rubber Duck", ammo: 1, kind: "duck", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 100, size: 3 },
      desc: "SUPER! A giant duck squashes everything. You win!" },
    { id: "nuke", name: "Nuke", ammo: 1, kind: "nuke", noAim: true, super: true,
      blast: { crater: 0, radius: 0, damage: 100, size: 3 },
      desc: "SUPER! Blows up the whole world. Everybody loses!" },
  ];

  // The weapon menu's tabs. Each shows the next `size` weapons of the list above (six at most:
  // more won't fit a small phone).
  const WEAPON_TABS = [
    { id: "booms", name: "Booms", icon: "bomb", size: 6 },
    { id: "movers", name: "Movers", icon: "roller", size: 6 },
    { id: "sky", name: "From the sky", icon: "rain", size: 6 },
    { id: "tricks", name: "Tricks", icon: "swap", size: 4 },
    { id: "supers", name: "Supers", icon: "duck", size: 4 },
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

  // Gingerbread man: k edge, g cookie, d darker cookie, w icing, e eyes, m cheeky mouth,
  // r and y candy buttons, T = the bow tie in the color of the player who sent him.
  const GINGER = [
    ".....kkkkkk.....",
    "....kggggggk....",
    "...kgwggggwgk...",
    "...kgegggegdk...",
    "...kgegggegdk...",
    "...kgggggggdk...",
    "...kgmgggmgdk...",
    "....kgmmmgdk....",
    ".kkkkTTgTTkkkk..",
    "kgggggTTTggggdk.",
    "kwggggTgTggggwk.",
    "kggggggrggggddk.",
    ".kkkkgggggdkkk..",
    "....kggyggdk....",
    "....kgggggdk....",
    "...kgggrgggdk...",
    "...kggggggddk...",
    "..kggggkkgggdk..",
    "..kwgwgk.kwgwdk.",
    "..kggggk.kgggdk.",
    "...kkkk...kkkk..",
  ];
  // Feet at x, y. s = pixel size, dir = 1 or -1, squish: under 1 = squashed flat, over 1 = stretched.
  function drawGinger(c, x, y, s, dir, team = "#ef4444", squish = 1) {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale((dir || 1) * (2 - squish), squish);
    drawMap(c, GINGER, { k: "#5b2f17", g: "#c67d3a", d: "#a5622b", w: "#fff7e6", e: "#2a1408", m: "#fff7e6", r: "#ef4444", y: "#4ade80", T: team }, -8 * s, 0, s, 1, 1);
    c.restore();
  }

  const COW = [
    "............H.H.",
    "T..........WWWW.",
    "T.WWWKKWWWWWEWWP",
    "TWWKKKKWWWWWWWPP",
    ".WWKKKWWWKKWWWPP",
    ".WWWWWWWKKKW....",
    ".WWWWWWWWKWW....",
    ".WPPWWWWWWWW....",
  ];
  const PIANO = [
    "KKKKKKKKKKKKKK",
    "KLLLLLLLLLLLLK",
    "KBBRRBBBBRRBBK",
    "KBBBBBBBBBBBBK",
    "KKKKKKKKKKKKKK",
    "KWKWWKWKWWKWWK",
    "KWWWWWWWWWWWWK",
    "KBBBBBBBBBBBBK",
    "KBBBBBYYBBBBBK",
    "KK..........KK",
  ];
  const WHOOPEE = [
    "......OO..",
    "......RR..",
    "..RRRRRR..",
    ".RPPRRRRR.",
    "RPPRRRRRRR",
    "RPRRRRRRRR",
    "RRRRRRRRDR",
    ".RRRRRRDD.",
    "..DDDDDD..",
  ];

  // Cow with its feet at (x, y). strain = eyes shut (or upside down in the air). t moves the legs.
  function drawCow(c, x, y, size, face, strain, t) {
    const colors = { W: "#fbf7ef", K: "#3a3140", P: "#f7a8b8", H: "#d9c08a", T: "#3a3140", E: strain ? "#f7a8b8" : "#1b1b1b" };
    drawMap(c, COW, colors, x - face * 7 * size, y - 2 * size, size, face, 1);
    const step = Math.floor(t * 8) % 2;
    c.fillStyle = "#3a3140";
    [1, 3, 9, 11].forEach((dx, i) => {
      const lift = (i + step) % 2 && t ? 1 : 0;
      const px = x - face * 7 * size + face * dx * size - (face < 0 ? size : 0);
      c.fillRect(Math.round(px), Math.round(y - 2 * size), Math.ceil(size), Math.round(size * (2 - lift)));
    });
  }

  // Upright piano with its bottom at (x, y).
  function drawPiano(c, x, y, size, tilt = 0) {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.rotate(tilt);
    drawMap(c, PIANO, { K: "#2a1a22", B: "#8a4b32", L: "#c07a4c", R: "#ffd34d", W: "#fbf7ea", Y: "#ffd34d" }, -7 * size, 0, size, 1, 1);
    c.restore();
  }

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
      case "snowball":
        box(8, "#a9c4e2");
        rect(rx - 6, ry - 4, 12, 8, "#a9c4e2");
        rect(rx - 4, ry - 6, 8, 12, "#a9c4e2");
        rect(rx - 5, ry - 4, 9, 7, "#ffffff");
        rect(rx - 3, ry - 5, 6, 9, "#ffffff");
        rect(rx + 1, ry, 2, 2, "#d5e4f4");
        rect(rx - 3, ry + 1, 2, 1, "#d5e4f4");
        break;
      case "cow": // menu icon
        drawCow(c, x, y + 6, 1.15, 1, false, 0);
        break;
      case "note":
        rect(rx - 5, ry + 1, 5, 4, "#1e1b2e");
        rect(rx + 2, ry - 1, 5, 4, "#1e1b2e");
        rect(rx - 2, ry - 8, 2, 11, "#1e1b2e");
        rect(rx + 5, ry - 10, 2, 11, "#1e1b2e");
        rect(rx - 2, ry - 10, 9, 3, "#ffd34d");
        rect(rx - 4, ry + 2, 2, 1, "#ffffff");
        break;
      case "piano":
        drawPiano(c, x, y + 6, 1.2);
        break;
      case "whoopee":
        drawMap(c, WHOOPEE, { R: "#ef5a78", P: "#ffb3c2", D: "#b3324f", O: "#7c1f38" }, x - 6, y + 6, 1.25, 1, 1);
        break;
      case "shrink": // menu icon: the ray gun
        rect(rx - 7, ry - 3, 9, 6, "#8b5cf6");
        rect(rx - 7, ry - 3, 9, 2, "#c4b5fd");
        rect(rx - 6, ry + 3, 3, 4, "#4c1d95");
        rect(rx + 2, ry - 4, 2, 8, "#fde047");
        rect(rx + 4, ry - 2, 2, 4, "#c4b5fd");
        rect(rx + 7, ry - 1, 2, 2, "#f0abfc");
        break;
      case "block":
        box(12, "#4a2f22");
        box(10, "#a96d3e");
        rect(rx - 5, ry - 5, 10, 3, "#8fdc4e");
        rect(rx - 5, ry - 2, 3, 1, "#4fb544");
        rect(rx + 1, ry - 2, 2, 1, "#4fb544");
        rect(rx - 2, ry + 1, 2, 2, "#744636");
        rect(rx + 2, ry + 3, 2, 1, "#744636");
        break;
      case "tornado":
        [[-7, 14], [-6, 12], [-4, 9], [-3, 7], [-1, 4], [0, 2]].forEach(([dx, w], i) => {
          rect(rx + dx + (i % 2 ? 1 : -1), ry - 7 + i * 2.4, w, 2, i % 2 ? "#94a3b8" : "#e2e8f0");
        });
        break;
      case "ginger":
        drawGinger(c, x, y + 9, 0.88, 1);
        break;
      case "jail":
        rect(rx - 8, ry - 8, 16, 3, "#64748b");
        rect(rx - 8, ry - 8, 16, 1, "#cbd5e1");
        rect(rx - 8, ry + 5, 16, 3, "#475569");
        for (let i = 0; i < 4; i++) rect(rx - 7 + i * 4, ry - 5, 2, 10, i % 2 ? "#94a3b8" : "#cbd5e1");
        rect(rx - 2, ry - 1, 5, 4, "#facc15");
        rect(rx, ry, 1, 2, "#713f12");
        break;
      case "swap":
        rect(rx - 7, ry - 4, 10, 2, "#60a5fa");
        rect(rx + 1, ry - 6, 2, 6, "#60a5fa");
        rect(rx + 3, ry - 5, 2, 4, "#60a5fa");
        rect(rx - 3, ry + 3, 10, 2, "#fb923c");
        rect(rx - 3, ry + 1, 2, 6, "#fb923c");
        rect(rx - 5, ry + 2, 2, 4, "#fb923c");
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

  Object.assign(L, { WEAPONS, WEAPON_TABS, drawCow, drawGinger, drawPiano, drawSprite, drawDiscoBall, drawDuck, drawNuke, weaponIcon });
})();
