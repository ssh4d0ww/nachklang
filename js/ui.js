// The parts every view shares: panels that grow out of their button, the glass
// thumb that glides between tabs, and tooltips.
import { motionOn } from "./motion.js";

const SPRING = "linear(0, 0.35 8%, 0.86 20%, 1.06 31%, 1.075 38%, 1.02 54%, 0.992 68%, 1)";
const EDGE = 12;

// ------------------------------------------------------------------
// Panels: start as a circle on the button and open into the panel
// ------------------------------------------------------------------

const moving = new WeakMap(); // panel -> running animation
const anchors = new WeakMap(); // panel -> its button

function shape(panel, r, side, radius) {
  return {
    left: `${r.left}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    [side]: `${side === "top" ? r.top : window.innerHeight - r.bottom}px`,
    borderRadius: `${radius}px`,
  };
}

function dot(anchor) {
  const r = anchor.getBoundingClientRect();
  const size = 34;
  const x = r.width > 80 ? r.right - 24 : r.left + r.width / 2;
  const y = r.top + r.height / 2;
  return { left: x - size / 2, right: x + size / 2, top: y - size / 2, bottom: y + size / 2, width: size, height: size };
}

const contents = (panel, frames, options) => {
  for (const c of panel.children) c.animate(frames, options);
};

export function growPanel(panel, anchor) {
  moving.get(panel)?.cancel();
  const a = anchor.getBoundingClientRect();
  const [W, H] = [window.innerWidth, window.innerHeight];
  const below = a.top + a.height / 2 < H / 2;
  const right = a.left + a.width / 2 > W / 3;
  const side = below ? "top" : "bottom";

  panel.removeAttribute("style");
  panel.classList.remove("is-settled", "is-closing");
  panel.classList.toggle("from-right", right);
  panel.classList.toggle("from-bottom", !below);
  // next to the button; if there is not enough room it moves over it
  const gap = Math.max(EDGE, Math.min(below ? a.bottom + 8 : H - a.top + 8, H - EDGE - panel.offsetHeight));
  panel.style.maxHeight = `${H - gap - EDGE}px`;
  const w = panel.offsetWidth;
  const left = Math.min(W - w - EDGE, Math.max(EDGE, right ? a.right - w : a.left));
  panel.style.left = `${left}px`;
  panel.style[side] = `${gap}px`;
  panel.style.setProperty("--inner", `${panel.clientWidth - 2 * parseFloat(getComputedStyle(panel).paddingLeft)}px`);
  panel.classList.add("is-open");
  anchors.set(panel, anchor);
  anchor.setAttribute("aria-expanded", "true");
  if (!motionOn()) return panel.classList.add("is-settled");

  const end = panel.getBoundingClientRect();
  const run = panel.animate([shape(panel, dot(anchor), side, 17), shape(panel, end, side, 24)], { duration: 520, easing: SPRING });
  contents(panel, [{ opacity: 0, filter: "blur(12px)" }, { opacity: 1, filter: "blur(0)" }], { duration: 300, delay: 60, easing: "ease-out", fill: "backwards" });
  moving.set(panel, run);
  run.finished.then(() => panel.classList.add("is-settled"), () => {});
}

export function shrinkPanel(panel) {
  const anchor = anchors.get(panel);
  anchor?.setAttribute("aria-expanded", "false");
  const done = () => {
    panel.classList.remove("is-open", "is-closing", "is-settled");
    panel.removeAttribute("style");
  };
  if (!anchor?.isConnected || !motionOn()) return done();
  const from = panel.getBoundingClientRect();
  moving.get(panel)?.cancel();
  panel.classList.remove("is-settled");
  panel.classList.add("is-closing");
  const side = panel.classList.contains("from-bottom") ? "bottom" : "top";
  const run = panel.animate([{ ...shape(panel, from, side, 24), opacity: 1 }, { opacity: 1, offset: 0.6 }, { ...shape(panel, dot(anchor), side, 17), opacity: 0 }], { duration: 230, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "forwards" });
  contents(panel, [{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: "blur(10px)" }], { duration: 140, fill: "forwards" });
  moving.set(panel, run);
  run.finished.then(() => {
    done();
    run.cancel();
    for (const c of panel.children) for (const x of c.getAnimations()) x.cancel();
  }, () => {
    for (const c of panel.children) for (const x of c.getAnimations()) x.cancel();
  });
}

// ------------------------------------------------------------------
// Tabs: one piece of glass that stretches over to the new choice
// ------------------------------------------------------------------

const last = new Map(); // key -> [left, width], survives a re-render

const watched = new ResizeObserver((entries) => {
  for (const { target } of entries) place(target, false);
});

function place(box, animate) {
  const on = box.querySelector(".is-active, [aria-pressed='true']");
  const thumb = box.querySelector(".glide");
  if (!on || !thumb || !on.offsetWidth) return;
  const now = [on.offsetLeft, on.offsetWidth];
  const old = last.get(box.dataset.glide);
  last.set(box.dataset.glide, now);
  thumb.style.left = `${now[0]}px`;
  thumb.style.width = `${now[1]}px`;
  if (!animate || !old || old[0] === now[0] || !motionOn()) return;
  const from = Math.min(old[0], now[0]);
  const to = Math.max(old[0] + old[1], now[0] + now[1]);
  const px = ([l, w], scale = "1") => ({ left: `${l}px`, width: `${w}px`, scale });
  thumb.animate([{ ...px(old), easing: "cubic-bezier(0.4, 0, 0.6, 1)" }, { ...px([from, to - from], "1 1.1"), offset: 0.32, easing: SPRING }, px(now)], { duration: 480 });
}

export function glide(box, key) {
  if (!box) return;
  if (!box.querySelector(".glide")) {
    box.dataset.glide = key;
    box.insertAdjacentHTML("afterbegin", '<span class="glide" aria-hidden="true"></span>');
    watched.observe(box);
  }
  place(box, true);
}

// ------------------------------------------------------------------
// Tooltips for buttons that only show an icon
// ------------------------------------------------------------------

export function setupTips() {
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const tip = document.createElement("div");
  tip.id = "tip";
  tip.setAttribute("aria-hidden", "true");
  document.body.append(tip);
  let timer = null;
  let target = null;
  let warmUntil = 0; // right after one tooltip the next one comes at once

  function hide() {
    clearTimeout(timer);
    if (tip.classList.contains("is-on")) warmUntil = Date.now() + 500;
    tip.classList.remove("is-on");
    target = null;
  }

  function show(b) {
    const keys = b.dataset.keys;
    tip.textContent = b.getAttribute("aria-label");
    if (keys) tip.insertAdjacentHTML("beforeend", `<kbd>${keys}</kbd>`);
    const r = b.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(window.innerWidth - half - 8, Math.max(half + 8, r.left + r.width / 2));
    const under = r.bottom + 44 < window.innerHeight;
    tip.style.left = `${x - half}px`;
    tip.style.top = `${under ? r.bottom + 8 : r.top - tip.offsetHeight - 8}px`;
    tip.style.setProperty("--from", under ? "-5px" : "5px");
    tip.classList.add("is-on");
  }

  document.addEventListener("pointerover", (e) => {
    const b = e.target.closest?.(".key[aria-label], .icon-btn[aria-label], .ctl[aria-label], .win-buttons button");
    if (b === target) return;
    hide();
    if (!b || !fine.matches || b.disabled || b.getAttribute("aria-expanded") === "true") return;
    target = b;
    timer = setTimeout(() => target === b && b.isConnected && show(b), Date.now() < warmUntil ? 60 : 480);
  });
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("keydown", hide, true);
  document.addEventListener("scroll", hide, { capture: true, passive: true });
  document.documentElement.addEventListener("pointerleave", hide);
}
