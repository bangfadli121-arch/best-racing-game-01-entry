# Emberline GP — Sunset Circuit

[![make.fun](https://make.fun/badge/competition/best-racing-game-20261202-2000)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Node 22](https://img.shields.io/badge/node-%3E%3D22.18-brightgreen)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

An original top-down racing game for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

**Emberline GP** races six cars — you in the orange open-wheeler EMBER, against five rivals — for five laps of the Sunset Circuit: a long start straight, a tight hairpin, a fast sweeper and a pair of esses. Brake early for the corners, hold the racing line through the boost pads, and keep it out of the grass.

- **Controls:** ↑ / W accelerate, ↓ / S brake and reverse, ← → / A D steer, R restart, M mute. Click or Enter to start.
- **Race:** standing start under the lights, 5 laps, live positions, lap and best-lap times, boost pads, drifting with skid marks, and a chequered-flag finish with the full standings.
- **Tech:** plain JavaScript Canvas 2D, no libraries, no network. Synthesised WebAudio engine, skid, boost and fanfare sounds.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
