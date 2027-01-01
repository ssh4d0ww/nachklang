// Home screen: a greeting with the current track, colorful shortcuts to the
// library and the recently played tracks.
import { sync } from "./stats.js";
import { icon } from "./icons.js";
import { coverTint } from "./color.js";
import { pickImage } from "./library.js";
import { DJ, DJ_URI } from "./links.js";
import { flipTo, motionOn, setTitle } from "./motion.js";
import { glide } from "./ui.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const MAX_CARDS = 10;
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
    from: $("#hero-from"),
    artist: $("#hero-artist"),
    play: $("#hero-play"),
    cover: $("#hero-cover"),
    img: $("#hero-img"),
    strip: $("#week-strip"),
    filter: $("#lib-filter"),
    cards: $("#cards"),
    recent: $("#recent"),
    mixes: $("#mixes"),
    own: $("#own"),
    news: $("#news"),
    loved: $("#loved"),
    stars: $("#stars"),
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
    $("#mixes-title").textContent = n ? `Made for ${n}` : "Made for you";
    greet();
  }

  function reset() {
    name = "";
    contextUri = null;
    greet();
    el.cards.innerHTML = Array.from({ length: 6 }, () => `<div class="card skeleton"><span class="thumb"></span><span class="row-text"><div class="bar" style="width:55%"></div><div class="bar" style="width:30%"></div></span></div>`).join("");
    library = [];
    for (const box of [el.recent, el.mixes, el.own, el.news, el.loved, el.stars]) shelf(box, []);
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
    for (const card of document.querySelectorAll("#home [data-kind]")) {
      const { kind, id } = card.dataset;
      const on = !!contextUri && (kind === "liked" ? contextUri.endsWith(":collection") : contextUri === `spotify:${kind}:${id}`);
      card.classList.toggle("is-current", on);
    }
  }

  function card({ kind, id = "", img, title, sub, pinned }) {
    return `<div class="card" data-kind="${kind}" data-id="${esc(id)}"${img ? ` data-img="${esc(img)}"` : ""}>
      <button class="card-open">
        ${id === DJ ? `<span class="thumb dj-thumb"><i></i></span>` : img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb${kind === "liked" ? " liked-thumb" : ""}">${kind === "liked" ? icon("heartFilled") : ""}</span>`}
        <span class="row-text"><span class="row-title">${esc(title)}</span><span class="row-sub">${pinned ? icon("pin", "pin") : ""}${esc(sub)}</span></span>
      </button>
      <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
      <button class="card-play" aria-label="Play ${esc(title)}"><span class="card-ic-play">${icon("play")}</span><span class="card-ic-pause">${icon("pause")}</span></button>
    </div>`;
  }

  let library = []; // everything that can become a card
  let filter = "all";
  let shown = ""; // the cards as they are now

  // score: how much something matters right now (js/taste.js)
  function setLibrary({ items, likedTotal, artists, score }) {
    const rank = new Map(items.map((x) => [x, score(x)]));
    items = [...items].sort((a, b) => !!b.pinned - !!a.pinned || (a.pinned ? 0 : rank.get(b) - rank.get(a)));
    library = [{ kind: "liked", title: "Liked Songs", sub: `${likedTotal} songs` }, ...items.filter((x) => x.kind !== "artist").map((x) => ({ ...x, sub: x.by || (x.kind === "show" ? "Podcast" : "Playlist") }))];
    const has = (k) => k === "all" || library.some((x) => x.kind === k);
    if (!has(filter)) filter = "all";
    el.filter.innerHTML = FILTERS.filter(([k]) => has(k)).map(([k, l]) => `<button data-filter="${k}" aria-pressed="${k === filter}">${l}</button>`).join("");
    el.filter.hidden = el.filter.children.length < 3;
    glide(el.filter, "filter");
    // the cards pop in one after another, but only the first time
    showCards(!!el.cards.querySelector(".skeleton"));
    shelf(el.own, artists.slice(0, 8).map((a) => ({ kind: "mix", id: a.id, img: pickImage(a.images, 300), title: `${a.name} Mix`, sub: "Favorites and new songs", tag: a.name })));
    shelf(el.stars, artists.map((a) => ({ kind: "artist", id: a.id, img: pickImage(a.images, 300), title: a.name, sub: "Artist" })));
  }

  function showCards(enter) {
    const list = library.filter((x) => filter === "all" || x.kind === filter || (filter === "playlist" && x.kind === "liked"));
    const html = list.slice(0, filter === "all" ? MAX_CARDS : 24).map(card).join("");
    if (html === shown && !enter) return;
    shown = html;
    el.cards.classList.toggle("is-entering", enter);
    el.cards.innerHTML = html;
    [...el.cards.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 12)));
    entered(el.cards);
    markCurrent();
    tint(el.cards);
  }

  function setStrip(html) {
    if (!el.strip.children.length || !html) el.strip.innerHTML = html;
    else sync(el.strip, `<div>${html}</div>`);
    el.strip.hidden = !html;
  }

  const tint = (box) => {
    for (const node of box.querySelectorAll("[data-img]")) paint(node, node.dataset.img);
  };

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

  // a row of covers that slides sideways; without anything in it, it is hidden
  function shelf(box, list) {
    const section = box.closest(".shelf-box");
    const html = list.map((x, i) => {
      const image = x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : `<span class="thumb"></span>`;
      const cover = x.tag ? `<span class="mix-cover">${image}<b>${esc(x.tag)}</b></span>` : image;
      const text = `<span class="row-title">${esc(x.title)}</span><span class="row-sub">${esc(x.sub)}</span>`;
      const about = `class="tile${x.kind === "artist" ? " is-round" : ""}" style="--i:${i}"${x.img ? ` data-img="${esc(x.img)}"` : ""}`;
      if (x.href) return `<a ${about} href="${esc(x.href)}">${x.art || cover}${text}</a>`;
      return `<button ${about} ${x.uri ? `data-uri="${esc(x.uri)}"` : `data-kind="${x.kind}" data-id="${esc(x.id)}"`}>${cover}${text}</button>`;
    }).join("");
    if (box.dataset.shown === html) return;
    box.dataset.shown = html;
    box.classList.toggle("is-entering", section.hidden);
    section.hidden = !list.length;
    box.innerHTML = html;
    entered(box);
    markCurrent();
    tint(box);
  }

  const songTile = (t) => ({ uri: t.uri, img: pickImage(t.album?.images || t.images || t.show?.images, 300), title: t.name, sub: (t.artists || []).map((a) => a.name).join(", ") || t.show?.name });

  function setRecent(items) {
    const seen = new Set();
    const list = items.filter((i) => i.track?.uri && !seen.has(i.track.uri) && seen.add(i.track.uri)).slice(0, 16);
    recentContext = new Map(list.map((i) => [i.track.uri, i.context]));
    shelf(el.recent, list.map((i) => songTile(i.track)));
  }

  // playlists that Spotify made. The DJ only talks inside Spotify's own app.
  function setMixes(list) {
    const dj = { href: DJ_URI, title: "DJ", sub: "Your music, with a host", art: `<span class="thumb dj-thumb"><i></i></span>` };
    shelf(el.mixes, [...list.filter((p) => p.spotify && p.id !== DJ).slice(0, 20).map((p) => ({ kind: "playlist", id: p.id, img: p.img, title: p.name, sub: "Made by Spotify" })), dj]);
  }

  const setNews = (albums) => shelf(el.news, albums.map((a) => ({ kind: "album", id: a.id, img: pickImage(a.images, 300), title: a.name, sub: (a.artists || []).map((x) => x.name).join(", ") })));

  let loved = [];
  function setLoved(tracks) {
    loved = tracks;
    shelf(el.loved, tracks.map(songTile));
  }

  el.cards.addEventListener("click", (e) => {
    const node = e.target.closest(".card[data-kind]");
    if (!node) return;
    const { kind, id } = node.dataset;
    if (!e.target.closest(".card-play")) return ctx.open(kind, id, node);
    if (node.classList.contains("is-current")) return ctx.togglePlay();
    if (id === DJ) return ctx.open(kind, id, node);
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
  el.recent.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) ctx.playRecent(tile.dataset.uri, recentContext.get(tile.dataset.uri));
  });
  el.loved.addEventListener("click", (e) => {
    const tile = e.target.closest(".tile");
    if (tile) ctx.playList(loved.map((t) => t.uri), loved.findIndex((t) => t.uri === tile.dataset.uri));
  });
  for (const box of [el.mixes, el.own, el.news, el.stars]) {
    box.addEventListener("click", (e) => {
      if (e.target.closest("a.tile")) return ctx.openDj(e);
      const tile = e.target.closest(".tile[data-kind]");
      if (tile) ctx.open(tile.dataset.kind, tile.dataset.id, tile);
    });
  }
  // the arrows next to a title slide by almost one screen
  $("#home").addEventListener("click", (e) => {
    const by = e.target.closest("[data-slide]");
    const box = by?.closest(".shelf-box").querySelector(".shelf");
    box?.scrollBy({ left: Number(by.dataset.slide) * box.clientWidth * 0.85, behavior: motionOn() ? "smooth" : "auto" });
  });
  el.play.addEventListener("click", ctx.togglePlay);
  el.cover.addEventListener("click", () => ctx.openPlayer(el.img));

  // where a cover lands when you go back to the home screen
  function cardCover(kind, id) {
    const node = [...document.querySelectorAll("#home [data-kind]")].find((c) => c.dataset.kind === kind && c.dataset.id === (id || ""));
    return node?.querySelector("img, .thumb");
  }

  greet();
  return { tint, cardCover, greet, setName, setState, setLibrary, setRecent, setMixes, setNews, setLoved, setStrip, reset };
}
