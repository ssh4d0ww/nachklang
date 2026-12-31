// Scrolling with the mouse wheel: the page glides instead of jumping from notch
// to notch, and gives a little at its ends. Touchpads and fingers already glide
// and stay as they are.
import { motionOn } from "./motion.js";

const GLIDE = 95; // ms, how lazily the page follows
const GIVE = 40; // px, how far it stretches at the ends

const running = new Map(); // box -> { pos, target, over, set, inner }

function scrollable(from, dy) {
  for (let n = from; n && n !== document.documentElement; n = n.parentElement) {
    if (n.scrollHeight <= n.clientHeight + 1) continue;
    const style = getComputedStyle(n);
    if (!/auto|scroll/.test(style.overflowY)) continue;
    const room = dy > 0 ? n.scrollHeight - n.clientHeight - n.scrollTop : n.scrollTop;
    // at its end the box around it goes on, unless it wants to keep the wheel
    if (room > 1 || running.has(n) || style.overscrollBehaviorY === "contain" || n.id === "main") return n;
  }
  const page = document.scrollingElement;
  return page.scrollHeight > page.clientHeight + 1 ? page : null;
}

// what stretches: the content, never the bar on top of it
const contentOf = (box) => (box.id === "main" ? box.querySelector(":scope > :not([hidden]):not(.mainbar)") : box === document.scrollingElement ? null : box.firstElementChild);

let last = 0;

function step(now) {
  const dt = Math.min(48, now - last || 16);
  last = now;
  for (const [box, s] of running) {
    // somebody else scrolled: the scrollbar, a new page, the keyboard
    if (!box.isConnected || Math.abs(box.scrollTop - s.set) > 2) {
      if (s.inner) s.inner.style.translate = "";
      running.delete(box);
      continue;
    }
    s.pos += (s.target - s.pos) * (1 - Math.exp(-dt / GLIDE));
    if (Math.abs(s.target - s.pos) < 0.3) s.pos = s.target;
    box.scrollTop = s.pos;
    s.set = box.scrollTop;
    s.pull += (0 - s.pull) * (1 - Math.exp(-dt / 70));
    s.over += (s.pull - s.over) * (1 - Math.exp(-dt / 60));
    if (s.inner) s.inner.style.translate = Math.abs(s.over) > 0.2 ? `0 ${-s.over}px` : "";
    if (s.pos === s.target && Math.abs(s.over) < 0.2 && Math.abs(s.pull) < 0.2) {
      if (s.inner) s.inner.style.translate = "";
      running.delete(box);
    }
  }
  if (running.size) requestAnimationFrame(step);
  else last = 0;
}

export function setupScroll() {
  document.addEventListener(
    "wheel",
    (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !motionOn()) return;
      // a notched wheel turns in steps of 120
      if (e.deltaMode === 0 && (!e.wheelDeltaY || e.wheelDeltaY % 120 !== 0)) return;
      const box = scrollable(e.target, e.deltaY);
      if (!box) return;
      e.preventDefault();
      const by = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaY;
      const s = running.get(box) || { pos: box.scrollTop, target: box.scrollTop, set: box.scrollTop, over: 0, pull: 0, inner: contentOf(box) };
      const max = box.scrollHeight - box.clientHeight;
      const goal = s.target + by * 1.1;
      s.target = Math.max(0, Math.min(max, goal));
      const beyond = goal - s.target;
      if (beyond) s.pull = Math.max(-GIVE, Math.min(GIVE, s.pull + Math.sign(beyond) * Math.min(26, Math.abs(beyond) * 0.3)));
      if (!running.has(box)) {
        running.set(box, s);
        if (running.size === 1) requestAnimationFrame(step);
      }
    },
    { passive: false }
  );
}
