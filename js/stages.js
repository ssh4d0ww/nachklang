// Stages: the ways the cinema mode can arrange a song. A layout is a piece of
// HTML; everything with data-f is filled in here, and css/cinema.css does the
// rest. All sizes depend on the box a stage is in, so the previews in
// js/picker.js are the real thing, only smaller.
import { motionOn, setTitle } from "./motion.js";
import { adjust } from "./adjust.js";

const REACH = 4; // covers on each side

// place, size and visibility of the covers in a row, by distance from the middle
const FAN = [
  { x: 0, k: 1, t: 0, o: 1 },
  { x: 92, k: 0.7, t: 16, o: 0.85 },
  { x: 153, k: 0.55, t: 22, o: 0.62 },
  { x: 201, k: 0.44, t: 26, o: 0.42 },
  { x: 240, k: 0.35, t: 28, o: 0.24 },
  { x: 268, k: 0.26, t: 30, o: 0 }, // comes from here, leaves to here
];

const badge = `<div class="sg-badge"><img data-f="cover" alt=""><span data-f="artist"></span></div>`;
const name = `<h2 class="sg-name" data-f="name"></h2>`;
const artist = `<p class="sg-artist" data-f="artist"></p>`;
const cover = `<img class="sg-cover" data-f="cover" data-play alt="">`;
const deck = `<div class="sg-deck" data-f="deck"></div>`;
const time = `<time class="sg-time" data-f="time"></time>`;
const date = `<span class="sg-date" data-f="date"></span>`;
const bar = `<i class="sg-bar"><b data-f="bar"></b></i>`;
const next = `<ol class="sg-next" data-f="next"></ol>`;
const text = `<div class="sg-text">${name}${artist}</div>`;

export const LAYOUTS = {
  covers: { label: "Covers", html: deck + text },
  glass: { label: "Glass cards", html: `<div class="sg-top">${date}${time}</div>${deck}<div class="sg-pill">${name}</div>` },
  strip: { label: "Film strip", html: `<div class="sg-film">${deck}</div>${text}` },
  orbit: { label: "Orbit", html: `<div class="sg-space">${deck}${cover}</div>${text}` },
  flight: { label: "Flight", html: badge + deck + name },
  magazine: { label: "Magazine", html: `${cover}<div class="sg-text"><i class="sg-dash"></i>${name}<hr>${artist}</div>` },
  record: { label: "Turntable", html: `<div class="sg-player"><div class="sg-vinyl"><i data-f="label"></i></div>${cover}${bar}</div>${text}` },
  video: { label: "Music video", html: `<i class="sg-blur" data-f="label"></i>${cover}${name}` },
  stage: { label: "Stage", html: `<div class="sg-top">${date}${time}</div><div class="sg-side"><b>Playing next</b>${next}</div><figure>${cover}<figcaption><b data-f="plain"></b><span data-f="artist"></span></figcaption></figure><p class="sg-words" data-f="words"></p>` },
  poster: { label: "Big words", html: `${badge}<p class="sg-words" data-f="words"></p>` },
  spot: { label: "Spotlight", html: badge + time + name },
  ambient: { label: "Ambient", html: `<div class="sg-top">${time}${date}</div><div class="sg-side"><i class="sg-cells" data-f="cells"></i><span class="sg-rest" data-f="rest"></span><b>Playing next</b>${next}</div><figure>${cover}<figcaption><b data-f="plain"></b><span data-f="artist"></span><div class="sg-line"><small data-f="now"></small>${bar}<small data-f="total"></small></div></figcaption></figure>${name}` },
  disc: { label: "Disc", html: `<div class="sg-disc"><i class="sg-wave"></i><i class="sg-wave"></i><i class="sg-wave"></i><svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="121"/><circle class="sg-ring" data-f="ring" cx="200" cy="200" r="121" pathLength="1"/><path id="" d="M 62 200 A 138 138 0 0 1 338 200"/><text data-f="arc"><textPath startOffset="50%"></textPath></text></svg>${cover}</div>${artist}` },
  clock: { label: "Big clock", html: `${badge}<div class="sg-clock"><time data-f="time"></time><time class="sg-fill" data-f="time"></time></div>${name}` },
  bubble: { label: "Messages", html: `${badge}<div class="sg-chat"><p class="sg-in" data-f="name"></p><p class="sg-in is-soft"><span data-f="album"></span></p><p class="sg-out">Next: <span data-f="soon"></span></p><p class="sg-in sg-dots"><i></i><i></i><i></i></p></div>` },
  gallery: { label: "Art gallery", html: `<i class="sg-lamp"></i><i class="sg-cone"></i><div class="sg-frame">${cover}</div><div class="sg-plate"><b data-f="plain"></b><span data-f="artist"></span><small data-f="album"></small><small class="sg-line"><span data-f="now"></span> / <span data-f="total"></span></small></div><i class="sg-floor"></i>` },
  list: { label: "Set list", html: `${badge}<div class="sg-set"><p class="sg-before" data-f="last"></p>${name}${next}</div>` },
  ticket: { label: "Ticket", html: `<div class="sg-ticket"><div class="sg-main">${cover}<div><small>Now playing</small><h2 class="sg-name" data-f="name"></h2><p class="sg-artist" data-f="artist"></p><dl><div><dt>Date</dt><dd data-f="date"></dd></div><div><dt>Time</dt><dd data-f="time"></dd></div><div><dt>Length</dt><dd data-f="total"></dd></div></dl>${bar}</div></div><div class="sg-stub"><i data-f="code"></i><span data-f="rest"></span></div></div>` },
  dial: { label: "Radio dial", html: `${badge}${name}<div class="sg-dial"><div class="sg-ticks" data-f="ticks"></div><i class="sg-needle"></i></div>` },
  lock: { label: "Lock screen", html: `<div class="sg-top">${date}${time}</div>${name}<div class="sg-card">${cover}<div><b data-f="plain"></b><span data-f="artist"></span>${bar}</div></div>` },
  marquee: { label: "Marquee", html: `<div class="sg-run" data-f="run"></div><div class="sg-run is-back" data-f="runArtist"></div>${cover}` },
  titles: { label: "Opening titles", html: `<small data-f="artist"></small>${name}<div class="sg-line">${bar}<small data-f="album"></small></div>` },
  plain: { label: "Title only", html: badge + name },
  road: { label: "On the road", html: badge + name },
  corner: { label: "Corner", html: `${cover}${text}` },
};

