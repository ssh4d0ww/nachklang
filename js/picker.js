// The window with all styles of the cinema mode. Every preview is the real
// scene with the real layout and the current song, drawn small.
import { SCENES, createScenes } from "./scenes.js";
import { LAYOUTS, STYLES, createStage } from "./stages.js";
import { motionOn } from "./motion.js";
import { glide } from "./ui.js";

const SIZE = [576, 360];

export function createPicker({ root, cinema }) {
  const grid = root.querySelector(".pk-grid");
  const tabs = root.querySelector(".segmented");
  const shuffle = root.querySelector("#picker-shuffle");
  const small = document.createElement("canvas");
  const mini = createScenes(small, { fixed: SIZE });

  let open = false;
  let tab = "styles";
  let cells = []; // { button, scene, layout, ctx, stage, seen }
  let turn = 0;
  let hovered = null;

  // what a tab shows: [key, label, scene, layout]
  const content = {
    styles: () => Object.entries(STYLES).map(([k, [label, scene, layout]]) => [k, label, scene, layout]),
    scenes: () => [["look", "Your look", "look", cinema.layout()], ...Object.entries(SCENES).map(([k, s]) => [k, s.label, k, cinema.layout()])],
    layouts: () => Object.entries(LAYOUTS).map(([k, l]) => [k, l.label, cinema.scene(), k]),
  };

  const watcher = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const cell = cells.find((c) => c.button === e.target);
        if (!cell) continue;
        cell.seen = e.isIntersecting;
        cell.button.classList.toggle("is-seen", cell.seen);
        if (cell.seen && !cell.stage) build(cell);
      }
    },
    { root: grid, rootMargin: "120px" }
  );

  // previews are only built when they come into view
  function build(cell) {
    cell.stage = createStage(cell.button.querySelector(".pk-box"), { preview: true });
    cell.stage.setTrack(cinema.track());
    cell.stage.set(cell.layout);
    cell.stage.setAround(...cinema.around());
    cell.stage.frame({ position: cinema.position() });
  }

  function fill() {
    watcher.disconnect();
    cells = content[tab]().map(([key, label, scene, layout]) => {
      const button = document.createElement("button");
      button.className = "pk-item";
      button.innerHTML = `<span class="pk-box" aria-hidden="true"><canvas width="${SIZE[0]}" height="${SIZE[1]}"></canvas></span><span class="pk-name"></span>`;
      button.lastElementChild.textContent = label;
      button.dataset.key = key;
      button.firstElementChild.dataset.scene = scene;
      return { button, key, scene, layout, ctx: button.querySelector("canvas").getContext("2d"), seen: false };
    });
    grid.replaceChildren(...cells.map((c) => c.button));
    grid.scrollTop = 0;
    for (const c of cells) watcher.observe(c.button);
    mark();
  }

  function mark() {
    const style = Object.values(STYLES).find(([, s, l]) => s === cinema.scene() && l === cinema.layout());
    for (const c of cells) {
      const on = tab === "styles" ? STYLES[c.key] === style : tab === "scenes" ? c.key === cinema.scene() : c.key === cinema.layout();
      c.button.setAttribute("aria-pressed", String(on));
    }
    shuffle.setAttribute("aria-checked", String(cinema.shuffled()));
  }

  function choose(name) {
    tab = name;
    for (const b of tabs.querySelectorAll("button")) b.classList.toggle("is-active", b.dataset.show === name);
    glide(tabs, "picker");
    fill();
  }

  function show() {
    open = true;
    root.hidden = false;
    choose(tab);
    const on = grid.querySelector('[aria-pressed="true"]');
    if (on) grid.scrollTop = on.offsetTop - grid.offsetTop - (grid.clientHeight - on.offsetHeight) / 2;
    if (motionOn()) root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
  }

  function hide() {
    if (!open) return;
    open = false;
    watcher.disconnect();
    grid.replaceChildren();
    cells = [];
    hovered = null;
    mini.rest();
    root.hidden = true;
  }

  grid.addEventListener("click", (e) => {
    const cell = cells.find((c) => c.button === e.target.closest(".pk-item"));
    if (!cell) return;
    cinema.choose({ scene: tab === "layouts" ? null : cell.scene, layout: tab === "scenes" ? null : cell.layout });
    mark();
    hide();
  });
  grid.addEventListener("pointerover", (e) => (hovered = cells.find((c) => c.button === e.target.closest(".pk-item")) || null));
  grid.addEventListener("pointerleave", () => (hovered = null));
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("[data-show]");
    if (b && b.dataset.show !== tab) choose(b.dataset.show);
  });
  shuffle.addEventListener("click", () => {
    cinema.setShuffled(!cinema.shuffled());
    mark();
  });
  root.querySelector("#picker-close").addEventListener("click", hide);

  function paint(cell, beat) {
    if (!mini.snap(cinema.place(cell.scene), beat)) return false;
    cell.ctx.drawImage(small, 0, 0);
    cell.ctx.canvas.classList.add("is-on");
    cell.done = true;
    return true;
  }

  // a few previews per frame, one after the other; the one below the mouse always
  function frame({ beat, position }) {
    if (!open) return;
    const moving = motionOn();
    mini.step(moving);
    const visible = cells.filter((c) => c.seen && c.stage);
    if (!visible.length) return;
    const fresh = visible.filter((c) => !c.done);
    const from = fresh.length ? fresh : moving ? visible : [];
    for (let i = 0; i < Math.min(2, from.length); i++) paint(from[turn++ % from.length], moving ? beat : 0.3);
    if (hovered?.stage && moving) paint(hovered, beat);
    for (const c of visible) c.stage.frame({ position, beat: 0, still: true });
  }

  return {
    show,
    hide,
    frame,
    isOpen: () => open,
    setColors: (a, b) => mini.setColors(a, b),
    // a new song while the window is open
    refresh() {
      for (const c of cells) {
        c.stage?.setTrack(cinema.track());
        c.stage?.setAround(...cinema.around());
      }
    },
  };
}
