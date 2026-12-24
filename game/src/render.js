// Lantern Isle — all the painting. The terrain is pre-rendered once onto an
// offscreen canvas; buildings, trees, people, boats, lighting, the minimap
// and the big parchment map are drawn fresh each frame so the island can
// breathe (windmill sails, lighthouse beam, fireflies, dusk lamps).

import {
  WORLD, ISLE, coastPoint, isleDepth, RIVER, ROADS, LANDMARKS, HOUSES,
  STALLS, LAMPS, PINES, ORCHARDS, ROCKS, FLOWERS, seededScatter,
} from './world.js';

export const INK = '#2c2118';
export const PARCHMENT = '#f7ead0';

// Daylight by hour: how dark the overlay is, what colour it leans, and how
// strongly lamps and windows glow. Dawn and dusk are the island's best hours.
export function daylight(hour) {
  const stops = [
    // hour, overlay colour, overlay alpha, lamp glow 0..1
    [0.0, '#101d3d', 0.52, 1.0],
    [4.5, '#16264a', 0.50, 1.0],
    [6.0, '#5a4a72', 0.30, 0.85],
    [7.5, '#e8906a', 0.13, 0.35],
    [9.0, '#fff2d8', 0.00, 0.0],
    [16.5, '#ffe9c4', 0.02, 0.0],
    [18.2, '#f0915a', 0.20, 0.55],
    [19.4, '#7a4a6e', 0.34, 0.95],
    [20.6, '#18264a', 0.50, 1.0],
    [24.0, '#101d3d', 0.52, 1.0],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [h0, c0, a0, l0] = stops[i];
    const [h1, c1, a1, l1] = stops[i + 1];
    if (hour >= h0 && hour <= h1) {
      const t = (hour - h0) / (h1 - h0);
      return {
        tint: mixColour(c0, c1, t),
        alpha: a0 + (a1 - a0) * t,
        lamp: l0 + (l1 - l0) * t,
      };
    }
  }
  return { tint: '#101d3d', alpha: 0.52, lamp: 1 };
}

