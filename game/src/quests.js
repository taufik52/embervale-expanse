// Embervale Expanse — chained quest state machine.
import { QUESTS, landmarkById, nearestNode, roadRoute, nodePos } from './config.js';

export function newQuestState() {
  return { index: 0, phase: 'pickup', collected: 0, done: false, banner: '', bannerT: 0 };
}

export function currentQuest(qs) {
  return qs.done ? null : QUESTS[qs.index];
}

// Where the player should head right now (world coords + label), or null.
export function questTarget(state) {
  const q = currentQuest(state.quests);
  if (!q) return null;
  if (q.type === 'deliver') {
    const lm = landmarkById(state.quests.phase === 'pickup' ? q.from : q.to);
    return { x: lm.x, y: lm.y, label: lm.name, node: lm.id };
  }
  // Collect: point at the nearest remaining item of the right kind.
  let best = null, bd = Infinity;
  for (const p of state.pickups) {
    if (p.kind !== q.item || p.taken) continue;
    const d = (p.x - state.player.x) ** 2 + (p.y - state.player.y) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  if (!best) return null;
  return {
    x: best.x, y: best.y,
    label: q.item === 'crystal' ? 'Glowing crystal' : 'Star shard',
    node: nearestNode(best.x, best.y),
  };
}

// Road-network route (list of world points) from the player to the target.
export function questRoute(state) {
  const t = questTarget(state);
  if (!t) return [];
  const fromNode = nearestNode(state.player.x, state.player.y);
  const nodes = roadRoute(fromNode, t.node);
  const pts = [{ x: state.player.x, y: state.player.y }];
  for (const id of nodes) pts.push(nodePos(id));
  pts.push({ x: t.x, y: t.y });
  return pts;
}

function advance(state, sfx) {
  const q = currentQuest(state.quests);
  state.coins += q.reward;
  state.quests.banner = `Quest complete: ${q.title}  +${q.reward} coins`;
  state.quests.bannerT = 4.5;
  sfx.quest();
  state.quests.index += 1;
  state.quests.collected = 0;
  if (state.quests.index >= QUESTS.length) {
    state.quests.done = true;
    state.quests.banner = 'The valley thanks you, courier of Embervale! Free roam unlocked.';
    state.quests.bannerT = 7;
  } else {
    state.quests.phase = QUESTS[state.quests.index].type === 'deliver' ? 'pickup' : 'collect';
  }
}

// Called every frame; handles pickup/delivery proximity. Returns a toast or ''.
export function updateQuests(state, sfx) {
  const q = currentQuest(state.quests);
  if (!q || q.type !== 'deliver') return '';
  const near = (lm) => Math.hypot(state.player.x - lm.x, state.player.y - lm.y) < 150;
  if (state.quests.phase === 'pickup' && near(landmarkById(q.from))) {
    state.quests.phase = 'deliver';
    sfx.pickup();
    return `Picked up: ${q.title}. Head to ${landmarkById(q.to).name}.`;
  }
  if (state.quests.phase === 'deliver' && near(landmarkById(q.to))) {
    advance(state, sfx);
    return '';
  }
  return '';
}

// Called when a crystal/shard pickup is collected.
export function onCollect(state, kind, sfx) {
  const q = currentQuest(state.quests);
  if (!q || q.type !== 'collect' || q.item !== kind) return;
  state.quests.collected += 1;
  if (state.quests.collected >= q.count) advance(state, sfx);
}
