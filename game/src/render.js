// Embervale Expanse — all drawing: world, buildings, people, HUD, maps, title.
import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, MINIMAP, BIGMAP, PALETTE, LANDMARKS,
} from './config.js';
import { TERRAIN_SCALE, biomeAt } from './world.js';
import { currentQuest, questTarget, questRoute } from './quests.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function panel(g, x, y, w, h, r = 12) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = PALETTE.panel;
  g.fill();
  g.strokeStyle = PALETTE.panelEdge;
  g.lineWidth = 1.5;
  g.stroke();
}
function text(g, s, x, y, size = 16, color = PALETTE.cream, align = 'left', bold = false) {
  g.font = `${bold ? '700 ' : ''}${size}px ${FONT}`;
  g.textAlign = align;
  g.fillStyle = 'rgba(10,16,22,0.65)';
  g.fillText(s, x + 1.5, y + 1.5);
  g.fillStyle = color;
  g.fillText(s, x, y);
}
function wrap(g, s, x, y, maxW, size, color, lh = 19) {
  g.font = `${size}px ${FONT}`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (g.measureText(line + w).width > maxW && line) {
      text(g, line.trim(), x, yy, size, color);
      line = ''; yy += lh;
    }
    line += w + ' ';
  }
  if (line.trim()) text(g, line.trim(), x, yy, size, color);
  return yy + lh;
}
function bar(g, x, y, w, h, ratio, fill, label) {
  g.fillStyle = 'rgba(10,16,22,0.7)';
  g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
  g.fillStyle = fill;
  if (ratio > 0.01) {
    g.beginPath(); g.roundRect(x + 1.5, y + 1.5, (w - 3) * Math.min(1, ratio), h - 3, h / 2); g.fill();
  }
  text(g, label, x + w + 10, y + h - 2, 13, PALETTE.cream);
}

