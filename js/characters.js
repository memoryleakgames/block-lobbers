// Playable characters: blocky pixel figures, each tinted with the player's team color.
(function () {
  "use strict";

  const L = (window.Lobbers = window.Lobbers || {});
  const SKIN = "#f2c28b";

  const TEAMS = [
    { main: "#3b82f6", dark: "#1e4fd0", light: "#93c5fd" }, // blue player
    { main: "#f97316", dark: "#c2410c", light: "#fdba74" }, // orange player
  ];

  // Each character is drawn facing right in "pixel" units with the feet at (0, 0).
  // The game draws them at 2x. R(x, y, w, h, color) fills one rectangle (mirrored
  // automatically when facing left). top = height of the head or hat above the feet.
  // arm = [sleeve color, hand color] for the throwing arm.
  const CHARACTERS = [
    {
      id: "kid", name: "Kid", top: 28,
      say: { hurt: ["Ow!", "Mooom!", "Not fair!"], taunt: ["Ha! Missed!", "Nope!", "Too slow!"], win: ["Easy peasy!", "Woo-hoo!"] },
      arm: (tm) => [tm.dark, SKIN],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#26314a"); R(1, -9, 4, 9, "#26314a");
        R(-5, -2, 4, 2, "#2b2b2b"); R(1, -2, 4, 2, "#2b2b2b");
        R(-6, -18, 12, 10, tm.main); R(-6, -18, 2, 10, tm.dark); R(-6, -10, 12, 2, tm.dark);
        R(-5, -27, 10, 9, SKIN);
        R(-5, -28, 10, 3, "#5b3a1e"); R(-5, -26, 3, 5, "#5b3a1e");
        R(1, -23, 2, 2, "#1b1b1b");
      },
    },
    {
      id: "robot", name: "Robot", top: 34,
      say: { hurt: ["OUCH. ERROR.", "DOES NOT COMPUTE"], taunt: ["MISS DETECTED.", "BEEP BOOP. HA."], win: ["VICTORY.EXE"], fall: ["WHEEE.EXE"] },
      arm: () => ["#6b7280", "#374151"],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#6b7280"); R(1, -9, 4, 9, "#6b7280");
        R(-6, -2, 5, 2, "#374151"); R(1, -2, 5, 2, "#374151");
        R(-7, -19, 14, 11, "#9ca3af"); R(-7, -19, 2, 11, "#6b7280"); R(-7, -9, 14, 1, "#6b7280");
        R(0, -17, 4, 3, tm.main); R(-3, -13, 2, 2, "#4b5563"); R(1, -13, 2, 2, "#4b5563");
        R(-5, -28, 10, 9, "#cbd5e1"); R(-5, -28, 2, 9, "#94a3b8");
        R(-1, -25, 6, 3, tm.main); R(3, -25, 1, 1, "#ffffff");
        R(-1, -32, 2, 4, "#4b5563"); R(-2, -34, 4, 2, "#ef4444");
      },
    },
    {
      id: "astronaut", name: "Astronaut", top: 30,
      say: { hurt: ["Houston, ouch!", "Oof!"], taunt: ["Missed by a light-year!", "Not even close!"], win: ["One giant win!"] },
      arm: () => ["#e5e7eb", "#9ca3af"],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#e5e7eb"); R(1, -9, 4, 9, "#e5e7eb");
        R(-5, -3, 4, 3, "#9ca3af"); R(1, -3, 4, 3, "#9ca3af");
        R(-9, -19, 3, 10, "#cbd5e1");
        R(-6, -18, 12, 10, "#f8fafc"); R(-6, -18, 2, 10, "#e2e8f0"); R(-6, -14, 12, 2, tm.main);
        R(-6, -30, 12, 12, "#f8fafc"); R(-6, -30, 2, 12, "#e2e8f0");
        R(-1, -27, 6, 6, "#1e293b"); R(0, -26, 2, 2, tm.light);
      },
    },
    {
      id: "pirate", name: "Pirate", top: 30,
      say: { hurt: ["Arrr!", "Shiver me timbers!"], taunt: ["Ye missed, matey!", "Arrr, nope!"], win: ["Yo ho ho!"], self: ["Blimey..."] },
      arm: () => ["#e5e7eb", SKIN],
      draw(R, tm) {
        R(-5, -9, 4, 9, "#1f2937"); R(1, -9, 4, 9, "#1f2937");
        R(-5, -3, 4, 3, "#0f0f0f"); R(1, -3, 4, 3, "#0f0f0f");
        R(-6, -18, 12, 10, "#f8fafc"); R(-6, -16, 12, 2, tm.main); R(-6, -13, 12, 2, tm.main);
        R(-6, -10, 12, 2, "#3f2a1d"); R(0, -10, 2, 2, "#facc15");
        R(-5, -27, 10, 9, SKIN);
        R(-2, -21, 7, 3, "#1f1f1f"); R(-1, -19, 5, 2, "#1f1f1f");
        R(-5, -30, 10, 3, tm.main); R(-7, -29, 2, 3, tm.dark);
        R(-5, -25, 10, 1, "#111111"); R(1, -25, 3, 3, "#111111");
      },
    },
    {
      id: "wizard", name: "Wizard", top: 41,
      say: { hurt: ["My beard!", "Ouch, my hat!"], taunt: ["Ha! Magic shield!", "Missed me!"], win: ["Abraca-WIN!"] },
      arm: (tm) => [tm.dark, SKIN],
      draw(R, tm) {
        R(-4, -2, 3, 2, "#3f2a1d"); R(2, -2, 3, 2, "#3f2a1d");
        R(-7, -18, 14, 16, tm.main); R(-7, -18, 2, 16, tm.dark); R(-7, -4, 14, 2, tm.dark);
        R(-5, -27, 10, 9, SKIN);
        R(1, -24, 2, 2, "#1b1b1b");
        R(-2, -21, 8, 3, "#f1f5f9"); R(-1, -18, 6, 4, "#f1f5f9"); R(0, -14, 4, 3, "#f1f5f9"); R(1, -11, 2, 2, "#f1f5f9");
        R(-7, -29, 14, 2, tm.dark); R(-5, -32, 10, 3, tm.dark); R(-4, -35, 8, 3, tm.dark);
        R(-3, -38, 6, 3, tm.dark); R(-2, -40, 4, 2, tm.dark); R(-1, -41, 3, 1, tm.dark);
        R(-1, -34, 2, 2, "#facc15");
      },
    },
    {
      id: "princess", name: "Princess", top: 34,
      say: { hurt: ["How rude!", "My crown!"], taunt: ["Missed, peasant!", "Hmph!"], win: ["Bow down!"] },
      arm: (tm) => [tm.main, SKIN],
      draw(R, tm) {
        R(-4, -3, 3, 3, "#f472b6"); R(1, -3, 3, 3, "#f472b6");
        R(-7, -12, 14, 10, tm.main); R(-7, -12, 2, 10, tm.dark); R(-7, -4, 14, 2, tm.light);
        R(-5, -18, 10, 6, tm.main); R(-5, -18, 2, 6, tm.dark);
        R(-7, -28, 5, 14, "#facc15");
        R(-5, -27, 10, 9, SKIN);
        R(-5, -29, 10, 3, "#facc15"); R(-5, -27, 3, 3, "#facc15");
        R(1, -23, 2, 2, "#1b1b1b"); R(3, -21, 2, 1, "#f9a8d4");
        R(-4, -31, 8, 2, "#fbbf24"); R(-4, -33, 2, 2, "#fbbf24"); R(-1, -34, 2, 3, "#fbbf24");
        R(2, -33, 2, 2, "#fbbf24"); R(-1, -31, 2, 1, "#ef4444");
      },
    },
    {
      id: "hero", name: "Super Hero", top: 29,
      say: { hurt: ["Not today!", "Oof!"], taunt: ["Too slow!", "Super dodge!"], win: ["Justice!"] },
      arm: (tm) => [tm.main, "#1f2937"],
      draw(R, tm) {
        R(-10, -19, 5, 15, tm.dark); R(-11, -8, 3, 4, tm.dark);
        R(-5, -9, 4, 9, tm.main); R(1, -9, 4, 9, tm.main);
        R(-5, -4, 4, 4, "#1f2937"); R(1, -4, 4, 4, "#1f2937");
        R(-6, -18, 12, 10, tm.main); R(-6, -18, 2, 10, tm.dark);
        R(-1, -16, 4, 3, "#facc15"); R(-6, -10, 12, 2, "#facc15");
        R(-9, -27, 3, 8, "#3b2416");
        R(-5, -27, 10, 9, SKIN);
        R(-5, -29, 10, 3, "#3b2416"); R(-5, -27, 3, 4, "#3b2416");
        R(-1, -25, 7, 3, "#111827"); R(2, -24, 2, 1, "#ffffff");
        R(3, -21, 2, 1, "#e11d48");
      },
    },
    {
      id: "dino", name: "Dino Suit", top: 32,
      say: { hurt: ["RAWR!?", "Ow ow ow!"], taunt: ["RAWR! Missed!", "Ha!"], win: ["RAAAAWR!"], fall: ["RAWR-AAAH!"] },
      arm: () => ["#4ade80", "#16a34a"],
      draw(R, tm) {
        const G = "#4ade80";
        const D = "#16a34a";
        R(-12, -9, 3, 3, G); R(-10, -11, 4, 5, G);
        R(-5, -9, 4, 9, G); R(1, -9, 4, 9, G);
        R(-6, -2, 5, 2, D); R(1, -2, 5, 2, D);
        R(-6, -18, 12, 10, G); R(-6, -18, 2, 10, D); R(-1, -17, 5, 8, "#bbf7d0");
        R(-6, -29, 12, 11, G); R(-6, -29, 2, 11, D);
        R(-1, -25, 6, 6, SKIN); R(2, -23, 2, 2, "#1b1b1b");
        R(-1, -26, 1, 1, "#ffffff"); R(1, -26, 1, 1, "#ffffff"); R(3, -26, 1, 1, "#ffffff");
        R(-8, -27, 2, 2, tm.main); R(-8, -23, 2, 2, tm.main); R(-8, -19, 2, 2, tm.main);
        R(-8, -15, 2, 2, tm.main); R(-4, -31, 2, 2, tm.main); R(-1, -31, 2, 2, tm.main);
      },
    },
    {
      id: "chicken", name: "Chicken", top: 32,
      say: { hurt: ["BAWK!", "BAWK BAWK!?"], taunt: ["Bawk bawk, missed!", "Cluck!"], win: ["Winner winner!"], self: ["Bawk...?"], fall: ["BAAAWK!"], lose: ["bawk..."] },
      arm: () => ["#f8fafc", "#e2e8f0"],
      draw(R, tm) {
        const Wt = "#f8fafc";
        const S = "#e2e8f0";
        R(-3, -8, 2, 8, "#f59e0b"); R(2, -8, 2, 8, "#f59e0b");
        R(-4, -1, 4, 1, "#f59e0b"); R(2, -1, 4, 1, "#f59e0b");
        R(-10, -19, 4, 5, Wt); R(-9, -21, 2, 2, Wt);
        R(-6, -19, 12, 11, Wt); R(-6, -19, 2, 11, S); R(-6, -9, 12, 1, S);
        R(-5, -28, 10, 9, Wt); R(-5, -28, 2, 9, S);
        R(-2, -31, 2, 3, "#ef4444"); R(0, -32, 2, 4, "#ef4444"); R(2, -31, 2, 3, "#ef4444");
        R(5, -24, 3, 2, "#f59e0b"); R(4, -22, 2, 2, "#ef4444");
        R(1, -25, 2, 2, "#1b1b1b");
        R(-3, -19, 6, 2, tm.main); R(-1, -19, 2, 2, tm.dark);
      },
    },
  ];

  // Speech bubble lines used when a character has none of their own for that moment.
  const DEFAULT_LINES = {
    hurt: ["Ouch!", "Hey!", "Ow!"],
    taunt: ["Ha! Missed!", "Nope!"],
    fall: ["Whoa!", "Aaah!"],
    self: ["Oops!", "Whoops..."],
    win: ["Yes!", "I win!"],
    lose: ["Noooo!", "Rematch!"],
  };

  // A random line for a character and a kind of moment.
  function characterLine(id, kind) {
    const own = getCharacter(id).say || {};
    const list = own[kind] || DEFAULT_LINES[kind] || ["..."];
    return list[Math.floor(Math.random() * list.length)];
  }

  function getCharacter(id) {
    return CHARACTERS.find((ch) => ch.id === id) || CHARACTERS[0];
  }

  // Draws a character with its feet at the current origin (call inside a scaled context).
  // face: 1 = right, -1 = left. angle: arm direction in degrees (0 = right, 90 = up).
  function drawCharacter(c, id, team, face, angle, flash) {
    const ch = getCharacter(id);
    const tm = TEAMS[team];
    const R = (x, y, w, h, col) => {
      c.fillStyle = flash ? "#ffffff" : col;
      c.fillRect(face > 0 ? x : -x - w, y, w, h);
    };
    ch.draw(R, tm);
    const [sleeve, hand] = ch.arm(tm);
    c.save();
    c.translate(0, -15);
    c.rotate((-angle * Math.PI) / 180);
    c.fillStyle = flash ? "#ffffff" : sleeve;
    c.fillRect(0, -1.5, 8, 3);
    c.fillStyle = flash ? "#ffffff" : hand;
    c.fillRect(7, -1.5, 3, 3);
    c.restore();
  }

  // Picture of a character for the character select screen (data: URL).
  function characterPreview(id, team, scale = 3) {
    const cv = document.createElement("canvas");
    cv.width = 28 * scale;
    cv.height = 46 * scale;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.translate(15 * scale, 44 * scale);
    c.scale(scale, scale);
    drawCharacter(c, id, team, 1, 35, false);
    return cv.toDataURL();
  }

  Object.assign(L, { TEAMS, CHARACTERS, getCharacter, characterLine, drawCharacter, characterPreview });
})();
