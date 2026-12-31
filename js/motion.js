// Everything that moves: the on/off setting, covers that fly between views,
// the flip when the track changes and titles that come into focus.
import { store } from "./store.js";

const KEY = "nk.motion"; // "on" | "off", empty = follow the system
const system = window.matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;

export const motionOn = () => root.dataset.motion !== "off";
export const motionChosen = () => !!store.get(KEY);

export function applyMotion() {
  const choice = store.get(KEY);
  root.dataset.motion = choice || (system.matches ? "off" : "on");
}

export function setMotion(on) {
  store.set(KEY, on ? "on" : "off");
  applyMotion();
}

system.addEventListener("change", applyMotion);

// ------------------------------------------------------------------
// Flying covers: a copy of the cover travels from its old place to the new
// one while the views cross-fade below. Only transform and opacity change, so
// the graphics card does all the work.
// `from` and `to()` are the same cover before and after `update()`.
// ------------------------------------------------------------------

const FLIGHT = "linear(0, 0.21 6%, 0.52 14%, 0.8 25%, 0.95 36%, 1.012 48%, 1.018 56%, 1.004 74%, 1)";

let flight = null; // { copy, target }
let done = Promise.resolve();

function land(f) {
  f.copy.remove();
  if (f.target) f.target.style.visibility = "";
  if (flight === f) flight = null;
}

export function fly(from, update, to) {
  const a = motionOn() && from?.getBoundingClientRect();
  if (flight) land(flight);
  if (!a?.width) return update();
  const radius = parseFloat(getComputedStyle(from).borderTopLeftRadius) || parseFloat(getComputedStyle(from.parentElement).borderTopLeftRadius) || 0;
  const round = (el, w) => {
    const r = getComputedStyle(el).borderTopLeftRadius;
    return r.endsWith("%") ? (parseFloat(r) / 100) * w : parseFloat(r) || radius;
  };
  const ra = round(from, a.width);
  const copy = from.cloneNode(true);
  copy.removeAttribute("id");
  update();

  const target = to();
  const b = target?.getBoundingClientRect();
  copy.className = `${from.classList.contains("liked-thumb") ? "liked-thumb " : ""}fx-cover`;
  const f = (flight = { copy, target: b?.width ? target : null });
  // as large as the larger one: blowing up a small picture (and its shadow)
  // is slow, shrinking a large one is not
  const end = b?.width > a.width ? b : a;
  copy.style.cssText = `left:${end.left}px;top:${end.top}px;width:${end.width}px;height:${end.height}px;${from.style.backgroundImage ? `background-image:${from.style.backgroundImage}` : ""}`;
  document.body.append(copy);
  if (!f.target) {
    done = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).finished.catch(() => {}).then(() => land(f));
    return;
  }
  target.style.visibility = "hidden";
  const at = (r, radius) => {
    const k = r.width / end.width;
    return { transform: `translate(${r.left - end.left}px, ${r.top - end.top}px) scale(${k})`, borderRadius: `${radius / k}px` };
  };
  done = copy
    .animate(
      [at(a, ra), at(b, round(target, b.width))],
      { duration: 520, easing: FLIGHT, fill: "forwards" }
    )
    .finished.catch(() => {})
    .then(() => land(f));
}

// resolves when no cover is in the air
export const landed = () => done;

// ------------------------------------------------------------------
// Card flip: the picture is swapped when the card is edge-on, so the CSS
// animation "card-flip" has to be at 90 degrees after half of FLIP_MS.
// ------------------------------------------------------------------

export const FLIP_MS = 420;

export function flipTo(img, url) {
  clearTimeout(img.flipTimer);
  const visible = img.checkVisibility?.({ visibilityProperty: true }) ?? true;
  if (!motionOn() || !visible || !img.getAttribute("src")) {
    img.classList.remove("is-flipping");
    img.src = url;
    return;
  }
  img.classList.remove("is-flipping");
  void img.offsetWidth; // restart the animation if it is still running
  img.classList.add("is-flipping");
  img.flipTimer = setTimeout(() => {
    img.src = url;
    img.flipTimer = setTimeout(() => img.classList.remove("is-flipping"), FLIP_MS / 2 + 40);
  }, FLIP_MS / 2);
}

// ------------------------------------------------------------------
// Titles: letters come into focus one after another
// ------------------------------------------------------------------

// scripts with connected letters (e.g. Arabic) would fall apart
const SPLITTABLE = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}\p{P}\p{S}\p{Z}]+$/u;

export function setTitle(el, text) {
  if (el.dataset.text === text) return;
  const first = el.dataset.text === undefined;
  el.dataset.text = text;
  clearTimeout(el.titleTimer);
  el.textContent = text;
  if (first || !motionOn() || text.length > 60 || !SPLITTABLE.test(text)) return;
  let i = 0;
  const words = text.split(" ").map((word) => {
    const w = document.createElement("span");
    w.className = "word";
    for (const ch of word) {
      const s = document.createElement("span");
      s.className = "letter";
      s.style.animationDelay = `${i++ * 14}ms`;
      s.textContent = ch;
      w.append(s);
    }
    return w;
  });
  el.classList.remove("is-focusing");
  void el.offsetWidth;
  el.classList.add("is-focusing"); // the blur runs once on the whole title
  el.replaceChildren(...words.flatMap((w, k) => (k ? [" ", w] : [w])));
  // back to plain text afterwards, so ellipsis and selection work as usual
  el.titleTimer = setTimeout(() => {
    el.textContent = text;
    el.classList.remove("is-focusing");
  }, i * 14 + 450);
}
