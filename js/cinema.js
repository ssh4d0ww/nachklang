// Cinema mode: only the music and a living scene. The layouts arrange covers
// and titles in different ways; the controls disappear when the mouse rests.
import { SCENES, createScenes } from "./scenes.js";
import { motionOn, setTitle } from "./motion.js";
import { store } from "./store.js";

const KEY = "nk.scene";
const LAYOUT_KEY = "nk.layout";
const LAYOUTS = ["covers", "corner", "magazine", "record", "clock", "poster"];
const IDLE_MS = 3200;
const REACH = 4; // covers on each side
const $ = (sel) => document.querySelector(sel);

// place, size and visibility of the covers, by distance from the middle
const FAN = [
  { x: 0, k: 1, t: 0, o: 1 },
  { x: 92, k: 0.7, t: 16, o: 0.85 },
  { x: 153, k: 0.55, t: 22, o: 0.62 },
  { x: 201, k: 0.44, t: 26, o: 0.42 },
  { x: 240, k: 0.35, t: 28, o: 0.24 },
  { x: 268, k: 0.26, t: 30, o: 0 }, // comes from here, leaves to here
];

export function createCinema(ctx) {
  const root = $("#cinema");
  const row = $("#cinema-row");
  const title = $("#cinema-title");
  const artist = $("#cinema-artist");
  const scenes = createScenes($("#cinema-canvas"));

  let open = false;
  let track = null;
  const cards = new Map(); // track id -> img
  let scene = SCENES[store.get(KEY)] ? store.get(KEY) : "neon";
  let layout = LAYOUTS.includes(store.get(LAYOUT_KEY)) ? store.get(LAYOUT_KEY) : null; // null: what suits the scene
  let minute = "";
  let idle = null;
  let drawn = false;

  // the street needs the middle of the picture
  const currentLayout = () => layout || (scene === "neon" ? "corner" : "covers");

  function paint() {
    root.dataset.scene = scene;
    root.dataset.layout = currentLayout();
  }

  function setScene(name) {
    if (!SCENES[name]) return;
    scene = name;
    store.set(KEY, name);
    drawn = false;
    if (open) scenes.set(name);
    paint();
  }

  function setLayout(name) {
    layout = name;
    store.set(LAYOUT_KEY, name);
    paint();
    if (motionOn()) root.querySelector(".cinema-stage").animate([{ opacity: 0, transform: "scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }

  function show() {
    if (!scenes.set(scene)) return ctx.toast("This device cannot draw the scenes.");
    paint();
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
    idle = setTimeout(() => {
      if (!open) return;
      if (ctx.busy()) wake();
      else root.classList.add("is-idle");
    }, IDLE_MS);
  }

  // ------------------------------------------------------------
  // Covers: what was played on the left, what comes next on the right
  // ------------------------------------------------------------

  function place(node, slot) {
    const f = FAN[Math.min(Math.abs(slot), FAN.length - 1)];
    const sign = Math.sign(slot);
    node.dataset.slot = slot;
    for (const [k, v] of [["s", slot], ["a", Math.abs(slot)], ["x", sign * f.x], ["k", f.k], ["t", -sign * f.t], ["o", f.o]]) node.style.setProperty(`--${k}`, v);
  }

  function create(t, slot) {
    const node = document.createElement("img");
    node.alt = "";
    node.src = t.cover;
    place(node, (Math.sign(slot) || 1) * (REACH + 1));
    row.append(node);
    void node.offsetWidth;
    return node;
  }

  function setTrack(t) {
    if (t?.id === track?.id) return;
    track = t;
    setTitle(title, t?.name || "Nothing playing");
    artist.textContent = t?.artists || "";
    $("#cinema-label").style.backgroundImage = t?.cover ? `url("${t.cover}")` : "";
  }

  // before and after: lists of { id, cover }, the closest one first
  function setAround(before, after) {
    const slots = new Map(); // a track only appears once, as close as possible
    const add = (t, slot) => t?.cover && !slots.has(t.id) && slots.set(t.id, { t, slot });
    add(track, 0);
    let [l, r] = [0, 0];
    for (const t of after) if (r < REACH && t?.cover && !slots.has(t.id)) add(t, ++r);
    for (const t of before) if (l < REACH && t?.cover && !slots.has(t.id)) add(t, -++l);

    for (const [id, node] of cards) {
      if (slots.has(id)) continue;
      cards.delete(id);
      place(node, (Math.sign(Number(node.dataset.slot)) || -1) * (REACH + 1));
      node.style.scale = "";
      setTimeout(() => node.remove(), 750);
    }
    for (const [id, { t, slot }] of slots) {
      if (!cards.has(id)) cards.set(id, create(t, slot));
      const node = cards.get(id);
      place(node, slot);
      if (slot) node.style.scale = "";
    }
  }

  function clock() {
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    if (now !== minute) $("#cinema-clock").textContent = minute = now;
  }

  // ------------------------------------------------------------

  function frame({ beat, playing }) {
    if (!open) return;
    clock();
    if (motionOn()) {
      scenes.frame({ beat, moving: playing });
      const middle = cards.get(track?.id);
      if (middle) middle.style.scale = String(1 + beat * 0.022);
    } else if (!drawn) {
      // animations are off: a still picture
      drawn = scenes.frame({ beat: 0.3, moving: false });
    }
  }

  row.addEventListener("click", (e) => {
    const slot = Number(e.target.dataset?.slot);
    if (slot) ctx.jump(slot);
    else if (slot === 0) ctx.togglePlay();
  });
  $("#cinema-full").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => ctx.toast("Full screen is not available here."));
  });
  $("#cinema-close").addEventListener("click", hide);
  for (const type of ["pointermove", "pointerdown", "keydown"]) document.addEventListener(type, () => open && wake(), { passive: true });
  window.addEventListener("resize", () => (drawn = false));

  return { show, hide, frame, setTrack, setAround, setScene, setLayout, scene: () => scene, layout: currentLayout, setColors: (a, b) => { scenes.setColors(a, b); drawn = false; }, isOpen: () => open };
}
