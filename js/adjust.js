// Everything about the looks that can be adjusted: switches, sliders, colors and
// the shape of the cover. Other modules only read `adjust`.
import { store } from "./store.js";

const KEY = "nk.adjust";

const DEFAULTS = {
  beat: true, // the heartbeat
  cover: true, // the cover moves with it
  glow: true, // light around the cover
  change: false, // another look for every song
  behind: true, // the blurred cover behind the cinema
  music: 100, // how strong everything follows the heartbeat
  speed: 100,
  bright: 100,
  size: 100,
  strong: 100, // colors
  shift: 0, // colors wander by themselves
  shade: 100, // dark behind the words
  colors: "song", // "song", the number of a pair or "own"
  own: [265, 300], // two hues
  shape: "look",
  letters: "look",
};

export const adjust = { ...DEFAULTS, ...read() };

function read() {
  try {
    const saved = JSON.parse(store.get(KEY)) || {};
    return Object.fromEntries(Object.entries(saved).filter(([k, v]) => k in DEFAULTS && typeof v === typeof DEFAULTS[k]));
  } catch {
    return {};
  }
}

const SWITCHES = [
  ["beat", "Heartbeat"],
  ["cover", "Cover moves"],
  ["glow", "Cover glows"],
  ["behind", "Cover behind the cinema"],
  ["change", "New look for every song"],
];
const SLIDERS = [
  ["music", "Moves with the music", 0, 200],
  ["speed", "Speed", 0, 300],
  ["bright", "Brightness", 30, 180],
  ["size", "Pattern size", 50, 250],
  ["strong", "Color strength", 0, 160],
  ["shift", "Color changes", 0, 100],
  ["shade", "Shade behind the words", 0, 200],
];
const CHOICES = [
  ["shape", "Shape of the cover", [["look", "By style"], ["square", "Square"], ["soft", "Soft"], ["round", "Round"], ["record", "Record"]]],
  ["letters", "Letters", [["look", "By style"], ["clear", "Clear"], ["serif", "Serif"], ["italic", "Italic"], ["narrow", "Narrow"]]],
];
// pairs of hues
const PAIRS = [[225, 290], [335, 25], [172, 212], [8, 42], [45, 15], [135, 168], [275, 325], [195, 320]];

// h in degrees, s and l from 0 to 1
function fromHue(h, s = 0.94, l = 0.68) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

function hueOf([r, g, b]) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return 0;
  return Math.round(60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
}

// The two colors to paint with, given the ones of the song or the theme; null if
// those stay.
export function chosenColors() {
  const pair = adjust.colors === "own" ? adjust.own : PAIRS[Number(adjust.colors)];
  return adjust.colors === "song" || !pair ? null : pair.map((h) => fromHue(h));
}

const css = (c) => `rgb(${c.map(Math.round).join(" ")})`;

// song: () => the two colors of the song or the theme; changed(key) is called after every change
export function setupAdjust({ box, song, changed }) {
  const root = document.documentElement;
  const el = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };
  const parts = []; // functions that paint one control
  let timer = null;

  function apply() {
    root.dataset.shape = adjust.shape;
    root.dataset.letters = adjust.letters;
    root.classList.toggle("no-glow", !adjust.glow);
    root.style.setProperty("--shade", String(adjust.shade / 100));
  }

  function set(key, value) {
    adjust[key] = value;
    apply();
    for (const p of parts) p();
    changed(key);
    clearTimeout(timer);
    timer = setTimeout(save, 250);
  }

  function save() {
    store.set(KEY, JSON.stringify(Object.fromEntries(Object.entries(adjust).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(DEFAULTS[k])))));
  }

  const toggles = el('<div class="adj-toggles"></div>');
  for (const [key, label] of SWITCHES) {
    const b = el(`<button role="switch"><span class="switch"></span>${label}</button>`);
    b.addEventListener("click", () => set(key, !adjust[key]));
    parts.push(() => b.setAttribute("aria-checked", String(adjust[key])));
    toggles.append(b);
  }
  box.append(toggles);

  for (const [key, label, min, max] of SLIDERS) {
    const row = el(`<label class="adj-row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="1"><output></output></label>`);
    const input = row.querySelector("input");
    input.addEventListener("input", () => {
      // the normal value is a little magnetic
      const v = Number(input.value);
      set(key, Math.abs(v - DEFAULTS[key]) < (max - min) * 0.018 ? DEFAULTS[key] : v);
    });
    input.addEventListener("dblclick", () => set(key, DEFAULTS[key]));
    parts.push(() => {
      input.value = adjust[key];
      input.style.setProperty("--pct", `${((adjust[key] - min) / (max - min)) * 100}%`);
      row.querySelector("output").textContent = `${adjust[key]}%`;
    });
    box.append(row);
  }

  const colors = el('<div class="adj-row adj-colors" role="group" aria-label="Colors"><span>Colors</span><div></div></div>');
  const dots = colors.lastElementChild;
  const dot = (value, label, inner = "") => {
    const b = el(`<button class="adj-dot" aria-label="${label}">${inner}</button>`);
    b.addEventListener("click", () => set("colors", value));
    parts.push(() => {
      b.setAttribute("aria-pressed", String(adjust.colors === value));
      const pair = value === "song" ? song() : PAIRS[Number(value)].map((h) => fromHue(h));
      b.style.background = `linear-gradient(140deg, ${css(pair[0])}, ${css(pair[1])})`;
    });
    dots.append(b);
  };
  dot("song", "From the song or the theme", '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 17.5V6.2a1 1 0 0 1 .8-1l7-1.5a1 1 0 0 1 1.2 1v10.3a2.6 2.6 0 1 1-1.8-2.5V8l-5.400 1.200v8.300a2.600 2.600 0 1 1-1.800-2.500z"/></svg>');
  PAIRS.forEach((_, i) => dot(String(i), `Color pair ${i + 1}`));
  box.append(colors);

  ["First color", "Second color"].forEach((label, i) => {
    const row = el(`<label class="adj-row adj-hue"><span>${label}</span><input type="range" min="0" max="359" step="1"><output></output></label>`);
    const input = row.querySelector("input");
    const hues = () => (chosenColors() || song()).map(hueOf);
    input.addEventListener("input", () => {
      const own = adjust.colors === "own" ? [...adjust.own] : hues();
      own[i] = Number(input.value);
      adjust.own = own;
      set("colors", "own");
    });
    parts.push(() => {
      const pair = chosenColors() || song();
      input.value = adjust.colors === "own" ? adjust.own[i] : hueOf(pair[i]);
      row.querySelector("output").style.background = css(pair[i]);
    });
    box.append(row);
  });

  for (const [key, label, values] of CHOICES) {
    const row = el(`<div class="adj-choice" role="group" aria-label="${label}"><span>${label}</span><div>${values.map(([v, name]) => `<button class="pill" data-value="${v}">${name}</button>`).join("")}</div></div>`);
    row.addEventListener("click", (e) => {
      const b = e.target.closest("[data-value]");
      if (b) set(key, b.dataset.value);
    });
    parts.push(() => {
      for (const b of row.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.value === adjust[key]));
    });
    box.append(row);
  }

  const reset = el('<button class="adj-reset">Back to normal</button>');
  reset.addEventListener("click", () => {
    Object.assign(adjust, DEFAULTS, { own: [...DEFAULTS.own] });
    set("colors", "song");
    save();
  });
  box.append(reset);

  const paint = () => parts.forEach((p) => p());
  apply();
  return { paint };
}