// ---------- world ----------
export function drawWorld(g, state) {
  const { cam } = state;
  g.imageSmoothingEnabled = true;
  g.drawImage(
    state.terrain,
    cam.x * TERRAIN_SCALE, cam.y * TERRAIN_SCALE, VIEW_W * TERRAIN_SCALE, VIEW_H * TERRAIN_SCALE,
    0, 0, VIEW_W, VIEW_H,
  );
  const sx = (x) => x - cam.x, sy = (y) => y - cam.y;
  const inView = (x, y, m = 140) => x > cam.x - m && x < cam.x + VIEW_W + m && y > cam.y - m && y < cam.y + VIEW_H + m;

  // Pickups (glowing, bobbing).
  for (const p of state.pickups) {
    if (p.taken || !inView(p.x, p.y, 60)) continue;
    const bob = Math.sin(state.time * 3 + p.x * 0.01) * 4;
    const px = sx(p.x), py = sy(p.y) + bob;
    if (p.kind === 'crystal' || p.kind === 'shard') {
      const col = p.kind === 'crystal' ? '#7df2e0' : '#c9b8ff';
      const glow = g.createRadialGradient(px, py, 2, px, py, 34);
      glow.addColorStop(0, col + 'aa'); glow.addColorStop(1, col + '00');
      g.fillStyle = glow;
      g.beginPath(); g.arc(px, py, 34, 0, 7); g.fill();
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(px, py - 18); g.lineTo(px + 9, py); g.lineTo(px, py + 16); g.lineTo(px - 9, py);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.moveTo(px, py - 18); g.lineTo(px + 4, py - 2); g.lineTo(px - 4, py - 2); g.closePath(); g.fill();
    } else if (p.kind === 'fuel') {
      g.fillStyle = '#c94f3d';
      g.beginPath(); g.roundRect(px - 11, py - 14, 22, 28, 4); g.fill();
      g.fillStyle = '#8f3527'; g.fillRect(px - 11, py - 14, 22, 7);
      text(g, 'F', px, py + 8, 15, '#fff', 'center', true);
    } else { // coin
      g.fillStyle = PALETTE.gold;
      g.beginPath(); g.arc(px, py, 9, 0, 7); g.fill();
      g.strokeStyle = '#c79a2e'; g.lineWidth = 2; g.stroke();
      text(g, 'c', px, py + 5, 12, '#8a6414', 'center', true);
    }
  }

  // Y-sorted drawables: props, landmark buildings, NPCs, vehicle, player.
  const drawables = [];
  for (const p of state.props) if (inView(p.x, p.y, 180)) drawables.push({ y: p.y, fn: () => drawProp(g, p, sx(p.x), sy(p.y)) });
  for (const lm of LANDMARKS) if (inView(lm.x, lm.y, 420)) drawables.push({ y: lm.y + 40, fn: () => drawLandmark(g, state, lm, sx(lm.x), sy(lm.y)) });
  for (const n of state.npcs) if (inView(n.x, n.y, 80)) drawables.push({ y: n.y, fn: () => drawPerson(g, n, sx(n.x), sy(n.y), state) });
  if (!state.riding && inView(state.vehicle.x, state.vehicle.y, 80)) {
    drawables.push({ y: state.vehicle.y, fn: () => drawScooter(g, sx(state.vehicle.x), sy(state.vehicle.y), state.vehicle.angle, false) });
  }
  drawables.push({
    y: state.player.y + 1,
    fn: () => {
      if (state.riding) drawScooter(g, sx(state.player.x), sy(state.player.y), state.player.angle, true, state);
      else drawPerson(g, state.player, sx(state.player.x), sy(state.player.y), state, true);
    },
  });
  drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn());

  // Landmark name plates.
  for (const lm of LANDMARKS) {
    if (!inView(lm.x, lm.y, 200)) continue;
    const px = sx(lm.x), py = sy(lm.y) - 118;
    g.font = `700 17px ${FONT}`;
    const w = g.measureText(lm.name).width + 26;
    panel(g, px - w / 2, py - 20, w, 30, 15);
    text(g, lm.name, px, py + 2, 17, PALETTE.gold, 'center', true);
  }

  // Quest target beacon + waypoint flag.
  const t = questTarget(state);
  if (t && !state.title) {
    const px = sx(t.x), py = sy(t.y);
    const pulse = 26 + Math.sin(state.time * 4) * 7;
    g.strokeStyle = PALETTE.gold; g.lineWidth = 3;
    g.beginPath(); g.arc(px, py, pulse, 0, 7); g.stroke();
    g.fillStyle = PALETTE.gold;
    const bob = Math.sin(state.time * 4) * 6;
    g.beginPath();
    g.moveTo(px, py - 64 + bob); g.lineTo(px + 13, py - 88 + bob); g.lineTo(px - 13, py - 88 + bob);
    g.closePath(); g.fill();
  }
  if (state.waypoint) {
    const px = sx(state.waypoint.x), py = sy(state.waypoint.y);
    g.strokeStyle = '#ff8a5c'; g.lineWidth = 3;
    g.beginPath();
    g.moveTo(px - 12, py - 12); g.lineTo(px + 12, py + 12);
    g.moveTo(px + 12, py - 12); g.lineTo(px - 12, py + 12);
    g.stroke();
  }

  // Day-cycle tint.
  const sun = Math.sin(((state.dayT - 0.25) / 0.5) * Math.PI);
  const dark = Math.max(0, Math.min(0.46, 0.34 - sun * 0.42));
  if (dark > 0.01) { g.fillStyle = `rgba(16,24,64,${dark})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
  const warm = Math.max(0, 0.16 - Math.abs(sun) * 0.16);
  if (warm > 0.01 && sun > -0.25) { g.fillStyle = `rgba(255,150,70,${warm})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
}

function shadow(g, x, y, rx, ry) {
  g.fillStyle = 'rgba(20,30,20,0.28)';
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
}