// A place and a layout that go well together. "look" is the look of the player,
// it shines through behind the layout.
export const STYLES = {
  covers: ["Covers", "look", "covers"],
  magazine: ["Magazine", "look", "magazine"],
  video: ["Music video", "look", "video"],
  stage: ["Stage", "orbs", "stage"],
  poster: ["Big words", "look", "poster"],
  spot: ["Spotlight", "beams", "spot"],
  glass: ["Glass cards", "look", "glass"],
  ambient: ["Ambient", "look", "ambient"],
  disc: ["Disc", "look", "disc"],
  orbit: ["Orbit", "look", "orbit"],
  flight: ["Flight", "look", "flight"],
  clock: ["Big clock", "look", "clock"],
  tunnel: ["Tunnel", "tunnel", "spot"],
  bubble: ["Messages", "look", "bubble"],
  gallery: ["Art gallery", "look", "gallery"],
  record: ["Turntable", "look", "record"],
  list: ["Set list", "look", "list"],
  ticket: ["Ticket", "look", "ticket"],
  dial: ["Radio dial", "look", "dial"],
  lock: ["Lock screen", "look", "lock"],
  strip: ["Film strip", "look", "strip"],
  marquee: ["Marquee", "look", "marquee"],
  neon: ["Neon street", "neon", "corner"],
  highway: ["Night drive", "highway", "road"],
  glasspane: ["Rain on glass", "glass", "plain"],
  sea: ["Open sea", "sea", "plain"],
  peaks: ["First light", "peaks", "plain"],
  forest: ["Snowfall", "forest", "plain"],
  deep: ["Below the surface", "deep", "plain"],
  titles: ["Opening titles", "velvet", "titles"],
  earth: ["Sunrise in orbit", "earth", "plain"],
  hole: ["Event horizon", "hole", "plain"],
  nebula: ["Star nursery", "nebula", "plain"],
  planet: ["Rings", "planet", "plain"],
  milky: ["Milky Way", "milky", "plain"],
  aurora: ["Northern lights", "aurora", "plain"],
  stars: ["Star flight", "stars", "plain"],
  ridges: ["Ridges", "ridges", "covers"],
  galaxy: ["Galaxy", "galaxy", "orbit"],
};

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

