# best-racing-game-01-entry

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/bangfadli121-arch/best-racing-game-01-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/bangfadli121-arch/best-racing-game-01-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Emberline GP — Sunset Circuit: an original top-down 2D racing game. Six cars,
five laps around a sunset circuit: a wavy top straight, a long bottom
straight, a sweeping right-hander and a tight left hairpin, raced at dusk with
the sun low over the infield.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

---

Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards

## How to play

Serve the game (no build step, no network) and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space (hold) | Drift — the tail steps out, the car slides and leaves skid marks |
| Enter / click | Start the race |
| P / Esc | Pause / resume |
| R | Restart the race |
| M | Mute / unmute |

## The race

- **6 cars, 5 laps.** You are EMBER (orange, car 1), starting at the back of
  the grid against five AI rivals, each with its own top speed, acceleration
  and cornering: TEAL, ORCHID, AZURE, VOLT and MAGENTA.
- **Lights out.** A 3-2-1-GO countdown holds the grid; the race starts on GO.
- **Lap detection.** The circuit is a sampled centreline; a lap only counts
  after you pass all three gates in order, so cutting the track cannot cheat
  a lap. The HUD shows your lap, race time, best lap, speed and live position.
- **Boost pads.** Two cyan pads sit on the straights — cross one for a burst
  of speed.
- **Drift.** Hold Space while steering at speed: the car slides, scrubs a
  little speed, turns sharper and paints skid marks that stay on the asphalt.
- **Rubber banding.** A rival far ahead eases off; one left behind digs in,
  so the field stays close for the whole race.
- **Collisions.** Cars bounce off each other and off the track walls, with
  sparks, a speed penalty and a thud. Run wide onto the grass and you slow
  down; get properly stuck and the car is put back on the racing line.
- **Finish.** Cross the line after lap 5 and the results panel shows the
  full classification, your total time and your best lap.

## Sound

A small WebAudio engine hum follows your speed, with a skid hiss while
drifting, a whoosh on boost pads and a thud on impacts. It is built lazily on
your first input and stays silent (never an error) where audio is unavailable.
Press M to mute.

## Screenshots

`shots.json` lists the four shots the game stages for itself
(`?shot=start|race|duel|finish&seed=7`): the title, a mid-race pack, a final-lap
duel and the finish. Each scene plays the real rules forward from a fresh
world with the same seeded autopilot, so a shot is what a short race really
looks like.

## Files

- `game/index.html` — the page; `game/src/main.js` boots the loop.
- `game/src/config.js` — tuning numbers, drivers, palette.
- `game/src/random.js` — seeded random (mulberry32).
- `game/src/input.js` — keyboard and pointer input.
- `game/src/audio.js` — WebAudio engine, skid, boost and impact sounds.
- `game/src/track.js` — the circuit: Catmull-Rom centreline, gates, boost
  pads, grid slots, trees, tyre stacks, grandstand.
- `game/src/cars.js` — car physics, drifting, the AI driver, rubber banding.
- `game/src/world.js` — the race: countdown, laps, positions, collisions,
  skid marks, smoke and sparks.
- `game/src/render.js` — all drawing: the dusk, the track, the cars, the HUD
  and the title / pause / finish screens.
- `game/src/shots.js` — the four staged screenshot scenes.
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes
  `dossier.json`). `serve.ts` — the local static server.

## License

MIT — see `LICENSE`.
