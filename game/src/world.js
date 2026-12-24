// Lantern Isle — the island itself: coastline, landmarks, roads, people,
// quests and collectibles. Pure data plus small geometry helpers; rendering
// lives in render.js and the game loop in main.js.

export const WORLD = { w: 2600, h: 1700 };

// The island is a blobby ring around this centre; coastRadius() wobbles the
// shoreline with a few sine harmonics so no two bays look alike.
export const ISLE = { cx: 1300, cy: 850, rx: 1080, ry: 660 };

export function coastRadius(angle) {
  return 1
    + 0.075 * Math.sin(angle * 3 + 1.2)
    + 0.052 * Math.sin(angle * 5 + 4.0)
    + 0.034 * Math.sin(angle * 8 + 0.6)
    + 0.020 * Math.sin(angle * 13 + 2.4);
}

// Normalised distance from the centre: < 0.86 dry land, ~1 the waterline.
export function isleDepth(x, y) {
  const dx = (x - ISLE.cx) / ISLE.rx;
  const dy = (y - ISLE.cy) / ISLE.ry;
  const d = Math.hypot(dx, dy);
  if (d === 0) return 0;
  return d / coastRadius(Math.atan2(dy, dx));
}

export function coastPoint(angle, scale = 1) {
  const r = coastRadius(angle) * scale;
  return {
    x: ISLE.cx + Math.cos(angle) * ISLE.rx * r,
    y: ISLE.cy + Math.sin(angle) * ISLE.ry * r,
  };
}

// The river runs from the mountain tarn down to the south shore; the road
// crosses it on the old stone bridge.
export const RIVER = [
  [1330, 470], [1380, 610], [1345, 760], [1410, 900],
  [1470, 1040], [1440, 1190], [1490, 1340], [1520, 1520],
];
export const BRIDGE = { x: 1470, y: 1040, r: 95 };

export function distToPolyline(x, y, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = line[i];
    const [bx, by] = line[i + 1];
    const vx = bx - ax, vy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
    best = Math.min(best, Math.hypot(x - (ax + vx * t), y - (ay + vy * t)));
  }
  return best;
}

export const onBridge = (x, y) => Math.hypot(x - BRIDGE.x, y - BRIDGE.y) < BRIDGE.r;
export const inRiver = (x, y) => distToPolyline(x, y, RIVER) < 34 && !onBridge(x, y);

// Walkable dry land: inside the sand line, out of the river (bridge excepted).
export function isLand(x, y) {
  return isleDepth(x, y) < 0.965 && !inRiver(x, y);
}
export function isWater(x, y) {
  return isleDepth(x, y) > 1.0 || inRiver(x, y);
}

// Roads the postie actually walks: each is a polyline of waypoints that the
// terrain painter strokes as a dirt path and the quest guide follows.
export const ROADS = [
  // harbour pier -> market plaza -> stone bridge -> pinewood -> farm
  [[640, 1330], [700, 1240], [760, 1150], [880, 1105], [1080, 1075], [1280, 1055],
   [1470, 1040], [1660, 1000], [1830, 920], [1920, 760], [1900, 560], [1830, 430]],
  // plaza -> lighthouse point
  [[760, 1150], [620, 1110], [470, 1055], [400, 1010], [385, 990]],
  // plaza -> windmill hill -> shrine peak
  [[800, 1090], [820, 930], [780, 760], [720, 580], [705, 455], [880, 400],
   [1060, 370], [1240, 345], [1310, 330]],
  // bridge -> shell cove
  [[1470, 1040], [1620, 1130], [1810, 1210], [1990, 1265], [2090, 1280]],
  // farm -> shrine (the high lane)
  [[1830, 430], [1640, 385], [1470, 355], [1310, 330]],
];

