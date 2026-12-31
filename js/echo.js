// The echo around the cover on the home screen: two soft lines that breathe
// with the music, and a ring that travels outwards on every beat, like a sound
// in a large room.
import { motionOn } from "./motion.js";

const LIFE = 2600; // ms until a ring has faded
const REACH = 2.1; // how far it gets, in cover radii
const STEPS = 96;
const TAU = Math.PI * 2;

export function createEcho(canvas) {
  const g = canvas.getContext("2d");
  let rings = []; // { at, seed, power }
  let colors = [[217, 217, 221], [160, 160, 170]];
  let size = 0;
  let before = 0; // the previous beat value
  let emitted = 0;
  let swell = 0; // follows the beat, but softly
  let energy = 0; // 0 paused, 1 playing
  let last = 0;
  let empty = true;

  new ResizeObserver(([entry]) => {
    size = entry.contentRect.width;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(size * dpr);
    empty = false;
  }).observe(canvas);

  const ink = (c, alpha) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${alpha})`;

  function line(radius, wobble, phase, seed) {
    g.beginPath();
    for (let i = 0; i <= STEPS; i++) {
      const a = (i / STEPS) * TAU;
      const r = radius + wobble * (Math.sin(a * 3 + phase + seed) * 0.5 + Math.sin(a * 5 - phase * 1.4 + seed * 2) * 0.3 + Math.sin(a * 2 + phase * 0.6) * 0.4);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.stroke();
  }

  function clear() {
    if (empty) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    empty = true;
  }

  // called every frame; hit is the beat from 0 to 1
  function frame(hit, { playing, visible }) {
    if (!visible || !size || !motionOn()) {
      before = hit;
      return clear();
    }
    const now = performance.now();
    const dt = Math.min(60, now - last);
    last = now;
    energy += ((playing ? 1 : 0) - energy) * Math.min(1, dt / 420);
    swell += (hit - swell) * Math.min(1, dt / (hit > swell ? 45 : 240));
    const beat = hit - before > 0.3 && now - emitted > 420;
    before = hit;
    if (playing && (beat || now - emitted > 1700)) {
      rings.push({ at: now, seed: Math.random() * TAU, power: beat ? 1 : 0.6 });
      emitted = now;
    }
    rings = rings.filter((r) => now - r.at < LIFE);
    if (energy < 0.01 && !rings.length) return clear();

    empty = false;
    const k = canvas.width / size;
    const R = size / 2 / 2.3; // radius of the cover, see .echo canvas in the css
    g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
    g.clearRect(-size, -size, size * 2, size * 2);
    const t = now / 1000;

    for (const r of rings) {
      const p = (now - r.at) / LIFE;
      const out = 1 - (1 - p) ** 1.7;
      g.lineWidth = 2.4 * (1 - p) + 0.4;
      g.strokeStyle = ink(p < 0.5 ? colors[0] : colors[1], (1 - p) ** 1.6 * 0.6 * r.power);
      line(R * (1.04 + out * (REACH - 1.04)), R * 0.05 * (1 - p * 0.5), t * 1.1, r.seed);
    }

    const sweep = g.createConicGradient(t * 0.5, 0, 0);
    sweep.addColorStop(0, ink(colors[0], 0.95));
    sweep.addColorStop(0.5, ink(colors[1], 0.95));
    sweep.addColorStop(1, ink(colors[0], 0.95));
    g.strokeStyle = sweep;
    g.globalAlpha = energy;
    g.lineWidth = 3 + swell * 3;
    line(R * (1.07 + swell * 0.035), R * (0.022 + swell * 0.05), t * 1.5, 0);
    g.globalAlpha = energy * 0.45;
    g.lineWidth = 1.4;
    line(R * (1.14 + swell * 0.06), R * (0.035 + swell * 0.07), -t * 1.2, 2);
    g.globalAlpha = 1;
  }

  return { frame, setColors: (a, b) => (colors = [a, b].map((c) => c.map(Math.round))) };
}
