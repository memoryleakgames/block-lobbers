# claude-test-1

First test of a claude code project in github

## Stack
- Static HTML, CSS, and plain JavaScript: no framework, no build step, no dependencies
- Hosting: none yet (GitHub Pages would work as-is; see Deployment)
- TODO: list frameworks/libraries here if any are added later

## Commands
- Run locally: open `index.html` in a browser, or serve the folder with
  `python -m http.server 8000` (works on Windows, macOS, and Linux) and visit http://localhost:8000
- Test: none yet
- Build: none (files are served as-is)

## Project layout
The site is "Block Lobbers", a turn-based two-player artillery game (kids lob
rocks, bouncers and bombs at each other across destructible blocky terrain).
- `index.html` - page markup: canvas, HUD, start and end screens
- `css/styles.css` - all styling (sizes use `cqw` so the UI scales with the game)
- `js/audio.js` - retro sound effects synthesized with the Web Audio API (no audio files)
- `js/terrain.js` - block grid, terrain generators (hills, mountain, canyon, islands), cratering, drawing
- `js/game.js` - game rules, physics, damage, effects and canvas rendering; tuning constants
  (`WEAPONS`, `TURNS`, `MAX_LIFE`, `GRAVITY`, `MAX_SPEED`) are at the top
- `js/main.js` - DOM wiring: start screen, HUD updates, keyboard, end screen
- `sample-data/` - fake/demo data only (see Data rules)

Scripts are classic (non-module) scripts sharing a `window.Lobbers` namespace, so
the game still works when `index.html` is opened directly from disk.

## Game design decisions (agreed with owner)
- 2 players on one keyboard; 5 turns each; 100 life; most life after 10 shots wins, or KO first.
- ←/→ angle, ↑/↓ power (Shift = fine), 1/2/3 or Tab weapon, Space fire, M mute. No turn timer, no wind.
- Rock ∞ (20 dmg), Bouncer ×3 (25 dmg, bounces once), Bomb ×2 (35 dmg). Damage falls off linearly with distance.
- Player names are typed on the start screen and stored in the browser's localStorage only;
  never hard-code real names in the repo.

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
- If published with GitHub Pages, the site is PUBLIC even though the repo is private.
  Don't deploy anything that shouldn't be public.

## Conventions
- Prefer plain, well-documented, industry-standard approaches over clever ones.
- Keep dependencies minimal; explain any new dependency in the PR description.
- Accessible by default: semantic HTML, alt text, sufficient color contrast.
- The owner works on a Windows PC; keep local scripts cross-platform or provide a PowerShell version.

## Notes for Claude
- If this file still has [PLACEHOLDERS], this repo was just created from the
  project-starter template: fill them in from the owner's first message.
- Read this file at the start of every session and keep it up to date
  when the stack, commands, or layout change.
