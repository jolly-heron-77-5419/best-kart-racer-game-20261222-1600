# best-kart-racer-game-20261222-1600

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/jolly-heron-77-5419/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/jolly-heron-77-5419/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Ember Coast Kart Cup** — an original top-down kart racer for the browser. Eight karts, three laps, two circuits: the sunset sweepers of Ember Coast (with a lighthouse hairpin and a gravel shortcut across it) and the switchbacks of Pinewood Loop. Drift through corners to charge a boost, grab `?` item boxes for Turbo Chilis, Bubble Shields, Ink Slicks, homing rockets and the comeback Comet Star, hit the cyan boost pads, and cross the finish first. Seven AI rivals pick their own lanes, brake for bends, drift, and use their items; the item table is position-aware, so leaders draw defence and backmarkers draw comebacks. Synthesised WebAudio engine, drift hiss, jingles and music — no audio files, no libraries, no network requests: the whole game is hand-drawn canvas code under `game/`.

**Controls:** ↑/W accelerate · ↓/S brake & reverse · ←→/AD steer · SHIFT drift (hold through the corner, release for boost) · SPACE use item · P pause · R restart · M mute. Mouse: click the circuit cards and start button, hold the left/right half to steer, tap low to fire your item.

**Layout:** `game/index.html` plus one-job modules in `game/src/` — `track.js` (circuits, spline baking), `kart.js` (physics + AI drivers), `items.js` (boxes, pads, rockets), `render.js` (world painting), `hud.js` (race overlay + screens), `audio.js` (synthesised sound), `main.js` (state, input, race loop, `?shot=` screenshot scenes).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` + `screenshots/` to `out/` and writes `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=app9czp7&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
