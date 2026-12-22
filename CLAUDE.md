# Block Lobbers

A MemoryLeak Games title. Studio-wide rules (tech stack, look, palette, tone, git identity, brand kit)
live in `../CLAUDE.md` and apply here too; this file only adds what is specific to this game.

- Repo: `memoryleakgames/block-lobbers` (public). Live at https://memoryleakgames.com/block-lobbers/
  via GitHub Pages from `main`, so merging to `main` publishes.
- History: started as `thecarney/claude-test-1`, which still serves an older copy at
  thecarney.github.io/claude-test-1 for early testers. Don't develop there.
- Roadmap: this is the seed of "Throwback Attack" (themed arenas, nostalgia projectiles).

## Stack
- Static HTML, CSS, and plain JavaScript: no framework, no build step, no dependencies
- Loads the studio's arcade link from `https://memoryleakgames.com/brand/arcade-bar.js` (corner mode,
  bottom-left). `css/styles.css` hides it on every screen except the title screen so it never covers
  buttons. During a game, the small arcade icon in the top-middle card (`#arcade-btn`) takes over; it
  asks before leaving. The bottom bar has no room for it on phones (it would sit under FIRE).
- Loads the studio's iPhone "add to home screen" tip (`brand/home-screen-tip.js`).
- Short screens (`@media (max-height: 430px)`, i.e. phones sideways in Safari): the start, character and
  end menus switch to flatter layouts. Check every menu at 700x260 after layout changes.
