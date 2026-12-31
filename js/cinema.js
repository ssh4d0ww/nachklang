// Cinema mode: only the music and a living scene. The covers sit on a small
// carousel; the controls disappear when the mouse rests.
import { SCENES, createScenes } from "./scenes.js";
import { motionOn, setTitle } from "./motion.js";
import { store } from "./store.js";
import { glide } from "./ui.js";

const KEY = "nk.scene";
const IDLE_MS = 3200;
const $ = (sel) => document.querySelector(sel);

export function createCinema(ctx) {
  const root = $("#cinema");
  const row = $("#cinema-row");
  const picker = $("#cinema-scenes");
  const title = $("#cinema-title");
  const artist = $("#cinema-artist");
  const scenes = createScenes($("#cinema-canvas"));

  let open = false;
  let track = null;
  let cards = {}; // -1: previous, 0: current, 1: next -> { id, node }
  let idle = null;
  let drawn = false;

  picker.innerHTML = Object.entries(SCENES).map(([k, s]) => `<button data-scene="${k}">${s.label}</button>`).join("");

  function pick(name) {
    if (!scenes.set(name)) return false;
    store.set(KEY, name);
    drawn = false;
    root.dataset.scene = name;
    for (const b of picker.querySelectorAll("[data-scene]")) b.setAttribute("aria-pressed", String(b.dataset.scene === name));
    glide(picker, "scenes");
    return true;
  }

  function show() {
    const wanted = store.get(KEY);
    if (!pick(SCENES[wanted] ? wanted : "neon")) return ctx.toast("This device cannot draw the scenes.");
    open = true;
    root.hidden = false;
    document.documentElement.classList.add("in-cinema");
    wake();
    $("#cinema-play").focus({ preventScroll: true });
  }

  function hide() {
    if (!open) return;
    open = false;
    clearTimeout(idle);
    scenes.rest();
    root.hidden = true;
    root.classList.remove("is-idle");
    document.documentElement.classList.remove("in-cinema");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function wake() {
    root.classList.remove("is-idle");
    clearTimeout(idle);
    idle = setTimeout(() => open && root.classList.add("is-idle"), IDLE_MS);
  }

  // ------------------------------------------------------------
  // Carousel
  // ------------------------------------------------------------

  function place(slot, card) {
    cards[slot] = card;
    if (card) card.node.dataset.slot = slot;
  }

  function create(t, slot) {
    if (!t?.cover) return null;
    const node = document.createElement("img");
    node.alt = "";
    node.src = t.cover;
    node.dataset.slot = slot > 0 ? 2 : -2; // comes in from outside
    row.append(node);
    void node.offsetWidth;
    return { id: t.id, node };
  }

  function drop(card, to) {
    if (!card) return;
    card.node.dataset.slot = to;
    setTimeout(() => card.node.remove(), 700);
  }

  function setTrack(t) {
    if (t?.id === track?.id) return;
    const before = track;
    track = t;
    setTitle(title, t?.name || "Nothing playing");
    artist.textContent = t?.artists || "";
    if (!t) {
      for (const k of [-1, 0, 1]) drop(cards[k], 2);
      cards = {};
      return;
    }
    if (cards[-1]?.id === t.id) {
      // back: everything moves to the right
      const [p, c, n] = [cards[-1], cards[0], cards[1]];
      drop(n, 2);
      place(1, c);
      place(0, p);
      cards[-1] = null;
      return;
    }
    const [p, c, n] = [cards[-1], cards[0], cards[1]];
    drop(p, -2);
    cards[-1] = null;
    if (before) place(-1, c);
    else drop(c, -2);
    if (n?.id === t.id) place(0, n);
    else {
      drop(n, 2);
      place(0, create(t, 1));
    }
    cards[1] = null;
  }

  function setNext(t) {
    if (cards[1]?.id === t?.id) return;
    drop(cards[1], 2);
    place(1, t && t.id !== track?.id ? create(t, 1) : null);
  }

  // ------------------------------------------------------------

  function frame({ beat, playing }) {
    if (!open) return;
    if (motionOn()) {
      scenes.frame({ beat, moving: playing });
      if (cards[0]) cards[0].node.style.scale = String(1 + beat * 0.022);
    } else if (!drawn) {
      // animations are off: a still picture
      scenes.frame({ beat: 0.3, moving: false });
      drawn = true;
    }
  }

  picker.addEventListener("click", (e) => {
    const b = e.target.closest("[data-scene]");
    if (b) pick(b.dataset.scene);
  });
  row.addEventListener("click", (e) => {
    const slot = Number(e.target.dataset?.slot);
    if (slot === 1) ctx.skip(1);
    else if (slot === -1) ctx.skip(-1);
    else if (slot === 0) ctx.togglePlay();
  });
  $("#cinema-full").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => ctx.toast("Full screen is not available here."));
  });
  $("#cinema-close").addEventListener("click", hide);
  for (const type of ["pointermove", "pointerdown", "keydown"]) document.addEventListener(type, () => open && wake(), { passive: true });
  window.addEventListener("resize", () => (drawn = false));

  return { show, hide, frame, setTrack, setNext, setColors: (a, b) => { scenes.setColors(a, b); drawn = false; }, isOpen: () => open };
}
