// Embervale Expanse — tiny WebAudio synth. Starts only after a user gesture.
let ctx = null;
let engineOsc = null;
let engineGain = null;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  pickup() { tone(880, 0.12, 'sine', 0.10); tone(1318, 0.16, 'sine', 0.08, 0.07); },
  coin() { tone(1568, 0.09, 'square', 0.045); tone(2093, 0.14, 'square', 0.04, 0.06); },
  quest() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, i * 0.11)); },
  mount() { tone(196, 0.18, 'sawtooth', 0.06); tone(294, 0.2, 'sawtooth', 0.05, 0.1); },
  waypoint() { tone(1175, 0.1, 'sine', 0.07); },
};

// Scooter hum: pitch follows speed while riding.
export function setEngine(on, speedRatio = 0) {
  if (!ctx) return;
  if (on && !engineOsc) {
    engineOsc = ctx.createOscillator();
    engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineGain.gain.value = 0.0;
    engineOsc.connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  }
  if (engineOsc) {
    engineOsc.frequency.value = 55 + speedRatio * 95;
    engineGain.gain.value = on ? 0.028 + speedRatio * 0.03 : 0;
    if (!on) {
      const osc = engineOsc;
      engineOsc = null; engineGain = null;
      setTimeout(() => osc.stop(), 120);
    }
  }
}
