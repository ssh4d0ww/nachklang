// The heartbeat around the cover on the home screen. A soft band of light
// surrounds the cover. On every beat a wave jumps out of it at a new place and
// sinks back, the little lines around it flare up, and a ring travels outwards
// like a sound in a large room.
import { motionOn } from "./motion.js";

const LIFE = 2400; // ms until a travelling ring has faded
const REACH = 2.25; // how far it gets, in cover radii
const STEPS = 128;
const LINES = 72;
const TAU = Math.PI * 2;

// the same color with another hue
function turn([r, g, b], degrees) {
  const a = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const m = (1 - c) / 3;
  const n = Math.sqrt(1 / 3) * s;
  const mix = (x, y, z) => Math.max(0, Math.min(255, x * (c + m) + y * (m - n) + z * (m + n)));
  return [mix(r, g, b), mix(g, b, r), mix(b, r, g)].map(Math.round);
}

export function createEcho(canvas, img) {
  const g = canvas.getContext("2d");
  const radii = new Float32Array(STEPS);
  let rings = []; // { at, power }
  let waves = []; // { at, angle, size }
  let angle = -0.8;
  let colors = [[217, 217, 221], [160, 160, 170], [190, 190, 200]];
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

  function clear() {
    if (empty) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    img.style.scale = "";
    empty = true;
  }

  // jumps out quickly, sinks back slowly
  const shape = (age) => (age < 90 ? age / 90 : Math.exp(-(age - 90) / 330));

  function outline(R, now, t) {
    for (let i = 0; i < STEPS; i++) {
      const a = (i / STEPS) * TAU;
      let r = 1.15 + swell * 0.035 + 0.012 * (Math.sin(a * 3 + t * 1.3) + Math.sin(a * 2 - t * 0.9));
      for (const w of waves) {
        const d = Math.abs(((a - w.angle + Math.PI) % TAU + TAU) % TAU - Math.PI);
        r += w.size * shape(now - w.at) * Math.exp((-d * d) / 0.11);
      }
      radii[i] = r * R;
    }
    g.beginPath();
    // through the middle of neighbouring points, that makes it round
    const point = (i, k) => Math[k ? "sin" : "cos"]((i / STEPS) * TAU) * radii[(i + STEPS) % STEPS];
    g.moveTo((point(-1, 0) + point(0, 0)) / 2, (point(-1, 1) + point(0, 1)) / 2);
    for (let i = 0; i < STEPS; i++) g.quadraticCurveTo(point(i, 0), point(i, 1), (point(i, 0) + point(i + 1, 0)) / 2, (point(i, 1) + point(i + 1, 1)) / 2);
    g.closePath();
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
    swell += (hit - swell) * Math.min(1, dt / (hit > swell ? 40 : 210));
    if (playing && hit - before > 0.3 && now - emitted > 240) {
      angle += 1.9 + Math.random() * 1.2;
      waves.push({ at: now, angle: angle % TAU, size: 0.15 + Math.random() * 0.1 });
      if (now - (rings.at(-1)?.at || 0) > 420) rings.push({ at: now });
      emitted = now;
    }
    before = hit;
    rings = rings.filter((r) => now - r.at < LIFE);
    waves = waves.filter((w) => now - w.at < 1800);
    if (energy < 0.01 && !rings.length) return clear();

    empty = false;
    const k = canvas.width / size;
    const R = size / 2 / 2.3; // radius of the cover, see #echo in the css
    const t = now / 1000;
    const [a, b, c] = colors;
    g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
    g.clearRect(-size, -size, size * 2, size * 2);
    g.lineCap = "round";
    img.style.scale = String(1 + swell * 0.05 * energy);

    for (const r of rings) {
      const p = (now - r.at) / LIFE;
      g.lineWidth = 2 * (1 - p) + 0.4;
      g.strokeStyle = ink(p < 0.5 ? a : b, (1 - p) ** 1.5 * 0.55);
      g.beginPath();
      g.arc(0, 0, R * (1.2 + (1 - (1 - p) ** 1.6) * (REACH - 1.2)), 0, TAU);
      g.stroke();
    }

    // the little lines
    g.lineWidth = Math.max(1.6, R * 0.03);
    g.strokeStyle = ink(a, 0.72 * energy);
    g.beginPath();
    for (let i = 0; i < LINES; i++) {
      const x = (i / LINES) * TAU;
      const wave = 0.5 + 0.5 * Math.sin(x * 4 + t * 1.6) * Math.cos(x * 3 - t * 1.1);
      const [from, to] = [R * 1.46, R * (1.5 + (0.05 + 0.2 * wave) * (0.35 + 0.9 * swell))];
      const [cx, sx] = [Math.cos(x), Math.sin(x)];
      g.moveTo(cx * from, sx * from);
      g.lineTo(cx * to, sx * to);
    }
    g.stroke();

    // the band: first its glow, then itself
    const sweep = g.createConicGradient(t * 0.45, 0, 0);
    for (const [at, color] of [[0, a], [0.3, c], [0.62, b], [1, a]]) sweep.addColorStop(at, ink(color, 1));
    outline(R, now, t);
    g.strokeStyle = sweep;
    g.lineJoin = "round";
    for (const [w, alpha] of [[0.42, 0.07], [0.24, 0.1], [0.11, 0.16]]) {
      g.globalAlpha = alpha * energy * (0.7 + 0.6 * swell);
      g.lineWidth = R * w;
      g.stroke();
    }
    g.globalAlpha = energy;
    g.fillStyle = sweep;
    g.fill();
    g.globalAlpha = 1;
  }

  // ring: three colors for the band, otherwise made from the two lights
  function setColors(a, b, ring) {
    const [x, y] = [a, b].map((v) => v.map(Math.round));
    colors = ring || [x, y, turn(x, -58)];
  }

  return { frame, setColors };
}
