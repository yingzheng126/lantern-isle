// Lantern Isle — a miniature open world. You are the island's new postie:
// walk, cycle and sail between harbour, lighthouse, farm and pinewood,
// delivering letters, finding a lost cat and gathering star shells while
// the day turns from morning gold to lantern-lit night.
//
// Controls: WASD / arrows or click to stroll · Shift hurry · E talk / ride /
// sail · M parchment map · mouse wheel zoom · T wait an hour · N sound.

import {
  WORLD, LANDMARKS, HOUSES, STALLS, NPCS, QUESTS, SHELLS, FRUIT, LAMPS,
  PINES, ORCHARDS, ROCKS, ROADS, isLand, isWater, isleDepth, distToPolyline,
} from './world.js';
import {
  daylight, makeTerrain, drawSeaLife, drawCloudShadows, drawRouteGuide,
  drawLighting, drawMinimap, drawBigMap, drawHouse, drawLighthouse,
  drawWindmill, drawShrine, drawStall, drawBarn, drawPine, drawOrchard,
  drawRock, drawLamp, drawSignpost, drawPerson, drawCat, drawBoat,
  drawBicycle, drawStarShell, drawLanternFruit, roundRect, shadowEllipse,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const HAT_STYLES = { mira: 'straw', bram: 'cap', sana: 'straw', tomas: 'cap', wren: 'bun', pip: 'cap' };
const HAIR = { mira: '#7a3b2e', bram: '#d8d3c8', sana: '#3a2a1e', tomas: '#4a3423', wren: '#2e2a3a', pip: '#8a5a2b' };

const state = {
  t: 0,
  hour: 17.55,
  day: daylight(17.55),
  started: false,
  showMap: false,
  muted: false,
  player: {
    x: 668, y: 1292, vx: 0, vy: 0, face: -1, walk: 0, moving: false,
    coat: '#d94f3d', hat: '#f6e3c2', hatStyle: 'cap', skin: '#f2c49b',
    hair: '#4a2e1e', scarf: '#e9a13b', postie: true, name: null, scale: 1.14,
  },
  mode: 'foot', // foot | bike | boat
  bike: { x: 852, y: 1176, face: 1, wheel: 0 },
  boat: { x: 548, y: 1438, ang: -2.55, moving: false },
  cat: { x: 1972, y: 712, face: -1, moving: false, found: false, following: false, wanderT: 0, tx: 1972, ty: 712 },
  npcs: NPCS.map((n) => ({
    ...n, homeX: n.x, homeY: n.y, tx: n.x, ty: n.y,
    face: n.id === 'bram' ? 1 : -1, walk: Math.random() * 6, moving: false,
    wanderT: 2 + Math.random() * 4, hatStyle: HAT_STYLES[n.id], hair: HAIR[n.id],
    scarf: '#f6e3c2',
  })),
  questIndex: 0,
  questStage: 'ask', // ask -> deliver -> ask(next) ... -> done
  shells: SHELLS.map(([x, y]) => ({ x, y, taken: false })),
  fruit: FRUIT.map(([x, y]) => ({ x, y, taken: false })),
  shellCount: 0,
  fruitCount: 0,
  dialogue: null,
  toast: null,
  toastQueue: [],
  particles: [],
  discovered: new Set(),
  flags: {},
  route: null,
  routeT: 0,
  questTarget: null,
  clickDest: null,
  cam: { x: 668, y: 1180, zoom: 0.95, lock: null },
  festival: false,
};

const terrain = makeTerrain();
const npcById = (id) => state.npcs.find((n) => n.id === id);
const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function toast(title, sub = '') {
  state.toastQueue.push({ title, sub });
}
function announce(text) {
  statusEl.textContent = text;
}

// --------------------------------------------------------------------- audio
// Everything is synthesised: chimes, footsteps, gull-quiet waves, birdsong.
const audio = { ctx: null, master: null, waveGain: null, birdT: 4 };
function initAudio() {
  if (audio.ctx) { audio.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = state.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    // Looping filtered noise for the shore.
    const len = audio.ctx.sampleRate * 2;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    audio.waveGain = audio.ctx.createGain();
    audio.waveGain.gain.value = 0.05;
    src.connect(filter).connect(audio.waveGain).connect(audio.master);
    src.start();
  } catch { /* sound is a garnish, never a gate */ }
}
function tone(freq, dur = 0.16, type = 'sine', gain = 0.16, delay = 0, slideTo = null) {
  if (!audio.ctx || state.muted) return;
  const t0 = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}
const sfx = {
  pickup: () => { tone(880, 0.14, 'sine', 0.14); tone(1318, 0.2, 'sine', 0.11, 0.07); },
  fruit: () => { tone(659, 0.13, 'triangle', 0.15); tone(988, 0.18, 'triangle', 0.12, 0.06); },
  talk: () => tone(520, 0.09, 'triangle', 0.08, 0, 640),
  quest: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.26, 'triangle', 0.14, i * 0.11)),
  meow: () => tone(740, 0.32, 'sawtooth', 0.045, 0, 980),
  bell: () => { tone(1568, 0.7, 'sine', 0.1); tone(2093, 0.5, 'sine', 0.05, 0.02); },
  splash: () => tone(300, 0.22, 'sine', 0.07, 0, 140),
  step: () => tone(95 + Math.random() * 30, 0.06, 'sine', 0.035),
  discover: () => { tone(784, 0.18, 'triangle', 0.1); tone(1175, 0.28, 'triangle', 0.09, 0.1); },
};

// ------------------------------------------------------------------ movement
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  initAudio();
  if (!state.started) { beginRound(); return; }
  if (k === 'm') state.showMap = !state.showMap;
  if (k === 'escape') state.showMap = false;
  if (k === 'n') toggleMute();
  if (k === 't' && !state.dialogue) {
    state.hour = (state.hour + 1) % 24;
    toast('An hour drifts by…', clockText());
  }
  if (k === '+' || k === '=') state.cam.zoom = Math.min(1.4, state.cam.zoom * 1.12);
  if (k === '-' || k === '_') state.cam.zoom = Math.max(0.58, state.cam.zoom / 1.12);
  if (k === 'e' || k === ' ' || k === 'enter') interact();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    state.clickDest = null;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (!state.started) { beginRound(); return; }
  if (state.dialogue) { interact(); return; }
  if (state.showMap) { state.showMap = false; return; }
  // Sound pill, top-right under the minimap.
  if (e.clientX > W - 128 && e.clientX < W - 24 && e.clientY > 196 && e.clientY < 232) {
    toggleMute();
    return;
  }
  const view = viewRect();
  const wx = view.x + e.clientX / view.zoom;
  const wy = view.y + e.clientY / view.zoom;
  state.clickDest = { x: wx, y: wy, t: 0 };
  burst(wx, wy, '#ffe9a8', 7, 46);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.cam.zoom = Math.max(0.58, Math.min(1.4, state.cam.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });

