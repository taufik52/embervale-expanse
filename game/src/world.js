// Embervale Expanse — procedural valley: biomes, water, terrain painting, props.
import { WORLD_W, WORLD_H, PALETTE, LANDMARKS, ROAD_PATHS } from './config.js';

// Deterministic RNG so every visit (and every screenshot) sees the same valley.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise over a coarse grid, bilinear with smoothstep.
const noiseGrid = (() => {
  const rnd = mulberry(1337), g = [];
  for (let i = 0; i < 64 * 64; i++) g.push(rnd());
  return g;
})();
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const s = (t) => t * t * (3 - 2 * t);
  const at = (i, j) => noiseGrid[((j & 63) * 64 + (i & 63))];
  const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * s(xf);
  const bot = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * s(xf);
  return top + (bot - top) * s(yf);
}
const fbm = (x, y) => 0.65 * noise(x, y) + 0.35 * noise(x * 2.7 + 40, y * 2.7 + 9);

export const LAKE = { x: 3320, y: 2080, rx: 600, ry: 420 };
// River: from the lake westward to the map edge, plus a north branch to the snow.
export const RIVER = [
  { x: 2760, y: 2200 }, { x: 2350, y: 2380 }, { x: 1950, y: 2280 }, { x: 1550, y: 2520 },
  { x: 1100, y: 2420 }, { x: 700, y: 2620 }, { x: 300, y: 2520 }, { x: 0, y: 2660 },
];
export const RIVER_NORTH = [
  { x: 3150, y: 1720 }, { x: 2980, y: 1350 }, { x: 3100, y: 980 }, { x: 2920, y: 620 }, { x: 3000, y: 300 },
];

function distToPolyline(x, y, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    if (d < best) best = d;
  }
  return best;
}

const coastX = (y) => 5780 + 330 * Math.sin(y / 680) + 140 * (fbm(y / 900, 3.3) - 0.5) * 2;
const lakeDist = (x, y) => Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);

// One of: water, snow, desert, sand, forest, meadow.
export function biomeAt(x, y) {
  if (x > coastX(y)) return 'water';
  if (lakeDist(x, y) < 1) return 'water';
  if (distToPolyline(x, y, RIVER) < 34 || distToPolyline(x, y, RIVER_NORTH) < 26) return 'water';
  const n = fbm(x / 700, y / 700);
  if (y < 800 + (n - 0.5) * 420) return 'snow';
  if (x > 4080 + (n - 0.5) * 500 && y > 2980 + (fbm(x / 800, 7.7) - 0.5) * 400) return 'desert';
  if (lakeDist(x, y) < 1.16 || x > coastX(y) - 110 ||
      distToPolyline(x, y, RIVER) < 82 || distToPolyline(x, y, RIVER_NORTH) < 66) return 'sand';
  const moist = fbm(x / 620 + 20, y / 620 + 5);
  const nearPinewood = Math.hypot(x - 1150, y - 1650) < 820;
  if (moist > 0.60 || (nearPinewood && moist > 0.46)) return 'forest';
  return 'meadow';
}

export const isWater = (x, y) => biomeAt(x, y) === 'water';

export function distToRoad(x, y) {
  let best = Infinity;
  for (const { pts } of ROAD_PATHS) {
    const d = distToPolyline(x, y, pts);
    if (d < best) best = d;
  }
  return best;
}
export const onRoad = (x, y) => distToRoad(x, y) < 40;

// ---- terrain pre-render (quarter scale; drawn scaled up for the camera) ----
export const TERRAIN_SCALE = 0.25;
export function paintTerrain() {
  const c = document.createElement('canvas');
  c.width = WORLD_W * TERRAIN_SCALE;
  c.height = WORLD_H * TERRAIN_SCALE;
  const g = c.getContext('2d');
  const cell = 16; // world px per painted cell
  for (let y = 0; y < WORLD_H; y += cell) {
    for (let x = 0; x < WORLD_W; x += cell) {
      const b = biomeAt(x + cell / 2, y + cell / 2);
      const n = noise(x / 260, y / 260);
      g.fillStyle =
        b === 'water' ? (n > 0.55 ? PALETTE.water : PALETTE.waterDeep) :
        b === 'snow' ? (n > 0.5 ? PALETTE.snow : PALETTE.snowShade) :
        b === 'desert' ? (n > 0.5 ? PALETTE.desert : PALETTE.desertDark) :
        b === 'sand' ? PALETTE.sand :
        b === 'forest' ? (n > 0.5 ? PALETTE.forest : PALETTE.forestDark) :
        (n > 0.52 ? PALETTE.meadow : PALETTE.meadowDark);
      g.fillRect(x * TERRAIN_SCALE, y * TERRAIN_SCALE, cell * TERRAIN_SCALE + 1, cell * TERRAIN_SCALE + 1);
    }
  }
  // Crop fields south of Emberford.
  const rnd = mulberry(4242);
  for (let i = 0; i < 14; i++) {
    const fx = 1150 + rnd() * 1100, fy = 3350 + rnd() * 650;
    if (biomeAt(fx, fy) !== 'meadow') continue;
    g.fillStyle = ['#c9b458', '#a8bf5a', '#8fae4e', '#d9c46a'][i % 4];
    g.fillRect(fx * TERRAIN_SCALE, fy * TERRAIN_SCALE, (150 + rnd() * 160) * TERRAIN_SCALE, (90 + rnd() * 90) * TERRAIN_SCALE);
  }
  // Town plazas.
  for (const lm of LANDMARKS) {
    const r = lm.kind === 'market' ? 240 : lm.kind === 'village' || lm.kind === 'port' ? 190 : 120;
    g.fillStyle = PALETTE.plaza;
    g.beginPath(); g.arc(lm.x * TERRAIN_SCALE, lm.y * TERRAIN_SCALE, r * TERRAIN_SCALE, 0, 7); g.fill();
  }
  // Roads over everything (bridges where they cross water).
  const strokePath = (pts, width, style, dash) => {
    g.strokeStyle = style; g.lineWidth = width * TERRAIN_SCALE;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash(dash ? dash.map((d) => d * TERRAIN_SCALE) : []);
    g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(p.x * TERRAIN_SCALE, p.y * TERRAIN_SCALE)
                           : g.moveTo(p.x * TERRAIN_SCALE, p.y * TERRAIN_SCALE));
    g.stroke(); g.setLineDash([]);
  };
  for (const { pts } of ROAD_PATHS) strokePath(pts, 52, PALETTE.roadEdge);
  for (const { pts } of ROAD_PATHS) strokePath(pts, 42, PALETTE.road);
  for (const { pts } of ROAD_PATHS) strokePath(pts, 5, '#e8d9ae', [26, 30]);
  return c;
}