function drawProp(g, p, x, y) {
  const t = p.tone;
  if (p.kind === 'tree') {
    shadow(g, x + 6, y + 16, 34, 12);
    g.fillStyle = '#7a5230'; g.fillRect(x - 5, y - 6, 10, 26);
    const greens = ['#3f7d3a', '#4c8f42', '#35703f'];
    g.fillStyle = greens[Math.floor(t * 3) % 3];
    g.beginPath(); g.arc(x, y - 34, 34, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.13)';
    g.beginPath(); g.arc(x - 11, y - 46, 17, 0, 7); g.fill();
  } else if (p.kind === 'pine') {
    shadow(g, x + 5, y + 14, 28, 10);
    g.fillStyle = '#6b4630'; g.fillRect(x - 4, y - 4, 8, 20);
    g.fillStyle = '#2f6152';
    for (let i = 0; i < 3; i++) {
      const w = 30 - i * 7, yy = y - 12 - i * 22;
      g.beginPath(); g.moveTo(x - w, yy); g.lineTo(x + w, yy); g.lineTo(x, yy - 34); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.moveTo(x - 8, y - 82); g.lineTo(x + 8, y - 82); g.lineTo(x, y - 98); g.closePath(); g.fill();
  } else if (p.kind === 'cactus') {
    shadow(g, x + 4, y + 12, 20, 8);
    g.fillStyle = '#4e9464';
    g.beginPath(); g.roundRect(x - 8, y - 52, 16, 62, 8); g.fill();
    g.beginPath(); g.roundRect(x - 24, y - 38, 10, 26, 5); g.fill();
    g.beginPath(); g.roundRect(x + 14, y - 46, 10, 30, 5); g.fill();
    g.fillStyle = '#e88bb0'; g.beginPath(); g.arc(x, y - 56, 5, 0, 7); g.fill();
  } else if (p.kind === 'palm') {
    shadow(g, x + 8, y + 14, 30, 10);
    g.strokeStyle = '#8a6a42'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y + 12); g.quadraticCurveTo(x + 8, y - 26, x + 20, y - 52); g.stroke();
    g.strokeStyle = '#4c9a52'; g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t;
      g.beginPath();
      g.moveTo(x + 20, y - 52);
      g.quadraticCurveTo(x + 20 + Math.cos(a) * 30, y - 66 + Math.sin(a) * 10,
        x + 20 + Math.cos(a) * 46, y - 44 + Math.sin(a) * 18);
      g.stroke();
    }
  } else if (p.kind === 'rock') {
    shadow(g, x + 4, y + 12, 30, 11);
    g.fillStyle = t > 0.5 ? '#9aa3a8' : '#868f96';
    g.beginPath();
    g.moveTo(x - 30, y + 14); g.lineTo(x - 16, y - 20); g.lineTo(x + 8, y - 30);
    g.lineTo(x + 30, y - 6); g.lineTo(x + 24, y + 14);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath(); g.moveTo(x - 16, y - 20); g.lineTo(x + 8, y - 30); g.lineTo(x + 12, y - 8); g.lineTo(x - 6, y - 4); g.closePath(); g.fill();
  } else if (p.kind === 'house') {
    shadow(g, x + 8, y + 34, 58, 16);
    g.save(); g.translate(x, y); g.rotate(p.rot || 0);
    g.fillStyle = ['#f2e3c2', '#ecd9b8', '#f6ecd4'][Math.floor(t * 3) % 3];
    g.fillRect(-46, -30, 92, 62);
    g.fillStyle = ['#b5543c', '#a04a52', '#c06a3a', '#7a6a9a'][Math.floor(t * 4) % 4];
    g.beginPath(); g.moveTo(-56, -28); g.lineTo(0, -72); g.lineTo(56, -28); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.15)';
    g.beginPath(); g.moveTo(0, -72); g.lineTo(56, -28); g.lineTo(0, -28); g.closePath(); g.fill();
    g.fillStyle = '#6b4630'; g.fillRect(-11, -2, 22, 34);
    g.fillStyle = '#ffe9a8';
    g.fillRect(-36, -16, 16, 16); g.fillRect(20, -16, 16, 16);
    g.strokeStyle = '#8a6a42'; g.lineWidth = 2;
    g.strokeRect(-36, -16, 16, 16); g.strokeRect(20, -16, 16, 16);
    g.restore();
  } else if (p.kind === 'stall') {
    shadow(g, x + 4, y + 24, 42, 12);
    g.fillStyle = '#8a6a42'; g.fillRect(x - 34, y - 6, 68, 30);
    const cols = ['#c95d4e', '#4e7fc9', '#59a86b', '#b98a2f'];
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? '#fff6e0' : cols[Math.floor(t * 4) % 4];
      g.fillRect(x - 40 + i * 13.4, y - 34, 13.4, 26);
    }
    g.fillStyle = '#e8b64c';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x - 24 + i * 12, y + 2, 5.5, 0, 7); g.fill(); }
  } else if (p.kind === 'crate') {
    shadow(g, x + 3, y + 16, 26, 9);
    g.fillStyle = '#a87f4e'; g.fillRect(x - 20, y - 20, 40, 38);
    g.strokeStyle = '#7d5c34'; g.lineWidth = 3;
    g.strokeRect(x - 20, y - 20, 40, 38);
    g.beginPath(); g.moveTo(x - 20, y - 20); g.lineTo(x + 20, y + 18);
    g.moveTo(x + 20, y - 20); g.lineTo(x - 20, y + 18); g.stroke();
  } else if (p.kind === 'pillar') {
    shadow(g, x + 4, y + 26, 24, 9);
    g.fillStyle = '#e3d3a8'; g.fillRect(x - 13, y - 78, 26, 104);
    g.fillStyle = '#cbb27f'; g.fillRect(x - 18, y - 90, 36, 14); g.fillRect(x - 18, y + 18, 36, 12);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 4, y - 78, 9, 104);
  }
}

