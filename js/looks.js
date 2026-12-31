// Looks: a living background behind the full player and in the card on the home
// screen, and the window to pick one (also used by the cinema mode, together with its layouts). Every preview
// shows the real thing, drawn small.
import { SCENES, createScenes } from "./scenes.js";
import { motionOn } from "./motion.js";
import { store } from "./store.js";
import { glide } from "./ui.js";

const KEY = "nk.look";
const SIZE = [224, 140];

export const LAYOUTS = {
  covers: "Covers",
  corner: "Corner",
  magazine: "Magazine",
  record: "Record",
  clock: "Clock",
  poster: "Poster",
};

export function createLooks({ canvas, heroCanvas, sheet, cinema }) {
  const root = document.documentElement;
  const scenes = createScenes(canvas);
  const hero = createScenes(heroCanvas);
  const tabs = sheet.querySelector(".looks-tabs");
  const grids = { look: sheet.querySelector("#looks"), layout: sheet.querySelector("#layouts") };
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
  grids.look.innerHTML = calm + names.map((k) => `<button data-look="${k}"><span class="lk"><canvas width="${SIZE[0]}" height="${SIZE[1]}"></canvas><img alt=""></span><span>${SCENES[k].label}</span></button>`).join("");
  grids.layout.innerHTML = Object.entries(LAYOUTS)
    .map(([k, label]) => `<button data-layout="${k}"><span class="lk ly" data-ly="${k}"><canvas width="${SIZE[0]}" height="${SIZE[1]}"></canvas><b class="ly-disc"></b><img alt=""><img alt=""><img alt=""><i class="ly-time"></i><i class="ly-text"></i></span><span>${label}</span></button>`)
    .join("");
  previews = [...sheet.querySelectorAll("[data-look] canvas")].map((c) => ({ name: c.closest("button").dataset.look, ctx: c.getContext("2d") }));
  const layoutCtx = [...grids.layout.querySelectorAll("canvas")].map((c) => c.getContext("2d"));

  function paint() {
    const inCinema = cinema.isOpen();
    const now = inCinema ? cinema.scene() : look;
    for (const b of grids.look.children) {
      b.setAttribute("aria-pressed", String(b.dataset.look === now));
      if (b.dataset.look === "calm") b.hidden = inCinema;
    }
    for (const b of grids.layout.children) b.setAttribute("aria-pressed", String(b.dataset.layout === cinema.layout()));
  }

  function tab(name) {
    for (const b of tabs.querySelectorAll("button")) b.classList.toggle("is-active", b.dataset.show === name);
    glide(tabs, "looks");
    grids.look.hidden = name !== "look";
    grids.layout.hidden = name !== "layout";
  }

  // call before the window opens
  function prepare(cover) {
    tabs.hidden = !cinema.isOpen();
    for (const img of sheet.querySelectorAll(".lk img")) {
      if (cover) img.src = cover;
      else img.removeAttribute("src");
    }
    paint();
    if (!cinema.isOpen()) tab("look");
  }

  function pick(name) {
    if (cinema.isOpen()) cinema.setScene(name);
    else {
      look = name;
      store.set(KEY, name);
      drawn = heroDrawn = false;
      apply();
      if (motionOn()) for (const c of [canvas, heroCanvas]) c.animate([{ opacity: 0 }, {}], { duration: 700, easing: "ease-out" });
    }
    paint();
  }

  sheet.addEventListener("click", (e) => {
    const b = e.target.closest("[data-look], [data-layout], [data-show]");
    if (!b) return;
    if (b.dataset.look) pick(b.dataset.look);
    else if (b.dataset.show) tab(b.dataset.show);
    else {
      cinema.setLayout(b.dataset.layout);
      paint();
    }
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
    if (!grids.layout.hidden) {
      if (turn++ % 3 === 0 && mini.snap(cinema.scene(), beat)) for (const c of layoutCtx) c.drawImage(small, 0, 0);
      return;
    }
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
    setColors(a, b) {
      scenes.setColors(a, b);
      mini.setColors(a, b);
      hero.setColors(a, b);
      drawn = heroDrawn = false;
    },
  };
}
