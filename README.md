# Embervale Expanse

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/taufik52/embervale-expanse/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/taufik52/embervale-expanse/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An original open-world exploration game that runs fully offline in a desktop
browser. Roam a hand-built multi-biome valley — meadows, pine forest, desert,
snowfields, beaches, a lake and a winding river — connected by roads between
named landmarks: the Emberford market town, Beacon Lighthouse, Windmill Hill,
the Sun Temple, Port Azure, the Star Observatory and Pinewood Village.

Entry for the make.fun bounty:
https://make.fun/bounty/best-open-world-game-20261224-0000

## How to play

Open `game/index.html` in a browser (or run `node serve.ts` and visit
localhost:8080). No network, no build step, no dependencies.

- **Enter** — start from the title screen
- **WASD / arrow keys** — walk (or drive)
- **Shift** — sprint (uses stamina)
- **E** — get on / off the scooter (uses fuel; faster on roads)
- **M** — open the big map
- **Mouse** — click the minimap or big map to set a waypoint; click near a
  landmark, NPC or pickup to interact
- **F** — refuel at the Emberford market or Port Azure

Follow the chained quest line in the quest panel: deliver parcels between
landmarks, gather glowing crystals and star shards, and earn coins. The
minimap draws a route along the road network to your current objective, and
the day cycle tints the valley from dawn to dusk as you explore. NPCs wander
the towns, fuel cans and crystals are scattered off the beaten path, and every
biome hides its own scenery.

## Layout

- `game/` — the static game (`index.html` + `src/*.js`, plain ES modules)
- `screenshots/` — renders of the game
- `main.ts` — builds the submission output (`game/`, `screenshots/`,
  `dossier.json`) into `MAKEFUN_OUTPUT_DIR` or `/output`
- `serve.ts` — tiny static server for local play on port 8080
- `vendor/makefun-game.ts` — make.fun's dossier library, copied unmodified

## License

MIT — see `LICENSE`.
