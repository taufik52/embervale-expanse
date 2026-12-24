// Embervale Expanse — game state, update loop, interactions.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, MINIMAP, BIGMAP, LANDMARKS, NPC_NAMES, NPC_COLORS } from './config.js';
import { paintTerrain, scatter, biomeAt, onRoad, mulberry } from './world.js';
import { input, initInput, moveVector, down, hit, endFrame } from './input.js';
import { initAudio, sfx, setEngine } from './audio.js';
import { newQuestState, updateQuests, onCollect } from './quests.js';
import { drawWorld, drawHud, drawMinimap, drawBigMap, drawTitle } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
initInput(canvas);

const { props, pickups } = scatter();
const rnd = mulberry(777);

// Spatial hash of solid props for cheap collision.
const CELL = 220;
const solidGrid = new Map();
for (const p of props) {
  if (!['house', 'tree', 'pine', 'rock', 'pillar', 'stall', 'crate', 'cactus'].includes(p.kind)) continue;
  const key = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
  if (!solidGrid.has(key)) solidGrid.set(key, []);
  solidGrid.get(key).push(p);
}

const state = {
  terrain: paintTerrain(),
  props, pickups,
  player: { x: 1650, y: 3180, angle: -Math.PI / 2, moving: false, color: '#2f8f83', phase: 0 },
  vehicle: { x: 1745, y: 3195, angle: 0 },
  riding: false,
  coins: 40, fuel: 85, stamina: 100,
  cam: { x: 0, y: 0 },
  time: 0, dayT: 0.34, // morning
  title: true, bigMap: false, waypoint: null,
  quests: newQuestState(),
  toast: '', toastT: 0, hint: '',
  npcs: [],
  shotMode: false,
};

// Townsfolk wandering around their home landmark.
LANDMARKS.forEach((lm, li) => {
  const count = lm.kind === 'market' ? 5 : lm.kind === 'village' || lm.kind === 'port' ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const idx = state.npcs.length;
    state.npcs.push({
      name: NPC_NAMES[idx % NPC_NAMES.length],
      color: NPC_COLORS[idx % NPC_COLORS.length],
      home: lm, x: lm.x + (rnd() - 0.5) * 340, y: lm.y + (rnd() - 0.5) * 260,
      tx: lm.x, ty: lm.y, wait: rnd() * 3, moving: false, phase: rnd() * 6,
      angle: 0, seed: li * 10 + i,
    });
  }
});

function toast(msg) { state.toast = msg; state.toastT = 4; }

function collide(x, y, radius) {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let i = cx - 1; i <= cx + 1; i++) {
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (const p of solidGrid.get(`${i},${j}`) || []) {
        const rr = p.r * 0.72 + radius;
        const dx = x - p.x, dy = y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && d2 > 0.01) {
          const d = Math.sqrt(d2);
          x = p.x + (dx / d) * rr;
          y = p.y + (dy / d) * rr;
        }
      }
    }
  }
  return { x, y };
}

function tryMove(ent, dx, dy, radius) {
  const nx = Math.max(40, Math.min(WORLD_W - 40, ent.x + dx));
  const ny = Math.max(40, Math.min(WORLD_H - 40, ent.y + dy));
  // Water blocks unless a road (bridge) crosses it.
  const blocked = (x, y) => biomeAt(x, y) === 'water' && !onRoad(x, y);
  let px = ent.x, py = ent.y;
  if (!blocked(nx, py)) px = nx;
  if (!blocked(px, ny)) py = ny;
  const c = collide(px, py, radius);
  ent.x = c.x; ent.y = c.y;
}