function toggleMute() {
  state.muted = !state.muted;
  if (audio.master) audio.master.gain.value = state.muted ? 0 : 0.5;
  toast(state.muted ? 'Sound off' : 'Sound on');
}
function beginRound() {
  state.started = true;
  toast('Welcome to Lantern Isle', 'Mira at Market Plaza has a letter for you');
  announce('Lantern Isle. Walk with WASD or click. Mira at Market Plaza has a letter for you.');
}

const PIERS = [
  [[645, 1325], [545, 1435]],
  [[2095, 1280], [2205, 1315]],
];
const onPier = (x, y) => PIERS.some((p) => distToPolyline(x, y, p) < 34);

const BLOCKERS = [
  ...HOUSES.map((h) => ({ x: h.x, y: h.y - 18, r: h.w * 0.44 })),
  ...STALLS.map((s) => ({ x: s.x, y: s.y - 8, r: 44 })),
  { x: 372, y: 955, r: 44 },   // lighthouse
  { x: 700, y: 432, r: 42 },   // windmill
  { x: 1312, y: 330, r: 30 },  // shrine bell
  { x: 1955, y: 468, r: 62 },  // barn
  { x: 790, y: 1120, r: 42 },  // fountain
];
function walkable(x, y) {
  if (x < 60 || y < 60 || x > WORLD.w - 60 || y > WORLD.h - 60) return false;
  if (!isLand(x, y) && !onPier(x, y)) return false;
  for (const b of BLOCKERS) if (Math.hypot(x - b.x, y - b.y) < b.r) return false;
  for (const p of PINES) if (Math.abs(p.x - x) < 20 && Math.abs(p.y - y) < 20 &&
    Math.hypot(p.x - x, p.y - y) < 13) return false;
  for (const p of ORCHARDS) if (Math.abs(p.x - x) < 20 && Math.abs(p.y - y) < 20 &&
    Math.hypot(p.x - x, p.y - y) < 12) return false;
  return true;
}
function sailable(x, y) {
  return x > 70 && y > 70 && x < WORLD.w - 70 && y < WORLD.h - 70 &&
    (isleDepth(x, y) > 0.985 || isWater(x, y));
}

function movePlayer(dt) {
  const p = state.player;
  let ix = 0, iy = 0;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;
  if (keys.has('w') || keys.has('arrowup')) iy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iy += 1;
  if ((ix === 0 && iy === 0) && state.clickDest && !state.dialogue) {
    const d = dist(p, state.clickDest);
    state.clickDest.t += dt;
    if (d < 16 || state.clickDest.t > 14) state.clickDest = null;
    else {
      ix = (state.clickDest.x - p.x) / d;
      iy = (state.clickDest.y - p.y) / d;
    }
  }
  const len = Math.hypot(ix, iy);
  const hurry = keys.has('shift');
  const speed = state.mode === 'boat' ? 385
    : state.mode === 'bike' ? (hurry ? 520 : 430)
    : hurry ? 345 : 238;
  const accel = state.mode === 'boat' ? 2.2 : 9;
  const tx = len > 0 ? (ix / (len || 1)) * speed * Math.min(1, len) : 0;
  const ty = len > 0 ? (iy / (len || 1)) * speed * Math.min(1, len) : 0;
  p.vx += (tx - p.vx) * Math.min(1, accel * dt);
  p.vy += (ty - p.vy) * Math.min(1, accel * dt);
  const canGo = state.mode === 'boat' ? sailable : walkable;
  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  if (canGo(nx, p.y)) p.x = nx; else p.vx *= 0.25;
  if (canGo(p.x, ny)) p.y = ny; else p.vy *= 0.25;
  const spd = Math.hypot(p.vx, p.vy);
  p.moving = spd > 26;
  if (Math.abs(p.vx) > 18) p.face = p.vx > 0 ? 1 : -1;
  if (p.moving) {
    const before = Math.floor(p.walk / Math.PI);
    p.walk += dt * (state.mode === 'bike' ? 7 : spd / 26);
    if (state.mode === 'foot' && Math.floor(p.walk / Math.PI) !== before) sfx.step();
  }
  if (state.mode === 'bike') {
    state.bike.x = p.x;
    state.bike.y = p.y + 16;
    state.bike.face = p.face;
    state.bike.wheel += (spd * dt) / 17 * p.face;
  }
  if (state.mode === 'boat') {
    state.boat.x = p.x;
    state.boat.y = p.y;
    state.boat.moving = spd > 40;
    if (spd > 30) {
      const target = Math.atan2(p.vy, p.vx);
      let diff = target - state.boat.ang;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.boat.ang += diff * Math.min(1, dt * 3.2);
    }
  }
}

// --------------------------------------------------------------- interaction
function nearestInteractable() {
  const p = state.player;
  if (state.mode === 'bike') return { kind: 'dismount', label: 'Hop off the bicycle' };
  if (state.mode === 'boat') {
    return isleDepth(p.x, p.y) < 1.14
      ? { kind: 'dock', label: 'Tie up and step ashore' }
      : { kind: 'deepwater', label: 'Sail closer to a shore or pier to land' };
  }
  const options = [];
  const q = currentQuest();
  for (const n of state.npcs) {
    const d = dist(p, n);
    if (d < 86) {
      const questy = q && (n.id === q.giver || n.id === q.target);
      options.push({ kind: 'npc', npc: n, d, prio: questy ? 0 : 2, label: `Talk to ${n.name}` });
    }
  }
  if (!state.cat.found && dist(p, state.cat) < 76) {
    options.push({ kind: 'cat', d: dist(p, state.cat), prio: 1, label: 'Call Miso the cat' });
  }
  const bikeD = dist(p, state.bike);
  if (bikeD < 82) options.push({ kind: 'bike', d: bikeD, prio: 1, label: 'Ride the postie bicycle' });
  const boatD = dist(p, state.boat);
  if (boatD < 130) options.push({ kind: 'boat', d: boatD, prio: 1, label: 'Sail the mail boat' });
  options.sort((a, b) => a.prio - b.prio || a.d - b.d);
  return options[0] || null;
}

function say(name, lines, onDone = null) {
  state.dialogue = { name, lines: Array.isArray(lines) ? lines : [lines], idx: 0, onDone };
  sfx.talk();
}

