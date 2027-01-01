// Looks: a living background behind the full player and in the card on the home
// screen, and the window to pick one. Every preview shows the real thing, drawn
// small. The cinema mode has its own window (js/picker.js).
import { SCENES, createScenes } from "./scenes.js";
import { motionOn } from "./motion.js";
import { store } from "./store.js";

const KEY = "nk.look";
const SIZE = [224, 140];

// picked(name): somebody chose a look in the window
export function createLooks({ canvas, heroCanvas, sheet, picked }) {
  const root = document.documentElement;
  const scenes = createScenes(canvas);
  const hero = createScenes(heroCanvas);
  const grid = sheet.querySelector("#looks");
  const small = document.createElement("canvas");
  const mini = createScenes(small, { fixed: SIZE });
  const names = Object.keys(SCENES);

  let look = SCENES[store.get(KEY)] ? store.get(KEY) : store.get(KEY) || !window.matchMedia("(min-width: 900px)").matches ? "calm" : "ridges";
  let drawn = false; // still pictures while animations are off
  let heroDrawn = false;
  let previews = []; // { name, ctx }
  let turn = 0;
  let open = false;

  const calm = `<button data-look="calm"><span class="lk lk-calm"><img alt=""></span><span>Calm</span></button>`;
  grid.innerHTML = calm + names.map((k) => `<button data-look="${k}"><span class="lk"><canvas width="${SIZE[0]}" height="${SIZE[1]}"></canvas><img alt=""></span><span>${SCENES[k].label}</span></button>`).join("");
  previews = [...sheet.querySelectorAll("[data-look] canvas")].map((c) => ({ name: c.closest("button").dataset.look, ctx: c.getContext("2d") }));

  function paint() {
    for (const b of grid.children) b.setAttribute("aria-pressed", String(b.dataset.look === look));
  }

  // call before the window opens
  function prepare(cover) {
    for (const img of sheet.querySelectorAll(".lk img")) {
      if (cover) img.src = cover;
      else img.removeAttribute("src");
    }
    paint();
  }

  function pick(name) {
    look = name;
    store.set(KEY, name);
    drawn = heroDrawn = false;
    apply();
    if (motionOn()) for (const c of [canvas, heroCanvas]) c.animate([{ opacity: 0 }, {}], { duration: 700, easing: "ease-out" });
    paint();
  }

  sheet.addEventListener("click", (e) => {
    const b = e.target.closest("[data-look]");
    if (!b) return;
    pick(b.dataset.look);
    picked(b.dataset.look);
  });

  function apply() {
    root.classList.toggle("hero-look", look !== "calm");
    if (look === "calm") return;
    scenes.set(look);
    hero.set(look);
  }

  // two previews per frame, one after the other, so it costs next to nothing
  function drawPreviews(beat, moving) {
    mini.step(moving);
    for (let i = 0; i < 2; i++) {
      const p = previews[turn++ % previews.length];
      if (mini.snap(p.name, beat)) {
        p.ctx.drawImage(small, 0, 0);
        p.ctx.canvas.classList.add("is-on");
      }
    }
  }

  // called every frame
  function frame({ beat, playing, visible, atHome }) {
    const nowOpen = sheet.classList.contains("is-open");
    if (nowOpen !== open) {
      open = nowOpen;
      mini.rest();
    }
    const moving = motionOn();
    if (open) drawPreviews(moving ? beat : 0.3, moving);

    if (!atHome || look === "calm") hero.rest();
    else if (moving) hero.frame({ beat, moving: playing });
    else if (!heroDrawn) heroDrawn = hero.frame({ beat: 0.3, moving: false });

    const on = visible && look !== "calm";
    root.classList.toggle("look-on", on);
    if (!on) return scenes.rest();
    if (moving) scenes.frame({ beat, moving: playing });
    else if (!drawn) drawn = scenes.frame({ beat: 0.3, moving: false });
  }

  apply();
  window.addEventListener("resize", () => (drawn = heroDrawn = false));

  return {
    prepare,
    frame,
    current: () => look,
    random() {
      const others = names.filter((n) => n !== look);
      pick(others[Math.floor(Math.random() * others.length)]);
    },
    redraw: () => (drawn = heroDrawn = false),
    setColors(a, b) {
      scenes.setColors(a, b);
      mini.setColors(a, b);
      hero.setColors(a, b);
      drawn = heroDrawn = false;
    },
  };
}
