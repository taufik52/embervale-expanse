// Embervale Expanse — static world data: size, palette, landmarks, roads, quests.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 6400;
export const WORLD_H = 4800;

// Minimap geometry on screen (shared by render + input hit-testing).
export const MINIMAP = { x: VIEW_W - 276, y: 16, w: 260, h: 195 };
// Big-map overlay geometry.
export const BIGMAP = { x: 140, y: 60, w: 1000, h: 600 };

export const PALETTE = {
  meadow: '#79b657', meadowDark: '#67a34a', forest: '#4c8a44', forestDark: '#3d7440',
  desert: '#e6c87e', desertDark: '#dbb968', snow: '#eef3f6', snowShade: '#dbe7ee',
  sand: '#eed9a4', water: '#3f8fc2', waterDeep: '#2f76a8', river: '#4a9cc9',
  road: '#cbb27f', roadEdge: '#b39a64', plaza: '#d8c49a',
  ink: '#22303a', panel: 'rgba(24,34,44,0.82)', panelEdge: 'rgba(255,214,140,0.55)',
  gold: '#ffd66e', cream: '#fff6e0',
};

// Named places. kind drives the building drawn and the label colour.
export const LANDMARKS = [
  { id: 'emberford', name: 'Emberford Market', kind: 'market', x: 1650, y: 3050 },
  { id: 'pinewood', name: 'Pinewood Village', kind: 'village', x: 1150, y: 1650 },
  { id: 'observatory', name: 'Star Observatory', kind: 'observatory', x: 2600, y: 540 },
  { id: 'windmill', name: 'Windmill Hill', kind: 'windmill', x: 2900, y: 3150 },
  { id: 'temple', name: 'Sun Temple', kind: 'temple', x: 4900, y: 3850 },
  { id: 'port', name: 'Port Azure', kind: 'port', x: 5300, y: 2680 },
  { id: 'lighthouse', name: 'Beacon Lighthouse', kind: 'lighthouse', x: 5720, y: 1280 },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Road graph: landmark ids plus plain junctions (j*). Edges are drivable roads;
// the minimap route is a shortest path over this graph.
export const JUNCTIONS = {
  j1: { x: 2050, y: 2380 }, j2: { x: 3620, y: 2920 }, j3: { x: 4450, y: 3250 },
  j4: { x: 1950, y: 1180 }, j5: { x: 4250, y: 1920 }, j6: { x: 5120, y: 2020 },
  j7: { x: 3550, y: 1080 },
};
export const ROAD_EDGES = [
  ['emberford', 'windmill'], ['windmill', 'j2'], ['j2', 'j3'], ['j3', 'temple'],
  ['j3', 'port'], ['port', 'j6'], ['j6', 'lighthouse'], ['j6', 'j5'],
  ['j5', 'j7'], ['j7', 'observatory'], ['observatory', 'j4'], ['j4', 'pinewood'],
  ['pinewood', 'j1'], ['j1', 'emberford'], ['j1', 'j2'], ['j2', 'j5'],
];

export function nodePos(id) {
  const lm = landmarkById(id);
  return lm ? { x: lm.x, y: lm.y } : JUNCTIONS[id];
}

// A road segment as a gently bent polyline (deterministic bend per edge).
export function roadPath(a, b) {
  const p = nodePos(a), q = nodePos(b);
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
  const dx = q.x - p.x, dy = q.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(150, len * 0.12) * ((a.charCodeAt(0) + b.charCodeAt(0)) % 2 ? 1 : -1);
  const cx = mx + (-dy / len) * bend, cy = my + (dx / len) * bend;
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    pts.push({ x: u * u * p.x + 2 * u * t * cx + t * t * q.x, y: u * u * p.y + 2 * u * t * cy + t * t * q.y });
  }
  return pts;
}
export const ROAD_PATHS = ROAD_EDGES.map(([a, b]) => ({ a, b, pts: roadPath(a, b) }));

// Shortest road route between two graph nodes (Dijkstra over ROAD_EDGES).
export function roadRoute(fromId, toId) {
  const dist = { [fromId]: 0 }, prev = {}, done = new Set();
  const adj = {};
  for (const [a, b] of ROAD_EDGES) {
    const w = Math.hypot(nodePos(a).x - nodePos(b).x, nodePos(a).y - nodePos(b).y);
    (adj[a] ||= []).push([b, w]); (adj[b] ||= []).push([a, w]);
  }
  for (;;) {
    let cur = null, best = Infinity;
    for (const id in dist) if (!done.has(id) && dist[id] < best) { best = dist[id]; cur = id; }
    if (cur === null || cur === toId) break;
    done.add(cur);
    for (const [n, w] of adj[cur] || []) {
      if (dist[cur] + w < (dist[n] ?? Infinity)) { dist[n] = dist[cur] + w; prev[n] = cur; }
    }
  }
  if (!(toId in dist)) return [fromId];
  const route = [toId];
  while (route[0] !== fromId) route.unshift(prev[route[0]]);
  return route;
}

export function nearestNode(x, y) {
  let best = null, bd = Infinity;
  for (const id of [...LANDMARKS.map((l) => l.id), ...Object.keys(JUNCTIONS)]) {
    const p = nodePos(id), d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

// Chained quest line. deliver: pick up at `from`, drop at `to`.
// collect: gather `count` of `item` ('crystal' anywhere, 'shard' in the snow).
export const QUESTS = [
  { type: 'deliver', title: 'Parcel for Pinewood', from: 'emberford', to: 'pinewood', reward: 60,
    text: 'Pick up the parcel at Emberford Market and deliver it to Pinewood Village.' },
  { type: 'collect', title: 'Crystal Harvest', item: 'crystal', count: 5, reward: 90,
    text: 'Gather 5 glowing crystals scattered across the valley.' },
  { type: 'deliver', title: 'Letters to the Lighthouse', from: 'pinewood', to: 'lighthouse', reward: 140,
    text: 'Carry the mail sack from Pinewood Village to Beacon Lighthouse.' },
  { type: 'collect', title: 'Star Shards', item: 'shard', count: 6, reward: 160,
    text: 'Collect 6 star shards from the snowfields near the Star Observatory.' },
  { type: 'deliver', title: 'Offering of the Sun', from: 'observatory', to: 'temple', reward: 200,
    text: 'Take the brass offering from the Star Observatory to the Sun Temple.' },
  { type: 'deliver', title: 'Harbor Manifest', from: 'temple', to: 'port', reward: 150,
    text: 'Bring the harbor manifest from the Sun Temple down to Port Azure.' },
  { type: 'deliver', title: 'Homecoming', from: 'port', to: 'emberford', reward: 120,
    text: 'Sailors\' gifts for the market: return from Port Azure to Emberford.' },
];

export const NPC_NAMES = ['Mira', 'Tomas', 'Wren', 'Basil', 'Ilsa', 'Corin', 'Petra', 'Hob',
  'Sana', 'Rurik', 'Lena', 'Otto', 'Faye', 'Milo', 'Greta', 'Ash'];
export const NPC_COLORS = ['#c95d4e', '#4e7fc9', '#59a86b', '#b98a2f', '#8a5fc0', '#3fa3a0',
  '#d07ba0', '#7a8a99'];