function drawLandmark(g, state, lm, x, y) {
  shadow(g, x + 10, y + 46, 90, 22);
  if (lm.kind === 'market') {
    g.fillStyle = '#f2e3c2'; g.fillRect(x - 95, y - 60, 190, 105);
    g.fillStyle = '#b5543c';
    g.beginPath(); g.moveTo(x - 112, y - 56); g.lineTo(x, y - 128); g.lineTo(x + 112, y - 56); g.closePath(); g.fill();
    g.fillStyle = '#8a6a42'; g.fillRect(x - 24, y - 16, 48, 61);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#fff6e0' : '#c95d4e';
      g.fillRect(x - 88 + i * 22, y - 52, 22, 20);
    }
    g.fillStyle = '#ffe9a8'; g.fillRect(x - 78, y - 18, 26, 26); g.fillRect(x + 52, y - 18, 26, 26);
    // Fountain in front.
    g.fillStyle = '#9fc6d8'; g.beginPath(); g.ellipse(x, y + 92, 52, 20, 0, 0, 7); g.fill();
    g.strokeStyle = '#cfe9f4'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y + 92); g.quadraticCurveTo(x - 16, y + 52, x - 30, y + 84);
    g.moveTo(x, y + 92); g.quadraticCurveTo(x + 16, y + 52, x + 30, y + 84); g.stroke();
  } else if (lm.kind === 'village') {
    g.fillStyle = '#e8d8b4'; g.fillRect(x - 80, y - 46, 160, 88);
    g.fillStyle = '#7a5230';
    g.beginPath(); g.moveTo(x - 96, y - 42); g.lineTo(x, y - 112); g.lineTo(x + 96, y - 42); g.closePath(); g.fill();
    g.fillStyle = '#5d3d22'; g.fillRect(x - 18, y - 6, 36, 48);
    g.fillStyle = '#ffe9a8';
    [-58, -30, 30, 58].forEach((dx) => g.fillRect(x + dx - 9, y - 24, 18, 18));
    g.fillStyle = '#9a9a9a'; g.fillRect(x + 48, y - 96, 16, 34);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    const puff = (state.time * 14) % 40;
    g.beginPath(); g.arc(x + 56 + puff * 0.4, y - 104 - puff, 8 + puff * 0.35, 0, 7); g.fill();
  } else if (lm.kind === 'windmill') {
    g.fillStyle = '#e8dcc0';
    g.beginPath(); g.moveTo(x - 42, y + 48); g.lineTo(x - 26, y - 96); g.lineTo(x + 26, y - 96); g.lineTo(x + 42, y + 48); g.closePath(); g.fill();
    g.fillStyle = '#a04a52';
    g.beginPath(); g.moveTo(x - 34, y - 92); g.lineTo(x, y - 132); g.lineTo(x + 34, y - 92); g.closePath(); g.fill();
    g.fillStyle = '#6b4630'; g.fillRect(x - 13, y + 6, 26, 42);
    g.fillStyle = '#ffe9a8'; g.fillRect(x - 10, y - 62, 20, 20);
    const a = state.time * 0.55;
    g.save(); g.translate(x, y - 104); g.rotate(a);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.fillStyle = '#f6ecd4';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(14, -16); g.lineTo(14, -92); g.lineTo(0, -92); g.closePath(); g.fill();
      g.strokeStyle = '#b39a64'; g.lineWidth = 2; g.stroke();
    }
    g.restore();
    g.fillStyle = '#6b4630'; g.beginPath(); g.arc(x, y - 104, 8, 0, 7); g.fill();
  } else if (lm.kind === 'temple') {
    const steps = [[210, 44], [164, 40], [118, 38], [74, 36]];
    let yy = y + 48;
    steps.forEach(([w, h], i) => {
      g.fillStyle = ['#e3d3a8', '#dcc491', '#e9d9ae', '#f0e0b4'][i];
      g.fillRect(x - w / 2, yy - h, w, h);
      g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x, yy - h, w / 2, h);
      yy -= h;
    });
    g.fillStyle = '#cbb27f'; g.fillRect(x - 30, yy - 44, 60, 44);
    g.fillStyle = '#4a3826'; g.fillRect(x - 12, yy - 34, 24, 34);
    const glow = g.createRadialGradient(x, yy - 74, 4, x, yy - 74, 58);
    glow.addColorStop(0, 'rgba(255,214,110,0.95)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, yy - 74, 58, 0, 7); g.fill();
    g.fillStyle = '#ffd66e'; g.beginPath(); g.arc(x, yy - 74, 24, 0, 7); g.fill();
    g.strokeStyle = '#e8a83c'; g.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + state.time * 0.2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 30, yy - 74 + Math.sin(a) * 30);
      g.lineTo(x + Math.cos(a) * 42, yy - 74 + Math.sin(a) * 42);
      g.stroke();
    }
  } else if (lm.kind === 'port') {
    g.fillStyle = '#dcc7a0'; g.fillRect(x - 88, y - 52, 176, 96);
    g.fillStyle = '#3f7d8c';
    g.beginPath(); g.moveTo(x - 104, y - 48); g.lineTo(x, y - 118); g.lineTo(x + 104, y - 48); g.closePath(); g.fill();
    g.fillStyle = '#6b4630'; g.fillRect(x - 34, y - 12, 68, 56);
    g.strokeStyle = '#54371f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x - 34, y - 12); g.lineTo(x + 34, y + 44);
    g.moveTo(x + 34, y - 12); g.lineTo(x - 34, y + 44); g.stroke();
    // Dock + boats to the east.
    g.fillStyle = '#a87f4e'; g.fillRect(x + 96, y + 6, 150, 22);
    for (let i = 0; i < 3; i++) {
      const bx = x + 150 + i * 64, by = y + 64 + (i % 2) * 46 + Math.sin(state.time * 1.6 + i) * 3;
      g.fillStyle = ['#c95d4e', '#4e7fc9', '#59a86b'][i];
      g.beginPath(); g.moveTo(bx - 30, by); g.lineTo(bx + 30, by); g.lineTo(bx + 18, by + 16); g.lineTo(bx - 18, by + 16); g.closePath(); g.fill();
      g.strokeStyle = '#6b4630'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 44); g.stroke();
      g.fillStyle = '#fff6e0';
      g.beginPath(); g.moveTo(bx, by - 44); g.lineTo(bx, by - 4); g.lineTo(bx + 24, by - 4); g.closePath(); g.fill();
    }
  } else if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      const w = 62 - i * 7, yy = y + 48 - i * 42;
      g.fillStyle = i % 2 ? '#c94f3d' : '#f6f0e2';
      g.fillRect(x - w / 2, yy - 42, w, 42);
    }
    g.fillStyle = '#33414e'; g.fillRect(x - 24, y - 196, 48, 34);
    g.fillStyle = '#ffe9a8'; g.fillRect(x - 15, y - 190, 30, 22);
    g.fillStyle = '#22303a';
    g.beginPath(); g.moveTo(x - 30, y - 196); g.lineTo(x, y - 228); g.lineTo(x + 30, y - 196); g.closePath(); g.fill();
    g.fillStyle = '#4a3826'; g.fillRect(x - 11, y + 8, 22, 40);
    const beamA = state.time * 0.5;
    const grad = g.createLinearGradient(x, y - 179, x + Math.cos(beamA) * 340, y - 179 + Math.sin(beamA) * 340);
    grad.addColorStop(0, 'rgba(255,233,168,0.4)'); grad.addColorStop(1, 'rgba(255,233,168,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, y - 179);
    g.lineTo(x + Math.cos(beamA - 0.09) * 340, y - 179 + Math.sin(beamA - 0.09) * 340);
    g.lineTo(x + Math.cos(beamA + 0.09) * 340, y - 179 + Math.sin(beamA + 0.09) * 340);
    g.closePath(); g.fill();
  } else if (lm.kind === 'observatory') {
    g.fillStyle = '#cfd8de'; g.fillRect(x - 52, y - 88, 104, 134);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(x + 10, y - 88, 42, 134);
    g.fillStyle = '#8fa8b8';
    g.beginPath(); g.arc(x, y - 88, 58, Math.PI, 0); g.fill();
    g.fillStyle = '#33414e'; g.fillRect(x - 7, y - 152, 14, 66);
    g.save(); g.translate(x + 6, y - 128); g.rotate(-0.6);
    g.fillStyle = '#b98a2f'; g.fillRect(0, -9, 86, 18);
    g.fillStyle = '#8a6414'; g.fillRect(74, -12, 14, 24);
    g.restore();
    g.fillStyle = '#4a3826'; g.fillRect(x - 13, y + 4, 26, 42);
    g.fillStyle = '#bfe3f4';
    [-34, 22].forEach((dx) => { g.beginPath(); g.arc(x + dx, y - 40, 11, 0, 7); g.fill(); });
  }
}