- Link previews: `social/card.png` (1200x630), rendered from `social/card.html` with headless Edge
  (command in that file's header) using the gameplay frame `social/gameplay.jpg`. Re-render it when
  the game's look changes.

## Commands
- Run locally: open `index.html` in a browser, or serve the folder with
  `python -m http.server 8000` (works on Windows, macOS, and Linux) and visit http://localhost:8000
- Test: none yet
- Build: none (files are served as-is)

## Project layout
The site is "Block Lobbers", a turn-based artillery game for two players, or one against the computer (kids lob
rocks, bombs, fireworks and more at each other across destructible blocky terrain).
- `index.html` - page markup: canvas, HUD, start, character select and end screens, weapon menu and help dialogs
- `css/styles.css` - all styling (sizes use `cqw` so the UI scales with the game)
- `js/audio.js` - retro sound effects synthesized with the Web Audio API (no audio files)
- `js/scenery.js` - the "storybook pixels" look: block types (`T`), `LOOKS` (colors, sky, far hills, props and buried
  junk per level) and `Painter`, which draws the ground at half size (576x324, shown at 2x)
- `js/terrain.js` - map size (`W`, `H`, `CELL`), `THEMES` (the levels: name, description, gravity and rules),
  block grid, level generators (designed on a 160x90 grid and scaled), cratering, level menu pictures
- `js/tricks.js` - more `Game` methods: the newer weapons (whoopee, shrink, mound, snowball, cow, tornado, swap, jail,
  gingerbread man) and
  the level hazards (lava, ghost, train, jello wobble)
- `js/computer.js` - the computer opponent (`LEVELS` sets how far it misses, `TASTE` which weapons it likes)
- `js/weapons.js` - `WEAPONS` list in menu order, tab by tab (ammo, kind, blast: crater / radius / damage / size,
  description), `WEAPON_TABS`, projectile sprites, menu icons
- `js/characters.js` - playable characters (pixel drawings tinted with the team color), their speech-bubble
  lines (`LINES`, with `DEFAULT_LINES` as fallback), previews
- `js/game.js` - game rules, physics, weapon behaviors, specials (air-drop plane, disco ball), damage,
  effects, camera zoom and canvas rendering; tuning constants (`LIFE_OPTIONS`, `SUPER_TURNS`, `GRAVITY`, `MAX_SPEED`, `MIN_ZOOM`) and the
  `CHEATS` list at the top
- `js/main.js` - DOM wiring: start screen, character select, HUD, weapon/level menus, keyboard, touch and
  mouse controls, fullscreen, end screen
- `js/share.js` - copy of `site/brand/share.js`, the end screen's Share button (same file in every game that has it)
- `manifest.webmanifest`, `icons/` - lets phones add the game to the home screen (opens full screen, landscape)
- `social/` - link-preview card source, gameplay frame and rendered image
- `sample-data/` - fake/demo data only (see Data rules)

Scripts are classic (non-module) scripts sharing a `window.Lobbers` namespace, so
the game still works when `index.html` is opened directly from disk. Load order:
audio, scenery, terrain, weapons, characters, game, tricks, computer, input, share, main.

## Game design decisions (agreed with owner)
- v2 design doc (three updates: health and cheats, weapons and levels, computer opponent):
  https://claude.ai/artifact/R9tKucm2h5KwARySjBmuMF. No walking.
- 2 players on one keyboard; life is 100, 150 (default), 200 or 300, picked on the start screen and remembered
  (`lobbers.life`); play continues until someone runs out of life (no turn limit).
- Flow: start screen (names, level picked from a menu with pictures, or Random) -> character select (9 characters, 2 female: Princess, Super Hero)
  -> game -> end screen (rematch keeps characters).
- →/↑ raise angle, ←/↓ lower angle (angle is measured toward the opponent), numpad +/− (or main-keyboard +/−)
  for power, Shift = fine steps, PgUp/PgDn or (Shift+)Tab cycle weapons (skipping empty ones), W or clicking the
  weapon button opens the weapon menu, Space fire, M mute. Instructions live in an info (i) dialog.
  No turn timer, no wind.
- Phones/tablets (detected with `(pointer: coarse)` or a first touch, which adds `body.touch`): drag on the game to
  aim like a slingshot (pull back; direction = angle, length = power; also works with a mouse), on-screen ▲▼ angle
  and +/− power buttons (hold to repeat), a big FIRE button, a fullscreen button where supported (not on iPhone),
  a "turn your phone sideways" message in portrait, keyboard hints hidden, compact bottom bar, ✕ on menus.
  Two players share one phone (pass and play).
- Weapons (ammo, max damage): Rock ∞ 20, Bouncer ×10 25, Bomb ×5 35, Triple Shot ×6 3×12, Cluster Bomb ×4 12+4×10,
  Sky Rain ×4 5×9, Roller ×5 28, Digger ×5 28, Timer Grenade ×5 30, Arrow ×6 22 (straight line),
  Big Boulder ×3 18 (huge crater), Firework ×1 30 (homes in after its peak), Air Drop ×2 3×18 (plane bombs the flare),
  Disco Ball ×1 22 lasers × 4 (no aiming, shooter immune), Piano Drop ×2 35, Snowball ×4 10-35 (grows as it rolls),
  Cow ×3 30 (wanders, farts, trots off), Whoopee Cushion ×3 5 + fall, Tornado ×2 15 + fall, Shrink Ray ×2 (half size
  and half damage for the target's next two turns), Block Bomb ×4 (builds a mound), Swap ×2 (no aiming).
- Weapon menu: five tabs, no scrolling at 700x260. Each tab holds up to six weapons (`size` in `WEAPON_TABS`; the sizes
  must add up to the number of weapons).
  Tabs aren't buttons on purpose, so arrows and the D-pad stay on the weapons; PgUp/PgDn and bumpers turn tabs.
- After removing blocks, call `game.changed(x, y, r)`: it redraws, updates the aim line and drops loose trees.
  A buried player always keeps an air pocket (`keepAir`).
- Super weapons (×1 each, no aiming; locked until that player has taken 3 turns, `turnsToUnlock`): Giant Rubber Duck squashes the other player and
  flattens the map, so the shooter wins (left standing on a pillar); Nuke (a distant missile launch, a very slow fall while both players say "oops.", then the blast) wipes out the whole map and launches both
  players, so everybody loses (draw). These two end the round immediately; the end screen explains what happened. Multi-blast weapons are tuned so a perfect hit is
  near a Bomb and an average one much less. Damage falls off linearly with distance.
- Jail (super, the owner's kids' idea): a cage drops on the other player, who misses one turn (`pl.jail`, handled in
  `endTurn`), so the thrower goes again. No damage, and it works on god mode.
- Gingerbread man (super, also the kids' idea): `game.cookies`. Hops around until the match ends and can't be stopped;
  does 5 damage at the start of each turn of the player he was sent after (`smackTime`, called from `endTurn`).
- Backgrounds must never look like something you can blow up (owner, Dec 2026): each level's `mist` in `LOOKS` washes out
  the far background, and only solid ground has strong colors and the dark 2 px outline. Craters show it: check a new
  level with a few holes in it. Trees, gravestones and the like don't stop shots, but blasts take them out (`knock`).
- One player (start screen, remembered in `lobbers.mode` and `lobbers.computer`): the computer always plays orange
  (`pl.cpu`). It uses the real flight physics, then throws at a spot off target. In simulated matches it hits about
  28% of its throws on easy, 47% on medium and 80% on hard. Easy never uses super weapons; medium and hard may use
  the jail or gingerbread man any time, and rarely the duck or nuke when losing. It thinks, shows its weapon in a thought bubble, aims, then throws. Anything a person can do on
  their turn must check `game.canAct()`, so nobody can touch the computer's turn.
- Cheats (start screen and pause menu, `setCheat`): god mode per player, giant, tiny (these two switch each other off),
  moon gravity, endless ammo (not supers), big booms, everything bounces, supers right away. They can change in the
  middle of a match, stay on for rematches, and are off again on every new visit. The duck bounces off god mode; a nuke
  leaves a god mode player standing (they win), and with both in god mode the match goes on. Player size is
  `pl.scale`: use `hw(pl)`, `bodyH(pl)` and `shoulder(pl)`, never the raw constants. Anything that changes a shot's
  flight must also be in the `predictPath` cache key.
- Water: landing in it costs 10 life once, then the player floats in a rubber ring (`pl.floating`) and throws as usual.
- Levels: Rolling Hills, Big Mountain, Canyon, Islands (water), Underground Caves (start inside caves, dig out),
  Castle Siege (low brick walls around each player; normal lobs clear them), The Great Wall (huge brick wall in the
  middle), Candy Land (cake/frosting blocks), Cheese Moon (half gravity, stars, Swiss-cheese holes),
  Volcano (lava rises each round but stops below the starting ground; touching it = ash and a loss; god mode floats on
  a rock), Bouncy Castle (extra bounce, soft falls), Haunted House (ghost swallows shots), Toy Room (toy train blocks
  low shots), Jello World (shots sink in first, soft falls). Hazards aren't in the aim line, because they move.
  Caves and moon draw a dark back wall where ground was dug out.
- Speech bubbles: characters react when hurt, when a shot misses them (taunt), when they fall, hit themselves
  or win, when a hit bounces off god mode, when they're jailed or let out, and always after the cow (`keep` bubbles aren't
  talked over). During the nuke both say "oops.". A line doesn't come back until the others for that moment have been used.
- Terrain redraws only the area around a crater (`markDirty`), which keeps phones smooth.
- Map is 1152x648 (6 px blocks). When a shot will rise above the top, the camera zooms out (down to 0.4,
  anchored at the bottom center) and eases back in.
- Aim line follows the exact predicted flight (`predictPath`, same `flyStep` physics as the real shot) up to first
  contact. Aim assist level 0-3 (set at the top of the Cheats menu, not counted as a cheat, saved in localStorage, changeable mid-game):
  0 = short piece whose length grows with power, 1/2/3 = 30%/60%/90% of the flight. No arrowhead.
- Pixel art (terrain, characters at 2x scale, effects) is drawn on the `#game` canvas; name tags,
  aim line, last-shot path, lasers and damage numbers are drawn crisp on the full-resolution `#overlay` canvas.
- Player names and character picks are stored in the browser's localStorage only;
  never hard-code real names in the repo.
- Controllers, pause, Settings and TV (studio standard, Dec 2026): `js/input.js` is a copy of the studio helper
  (master `site/brand/input.js`; never load it from /brand/). Controller: D-pad/left stick up-down = angle,
  left-right = power, bottom button = fire, bumpers = weapon, top button = weapon menu, left trigger = fine,
  Start = pause, Select = how to play. Esc/P/Start and the pause button in the bottom bar (the only way in on touch) open the pause menu (Resume, Cheats, How to play, Settings, Quit to title).
  Two players taking turns: a device belongs to the player who first uses it on their turn, so with two controllers
  (or keyboard + controller) nobody can move on the other's turn; one shared device still works for both.
  Sound, volume, text size, motion, shake, swap and rumble are the shared settings (`ml.settings`); the old
  `lobbers.muted` is carried over once. TV text size zooms the dialogs (`--bl-dz`) and keeps a 5% margin.

## Git workflow
- Never commit directly to `main`. Work on a feature branch and open a pull request.
- Commit in small, logical steps with clear messages.
- Push before ending a session or stopping for a while - unpushed work in a cloud session can be lost.

## Secrets
- Never commit API keys, tokens, or passwords. Real values go in `.env` (git-ignored)
  or the cloud environment's settings; `.env.example` lists the variable names only.
- Do not read or print the contents of `.env`.

## Data rules
- No real personal data in this repo, ever (names, emails, student records, etc.).
- Use made-up sample data in `sample-data/` for development and demos.

## Deployment
- The repo and the game are both public. Merging a pull request into `main` publishes it to
  memoryleakgames.com/block-lobbers/ within a minute or two; ask the owner before merging.
- After a deploy, check the live page with a cache-busting query (e.g. `?v=2`): browsers and
  GitHub's CDN cache CSS and JS for about 10 minutes.

## Conventions
- Prefer plain, well-documented, industry-standard approaches over clever ones.
- Keep dependencies minimal; explain any new dependency in the PR description.
- Accessible by default: semantic HTML, alt text, sufficient color contrast.
- The owner works on a Windows PC; keep local scripts cross-platform or provide a PowerShell version.

## Notes for Claude
- Read this file and `../CLAUDE.md` at the start of every session, and keep this one up to date
  when the stack, commands, or layout change.
