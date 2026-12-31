// Color themes. "cover" follows the current song, all others are fixed
// gradients. a and b are the two bright colors, ground is the dark base. A theme
// can also bring its own backdrop, writing colors and colors for the echo ring.
import { store } from "./store.js";

const DEFAULT = "ultraviolet";
const KEY = "nk.theme"; // name, or "custom:#rrggbb,#rrggbb"

export const THEMES = {
  // colors after the theme "Ultraviolet" by Vizek, made for the player Overglow
  ultraviolet: {
    label: "Ultraviolet",
    a: "#a988ff",
    b: "#e08cff",
    ground: "#0a051a",
    backdrop: "radial-gradient(75% 65% at 62% 0%, rgb(91 31 255 / 0.26), transparent 72%), radial-gradient(60% 50% at 0% 30%, rgb(91 31 255 / 0.12), transparent 75%), linear-gradient(#180d33, #0a051a)",
    vars: { "--vivid": "169 136 255", "--tint": "40 24 84", "--bottom": "10 5 26", "--text": "#f2edff", "--text-2": "#ab9fd2", "--text-3": "#8579aa" },
    ring: ["#a988ff", "#ff9bd8", "#8ee6ff"],
  },
  cover: { label: "From the cover" },
  midnight: { label: "Midnight drive", a: "#8b7bff", b: "#ff5fa8", ground: "#130f2c" },
  polar: { label: "Polar night", a: "#5ff0c0", b: "#6d8bff", ground: "#081c2a" },
  ember: { label: "Ember", a: "#ff9a4d", b: "#ff4d5e", ground: "#2a0e0c" },
  lagoon: { label: "Lagoon", a: "#45d6ff", b: "#37e6a4", ground: "#06222c" },
  blossom: { label: "Blossom", a: "#ff9ccb", b: "#c59bff", ground: "#2a1230" },
  gold: { label: "Golden hour", a: "#ffd166", b: "#ff7f6a", ground: "#2b170f" },
  forest: { label: "Deep forest", a: "#a6e36b", b: "#3fcf9a", ground: "#0c2016" },
  blackout: { label: "Blackout", a: "#f2f2f4", b: "#8d8d96", ground: "#000000" },
};

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

const VALID = /^custom:(#[0-9a-f]{6}),(#[0-9a-f]{6})$/i;

export function savedTheme() {
  const name = store.get(KEY) || DEFAULT;
  return THEMES[name] || VALID.test(name) ? name : DEFAULT;
}

// version 0.7 arrives in its new color; after that every choice stays
if (store.get("nk.themeFrom") !== "0.7") {
  store.set("nk.themeFrom", "0.7");
  store.remove(KEY);
}

export const saveTheme = (name) => store.set(KEY, name);

export function themeColors(name) {
  const own = VALID.exec(name);
  if (own) {
    const [a, b] = [own[1], own[2]];
    // a very dark mix of both colors as the base
    return { a, b, ground: hex(rgb(a).map((v, i) => (v + rgb(b)[i]) * 0.07)) };
  }
  return THEMES[name];
}

export function gradient({ a, b, ground, backdrop }) {
  if (backdrop) return backdrop;
  if (ground === "#000000") return "linear-gradient(#000, #000)";
  const c = (h, alpha) => `rgb(${rgb(h).join(" ")} / ${alpha})`;
  return `radial-gradient(75% 90% at 12% 0%, ${c(a, 0.75)}, transparent 70%), radial-gradient(70% 85% at 95% 18%, ${c(b, 0.7)}, transparent 68%), radial-gradient(90% 70% at 55% 110%, ${c(a, 0.35)}, transparent 70%), linear-gradient(${ground}, ${ground})`;
}

export function createThemePicker({ root, onPick }) {
  const own = () => VALID.exec(savedTheme()) || [null, "#7c5cff", "#ff7ac6"];

  function paint() {
    const now = savedTheme();
    for (const b of root.querySelectorAll("[data-theme]")) b.setAttribute("aria-pressed", String(b.dataset.theme === now || (b.dataset.theme === "custom" && now.startsWith("custom:"))));
    const [, a, b] = own();
    root.querySelector('[data-theme="custom"] .swatch').style.background = gradient(themeColors(`custom:${a},${b}`));
  }

  const [, a, b] = own();
  root.innerHTML = `<div class="themes">${Object.entries(THEMES)
    .map(([k, t]) => `<button data-theme="${k}"><span class="swatch${k === "cover" ? " swatch-cover" : ""}"${t.a ? ` style="background:${gradient(t)}"` : ""}></span><span>${t.label}</span></button>`)
    .join("")}<button data-theme="custom"><span class="swatch"></span><span>Your own</span></button></div>
    <div class="theme-own"><label>First color <input type="color" id="own-a" value="${a}"></label><label>Second color <input type="color" id="own-b" value="${b}"></label></div>`;

  const pick = (name) => {
    saveTheme(name);
    paint();
    onPick(name);
  };
  const custom = () => `custom:${root.querySelector("#own-a").value},${root.querySelector("#own-b").value}`;
  root.addEventListener("click", (e) => {
    const t = e.target.closest("[data-theme]")?.dataset.theme;
    if (t) pick(t === "custom" ? custom() : t);
  });
  root.addEventListener("input", (e) => e.target.type === "color" && pick(custom()));
  paint();
}
