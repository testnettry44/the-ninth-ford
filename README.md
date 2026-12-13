# The Ninth Ford

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/testnettry44/the-ninth-ford/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/testnettry44/the-ninth-ford/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game built for the
[make.fun](https://make.fun) bounty "Make the best turn-based tactics game".

Five heroes of a banner company — Knight, Archer, Pyromancer, Cleric and
Scout — hold three river crossings against a raider force. Units activate in
initiative (speed) order, shown on the turn-order strip. Terrain changes the
plan: forest cover, hills that extend range, a river crossed only at the ford
and bridge, ruin walls that block line of sight, and keep stone that defends
and heals. Abilities combine: the Scout marks prey, the Knight shoves foes
into the river, the Pyromancer burns clusters, the Archer volleys, the Cleric
mends. Captain Vess, the final boss, paints a red ruin-mark a full round
before it falls. Between battles, choose a squad-wide boon; fallen heroes
return at half strength.

Every strike previews its hit chance, damage range, crit chance, every
modifier (cover, high ground, flank, mark) and the counterattack — and a miss
tells you why. Playable with mouse or keyboard (arrows/WASD + Enter, Tab,
1/2, Space, U, H, M), with synthesized sound and no network requests: plain
static files under `game/`, no build step, no external assets.

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Hand-in (copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — controller, animation, enemy driver, snapshot handle
- `game/src/state.js` — campaign and battle state, boons, replay hash
- `game/src/rules.js` — movement, line of sight, previews, resolution, queue
- `game/src/ai.js` — enemy expected-value decisions
- `game/src/maps.js` — terrain rules and the three battles
- `game/src/units.js` — classes, abilities, stats
- `game/src/render.js` — board, terrain, unit silhouettes, overlays
- `game/src/ui.js` — command panel, damage preview, combat log
- `game/src/screens.js` — title, boon choice, victory/defeat, help
- `game/src/input.js` — mouse and keyboard translation
- `game/src/audio.js` — synthesized WebAudio feedback
- `game/src/rng.js` — deterministic seeded randomness
- `screenshots/` — real browser renders of the game
- `main.ts` / `vendor/makefun-game.ts` — the make.fun hand-in

MIT licensed. An original game: its own names, art, sounds and maps.
