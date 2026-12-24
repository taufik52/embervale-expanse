// Embervale Expanse — keyboard + mouse input state.
export const input = {
  keys: new Set(),
  pressed: new Set(),   // keys that went down since last frame
  mouse: { x: 0, y: 0 },
  clicks: [],           // {x, y} since last frame
};

export function initInput(canvas) {
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
  });
  addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    input.clicks.push({
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    });
  });
}

export const down = (...ks) => ks.some((k) => input.keys.has(k));
export const hit = (...ks) => ks.some((k) => input.pressed.has(k));

// Movement vector from WASD / arrows, normalised.
export function moveVector() {
  let x = 0, y = 0;
  if (down('a', 'arrowleft')) x -= 1;
  if (down('d', 'arrowright')) x += 1;
  if (down('w', 'arrowup')) y -= 1;
  if (down('s', 'arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export function endFrame() {
  input.pressed.clear();
  input.clicks.length = 0;
}