function interact() {
  if (state.dialogue) {
    const d = state.dialogue;
    d.idx += 1;
    if (d.idx >= d.lines.length) {
      state.dialogue = null;
      if (d.onDone) d.onDone();
    } else sfx.talk();
    return;
  }
  const near = nearestInteractable();
  if (!near) return;
  const p = state.player;
  if (near.kind === 'bike') {
    state.mode = 'bike';
    p.x = state.bike.x; p.y = state.bike.y - 16;
    if (!state.flags.rodeBike) {
      state.flags.rodeBike = true;
      toast('The postie bicycle', 'Shift to hurry — the lanes are yours');
    }
    sfx.bell();
  } else if (near.kind === 'dismount') {
    state.mode = 'foot';
    state.bike.x = p.x + p.face * 26;
    state.bike.y = p.y + 14;
  } else if (near.kind === 'boat') {
    state.mode = 'boat';
    p.x = state.boat.x; p.y = state.boat.y;
    p.vx = p.vy = 0;
    state.clickDest = null;
    if (!state.flags.sailed) {
      state.flags.sailed = true;
      toast('The mail boat', 'Sail right around the island — E to land by a shore');
    }
    sfx.splash();
  } else if (near.kind === 'dock') {
    // Step onto the nearest dry land in a ring around the boat.
    let best = null;
    for (let r = 40; r <= 190 && !best; r += 18) {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r;
        const y = p.y + Math.sin(a) * r;
        if (walkable(x, y)) { best = { x, y }; break; }
      }
    }
    if (best) {
      state.mode = 'foot';
      p.x = best.x; p.y = best.y;
      p.vx = p.vy = 0;
      sfx.splash();
    }
  } else if (near.kind === 'cat') {
    findCat();
  } else if (near.kind === 'npc') {
    talkTo(near.npc);
  }
}

function findCat() {
  state.cat.found = true;
  state.cat.following = true;
  sfx.meow();
  burst(state.cat.x, state.cat.y - 30, '#f6a8c1', 14, 70);
  toast('Miso found!', 'She will trot along behind you — back to Sana’s Farm');
  announce('You found Miso the cat. Return her to Sana at the farm.');
}

// -------------------------------------------------------------------- quests
function currentQuest() {
  return QUESTS[state.questIndex] || null;
}

function questTargetNow() {
  const q = currentQuest();
  if (!q || state.questStage === 'done') return null;
  if (state.questStage === 'ask') {
    const giver = npcById(q.giver);
    return { x: giver.x, y: giver.y, label: giver.name };
  }
  if (q.id === 'letter') {
    const bram = npcById('bram');
    return { x: bram.x, y: bram.y, label: bram.name };
  }
  if (q.id === 'cat') {
    if (!state.cat.found) return { x: state.cat.x, y: state.cat.y, label: 'Miso, somewhere in the pines' };
    const sana = npcById('sana');
    return { x: sana.x, y: sana.y, label: sana.name };
  }
  if (q.id === 'shells') {
    if (state.shellCount < 5) {
      const left = state.shells.filter((s) => !s.taken);
      left.sort((a, b) => dist(state.player, a) - dist(state.player, b));
      const cove = landmarkById('cove');
      const t = left[0] || cove;
      return { x: t.x, y: t.y, label: 'a star shell on the sand' };
    }
    const tomas = npcById('tomas');
    return { x: tomas.x, y: tomas.y, label: tomas.name };
  }
  return null;
}

function questHint() {
  const q = currentQuest();
  if (!q) return 'Every letter delivered. The island is yours to wander.';
  if (state.questStage === 'ask') {
    const giver = npcById(q.giver);
    return `Speak with ${giver.name}`;
  }
  if (q.id === 'cat' && state.cat.found) return 'Bring Miso home to Sana at the farm';
  if (q.id === 'shells' && state.shellCount >= 5) return 'Bring the 5 star shells to Tomas at the pier';
  if (q.id === 'shells') return `${q.hint} (${state.shellCount}/5)`;
  return q.hint;
}

const SMALL_TALK = {
  mira: ['The ovens are lit from dawn. Posties eat free — that is island law.',
    'Bram pretends he does not wait for my letters. He waits.'],
  bram: ['Gulls, fog, and one good lamp. That is the whole job, and I love it.',
    'Mind the west lane at dusk — the lanterns there are the prettiest.'],
  sana: ['Wheat, greens and lavender. The lavender is for the bees, mostly.',
    'Miso supervises the farm. I just work here.'],
  tomas: ['Tide turns at six. The shells come in with it, star by star.',
    'Your boat, postie — she is sound. Treat her gently round the point.'],
  wren: ['The sails turn, the stones grind, the island eats. Simple as that.',
    'From Windmill Hill you can see every roof on Lantern Isle.'],
  pip: ['I counted forty-one lanterns yesterday. Today there might be more!',
    'When I grow up I will deliver letters by boat. And bicycle. Both.'],
};

function talkTo(npc) {
  const q = currentQuest();
  npc.face = state.player.x >= npc.x ? 1 : -1;
  if (q && state.questStage === 'ask' && npc.id === q.giver) {
    say(npc.name, [q.ask], () => {
      state.questStage = 'deliver';
      state.routeT = 0;
      toast(`Quest — ${q.title}`, questHint());
      announce(`${q.title}. ${questHint()}`);
    });
    return;
  }
  if (q && state.questStage === 'deliver') {
    const isTarget =
      (q.id === 'letter' && npc.id === 'bram') ||
      (q.id === 'cat' && npc.id === 'sana' && state.cat.found) ||
      (q.id === 'shells' && npc.id === 'tomas' && state.shellCount >= 5);
    if (isTarget) {
      say(npc.name, [q.thanks], () => completeQuest(q));
      return;
    }
    if (q.id === 'shells' && npc.id === 'tomas') {
      say(npc.name, [`${state.shellCount} of 5 so far. The cove east of the bridge never disappoints.`]);
      return;
    }
    if (q.id === 'cat' && npc.id === 'sana') {
      say(npc.name, ['Any sign of her? She naps where the pines are thickest, east side.']);
      return;
    }
  }
  const lines = SMALL_TALK[npc.id] || ['Lovely day on the isle.'];
  say(npc.name, [lines[Math.floor(Math.random() * lines.length)]]);
}

function completeQuest(q) {
  sfx.quest();
  burst(state.player.x, state.player.y - 70, '#ffd166', 30, 130);
  state.questIndex += 1;
  if (state.questIndex >= QUESTS.length) {
    state.questStage = 'done';
    state.festival = true;
    toast('Lantern Festival!', 'Every errand done — tonight the harbour glows for you');
    announce('All quests complete. The Lantern Festival begins.');
    for (let i = 0; i < 5; i++) {
      setTimeout(() => burst(500 + i * 130, 1150 - (i % 3) * 90,
        ['#ffd166', '#f6a8c1', '#7fd4c1', '#c3a6e8', '#ffb27a'][i], 36, 190), i * 260);
    }
  } else {
    state.questStage = 'ask';
    const next = currentQuest();
    toast(`Quest complete — ${q.title}`, `Next: speak with ${npcById(next.giver).name}`);
  }
  state.routeT = 0;
}

