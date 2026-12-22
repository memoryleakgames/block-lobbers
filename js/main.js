// Page wiring: start screen, heads-up display, keyboard, and end screen.
(function () {
  "use strict";

  const L = window.Lobbers;
  const $ = (id) => document.getElementById(id);

  // Names and settings are saved in this browser only (never in the repo).
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : JSON.parse(v);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* storage unavailable: settings just won't be remembered */
      }
    },
  };

  // Touch screens (phones, tablets) get on-screen controls instead of keyboard hints.
  const coarse = window.matchMedia("(pointer: coarse)");
  document.body.classList.toggle("touch", coarse.matches);
  window.addEventListener("touchstart", () => document.body.classList.add("touch"), { once: true, passive: true });

  // Phones held upright get a "turn sideways" message. Checked by measuring the
  // window (and re-checked shortly after a turn, because some phones report the
  // new size late). "Play anyway" hides the message until the page is reloaded.
  let playAnyway = false;
  function checkOrientation() {
    const touch = document.body.classList.contains("touch");
    const vv = window.visualViewport;
    const w = vv ? vv.width : window.innerWidth;
    const h = vv ? vv.height : window.innerHeight;
    document.body.classList.toggle("portrait", touch && !playAnyway && h > w * 1.1);
  }
  const recheck = () => {
    checkOrientation();
    setTimeout(checkOrientation, 250);
    setTimeout(checkOrientation, 800);
  };
  window.addEventListener("resize", recheck);
  window.addEventListener("orientationchange", recheck);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", recheck);
  window.addEventListener("touchstart", recheck, { once: true, passive: true });
  document.getElementById("play-anyway").addEventListener("click", () => {
    playAnyway = true;
    checkOrientation();
  });
  checkOrientation();

  const sound = new L.Sound(); // muted or not comes from the shared Settings (see the end of this file)

  const titleScreen = $("title-screen");
  const overScreen = $("over-screen");
  const hudTop = $("hud-top");
  const hudBottom = $("hud-bottom");
  const banner = $("banner");
  const announcer = $("announcer");
  const muteBtn = $("mute-btn");
  const nameInputs = [$("name-0"), $("name-1")];

  const savedNames = store.get("lobbers.names", ["", ""]);
  nameInputs.forEach((input, i) => (input.value = savedNames[i] || ""));
  // Level choice: "random" or a level id. Pictures are made on first use (they take a moment).
  let level = store.get("lobbers.terrain", "random");
  if (level !== "random" && !(level in L.THEMES)) level = "random";
  const levelMenu = $("level-menu");

  function randomPicture() {
    const cv = document.createElement("canvas");
    cv.width = 288;
    cv.height = 162;
    const c = cv.getContext("2d");
    const colors = ["#3b82f6", "#f97316", "#4ade80", "#facc15", "#f472b6", "#a78bfa"];
    for (let y = 0; y < 162; y += 18) {
      for (let x = 0; x < 288; x += 18) {
        c.fillStyle = colors[(x / 18 + y / 18) % colors.length];
        c.globalAlpha = 0.35;
        c.fillRect(x, y, 18, 18);
      }
    }
    c.globalAlpha = 1;
    c.font = "900 110px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 10;
    c.strokeStyle = "#0f172a";
    c.strokeText("?", 144, 86);
    c.fillStyle = "#ffffff";
    c.fillText("?", 144, 86);
    return cv.toDataURL();
  }
  const levelPicture = (id) => (id === "random" ? randomPicture() : L.levelPreview(id));
  const levelInfo = (id) =>
    id === "random" ? { name: "Random", desc: "A surprise level every game." } : L.THEMES[id];

  function showLevel() {
    const info = levelInfo(level);
    $("level-thumb").src = levelPicture(level);
    $("level-name").textContent = info.name;
    $("level-desc").textContent = info.desc;
    $("level-btn").setAttribute("aria-label", `Level: ${info.name}. Click to change.`);
  }

  let levelItems = null;
  function openLevelMenu() {
    if (!levelItems) {
      levelItems = ["random", ...Object.keys(L.THEMES)].map((id) => {
        const info = levelInfo(id);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "lv-item";
        b.dataset.level = id;
        b.innerHTML = `<img alt=""><span class="lv-name">${info.name}</span><span class="lv-desc">${info.desc}</span>`;
        b.addEventListener("click", () => {
          level = id;
          store.set("lobbers.terrain", level);
          showLevel();
          levelMenu.close();
        });
        $("lv-grid").appendChild(b);
        return b;
      });
    }
    levelItems.forEach((b) => b.classList.toggle("selected", b.dataset.level === level));
    levelMenu.showModal();
    levelItems.find((b) => b.dataset.level === level).focus();
    paintLevels();
  }
  // Draws the missing pictures one at a time, so the menu opens right away on a phone.
  function paintLevels() {
    const b = levelMenu.open && levelItems.find((item) => !item.querySelector("img").src);
    if (!b) return;
    b.querySelector("img").src = levelPicture(b.dataset.level);
    setTimeout(paintLevels, 16);
  }
  levelMenu.addEventListener("click", (e) => {
    if (e.target === levelMenu) levelMenu.close();
  });
  // Afterwards focus "Next", so pressing Enter moves on to character select.
  levelMenu.addEventListener("close", () => $("start-form").querySelector('button[type="submit"]').focus());
  $("level-btn").addEventListener("click", openLevelMenu);
  showLevel();

  const charScreen = $("char-screen");
  const touchControls = $("touch-controls");
  const weaponMenu = $("weapon-menu");
  const ammoText = (n) => (n === Infinity ? "∞" : `×${n}`);

  const turnsText = (n) => `${n} ${n === 1 ? "turn" : "turns"}`;

  // Weapon menu: tabs of up to six weapons, so it fits a small phone without scrolling.
  const tabOf = L.WEAPON_TABS.flatMap((tab, i) => Array(tab.size).fill(i)); // weapon -> tab
  let weaponTab = 0;
  const tabButtons = L.WEAPON_TABS.map((tab, i) => {
    // Not a <button>, so arrow keys and the D-pad stay on the weapons. Tabs have their own keys.
    const b = document.createElement("div");
    b.tabIndex = -1;
    b.className = "wm-tab";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", "wm-grid");
    b.innerHTML = `<img src="${L.weaponIcon(tab.icon)}" alt=""><span>${tab.name}</span>`;
    b.addEventListener("click", () => showWeaponTab(i));
    $("wm-tabs").appendChild(b);
    return b;
  });
  function showWeaponTab(i) {
    weaponTab = (i + tabButtons.length) % tabButtons.length;
    tabButtons.forEach((b, k) => b.setAttribute("aria-selected", String(k === weaponTab)));
    menuItems.forEach((b, k) => (b.hidden = tabOf[k] !== weaponTab));
  }
  // Next or previous tab (bumpers, PgUp / PgDn), with the first usable weapon focused.
  function turnWeaponTab(dir) {
    showWeaponTab(weaponTab + dir);
    const first = menuItems.find((b) => !b.hidden && !b.disabled);
    (first || tabButtons[weaponTab]).focus();
    sound.tick();
  }

  // One button per weapon, with icon, name, ammo and a short description.
  const menuItems = L.WEAPONS.map((w, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = w.super ? "wm-item super" : "wm-item";
    b.innerHTML =
      `<img src="${L.weaponIcon(w.id)}" alt="">` +
      `<span class="wm-name">${w.name}</span><span class="wm-ammo"></span>` +
      `<span class="wm-desc">${w.desc}</span>`;
    b.addEventListener("click", () => {
      game.selectWeapon(i);
      weaponMenu.close();
    });
    $("wm-grid").appendChild(b);
    return b;
  });

  function openWeaponMenu() {
    if (!game.canAct()) return;
    const p = game.players[game.cur];
    menuItems.forEach((b, i) => {
      const left = game.ammoLeft(p, i);
      const wait = left > 0 ? game.turnsToUnlock(p, i) : 0; // super weapons start locked
      b.querySelector(".wm-ammo").textContent = wait ? `🔒${wait}` : ammoText(left);
      b.querySelector(".wm-desc").textContent = wait ? `Unlocks in ${turnsText(wait)}.` : L.WEAPONS[i].desc;
      b.disabled = !game.canUse(p, i);
      b.classList.toggle("locked", wait > 0);
      b.classList.toggle("selected", p.weapon === i);
      const state = wait ? `locked, unlocks in ${turnsText(wait)}` : left === Infinity ? "unlimited" : `${left} left`;
      b.setAttribute("aria-label", `${L.WEAPONS[i].name}, ${state}`);
    });
    game.releaseKeys();
    fillPadHelp(); // the menu's hint names the controller's buttons
    showWeaponTab(tabOf[p.weapon]);
    weaponMenu.showModal();
    menuItems[p.weapon].focus();
  }
  weaponMenu.addEventListener("close", () => {
    if (document.activeElement) document.activeElement.blur();
  });
  // Clicking the dark area around the menu closes it.
  weaponMenu.addEventListener("click", (e) => {
    if (e.target === weaponMenu) weaponMenu.close();
  });
  $("weapon-btn").addEventListener("click", openWeaponMenu);

  // Character select: a grid of characters for each player.
  let chars = store.get("lobbers.chars", ["kid", "princess"]);
  const charRadios = [0, 1].map((pi) =>
    L.CHARACTERS.map((ch) => {
      const label = document.createElement("label");
      label.className = "char-card";
      label.innerHTML =
        `<input type="radio" name="char-${pi}" value="${ch.id}">` +
        `<span><img src="${L.characterPreview(ch.id, pi)}" alt="">${ch.name}</span>`;
      $(`char-grid-${pi}`).appendChild(label);
      return label.querySelector("input");
    })
  );

  function showCharSelect() {
    const names = currentNames();
    [0, 1].forEach((pi) => {
      $(`char-legend-${pi}`).textContent = names[pi];
      const pick = charRadios[pi].find((r) => r.value === chars[pi]) || charRadios[pi][0];
      pick.checked = true;
    });
    titleScreen.hidden = true;
    charScreen.hidden = false;
    charRadios[0].find((r) => r.checked).focus();
  }

  function chosenChars() {
    return [0, 1].map((pi) => (charRadios[pi].find((r) => r.checked) || charRadios[pi][0]).value);
  }

  const cards = [0, 1].map((i) => {
    const el = $(`card-${i}`);
    return {
      el,
      name: el.querySelector(".pc-name"),
      lifeNum: el.querySelector(".pc-life-num"),
      bar: el.querySelector(".life-bar"),
      fill: el.querySelector(".life-fill"),
      chip: el.querySelector(".life-chip"),
    };
  });

  // Only touch the page when a value actually changes.
  const cache = new Map();
  function set(el, prop, value) {
    const key = el;
    let entry = cache.get(key);
    if (!entry) cache.set(key, (entry = {}));
    if (entry[prop] === value) return;
    entry[prop] = value;
    if (prop === "text") el.textContent = value;
    else if (prop === "width") el.style.width = value;
    else if (prop.startsWith("class:")) el.classList.toggle(prop.slice(6), value);
    else el.setAttribute(prop, value);
  }

  function updateHud(game) {
    set($("stage"), "data-state", game.state);
    if (!game.players.length) return;
    const playing = game.state !== "title" && game.state !== "over";
    game.players.forEach((p, i) => {
      const c = cards[i];
      set(c.name, "text", p.name);
      set(c.lifeNum, "text", String(p.life));
      const share = p.life / p.maxLife;
      set(c.fill, "width", `${share * 100}%`);
      set(c.chip, "width", `${share * 100}%`);
      set(c.fill, "class:mid", share <= 0.6 && share > 0.3);
      set(c.fill, "class:low", share <= 0.3);
      set(c.fill, "class:god", game.isGod(p));
      set(c.bar, "aria-valuemax", String(p.maxLife));
      set(c.bar, "aria-valuenow", String(p.life));
      set(c.bar, "aria-label", `${p.name} life`);
      set(c.el, "aria-label", p.name);
      set(c.el, "class:active", playing && game.cur === i);
    });

    const p = game.players[game.cur];
    set($("terrain-name"), "text", game.theme.name);
    set($("turn-label"), "text", playing ? `${p.name}'s turn · ${p.turns + 1}` : "");
    set(hudBottom, "class:p2-turn", game.cur === 1);
    set(touchControls, "class:waiting", !game.canAct());
    set(hudBottom, "class:computer-turn", !!p.cpu);

    const w = L.WEAPONS[p.weapon];
    set($("weapon-icon"), "src", L.weaponIcon(w.id));
    set($("weapon-name"), "text", w.name);
    set($("weapon-ammo"), "text", ammoText(game.ammoLeft(p, p.weapon)));
    set($("weapon-btn"), "aria-label", `Weapon: ${w.name}. Click or press W to choose another.`);
    set($("angle-stat"), "class:dim", !!w.noAim);
    set($("power-stat"), "class:dim", !!(w.noAim || w.fixedSpeed));

    set($("angle-val"), "text", `${Math.round(p.angle)}°`);
    const power = Math.round(p.power);
    set($("power-val"), "text", String(power));
    set($("power-fill"), "width", `${power}%`);
  }

  function showBanner(title, sub, playerIndex) {
    banner.querySelector(".banner-title").textContent = title;
    banner.querySelector(".banner-sub").textContent = sub;
    banner.classList.toggle("p2", playerIndex === 1);
    banner.classList.remove("show");
    void banner.offsetWidth; // restart the CSS animation
    banner.classList.add("show");
  }

  function announce(text) {
    announcer.textContent = text;
  }

  // The last result, for the Share button. Player names stay out of it: they were only typed in for this game.
  let lastResult = null;
  const soloShare = (r) =>
    !r.winner
      ? "I played Block Lobbers against the computer. Nobody won, which feels about right."
      : r.winner.cpu
        ? `I played Block Lobbers against the computer. It won with ${r.winner.life} life left and has already asked for a rematch.`
        : `I beat the computer at Block Lobbers with ${r.winner.life} life left. It says the sun was in its eyes.`;
  window.MLShare($("share-btn"), () => (lastResult.players[1].cpu ? soloShare(lastResult) : lastResult.winner
    ? `We played Block Lobbers. One of us won with ${lastResult.winner.life} life left. The other is being very normal about it.`
    : "We played Block Lobbers. Nobody won, which feels about right.") + "\nhttps://memoryleakgames.com/block-lobbers/");

  function showGameOver(result) {
    lastResult = result;
    const [a, b] = result.players;
    let title;
    let detail;
    if (result.title) {
      title = result.title; // a super weapon ended the round
      detail = result.detail;
    } else if (!result.winner) {
      title = "It's a draw!";
      detail = "Both players ran out of life at the same time.";
    } else {
      const w = result.winner;
      const loser = w === a ? b : a;
      title = `${w.name} wins!`;
      detail = `${loser.name} ran out of life. ${w.name} had ${w.life} left.`;
    }
    $("over-title").textContent = title;
    $("over-detail").textContent = detail;
    overScreen.hidden = false;
    $("again-btn").focus();
    announce(`${title} ${detail}`);
  }

  const game = new L.Game($("game"), $("overlay"), sound, {
    onBanner: showBanner,
    onAnnounce: announce,
    onGameOver: showGameOver,
    onFrame: updateHud,
  });

  L.game = game; // handy for debugging from the browser console

  // Health for both players, remembered in this browser.
  let life = Number(store.get("lobbers.life", L.DEFAULT_LIFE));
  if (!L.LIFE_OPTIONS.includes(life)) life = L.DEFAULT_LIFE;
  L.LIFE_OPTIONS.forEach((n) => {
    const label = document.createElement("label");
    label.className = "chip";
    label.innerHTML = `<input type="radio" name="life" value="${n}"><span>${n}</span>`;
    const radio = label.querySelector("input");
    radio.checked = n === life;
    radio.addEventListener("change", () => {
      life = n;
      store.set("lobbers.life", life);
    });
    $("health-chips").appendChild(label);
  });

  // ---------- Cheats menu ----------
  // Cheats stay on for rematches, but every visit starts without them.
  const cheatsMenu = $("cheats-menu");

  // Small pictures, so the menu works for players who can't read yet.
  function cheatIcon(id) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 48;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    const R = (col, x, y, w, h) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const kid = (x, y, k, team, angle = 35) => {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      L.drawCharacter(c, "kid", team, 1, angle, false);
      c.restore();
    };
    const sprite = (name, x, y, k, t = 0) => {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      L.drawSprite(c, name, 0, 0, t, -Math.PI / 4);
      c.restore();
    };
    if (id === "god0" || id === "god1") {
      kid(22, 47, 1.3, id === "god0" ? 0 : 1);
      R("#facc15", 14, 2, 16, 2);
      R("#facc15", 14, 6, 16, 2);
      R("#facc15", 10, 4, 4, 2);
      R("#facc15", 30, 4, 4, 2);
    } else if (id === "giant") {
      kid(20, 47, 1.65, 0);
      kid(41, 47, 0.45, 1);
    } else if (id === "tiny") {
      kid(23, 40, 0.75, 1);
      R("#facc15", 6, 42, 34, 2);
    } else if (id === "moon") {
      for (let y = -4; y < 4; y++) {
        for (let x = -4; x < 4; x++) {
          if ((x + 0.5) ** 2 + (y + 0.5) ** 2 > 17) continue;
          R((x * 3 + y * 5) % 7 === 0 ? "#dea528" : "#fcd34d", 24 + x * 5, 24 + y * 5, 5, 5);
        }
      }
    } else if (id === "ammo") {
      for (const [x, y] of [[12, 32], [24, 32], [36, 32], [18, 21], [30, 21], [24, 10]]) sprite("rock", x, y, 1.3);
    } else if (id === "booms") {
      [["#ef4444", 20], ["#f97316", 14], ["#fde047", 8]].forEach(([col, r]) => {
        R(col, 24 - r, 24 - r * 0.6, r * 2, r * 1.2);
        R(col, 24 - r * 0.6, 24 - r, r * 1.2, r * 2);
      });
    } else if (id === "bounce") {
      R("#8b6340", 0, 42, 48, 6);
      R("#5eb248", 0, 40, 48, 3);
      for (const [x, y] of [[4, 14], [9, 24], [14, 34], [20, 26], [25, 19], [31, 14]]) R("rgba(255,255,255,0.7)", x, y, 3, 3);
      sprite("bouncer", 40, 11, 1.5);
    } else {
      L.drawDuck(c, 24, 42, 2.6, 1, false);
    }
    return cv.toDataURL();
  }

  const cheatItems = L.CHEATS.map((ch) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "wm-item ch-item";
    b.setAttribute("role", "switch");
    b.innerHTML =
      `<img src="${cheatIcon(ch.id)}" alt=""><span class="wm-name">${ch.name}</span>` +
      `<span class="ch-state" aria-hidden="true"></span><span class="wm-desc">${ch.desc}</span>`;
    b.addEventListener("click", () => {
      sound.unlock();
      game.setCheat(ch.id, !game.cheats[ch.id]);
      sound.select();
      showCheats();
    });
    $("ch-grid").appendChild(b);
    return b;
  });
  document.querySelectorAll("[data-cheats-icon]").forEach((img) => (img.src = cheatIcon("supers")));

  function showCheats() {
    L.CHEATS.forEach((ch, i) => {
      const on = !!game.cheats[ch.id];
      cheatItems[i].setAttribute("aria-checked", String(on));
      cheatItems[i].querySelector(".ch-state").textContent = on ? "ON" : "OFF";
    });
    const count = L.CHEATS.filter((ch) => game.cheats[ch.id]).length;
    document.querySelectorAll("[data-cheats-count]").forEach((el) => (el.textContent = count ? `${count} on` : ""));
    $("cheat-tag").hidden = !count;
    $("ch-note").hidden = !(game.cheats.god0 && game.cheats.god1);
  }
  showCheats();

  document.querySelectorAll("[data-cheats]").forEach((btn) =>
    btn.addEventListener("click", () => {
      cheatsMenu.showModal();
      cheatItems[0].focus();
    })
  );
  $("cheats-done").addEventListener("click", () => cheatsMenu.close());
  $("cheats-off").addEventListener("click", () => {
    L.CHEATS.forEach((ch) => game.cheats[ch.id] && game.setCheat(ch.id, false));
    showCheats();
  });
  cheatsMenu.addEventListener("click", (e) => {
    if (e.target === cheatsMenu) cheatsMenu.close();
  });

  // One player (against the computer, which plays orange) or two, remembered in this browser.
  let onePlayer = store.get("lobbers.mode", 2) === 1;
  let computer = store.get("lobbers.computer", "easy");
  if (!L.COMPUTER_LEVELS.some((l) => l.id === computer)) computer = "easy";
  const modeRadios = [...document.querySelectorAll('input[name="mode"]')];
  function showMode() {
    modeRadios.forEach((r) => (r.checked = (r.value === "1") === onePlayer));
    $("names").classList.toggle("solo", onePlayer);
    $("computer-field").hidden = !onePlayer;
    $("name-field-1").hidden = onePlayer;
  }
  modeRadios.forEach((r) =>
    r.addEventListener("change", () => {
      onePlayer = r.value === "1";
      store.set("lobbers.mode", onePlayer ? 1 : 2);
      showMode();
    })
  );
  L.COMPUTER_LEVELS.forEach((l) => {
    const label = document.createElement("label");
    label.className = "chip";
    label.innerHTML = `<input type="radio" name="computer" value="${l.id}"><span>${l.name}</span>`;
    const radio = label.querySelector("input");
    radio.checked = l.id === computer;
    radio.addEventListener("change", () => {
      computer = l.id;
      store.set("lobbers.computer", computer);
    });
    $("computer-chips").appendChild(label);
  });
  showMode();

  function currentNames() {
    if (onePlayer) return [nameInputs[0].value.trim() || "Player 1", "Computer"];
    return nameInputs.map((input, i) => input.value.trim() || `Player ${i + 1}`);
  }

  // Title screen "Next": save names and terrain, then pick characters.
  function toCharSelect() {
    sound.unlock();
    store.set("lobbers.names", nameInputs.map((input) => input.value.trim()));
    store.set("lobbers.terrain", level);
    showCharSelect();
  }

  function startGame() {
    sound.unlock();
    const terrain = level;
    if (!charScreen.hidden) {
      chars = chosenChars();
      store.set("lobbers.chars", chars);
    }
    titleScreen.hidden = true;
    charScreen.hidden = true;
    overScreen.hidden = true;
    hudTop.hidden = false;
    hudBottom.hidden = false;
    touchControls.hidden = false;
    if (document.activeElement) document.activeElement.blur();
    game.newGame(currentNames(), terrain, chars, life, onePlayer ? computer : null);
  }

  function showTitle() {
    overScreen.hidden = true;
    charScreen.hidden = true;
    hudTop.hidden = true;
    hudBottom.hidden = true;
    touchControls.hidden = true;
    titleScreen.hidden = false;
    game.state = "title";
    game.players = [];
    // New players: controllers are handed out again on their first turns.
    input.assign(0, null);
    input.assign(1, null);
    nameInputs[0].focus();
  }

  // M and the sound button change the Sound setting shared by every MemoryLeak game.
  function toggleMute() {
    sound.unlock();
    window.ML.input.settings.set({ sound: sound.muted });
  }
  // On touch screens the sound button is just a speaker icon (drawn in the CSS), to save space.
  function showMute() {
    const touch = document.body.classList.contains("touch");
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
    muteBtn.setAttribute("aria-label", sound.muted ? "Sound off" : "Sound on");
    muteBtn.firstChild.textContent = touch ? "" : sound.muted ? "Sound off " : "Sound on ";
  }
  showMute();
  window.addEventListener("touchstart", showMute, { once: true, passive: true });

  $("start-form").addEventListener("submit", (e) => {
    e.preventDefault();
    toCharSelect();
  });
  $("char-form").addEventListener("submit", (e) => {
    e.preventDefault();
    startGame();
  });
  $("char-back").addEventListener("click", () => {
    charScreen.hidden = true;
    titleScreen.hidden = false;
    nameInputs[0].focus();
  });
  $("again-btn").addEventListener("click", startGame);
  $("names-btn").addEventListener("click", showTitle);
  muteBtn.addEventListener("click", () => {
    toggleMute();
    muteBtn.blur();
  });

  // Bottom-bar link back to memoryleakgames.com. Leaving ends the game, so ask first.
  $("arcade-btn").addEventListener("click", (e) => {
    if (!window.confirm("Leave this game and go back to the MemoryLeak Games arcade?")) e.preventDefault();
  });

  // Aim assist level (0-3), saved in this browser.
  const assistRadios = [...document.querySelectorAll('input[name="assist"]')];
  function setAssist(level) {
    game.assist = level;
    assistRadios.forEach((r) => (r.checked = Number(r.value) === level));
    store.set("lobbers.assist", level);
  }
  setAssist(Math.max(0, Math.min(3, Number(store.get("lobbers.assist", 0)) || 0)));
  assistRadios.forEach((r) => r.addEventListener("change", () => setAssist(Number(r.value))));

  // How-to-play dialog.
  const help = $("help");
  function openHelp() {
    if (help.open) return;
    game.releaseKeys();
    fillPadHelp();
    help.showModal();
  }
  document.querySelectorAll("[data-help]").forEach((btn) => btn.addEventListener("click", openHelp));
  help.addEventListener("close", () => {
    // Don't leave the info button focused, or Space would reopen it.
    if (pauseMenu.open) return; // back to the pause menu
    if (titleScreen.hidden && document.activeElement) document.activeElement.blur();
  });

  // ---------- Touch and mouse controls ----------

  // On-screen aim buttons: hold to keep adjusting, like holding a key.
  document.querySelectorAll("[data-hold]").forEach((btn) => {
    const action = btn.dataset.hold;
    const release = () => {
      game.holdButton(action, false);
      btn.classList.remove("held");
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      sound.unlock();
      btn.setPointerCapture(e.pointerId);
      btn.classList.add("held");
      game.holdButton(action, true);
    });
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("lostpointercapture", release);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  $("fire-btn").addEventListener("click", (e) => {
    sound.unlock();
    game.tryFire();
    e.currentTarget.blur();
  });

  // Drag on the game to aim, like pulling back a slingshot (works with a mouse too).
  const canvas = $("game");
  let dragId = null;
  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * L.W) / r.width, ((e.clientY - r.top) * L.H) / r.height];
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!game.canAct() || dragId !== null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    sound.unlock();
    dragId = e.pointerId;
    canvas.setPointerCapture(dragId);
    const [x, y] = toGame(e);
    game.drag = { x0: x, y0: y, x1: x, y1: y };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== dragId || !game.drag) return;
    const [x, y] = toGame(e);
    game.drag.x1 = x;
    game.drag.y1 = y;
    game.aimByDrag(game.drag.x0 - x, game.drag.y0 - y);
  });
  const endDrag = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    game.drag = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // Full screen (not every phone allows it: iPhones don't, so the button stays hidden there).
  const fsEnabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  document.querySelectorAll("[data-fullscreen]").forEach((btn) => {
    btn.hidden = !fsEnabled;
    btn.addEventListener("click", () => {
      const el = document.documentElement;
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        Promise.resolve((el.requestFullscreen || el.webkitRequestFullscreen).call(el))
          .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape"))
          .catch(() => {}); // orientation lock is optional
      }
      btn.blur();
    });
  });

  // iPhone only lets audio start from certain events (touchend/click more reliably than pointerdown),
  // so unlock sound on all of them; it's cheap once the sound is running.
  for (const ev of ["touchend", "click", "pointerup"]) document.addEventListener(ev, () => sound.unlock(), true);

  window.addEventListener("keydown", (e) => {
    if (help.open || levelMenu.open || pauseMenu.open || settingsDlg.open || cheatsMenu.open) return; // dialogs handle their own keys
    if (weaponMenu.open) {
      if (e.key === "w" || e.key === "W") weaponMenu.close();
      if (e.key === "PageUp" || e.key === "PageDown") {
        e.preventDefault();
        turnWeaponTab(e.key === "PageUp" ? -1 : 1);
      }
      return;
    }
    const typing = e.target instanceof HTMLInputElement && e.target.type !== "radio";
    if (!typing && (e.key === "m" || e.key === "M")) {
      toggleMute();
      return;
    }
    if (!typing && (e.code === "KeyH" || e.key === "?")) {
      e.preventDefault();
      openHelp();
      return;
    }
    if (!titleScreen.hidden) {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toCharSelect();
      }
      return;
    }
    // Esc (Back) on these screens presses their [data-ml-back] button, through js/input.js.
    if (!charScreen.hidden) {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        startGame();
      }
      return;
    }
    if (!overScreen.hidden) {
      if (e.key === "Enter") {
        e.preventDefault();
        startGame();
      }
      return;
    }
    // With a keyboard and a controller (or two controllers), each player only moves on their own turn.
    if (!allowed("kb", game.cur)) return;
    if ((e.key === "w" || e.key === "W") && game.canAct()) {
      e.preventDefault();
      claim("kb", game.cur);
      openWeaponMenu();
      return;
    }
    if (game.keyDown(e)) {
      e.preventDefault();
      if (e.key !== "Shift") claim("kb", game.cur);
    }
  });
  window.addEventListener("keyup", (e) => game.keyUp(e));
  window.addEventListener("blur", () => game.releaseKeys());

  // ---------- Controllers, pause menu, Settings and TV (studio standard, js/input.js) ----------
  // Controller: D-pad or left stick up/down = angle, left/right = power, bottom button = fire,
  // bumpers = previous/next weapon, top button = weapon menu, left trigger = fine steps,
  // Start = pause, Select = how to play. Menus move with the D-pad; Back closes them.
  const pauseMenu = $("pause-menu");
  const settingsDlg = $("settings");
  const MLI = window.ML.input;
  const input = MLI.create({
    players: 2,
    actions: {
      weapons: { keys: [], pad: [3] },
    },
    onPauseKey: togglePause,
    onMenuBack: () => {
      const d = topDialog();
      if (d) d.close();
    },
  });
  L.input = input;

  // Two players taking turns: a device belongs to the player who first uses it on their turn.
  // A player with no device of their own can use any (one shared keyboard or controller).
  // Once you have one, other devices only work on your turn if they aren't the other player's:
  // an unclaimed device counts as theirs until they have claimed one of their own.
  const owner = (src) => (input.source(0) === src ? 0 : input.source(1) === src ? 1 : -1);
  // Against the computer, every device is the one player's.
  const solo = () => game.players.length > 0 && !!game.players[1].cpu;
  function allowed(src, p) {
    if (solo()) return true;
    const o = owner(src);
    if (o === p || !input.source(p)) return true;
    if (o !== -1) return false; // the other player's
    return !!input.source(1 - p);
  }
  function claim(src, p) {
    if (solo()) p = 0;
    if (owner(src) === -1 && !input.source(p)) input.assign(p, src);
  }

  function topDialog() {
    return [settingsDlg, cheatsMenu, help, levelMenu, weaponMenu, pauseMenu].find((d) => d.open) || null;
  }
  const inGame = () => !hudTop.hidden && overScreen.hidden && titleScreen.hidden && charScreen.hidden;

  function openPause() {
    game.releaseKeys();
    game.paused = true;
    pauseMenu.showModal();
    $("resume-btn").focus();
  }
  function togglePause() {
    const top = topDialog();
    if (top === pauseMenu) pauseMenu.close();
    else if (!top && inGame()) openPause();
  }
  pauseMenu.addEventListener("close", () => {
    game.paused = false;
    if (document.activeElement) document.activeElement.blur();
  });
  $("pause-btn").addEventListener("click", openPause); // the only way in on a touch screen
  $("resume-btn").addEventListener("click", () => pauseMenu.close());
  $("quit-btn").addEventListener("click", () => {
    pauseMenu.close();
    showTitle();
  });

  // Settings (shared by every MemoryLeak game). The panel is rebuilt on open so it shows the latest values.
  function openSettings() {
    const box = $("settings-panel");
    box.replaceChildren(MLI.settingsPanel());
    settingsDlg.showModal();
    const first = box.querySelector("input:checked") || box.querySelector("input");
    if (first) first.focus();
  }
  document.querySelectorAll("[data-settings]").forEach((b) => b.addEventListener("click", openSettings));

  function applySettings(s) {
    sound.setVolume(s.volume);
    sound.setMuted(!s.sound);
    showMute();
    game.shakeOn = s.shake && !MLI.settings.reducedMotion();
    // Dialogs are sized in pixels, so they are zoomed for Large and TV text (TV: text 1/30 of the screen).
    const dz = s.text === "tv" ? Math.max(1.6, window.innerHeight / 30 / 15) : s.text === "large" ? 1.25 : 1;
    document.documentElement.style.setProperty("--bl-dz", dz.toFixed(2));
  }
  // Before the shared Settings, Block Lobbers kept its own mute; carry it over once.
  try {
    const shared = JSON.parse(localStorage.getItem("ml.settings") || "{}") || {};
    if (!("sound" in shared) && store.get("lobbers.muted", false)) MLI.settings.set({ sound: false });
  } catch {
    /* storage unavailable */
  }
  MLI.settings.onChange(applySettings);
  applySettings(MLI.settings.get());
  window.addEventListener("resize", () => applySettings(MLI.settings.get()));

  game.hooks.onHurt = (pl) => input.rumble(pl.i, 220, 0.8);

  // How to play lists the buttons of the controller in use (names differ by brand).
  function fillPadHelp() {
    const b = (act) => input.label(act, undefined, "pad").split(" / ").map((k) => `<kbd>${k}</kbd>`).join(" ");
    const rows = [
      [`${b("up")} ${b("down")} or left stick`, "Aim higher / lower"],
      [`${b("left")} ${b("right")} or left stick`, "Less / more power"],
      [`Hold ${b("fine")}`, "Change angle or power in small steps"],
      [`${b("prev")} / ${b("next")}`, "Previous / next weapon"],
      [b("weapons"), "Open the weapon menu"],
      [b("confirm"), "Fire!"],
      [b("pause"), "Pause"],
      [b("help"), "How to play"],
    ];
    $("pad-help-rows").innerHTML = rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join("");
    $("wm-pad-hint").textContent =
      `${input.label("prev", undefined, "pad")} / ${input.label("next", undefined, "pad")} change tab · ` +
      `${input.label("confirm", undefined, "pad")} picks a weapon · ${input.label("weapons", undefined, "pad")} or ` +
      `${input.label("back", undefined, "pad")} closes this menu`;
  }

  const tvTip = $("tv-tip");
  let lastMenu = null;
  const padAct = ["up", "down", "left", "right", "confirm", "prev", "next", "weapons", "fine"];
  function releasePad() {
    ["angleUp", "angleDown", "powerUp", "powerDown"].forEach((a) => game.holdButton(a, false, "Pad"));
    game.padFine = false;
  }

  // Runs every frame, after the game has moved.
  function controllerFrame() {
    input.update();
    const dlg = topDialog();
    const screen = [titleScreen, charScreen, overScreen].find((el) => !el.hidden) || null;
    const menu = dlg || screen;
    if (menu !== lastMenu) input.menu(menu);
    const wasMenu = lastMenu;
    lastMenu = menu;
    document.documentElement.classList.toggle("ml-pad", input.device() === "pad");

    if (MLI.tvHint()) {
      tvTip.hidden = false;
      setTimeout(() => (tvTip.hidden = true), 9000);
    }

    const pads = input.sources().filter((s) => s !== "kb");
    const padHit = (act, list = pads) => list.some((s) => input.pressed(act, s));
    if (padHit("help") && dlg !== pauseMenu && dlg !== settingsDlg) {
      if (help.open) help.close();
      else if (!dlg) openHelp();
      return;
    }
    if (dlg === weaponMenu && padHit("weapons")) {
      weaponMenu.close();
      return;
    }
    if (dlg === weaponMenu) {
      if (padHit("prev")) turnWeaponTab(-1);
      if (padHit("next")) turnWeaponTab(1);
    }
    // Gameplay only when no menu is open now or was open last frame, so the button press
    // that closed a menu doesn't also fire.
    if (menu || wasMenu || !game.canAct() || game.paused) {
      releasePad();
      return;
    }
    const p = game.cur;
    const mine = pads.filter((s) => allowed(s, p));
    mine.forEach((s) => {
      if (padAct.some((a) => input.down(a, s))) claim(s, p);
    });
    const held = (act) => mine.some((s) => input.down(act, s));
    game.holdButton("angleUp", held("up"), "Pad");
    game.holdButton("angleDown", held("down"), "Pad");
    game.holdButton("powerUp", held("right"), "Pad");
    game.holdButton("powerDown", held("left"), "Pad");
    game.padFine = held("fine");
    if (padHit("prev", mine)) game.cycleWeapon(-1);
    if (padHit("next", mine)) game.cycleWeapon(1);
    if (padHit("weapons", mine)) {
      releasePad();
      openWeaponMenu();
    } else if (padHit("confirm", mine)) {
      sound.unlock();
      game.tryFire();
    }
  }
  const hudFrame = game.hooks.onFrame;
  game.hooks.onFrame = (g) => {
    hudFrame(g);
    controllerFrame();
  };

  nameInputs[0].focus();
})();
