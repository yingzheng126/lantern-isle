# lantern-isle

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/yingzheng126/lantern-isle/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/yingzheng126/lantern-isle/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Isle** — a miniature open world in the browser. You are the
island's new postie: walk the lanes, ride the postie bicycle, or sail
the mail boat right around the island, from Lantern Harbour and its
market plaza to Gullwing Lighthouse, Windmill Hill, the Sky Shrine,
Ember Pinewood, Sana's Farm and Star Shell Cove.

Three errands lead you across the whole map — deliver Mira's letter to
the lighthouse keeper, find Miso the cat in the pinewood, and gather
five star shells from the beaches — with a golden dashed route that
follows the real road network, a corner minimap, and a parchment chart
(M) naming every landmark. Along the way: ten star shells and twelve
glowing lanternfruit to collect, nine places to discover, six islanders
to talk to, and a full day cycle — morning gold, golden dusk with the
lighthouse beam sweeping the bay, then lantern-lit night with
fireflies in the pines. Finish every errand and the harbour throws a
Lantern Festival.

Built for the make.fun
[best open world game bounty](https://make.fun/bounty/best-open-world-game-20261224-0000).
All art is Canvas 2D drawn in code and all sound is synthesised with
WebAudio (shore waves, birdsong, chimes); the game loads nothing from
the network and plays offline from `game/index.html`.

## Play

- **WASD / arrows** or **click** — stroll the island
- **Shift** — hurry · **E** — talk, ride the bicycle, sail / land the boat
- **M** — parchment map · **mouse wheel** — zoom · **T** — wait an hour
- **N** — sound on/off

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

Hand-in check (writes `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Showcase states used for the screenshots: `game/index.html?shot=cover`
(also `market`, `night`, `map`).

Source layout: `game/src/world.js` (the island: coastline, landmarks,
roads, people, quests), `game/src/render.js` (all the painting:
terrain, buildings, lighting, maps), `game/src/main.js` (the loop:
movement, vehicles, quests, HUD).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