export function mixColour(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function coastPath(ctx, scale) {
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const p = coastPoint((i / 160) * Math.PI * 2, scale);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function strokeRoad(ctx, road, width, colour) {
  ctx.beginPath();
  ctx.moveTo(road[0][0], road[0][1]);
  for (let i = 1; i < road.length - 1; i++) {
    const [x, y] = road[i];
    const [nx, ny] = road[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  const last = road[road.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

// One-time painting of sea, sand, grass, fields, river, roads and plaza.
export function makeTerrain() {
  const cv = document.createElement('canvas');
  cv.width = WORLD.w;
  cv.height = WORLD.h;
  const c = cv.getContext('2d');

  // Sea: deep teal at the corners warming toward the shore.
  const sea = c.createRadialGradient(ISLE.cx, ISLE.cy, 500, ISLE.cx, ISLE.cy, 1650);
  sea.addColorStop(0, '#3d9db5');
  sea.addColorStop(0.55, '#2b7f9c');
  sea.addColorStop(1, '#175a7d');
  c.fillStyle = sea;
  c.fillRect(0, 0, WORLD.w, WORLD.h);

  // Shallow halo and the island's soft shadow on the seabed.
  coastPath(c, 1.09);
  c.fillStyle = 'rgba(126, 216, 205, 0.35)';
  c.fill();
  coastPath(c, 1.035);
  c.fillStyle = 'rgba(190, 238, 222, 0.45)';
  c.fill();

  // Sand ring, wet band, then grass.
  coastPath(c, 1.0);
  c.fillStyle = '#f2d492';
  c.fill();
  coastPath(c, 0.972);
  c.fillStyle = '#eec987';
  c.fill();
  coastPath(c, 0.938);
  const grass = c.createLinearGradient(0, 150, 0, 1550);
  grass.addColorStop(0, '#8fbf6a');
  grass.addColorStop(0.5, '#79b45e');
  grass.addColorStop(1, '#67a856');
  c.fillStyle = grass;
  c.fill();

  // Meadow mottling, clipped to the grass so nothing spills on the sand.
  c.save();
  coastPath(c, 0.938);
  c.clip();
  const patches = seededScatter(777001, 260, ({ x, y }) => isleDepth(x, y) < 0.92);
  const greens = ['rgba(255,240,170,0.10)', 'rgba(46,110,52,0.12)', 'rgba(160,215,120,0.14)'];
  patches.forEach((p, i) => {
    c.beginPath();
    c.ellipse(p.x, p.y, 60 + p.r * 150, 34 + p.r2 * 80, p.r * 3, 0, Math.PI * 2);
    c.fillStyle = greens[i % greens.length];
    c.fill();
  });
  // Pinewood floor: deep moss under the eastern trees.
  const moss = c.createRadialGradient(1915, 745, 60, 1915, 745, 470);
  moss.addColorStop(0, 'rgba(38,92,58,0.55)');
  moss.addColorStop(1, 'rgba(38,92,58,0)');
  c.fillStyle = moss;
  c.fillRect(1400, 240, 1050, 1020);
  // Highland heather around the shrine peak.
  const heather = c.createRadialGradient(1312, 330, 40, 1312, 330, 380);
  heather.addColorStop(0, 'rgba(150,130,170,0.40)');
  heather.addColorStop(1, 'rgba(150,130,170,0)');
  c.fillStyle = heather;
  c.fillRect(900, 0, 850, 760);
  c.restore();

  paintFields(c);
  paintRiver(c);

  // Dirt roads: dark edge, pale centre, then the plaza cobbles over the top.
  for (const road of ROADS) strokeRoad(c, road, 44, '#c9a061');
  for (const road of ROADS) strokeRoad(c, road, 34, '#e3c084');
  for (const road of ROADS) strokeRoad(c, road, 5, 'rgba(160,120,70,0.35)');

  c.beginPath();
  c.arc(790, 1120, 118, 0, Math.PI * 2);
  c.fillStyle = '#e8cf9e';
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = '#c9a061';
  c.stroke();
  for (const r of [86, 54]) {
    c.beginPath();
    c.arc(790, 1120, r, 0, Math.PI * 2);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(170,130,80,0.45)';
    c.stroke();
  }
  // The plaza fountain: stone ring, blue water, a lantern post at its heart.
  c.beginPath(); c.arc(790, 1120, 34, 0, Math.PI * 2);
  c.fillStyle = '#b8a888'; c.fill();
  c.beginPath(); c.arc(790, 1120, 27, 0, Math.PI * 2);
  c.fillStyle = '#57b6c9'; c.fill();
  c.beginPath(); c.arc(782, 1112, 9, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();

  paintPier(c, 645, 1325, 545, 1435);
  paintPier(c, 2095, 1280, 2205, 1315);
  paintBridge(c);

  // Flowers, beach speckles and starfish: the small print of the island.
  const petals = ['#fff6e0', '#f6a8c1', '#ffd166', '#c3a6e8'];
  FLOWERS.forEach((f, i) => {
    c.beginPath();
    c.arc(f.x, f.y, 2.6 + f.r * 2.2, 0, Math.PI * 2);
    c.fillStyle = petals[i % petals.length];
    c.fill();
  });
  const speckles = seededScatter(24680, 500, ({ x, y }) => {
    const d = isleDepth(x, y);
    return d > 0.93 && d < 1.0;
  });
  speckles.forEach((s) => {
    c.beginPath();
    c.arc(s.x, s.y, 1.6 + s.r * 2.4, 0, Math.PI * 2);
    c.fillStyle = s.r2 > 0.85 ? '#e88ca0' : 'rgba(190,150,90,0.5)';
    c.fill();
  });
  return cv;
}

// Striped crop fields by the farm: wheat, greens and lavender rows.
function paintFields(c) {
  const fields = [
    { x: 1660, y: 300, w: 210, h: 120, rot: -0.1, base: '#e9c46a', row: '#d9a441' },
    { x: 1700, y: 565, w: 190, h: 105, rot: 0.08, base: '#7fb069', row: '#5d8a4a' },
    { x: 1955, y: 330, w: 165, h: 150, rot: 0.16, base: '#b79fd4', row: '#9678b8' },
  ];
  for (const f of fields) {
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    c.fillStyle = f.base;
    roundRect(c, -f.w / 2, -f.h / 2, f.w, f.h, 14);
    c.fill();
    c.save();
    roundRect(c, -f.w / 2, -f.h / 2, f.w, f.h, 14);
    c.clip();
    c.strokeStyle = f.row;
    c.lineWidth = 5;
    for (let y = -f.h / 2 + 8; y < f.h / 2; y += 15) {
      c.beginPath();
      c.moveTo(-f.w / 2, y);
      c.lineTo(f.w / 2, y + 4);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(120,90,50,0.55)';
    c.lineWidth = 4;
    roundRect(c, -f.w / 2, -f.h / 2, f.w, f.h, 14);
    c.stroke();
    c.restore();
  }
}

function paintRiver(c) {
  const line = (width, colour) => {
    c.beginPath();
    c.moveTo(RIVER[0][0], RIVER[0][1]);
    for (let i = 1; i < RIVER.length - 1; i++) {
      const [x, y] = RIVER[i];
      const [nx, ny] = RIVER[i + 1];
      c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    c.lineTo(RIVER[RIVER.length - 1][0], RIVER[RIVER.length - 1][1]);
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
  };
  line(74, '#d9bd83');           // sandy banks
  line(58, '#4aa8c4');           // water
  line(34, '#63c0d4');           // sunlit middle
  // The mountain tarn the river is born in.
  c.beginPath();
  c.ellipse(1332, 462, 88, 52, -0.25, 0, Math.PI * 2);
  c.fillStyle = '#4aa8c4';
  c.fill();
  c.beginPath();
  c.ellipse(1312, 448, 46, 24, -0.25, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.fill();
}

function paintPier(c, x0, y0, x1, y1) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const len = Math.hypot(x1 - x0, y1 - y0);
  c.save();
  c.translate(x0, y0);
  c.rotate(ang);
  c.fillStyle = 'rgba(20,60,80,0.25)';
  c.fillRect(0, -20, len, 52);
  c.fillStyle = '#9a6b42';
  c.fillRect(0, -26, len, 52);
  c.fillStyle = '#b08254';
  for (let x = 4; x < len; x += 22) c.fillRect(x, -26, 15, 52);
  c.fillStyle = '#7c5330';
  c.fillRect(0, -26, len, 5);
  c.fillRect(0, 21, len, 5);
  for (let x = 14; x < len; x += 52) {
    for (const y of [-32, 32]) {
      c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2);
      c.fillStyle = '#6e4a2c'; c.fill();
      c.beginPath(); c.arc(x - 2, y - 2, 2.6, 0, Math.PI * 2);
      c.fillStyle = '#a87c50'; c.fill();
    }
  }
  c.restore();
}

function paintBridge(c) {
  c.save();
  c.translate(1470, 1040);
  c.rotate(-0.06);
  c.fillStyle = 'rgba(20,60,80,0.28)';
  roundRect(c, -102, -34, 204, 84, 16); c.fill();
  c.fillStyle = '#c9b48c';
  roundRect(c, -104, -44, 208, 88, 16); c.fill();
  c.fillStyle = '#e0cda3';
  roundRect(c, -104, -44, 208, 62, 16); c.fill();
  c.strokeStyle = 'rgba(140,115,75,0.6)';
  c.lineWidth = 3;
  for (let x = -88; x <= 88; x += 22) {
    c.beginPath(); c.moveTo(x, -42); c.lineTo(x, 16); c.stroke();
  }
  // Stone parapets with lantern posts at the four corners.
  c.fillStyle = '#a8916a';
  c.fillRect(-104, -50, 208, 12);
  c.fillRect(-104, 38, 208, 12);
  c.restore();
}

export function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function shadowEllipse(c, x, y, rx, ry, alpha = 0.22) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = `rgba(24,48,38,${alpha})`;
  c.fill();
}

// ---------------------------------------------------------------- buildings

function windowPane(c, x, y, w, h, lamp) {
  c.fillStyle = lamp > 0.25 ? '#ffd98a' : '#9fd4e0';
  roundRect(c, x, y, w, h, 3); c.fill();
  c.strokeStyle = 'rgba(90,60,35,0.8)';
  c.lineWidth = 2.4;
  roundRect(c, x, y, w, h, 3); c.stroke();
  c.beginPath();
  c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h);
  c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2);
  c.lineWidth = 1.6; c.stroke();
}

export function drawHouse(c, h, t, lamp) {
  const w = h.w, wallH = w * 0.62, roofH = w * 0.52;
  shadowEllipse(c, h.x + 8, h.y + 6, w * 0.62, w * 0.2, 0.2);
  // Walls with timber framing.
  c.fillStyle = h.wall;
  roundRect(c, h.x - w / 2, h.y - wallH, w, wallH, 6); c.fill();
  c.strokeStyle = 'rgba(122,84,50,0.55)';
  c.lineWidth = 4;
  c.strokeRect(h.x - w / 2 + 3, h.y - wallH + 3, w - 6, wallH - 6);
  c.beginPath();
  c.moveTo(h.x - w / 2 + 3, h.y - wallH * 0.52);
  c.lineTo(h.x + w / 2 - 3, h.y - wallH * 0.52);
  c.lineWidth = 3; c.stroke();
  // Roof: two slopes, ridge, shingle rows, chimney with drifting smoke.
  const top = h.y - wallH - roofH;
  c.beginPath();
  c.moveTo(h.x - w * 0.62, h.y - wallH + 4);
  c.lineTo(h.x, top);
  c.lineTo(h.x + w * 0.62, h.y - wallH + 4);
  c.closePath();
  c.fillStyle = h.roof; c.fill();
  c.beginPath();
  c.moveTo(h.x, top);
  c.lineTo(h.x + w * 0.62, h.y - wallH + 4);
  c.lineTo(h.x + w * 0.3, h.y - wallH + 4);
  c.closePath();
  c.fillStyle = 'rgba(0,0,0,0.14)'; c.fill();
  c.strokeStyle = 'rgba(70,40,25,0.35)';
  c.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const yy = top + (roofH * i) / 4;
    const spread = w * 0.62 * (i / 4);
    c.beginPath(); c.moveTo(h.x - spread, yy); c.lineTo(h.x + spread, yy); c.stroke();
  }
  c.fillStyle = '#8a6a52';
  c.fillRect(h.x + w * 0.26, top + roofH * 0.18, 13, 30);
  c.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.14 + i / 3 + h.x * 0.001) % 1;
    c.beginPath();
    c.arc(h.x + w * 0.26 + 7 + ph * 26, top + roofH * 0.1 - ph * 44, 5 + ph * 9, 0, Math.PI * 2);
    c.globalAlpha = 0.5 * (1 - ph);
    c.fill();
  }
  c.globalAlpha = 1;
  // Door, windows, flower boxes.
  c.fillStyle = '#7c4a2d';
  roundRect(c, h.x - 13, h.y - 46, 26, 46, 10); c.fill();
  c.beginPath(); c.arc(h.x + 7, h.y - 23, 2.6, 0, Math.PI * 2);
  c.fillStyle = '#ffd166'; c.fill();
  windowPane(c, h.x - w / 2 + 14, h.y - wallH + 16, 24, 28, lamp);
  windowPane(c, h.x + w / 2 - 38, h.y - wallH + 16, 24, 28, lamp);
  c.fillStyle = '#5d8a4a';
  c.fillRect(h.x - w / 2 + 12, h.y - wallH + 44, 28, 7);
  c.fillRect(h.x + w / 2 - 40, h.y - wallH + 44, 28, 7);
  for (const fx of [h.x - w / 2 + 18, h.x - w / 2 + 30, h.x + w / 2 - 34, h.x + w / 2 - 22]) {
    c.beginPath(); c.arc(fx, h.y - wallH + 43, 3.4, 0, Math.PI * 2);
    c.fillStyle = '#f6a8c1'; c.fill();
  }
  if (h.shop) {
    // Striped awning and a hanging name board.
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#fff3dc' : h.roof;
      c.beginPath();
      c.moveTo(h.x - 42 + i * 14, h.y - 58);
      c.lineTo(h.x - 28 + i * 14, h.y - 58);
      c.lineTo(h.x - 24 + i * 14, h.y - 44);
      c.lineTo(h.x - 38 + i * 14, h.y - 44);
      c.closePath(); c.fill();
    }
    c.fillStyle = '#5a3d24';
    roundRect(c, h.x - 40, h.y - wallH - 4, 80, 20, 5); c.fill();
    c.fillStyle = '#ffe9bd';
    c.font = '700 13px Georgia, serif';
    c.textAlign = 'center';
    c.fillText(h.shop, h.x, h.y - wallH + 10);
  }
}

export function drawLighthouse(c, x, y, t, lamp) {
  shadowEllipse(c, x + 10, y + 8, 62, 18, 0.25);
  // Rocky point.
  c.fillStyle = '#8d99a6';
  for (const [dx, dy, r] of [[-46, 4, 26], [40, 8, 30], [0, 12, 36], [-18, -4, 24]]) {
    c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.55, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath(); c.ellipse(x - 8, y + 2, 30, 10, -0.2, 0, Math.PI * 2); c.fill();
  // Tapered red-and-white tower.
  const H = 215, bw = 74, tw = 46;
  for (let i = 0; i < 5; i++) {
    const y0 = y - (H * i) / 5, y1 = y - (H * (i + 1)) / 5;
    const w0 = bw + (tw - bw) * (i / 5), w1 = bw + (tw - bw) * ((i + 1) / 5);
    c.beginPath();
    c.moveTo(x - w0 / 2, y0); c.lineTo(x + w0 / 2, y0);
    c.lineTo(x + w1 / 2, y1); c.lineTo(x - w1 / 2, y1);
    c.closePath();
    c.fillStyle = i % 2 ? '#fdf6ea' : '#d94f3d';
    c.fill();
  }
  c.beginPath();
  c.moveTo(x + 6, y); c.lineTo(x + bw / 2, y);
  c.lineTo(x + tw / 2, y - H); c.lineTo(x + 6, y - H);
  c.closePath();
  c.fillStyle = 'rgba(60,30,40,0.13)'; c.fill();
  windowPane(c, x - 9, y - 128, 18, 24, lamp);
  c.fillStyle = '#5a3d24';
  roundRect(c, x - 14, y - 50, 28, 50, 12); c.fill();
  // Gallery, lamp room and cap.
  c.fillStyle = '#31556e';
  c.fillRect(x - 36, y - H - 12, 72, 12);
  for (let i = -3; i <= 3; i++) c.fillRect(x + i * 10 - 1.5, y - H - 26, 3, 15);
  c.fillStyle = lamp > 0.2 ? '#ffe9a8' : '#bfe6ee';
  roundRect(c, x - 20, y - H - 52, 40, 30, 4); c.fill();
  c.strokeStyle = '#31556e'; c.lineWidth = 3;
  roundRect(c, x - 20, y - H - 52, 40, 30, 4); c.stroke();
  c.beginPath();
  c.arc(x, y - H - 37, 9 + Math.sin(t * 2.4) * 1.2, 0, Math.PI * 2);
  c.fillStyle = '#fff7d6'; c.fill();
  c.beginPath();
  c.moveTo(x - 28, y - H - 52); c.lineTo(x, y - H - 82); c.lineTo(x + 28, y - H - 52);
  c.closePath();
  c.fillStyle = '#d94f3d'; c.fill();
  c.beginPath(); c.arc(x, y - H - 84, 4.5, 0, Math.PI * 2);
  c.fillStyle = '#ffd166'; c.fill();
}

export function drawWindmill(c, x, y, t, lamp) {
  shadowEllipse(c, x + 8, y + 6, 58, 16, 0.2);
  c.beginPath();
  c.moveTo(x - 44, y); c.lineTo(x + 44, y); c.lineTo(x + 28, y - 150); c.lineTo(x - 28, y - 150);
  c.closePath();
  c.fillStyle = '#f3e2c2'; c.fill();
  c.beginPath();
  c.moveTo(x + 8, y); c.lineTo(x + 44, y); c.lineTo(x + 28, y - 150); c.lineTo(x + 8, y - 150);
  c.closePath();
  c.fillStyle = 'rgba(120,80,40,0.14)'; c.fill();
  c.strokeStyle = 'rgba(140,105,65,0.4)';
  c.lineWidth = 2.4;
  for (const yy of [y - 48, y - 96]) {
    c.beginPath(); c.moveTo(x - 40, yy); c.lineTo(x + 40, yy); c.stroke();
  }
  c.fillStyle = '#7c4a2d';
  roundRect(c, x - 14, y - 52, 28, 52, 12); c.fill();
  windowPane(c, x - 11, y - 122, 22, 26, lamp);
  c.beginPath();
  c.moveTo(x - 40, y - 148); c.lineTo(x, y - 196); c.lineTo(x + 40, y - 148);
  c.closePath();
  c.fillStyle = '#8a5a3b'; c.fill();
  // Four lattice sails turning in the sea breeze.
  c.save();
  c.translate(x, y - 168);
  c.rotate(t * 0.35);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.rotate((i * Math.PI) / 2);
    c.fillStyle = 'rgba(255,248,230,0.92)';
    c.beginPath();
    c.moveTo(6, -8); c.lineTo(96, -20); c.lineTo(96, 12); c.lineTo(6, 6);
    c.closePath(); c.fill();
    c.strokeStyle = '#8a6a45'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(100, -4); c.stroke();
    c.lineWidth = 1.8;
    for (const sx of [34, 62, 90]) {
      c.beginPath(); c.moveTo(sx, -16); c.lineTo(sx, 10); c.stroke();
    }
    c.restore();
  }
  c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 2);
  c.fillStyle = '#5a3d24'; c.fill();
  c.restore();
}