function drawPerson(g, p, x, y, state, isPlayer = false) {
  const bob = p.moving ? Math.abs(Math.sin(state.time * 11 + (p.phase || 0))) * 4 : 0;
  shadow(g, x, y + 20, 17, 7);
  const cloak = isPlayer ? '#2f8f83' : p.color;
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(x - 15, y + 20 - bob * 0.3);
  g.quadraticCurveTo(x - 16, y - 16 - bob, x, y - 20 - bob);
  g.quadraticCurveTo(x + 16, y - 16 - bob, x + 15, y + 20 - bob * 0.3);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath(); g.ellipse(x, y + 16 - bob * 0.3, 15, 5, 0, 0, Math.PI); g.fill();
  // Head + hood.
  g.fillStyle = '#f0c8a0';
  g.beginPath(); g.arc(x, y - 28 - bob, 11, 0, 7); g.fill();
  g.fillStyle = cloak;
  g.beginPath(); g.arc(x, y - 31 - bob, 12.5, Math.PI * 0.95, Math.PI * 2.05); g.fill();
  g.fillRect(x - 12.5, y - 33 - bob, 25, 5);
  if (isPlayer) {
    g.fillStyle = '#ffd66e';
    g.beginPath(); g.arc(x, y - 44 - bob, 3.5, 0, 7); g.fill();
    // Satchel.
    g.fillStyle = '#b98a2f'; g.fillRect(x + 10, y - 6 - bob, 13, 15);
  } else if (p.name && Math.hypot(p.x - state.player.x, p.y - state.player.y) < 300) {
    text(g, p.name, x, y - 50 - bob, 14, '#fff', 'center', true);
  }
}

