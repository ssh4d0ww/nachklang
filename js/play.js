// The playful parts: covers tilt towards the mouse, cards light up where you
// point, buttons send out rings, the heart scatters little hearts.
import { motionOn } from "./motion.js";

const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
const on = () => motionOn() && fine.matches;

// Tilt: el leans towards the mouse and springs back when it leaves
const TILT = ".tile, .echo, .cover-wrap, .st-artist, .page .detail-head img";
const GLOW = ".card, .hero, .st-week";
let tilted = null;

function untilt() {
  if (!tilted) return;
  tilted.classList.remove("is-tilting");
  for (const k of ["--rx", "--ry"]) tilted.style.removeProperty(k);
  tilted = null;
}

let queued = null;

function move(e) {
  // at most once per frame
  const first = !queued;
  queued = e;
  if (first) requestAnimationFrame(() => {
    const ev = queued;
    queued = null;
    if (!on() || !(ev.target instanceof Element)) return untilt();
    const glow = ev.target.closest(GLOW);
    if (glow) {
      const r = glow.getBoundingClientRect();
      glow.style.setProperty("--mx", `${ev.clientX - r.left}px`);
      glow.style.setProperty("--my", `${ev.clientY - r.top}px`);
    }
    const el = ev.buttons ? null : ev.target.closest(TILT);
    if (el !== tilted) untilt();
    if (!el) return;
    tilted = el;
    const r = el.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width - 0.5;
    const y = (ev.clientY - r.top) / r.height - 0.5;
    const max = r.width > 300 ? 9 : 16;
    el.classList.add("is-tilting");
    el.style.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
  });
}

// Rings running outwards, like the sound waves on the home screen
export function rings(el, count = 2) {
  if (!motionOn()) return;
  const r = el.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    s.className = "fx-ring";
    s.style.cssText = `left:${r.left + r.width / 2 - size / 2}px;top:${r.top + r.height / 2 - size / 2}px;width:${size}px;height:${size}px`;
    document.body.append(s);
    s.animate([{ transform: "scale(0.9)", opacity: 0.8 }, { transform: `scale(${2 + i * 0.5})`, opacity: 0 }], { duration: 620, delay: i * 110, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "backwards" }).finished.finally(() => s.remove());
  }
}

export function hearts(el) {
  if (!motionOn()) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 9; i++) {
    const s = document.createElement("span");
    s.className = "fx-heart";
    s.innerHTML = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 19.5s-7.2-4.4-7.2-9.9A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7.2 2.6c0 5.5-7.2 9.9-7.2 9.9z"/></svg>';
    s.style.left = `${r.left + r.width / 2 - 8}px`;
    s.style.top = `${r.top + r.height / 2 - 8}px`;
    document.body.append(s);
    const a = -Math.PI / 2 + (i - 4) * 0.36 + (Math.random() - 0.5) * 0.25;
    const d = 44 + Math.random() * 46;
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
    const size = 0.5 + Math.random() * 0.7;
    s.animate(
      [
        { transform: "translate(0, 0) scale(0)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px) scale(${size}) rotate(${x * 0.5}deg)`, opacity: 1, offset: 0.55, easing: "ease-in" },
        { transform: `translate(${x * 1.15}px, ${y + 34}px) scale(${size * 0.6}) rotate(${x}deg)`, opacity: 0 },
      ],
      { duration: 850 + Math.random() * 250, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" }
    ).finished.finally(() => s.remove());
  }
}

// a small push in the direction of the skip
export function nudge(el, dir) {
  if (motionOn()) el.animate([{ translate: "0" }, { translate: `${dir * 7}px`, offset: 0.3 }, { translate: `${dir * -2}px`, offset: 0.65 }, { translate: "0" }], { duration: 420, easing: "ease-out" });
}

export function setupPlay() {
  document.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", untilt);
  document.addEventListener("pointerdown", untilt, { passive: true });
  // a mouse click should not leave a focus frame behind
  document.addEventListener("pointerup", (e) => {
    const b = e.target.closest?.("button");
    if (e.pointerType === "mouse" && b) setTimeout(() => document.activeElement === b && b.blur());
  });
}
