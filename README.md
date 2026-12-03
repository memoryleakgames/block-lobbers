# claude-test-1
First test of a claude code project in github

## Block Lobbers
A turn-based two-player artillery game for kids. Each player stands on one side
of a blocky landscape and takes turns lobbing rocks, bouncers and bombs at the
other. The ground breaks apart where shots land.

### How to play
| Key | Action |
| --- | --- |
| ← → | Change angle |
| ↑ ↓ | Change power |
| Shift (hold) | Change in small steps |
| 1 2 3 or Tab | Choose weapon |
| Space | Fire |
| M | Sound on/off |

- Each player has **100 life** and **5 turns**.
- A closer hit does more damage. A direct hit does the most.
- **Rock**: unlimited, up to 20 damage. **Bouncer**: 3 shots, bounces once, up to 25 damage.
  **Bomb**: 2 shots, big blast, up to 35 damage.
- If the ground under a player is blown away, they fall, and a long fall hurts.
- If a player's life reaches 0, the other player wins. Otherwise, whoever has more life after 5 turns each wins.

Player names are typed on the start screen and saved only in your browser.

## Stack
Plain static HTML, CSS, and JavaScript. There's no build step and nothing to install.

## Run locally
Open `index.html` in a browser, or serve the folder:

```
python -m http.server 8000
```

Then visit http://localhost:8000.
