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
// Flying covers (View Transitions API)
// `from` and `to()` are the same cover before and after `update()`. The browser
// animates position and size in between. Without support it just switches.
// ------------------------------------------------------------------

let current = null;
let named = null; // element that carries the transition name right now
let done = Promise.resolve();

function name(el) {
  if (named) named.style.viewTransitionName = "";
  named = el || null;
  if (named) named.style.viewTransitionName = "cover";
}

export function fly(from, update, to) {
  if (!document.startViewTransition || !motionOn() || !from) {
    update();
    return;
  }
  name(from);
  root.classList.add("is-flying");
  const t = document.startViewTransition(() => {
    name(null);
    update();
    name(to());
  });
  current = t;
  t.ready.catch(() => {}); // skipped, e.g. because the next one already started
  done = t.finished
    .catch(() => {})
    .then(() => {
      if (current !== t) return;
      name(null);
      root.classList.remove("is-flying");
    });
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
