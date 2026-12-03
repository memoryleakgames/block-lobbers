# claude-test-1
First test of a claude code project in github

## Block Lobbers
A turn-based two-player artillery game for kids. Each player stands on one side
of a blocky landscape and takes turns lobbing rocks, bouncers and bombs at the
other. The ground breaks apart where shots land.

### How to play
| Key | Action |
| --- | --- |
| → or ↑ | Aim higher (bigger angle) |
| ← or ↓ | Aim lower (smaller angle) |
| + / − (number pad or main keyboard) | More / less power |
| Shift (hold) | Change in small steps |
| 1 2 3 or Tab | Choose weapon |
| Space | Fire |
| M | Sound on/off |

The (i) button in the game shows these instructions and the **aim assist** setting.
Assist 0 shows a short aim line. Assist 1, 2 or 3 shows 30%, 60% or 90% of the exact flight path,
and can be changed in the middle of a game.

- Each player has **100 life**. Take turns until someone runs out.
- A closer hit does more damage. A direct hit does the most.
- **Rock**: unlimited, up to 20 damage. **Bouncer**: 10 shots, bounces once, up to 25 damage.
  **Bomb**: 5 shots, big blast, up to 35 damage.
- If the ground under a player is blown away, they fall, and a long fall hurts.

Player names are typed on the start screen and saved only in your browser.

## Stack
Plain static HTML, CSS, and JavaScript. There's no build step and nothing to install.

## Run locally
Open `index.html` in a browser, or serve the folder:

```
python -m http.server 8000
```

Then visit http://localhost:8000.
