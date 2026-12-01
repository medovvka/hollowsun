# HOLLOWSUN

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/medovvka/hollowsun/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/medovvka/hollowsun/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A survival game for the browser with no build step and no network: **the sun is the day's monster and
the cold is the night's.** You are a wanderer in a bleached desert. By day the open sun drinks your
water, so you gather fibre and wood and raise an awning for shade — or pour water on its cloth to cool
it, spending a drink to stop a sunscorch. By night the cold takes your warmth and the Hollow climb out
of the burrows, so you burn the wood you also build with to keep a fire between you and them. Every
resource is a trade: wood is warmth or walls, water is a drink or a cooler cloth, ember is a torch or
the signal beacon that ends the game.

![HOLLOWSUN](screenshots/1-cover.jpg)

| | |
| --- | --- |
| ![dusk at camp](screenshots/1-cover.jpg) | ![noon at the oasis](screenshots/2-day.jpg) |
| **Dusk at camp.** The fire is up, the awning is built, the Hollow are already out. | **Noon at the oasis.** The sun itself is the threat; the kite will not dive into shade. |
| ![the bench](screenshots/3-craft.jpg) | ![deep night](screenshots/4-night.jpg) |
| **The bench.** Six wood, four stone, three ember: the way out costs everything you gathered. | **Deep night.** A warden, a lank and a hollow against one fire. |

## Run it

```sh
node serve.ts          # then open http://localhost:8080/game/
```

Open `game/index.html` with any static file server at `game/`'s root — or open the file directly, since
the game makes no network request at all. Chrome is the test target.

## Controls

| input | action |
| --- | --- |
| `WASD` / arrows | walk |
| mouse | aim, left click to swing |
| hold `E` | gather, drink at the oasis, feed a fire, wet an awning, light the beacon |
| `C` | the bench: craft what you gathered |
| `1` `2` `3` `4` | place campfire, awning, palisade, signal beacon |
| `Q` / `R` | eat a fig / drink water |
| `Shift` | run, which costs breath |
| `H` | the survival notes |

## What is in here

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` with `buildDossier`.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.
- `game/index.html` and `game/src/*.js` — the game: plain ES modules, one job per file
  (`world`, `daynight`, `survival`, `inventory`, `crafting`, `building`, `creatures`, `player`,
  `camera`, `renderer`, `hud`, `shots`, `effects`, `audio`, `input`, `rng`, `config`, `main`).
- `screenshots/` — four real renders of the game's own code, taken through Chrome by
  `tools/shoot.mjs` (`node tools/shoot.mjs`), each answering a probe that proves the brief's
  required elements are on screen.
- `tools/shoot.mjs` — the capture rig: a static server, Chrome over the DevTools protocol, and the
  four deterministic scenes in `?shot=cover|day|craft|night`.

No images, fonts or sounds are downloaded or embedded: all art is drawn with the canvas 2D API and
all sound is synthesised with the Web Audio API in `game/src/audio.js`.

## Hand it in

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts      # writes out/game, out/screenshots, out/dossier.json
```

## Licence

MIT — see [LICENSE](LICENSE).