// ------------------------------------------------------------- route finding
// Dijkstra over the road waypoints, so the golden guide follows real lanes
// instead of pointing through the pinewood.
const ROAD_NODES = [];
const ROAD_EDGES = new Map();
{
  const key = (x, y) => `${x},${y}`;
  const index = new Map();
  const nodeFor = (x, y) => {
    const k = key(x, y);
    if (!index.has(k)) {
      index.set(k, ROAD_NODES.length);
      ROAD_NODES.push({ x, y });
      ROAD_EDGES.set(ROAD_NODES.length - 1, []);
    }
    return index.get(k);
  };
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const a = nodeFor(road[i][0], road[i][1]);
      const b = nodeFor(road[i + 1][0], road[i + 1][1]);
      const w = Math.hypot(road[i][0] - road[i + 1][0], road[i][1] - road[i + 1][1]);
      ROAD_EDGES.get(a).push({ to: b, w });
      ROAD_EDGES.get(b).push({ to: a, w });
    }
  }
  // Lanes that pass within a stone's throw of each other join at a junction,
  // even where their waypoint lists never literally share a point.
  for (let i = 0; i < ROAD_NODES.length; i++) {
    for (let j = i + 1; j < ROAD_NODES.length; j++) {
      const w = Math.hypot(ROAD_NODES[i].x - ROAD_NODES[j].x,
        ROAD_NODES[i].y - ROAD_NODES[j].y);
      if (w < 145) {
        ROAD_EDGES.get(i).push({ to: j, w });
        ROAD_EDGES.get(j).push({ to: i, w });
      }
    }
  }
}
function nearestNode(x, y) {
  let best = 0, bestD = Infinity;
  ROAD_NODES.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
function roadRoute(from, to) {
  if (state.mode === 'boat' || Math.hypot(from.x - to.x, from.y - to.y) < 300) {
    return [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
  }
  const start = nearestNode(from.x, from.y);
  const goal = nearestNode(to.x, to.y);
  const distTo = new Array(ROAD_NODES.length).fill(Infinity);
  const prev = new Array(ROAD_NODES.length).fill(-1);
  distTo[start] = 0;
  const open = new Set([start]);
  while (open.size) {
    let cur = -1, curD = Infinity;
    for (const i of open) if (distTo[i] < curD) { curD = distTo[i]; cur = i; }
    if (cur === goal) break;
    open.delete(cur);
    for (const e of ROAD_EDGES.get(cur)) {
      const nd = curD + e.w;
      if (nd < distTo[e.to]) {
        distTo[e.to] = nd;
        prev[e.to] = cur;
        open.add(e.to);
      }
    }
  }
  const path = [];
  let cur = goal;
  while (cur !== -1) {
    path.unshift({ x: ROAD_NODES[cur].x, y: ROAD_NODES[cur].y });
    if (cur === start) break;
    cur = prev[cur];
  }
  return [{ x: from.x, y: from.y }, ...path, { x: to.x, y: to.y }];
}

function burst(x, y, colour, n = 16, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 46,
      life: 0.9 + Math.random() * 0.7,
      age: 0,
      colour,
      r: 2 + Math.random() * 3.4,
    });
  }
}