function updatePlayer(dt) {
  const v = moveVector();
  const p = state.player;
  p.moving = v.x !== 0 || v.y !== 0;
  if (p.moving) p.angle = Math.atan2(v.y, v.x);

  if (state.riding) {
    const road = onRoad(p.x, p.y);
    let speed = road ? 540 : 330;
    if (state.fuel <= 0) speed = 130;
    if (p.moving && state.fuel > 0) state.fuel = Math.max(0, state.fuel - dt * 1.15);
    tryMove(p, v.x * speed * dt, v.y * speed * dt, 24);
    state.vehicle.x = p.x; state.vehicle.y = p.y; state.vehicle.angle = p.angle;
    setEngine(p.moving, p.moving ? speed / 540 : 0);
    state.stamina = Math.min(100, state.stamina + dt * 14);
  } else {
    setEngine(false);
    const sprint = down('shift') && state.stamina > 1 && p.moving;
    const speed = sprint ? 335 : 205;
    if (sprint) state.stamina = Math.max(0, state.stamina - dt * 26);
    else state.stamina = Math.min(100, state.stamina + dt * 17);
    tryMove(p, v.x * speed * dt, v.y * speed * dt, 16);
  }

  // Mount / dismount.
  const nearVehicle = Math.hypot(p.x - state.vehicle.x, p.y - state.vehicle.y) < 86;
  state.hint = '';
  if (!state.riding && nearVehicle) state.hint = 'Press E to ride the scooter';
  if (state.riding) state.hint = 'Press E to hop off';
  if (hit('e') && (state.riding || nearVehicle)) {
    state.riding = !state.riding;
    if (!state.riding) { state.vehicle.x = p.x + 30; state.vehicle.y = p.y + 18; }
    sfx.mount();
  }

  // Refuel at market / port.
  const fuelStop = LANDMARKS.find((l) => (l.id === 'emberford' || l.id === 'port') &&
    Math.hypot(p.x - l.x, p.y - l.y) < 230);
  if (fuelStop && state.fuel < 99) {
    state.hint = `Press F to refuel at ${fuelStop.name} (free for couriers)`;
    if (hit('f')) { state.fuel = 100; sfx.pickup(); toast('Tank full. Happy riding!'); }
  }
  if (state.fuel <= 0 && state.riding) state.hint = 'Out of fuel! Find a red fuel can or a refuel stop.';
}

function updatePickups() {
  const p = state.player;
  for (const pk of state.pickups) {
    if (pk.taken) continue;
    if (Math.hypot(pk.x - p.x, pk.y - p.y) > 44) continue;
    pk.taken = true;
    if (pk.kind === 'coin') { state.coins += 5; sfx.coin(); }
    else if (pk.kind === 'fuel') { state.fuel = Math.min(100, state.fuel + 35); sfx.pickup(); toast('+35 fuel'); }
    else {
      sfx.pickup();
      toast(pk.kind === 'crystal' ? 'Glowing crystal collected' : 'Star shard collected');
      onCollect(state, pk.kind, sfx);
    }
  }
}

function updateNpcs(dt) {
  for (const n of state.npcs) {
    const dx = n.tx - n.x, dy = n.ty - n.y;
    const d = Math.hypot(dx, dy);
    if (d < 14) {
      n.moving = false;
      n.wait -= dt;
      if (n.wait <= 0) {
        n.tx = n.home.x + (rnd() - 0.5) * 460;
        n.ty = n.home.y + (rnd() - 0.5) * 340;
        if (biomeAt(n.tx, n.ty) === 'water') { n.tx = n.home.x; n.ty = n.home.y; }
        n.wait = 1 + rnd() * 4;
      }
    } else {
      n.moving = true;
      n.angle = Math.atan2(dy, dx);
      n.x += (dx / d) * 62 * dt;
      n.y += (dy / d) * 62 * dt;
    }
  }
}

