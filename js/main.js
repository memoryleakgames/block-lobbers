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
  const savedTerrain = store.get("lobbers.terrain", "random");
  const terrainRadio = document.querySelector(`input[name="terrain"][value="${savedTerrain}"]`);
  if (terrainRadio) terrainRadio.checked = true;

  // Weapon slots in the bottom bar.
  const weaponsEl = $("weapons");
  const weaponEls = L.WEAPONS.map((w, i) => {
    const el = document.createElement("div");
    el.className = `weapon w-${w.id}`;
    el.innerHTML =
      `<kbd class="key">${i + 1}</kbd><span class="icon" aria-hidden="true"></span>` +
      `<span class="wname">${w.name}</span><span class="ammo"></span>`;
    weaponsEl.appendChild(el);
    return el;
  });

  const cards = [0, 1].map((i) => {
    const el = $(`card-${i}`);
    const pips = el.querySelector(".pips");
    for (let n = 0; n < L.TURNS; n++) {
      const pip = document.createElement("span");
      pip.className = "pip";
      pips.appendChild(pip);
    }
    return {
      el,
      name: el.querySelector(".pc-name"),
      lifeNum: el.querySelector(".pc-life-num"),
      bar: el.querySelector(".life-bar"),
      fill: el.querySelector(".life-fill"),
      chip: el.querySelector(".life-chip"),
      pips: [...pips.children],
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
      c.pips.forEach((pip, n) => set(pip, "class:used", n < p.turns));
    });

    const p = game.players[game.cur];
    set($("terrain-name"), "text", game.theme.name);
    set($("turn-label"), "text", playing ? `${p.name} · turn ${Math.min(p.turns + 1, L.TURNS)} of ${L.TURNS}` : "");
    set(hudBottom, "class:p2-turn", game.cur === 1);

    L.WEAPONS.forEach((w, i) => {
      const left = p.ammo[i];
      set(weaponEls[i], "class:selected", p.weapon === i);
      set(weaponEls[i], "class:empty", left <= 0);
      set(weaponEls[i].querySelector(".ammo"), "text", left === Infinity ? "∞" : `×${left}`);
    });

    // Show the angle as "how high above the ground", plus which way it points.
    const a = Math.round(p.angle);
    const elevation = a <= 90 ? a : 180 - a;
    set($("angle-val"), "text", `${elevation}° ${a === 90 ? "↑" : a < 90 ? "→" : "←"}`);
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
    if (!result.winner) {
      title = "It's a draw!";
      detail = `Both players finished with ${a.life} life.`;
    } else {
      const w = result.winner;
      const loser = w === a ? b : a;
      title = `${w.name} wins!`;
      detail =
        result.how === "ko"
          ? `${loser.name} ran out of life.`
          : `${w.name} had ${w.life} life left, ${loser.name} had ${loser.life}.`;
    }
    $("over-title").textContent = title;
    $("over-detail").textContent = detail;
    overScreen.hidden = false;
    $("again-btn").focus();
    announce(`${title} ${detail}`);
  }

  const game = new L.Game($("game"), sound, {
    onBanner: showBanner,
    onAnnounce: announce,
    onGameOver: showGameOver,
    onFrame: updateHud,
  });

  function currentNames() {
    return nameInputs.map((input, i) => input.value.trim() || `Player ${i + 1}`);
  }

  function startGame() {
    sound.unlock();
    const terrain = document.querySelector('input[name="terrain"]:checked').value;
    store.set("lobbers.names", nameInputs.map((input) => input.value.trim()));
    store.set("lobbers.terrain", terrain);
    titleScreen.hidden = true;
    overScreen.hidden = true;
    hudTop.hidden = false;
    hudBottom.hidden = false;
    if (document.activeElement) document.activeElement.blur();
    game.newGame(currentNames(), terrain);
  }

  function showTitle() {
    overScreen.hidden = true;
    hudTop.hidden = true;
    hudBottom.hidden = true;
    titleScreen.hidden = false;
    game.state = "title";
    game.players = [];
    nameInputs[0].focus();
  }

  function toggleMute() {
    sound.unlock();
    sound.setMuted(!sound.muted);
    store.set("lobbers.muted", sound.muted);
    muteBtn.setAttribute("aria-pressed", String(sound.muted));
    muteBtn.firstChild.textContent = sound.muted ? "Sound off " : "Sound on ";
  }
  muteBtn.setAttribute("aria-pressed", String(sound.muted));
  muteBtn.firstChild.textContent = sound.muted ? "Sound off " : "Sound on ";

  $("start-form").addEventListener("submit", (e) => {
    e.preventDefault();
    startGame();
  });
  $("again-btn").addEventListener("click", startGame);
  $("names-btn").addEventListener("click", showTitle);
  muteBtn.addEventListener("click", () => {
    toggleMute();
    muteBtn.blur();
  });

  window.addEventListener("keydown", (e) => {
    const typing = e.target instanceof HTMLInputElement && e.target.type !== "radio";
    if (!typing && (e.key === "m" || e.key === "M")) {
      toggleMute();
      return;
    }
    if (!titleScreen.hidden) {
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
      } else if (e.key === "Escape") {
        e.preventDefault();
        showTitle();
      }
      return;
    }
    if (game.keyDown(e)) e.preventDefault();
  });
  window.addEventListener("keyup", (e) => game.keyUp(e));
  window.addEventListener("blur", () => game.releaseKeys());

  nameInputs[0].focus();
})();