function clockText() {
  const hh = Math.floor(state.hour);
  const mm = Math.floor((state.hour - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// -------------------------------------------------------------------- update

function viewRect() {
  const zoom = state.cam.zoom;
  const w = W / zoom;
  const h = H / zoom;
  let x = state.cam.x - w / 2;
  let y = state.cam.y - h / 2;
  x = w >= WORLD.w + 240 ? (WORLD.w - w) / 2 : Math.max(-170, Math.min(WORLD.w - w + 170, x));
  y = h >= WORLD.h + 200 ? (WORLD.h - h) / 2 : Math.max(-150, Math.min(WORLD.h - h + 150, y));
  return { x, y, w, h, zoom };
}

function update(dt) {
  state.t += dt;
  if (!SHOT) state.hour = (state.hour + dt / 42) % 24;
  state.day = daylight(state.hour);

  if (state.started && !state.dialogue && !state.showMap) movePlayer(dt);
  else {
    state.player.moving = false;
    state.player.vx *= 0.8;
    state.player.vy *= 0.8;
  }

  // Islanders amble around their home spots, pausing to watch the sea.
  for (const n of state.npcs) {
    const talking = state.dialogue && state.dialogue.name === n.name;
    if (SHOT || talking || !state.started) { n.moving = false; continue; }
    n.wanderT -= dt;
    const d = Math.hypot(n.tx - n.x, n.ty - n.y);
    if (d < 8) {
      n.moving = false;
      if (n.wanderT <= 0) {
        n.wanderT = 2.5 + Math.random() * 4.5;
        for (let tries = 0; tries < 12; tries++) {
          const a = Math.random() * Math.PI * 2;
          const r = 24 + Math.random() * 62;
          const x = n.homeX + Math.cos(a) * r;
          const y = n.homeY + Math.sin(a) * r * 0.7;
          if (walkable(x, y)) { n.tx = x; n.ty = y; break; }
        }
      }
    } else {
      n.moving = true;
      n.x += ((n.tx - n.x) / d) * 54 * dt;
      n.y += ((n.ty - n.y) / d) * 54 * dt;
      n.face = n.tx >= n.x ? 1 : -1;
      n.walk += dt * 6.4;
    }
  }

  // Miso: wild in the pines until found, then a small orange shadow.
  const cat = state.cat;
  if (!SHOT && state.started) {
    if (cat.following) {
      if (state.mode === 'boat') {
        cat.x = state.boat.x - 26;
        cat.y = state.boat.y + 8;
        cat.moving = false;
      } else {
        const d = dist(cat, state.player);
        if (d > 760) { cat.x = state.player.x - 40; cat.y = state.player.y + 20; }
        else if (d > 58) {
          const spd = Math.min(430, 150 + d * 1.15);
          cat.x += ((state.player.x - cat.x) / d) * spd * dt;
          cat.y += ((state.player.y - cat.y) / d) * spd * dt;
          cat.face = state.player.x >= cat.x ? 1 : -1;
          cat.moving = true;
        } else cat.moving = false;
      }
    } else if (!cat.found) {
      cat.wanderT -= dt;
      const d = Math.hypot(cat.tx - cat.x, cat.ty - cat.y);
      if (d < 10) {
        cat.moving = false;
        if (cat.wanderT <= 0) {
          cat.wanderT = 1.6 + Math.random() * 3;
          cat.tx = 1972 + (Math.random() - 0.5) * 330;
          cat.ty = 712 + (Math.random() - 0.5) * 300;
          if (!walkable(cat.tx, cat.ty)) { cat.tx = cat.x; cat.ty = cat.y; }
        }
      } else {
        cat.moving = true;
        cat.x += ((cat.tx - cat.x) / d) * 74 * dt;
        cat.y += ((cat.ty - cat.y) / d) * 74 * dt;
        cat.face = cat.tx >= cat.x ? 1 : -1;
      }
      if (currentQuest()?.id === 'cat' && state.questStage === 'deliver' &&
          dist(cat, state.player) < 46) findCat();
    }
  }

  // Pickups.
  if (state.started && state.mode !== 'boat') {
    for (const s of state.shells) {
      if (!s.taken && dist(s, state.player) < 38) {
        s.taken = true;
        state.shellCount += 1;
        sfx.pickup();
        burst(s.x, s.y - 12, '#f6a8c1', 16, 85);
        if (state.shellCount === 1) toast('Star shell found', 'Tomas strings these into harbour lanterns');
        else if (state.shellCount === 5) toast('Five star shells!', 'Bring them to Tomas at the harbour pier');
        else toast(`Star shells ${state.shellCount} / 5`);
        state.routeT = 0;
      }
    }
    for (const f of state.fruit) {
      if (!f.taken && dist(f, state.player) < 40) {
        f.taken = true;
        state.fruitCount += 1;
        sfx.fruit();
        burst(f.x, f.y - 22, '#ffca7a', 16, 85);
        if (state.fruitCount === 1) toast('Lanternfruit', 'It glows faintly, and tastes of apricot and dusk');
        else if (state.fruitCount === 6) toast('Half the lanternfruit gathered', '6 / 12 — the hedgerows keep their secrets');
        else if (state.fruitCount === 12) toast('Every lanternfruit found!', '12 / 12 — a true island wanderer');
      }
    }
    // Landmark discovery.
    for (const l of LANDMARKS) {
      if (!state.discovered.has(l.id) && Math.hypot(l.x - state.player.x, l.y - state.player.y) < 155) {
        state.discovered.add(l.id);
        if (state.t > 3) {
          sfx.discover();
          toast(`Discovered — ${l.name}`, `${state.discovered.size} / ${LANDMARKS.length} places found`);
        }
      }
    }
  }

  // Quest target + golden route refresh.
  state.questTarget = state.started ? questTargetNow() : null;
  state.routeT -= dt;
  if (state.questTarget && state.routeT <= 0) {
    state.route = roadRoute(state.player, state.questTarget);
    state.routeT = 0.65;
  }
  if (!state.questTarget) state.route = null;

  // Toasts, one at a time.
  if (!state.toast && state.toastQueue.length) {
    state.toast = { ...state.toastQueue.shift(), age: 0 };
  }
  if (state.toast) {
    state.toast.age += dt;
    if (state.toast.age > 3.8) state.toast = null;
  }

  // Particles and festival fireworks.
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 135 * dt;
    p.vx *= 0.985;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  if (state.festival && state.day.lamp > 0.35 && Math.random() < dt * 0.75) {
    burst(420 + Math.random() * 620, 980 + Math.random() * 190,
      ['#ffd166', '#f6a8c1', '#7fd4c1', '#c3a6e8'][Math.floor(Math.random() * 4)], 34, 185);
  }

  // Camera: gentle follow with a little look-ahead; locked for screenshots.
  if (state.cam.lock) {
    state.cam.x = state.cam.lock.x;
    state.cam.y = state.cam.lock.y;
    state.cam.zoom = state.cam.lock.zoom;
  } else if (!state.started) {
    state.cam.x = 640 + Math.sin(state.t * 0.07) * 90;
    state.cam.y = 1120 + Math.cos(state.t * 0.05) * 40;
    state.cam.zoom = 0.82;
  } else {
    const tx = state.player.x + state.player.vx * 0.32;
    const ty = state.player.y + state.player.vy * 0.32 - 30;
    const k = Math.min(1, dt * 3.4);
    state.cam.x += (tx - state.cam.x) * k;
    state.cam.y += (ty - state.cam.y) * k;
  }

  // Shore volume follows how close the water is; birds sing by day.
  if (audio.waveGain) {
    const depth = isleDepth(state.player.x, state.player.y);
    const shore = Math.max(0, 1 - Math.abs(depth - 1) * 3.2);
    audio.waveGain.gain.value = 0.018 + shore * 0.075 +
      Math.sin(state.t * 0.55) * 0.012 * shore;
  }
  audio.birdT -= dt;
  if (audio.birdT <= 0) {
    audio.birdT = 3.5 + Math.random() * 7;
    if (state.day.lamp < 0.25 && state.started && !state.muted) {
      const base = 2100 + Math.random() * 900;
      tone(base, 0.12, 'sine', 0.028, 0, base * 1.35);
      tone(base * 1.12, 0.1, 'sine', 0.022, 0.16, base * 0.9);
    }
  }
}

// ---------------------------------------------------------------------- draw

function drawIslets(c) {
  const islets = [
    { x: 235, y: 395, r: 92 }, { x: 2405, y: 470, r: 118 },
    { x: 2285, y: 1455, r: 82 }, { x: 330, y: 1500, r: 66 },
  ];
  for (const s of islets) {
    c.beginPath();
    c.ellipse(s.x, s.y + 10, s.r * 1.24, s.r * 0.5, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(126,216,205,0.4)';
    c.fill();
    c.beginPath();
    c.ellipse(s.x, s.y, s.r, s.r * 0.42, 0, 0, Math.PI * 2);
    c.fillStyle = '#f2d492';
    c.fill();
    c.beginPath();
    c.ellipse(s.x, s.y - 5, s.r * 0.76, s.r * 0.32, 0, 0, Math.PI * 2);
    c.fillStyle = '#79b45e';
    c.fill();
    drawPine(c, { x: s.x - s.r * 0.3, y: s.y + 4, r: 0.45, r2: 0.5 }, state.t);
    drawPine(c, { x: s.x + s.r * 0.34, y: s.y + 8, r: 0.25, r2: 0.2 }, state.t);
  }
}

function drawBunting(c, x1, y1, x2, y2) {
  const cols = ['#d94f3d', '#e9a13b', '#2e7f8c', '#f6a8c1', '#5d8a4a', '#7a5c9e'];
  c.strokeStyle = 'rgba(70,50,35,0.65)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x1, y1);
  c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 44, x2, y2);
  c.stroke();
  const n = Math.max(6, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + 44) + t * t * y2;
    const sway = Math.sin(state.t * 3 + i * 1.3) * 2;
    c.beginPath();
    c.moveTo(x - 9, y);
    c.lineTo(x + 9, y);
    c.lineTo(x + sway, y + 19);
    c.closePath();
    c.fillStyle = cols[i % cols.length];
    c.fill();
  }
}

function drawFence(c, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.floor(len / 42);
  c.strokeStyle = '#8a6a45';
  c.lineWidth = 4;
  c.lineCap = 'round';
  for (const lift of [16, 30]) {
    c.beginPath();
    c.moveTo(x1, y1 - lift);
    c.lineTo(x2, y2 - lift);
    c.stroke();
  }
  c.fillStyle = '#7c5330';
  for (let i = 0; i <= n; i++) {
    const x = x1 + ((x2 - x1) * i) / n;
    const y = y1 + ((y2 - y1) * i) / n;
    c.fillRect(x - 3.4, y - 40, 6.8, 40);
    c.beginPath();
    c.arc(x, y - 40, 4.4, 0, Math.PI * 2);
    c.fill();
  }
}

function drawHarbourProps(c) {
  // Crates, barrels and coiled rope where the mail comes ashore.
  const crates = [[712, 1272, 34], [748, 1286, 27], [724, 1244, 24], [612, 1248, 28]];
  for (const [x, y, s] of crates) {
    shadowEllipse(c, x + 3, y + 3, s * 0.62, 7, 0.2);
    c.fillStyle = '#b08254';
    c.fillRect(x - s / 2, y - s, s, s);
    c.strokeStyle = '#7c5330';
    c.lineWidth = 2.6;
    c.strokeRect(x - s / 2, y - s, s, s);
    c.beginPath();
    c.moveTo(x - s / 2, y - s); c.lineTo(x + s / 2, y);
    c.moveTo(x + s / 2, y - s); c.lineTo(x - s / 2, y);
    c.stroke();
  }
  for (const [x, y] of [[678, 1240], [700, 1252], [2052, 1236]]) {
    shadowEllipse(c, x + 3, y + 3, 17, 5.5, 0.2);
    c.beginPath();
    c.ellipse(x, y - 17, 15, 19, 0, 0, Math.PI * 2);
    c.fillStyle = '#9a6b42';
    c.fill();
    c.strokeStyle = '#6e4a2c';
    c.lineWidth = 2.4;
    for (const dy of [-28, -17, -6]) {
      c.beginPath();
      c.ellipse(x, y + dy, 15.4, 4.6, 0, 0, Math.PI);
      c.stroke();
    }
  }
  // Beach umbrella and towel at Star Shell Cove.
  shadowEllipse(c, 2038, 1222, 44, 11, 0.18);
  c.strokeStyle = '#7c5330';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(2022, 1224); c.lineTo(2036, 1152); c.stroke();
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(2036, 1144);
    c.arc(2036, 1166, 56, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6);
    c.closePath();
    c.fillStyle = i % 2 ? '#fff3dc' : '#d94f3d';
    c.fill();
  }
  c.save();
  c.translate(1978, 1248);
  c.rotate(0.4);
  c.fillStyle = '#2e7f8c';
  c.fillRect(-34, -13, 68, 26);
  c.fillStyle = '#fff3dc';
  c.fillRect(-34, -4, 68, 7);
  c.restore();
}

function drawWorld() {
  const view = viewRect();
  ctx.fillStyle = '#175a7d';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.x, -view.y);
  ctx.drawImage(terrain, 0, 0);
  drawIslets(ctx);
  drawSeaLife(ctx, state.t, view);
  // The shrine hill mound behind the torii.
  const hill = ctx.createRadialGradient(1312, 372, 30, 1312, 372, 300);
  hill.addColorStop(0, 'rgba(110,150,95,0.5)');
  hill.addColorStop(1, 'rgba(110,150,95,0)');
  ctx.fillStyle = hill;
  ctx.beginPath();
  ctx.ellipse(1312, 372, 310, 190, 0, 0, Math.PI * 2);
  ctx.fill();
  drawCloudShadows(ctx, state.t, view);
  if (state.started && state.route) drawRouteGuide(ctx, state.route, state.t);
  if (state.clickDest) {
    const d = state.clickDest;
    const pulse = 10 + Math.sin(state.t * 6) * 3;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, pulse, pulse * 0.42, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,243,220,0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  for (const s of state.shells) if (!s.taken) drawStarShell(ctx, s.x, s.y, state.t);
  for (const f of state.fruit) if (!f.taken) drawLanternFruit(ctx, f.x, f.y, state.t, state.day.lamp);
  drawFence(ctx, 1605, 640, 1795, 655);
  drawFence(ctx, 2055, 545, 2055, 700);
  drawFence(ctx, 470, 1085, 585, 1115);
  drawHarbourProps(ctx);

  // Everything upright, painted back-to-front by its feet.
  const ents = [];
  const add = (y, fn) => ents.push({ y, fn });
  for (const p of PINES) add(p.y, () => drawPine(ctx, p, state.t));
  for (const p of ORCHARDS) add(p.y, () => drawOrchard(ctx, p, state.t));
  for (const p of ROCKS) add(p.y, () => drawRock(ctx, p));
  for (const [x, y] of LAMPS) add(y, () => drawLamp(ctx, x, y, state.day.lamp, state.t));
  for (const h of HOUSES) add(h.y, () => drawHouse(ctx, h, state.t, state.day.lamp));
  for (const s of STALLS) add(s.y, () => drawStall(ctx, s, state.t));
  const lh = landmarkById('lighthouse');
  add(lh.y, () => drawLighthouse(ctx, lh.x, lh.y, state.t, state.day.lamp));
  const wm = landmarkById('windmill');
  add(wm.y, () => drawWindmill(ctx, wm.x, wm.y, state.t, state.day.lamp));
  const sh = landmarkById('shrine');
  add(sh.y + 26, () => drawShrine(ctx, sh.x, sh.y + 26, state.t, state.day.lamp));
  add(478, () => drawBarn(ctx, 1955, 478, state.day.lamp));
  add(1162, () => drawSignpost(ctx, 958, 1162, [
    { text: 'Lighthouse', dir: -1 }, { text: 'Farm & Pines', dir: 1 },
  ]));
  add(1002, () => drawSignpost(ctx, 1392, 1002, [
    { text: 'Market', dir: -1 }, { text: 'Star Shell Cove', dir: 1 },
  ]));
  add(1206, () => drawSignpost(ctx, 648, 1206, [
    { text: 'Market Plaza', dir: 1 }, { text: 'Lighthouse', dir: -1 },
  ]));
  for (const n of state.npcs) {
    add(n.y, () => drawPerson(ctx, {
      ...n,
      name: (state.shotNames ? state.shotNames.includes(n.id)
        : dist(n, state.player) < 330) ? n.name : null,
    }, state.t));
  }
  add(state.cat.y, () => drawCat(ctx, state.cat, state.t));
  if (state.mode !== 'bike') {
    add(state.bike.y, () => drawBicycle(ctx, state.bike, null, state.t));
  }
  if (state.mode !== 'boat') {
    add(state.boat.y, () => drawBoat(ctx, state.boat, state.t, state.day.lamp));
  }
  add(state.player.y + (state.mode === 'boat' ? 2 : 0), () => {
    if (state.mode === 'bike') {
      drawBicycle(ctx, state.bike, state.player, state.t);
    } else if (state.mode === 'boat') {
      drawBoat(ctx, state.boat, state.t, state.day.lamp);
      drawPerson(ctx, {
        ...state.player,
        x: state.boat.x - Math.cos(state.boat.ang) * 16,
        y: state.boat.y - Math.sin(state.boat.ang) * 16 - 12,
        moving: false,
      }, state.t);
    } else {
      drawPerson(ctx, state.player, state.t);
    }
  });
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e.y < view.y - 320 || e.y > view.y + view.h + 160) continue;
    e.fn();
  }
  // Market bunting overhead, and a lantern string down to the pier.
  drawBunting(ctx, 690, 985, 905, 978);
  drawBunting(ctx, 700, 1010, 845, 1018);
  drawBunting(ctx, 655, 1118, 800, 1064);
  // Particles.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.colour;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawLighting(ctx, state, view, W, H);
  // Warm vignette to hold the frame together.
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(40,20,10,0)');
  vg.addColorStop(1, 'rgba(40,20,10,0.24)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  return view;
}

