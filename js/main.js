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

  const sound = new L.Sound();
  sound.setMuted(store.get("lobbers.muted", false));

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
        b.innerHTML = `<img src="${levelPicture(id)}" alt=""><span class="lv-name">${info.name}</span><span class="lv-desc">${info.desc}</span>`;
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

  // Weapon menu: one button per weapon, with icon, name, ammo and a short description.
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
    if (game.state !== "aiming") return;
    const p = game.players[game.cur];
    menuItems.forEach((b, i) => {
      const left = p.ammo[i];
      b.querySelector(".wm-ammo").textContent = ammoText(left);
      b.disabled = left <= 0;
      b.classList.toggle("selected", p.weapon === i);
      b.setAttribute("aria-label", `${L.WEAPONS[i].name}, ${left === Infinity ? "unlimited" : left + " left"}`);
    });
    game.releaseKeys();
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
      set(c.fill, "width", `${p.life}%`);
      set(c.chip, "width", `${p.life}%`);
      set(c.fill, "class:mid", p.life <= 60 && p.life > 30);
      set(c.fill, "class:low", p.life <= 30);
      set(c.bar, "aria-valuenow", String(p.life));
      set(c.bar, "aria-label", `${p.name} life`);
      set(c.el, "aria-label", p.name);
      set(c.el, "class:active", playing && game.cur === i);
    });

    const p = game.players[game.cur];
    set($("terrain-name"), "text", game.theme.name);
    set($("turn-label"), "text", playing ? `${p.name}'s turn · ${p.turns + 1}` : "");
    set(hudBottom, "class:p2-turn", game.cur === 1);
    set(touchControls, "class:waiting", game.state !== "aiming");

    const w = L.WEAPONS[p.weapon];
    set($("weapon-icon"), "src", L.weaponIcon(w.id));
    set($("weapon-name"), "text", w.name);
    set($("weapon-ammo"), "text", ammoText(p.ammo[p.weapon]));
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

  function showGameOver(result) {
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

  function currentNames() {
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
    game.newGame(currentNames(), terrain, chars);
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
    nameInputs[0].focus();
  }

  function toggleMute() {
    sound.unlock();
    sound.setMuted(!sound.muted);
    store.set("lobbers.muted", sound.muted);
    showMute();
  }
  // On touch screens the sound button is just a speaker icon, to save space.
  function showMute() {
    const touch = document.body.classList.contains("touch");
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
    muteBtn.setAttribute("aria-label", sound.muted ? "Sound off" : "Sound on");
    muteBtn.firstChild.textContent = touch ? (sound.muted ? "🔇 " : "🔊 ") : sound.muted ? "Sound off " : "Sound on ";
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
  document.querySelectorAll("[data-help]").forEach((btn) =>
    btn.addEventListener("click", () => {
      game.releaseKeys();
      help.showModal();
    })
  );
  help.addEventListener("close", () => {
    // Don't leave the info button focused, or Space would reopen it.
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
    if (game.state !== "aiming" || dragId !== null) return;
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
    if (help.open || levelMenu.open) return; // dialogs handle their own keys (Esc closes them)
    if (weaponMenu.open) {
      if (e.key === "w" || e.key === "W") weaponMenu.close();
      return;
    }
    const typing = e.target instanceof HTMLInputElement && e.target.type !== "radio";
    if (!typing && (e.key === "m" || e.key === "M")) {
      toggleMute();
      return;
    }
    if (!titleScreen.hidden) {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        toCharSelect();
      }
      return;
    }
    if (!charScreen.hidden) {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        startGame();
      } else if (e.key === "Escape") {
        e.preventDefault();
        $("char-back").click();
      }
      return;
    }
    if (!overScreen.hidden) {
      if (e.key === "Enter") {
        e.preventDefault();
        startGame();
      } else if (e.key === "Escape") {
        e.preventDefault();
        showTitle();
      }
      return;
    }
    if ((e.key === "w" || e.key === "W") && game.state === "aiming") {
      e.preventDefault();
      openWeaponMenu();
      return;
    }
    if (game.keyDown(e)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => game.keyUp(e));
  window.addEventListener("blur", () => game.releaseKeys());

  nameInputs[0].focus();
})();