// Named places. `label` is drawn on signposts and the big map; `kind` picks
// the building the renderer raises there.
export const LANDMARKS = [
  { id: 'harbour', name: 'Lantern Harbour', x: 660, y: 1265, kind: 'pier' },
  { id: 'plaza', name: 'Market Plaza', x: 790, y: 1120, kind: 'plaza' },
  { id: 'lighthouse', name: 'Gullwing Lighthouse', x: 372, y: 962, kind: 'lighthouse' },
  { id: 'windmill', name: 'Windmill Hill', x: 700, y: 440, kind: 'windmill' },
  { id: 'shrine', name: 'Sky Shrine', x: 1312, y: 318, kind: 'shrine' },
  { id: 'bridge', name: 'Old Stone Bridge', x: 1470, y: 1040, kind: 'bridge' },
  { id: 'pinewood', name: 'Ember Pinewood', x: 1915, y: 745, kind: 'forest' },
  { id: 'farm', name: 'Sana’s Farm', x: 1835, y: 425, kind: 'farmhouse' },
  { id: 'cove', name: 'Star Shell Cove', x: 2075, y: 1270, kind: 'cove' },
];

// Cottages around the plaza and along the harbour lane. Roof colours are
// picked from a warm seaside palette; `shop` houses get striped awnings.
export const HOUSES = [
  { x: 690, y: 1045, w: 118, roof: '#c85a3c', wall: '#f6e3c2', shop: 'Bakery' },
  { x: 905, y: 1035, w: 112, roof: '#3e7d86', wall: '#fdf3dd', shop: 'Chandlery' },
  { x: 655, y: 1185, w: 104, roof: '#a8432f', wall: '#f9e8cd' },
  { x: 935, y: 1180, w: 108, roof: '#d98a3d', wall: '#fff6e0', shop: 'Tea House' },
  { x: 1010, y: 1085, w: 96, roof: '#7a5c9e', wall: '#f3e6d4' },
  { x: 560, y: 1140, w: 92, roof: '#4c7a52', wall: '#f8ecd2' },
  { x: 1120, y: 990, w: 94, roof: '#c85a3c', wall: '#fdf3dd' },
  { x: 1755, y: 500, w: 100, roof: '#a8432f', wall: '#f9e8cd' },
];

// Market stalls on the plaza: striped canopies over crates of island goods.
export const STALLS = [
  { x: 714, y: 1066, c1: '#d94f3d', c2: '#fff3dc', goods: 'apples' },
  { x: 862, y: 1060, c1: '#2e7f8c', c2: '#fff3dc', goods: 'fish' },
  { x: 912, y: 1156, c1: '#e9a13b', c2: '#fff3dc', goods: 'lanterns' },
];

// People of the isle. Each has a home spot they wander around, a coat colour
// and lines for before / during / after their part in the quest chain.
export const NPCS = [
  { id: 'mira', name: 'Mira the Baker', x: 725, y: 1108, coat: '#d94f6a', hat: '#f6e3c2', skin: '#f2c49b' },
  { id: 'bram', name: 'Bram, Lighthouse Keeper', x: 408, y: 1005, coat: '#31556e', hat: '#e9a13b', skin: '#d99e73' },
  { id: 'sana', name: 'Sana the Farmer', x: 1805, y: 470, coat: '#5d8a4a', hat: '#e9d08a', skin: '#c98a5e' },
  { id: 'tomas', name: 'Tomas the Fisher', x: 625, y: 1300, coat: '#2e7f8c', hat: '#31556e', skin: '#e8b088' },
  { id: 'wren', name: 'Wren the Miller', x: 748, y: 478, coat: '#7a5c9e', hat: '#f6e3c2', skin: '#f2c49b' },
  { id: 'pip', name: 'Pip', x: 855, y: 1145, coat: '#e9a13b', hat: '#d94f3d', skin: '#f2c49b', small: true },
];