// ----------------------------------------------------------------------- HUD

function panel(x, y, w, h, alpha = 0.92) {
  ctx.save();
  ctx.shadowColor = 'rgba(30,20,10,0.35)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = `rgba(247,234,208,${alpha})`;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 14);
  ctx.strokeStyle = '#b08b57';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function wrapText(text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawHUD(view) {
  const p = state.player;
  // Title + clock + satchel counts.
  panel(18, 16, 296, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5a3d24';
  ctx.font = '900 23px Georgia, serif';
  ctx.fillText('✉ Lantern Isle', 36, 48);
  ctx.font = '700 16px Georgia, serif';
  ctx.fillStyle = '#8a6a45';
  const phase = state.hour < 5.5 ? '☾ deep night'
    : state.hour < 8 ? '☀ early morning'
    : state.hour < 12 ? '☀ morning'
    : state.hour < 17 ? '☀ afternoon'
    : state.hour < 19.6 ? '☀ golden dusk'
    : '☾ lantern night';
  ctx.fillText(`${clockText()} · ${phase}`, 36, 74);
  ctx.textAlign = 'right';
  ctx.font = '800 17px Georgia, serif';
  ctx.fillStyle = '#c45a7e';
  ctx.fillText(`★ ${state.shellCount}/5`, 238, 48);
  ctx.fillStyle = '#d97e26';
  ctx.fillText(`● ${state.fruitCount}/12`, 296, 48);
  ctx.font = '700 13px Georgia, serif';
  ctx.fillStyle = '#8a6a45';
  ctx.fillText(state.mode === 'boat' ? '⛵ sailing' : state.mode === 'bike' ? '🚲 cycling' : '🥾 on foot', 296, 74);

  // Quest card with the golden thread's destination and distance.
  const q = currentQuest();
  panel(18, 114, 352, 84);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c8452c';
  ctx.font = '800 13px Georgia, serif';
  ctx.fillText(q ? `QUEST ${state.questIndex + 1} OF 3` : 'THE ISLAND IS YOURS', 36, 140);
  ctx.fillStyle = '#4a341f';
  ctx.font = '900 20px Georgia, serif';
  ctx.fillText(q ? q.title : 'Lantern Festival', 36, 165);
  if (state.questTarget) {
    ctx.textAlign = 'right';
    ctx.font = '800 16px Georgia, serif';
    ctx.fillStyle = '#c8452c';
    ctx.fillText(`${Math.round(dist(p, state.questTarget) / 10)} m`, 352, 165);
    ctx.textAlign = 'left';
  }
  ctx.font = '600 15px Georgia, serif';
  ctx.fillStyle = '#6a4a2c';
  const hint = questHint();
  const hintLines = wrapText(hint, 318);
  ctx.fillText(hintLines[0], 36, 188);
  if (hintLines[1]) {
    // Grow the card rather than clip a long hint.
    panel(18, 114, 352, 104);
    ctx.fillStyle = '#c8452c';
    ctx.font = '800 13px Georgia, serif';
    ctx.fillText(q ? `QUEST ${state.questIndex + 1} OF 3` : 'THE ISLAND IS YOURS', 36, 140);
    ctx.fillStyle = '#4a341f';
    ctx.font = '900 20px Georgia, serif';
    ctx.fillText(q ? q.title : 'Lantern Festival', 36, 165);
    ctx.font = '600 15px Georgia, serif';
    ctx.fillStyle = '#6a4a2c';
    ctx.fillText(hintLines[0], 36, 188);
    ctx.fillText(hintLines[1], 36, 208);
  }

  drawMinimap(ctx, state, W - 252, 16, 234, 168);
  // Sound pill under the minimap.
  panel(W - 128, 196, 104, 36, 0.88);
  ctx.fillStyle = '#5a3d24';
  ctx.font = '700 14.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.muted ? '🔇 sound off' : '🔊 sound on', W - 76, 219);

  // Off-screen quest arrow at the frame's edge.
  if (state.questTarget && !state.showMap) {
    const sx = (state.questTarget.x - view.x) * view.zoom;
    const sy = (state.questTarget.y - view.y) * view.zoom;
    if (sx < 30 || sx > W - 30 || sy < 30 || sy > H - 30) {
      const cx = W / 2, cy = H / 2;
      const ang = Math.atan2(sy - cy, sx - cx);
      const ex = Math.max(46, Math.min(W - 46, cx + Math.cos(ang) * (W / 2 - 60)));
      const ey = Math.max(120, Math.min(H - 90, cy + Math.sin(ang) * (H / 2 - 80)));
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-6, 0); ctx.lineTo(-12, 13);
      ctx.closePath();
      ctx.fillStyle = '#f4b942';
      ctx.fill();
      ctx.strokeStyle = '#fff3dc';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
      ctx.font = '800 13.5px Georgia, serif';
      ctx.fillStyle = '#fff3dc';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(40,25,10,0.8)';
      ctx.shadowBlur = 5;
      ctx.fillText(`${Math.round(dist(p, state.questTarget) / 10)} m`, ex, ey + 34);
      ctx.shadowBlur = 0;
    }
  }

  // Toast.
  if (state.toast) {
    const a = Math.min(1, state.toast.age / 0.3, (3.8 - state.toast.age) / 0.45);
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = '900 21px Georgia, serif';
    const tw = Math.max(
      ctx.measureText(state.toast.title).width,
      ctx.measureText(state.toast.sub).width * 0.82,
    ) + 56;
    panel(W / 2 - tw / 2, 24, tw, state.toast.sub ? 72 : 50, 0.95);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5a3d24';
    ctx.font = '900 21px Georgia, serif';
    ctx.fillText(state.toast.title, W / 2, 58);
    if (state.toast.sub) {
      ctx.font = '600 15px Georgia, serif';
      ctx.fillStyle = '#8a6a45';
      ctx.fillText(state.toast.sub, W / 2, 82);
    }
    ctx.globalAlpha = 1;
  }

  // Interact prompt.
  if (!state.dialogue && !state.showMap) {
    const near = nearestInteractable();
    if (near) {
      ctx.font = '800 17px Georgia, serif';
      const label = `[ E ]  ${near.label}`;
      const tw = ctx.measureText(label).width + 44;
      panel(W / 2 - tw / 2, H - 108, tw, 42, 0.94);
      ctx.fillStyle = '#5a3d24';
      ctx.textAlign = 'center';
      ctx.fillText(label, W / 2, H - 81);
    }
  }

  // Controls ribbon.
  ctx.font = '600 13.5px Georgia, serif';
  const ribbon = 'WASD / click — stroll · Shift — hurry · E — talk · ride · sail · M — map · wheel — zoom · T — wait an hour';
  const rw = ctx.measureText(ribbon).width + 40;
  ctx.fillStyle = 'rgba(36,28,20,0.58)';
  roundRect(ctx, W / 2 - rw / 2, H - 46, rw, 32, 16);
  ctx.fill();
  ctx.fillStyle = '#f7ead0';
  ctx.textAlign = 'center';
  ctx.fillText(ribbon, W / 2, H - 25);
}

function drawDialogue() {
  const d = state.dialogue;
  if (!d) return;
  const bw = Math.min(820, W - 90);
  const bx = (W - bw) / 2;
  const by = H - 196;
  panel(bx, by, bw, 132, 0.97);
  // Name tab.
  ctx.fillStyle = '#c8452c';
  roundRect(ctx, bx + 22, by - 17, ctx.measureText(d.name).width + 86, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#fff3dc';
  ctx.font = '800 16.5px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(d.name, bx + 40, by + 6);
  ctx.fillStyle = '#4a341f';
  ctx.font = '600 19.5px Georgia, serif';
  const lines = wrapText(d.lines[d.idx], bw - 64);
  lines.slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, bx + 32, by + 52 + i * 27);
  });
  ctx.fillStyle = '#b08b57';
  ctx.font = '800 14px Georgia, serif';
  ctx.textAlign = 'right';
  const more = d.idx < d.lines.length - 1 ? 'E — more ▸' : 'E — close ▸';
  ctx.fillText(more, bx + bw - 26, by + 116);
}