export function drawShrine(c, x, y, t, lamp) {
  shadowEllipse(c, x, y + 8, 84, 18, 0.2);
  // Stone steps and platform.
  c.fillStyle = '#b8a888';
  roundRect(c, x - 78, y - 8, 156, 16, 5); c.fill();
  c.fillStyle = '#cdbb96';
  roundRect(c, x - 62, y - 22, 124, 16, 5); c.fill();
  // Two vermilion pillars and the great curved lintel.
  c.fillStyle = '#c8452c';
  c.fillRect(x - 58, y - 128, 15, 108);
  c.fillRect(x + 43, y - 128, 15, 108);
  c.fillRect(x - 50, y - 88, 100, 11);
  c.beginPath();
  c.moveTo(x - 88, y - 146);
  c.quadraticCurveTo(x, y - 166, x + 88, y - 146);
  c.lineTo(x + 80, y - 126);
  c.quadraticCurveTo(x, y - 144, x - 80, y - 126);
  c.closePath();
  c.fillStyle = '#d94f3d'; c.fill();
  c.fillStyle = '#a83a28';
  c.fillRect(x - 6, y - 144, 12, 58);
  // Hanging lanterns swaying, prayer flags strung to the pines.
  for (const dx of [-38, 0, 38]) {
    const sway = Math.sin(t * 1.6 + dx) * 3;
    c.strokeStyle = 'rgba(60,40,25,0.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + dx, y - 86); c.lineTo(x + dx + sway, y - 66); c.stroke();
    c.beginPath();
    c.ellipse(x + dx + sway, y - 54, 11, 13, 0, 0, Math.PI * 2);
    c.fillStyle = lamp > 0.2 ? '#ffca7a' : '#f6e3c2'; c.fill();
    c.strokeStyle = '#c8452c'; c.lineWidth = 2; c.stroke();
  }
  const flagCols = ['#d94f3d', '#e9a13b', '#5d8a4a', '#2e7f8c', '#7a5c9e'];
  for (const dir of [-1, 1]) {
    c.strokeStyle = 'rgba(70,50,35,0.65)'; c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(x + dir * 80, y - 140);
    c.quadraticCurveTo(x + dir * 150, y - 104, x + dir * 215, y - 128);
    c.stroke();
    for (let i = 0; i < 7; i++) {
      const ft = (i + 0.5) / 7;
      const fx = x + dir * (80 + 135 * ft);
      const fy = y - 140 + 44 * ft * (1 - ft) * 2 - 12 * ft + Math.sin(t * 3 + i) * 2;
      c.beginPath();
      c.moveTo(fx - 8, fy); c.lineTo(fx + 8, fy); c.lineTo(fx, fy + 17);
      c.closePath();
      c.fillStyle = flagCols[i % flagCols.length]; c.fill();
    }
  }
  // The sky bell on its stone plinth.
  c.fillStyle = '#8d99a6';
  roundRect(c, x - 20, y - 34, 40, 14, 4); c.fill();
  c.beginPath();
  c.arc(x, y - 46, 15, Math.PI, 0);
  c.lineTo(x + 17, y - 32); c.lineTo(x - 17, y - 32);
  c.closePath();
  c.fillStyle = '#c9a24d'; c.fill();
}