// The quest chain: one errand hands over to the next, so a new postie is led
// harbour -> lighthouse -> farm -> pinewood -> cove and sees the whole isle.
export const QUESTS = [
  {
    id: 'letter', title: 'A Letter for the Light',
    giver: 'mira', target: 'bram',
    ask: 'Postie! This letter is for Bram at Gullwing Lighthouse — follow the west lane, the dashed line on your map shows the way.',
    hint: 'Deliver Mira’s letter to Bram at the lighthouse',
    thanks: 'Mira’s handwriting! Thank you, postie. The lamp burns brighter tonight.',
  },
  {
    id: 'cat', title: 'Miso Is Missing',
    giver: 'sana', target: 'cat',
    ask: 'My cat Miso slipped into Ember Pinewood at dawn. She answers to a kind voice — bring her home, please?',
    hint: 'Find Miso the cat in Ember Pinewood',
    thanks: 'Miso! You smell of pine resin. Thank you — take these star shells for your trouble.',
  },
  {
    id: 'shells', title: 'Five Star Shells',
    giver: 'tomas', target: 'tomas',
    ask: 'I string star shells into harbour lanterns. Gather five from the beaches — Star Shell Cove is richest — and bring them to my pier.',
    hint: 'Gather 5 star shells from the beaches',
    thanks: 'Five perfect stars. Tonight the harbour will glow — all thanks to you, postie.',
  },
];

// Star shells wash up on the sand ring; lanternfruit hangs in the pinewood
// and hedgerows. Positions are hand-placed so every beach rewards a detour.
export const SHELLS = [
  [2085, 1305], [2010, 1335], [2160, 1240], [1150, 1420], [900, 1460],
  [420, 1230], [330, 760], [520, 430], [1620, 1390], [2280, 1010],
];
export const FRUIT = [
  [1860, 680], [1980, 820], [1780, 860], [2050, 640], [760, 640],
  [980, 520], [1180, 640], [1590, 700], [1690, 520], [620, 860],
  [1080, 880], [1330, 760],
];

// Street lanterns along the roads — they kindle at dusk and pool warm light.
export const LAMPS = [
  [700, 1210], [800, 1095], [950, 1070], [1150, 1045], [1400, 1025],
  [1550, 1020], [1750, 960], [1905, 830], [1885, 600], [470, 1040],
  [740, 720], [705, 520], [1050, 360], [660, 1310], [1980, 1245],
];

// Deterministic scatter (trees, rocks, flowers) so every visit — and every
// screenshot — sees the same island. A tiny LCG keeps it dependency-free.
export function seededScatter(seed, count, accept) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [];
  let guard = count * 60;
  while (out.length < count && guard-- > 0) {
    const x = 120 + rnd() * (WORLD.w - 240);
    const y = 90 + rnd() * (WORLD.h - 180);
    const item = { x, y, r: rnd(), r2: rnd() };
    if (accept(item)) out.push(item);
  }
  return out;
}

const nearRoad = (x, y, d) => ROADS.some((road) => distToPolyline(x, y, road) < d);
const nearPlace = (x, y, d) =>
  LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < d) ||
  HOUSES.some((h) => Math.hypot(x - h.x, y - h.y) < d);

// Pines crowd the east and the high ground; round orchard trees soften the
// lanes near town. Both keep clear of roads, doors and the river.
export const PINES = seededScatter(20261224, 240, ({ x, y, r }) => {
  const depth = isleDepth(x, y);
  if (depth > 0.9 || depth < 0.12) return false;
  if (nearRoad(x, y, 66) || nearPlace(x, y, 112) || inRiver(x, y)) return false;
  const pinewood = Math.hypot(x - 1915, y - 745) < 430;
  const highland = y < 560 && x > 850 && x < 1750;
  return pinewood || highland || r < 0.16;
});
export const ORCHARDS = seededScatter(987123, 90, ({ x, y }) => {
  const depth = isleDepth(x, y);
  if (depth > 0.88 || depth < 0.2) return false;
  if (nearRoad(x, y, 50) || nearPlace(x, y, 92) || inRiver(x, y)) return false;
  if (Math.hypot(x - 790, y - 1120) < 225) return false; // keep the plaza open
  if (Math.hypot(x - 660, y - 1265) < 180) return false; // and the harbour lane
  return Math.hypot(x - 1915, y - 745) > 380;
});
export const ROCKS = seededScatter(55501, 70, ({ x, y }) => {
  const depth = isleDepth(x, y);
  return depth > 0.82 && depth < 1.04 && !nearRoad(x, y, 34);
});
export const FLOWERS = seededScatter(31415, 420, ({ x, y }) => {
  const depth = isleDepth(x, y);
  return depth < 0.86 && depth > 0.18 && !nearRoad(x, y, 26) && !inRiver(x, y);
});