function handleClicks() {
  for (const c of input.clicks) {
    initAudio();
    const inRect = (r) => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h;
    if (state.bigMap && inRect(BIGMAP)) {
      state.waypoint = {
        x: ((c.x - BIGMAP.x) / BIGMAP.w) * WORLD_W,
        y: ((c.y - BIGMAP.y) / BIGMAP.h) * WORLD_H,
      };
      sfx.waypoint(); toast('Waypoint set');
    } else if (!state.bigMap && inRect(MINIMAP)) {
      state.waypoint = {
        x: ((c.x - MINIMAP.x) / MINIMAP.w) * WORLD_W,
        y: ((c.y - MINIMAP.y) / MINIMAP.h) * WORLD_H,
      };
      sfx.waypoint(); toast('Waypoint set');
    } else if (!state.title && !state.bigMap) {
      // Click-to-interact: greet the nearest NPC / inspect a landmark.
      const wx = c.x + state.cam.x, wy = c.y + state.cam.y;
      const npc = state.npcs.find((n) => Math.hypot(n.x - wx, n.y - wy) < 60);
      const lm = LANDMARKS.find((l) => Math.hypot(l.x - wx, l.y - wy) < 170);
      if (npc) toast(`${npc.name}: "Fine roads today, courier!"`);
      else if (lm) toast(`${lm.name} — ${lm.kind === 'market' || lm.kind === 'port' ? 'refuel here with F' : 'a landmark of Embervale'}`);
      else {
        state.waypoint = { x: wx, y: wy };
        sfx.waypoint();
      }
    }
  }
  if (state.waypoint && Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) < 60) {
    state.waypoint = null;
    toast('Waypoint reached');
  }
}

function update(dt) {
  state.time += dt;
  if (!state.shotMode) state.dayT = (state.dayT + dt / 360) % 1; // 6-minute day
  if (state.toastT > 0) state.toastT -= dt;
  if (state.quests.bannerT > 0) state.quests.bannerT -= dt;

  if (state.title) {
    if (hit('enter', ' ')) { state.title = false; initAudio(); toast('Welcome to Embervale! Follow the gold route.'); }
    // Slow scenic pan behind the title (unless a shot froze the scene).
    if (!state.shotMode) {
      const cx = 1650 + Math.sin(state.time * 0.05) * 420;
      const cy = 3000 + Math.cos(state.time * 0.04) * 240;
      state.cam.x = cx - VIEW_W / 2; state.cam.y = cy - VIEW_H / 2;
    }
    updateNpcs(dt);
    handleClicks();
    return;
  }

  if (hit('m')) state.bigMap = !state.bigMap;
  if (hit('escape')) state.bigMap = false;
  if (!state.bigMap) {
    updatePlayer(dt);
    updatePickups();
    const msg = updateQuests(state, sfx);
    if (msg) toast(msg);
  }
  updateNpcs(dt);
  handleClicks();

  state.cam.x = Math.max(0, Math.min(WORLD_W - VIEW_W, state.player.x - VIEW_W / 2));
  state.cam.y = Math.max(0, Math.min(WORLD_H - VIEW_H, state.player.y - VIEW_H / 2));
}

function frame(now) {
  const dt = Math.min(0.05, (now - frame.last) / 1000 || 0.016);
  frame.last = now;
  update(dt);
  drawWorld(g, state);
  if (state.title) {
    drawTitle(g, state);
  } else {
    drawHud(g, state);
    drawMinimap(g, state);
    if (state.bigMap) drawBigMap(g, state);
  }
  endFrame();
  requestAnimationFrame(frame);
}
frame.last = performance.now();

// Screenshot scenes (?shot=1..4) place the real game in a rich tableau.
applyShot(state);
state.cam.x = Math.max(0, Math.min(WORLD_W - VIEW_W, state.player.x - VIEW_W / 2));
state.cam.y = Math.max(0, Math.min(WORLD_H - VIEW_H, state.player.y - VIEW_H / 2));
if (state.title && state.shotMode) {
  state.cam.x = 1650 - VIEW_W / 2;
  state.cam.y = 2980 - VIEW_H / 2;
}
requestAnimationFrame(frame);