export function drawStall(c, s, t) {
  shadowEllipse(c, s.x + 5, s.y + 8, 56, 13, 0.2);
  c.fillStyle = '#8a5a3b';
  c.fillRect(s.x - 46, s.y - 66, 7, 70);
  c.fillRect(s.x + 39, s.y - 66, 7, 70);
  // Counter and crates.
  c.fillStyle = '#a87448';
  roundRect(c, s.x - 52, s.y - 30, 104, 34, 4); c.fill();
  c.fillStyle = '#8a5a3b';
  c.fillRect(s.x - 52, s.y - 30, 104, 7);
  const goods = { apples: '#d94f3d', fish: '#7fc4d4', lanterns: '#ffca7a' }[s.goods];
  for (let i = 0; i < 9; i++) {
    const gx = s.x - 40 + (i % 5) * 19 + (i > 4 ? 9 : 0);
    const gy = s.y - 38 - Math.floor(i / 5) * 13;
    c.beginPath(); c.arc(gx, gy, 8, 0, Math.PI * 2);
    c.fillStyle = goods; c.fill();
    c.beginPath(); c.arc(gx - 2.5, gy - 2.5, 2.6, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fill();
  }
  // Striped scalloped canopy.
  for (let i = 0; i < 7; i++) {
    c.fillStyle = i % 2 ? s.c2 : s.c1;
    c.beginPath();
    c.moveTo(s.x - 58 + i * 16.6, s.y - 62);
    c.lineTo(s.x - 42 + i * 16.6, s.y - 62);
    c.lineTo(s.x - 48 + i * 16.6, s.y - 92);
    c.lineTo(s.x - 62 + i * 16.6, s.y - 92);
    c.closePath(); c.fill();
    c.beginPath();
    c.arc(s.x - 50 + i * 16.6, s.y - 62, 8.3, 0, Math.PI);
    c.fill();
  }
  c.fillStyle = '#5a3d24';
  c.beginPath(); c.arc(s.x, s.y - 96, 4, 0, Math.PI * 2); c.fill();
}

export function drawBarn(c, x, y, lamp) {
  shadowEllipse(c, x + 8, y + 6, 74, 17, 0.2);
  c.fillStyle = '#b8432f';
  roundRect(c, x - 62, y - 78, 124, 78, 5); c.fill();
  c.strokeStyle = 'rgba(255,240,220,0.75)';
  c.lineWidth = 4;
  c.strokeRect(x - 26, y - 62, 52, 62);
  c.beginPath();
  c.moveTo(x - 26, y - 62); c.lineTo(x + 26, y);
  c.moveTo(x + 26, y - 62); c.lineTo(x - 26, y);
  c.stroke();
  c.beginPath();
  c.moveTo(x - 74, y - 74); c.lineTo(x - 34, y - 116); c.lineTo(x + 34, y - 116); c.lineTo(x + 74, y - 74);
  c.closePath();
  c.fillStyle = '#7c4a2d'; c.fill();
  windowPane(c, x - 48, y - 66, 18, 20, lamp);
  windowPane(c, x + 30, y - 66, 18, 20, lamp);
  // Hay bales beside the barn.
  for (const [dx, dy] of [[86, -8], [104, -26]]) {
    c.beginPath(); c.arc(x + dx, y + dy, 17, 0, Math.PI * 2);
    c.fillStyle = '#e9c46a'; c.fill();
    c.strokeStyle = '#c99a3d'; c.lineWidth = 2.4;
    c.beginPath(); c.arc(x + dx, y + dy, 10, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(x + dx, y + dy, 4.5, 0, Math.PI * 2); c.stroke();
  }
}

// ------------------------------------------------------------------- nature

export function drawPine(c, p, t) {
  const s = 0.66 + p.r * 0.42;
  const sway = Math.sin(t * 0.9 + p.x * 0.01) * 2.2;
  shadowEllipse(c, p.x + 10 * s, p.y + 4, 30 * s, 9 * s, 0.18);
  c.fillStyle = '#6e4a2c';
  c.fillRect(p.x - 4 * s, p.y - 26 * s, 8 * s, 28 * s);
  const tiers = [
    [46, -18, '#2f6b45'], [38, -52, '#35784c'], [29, -84, '#3f8a55'], [19, -112, '#4c9a60'],
  ];
  for (const [w, dy, col] of tiers) {
    c.beginPath();
    c.moveTo(p.x - w * s, p.y + dy * s);
    c.quadraticCurveTo(p.x - w * 0.4 * s, p.y + (dy - 26) * s, p.x + sway, p.y + (dy - 44) * s);
    c.quadraticCurveTo(p.x + w * 0.4 * s, p.y + (dy - 26) * s, p.x + w * s, p.y + dy * s);
    c.quadraticCurveTo(p.x, p.y + (dy + 12) * s, p.x - w * s, p.y + dy * s);
    c.fillStyle = col;
    c.fill();
  }
  c.beginPath();
  c.ellipse(p.x - 12 * s, p.y - 92 * s, 13 * s, 20 * s, 0.4, 0, Math.PI * 2);
  c.fillStyle = 'rgba(190,240,180,0.20)';
  c.fill();
}

export function drawOrchard(c, p, t) {
  const s = 0.72 + p.r * 0.38;
  const sway = Math.sin(t * 1.1 + p.y * 0.013) * 1.8;
  shadowEllipse(c, p.x + 9 * s, p.y + 4, 34 * s, 10 * s, 0.18);
  c.strokeStyle = '#6e4a2c';
  c.lineWidth = 8 * s;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(p.x, p.y);
  c.quadraticCurveTo(p.x + 3 * s, p.y - 30 * s, p.x + sway, p.y - 52 * s);
  c.stroke();
  c.lineWidth = 5 * s;
  c.beginPath();
  c.moveTo(p.x, p.y - 34 * s);
  c.lineTo(p.x - 22 * s, p.y - 58 * s);
  c.moveTo(p.x, p.y - 38 * s);
  c.lineTo(p.x + 24 * s, p.y - 62 * s);
  c.stroke();
  const blobs = [
    [0, -82, 40, '#5d9a4e'], [-30, -62, 28, '#549146'], [30, -64, 29, '#67a856'],
    [-12, -98, 27, '#71b45e'], [16, -92, 24, '#7cbf68'],
  ];
  for (const [dx, dy, r, col] of blobs) {
    c.beginPath();
    c.arc(p.x + (dx + sway) * s, p.y + dy * s, r * s, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  }
  c.beginPath();
  c.ellipse(p.x - 16 * s, p.y - 100 * s, 18 * s, 11 * s, -0.5, 0, Math.PI * 2);
  c.fillStyle = 'rgba(230,255,200,0.28)';
  c.fill();
  // Apples.
  for (let i = 0; i < 5; i++) {
    const a = p.r2 * 6.28 + i * 1.26;
    c.beginPath();
    c.arc(p.x + Math.cos(a) * 30 * s + sway, p.y - 78 * s + Math.sin(a) * 24 * s, 3.6 * s, 0, Math.PI * 2);
    c.fillStyle = '#d94f3d';
    c.fill();
  }
}

export function drawRock(c, p) {
  const s = 0.6 + p.r * 0.9;
  shadowEllipse(c, p.x + 4, p.y + 3, 20 * s, 6 * s, 0.16);
  c.beginPath();
  c.moveTo(p.x - 20 * s, p.y);
  c.lineTo(p.x - 12 * s, p.y - 15 * s);
  c.lineTo(p.x + 2 * s, p.y - 21 * s);
  c.lineTo(p.x + 17 * s, p.y - 12 * s);
  c.lineTo(p.x + 20 * s, p.y);
  c.closePath();
  c.fillStyle = '#93a1ad';
  c.fill();
  c.beginPath();
  c.moveTo(p.x - 12 * s, p.y - 15 * s);
  c.lineTo(p.x + 2 * s, p.y - 21 * s);
  c.lineTo(p.x + 4 * s, p.y);
  c.lineTo(p.x - 8 * s, p.y);
  c.closePath();
  c.fillStyle = 'rgba(255,255,255,0.30)';
  c.fill();
}

export function drawLamp(c, x, y, lamp, t) {
  shadowEllipse(c, x + 3, y + 2, 13, 4, 0.16);
  c.strokeStyle = '#3c4a52';
  c.lineWidth = 4.4;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 52); c.stroke();
  c.beginPath(); c.moveTo(x, y - 52); c.quadraticCurveTo(x, y - 62, x + 10, y - 60); c.stroke();
  const flicker = 0.92 + Math.sin(t * 7 + x) * 0.08;
  c.beginPath();
  c.ellipse(x + 11, y - 48, 8, 10.5, 0, 0, Math.PI * 2);
  c.fillStyle = lamp > 0.15 ? `rgba(255,${Math.round(196 * flicker)},110,1)` : '#e8e2d2';
  c.fill();
  c.strokeStyle = '#3c4a52'; c.lineWidth = 2.2; c.stroke();
  c.beginPath();
  c.moveTo(x + 2, y - 57); c.lineTo(x + 11, y - 64); c.lineTo(x + 20, y - 57);
  c.closePath();
  c.fillStyle = '#c8452c'; c.fill();
}

export function drawSignpost(c, x, y, lines) {
  shadowEllipse(c, x + 3, y + 2, 16, 5, 0.18);
  c.fillStyle = '#7c5330';
  c.fillRect(x - 3.5, y - 74, 7, 74);
  lines.forEach((line, i) => {
    const dir = line.dir;
    const yy = y - 72 + i * 24;
    c.save();
    c.translate(x, yy);
    c.scale(dir, 1);
    c.beginPath();
    c.moveTo(-6, -10); c.lineTo(74, -10); c.lineTo(88, 0); c.lineTo(74, 10); c.lineTo(-6, 10);
    c.closePath();
    c.fillStyle = '#a87448'; c.fill();
    c.strokeStyle = '#7c5330'; c.lineWidth = 2; c.stroke();
    c.scale(dir, 1);
    c.fillStyle = '#fff3dc';
    c.font = '700 12.5px Georgia, serif';
    c.textAlign = 'center';
    c.fillText(line.text, dir * 36, 4.5);
    c.restore();
  });
}

// ------------------------------------------------------------- living things

// A little islander: coat, scarf, hat, swinging arms and legs. `walk` is a
// phase in radians; `face` is -1 or 1. The postie carries a satchel + lantern.
export function drawPerson(c, p, t) {
  const s = (p.small ? 0.72 : 1) * (p.scale || 1);
  const bob = Math.abs(Math.sin(p.walk)) * 3 * (p.moving ? 1 : 0.25);
  const y = p.y - bob;
  shadowEllipse(c, p.x, p.y + 3, 17 * s, 5.5 * s, 0.24);
  c.save();
  c.translate(p.x, y);
  c.scale(p.face * s, s);
  const swing = p.moving ? Math.sin(p.walk) * 11 : 0;
  // Legs and boots.
  c.strokeStyle = '#4a3a52';
  c.lineWidth = 7.5;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(-4, -22); c.lineTo(-4 + swing, -2); c.stroke();
  c.beginPath(); c.moveTo(5, -22); c.lineTo(5 - swing, -2); c.stroke();
  c.fillStyle = '#5a3d24';
  c.beginPath(); c.ellipse(-3 + swing, -1, 6.5, 3.4, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(6 - swing, -1, 6.5, 3.4, 0, 0, Math.PI * 2); c.fill();
  // Coat: a rounded trapezoid with a belt and buttons.
  c.beginPath();
  c.moveTo(-13, -58);
  c.quadraticCurveTo(0, -64, 13, -58);
  c.lineTo(16, -18);
  c.quadraticCurveTo(0, -12, -16, -18);
  c.closePath();
  c.fillStyle = p.coat;
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.13)';
  c.beginPath();
  c.moveTo(5, -60); c.lineTo(13, -58); c.lineTo(16, -18); c.lineTo(6, -15);
  c.closePath(); c.fill();
  c.fillStyle = '#5a3d24';
  c.fillRect(-14.5, -30, 29, 5);
  c.fillStyle = '#ffd166';
  c.fillRect(-3, -29.4, 6, 3.8);
  for (const by of [-50, -41]) {
    c.beginPath(); c.arc(2, by, 1.9, 0, Math.PI * 2);
    c.fillStyle = '#fff3dc'; c.fill();
  }
  // Back arm.
  c.strokeStyle = p.coat;
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(-11, -54);
  c.quadraticCurveTo(-17, -40, -14 - swing * 0.7, -27);
  c.stroke();
  c.beginPath(); c.arc(-14 - swing * 0.7, -26, 4, 0, Math.PI * 2);
  c.fillStyle = p.skin; c.fill();
  if (p.postie) {
    // Mail satchel with a letter peeking out.
    c.fillStyle = '#8a5a3b';
    roundRect(c, -19, -42, 17, 15, 3); c.fill();
    c.fillStyle = '#fff8ea';
    c.save();
    c.translate(-11, -44); c.rotate(-0.18);
    c.fillRect(-6, -7, 12, 8);
    c.restore();
    c.fillStyle = '#6e4525';
    roundRect(c, -19, -42, 17, 6, 3); c.fill();
  }
  // Head, hair, hat, face.
  c.beginPath(); c.arc(1, -71, 12.5, 0, Math.PI * 2);
  c.fillStyle = p.skin; c.fill();
  c.beginPath();
  c.arc(-3, -76, 10.5, Math.PI * 0.75, Math.PI * 1.75);
  c.lineTo(-3, -76);
  c.closePath();
  c.fillStyle = p.hair || '#5a3d24'; c.fill();
  if (p.hatStyle === 'straw') {
    c.beginPath(); c.ellipse(1, -80, 19, 5.5, 0, 0, Math.PI * 2);
    c.fillStyle = p.hat; c.fill();
    c.beginPath(); c.ellipse(1, -83, 10.5, 6.5, 0, Math.PI, 0);
    c.fill();
    c.fillStyle = '#c8452c';
    c.fillRect(-9.5, -84, 21, 3.4);
  } else if (p.hatStyle === 'cap') {
    c.beginPath(); c.ellipse(1, -79, 13, 8, 0, Math.PI, 0);
    c.fillStyle = p.hat; c.fill();
    c.beginPath(); c.ellipse(13, -78, 8, 3.2, 0.15, 0, Math.PI * 2);
    c.fill();
  } else {
    c.beginPath(); c.ellipse(1, -80, 15, 4.6, 0, 0, Math.PI * 2);
    c.fillStyle = p.hat; c.fill();
    c.beginPath(); c.ellipse(1, -84, 9.5, 6, 0, Math.PI, 0);
    c.fill();
  }
  c.beginPath(); c.arc(7.5, -70, 1.9, 0, Math.PI * 2);
  c.fillStyle = INK; c.fill();
  c.beginPath();
  c.arc(8, -65, 3.6, 0.15 * Math.PI, 0.75 * Math.PI);
  c.strokeStyle = 'rgba(120,60,40,0.8)';
  c.lineWidth = 1.7; c.stroke();
  c.beginPath(); c.arc(3, -64.5, 3.4, 0, Math.PI * 2);
  c.fillStyle = 'rgba(244,140,130,0.45)'; c.fill();
  // Scarf tails fluttering behind.
  c.fillStyle = p.scarf || '#e9a13b';
  roundRect(c, -10, -63, 21, 7, 3.5); c.fill();
  c.beginPath();
  const flut = Math.sin(t * 6 + p.x * 0.05) * 2.4;
  c.moveTo(-9, -59);
  c.quadraticCurveTo(-19, -50 + flut, -17, -38 + flut);
  c.lineTo(-9, -41);
  c.closePath(); c.fill();
  // Front arm; the postie's hand carries the lit lantern.
  c.strokeStyle = p.coat;
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(11, -54);
  c.quadraticCurveTo(18, -42, 17 + swing * 0.7, -30);
  c.stroke();
  c.beginPath(); c.arc(17 + swing * 0.7, -29, 4, 0, Math.PI * 2);
  c.fillStyle = p.skin; c.fill();
  if (p.postie) {
    const lx = 19 + swing * 0.7, ly = -16 + Math.sin(t * 3.2) * 1.6;
    c.strokeStyle = '#3c4a52'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(17 + swing * 0.7, -29); c.lineTo(lx, ly - 9); c.stroke();
    c.beginPath();
    c.ellipse(lx, ly, 6.5, 8.5, 0, 0, Math.PI * 2);
    c.fillStyle = '#ffca7a'; c.fill();
    c.strokeStyle = '#8a5a3b'; c.lineWidth = 1.8; c.stroke();
    c.beginPath();
    c.ellipse(lx, ly, 2.6, 4.4, 0, 0, Math.PI * 2);
    c.fillStyle = '#fff3c4'; c.fill();
  }
  c.restore();
  if (p.name) {
    c.font = '700 14px Georgia, serif';
    const w = c.measureText(p.name).width + 18;
    c.fillStyle = 'rgba(44,33,24,0.62)';
    roundRect(c, p.x - w / 2, p.y - 108 * s, w, 21, 10); c.fill();
    c.fillStyle = '#fff3dc';
    c.textAlign = 'center';
    c.fillText(p.name, p.x, p.y - 108 * s + 15);
  }
}

export function drawCat(c, cat, t) {
  const bob = cat.moving ? Math.abs(Math.sin(t * 11)) * 2.4 : Math.sin(t * 2.2) * 0.8;
  shadowEllipse(c, cat.x, cat.y + 2, 15, 4.6, 0.22);
  c.save();
  c.translate(cat.x, cat.y - bob);
  c.scale(cat.face, 1);
  // Tail, wagging.
  c.strokeStyle = '#e08a3c';
  c.lineWidth = 5.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-14, -12);
  c.quadraticCurveTo(-27, -18, -25 + Math.sin(t * 4.4) * 4, -34);
  c.stroke();
  c.strokeStyle = '#b85f22';
  c.lineWidth = 5.6;
  c.beginPath();
  c.moveTo(-25.5 + Math.sin(t * 4.4) * 4, -31);
  c.lineTo(-25 + Math.sin(t * 4.4) * 4, -35);
  c.stroke();
  // Body, legs, stripes.
  c.beginPath();
  c.ellipse(0, -13, 18, 11.5, 0, 0, Math.PI * 2);
  c.fillStyle = '#f09a44'; c.fill();
  c.fillStyle = '#f6e3c2';
  c.beginPath(); c.ellipse(4, -8, 11, 6.4, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#c96f2a';
  c.lineWidth = 3;
  for (const dx of [-8, -1, 6]) {
    c.beginPath(); c.moveTo(dx, -23); c.quadraticCurveTo(dx + 2, -16, dx, -9); c.stroke();
  }
  c.strokeStyle = '#e08a3c';
  c.lineWidth = 5;
  const step = cat.moving ? Math.sin(t * 11) * 6 : 0;
  for (const [lx, ph] of [[-11, step], [-5, -step], [9, -step], [14, step]]) {
    c.beginPath(); c.moveTo(lx, -7); c.lineTo(lx + ph * 0.6, 0); c.stroke();
  }
  // Head with ears, eyes, whiskers.
  c.beginPath(); c.arc(17, -24, 10.5, 0, Math.PI * 2);
  c.fillStyle = '#f09a44'; c.fill();
  for (const dx of [10, 23]) {
    c.beginPath();
    c.moveTo(dx - 4.5, -31); c.lineTo(dx, -41); c.lineTo(dx + 5, -31);
    c.closePath();
    c.fillStyle = '#f09a44'; c.fill();
    c.beginPath();
    c.moveTo(dx - 2, -32); c.lineTo(dx, -37.5); c.lineTo(dx + 2.6, -32);
    c.closePath();
    c.fillStyle = '#f6b8c1'; c.fill();
  }
  c.beginPath(); c.ellipse(21, -19, 6, 4.6, 0, 0, Math.PI * 2);
  c.fillStyle = '#f6e3c2'; c.fill();
  for (const ex of [14.5, 21.5]) {
    c.beginPath(); c.ellipse(ex, -25.5, 1.9, 2.7, 0, 0, Math.PI * 2);
    c.fillStyle = '#2c4a2e'; c.fill();
  }
  c.beginPath();
  c.moveTo(23.4, -20.5); c.lineTo(26.4, -20.5); c.lineTo(24.9, -18.4);
  c.closePath();
  c.fillStyle = '#d96a7a'; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 1.2;
  for (const wy of [-21, -18.6]) {
    c.beginPath(); c.moveTo(25, wy); c.lineTo(35, wy - 1.6); c.stroke();
  }
  c.restore();
  if (cat.found) {
    const hy = cat.y - 52 + Math.sin(t * 3.4) * 3;
    c.fillStyle = '#e85d75';
    c.beginPath();
    c.moveTo(cat.x, hy + 7);
    c.bezierCurveTo(cat.x - 11, hy - 3, cat.x - 5, hy - 12, cat.x, hy - 5);
    c.bezierCurveTo(cat.x + 5, hy - 12, cat.x + 11, hy - 3, cat.x, hy + 7);
    c.fill();
  }
}

export function drawBoat(c, boat, t, lamp) {
  c.save();
  c.translate(boat.x, boat.y);
  c.rotate(boat.ang);
  // Wake and hull shadow.
  c.beginPath();
  c.ellipse(-6, 8, 62, 20, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(16,70,95,0.30)';
  c.fill();
  if (boat.moving) {
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(-52 - i * 26, 0, 16 + i * 12, 9 + i * 6, 0, Math.PI * 0.6, Math.PI * 1.4);
      c.stroke();
    }
  }
  c.beginPath();
  c.moveTo(-56, -17);
  c.quadraticCurveTo(28, -24, 66, 0);
  c.quadraticCurveTo(28, 24, -56, 17);
  c.quadraticCurveTo(-64, 0, -56, -17);
  c.closePath();
  c.fillStyle = '#8a5a3b'; c.fill();
  c.beginPath();
  c.moveTo(-50, -12);
  c.quadraticCurveTo(26, -18, 56, 0);
  c.quadraticCurveTo(26, 18, -50, 12);
  c.quadraticCurveTo(-56, 0, -50, -12);
  c.closePath();
  c.fillStyle = '#c98d55'; c.fill();
  c.strokeStyle = 'rgba(110,70,40,0.6)';
  c.lineWidth = 2.2;
  for (const dy of [-8, 0, 8]) {
    c.beginPath(); c.moveTo(-48, dy); c.quadraticCurveTo(20, dy * 1.5, 52, dy * 0.3); c.stroke();
  }
  // Mail sacks and crates.
  c.fillStyle = '#e8dcc0';
  c.beginPath(); c.ellipse(-34, -4, 13, 9, 0.3, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(-30, 8, 11, 8, -0.2, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#a87448';
  c.fillRect(24, -11, 19, 15);
  c.strokeStyle = '#7c5330'; c.lineWidth = 2;
  c.strokeRect(24, -11, 19, 15);
  // Mast and cream sail with a lantern emblem.
  c.strokeStyle = '#6e4a2c';
  c.lineWidth = 4.6;
  c.beginPath(); c.moveTo(2, 0); c.lineTo(2, -88); c.stroke();
  const billow = Math.sin(t * 2.1) * 4;
  c.beginPath();
  c.moveTo(5, -86);
  c.quadraticCurveTo(44 + billow, -52, 40, -12);
  c.lineTo(5, -12);
  c.closePath();
  c.fillStyle = '#fff6e0'; c.fill();
  c.strokeStyle = 'rgba(160,120,80,0.55)'; c.lineWidth = 2; c.stroke();
  c.beginPath();
  c.ellipse(21 + billow * 0.5, -46, 8, 10.5, 0, 0, Math.PI * 2);
  c.fillStyle = '#e9a13b'; c.fill();
  c.beginPath();
  c.ellipse(21 + billow * 0.5, -46, 3.4, 5.4, 0, 0, Math.PI * 2);
  c.fillStyle = '#fff3c4'; c.fill();
  c.beginPath();
  c.moveTo(5, -86); c.lineTo(-30, -70 + Math.sin(t * 5) * 2.4); c.lineTo(5, -60);
  c.closePath();
  c.fillStyle = '#d94f3d'; c.fill();
  // Bow lantern.
  c.beginPath();
  c.ellipse(58, 0, 5.6, 7.4, 0, 0, Math.PI * 2);
  c.fillStyle = lamp > 0.15 ? '#ffca7a' : '#e8e2d2'; c.fill();
  c.strokeStyle = '#6e4a2c'; c.lineWidth = 1.8; c.stroke();
  c.restore();
}

export function drawBicycle(c, bike, rider, t) {
  c.save();
  c.translate(bike.x, bike.y);
  c.scale(bike.face, 1);
  shadowEllipse(c, 0, 3, 42, 7, 0.22);
  const spin = bike.wheel;
  for (const wx of [-30, 32]) {
    c.beginPath(); c.arc(wx, -17, 17, 0, Math.PI * 2);
    c.strokeStyle = '#3c4a52'; c.lineWidth = 3.6; c.stroke();
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(90,105,115,0.8)';
    for (let i = 0; i < 4; i++) {
      const a = spin + (i * Math.PI) / 4;
      c.beginPath();
      c.moveTo(wx - Math.cos(a) * 15, -17 - Math.sin(a) * 15);
      c.lineTo(wx + Math.cos(a) * 15, -17 + Math.sin(a) * 15);
      c.stroke();
    }
    c.beginPath(); c.arc(wx, -17, 3, 0, Math.PI * 2);
    c.fillStyle = '#8a6a45'; c.fill();
  }
  c.strokeStyle = '#c8452c';
  c.lineWidth = 4.4;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-30, -17); c.lineTo(-8, -42); c.lineTo(24, -44); c.lineTo(32, -17);
  c.moveTo(-8, -42); c.lineTo(2, -18); c.lineTo(24, -44);
  c.moveTo(2, -18); c.lineTo(-30, -17);
  c.stroke();
  c.strokeStyle = '#5a3d24';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(-14, -47); c.lineTo(-2, -47); c.stroke();
  c.beginPath(); c.moveTo(24, -44); c.lineTo(28, -54); c.stroke();
  c.beginPath(); c.moveTo(20, -55); c.quadraticCurveTo(30, -58, 34, -53); c.stroke();
  // Front basket with letters and a baguette.
  c.fillStyle = '#c99a5b';
  c.beginPath();
  c.moveTo(30, -50); c.lineTo(52, -50); c.lineTo(48, -32); c.lineTo(34, -32);
  c.closePath(); c.fill();
  c.strokeStyle = '#a87c42'; c.lineWidth = 1.8;
  for (const bx of [36, 41, 46]) {
    c.beginPath(); c.moveTo(bx, -50); c.lineTo(bx - 1, -33); c.stroke();
  }
  c.fillStyle = '#fff8ea';
  c.save(); c.translate(38, -52); c.rotate(-0.24); c.fillRect(-6, -6, 12, 8); c.restore();
  c.strokeStyle = '#d9a441'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(44, -50); c.lineTo(54, -64); c.stroke();
  c.restore();
  if (rider) {
    drawPerson(c, { ...rider, x: bike.x - bike.face * 4, y: bike.y - 30, moving: false, walk: 0.4 }, t);
  }
}

// -------------------------------------------------------------- collectibles

export function drawStarShell(c, x, y, t) {
  const bob = Math.sin(t * 2.6 + x * 0.05) * 2.6;
  shadowEllipse(c, x, y + 5, 13, 4, 0.18);
  c.save();
  c.translate(x, y + bob);
  c.rotate(Math.sin(t * 1.4 + x) * 0.16);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7.5 : 16;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  const g = c.createRadialGradient(-4, -5, 2, 0, 0, 17);
  g.addColorStop(0, '#ffe9f2');
  g.addColorStop(0.6, '#f6a8c1');
  g.addColorStop(1, '#e87a9c');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = '#c45a7e';
  c.lineWidth = 1.8;
  c.stroke();
  c.beginPath(); c.arc(0, 0, 3.6, 0, Math.PI * 2);
  c.fillStyle = '#fff3dc'; c.fill();
  c.restore();
  // Sparkle.
  const tw = 0.5 + 0.5 * Math.sin(t * 4 + x);
  c.strokeStyle = `rgba(255,240,190,${0.35 + tw * 0.55})`;
  c.lineWidth = 2;
  const sx = x + 14, sy = y - 14 + bob;
  c.beginPath();
  c.moveTo(sx - 6, sy); c.lineTo(sx + 6, sy);
  c.moveTo(sx, sy - 6); c.lineTo(sx, sy + 6);
  c.stroke();
}

export function drawLanternFruit(c, x, y, t, lamp) {
  shadowEllipse(c, x, y + 4, 22, 6.5, 0.18);
  for (const [dx, dy, r, col] of [[-14, -8, 15, '#4c8a52'], [13, -10, 16, '#54965a'], [0, -20, 18, '#5da362']]) {
    c.beginPath(); c.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    c.fillStyle = col; c.fill();
  }
  for (const [dx, dy] of [[-13, -16], [4, -27], [15, -13], [-2, -10]]) {
    const glow = 0.75 + Math.sin(t * 3 + dx * 2 + x) * 0.25;
    c.beginPath();
    c.ellipse(x + dx, y + dy, 5.6, 7.2, 0, 0, Math.PI * 2);
    c.fillStyle = lamp > 0.3
      ? `rgba(255,${Math.round(170 + glow * 40)},90,1)`
      : '#f2a541';
    c.fill();
    c.beginPath();
    c.ellipse(x + dx - 1.6, y + dy - 2, 1.9, 2.8, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,246,220,0.85)';
    c.fill();
  }
}

// --------------------------------------------------------- sea, sky, light

// Animated foam along the waterline and drifting sparkle on the open sea.
export function drawSeaLife(c, t, view) {
  c.strokeStyle = 'rgba(255,255,255,0.5)';
  c.lineWidth = 3.4;
  c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const wob = 1.012 + Math.sin(t * 1.3 + i * 1.7) * 0.006;
    const p = coastPoint(a, wob);
    if (p.x < view.x - 80 || p.x > view.x + view.w + 80 ||
        p.y < view.y - 80 || p.y > view.y + view.h + 80) continue;
    const q = coastPoint(a + 0.035, wob);
    c.globalAlpha = 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 2.3));
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(q.x, q.y);
    c.stroke();
  }
  c.globalAlpha = 1;
  // Little wave crests scattered on the water, only where the camera looks.
  c.strokeStyle = 'rgba(220,248,255,0.4)';
  c.lineWidth = 2.6;
  for (let i = 0; i < 46; i++) {
    const seed = i * 137.5;
    const x = view.x + ((seed * 7.3 + t * 14) % (view.w + 160)) - 80;
    const y = view.y + ((seed * 3.1) % (view.h + 80)) - 40;
    if (isleDepth(x, y) < 1.03) continue;
    const w = 16 + (i % 4) * 7;
    c.beginPath();
    c.arc(x, y, w, Math.PI * 1.12, Math.PI * 1.62);
    c.stroke();
  }
  // Gulls wheeling over the harbour side of the island.
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  c.lineWidth = 2.6;
  for (let i = 0; i < 7; i++) {
    const ga = t * (0.11 + i * 0.013) + i * 1.9;
    const gx = 620 + Math.cos(ga) * (210 + i * 46);
    const gy = 1180 + Math.sin(ga) * (120 + i * 26) - 60;
    if (gx < view.x - 60 || gx > view.x + view.w + 60 ||
        gy < view.y - 60 || gy > view.y + view.h + 60) continue;
    const flap = Math.sin(t * 7 + i * 2) * 5;
    c.beginPath();
    c.moveTo(gx - 13, gy + flap);
    c.quadraticCurveTo(gx - 4, gy - 5, gx, gy);
    c.quadraticCurveTo(gx + 4, gy - 5, gx + 13, gy + flap);
    c.stroke();
  }
}