let arcs = 0;

// preview: small and without animated letters
export function createStage(box, { preview = false } = {}) {
  const root = document.createElement("div");
  root.className = "sg";
  box.append(root);

  let layout = null;
  let track = null;
  let around = { before: [], after: [] };
  let fields = {}; // name of the field -> elements
  let second = -1;
  let ratio = -1;
  const cards = new Map(); // track id -> img in the deck

  const each = (key, fn) => (fields[key] || []).forEach(fn);
  const write = (key, value) => each(key, (el) => (el.textContent = value));

  function set(name) {
    if (!LAYOUTS[name] || name === layout) return;
    layout = name;
    root.dataset.sg = name;
    root.innerHTML = LAYOUTS[name].html;
    fields = {};
    for (const el of root.querySelectorAll("[data-f]")) (fields[el.dataset.f] ||= []).push(el);
    cards.clear();
    second = ratio = -1;
    paintTrack(true);
    paintAround();
  }

  // ------------------------------------------------------------
  // The song
  // ------------------------------------------------------------

  function setTrack(t) {
    if (t?.id === track?.id && t?.cover === track?.cover) return;
    track = t;
    second = ratio = -1;
    paintTrack(false);
  }

  function paintTrack(first) {
    const title = track?.name || "Nothing playing";
    const by = track?.artists || "";
    // long titles get smaller letters
    root.style.setProperty("--fit", String(Math.max(0.54, Math.min(1, Math.sqrt(16 / title.length)))));
    // and a single long word has to fit as well
    const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
    root.style.setProperty("--fit-word", String(Math.max(0.3, Math.min(1, 8.5 / longest))));
    each("name", (el) => {
      if (preview || first || el.closest(".sg-ticket")) el.textContent = title;
      else setTitle(el, title);
      el.dataset.text = title;
    });
    write("plain", title);
    write("artist", by);
    write("album", track?.album || "");
    each("cover", (el) => {
      el.hidden = !track?.cover;
      if (!track?.cover || el.src === track.cover) return;
      el.src = track.cover;
      if (!first && !preview && motionOn()) el.animate([{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }], { duration: 620, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    });
    each("label", (el) => (el.style.backgroundImage = track?.cover ? `url("${track.cover}")` : ""));
    each("words", (el) => {
      el.replaceChildren(
        ...title.split(/\s+/).flatMap((w, i) => {
          const s = document.createElement("span");
          s.textContent = w;
          s.style.animationDelay = `${i * 70}ms`;
          return [s, " "];
        })
      );
    });
    for (const [key, value] of [["run", title], ["runArtist", by || title]]) {
      each(key, (el) => {
        const half = document.createElement("span");
        half.textContent = `${value}   `.repeat(Math.max(2, Math.ceil(44 / (value.length + 3))));
        el.replaceChildren(half, half.cloneNode(true));
      });
    }
    each("arc", (el) => {
      const path = el.parentNode.querySelector("path");
      path.id ||= `sg-arc-${++arcs}`;
      const line = el.firstElementChild;
      line.setAttribute("href", `#${path.id}`);
      line.textContent = title.length > 44 ? `${title.slice(0, 43)}…` : title;
      el.style.fontSize = `${Math.min(31, 660 / Math.min(44, title.length))}px`;
    });
    each("code", (el) => (el.style.backgroundImage = bars(track?.id || "nachklang")));
    each("ticks", (el) => {
      const all = Math.ceil((track?.duration || 0) / 10000);
      el.replaceChildren(
        ...Array.from({ length: all + 1 }, (_, i) => {
          const m = document.createElement("span");
          const label = document.createElement("small");
          label.textContent = clock(i * 10000);
          m.append(label);
          return m;
        })
      );
    });
  }

  // a pattern of bars that belongs to this song
  function bars(id) {
    const stops = [];
    let x = 0;
    for (let i = 0; x < 100; i++) {
      const c = id.charCodeAt(i % id.length) * (i + 3);
      const [a, b] = [x + 1 + (c % 4) * 0.8, x + 2.2 + (c % 4) * 0.8 + ((c >> 3) % 3)];
      stops.push(`#17121d ${x}% ${a}%, transparent ${a}% ${b}%`);
      x = b;
    }
    return `linear-gradient(90deg, ${stops.join(", ")})`;
  }

  // ------------------------------------------------------------
  // What was played before and what comes next
  // ------------------------------------------------------------

  // lists of { id, name, artists, cover }, the closest one first
  function setAround(before, after) {
    around = { before: before.filter(Boolean), after: after.filter(Boolean) };
    paintAround();
  }

  function paintAround() {
    const { before, after } = around;
    write("soon", after[0]?.name || "a surprise");
    write("last", before[0]?.name || "");
    each("next", (list) => {
      list.replaceChildren(
        ...after.slice(0, 5).map((t, i) => {
          const li = document.createElement("li");
          li.dataset.jump = i + 1;
          const img = document.createElement("img");
          img.alt = "";
          if (t.cover) img.src = t.cover;
          const [a, b] = [document.createElement("b"), document.createElement("span")];
          a.textContent = t.name;
          b.textContent = t.artists || "";
          li.append(img, a, b);
          return li;
        })
      );
    });
    each("deck", (row) => paintDeck(row, before, after));
  }

  function place(node, slot) {
    const f = FAN[Math.min(Math.abs(slot), FAN.length - 1)];
    const sign = Math.sign(slot);
    node.dataset.slot = slot;
    const i = slot > 0 ? slot : REACH - slot; // 1 to 8, for layouts without a middle
    for (const [k, v] of [["s", slot], ["a", Math.abs(slot)], ["i", i], ["x", sign * f.x], ["k", f.k], ["t", -sign * f.t], ["o", f.o]]) node.style.setProperty(`--${k}`, v);
  }

  function paintDeck(row, before, after) {
    const slots = new Map(); // a track only appears once, as close as possible
    const add = (t, slot) => t?.cover && !slots.has(t.id) && slots.set(t.id, { t, slot });
    add(track, 0);
    let [l, r] = [0, 0];
    for (const t of after) if (r < REACH && t.cover && !slots.has(t.id)) add(t, ++r);
    for (const t of before) if (l < REACH && t.cover && !slots.has(t.id)) add(t, -++l);

    for (const [id, node] of cards) {
      if (slots.has(id)) continue;
      cards.delete(id);
      place(node, (Math.sign(Number(node.dataset.slot)) || -1) * (REACH + 1));
      node.style.scale = "";
      setTimeout(() => node.remove(), 750);
    }
    for (const [id, { t, slot }] of slots) {
      let node = cards.get(id);
      if (!node) {
        node = document.createElement("img");
        node.alt = "";
        node.src = t.cover;
        place(node, (Math.sign(slot) || 1) * (REACH + 1));
        row.append(node);
        cards.set(id, node);
        if (!preview) void node.offsetWidth; // so that it glides in
      }
      place(node, slot);
      if (slot) node.style.scale = "";
    }
  }

  // ------------------------------------------------------------

  // every frame; position in milliseconds
  function frame({ position = 0, beat = 0, still = false }) {
    const total = track?.duration || 0;
    const s = Math.floor(position / 1000);
    if (s !== second) {
      second = s;
      const now = new Date();
      write("time", now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }));
      write("date", now.toLocaleDateString("en", { month: "long", day: "numeric" }));
      write("now", clock(position));
      write("total", clock(total));
      write("rest", `-${clock(total - position)}`);
    }
    const r = total ? Math.min(1, position / total) : 0;
    if (Math.abs(r - ratio) > 0.0007 || ratio < 0) {
      ratio = r;
      root.style.setProperty("--p", r.toFixed(4));
    }
    each("ticks", (el) => (el.style.transform = `translateX(${(-position / 10000).toFixed(3)}em)`));
    if (!still) {
      const k = adjust.cover ? (1 + (beat * 0.022 * adjust.music) / 100).toFixed(4) : "";
      const middle = cards.get(track?.id);
      if (middle && layout !== "orbit" && layout !== "flight") middle.style.scale = k;
      if (layout !== "marquee") each("cover", (el) => el.classList.contains("sg-cover") && (el.style.scale = k));
    }
  }

  return { set, setTrack, setAround, frame, root, layout: () => layout };
}