function drawScooter(g, x, y, angle, ridden, state) {
  shadow(g, x, y + 16, 34, 11);
  g.save(); g.translate(x, y); g.rotate(angle);
  g.fillStyle = '#22303a';
  g.beginPath(); g.ellipse(26, 0, 11, 7, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(-26, 0, 11, 7, 0, 0, 7); g.fill();
  g.fillStyle = '#c94f3d';
  g.beginPath(); g.roundRect(-30, -10, 58, 20, 10); g.fill();
  g.fillStyle = '#e0684f';
  g.beginPath(); g.roundRect(8, -11, 26, 22, 10); g.fill();
  g.fillStyle = '#33414e'; g.fillRect(-24, -8, 30, 16);
  g.strokeStyle = '#22303a'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(28, 0); g.lineTo(36, -16); g.moveTo(28, 0); g.lineTo(36, 16); g.stroke();
  g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(38, 0, 6, 0, 7); g.fill();
  if (ridden && state) {
    const bob = Math.sin(state.time * 18) * 1.2;
    g.fillStyle = '#2f8f83';
    g.beginPath(); g.ellipse(-4, bob, 17, 14, 0, 0, 7); g.fill();
    g.fillStyle = '#f0c8a0'; g.beginPath(); g.arc(4, bob, 10.5, 0, 7); g.fill();
    g.fillStyle = '#c94f3d';
    g.beginPath(); g.arc(4, bob, 11.5, Math.PI * 0.5, Math.PI * 1.5); g.fill();
  }
  g.restore();
}

// ---------- HUD ----------
const BIOME_NAMES = {
  meadow: 'Ember Meadows', forest: 'Whisperwood Forest', desert: 'Sunscar Desert',
  snow: 'Starfall Snowfields', sand: 'Shoreline', water: 'Open Water',
};

export function drawHud(g, state) {
  // Top-left: coins + bars.
  panel(g, 16, 16, 268, 104);
  g.fillStyle = PALETTE.gold; g.beginPath(); g.arc(42, 44, 13, 0, 7); g.fill();
  g.strokeStyle = '#c79a2e'; g.lineWidth = 2.5; g.stroke();
  text(g, 'c', 42, 50, 16, '#8a6414', 'center', true);
  text(g, `${state.coins} coins`, 66, 51, 22, PALETTE.gold, 'left', true);
  bar(g, 34, 68, 150, 14, state.fuel / 100, '#e0684f', `fuel ${Math.round(state.fuel)}`);
  bar(g, 34, 90, 150, 14, state.stamina / 100, '#59c98a', state.riding ? 'riding' : 'stamina');

  // Quest panel.
  const q = currentQuest(state.quests);
  panel(g, 16, 132, 320, q ? 132 : 84);
  text(g, 'QUEST', 34, 158, 13, '#9fd8cb', 'left', true);
  if (q) {
    text(g, q.title, 34, 182, 20, PALETTE.cream, 'left', true);
    const endY = wrap(g, q.text, 34, 206, 288, 14.5, '#d8e4ea', 19);
    let prog = '';
    if (q.type === 'collect') prog = `Progress: ${state.quests.collected} / ${q.count}`;
    else prog = state.quests.phase === 'pickup' ? 'Step: pick up the parcel' : 'Step: deliver it';
    text(g, `${prog}    Reward: ${q.reward} coins`, 34, Math.max(endY + 2, 250), 14, PALETTE.gold, 'left', true);
  } else {
    wrap(g, 'All quests complete. The valley is yours — explore freely!', 34, 184, 288, 15, '#d8e4ea');
  }

  // Bottom-left controls.
  panel(g, 16, VIEW_H - 52, 560, 38, 10);
  text(g, 'WASD move · Shift sprint · E scooter · M map · F refuel · click minimap = waypoint',
    32, VIEW_H - 28, 15, '#d8e4ea');

  // Bottom-right: place, clock, objective distance.
  const biome = BIOME_NAMES[biomeAt(state.player.x, state.player.y)] || '';
  const hours = Math.floor(state.dayT * 24), mins = Math.floor((state.dayT * 24 - hours) * 60);
  const clock = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const t = questTarget(state);
  const dist = t ? Math.round(Math.hypot(t.x - state.player.x, t.y - state.player.y) / 10) : 0;
  panel(g, VIEW_W - 316, VIEW_H - 96, 300, 80, 10);
  text(g, biome, VIEW_W - 296, VIEW_H - 66, 17, PALETTE.cream, 'left', true);
  text(g, `Time ${clock}`, VIEW_W - 36, VIEW_H - 66, 15, '#d8e4ea', 'right');
  if (t) text(g, `Objective: ${t.label} · ${dist} m`, VIEW_W - 296, VIEW_H - 40, 15, PALETTE.gold, 'left', true);

  // Banner + toast.
  if (state.quests.bannerT > 0) {
    g.font = `700 24px ${FONT}`;
    const w = g.measureText(state.quests.banner).width + 56;
    panel(g, (VIEW_W - w) / 2, 26, w, 52, 16);
    text(g, state.quests.banner, VIEW_W / 2, 60, 24, PALETTE.gold, 'center', true);
  }
  if (state.toastT > 0 && state.toast) {
    g.font = `600 17px ${FONT}`;
    const w = g.measureText(state.toast).width + 44;
    panel(g, (VIEW_W - w) / 2, VIEW_H - 116, w, 42, 12);
    text(g, state.toast, VIEW_W / 2, VIEW_H - 89, 17, PALETTE.cream, 'center');
  }
  // Context hint (mount / refuel).
  if (state.hint) {
    g.font = `700 17px ${FONT}`;
    const w = g.measureText(state.hint).width + 40;
    panel(g, (VIEW_W - w) / 2, VIEW_H - 168, w, 40, 12);
    text(g, state.hint, VIEW_W / 2, VIEW_H - 142, 17, '#9fd8cb', 'center', true);
  }
}

// ---------- maps ----------
function drawMapInto(g, state, rect, labels) {
  const mx = (x) => rect.x + (x / WORLD_W) * rect.w;
  const my = (y) => rect.y + (y / WORLD_H) * rect.h;
  g.save();
  g.beginPath(); g.roundRect(rect.x, rect.y, rect.w, rect.h, 12); g.clip();
  g.drawImage(state.terrain, rect.x, rect.y, rect.w, rect.h);
  // Route along the road network.
  const route = questRoute(state);
  if (route.length > 1) {
    g.strokeStyle = '#ffd66e'; g.lineWidth = labels ? 4 : 3;
    g.setLineDash([9, 7]); g.lineCap = 'round';
    g.beginPath();
    route.forEach((p, i) => i ? g.lineTo(mx(p.x), my(p.y)) : g.moveTo(mx(p.x), my(p.y)));
    g.stroke(); g.setLineDash([]);
  }
  if (state.waypoint) {
    g.strokeStyle = '#ff8a5c'; g.lineWidth = 3;
    const wx = mx(state.waypoint.x), wy = my(state.waypoint.y);
    g.beginPath();
    g.moveTo(wx - 8, wy - 8); g.lineTo(wx + 8, wy + 8);
    g.moveTo(wx + 8, wy - 8); g.lineTo(wx - 8, wy + 8);
    g.stroke();
  }
  for (const lm of LANDMARKS) {
    g.fillStyle = '#fff6e0';
    g.beginPath(); g.arc(mx(lm.x), my(lm.y), labels ? 6 : 4, 0, 7); g.fill();
    g.strokeStyle = '#22303a'; g.lineWidth = 2; g.stroke();
    if (labels) {
      const flip = lm.x > WORLD_W - 1150;
      text(g, lm.name, mx(lm.x) + (flip ? -12 : 12), my(lm.y) + 5, 16, '#fff', flip ? 'right' : 'left', true);
    }
  }
  const t = questTarget(state);
  if (t) {
    g.fillStyle = PALETTE.gold;
    g.beginPath(); g.arc(mx(t.x), my(t.y), labels ? 9 : 6.5, 0, 7); g.fill();
    g.strokeStyle = '#8a6414'; g.lineWidth = 2.5; g.stroke();
  }
  // Player arrow.
  g.save();
  g.translate(mx(state.player.x), my(state.player.y));
  g.rotate(state.player.angle);
  g.fillStyle = '#2f8f83';
  g.beginPath(); g.moveTo(11, 0); g.lineTo(-8, -7); g.lineTo(-8, 7); g.closePath(); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  g.restore();
  g.restore();
  g.strokeStyle = PALETTE.panelEdge; g.lineWidth = 2;
  g.beginPath(); g.roundRect(rect.x, rect.y, rect.w, rect.h, 12); g.stroke();
}

export function drawMinimap(g, state) {
  panel(g, MINIMAP.x - 8, MINIMAP.y - 8, MINIMAP.w + 16, MINIMAP.h + 40);
  drawMapInto(g, state, MINIMAP, false);
  text(g, 'EMBERVALE', MINIMAP.x + 2, MINIMAP.y + MINIMAP.h + 24, 14, PALETTE.gold, 'left', true);
  text(g, 'gold dot = objective', MINIMAP.x + MINIMAP.w - 2, MINIMAP.y + MINIMAP.h + 24, 12.5, '#d8e4ea', 'right');
}

export function drawBigMap(g, state) {
  g.fillStyle = 'rgba(10,16,26,0.72)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, BIGMAP.x - 18, BIGMAP.y - 52, BIGMAP.w + 36, BIGMAP.h + 104, 16);
  text(g, 'EMBERVALE EXPANSE — valley map', VIEW_W / 2, BIGMAP.y - 18, 26, PALETTE.gold, 'center', true);
  drawMapInto(g, state, BIGMAP, true);
  const legend = [
    ['#79b657', 'Meadows'], ['#4c8a44', 'Forest'], ['#e6c87e', 'Desert'],
    ['#eef3f6', 'Snow'], ['#3f8fc2', 'Water'], ['#ffd66e', 'Quest route'],
  ];
  legend.forEach(([col, label], i) => {
    const lx = BIGMAP.x + 10 + i * 158;
    g.fillStyle = col;
    g.beginPath(); g.roundRect(lx, BIGMAP.y + BIGMAP.h + 16, 22, 16, 4); g.fill();
    text(g, label, lx + 30, BIGMAP.y + BIGMAP.h + 30, 15, PALETTE.cream);
  });
  text(g, 'Click the map to set a waypoint · M or Esc to close',
    VIEW_W / 2, BIGMAP.y + BIGMAP.h + 44, 14, '#9fd8cb', 'center');
}

// ---------- title ----------
export function drawTitle(g, state) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(18,30,52,0.62)');
  grad.addColorStop(0.55, 'rgba(18,30,52,0.30)');
  grad.addColorStop(1, 'rgba(18,30,52,0.66)');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  text(g, 'EMBERVALE', VIEW_W / 2, 168, 92, PALETTE.gold, 'center', true);
  text(g, 'E X P A N S E', VIEW_W / 2, 226, 44, PALETTE.cream, 'center', true);
  text(g, 'An open-world courier adventure across meadow, forest, desert and snow',
    VIEW_W / 2, 272, 20, '#d8e4ea', 'center');

  panel(g, VIEW_W / 2 - 330, 316, 660, 196, 16);
  const lines = [
    ['WASD / arrows', 'walk the valley'],
    ['Shift', 'sprint (stamina)'],
    ['E', 'ride the scooter (fuel)'],
    ['M', 'big map · click minimap for a waypoint'],
    ['F', 'refuel at Emberford Market or Port Azure'],
  ];
  lines.forEach(([k, v], i) => {
    text(g, k, VIEW_W / 2 - 290, 356 + i * 34, 18, PALETTE.gold, 'left', true);
    text(g, v, VIEW_W / 2 - 40, 356 + i * 34, 18, PALETTE.cream, 'left');
  });

  g.globalAlpha = 0.72 + Math.sin(state.time * 3.2) * 0.28;
  text(g, 'Press ENTER to begin', VIEW_W / 2, 592, 30, '#9fd8cb', 'center', true);
  g.globalAlpha = 1;
  text(g, 'Deliver parcels · gather crystals · ride the roads between seven landmarks',
    VIEW_W / 2, 648, 17, '#d8e4ea', 'center');
}
