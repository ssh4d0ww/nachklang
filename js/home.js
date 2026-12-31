// Home screen: a greeting with the current track, colorful shortcuts to the
// library and the recently played tracks.
import { icon } from "./icons.js";
import { coverTint } from "./color.js";
import { pickImage } from "./library.js";
import { flipTo, motionOn, setTitle } from "./motion.js";
import { glide } from "./ui.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const MAX_CARDS = 12;
const FILTERS = [["all", "All"], ["playlist", "Playlists"], ["album", "Albums"], ["show", "Podcasts"]];

const preload = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = resolve;
    img.src = url;
  });

export function greeting(hour, name = "") {
  const who = name ? `, ${name}` : "";
  if (hour >= 5 && hour < 12) return `Good morning${who}`;
  if (hour >= 12 && hour < 18) return `Good afternoon${who}`;
  if (hour >= 18 && hour < 23) return `Good evening${who}`;
  return `Still up${who}?`;
}

export function createHome(ctx) {
  const el = {
    greeting: $("#greeting"),
    title: $("#hero-title"),
    artist: $("#hero-artist"),
    play: $("#hero-play"),
    cover: $("#hero-cover"),
    img: $("#hero-img"),
    strip: $("#week-strip"),
    filter: $("#lib-filter"),
    cards: $("#cards"),
    shelf: $("#shelf"),
    recent: $("#recent-section"),
  };

  let name = "";
  let contextUri = null;
  let recentContext = new Map();
  const tints = new Map(); // image url -> "r g b" or null

  function greet() {
    const text = greeting(new Date().getHours(), name);
    if (el.greeting.textContent === text) return;
    el.greeting.textContent = text;
    shine();
  }

  // a glint of light runs through the greeting once
  function shine() {
    if (motionOn()) el.greeting.animate([{ backgroundPosition: "120% 0" }, { backgroundPosition: "-60% 0" }], { duration: 1900, delay: 250, easing: "cubic-bezier(0.4, 0, 0.3, 1)" });
  }

  function setName(n) {
    name = n;
    greet();
  }

  function reset() {
    name = "";
    contextUri = null;
    greet();
    el.cards.innerHTML = Array.from({ length: 6 }, () => `<div class="card skeleton"><span class="thumb"></span><span class="row-text"><div class="bar" style="width:55%"></div><div class="bar" style="width:30%"></div></span></div>`).join("");
    el.shelf.innerHTML = "";
    el.recent.hidden = true;
  }

  // called on every render of the player
  function setState(s) {
    const has = !!s?.id;
    setTitle(el.title, has ? s.name : "Nothing playing");
    el.artist.textContent = has ? s.artists : s?.device ? `Ready on ${s.device.name}` : "Start Spotify or pick a device.";
    el.play.textContent = !has ? "Choose device" : s.playing ? "Pause" : "Play";
    const url = has ? s.cover : "";
    if ((el.img.dataset.src || "") !== url) {
      el.img.dataset.src = url;
      if (url) {
        preload(url).then(() => el.img.dataset.src === url && flipTo(el.img, url));
        shine();
      }
      else el.img.removeAttribute("src");
    }
    contextUri = s?.contextUri || null;
    markCurrent();
  }

  // which card is the current playback coming from?
  function markCurrent() {
    for (const card of el.cards.querySelectorAll(".card[data-kind]")) {
      const { kind, id } = card.dataset;
      const on = !!contextUri && (kind === "liked" ? contextUri.endsWith(":collection") : contextUri === `spotify:${kind}:${id}`);
      card.classList.toggle("is-current", on);
    }
  }

  function card({ kind, id = "", img, title, sub }) {
    return `<div class="card" data-kind="${kind}" data-id="${esc(id)}"${img ? ` data-img="${esc(img)}"` : ""}>
      <button class="card-open">
        ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb${kind === "liked" ? " liked-thumb" : ""}">${kind === "liked" ? icon("heartFilled") : ""}</span>`}
        <span class="row-text"><span class="row-title">${esc(title)}</span><span class="row-sub">${esc(sub)}</span></span>
      </button>
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
      <button class="card-play" aria-label="Play ${esc(title)}"><span class="card-ic-play">${icon("play")}</span><span class="card-ic-pause">${icon("pause")}</span></button>
    </div>`;
  }

  let library = []; // everything that can become a card
  let filter = "all";

  function setLibrary({ playlists, albums, shows, likedTotal }) {
    library = [
      { kind: "liked", title: "Liked Songs", sub: `${likedTotal} songs` },
      ...playlists.map((p) => ({ kind: "playlist", id: p.id, img: pickImage(p.images, 120), title: p.name, sub: p.owner?.display_name || "Playlist" })),
      ...albums.map((a) => ({ kind: "album", id: a.id, img: pickImage(a.images, 120), title: a.name, sub: (a.artists || []).map((x) => x.name).join(", ") })),
      ...shows.map((p) => ({ kind: "show", id: p.id, img: pickImage(p.images, 120), title: p.name, sub: p.publisher || "Podcast" })),
    ];
    const has = (k) => k === "all" || library.some((x) => x.kind === k);
    if (!has(filter)) filter = "all";
    el.filter.innerHTML = FILTERS.filter(([k]) => has(k)).map(([k, l]) => `<button data-filter="${k}" aria-pressed="${k === filter}">${l}</button>`).join("");
    el.filter.hidden = el.filter.children.length < 3;
    glide(el.filter, "filter");
    // the cards pop in one after another, but only the first time
    showCards(!!el.cards.querySelector(".skeleton"));
  }

  function showCards(enter) {
    const list = library.filter((x) => filter === "all" || x.kind === filter || (filter === "playlist" && x.kind === "liked"));
    // podcasts are at the end of the list, but should not be missing
    const some = filter === "all" ? [...list.filter((x) => x.kind !== "show").slice(0, MAX_CARDS - Math.min(2, list.filter((x) => x.kind === "show").length)), ...list.filter((x) => x.kind === "show")] : list;
    el.cards.classList.toggle("is-entering", enter);
    el.cards.innerHTML = some.slice(0, filter === "all" ? MAX_CARDS : 24).map(card).join("");
    [...el.cards.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 12)));
    entered(el.cards);
    markCurrent();
    for (const node of el.cards.querySelectorAll(".card[data-img]")) paint(node, node.dataset.img);
  }

  function setStrip(html) {
    if (el.strip.innerHTML !== html) el.strip.innerHTML = html;
    el.strip.hidden = !html;
  }

  // give a card the color of its own cover
  async function paint(node, url) {
    if (!tints.has(url)) {
      const rgb = await coverTint(url);
      tints.set(url, rgb ? rgb.join(" ") : null);
    }
    const c = tints.get(url);
    if (c) node.style.setProperty("--c", c);
  }

  // otherwise everything would pop in again whenever the home screen comes back
  const entered = (node) => setTimeout(() => node.classList.remove("is-entering"), 1400);

  function setRecent(items) {
    const seen = new Set();
    const list = items.filter((i) => i.track?.uri && !seen.has(i.track.uri) && seen.add(i.track.uri)).slice(0, 12);
    recentContext = new Map(list.map((i) => [i.track.uri, i.context]));
    el.shelf.classList.toggle("is-entering", el.recent.hidden);
    el.recent.hidden = !list.length;
    el.shelf.innerHTML = list
      .map(({ track: t }, i) => {
        const img = pickImage(t.album?.images || t.images || t.show?.images, 300);
        return `<button class="tile" data-uri="${esc(t.uri)}" style="--i:${i}">
          ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb"></span>`}
          <span class="row-title">${esc(t.name)}</span>
          <span class="row-sub">${esc((t.artists || []).map((a) => a.name).join(", ") || t.show?.name)}</span>
        </button>`;
      })
      .join("");
    entered(el.shelf);
  }

  el.cards.addEventListener("click", (e) => {
    const node = e.target.closest(".card[data-kind]");
    if (!node) return;
    const { kind, id } = node.dataset;
    // podcasts have no page of their own, they simply play
    if (!e.target.closest(".card-play") && kind !== "show") return ctx.open(kind, id, node);
    if (node.classList.contains("is-current")) return ctx.togglePlay();
    ctx.playEntity(kind, id);
  });
  el.filter.addEventListener("click", (e) => {
    const next = e.target.closest("[data-filter]")?.dataset.filter;
    if (!next || next === filter) return;
    filter = next;
    for (const b of el.filter.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.filter === next));
    glide(el.filter, "filter");
    showCards(true);
  });
  el.strip.addEventListener("click", ctx.openStats);
  el.shelf.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) ctx.playRecent(tile.dataset.uri, recentContext.get(tile.dataset.uri));
  });
  el.play.addEventListener("click", ctx.togglePlay);
  el.cover.addEventListener("click", () => ctx.openPlayer(el.img));
  $("#hero-shuffle").addEventListener("click", () => ctx.playEntity("liked", "", true));

  // where a cover lands when you go back to the home screen
  function cardCover(kind, id) {
    const node = [...el.cards.querySelectorAll(".card[data-kind]")].find((c) => c.dataset.kind === kind && c.dataset.id === (id || ""));
    return node?.querySelector("img, .thumb");
  }

  greet();
  return { cardCover, greet, setName, setState, setLibrary, setRecent, setStrip, reset };
}
