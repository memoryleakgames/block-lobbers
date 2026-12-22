# Block Lobbers
A [MemoryLeak Games](https://memoryleakgames.com/) title. **Play it at https://memoryleakgames.com/block-lobbers/**

A turn-based artillery game for kids, for two players or one against the computer. Each player picks a silly character,
stands on one side of a blocky landscape and takes turns lobbing things at the other.
The ground breaks apart where shots land.

### How to play
| Key | Action |
| --- | --- |
| → or ↑ | Aim higher (bigger angle) |
| ← or ↓ | Aim lower (smaller angle) |
| + / − (number pad or main keyboard) | More / less power |
| Shift (hold) | Change in small steps |
| PgUp / PgDn or Tab | Previous / next weapon |
| W (or click the weapon) | Open the weapon menu |
| Space | Fire |
| M | Sound on/off |

**On a phone or tablet:** turn it sideways, then drag on the game to aim (pull back like a
slingshot: the direction is the angle and the distance is the power). Use the ▲▼ and +/− buttons
for small steps and the big FIRE button to throw. On Android, ⛶ goes full screen. On any phone,
"Add to Home Screen" makes it open full screen like an app.

The pause button (or Esc) has cheats, settings and How to play, which shows these instructions.
**Aim assist** is at the top of the Cheats menu. Assist 0 shows a short aim line. Assist 1, 2 or 3 shows 30%, 60% or 90% of the exact flight path,
and can be changed in the middle of a game.

- Pick **1 player** to play against the computer (easy, medium or hard) or **2 players** to share a screen.
- Pick **100, 150, 200 or 300 health** on the start screen. Take turns until someone runs out.
- The **Cheats** button (start screen and pause menu) has god mode for either player, giant and tiny players,
  moon gravity, endless ammo and more.
- The super weapons unlock after you have taken three turns.
- Fall in the water and you lose 10 health, then float in a rubber ring.
- A closer hit does more damage. A direct hit does the most.
- If the ground under a player is blown away, they fall, and a long fall hurts.
- High shots make the camera zoom out so you can follow them.

### Levels
Pick a level on the start screen (or Random): Rolling Hills, Big Mountain, Canyon, Islands,
Underground Caves (dig your way out!), Castle Siege, The Great Wall, Candy Land,
Cheese Moon (low gravity) and five with their own surprises:

| Level | What's different |
| --- | --- |
| Volcano | Lava rises after every round. Touch it and you're a pile of ash |
| Bouncy Castle | Shots and players bounce. Falling doesn't hurt |
| Haunted House | A ghost floats in the middle and swallows shots |
| Toy Room | Dominoes, a bed, toy blocks, and a toy train that blocks low shots |
| Jello World | Shots sink in before they go off. Falling doesn't hurt |

Characters talk back in speech bubbles when they get hit, dodge a shot, fall, win, shrug off a hit in god mode,
land in jail or smell the cow.

### Weapons
The weapon menu has five tabs. PgUp / PgDn or a controller's bumpers change tab.

| Weapon | Ammo | What it does |
| --- | --- | --- |
| Rock | ∞ | Simple and reliable, up to 20 damage |
| Bouncer | 10 | Bounces once, then explodes (25) |
| Bomb | 5 | Big blast, big crater (35) |
| Triple Shot | 6 | Three small rocks in a spread (12 each) |
| Cluster Bomb | 4 | Bursts into 4 bomblets when it lands |
| Sky Rain | 4 | Splits into 5 drops at the top of its arc (9 each) |
| Roller | 5 | Lands, rolls along the ground, then explodes (28) |
| Digger | 5 | Drills into the ground, then explodes (28) |
| Timer Grenade | 5 | Bounces around, explodes after 3 seconds (30) |
| Arrow | 6 | Flies dead straight; power doesn't matter (22) |
| Big Boulder | 3 | Low damage (18), giant crater |
| Firework | 1 | Curves toward the other player after its peak (30) |
| Air Drop | 2 | Throw a flare; a plane drops 3 bombs there (18 each) |
| Disco Ball | 1 | Drops from the sky and fires lasers; no aiming (4 per laser) |
| Piano Drop | 2 | Throw a music note; a piano falls where it lands (35) |
| Snowball | 4 | Rolls and grows; the farther it goes, the harder it hits (10 to 35) |
| Cow | 3 | Wanders around, then lets out a giant fart (30) |
| Whoopee Cushion | 3 | Launches whoever is near into the air (5 plus the fall) |
| Tornado | 2 | Tears along the ground and tosses players (15 plus the fall) |
| Shrink Ray | 2 | Straight beam; half size and half damage for two turns |
| Block Bomb | 4 | Builds a hill where it lands |
| Swap | 2 | The players trade places; no aiming |

**Super weapons** (one of each per game). The duck and the nuke end the round on the spot:

| Weapon | What it does |
| --- | --- |
| Jail | A cage drops on the other player, and they miss a turn. No damage, and it works on god mode too |
| Gingerbread Man | Bounces around for the rest of the match, and smacks the other player (5) at the start of each of their turns |
| Giant Rubber Duck | Falls on the other player and squashes the whole map flat. **You win!** |
| Nuke | Blows up the whole world. **Everybody loses!** |

Player names and character picks are saved only in your browser.

## Stack
Plain static HTML, CSS, and JavaScript. There's no build step and nothing to install.

## Run locally
Open `index.html` in a browser, or serve the folder:

```
python -m http.server 8000
```

Then visit http://localhost:8000.