// Cloud shadows drifting over the island, and soft cloud puffs at the edges.
export function drawCloudShadows(c, t, view) {
  for (let i = 0; i < 6; i++) {
    const speed = 26 + i * 5;
    const x = ((i * 613 + t * speed) % (WORLD.w + 700)) - 350;
    const y = 240 + ((i * 389) % 1150) + Math.sin(t * 0.2 + i) * 26;
    if (x < view.x - 420 || x > view.x + view.w + 420 ||
        y < view.y - 260 || y > view.y + view.h + 260) continue;
    const g = c.createRadialGradient(x, y, 30, x, y, 300);
    g.addColorStop(0, 'rgba(30,60,70,0.13)');
    g.addColorStop(1, 'rgba(30,60,70,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, 330, 170, 0.25, 0, Math.PI * 2);
    c.fill();
  }
}

// The dashed golden guide from the postie to the current quest target,
// following the road network's waypoints when a route is supplied.
export function drawRouteGuide(c, points, t) {
  if (!points || points.length < 2) return;
  c.save();
  c.lineCap = 'round';
  c.setLineDash([16, 15]);
  c.lineDashOffset = -t * 46;
  for (const [width, colour] of [[10, 'rgba(255,248,230,0.85)'], [5.4, '#e07b2a']]) {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y);
    c.stroke();
  }
  c.setLineDash([]);
  c.shadowBlur = 0;
  const end = points[points.length - 1];
  const pulse = 1 + Math.sin(t * 4.2) * 0.16;
  c.beginPath();
  c.ellipse(end.x, end.y + 4, 30 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
  c.strokeStyle = '#e07b2a';
  c.lineWidth = 4;
  c.stroke();
  // Bouncing exclamation marker over the destination.
  const my = end.y - 96 + Math.sin(t * 3.6) * 7;
  c.beginPath();
  c.moveTo(end.x, my + 30);
  c.lineTo(end.x - 13, my + 8);
  c.lineTo(end.x + 13, my + 8);
  c.closePath();
  c.fillStyle = '#e9a13b';
  c.fill();
  c.beginPath(); c.arc(end.x, my - 4, 19, 0, Math.PI * 2);
  c.fillStyle = '#f4b942'; c.fill();
  c.strokeStyle = '#fff3dc'; c.lineWidth = 3.4; c.stroke();
  c.fillStyle = '#5a3410';
  c.font = '900 26px Georgia, serif';
  c.textAlign = 'center';
  c.fillText('!', end.x, my + 5);
  c.restore();
}

function glow(c, x, y, r, colour, alpha) {
  const g = c.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(255,180,80,0)');
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.globalAlpha = 1;
}

// Screen-space dusk/night overlay, then additive light pools on top of it:
// street lanterns, the lighthouse beam, fireflies and the postie's lantern.
export function drawLighting(c, state, view, w, h) {
  const day = state.day;
  if (day.alpha > 0.01) {
    c.fillStyle = day.tint;
    c.globalAlpha = day.alpha;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;
  }
  if (day.lamp < 0.04) return;
  const toScreen = (x, y) => ({
    x: (x - view.x) * view.zoom,
    y: (y - view.y) * view.zoom,
  });
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [x, y] of LAMPS) {
    const s = toScreen(x + 11, y - 48);
    if (s.x < -160 || s.y < -160 || s.x > w + 160 || s.y > h + 160) continue;
    glow(c, s.x, s.y, 118 * view.zoom, 'rgba(255,190,100,0.55)', day.lamp * 0.8);
  }
  for (const house of HOUSES) {
    const s = toScreen(house.x, house.y - house.w * 0.36);
    if (s.x < -180 || s.y < -180 || s.x > w + 180 || s.y > h + 180) continue;
    glow(c, s.x, s.y, 92 * view.zoom, 'rgba(255,200,110,0.4)', day.lamp * 0.55);
  }
  // The lighthouse beam sweeping the bay.
  const lh = LANDMARKS.find((l) => l.id === 'lighthouse');
  const ls = toScreen(lh.x, lh.y - 252);
  if (ls.x > -700 && ls.y > -500 && ls.x < w + 700 && ls.y < h + 500) {
    const ang = state.t * 0.42;
    for (const flip of [0, Math.PI]) {
      const a = ang + flip;
      const len = 640 * view.zoom;
      const grad = c.createLinearGradient(
        ls.x, ls.y, ls.x + Math.cos(a) * len, ls.y + Math.sin(a) * len * 0.62);
      grad.addColorStop(0, 'rgba(255,238,180,0.5)');
      grad.addColorStop(1, 'rgba(255,238,180,0)');
      c.fillStyle = grad;
      c.globalAlpha = day.lamp;
      c.beginPath();
      c.moveTo(ls.x, ls.y);
      c.lineTo(ls.x + Math.cos(a - 0.085) * len, ls.y + Math.sin(a - 0.085) * len * 0.62);
      c.lineTo(ls.x + Math.cos(a + 0.085) * len, ls.y + Math.sin(a + 0.085) * len * 0.62);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
    glow(c, ls.x, ls.y, 90 * view.zoom, 'rgba(255,240,190,0.8)', day.lamp);
  }
  // Fireflies in the pinewood and along the lanes.
  if (day.lamp > 0.45) {
    for (let i = 0; i < 70; i++) {
      const fx = 1500 + ((i * 173) % 950) + Math.sin(state.t * 0.7 + i * 2.4) * 34;
      const fy = 420 + ((i * 271) % 880) + Math.cos(state.t * 0.55 + i * 1.7) * 26;
      const s = toScreen(fx, fy);
      if (s.x < 0 || s.y < 0 || s.x > w || s.y > h) continue;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.t * 1.6 + i * 2.9));
      glow(c, s.x, s.y, 13, 'rgba(255,240,160,0.9)', tw * (day.lamp - 0.4));
      c.beginPath();
      c.arc(s.x, s.y, 1.9, 0, Math.PI * 2);
      c.fillStyle = `rgba(255,250,205,${tw})`;
      c.fill();
    }
  }
  // The postie's own lantern pool.
  const ps = toScreen(state.player.x, state.player.y - 26);
  glow(c, ps.x, ps.y, 128 * view.zoom, 'rgba(255,196,105,0.5)', day.lamp * 0.6);
  c.restore();
}

