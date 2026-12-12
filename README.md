# lumen-vault-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/juliocafefs/lumen-vault-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/juliocafefs/lumen-vault-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lumen Vault** is a lantern maze game in three sunken chambers. Guide the
lantern keeper through a procedurally generated maze, gather 3 sun keys in
each chamber to open the glowing way out, collect tide gems, and dodge the
violet wraiths patrolling the corridors. Your map fills in as you explore,
every run is timed, and every step is counted — beat par for a bonus.

- Three chambers (21×15, 25×17, 29×19), each with its own palette
- Seeded maze generation with loops, dead-end key/gem placement, and
  wraith patrol routes that follow real corridors
- Minimap that fills as you go, objective checklist, hearts, hint paths
- Keyboard (WASD/arrows) or click an explored corridor to walk there
- WebAudio chimes, no assets, no network requests, plain static files

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html`.

Hand in the entry dossier with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