function drawTitle() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(23,52,72,0.30)');
  grad.addColorStop(0.55, 'rgba(23,52,72,0.06)');
  grad.addColorStop(1, 'rgba(36,24,16,0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(40,20,5,0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fff3dc';
  ctx.font = '900 84px Georgia, serif';
  ctx.fillText('Lantern Isle', W / 2, H * 0.30);
  ctx.shadowBlur = 10;
  ctx.font = 'italic 600 23px Georgia, serif';
  ctx.fillStyle = '#ffe9bd';
  ctx.fillText('a miniature open world — you are its new postie', W / 2, H * 0.30 + 42);
  ctx.shadowBlur = 0;
  const lines = [
    'Walk the lanes, ride the bicycle, sail the mail boat right around the island.',
    'Deliver a letter to the lighthouse, find Miso the cat, gather five star shells —',
    'and watch the lanterns kindle as dusk comes down over the harbour.',
  ];
  ctx.font = '600 17.5px Georgia, serif';
  ctx.fillStyle = 'rgba(255,243,220,0.96)';
  ctx.shadowColor = 'rgba(40,20,5,0.8)';
  ctx.shadowBlur = 7;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H * 0.30 + 92 + i * 27));
  ctx.shadowBlur = 0;
  const pulse = 0.72 + Math.sin(state.t * 3.2) * 0.28;
  ctx.globalAlpha = pulse;
  panel(W / 2 - 230, H * 0.30 + 196, 460, 54, 0.95);
  ctx.fillStyle = '#5a3d24';
  ctx.font = '900 21px Georgia, serif';
  ctx.fillText('Click, or press Enter, to begin your round', W / 2, H * 0.30 + 230);
  ctx.globalAlpha = 1;
  ctx.font = '600 14.5px Georgia, serif';
  ctx.fillStyle = 'rgba(255,243,220,0.92)';
  ctx.shadowColor = 'rgba(40,20,5,0.8)';
  ctx.shadowBlur = 6;
  ctx.fillText('WASD / click stroll · Shift hurry · E talk · ride · sail · M map · wheel zoom · T wait an hour',
    W / 2, H - 34);
  ctx.shadowBlur = 0;
}