// --------------------------------------------------------------------- maps

function islandSilhouette(c, cx, cy, scale) {
  c.beginPath();
  for (let i = 0; i <= 120; i++) {
    const p = coastPoint((i / 120) * Math.PI * 2, 1);
    const x = cx + (p.x - ISLE.cx) * scale;
    const y = cy + (p.y - ISLE.cy) * scale;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
}

const mapXY = (cx, cy, scale, x, y) => ({
  x: cx + (x - ISLE.cx) * scale,
  y: cy + (y - ISLE.cy) * scale,
});

// Corner minimap: island, roads, landmarks, quest marker and the postie.
export function drawMinimap(c, state, x, y, w, h) {
  c.save();
  roundRect(c, x, y, w, h, 16);
  c.fillStyle = 'rgba(23,74,99,0.92)';
  c.fill();
  c.save();
  roundRect(c, x, y, w, h, 16);
  c.clip();
  const scale = Math.min(w / 2350, h / 1450);
  const cx = x + w / 2, cy = y + h / 2 + 4;
  islandSilhouette(c, cx, cy, scale * 1.02);
  c.fillStyle = '#f2d492';
  c.fill();
  islandSilhouette(c, cx, cy, scale * 0.94);
  c.fillStyle = '#79b45e';
  c.fill();
  c.strokeStyle = 'rgba(227,192,132,0.95)';
  c.lineWidth = 2.6;
  c.lineCap = 'round';
  for (const road of ROADS) {
    c.beginPath();
    road.forEach(([rx, ry], i) => {
      const p = mapXY(cx, cy, scale, rx, ry);
      if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
    });
    c.stroke();
  }
  c.strokeStyle = '#57b6c9';
  c.lineWidth = 3;
  c.beginPath();
  RIVER.forEach(([rx, ry], i) => {
    const p = mapXY(cx, cy, scale, rx, ry);
    if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
  });
  c.stroke();
  if (state.route && state.route.length > 1) {
    c.strokeStyle = '#e07b2a';
    c.lineWidth = 3;
    c.setLineDash([6, 5]);
    c.lineDashOffset = -state.t * 22;
    c.beginPath();
    state.route.forEach((p, i) => {
      const m = mapXY(cx, cy, scale, p.x, p.y);
      if (i === 0) c.moveTo(m.x, m.y); else c.lineTo(m.x, m.y);
    });
    c.stroke();
    c.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    const p = mapXY(cx, cy, scale, l.x, l.y);
    c.beginPath(); c.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    c.fillStyle = '#fff3dc'; c.fill();
    c.strokeStyle = '#8a5a3b'; c.lineWidth = 1.4; c.stroke();
  }
  if (state.questTarget) {
    const p = mapXY(cx, cy, scale, state.questTarget.x, state.questTarget.y);
    const pulse = 6 + Math.sin(state.t * 4.4) * 2;
    c.beginPath(); c.arc(p.x, p.y, pulse, 0, Math.PI * 2);
    c.strokeStyle = '#ffd166'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.arc(p.x, p.y, 3, 0, Math.PI * 2);
    c.fillStyle = '#ffd166'; c.fill();
  }
  const pp = mapXY(cx, cy, scale, state.player.x, state.player.y);
  c.save();
  c.translate(pp.x, pp.y);
  c.rotate(Math.atan2(state.player.vy, state.player.vx) || -Math.PI / 2);
  c.beginPath();
  c.moveTo(9, 0); c.lineTo(-6, -5.4); c.lineTo(-3.4, 0); c.lineTo(-6, 5.4);
  c.closePath();
  c.fillStyle = '#ffffff'; c.fill();
  c.strokeStyle = '#c8452c'; c.lineWidth = 2; c.stroke();
  c.restore();
  c.restore();
  roundRect(c, x, y, w, h, 16);
  c.strokeStyle = 'rgba(255,243,220,0.85)';
  c.lineWidth = 2.6;
  c.stroke();
  c.fillStyle = 'rgba(23,52,72,0.78)';
  roundRect(c, x + 9, y + h - 27, 128, 19, 9);
  c.fill();
  c.fillStyle = 'rgba(255,243,220,0.95)';
  c.font = '700 11.5px Georgia, serif';
  c.textAlign = 'left';
  c.fillText('LANTERN ISLE · M', x + 17, y + h - 14);
  c.restore();
}

// The full parchment map (M): labelled landmarks, the golden route, a
// compass rose and a legend. This is the map the island is navigated by.
export function drawBigMap(c, state, w, h) {
  c.fillStyle = 'rgba(24,34,44,0.55)';
  c.fillRect(0, 0, w, h);
  const pw = Math.min(1020, w - 56), ph = Math.min(648, h - 48);
  const px = (w - pw) / 2, py = (h - ph) / 2;
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 34;
  c.shadowOffsetY = 10;
  roundRect(c, px, py, pw, ph, 20);
  c.fillStyle = PARCHMENT;
  c.fill();
  c.restore();
  roundRect(c, px, py, pw, ph, 20);
  c.strokeStyle = '#b08b57';
  c.lineWidth = 3;
  c.stroke();
  roundRect(c, px + 12, py + 12, pw - 24, ph - 24, 14);
  c.strokeStyle = 'rgba(176,139,87,0.55)';
  c.lineWidth = 1.6;
  c.stroke();

  c.fillStyle = '#5a3d24';
  c.font = '900 34px Georgia, serif';
  c.textAlign = 'center';
  c.fillText('Lantern Isle', w / 2, py + 52);
  c.font = 'italic 15px Georgia, serif';
  c.fillStyle = '#8a6a45';
  c.fillText('— charted by the postie, for the postie —', w / 2, py + 76);

  const scale = Math.min((pw - 150) / 2350, (ph - 190) / 1450);
  const cx = w / 2 - 30, cy = py + ph / 2 + 52;
  // Sea wash, sand, grass.
  islandSilhouette(c, cx, cy, scale * 1.13);
  c.fillStyle = 'rgba(87,182,201,0.35)';
  c.fill();
  islandSilhouette(c, cx, cy, scale * 1.02);
  c.fillStyle = '#f2d492';
  c.fill();
  islandSilhouette(c, cx, cy, scale * 0.94);
  c.fillStyle = '#8fbf6a';
  c.fill();
  // Pinewood blobs and the shrine peak.
  c.fillStyle = 'rgba(47,107,69,0.75)';
  for (const p of PINES) {
    if (Math.hypot(p.x - 1915, p.y - 745) > 430) continue;
    const m = mapXY(cx, cy, scale, p.x, p.y);
    c.beginPath();
    c.moveTo(m.x, m.y - 9); c.lineTo(m.x - 6, m.y + 5); c.lineTo(m.x + 6, m.y + 5);
    c.closePath(); c.fill();
  }
  const peak = mapXY(cx, cy, scale, 1312, 345);
  c.beginPath();
  c.moveTo(peak.x - 34, peak.y + 16);
  c.lineTo(peak.x, peak.y - 30);
  c.lineTo(peak.x + 34, peak.y + 16);
  c.closePath();
  c.fillStyle = '#9aa7b4'; c.fill();
  c.beginPath();
  c.moveTo(peak.x - 12, peak.y - 13);
  c.lineTo(peak.x, peak.y - 30);
  c.lineTo(peak.x + 12, peak.y - 13);
  c.lineTo(peak.x + 4, peak.y - 8);
  c.lineTo(peak.x - 3, peak.y - 12);
  c.closePath();
  c.fillStyle = '#ffffff'; c.fill();
  // River and roads.
  c.strokeStyle = '#4aa8c4';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  RIVER.forEach(([rx, ry], i) => {
    const p = mapXY(cx, cy, scale, rx, ry);
    if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
  });
  c.stroke();
  c.strokeStyle = '#c9a061';
  c.lineWidth = 4.4;
  for (const road of ROADS) {
    c.beginPath();
    road.forEach(([rx, ry], i) => {
      const p = mapXY(cx, cy, scale, rx, ry);
      if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
    });
    c.stroke();
  }
  // The golden quest route.
  if (state.route && state.route.length > 1) {
    c.setLineDash([11, 9]);
    c.lineDashOffset = -state.t * 34;
    for (const [width, colour] of [[8, 'rgba(255,248,230,0.9)'], [4.6, '#d96a1e']]) {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      state.route.forEach((p, i) => {
        const m = mapXY(cx, cy, scale, p.x, p.y);
        if (i === 0) c.moveTo(m.x, m.y); else c.lineTo(m.x, m.y);
      });
      c.stroke();
    }
    c.setLineDash([]);
  }
  // Landmark pins and labels.
  const labelSide = { lighthouse: 1, harbour: 1, plaza: -1, windmill: -1, shrine: 1, bridge: 1, pinewood: 1, farm: 1, cove: -1 };
  for (const l of LANDMARKS) {
    const p = mapXY(cx, cy, scale, l.x, l.y);
    c.beginPath(); c.arc(p.x, p.y, 6, 0, Math.PI * 2);
    c.fillStyle = '#c8452c'; c.fill();
    c.strokeStyle = '#fff8ea'; c.lineWidth = 2.2; c.stroke();
    c.font = '700 15.5px Georgia, serif';
    c.fillStyle = '#4a341f';
    const side = labelSide[l.id] || 1;
    c.textAlign = side > 0 ? 'left' : 'right';
    const lx = p.x + side * 11;
    c.fillText(l.name, lx, p.y + 5);
  }
  if (state.questTarget) {
    const p = mapXY(cx, cy, scale, state.questTarget.x, state.questTarget.y);
    const pulse = 13 + Math.sin(state.t * 4.4) * 3.4;
    c.beginPath(); c.arc(p.x, p.y, pulse, 0, Math.PI * 2);
    c.strokeStyle = '#e07b2a'; c.lineWidth = 3.6; c.stroke();
  }
  const pp = mapXY(cx, cy, scale, state.player.x, state.player.y);
  c.beginPath(); c.arc(pp.x, pp.y, 8.5, 0, Math.PI * 2);
  c.fillStyle = '#ffffff'; c.fill();
  c.strokeStyle = '#c8452c'; c.lineWidth = 3.4; c.stroke();
  c.font = '700 13px Georgia, serif';
  c.fillStyle = '#c8452c';
  c.textAlign = 'left';
  c.fillText('You, the postie', pp.x + 13, pp.y - 14);
  // Compass rose.
  const compX = px + pw - 78, compY = py + 96;
  c.save();
  c.translate(compX, compY);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * Math.PI) / 4);
    c.beginPath();
    c.moveTo(0, i % 2 ? -24 : -38);
    c.lineTo(6, 0); c.lineTo(-6, 0);
    c.closePath();
    c.fillStyle = i % 2 ? '#c9a061' : '#8a5a3b';
    c.fill();
    c.restore();
  }
  c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2);
  c.fillStyle = '#5a3d24'; c.fill();
  c.font = '900 17px Georgia, serif';
  c.fillStyle = '#5a3d24';
  c.textAlign = 'center';
  c.fillText('N', 0, -46);
  c.restore();
  // Legend and close hint.
  c.textAlign = 'left';
  c.font = '600 14.5px Georgia, serif';
  c.fillStyle = '#6a4a2c';
  const ly = py + ph - 58;
  c.strokeStyle = '#e07b2a'; c.lineWidth = 4; c.setLineDash([9, 7]);
  c.beginPath(); c.moveTo(px + 36, ly - 5); c.lineTo(px + 84, ly - 5); c.stroke();
  c.setLineDash([]);
  c.fillText('your delivery route', px + 94, ly);
  c.beginPath(); c.arc(px + 268, ly - 5, 6, 0, Math.PI * 2);
  c.fillStyle = '#c8452c'; c.fill();
  c.fillStyle = '#6a4a2c';
  c.fillText('landmark', px + 282, ly);
  c.textAlign = 'right';
  c.fillText('M / Esc — fold the map', px + pw - 36, ly);
}
