// Cinema mode: only the music and a living scene. Scene and layout can be
// combined freely (js/picker.js); the controls disappear when the mouse rests.
import { SCENES, createScenes } from "./scenes.js";
import { LAYOUTS, STYLES, createStage } from "./stages.js";
import { createPicker } from "./picker.js";
import { adjust } from "./adjust.js";
import { motionOn } from "./motion.js";
import { blurredCover } from "./color.js";
import { store } from "./store.js";

const KEY = "nk.scene";
const LAYOUT_KEY = "nk.layout";
const SHUFFLE_KEY = "nk.styles"; // "on": another style for every song
const LOOK_KEY = "nk.sceneLook"; // version 0.11 knows the scene "look"
const IDLE_MS = 3200;
const $ = (sel) => document.querySelector(sel);

export function createCinema(ctx) {
  const root = $("#cinema");
  const canvas = $("#cinema-canvas");
  const scenes = createScenes(canvas);
  const stage = createStage($("#cinema-stage"));

  let open = false;
  let track = null;
  let around = [[], []];
  // "look": the look of the player instead of a place
  let scene = SCENES[store.get(KEY)] || store.get(KEY) === "look" ? store.get(KEY) : "neon";
  if (scene === "velvet" && !store.get(LOOK_KEY)) scene = "look";
  store.set(LOOK_KEY, "1");
  let layout = LAYOUTS[store.get(LAYOUT_KEY)] ? store.get(LAYOUT_KEY) : suits(scene);
  let position = 0;
  let idle = null;
  let drawn = false;
  let behind = null; // the blurred cover

  function suits(name) {
    return Object.values(STYLES).find(([, s]) => s === name)?.[2] || "covers";
  }

  // what is really drawn
  const place = (name) => (name !== "look" ? name : SCENES[ctx.look()] ? ctx.look() : "velvet");

  function paint() {
    root.dataset.scene = scene;
    root.dataset.layout = layout;
    stage.set(layout);
    paintBehind();
  }

  // the blurred cover shines through the look
  function paintBehind() {
    root.classList.toggle("has-behind", adjust.behind && !!behind);
    root.style.setProperty("--behind", behind ? `url("${behind}")` : "none");
  }

  // what is null stays as it is
  function choose(next) {
    if (SCENES[next.scene] || next.scene === "look") scene = next.scene;
    if (LAYOUTS[next.layout]) layout = next.layout;
    store.set(KEY, scene);
    store.set(LAYOUT_KEY, layout);
    drawn = false;
    if (open) scenes.set(place(scene));
    paint();
    if (!open || !motionOn()) return;
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: "ease-out" });
    stage.root.animate([{ opacity: 0, transform: "scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 620, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }

  const shuffled = () => store.get(SHUFFLE_KEY) === "on";

  function another() {
    const all = Object.values(STYLES).filter(([, s, l]) => s !== scene || l !== layout);
    const [, s, l] = all[Math.floor(Math.random() * all.length)];
    choose({ scene: s, layout: l });
  }

  function show() {
    if (!scenes.set(place(scene))) return ctx.toast("This device cannot draw the scenes.");
    paint();
    open = true;
    root.hidden = false;
    document.documentElement.classList.add("in-cinema");
    wake();
    $("#cinema-play").focus({ preventScroll: true });
  }

  function hide() {
    if (!open) return;
    picker.hide();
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
      if (ctx.busy() || picker.isOpen()) wake();
      else root.classList.add("is-idle");
    }, IDLE_MS);
  }

  function setTrack(t) {
    if (t?.id === track?.id) return;
    const first = !track;
    track = t;
    stage.setTrack(t);
    const url = t?.cover;
    if (!url) behind = null;
    else blurredCover(url).then((b) => {
      if (track?.cover !== url) return;
      behind = b;
      paintBehind();
    });
    picker.refresh();
    if (open && !first && shuffled() && !picker.isOpen()) another();
  }

  // before and after: lists of { id, name, artists, cover }, the closest one first
  function setAround(before, after) {
    around = [before, after];
    stage.setAround(before, after);
    picker.refresh();
  }

  function frame({ beat, playing, position: at }) {
    position = at;
    if (!open) return;
    if (picker.isOpen()) return picker.frame({ beat, position });
    stage.frame({ position, beat, still: !motionOn() });
    if (motionOn()) scenes.frame({ beat, moving: playing });
    else if (!drawn) drawn = scenes.frame({ beat: 0.3, moving: false }); // animations are off: a still picture
  }

  // Fingers: the first tap only brings the buttons back, swiping changes the song
  let asleep = false;
  let from = null;
  root.addEventListener("pointerdown", (e) => {
    asleep = e.pointerType === "touch" && root.classList.contains("is-idle");
    from = e.pointerType === "touch" && !picker.isOpen() ? { x: e.clientX, y: e.clientY } : null;
  }, { capture: true });
  root.addEventListener("click", (e) => {
    if (!asleep) return;
    asleep = false;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
  root.addEventListener("pointerup", (e) => {
    const [x, y] = from ? [e.clientX - from.x, e.clientY - from.y] : [0, 0];
    from = null;
    if (Math.abs(x) < 70 || Math.abs(x) < 1.6 * Math.abs(y)) return;
    ctx.swipe(x < 0 ? 1 : -1);
  });
  root.addEventListener("pointercancel", () => (from = null));
  stage.root.addEventListener("click", (e) => {
    const slot = e.target.closest("[data-slot]");
    const row = e.target.closest("[data-jump]");
    if (slot && slot.dataset.slot !== "0") ctx.jump(Number(slot.dataset.slot));
    else if (row) ctx.jump(Number(row.dataset.jump));
    else if (slot || e.target.closest("[data-play]")) ctx.togglePlay();
  });
  $("#cinema-full").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => ctx.toast("Full screen is not available here."));
  });
  $("#cinema-close").addEventListener("click", hide);
  for (const type of ["pointermove", "pointerdown", "keydown"]) document.addEventListener(type, () => open && wake(), { passive: true });
  window.addEventListener("resize", () => (drawn = false));

  const cinema = {
    show,
    hide,
    frame,
    choose,
    setTrack,
    setAround,
    shuffled,
    setShuffled: (on) => store.set(SHUFFLE_KEY, on ? "on" : "off"),
    place,
    scene: () => scene,
    layout: () => layout,
    track: () => track,
    around: () => around,
    position: () => position,
    isOpen: () => open,
    setColors(a, b) {
      scenes.setColors(a, b);
      picker.setColors(a, b);
      drawn = false;
    },
  };
  const picker = createPicker({ root: $("#picker"), cinema });
  $("#cinema-look").addEventListener("click", picker.show);
  // somebody chose a look: show it, or only follow if the scene is the look
  cinema.lookChanged = (pick) => {
    if (pick && open && scene !== "look") return choose({ scene: "look" });
    drawn = false;
    if (open && scene === "look") scenes.set(place(scene));
  };
  cinema.adjusted = () => {
    drawn = false;
    paintBehind();
  };
  cinema.showStyles = () => {
    if (!open) show();
    if (open) picker.show();
  };
  cinema.pickerOpen = picker.isOpen;
  cinema.closePicker = picker.hide;
  return cinema;
}