// ------------------------------------------------------------- shot scenes
// ?shot=cover|market|night|map stages the island for its screenshots:
// real game state, real rendering, the hour and camera held still.
function stageShot(name) {
  state.started = true;
  state.toastQueue = [];
  state.discovered = new Set(['harbour', 'plaza']);
  const p = state.player;
  if (name === 'cover') {
    state.hour = 18.65;
    state.questStage = 'deliver';
    state.shotNames = ['bram', 'tomas'];
    p.x = 578; p.y = 1358; p.face = -1;
    npcById('tomas').x = 714; npcById('tomas').y = 1246; npcById('tomas').face = -1;
    state.boat.x = 492; state.boat.y = 1432; state.boat.ang = -2.45;
    state.cam.lock = { x: 600, y: 1068, zoom: 0.85 };
  } else if (name === 'market') {
    state.hour = 10.35;
    state.questStage = 'deliver';
    state.shotNames = ['mira', 'pip'];
    p.x = 838; p.y = 1158; p.face = -1;
    const mira = npcById('mira');
    mira.x = 745; mira.y = 1142; mira.face = 1;
    const pip = npcById('pip');
    pip.x = 735; pip.y = 1218; pip.face = 1;
    state.dialogue = {
      name: mira.name,
      lines: [QUESTS[0].ask],
      idx: 0,
      onDone: null,
    };
    state.cam.lock = { x: 795, y: 1078, zoom: 1.0 };
  } else if (name === 'night') {
    state.hour = 21.55;
    state.questIndex = 1;
    state.questStage = 'deliver';
    state.shellCount = 2;
    state.fruitCount = 4;
    state.shotNames = [];
    p.x = 1906; p.y = 858; p.face = 1;
    state.cat.x = 1858; state.cat.y = 892;
    state.cat.face = 1;
    state.cat.found = true;
    state.cam.lock = { x: 1932, y: 792, zoom: 0.98 };
  } else if (name === 'map') {
    state.hour = 17.9;
    state.questStage = 'deliver';
    state.shellCount = 1;
    state.fruitCount = 3;
    state.shotNames = [];
    p.x = 790; p.y = 1146; p.face = 1;
    state.showMap = true;
    state.cam.lock = { x: 790, y: 1090, zoom: 0.95 };
  }
  state.day = daylight(state.hour);
  state.questTarget = questTargetNow();
  state.route = state.questTarget ? roadRoute(p, state.questTarget) : null;
  state.routeT = 999;
}
if (SHOT) stageShot(SHOT);

// ---------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  const view = drawWorld();
  if (!state.started) drawTitle();
  else if (state.showMap) drawBigMap(ctx, state, W, H);
  else {
    drawHUD(view);
    drawDialogue();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for smoke tests and curious posties in the console.
window.LanternIsle = { state, interact, stageShot };