// ---- scattered props + pickups (seeded, stable across visits) ----
export function scatter() {
  const rnd = mulberry(20261224);
  const props = [];   // {kind, x, y, r, tone} trees, rocks, houses...
  const pickups = []; // {kind: crystal|shard|fuel|coin, x, y, taken}
  const clearOf = (x, y, d) =>
    LANDMARKS.every((l) => Math.hypot(x - l.x, y - l.y) > d) && distToRoad(x, y) > 58;

  for (let i = 0; i < 3600; i++) {
    const x = 60 + rnd() * (WORLD_W - 120), y = 60 + rnd() * (WORLD_H - 120);
    const b = biomeAt(x, y);
    if (b === 'water' || !clearOf(x, y, 300)) continue;
    const roll = rnd();
    if (b === 'forest' && roll < 0.82) props.push({ kind: 'tree', x, y, r: 30, tone: rnd() });
    else if (b === 'meadow' && roll < 0.15) props.push({ kind: 'tree', x, y, r: 30, tone: rnd() });
    else if (b === 'snow' && roll < 0.55) props.push({ kind: 'pine', x, y, r: 28, tone: rnd() });
    else if (b === 'desert' && roll < 0.34) props.push({ kind: 'cactus', x, y, r: 22, tone: rnd() });
    else if (b === 'sand' && roll < 0.30) props.push({ kind: 'palm', x, y, r: 26, tone: rnd() });
    else if (roll > 0.965) props.push({ kind: 'rock', x, y, r: 30, tone: rnd() });
  }
  // Houses ringing the towns, market stalls, port crates, temple pillars.
  const house = (cx, cy, count, spread) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.5;
      const d = spread * (0.75 + rnd() * 0.55);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
      if (biomeAt(x, y) === 'water' || distToRoad(x, y) < 70) continue;
      props.push({ kind: 'house', x, y, r: 46, tone: rnd(), rot: rnd() * 0.6 - 0.3 });
    }
  };
  house(1650, 3050, 16, 300); house(1150, 1650, 10, 250); house(5300, 2680, 11, 260);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    props.push({ kind: 'stall', x: 1650 + Math.cos(a) * 130, y: 3050 + Math.sin(a) * 105, r: 34, tone: rnd() });
  }
  for (let i = 0; i < 12; i++) {
    props.push({ kind: 'crate', x: 5300 + (rnd() - 0.5) * 420, y: 2680 + (rnd() - 0.5) * 340, r: 24, tone: rnd() });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    props.push({ kind: 'pillar', x: 4900 + Math.cos(a) * 170, y: 3850 + Math.sin(a) * 140, r: 26, tone: rnd() });
  }
  props.sort((a, b) => a.y - b.y);

  const drop = (kind, count, accept) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < 4000) {
      const x = 120 + rnd() * (WORLD_W - 240), y = 120 + rnd() * (WORLD_H - 240);
      if (!accept(x, y, biomeAt(x, y))) continue;
      pickups.push({ kind, x, y, taken: false });
      placed++;
    }
  };
  drop('crystal', 26, (x, y, b) => b !== 'water' && distToRoad(x, y) > 90);
  drop('shard', 12, (x, y, b) => b === 'snow');
  drop('fuel', 16, (x, y, b) => b !== 'water' && distToRoad(x, y) < 260);
  // Coin trails along a few roads.
  for (const idx of [0, 3, 6, 10, 13]) {
    const { pts } = ROAD_PATHS[idx];
    for (let i = 3; i < pts.length - 3; i += 3) {
      pickups.push({ kind: 'coin', x: pts[i].x + 34, y: pts[i].y - 20, taken: false });
    }
  }
  // A welcoming cluster near Windmill Hill.
  pickups.push({ kind: 'crystal', x: 2760, y: 3010, taken: false });
  pickups.push({ kind: 'crystal', x: 3050, y: 3280, taken: false });
  pickups.push({ kind: 'fuel', x: 2830, y: 3300, taken: false });
  return { props, pickups };
}
