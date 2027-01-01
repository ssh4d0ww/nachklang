// Library and search: Liked Songs, playlists, albums, artists.
// The overview list lives in the sidebar. Search results and detail views open
// in the main area; they live on a stack and "Back" pops the top one. An empty
// stack means the home screen is showing.
import { glide } from "./ui.js";
import { icon } from "./icons.js";
import { fly, landed } from "./motion.js";
import { showPlaylist } from "./embed.js";
import { DJ, DJ_URI, parseLink } from "./links.js";
import { store } from "./store.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function fmt(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function pickImage(images, want) {
  if (!images?.length) return "";
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  return (sorted.find((i) => (i.width || 0) >= want) || sorted[sorted.length - 1]).url;
}

const artistNames = (t) => (t?.artists || []).map((a) => a.name).join(", ");
const trackImages = (t) => (t?.type === "episode" ? t.images || t.show?.images : t?.album?.images) || [];
const countOf = (pl) => pl?.items?.total ?? pl?.tracks?.total;
// since February 2026 playlist entries use "item" instead of "track"
const entryTrack = (e) => e?.item || e?.track || null;

const skeleton = (n = 6) =>
  Array.from({ length: n }, () => `<li><div class="row skeleton"><span class="thumb"></span><span class="row-text"><div class="bar" style="width:62%"></div><div class="bar" style="width:36%"></div></span></div></li>`).join("");

export function createLibrary(ctx) {
  const list = document.querySelector("#lib"); // overview in the sidebar
  const root = document.querySelector("#page"); // main area
  const input = document.querySelector("#search");
  const clearBtn = document.querySelector("#search-clear");

  let stack = [];
  let names = new Map(); // uri -> title, for "playing from ..."
  let ahead = []; // where "forward" leads after going back
  let home = null; // { playlists, albums, liked, shows, artists, me, at }
  let chip = ""; // only this kind in the sidebar
  let find = ""; // text in the field above the list
  let sort = store.get("nk.libSort") || "recent";
  let pins = (store.get("nk.pins") || "").split(",").filter(Boolean); // "kind:id"
  let cells = store.get("nk.libGrid") !== "no"; // the large view: covers or a list
  const dead = new Set(); // playlists whose window at Spotify does not answer
  let me = null;
  let searchTimer = null;
  let token = 0;
  let listToken = 0;

  const top = () => stack[stack.length - 1];

  async function getMe() {
    if (!me) me = await ctx.api().me().catch(() => ({}));
    return me;
  }

  // ------------------------------------------------------------
  // Public functions
  // ------------------------------------------------------------

  // load (or refresh) the overview
  function show() {
    if (home && Date.now() - home.at > 5 * 60000) home = null;
    return renderOverview();
  }

  function reset() {
    stack = [];
    ahead = [];
    home = null;
    me = null;
    input.value = "";
    clearBtn.hidden = true;
    list.innerHTML = "";
    root.innerHTML = "";
    token++;
    listToken++;
  }

  // `source` is the clicked row or card: its cover flies into the new view
  function open(kind, id, source, fresh = false) {
    if (id === DJ) return openDj();
    const cover = source?.querySelector("img, .thumb");
    const view = {
      kind, id, meta: kind === "playlist" ? findPlaylist(id) : null,
      preview: { image: cover?.currentSrc || "", title: source?.querySelector(".row-title")?.textContent || "" },
    };
    fly(cover, () => {
      if (fresh) {
        stack = [];
        input.value = "";
        clearBtn.hidden = true;
      }
      push(view);
    }, () => root.querySelector(".detail-cover"));
  }

  function back() {
    const view = top();
    fly(root.querySelector(".detail-cover"), () => {
      ahead.push(stack.pop());
      if (stack.length) render();
      else goHome(true);
    }, () => (stack.length ? root.querySelector(`[data-open="${CSS.escape(`${view.kind}:${view.id}`)}"] img`) : ctx.cardCover(view.kind, view.id)));
  }

  function forward() {
    if (!ahead.length) return;
    stack.push(ahead.pop());
    render();
  }

  // back to the home screen
  function goHome(keep = false) {
    if (keep !== true) ahead = [];
    stack = [];
    input.value = "";
    clearBtn.hidden = true;
    render();
  }

  // play something without opening it first
  async function playEntity(kind, id, shuffle = false) {
    const view = { kind, id, uri: `spotify:${kind}:${id}` };
    try {
      if (kind === "liked" || kind === "mix") await loadDetail(view);
    } catch (e) {
      return ctx.handleError(e);
    }
    return playFrom(view, null, shuffle);
  }

  // ------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------

  function render() {
    const view = top();
    const t = ++token;
    ctx.viewChanged(!!view, { back: !!view, forward: ahead.length > 0 });
    if (!view) {
      root.innerHTML = "";
      return;
    }
    if (view.kind === "search") return renderSearch(view, t);
    if (view.kind === "stats") return renderStats(view, t);
    if (view.kind === "settings") {
      root.innerHTML = backBar();
      root.append(ctx.settings());
      return;
    }
    if (view.kind === "dj") return renderDj(view, t);
    if (view.kind === "library") return renderLibrary(view, t);
    return renderDetail(view, t);
  }

  // The DJ: the API can neither start it nor describe it, but it sees what is
  // playing and what comes next, and it can move the DJ to this device.
  async function renderDj(view, t) {
    const dj = ctx.dj();
    const main = !dj.on
      ? `<a class="btn-pill primary" href="${DJ_URI}" data-action="dj">${icon("play")}<span>Start the DJ</span></a>`
      : dj.here
        ? `<button class="btn-pill primary" data-action="toggle">${icon(dj.playing ? "pause" : "play")}<span>${dj.playing ? "Pause" : "Play"}</span></button>`
        : `<button class="btn-pill primary" data-action="dj-here">${icon("device")}<span>Play in Nachklang</span></button>`;
    const note = !dj.on
      ? "The DJ can only be started by Spotify itself. As soon as it plays, Nachklang brings the music over here."
      : dj.talking ? "The DJ is talking…" : dj.here ? "" : `Playing on ${esc(dj.device)}.`;
    const paint = (songs) => {
      root.innerHTML = `${backBar()}
        <div class="detail-head"><span class="thumb detail-cover dj-thumb${dj.talking ? " is-talking" : ""}"><i></i></span>
          <div class="detail-text"><div class="detail-kind">Made by Spotify</div><h3>DJ</h3><p>${dj.on ? "On air" : "Your music, with a host"}</p></div></div>
        <div class="detail-actions">${main}</div>
        ${note ? `<p class="notice">${note}</p>` : ""}
        <ul class="track-list">${songs}</ul>`;
      ctx.highlight();
    };
    if (!root.querySelector(".dj-thumb")) paint("");
    const q = dj.on ? await ctx.api().queue().catch(() => null) : null;
    if (done(t)) return;
    const next = (q?.queue || []).filter((x) => x?.uri && x.uri !== q.currently_playing?.uri);
    view.tracks = [q?.currently_playing, ...next].filter(Boolean);
    const first = q?.currently_playing ? 1 : 0;
    paint(view.tracks.map((x, i) => (i === first ? `<li class="list-label">Up next</li>` : i < first ? `<li class="list-label">Now playing</li>` : "") + trackRow(x, i)).join(""));
  }

  const done = (t) => t !== token;

  function entityRow({ open, img, title, sub, round = false, chevron = true, pinned = false }) {
    const dj = open === `playlist:${DJ}`;
    return `<li><button class="row" data-open="${esc(open)}">
      ${dj ? `<span class="thumb dj-thumb"><i></i></span>` : img ? `<img class="${round ? "round" : ""}" src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb${round ? " round" : ""}"></span>`}
      <span class="row-text"><div class="row-title">${esc(title)}</div><div class="row-sub">${pinned ? icon("pin", "pin") : ""}${esc(sub)}</div></span>
      ${chevron ? `<span class="row-chev">${icon("chevron")}</span>` : ""}
    </button></li>`;
  }

  function trackRow(t, i, { number = false } = {}) {
    const img = pickImage(trackImages(t), 120);
    const lead = number
      ? `<span class="thumb num">${t.track_number || i + 1}</span>`
      : img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb"></span>`;
    return `<li class="row-wrap">
      <button class="row" data-play="${i}" data-uri="${esc(t.uri)}">
        ${lead}
        <span class="row-text"><div class="row-title">${esc(t.name)}</div><div class="row-sub">${t.explicit ? `<i class="explicit" title="Explicit">E</i>` : ""}${esc(t.type === "episode" ? t.show?.name : artistNames(t))}</div></span>
        ${t.album?.name ? `<span class="row-album">${esc(t.album.name)}</span>` : ""}
        <span class="row-meta">${fmt(t.duration_ms)}</span>
      </button>
      <button class="icon-btn row-add" data-queue="${esc(t.uri)}" aria-label="Add to queue">${icon("plus")}</button>
    </li>`;
  }

  const playlistRow = (pl) =>
    entityRow({ open: `playlist:${pl.id}`, img: pickImage(pl.images, 120), title: pl.name, sub: `Playlist · ${pl.owner?.display_name || ""}` });
  const albumRow = (al) =>
    entityRow({ open: `album:${al.id}`, img: pickImage(al.images, 120), title: al.name, sub: `${al.album_type === "single" ? "Single" : "Album"} · ${artistNames(al)}` });
  const artistRow = (ar) => entityRow({ open: `artist:${ar.id}`, img: pickImage(ar.images, 120), title: ar.name, sub: "Artist", round: true });

  // everything, 50 at a time
  async function all(load) {
    const first = await load(0);
    const items = [...(first.items || [])];
    for (let page = first, n = 1; page.next && n < 8; n++) {
      page = await load(n * 50).catch(() => ({ items: [] }));
      items.push(...(page.items || []));
    }
    return { ...first, items: items.filter(Boolean) };
  }

  async function renderOverview() {
    const t = ++listToken;
    if (!home) {
      if (!list.children.length) list.innerHTML = `<ul class="track-list">${skeleton(7)}</ul>`;
      const api = ctx.api();
      const [pl, al, li, sh, ar] = await Promise.allSettled([all(api.myPlaylists).then((r) => r.items), all(api.savedAlbums), api.savedTracks(0), api.savedShows(), api.top("artists", "medium_term"), getMe()]);
      if (t !== listToken) return;
      const val = (r) => (r.status === "fulfilled" ? r.value : null);
      home = {
        playlists: val(pl), albums: val(al), liked: val(li), shows: val(sh), artists: val(ar), at: Date.now(),
        playlistError: pl.status === "rejected" ? pl.reason?.message || "Error" : null,
        error: [pl, al, li].every((r) => r.status === "rejected") ? pl.reason : null,
      };
      if (home.error) {
        const msg = home.error.message;
        home = null;
        list.innerHTML = `<p class="list-empty">${esc(msg || "Your library could not be loaded.")}</p>`;
        return;
      }
    }
    ctx.overview({ playlists: home.playlists || [], items: entries(), likedTotal: home.liked?.total ?? 0, artists: (home.artists?.items || []).filter(Boolean) });
    renderList();
  }

  // everything in the library in one shape, in the order of the last use
  function entries() {
    const own = (home.playlists || []).map((p) => ({ kind: "playlist", id: p.id, img: pickImage(p.images, 120), title: p.name, by: p.owner?.id === me?.id ? "You" : p.owner?.display_name || "" }));
    const have = new Set(own.map((p) => p.id));
    const more = ctx.links.all().filter((p) => !have.has(p.id)).map((p) => ({ kind: "playlist", id: p.id, img: p.img, title: p.name, by: p.spotify ? "Spotify" : "", extra: true }));
    const list = [
      ...own,
      ...more,
      ...(home.albums?.items || []).map((e) => e?.album).filter(Boolean).map((a) => ({ kind: "album", id: a.id, img: pickImage(a.images, 120), title: a.name, by: artistNames(a), single: a.album_type === "single" })).map((x, i) => ({ ...x, added: new Date(home.albums.items[i]?.added_at || 0).getTime() || 0 })),
      ...(home.shows?.items || []).map((e) => e?.show).filter(Boolean).map((p) => ({ kind: "show", id: p.id, img: pickImage(p.images, 120), title: p.name, by: p.publisher || "" })),
      ...(home.artists?.items || []).filter(Boolean).map((a) => ({ kind: "artist", id: a.id, img: pickImage(a.images, 120), title: a.name, by: "" })),
    ];
    names = new Map(list.map((x) => [`spotify:${x.kind}:${x.id}`, x.title]));
    // pinned, then what was used last, then what fits best
    return list
      .map((x) => ({ x: { ...x, pinned: isPinned(x) }, pin: pins.indexOf(`${x.kind}:${x.id}`), used: ctx.lastUse(x), score: ctx.score(x) }))
      .sort((a, b) => (b.pin >= 0) - (a.pin >= 0) || (a.pin >= 0 && a.pin - b.pin) || b.used - a.used || b.score - a.score)
      .map(({ x }) => x);
  }

  const isPinned = ({ kind, id }) => pins.includes(`${kind}:${id}`);

  function pin(item, on) {
    const key = `${item.kind}:${item.id}`;
    pins = pins.filter((p) => p !== key);
    if (on) pins.push(key);
    store.set("nk.pins", pins.join(","));
    if (home) renderOverview();
  }

  const KINDS = [["playlist", "Playlists"], ["album", "Albums"], ["artist", "Artists"], ["show", "Podcasts"]];
  const KIND = { playlist: "Playlist", album: "Album", artist: "Artist", show: "Podcast" };

  const chipButtons = (items, on) => KINDS.filter(([k]) => items.some((x) => x.kind === k)).map(([k, l]) => `<button data-chip="${k}" aria-pressed="${k === on}">${l}</button>`).join("");

  // every word has to appear somewhere
  const matcher = (text) => {
    const words = text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/\s+/).filter(Boolean);
    return (...fields) => {
      const all = fields.join(" ").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
      return words.every((w) => all.includes(w));
    };
  };

  function arrange(items, how) {
    const fits = matcher(how.find);
    items = items.filter((x) => (!how.chip || x.kind === how.chip) && fits(x.title, x.by));
    if (how.sort === "name") items.sort((a, b) => a.title.localeCompare(b.title));
    if (how.sort === "by") items.sort((a, b) => (a.by || "\uffff").localeCompare(b.by || "\uffff") || a.title.localeCompare(b.title));
    return items;
  }

  // the whole library as a page
  async function renderLibrary(view, t) {
    if (!home) {
      root.innerHTML = `${backBar()}<ul class="track-list">${skeleton(8)}</ul>`;
      await renderOverview();
      if (done(t) || !home) return;
    }
    const everything = entries();
    root.innerHTML = `${backBar()}<div class="lib-page">
      <header class="lib-head"><h2>Your Library</h2><span id="lib-count"></span>
        <button class="icon-btn" data-action="cells" aria-label="${cells ? "Show as list" : "Show covers"}">${icon(cells ? "queue" : "grid")}</button></header>
      <div class="lib-bar">
        <label class="search"><i>${icon("search")}</i><input id="lib-all" type="search" placeholder="Search your library" value="${esc(view.find)}" autocomplete="off" spellcheck="false" aria-label="Search your library"></label>
        <div class="segmented" id="lib-order" role="group" aria-label="Sort by">${[["recent", "Recents"], ["name", "Name"], ["by", "Creator"]].map(([k, l]) => `<button data-order="${k}" aria-pressed="${view.sort === k}">${l}</button>`).join("")}</div>
      </div>
      <div class="lib-chips">${chipButtons(everything, view.chip)}</div>
      <div id="lib-cells"></div></div>`;
    glide(root.querySelector("#lib-order"), "order");
    paintLibrary(view, everything);
  }

  function paintLibrary(view, everything = entries()) {
    const items = arrange(everything, view);
    const box = root.querySelector("#lib-cells");
    if (!box) return;
    root.querySelector("#lib-count").textContent = items.length;
    const sub = (x) => [x.single ? "Single" : KIND[x.kind], x.by].filter(Boolean).join(" · ");
    box.className = cells ? "lib-grid" : "";
    box.innerHTML = !items.length
      ? `<p class="list-empty">${view.find ? `Nothing called “${esc(view.find)}”.` : "Nothing here yet."}</p>`
      : cells
        ? items.map((x) => `<button class="tile${x.kind === "artist" ? " is-round" : ""}" data-open="${x.kind}:${esc(x.id)}"${x.img ? ` data-img="${esc(x.img)}"` : ""}>${x.id === DJ ? `<span class="thumb dj-thumb"><i></i></span>` : x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : `<span class="thumb"></span>`}<span class="row-title">${x.pinned ? icon("pin", "pin") : ""}${esc(x.title)}</span><span class="row-sub">${esc(sub(x))}</span></button>`).join("")
        : `<ul class="track-list">${items.map((x) => entityRow({ open: `${x.kind}:${x.id}`, img: x.img, title: x.title, round: x.kind === "artist", pinned: x.pinned, chevron: false, sub: sub(x) })).join("")}</ul>`;
    if (cells) ctx.tint(box);
  }

  function openLibrary() {
    if (top()?.kind !== "library") push({ kind: "library", title: "Library", find: "", sort, chip });
  }

  function renderList() {
    if (!home) return;
    const everything = entries();
    if (chip && !everything.some((x) => x.kind === chip)) chip = "";
    document.querySelector("#lib-chips").innerHTML = chipButtons(everything, chip);
    const q = find;
    const items = arrange(everything, { chip, find, sort });
    // login from before the update: no permission for private playlists
    const reconnect = ctx.needsReconnect?.()
      ? `<li><button class="row" data-action="reconnect">
          <span class="thumb liked-thumb">${icon("library")}</span>
          <span class="row-text"><div class="row-title">Unlock playlists</div><div class="row-sub">Reconnect to Spotify once</div></span>
        </button></li>`
      : "";
    const error = !home.playlists && home.playlistError ? `<li class="list-empty small">Playlists could not be loaded: ${esc(home.playlistError)}</li>` : "";
    const rows = items.map((x) => entityRow({ open: `${x.kind}:${x.id}`, img: x.img, title: x.title, round: x.kind === "artist", pinned: x.pinned, chevron: false, sub: [x.single ? "Single" : KIND[x.kind], x.by].filter(Boolean).join(" · ") }));
    list.innerHTML = `<ul class="track-list">${reconnect}${error}${rows.join("") || `<li class="list-empty small">${q ? `Nothing called “${esc(find)}”.` : "Nothing here yet."}</li>`}</ul>`;
    ctx.highlight();
  }

  async function openLink({ kind, id }) {
    if (id === DJ) return openDj();
    if (kind === "playlist" || kind === "album" || kind === "artist" || kind === "show") {
      stack = [];
      return push({ kind, id, meta: kind === "playlist" ? findPlaylist(id) : null, preview: {} });
    }
    const uri = `spotify:${kind}:${id}`;
    try {
      const track = kind === "track" ? await ctx.api().track(id) : null;
      goHome();
      if (track) await ctx.playSong(track);
      else await ctx.play({ uris: [uri] });
      ctx.played();
    } catch (e) {
      ctx.handleError(e);
    }
  }

  async function renderSearch(view, t) {
    if (!view.result) {
      root.innerHTML = `<ul class="track-list">${skeleton(6)}</ul>`;
      try {
        view.result = await ctx.api().search(view.q);
      } catch (e) {
        if (!done(t)) root.innerHTML = `<p class="list-empty">${esc(e.message)}</p>`;
        return;
      }
      if (done(t)) return;
    }
    const r = view.result;
    const tracks = (r.tracks?.items || []).filter(Boolean);
    const artists = (r.artists?.items || []).filter(Boolean);
    const albums = (r.albums?.items || []).filter(Boolean);
    const playlists = (r.playlists?.items || []).filter(Boolean);
    view.tracks = tracks;
    if (!tracks.length && !artists.length && !albums.length && !playlists.length) {
      root.innerHTML = `<p class="list-empty">Nothing found for “${esc(view.q)}”.</p>`;
      return;
    }
    const section = (label, html) => (html ? `<li class="list-label">${label}</li>${html}` : "");
    root.innerHTML = `<ul class="track-list">
      ${section("Songs", tracks.map((x, i) => trackRow(x, i)).join(""))}
      ${section("Artists", artists.slice(0, 5).map(artistRow).join(""))}
      ${section("Albums", albums.slice(0, 6).map(albumRow).join(""))}
      ${section("Playlists", playlists.slice(0, 6).map(playlistRow).join(""))}
    </ul>`;
    ctx.highlight();
  }

  async function renderStats(view, t) {
    const paint = (html) => {
      if (done(t)) return;
      root.innerHTML = `${backBar()}<div class="stats">${html}</div>`;
      glide(root.querySelector(".st-range"), "range");
    };
    try {
      await ctx.renderStats(view, paint);
      if (!done(t)) ctx.highlight();
    } catch (e) {
      paint(`<p class="list-empty">${esc(e.message)}</p>`);
    }
  }

  function openStats() {
    if (top()?.kind !== "stats") push({ kind: "stats", title: "Your listening" });
  }

  function openDj() {
    if (top()?.kind !== "dj") push({ kind: "dj", id: DJ, title: "DJ" });
  }

  function openSettings() {
    if (top()?.kind !== "settings") push({ kind: "settings", title: "Settings" });
  }

  async function renderDetail(view, t) {
    if (!view.loaded) {
      const p = view.preview || {};
      root.innerHTML = `${backBar()}<div class="detail-head">${detailCover(view, p.image)}<div class="detail-text"><h3>${esc(p.title)}</h3></div></div><ul class="track-list">${skeleton(5)}</ul>`;
      try {
        await loadDetail(view);
      } catch (e) {
        if (!done(t)) root.innerHTML = `${backBar()}<p class="list-empty">${esc(e.message)}</p>`;
        return;
      }
      await landed(); // don't replace the cover while it is still flying
      if (done(t)) return;
    }
    const item = { kind: view.kind, id: view.id };
    const canPin = ["playlist", "album", "artist", "show"].includes(view.kind);
    const canSearch = view.kind !== "artist" && !view.closed && (view.tracks.length > 7 || view.next);
    root.innerHTML = `${backBar()}
      <div class="detail-head">
        ${detailCover(view, view.image)}
        <div class="detail-text">
          <div class="detail-kind">${esc(view.label)}</div>
          <h3>${esc(view.title)}</h3>
          <p>${esc(view.sub)}</p>
        </div>
      </div>
      <div class="detail-actions">
        <button class="btn-pill primary" data-action="play">${icon("play")}<span>Play</span></button>
        <button class="btn-pill" data-action="shuffle">${icon("shuffle")}<span>Shuffle</span></button>
        ${view.kind === "playlist" && view.foreign ? `<button class="btn-pill" data-action="keep" aria-pressed="${!!ctx.links.get(view.id)?.kept}">${ctx.links.get(view.id)?.kept ? "Remove from library" : `${icon("plus")}<span>Add to library</span>`}</button>` : ""}
        ${canPin ? `<button class="icon-btn pin-btn" data-action="pin" aria-pressed="${isPinned(item)}" aria-label="${isPinned(item) ? "Unpin" : "Pin to the top"}">${icon("pin")}</button>` : ""}
        ${canSearch ? `<label class="search detail-search"><i>${icon("search")}</i><input id="in-list" type="search" placeholder="Search in ${esc(view.kind === "show" ? "episodes" : view.label.toLowerCase())}" value="${esc(view.find || "")}" autocomplete="off" spellcheck="false" aria-label="Search in this list"><span id="in-count"></span></label>` : ""}
      </div>
      ${view.notice ? `<p class="notice">${esc(view.notice)}</p>` : ""}
      <ul class="track-list" id="songs"></ul>${view.closed ? `<div class="embed" id="embed"></div>` : ""}`;
    paintSongs(view);
    if (view.closed) renderClosed(view);
    ctx.highlight();
  }

  // the songs of the open view, all or only what fits the search
  function paintSongs(view) {
    const box = root.querySelector("#songs");
    if (!box) return;
    if (view.kind === "artist") {
      box.innerHTML = `<li class="list-label">Albums &amp; singles</li>${view.albums.length ? view.albums.map(albumRow).join("") : `<li class="list-empty small">No albums found.</li>`}`;
      return;
    }
    const fits = view.find ? matcher(view.find) : null;
    const rows = [];
    let found = 0;
    view.tracks.forEach((x, i) => {
      if (fits && !fits(x.name, artistNames(x), x.album?.name || "")) return;
      if (++found <= 400 || !fits) rows.push(trackRow(x, i, { number: view.kind === "album" }));
    });
    const nothing = view.find ? (view.next ? "" : `<li class="list-empty small">No song fits “${esc(view.find)}”.</li>`) : view.notice || view.closed ? "" : `<li class="list-empty small">Nothing in here yet.</li>`;
    box.innerHTML = (rows.join("") || nothing) + (view.next && !fits ? `<li><button class="more-btn" data-more="detail">Load more</button></li>` : "");
    const count = root.querySelector("#in-count");
    if (count) count.textContent = !fits ? "" : view.next ? `${found} · ${view.tracks.length} of ${view.total || "…"}` : String(found);
    const more = box.querySelector(".more-btn");
    if (more) atEnd.observe(more);
    ctx.highlight();
  }

  // the next songs load by themselves before you reach the end
  const atEnd = new IntersectionObserver(
    (seen) => {
      for (const { target, isIntersecting } of seen) {
        if (!isIntersecting) continue;
        atEnd.unobserve(target);
        if (target.isConnected && !target.disabled) target.click();
      }
    },
    { rootMargin: "900px" }
  );

  // searching needs all songs, not only the first ones
  async function loadRest(view) {
    if (view.filling) return;
    view.filling = true;
    try {
      while (view.next && view.find && top() === view) {
        await loadMore(view);
        await new Promise((r) => setTimeout(r, 60));
      }
    } finally {
      view.filling = false;
    }
  }

  // A playlist by Spotify: its own window shows the songs. If that stays
  // empty, the queue tells at least what is coming while it plays.
  function renderClosed(view) {
    const box = root.querySelector("#embed");
    const play = (song) => {
      const inside = /^spotify:(track|episode):/.test(song);
      ctx.play({ context_uri: view.uri, ...(inside ? { offset: { uri: song } } : {}) }).then(ctx.played, ctx.handleError);
    };
    const live = () => {
      box.remove();
      view.live = true;
      refreshLive();
    };
    if (dead.has(view.id)) return live();
    showPlaylist(box, view.id, play, () => {
      dead.add(view.id);
      if (box.isConnected) live();
    });
  }

  async function refreshLive() {
    const view = top();
    if (!view?.live || view.kind !== "playlist") return;
    view.tracks = await ctx.songsOf(view.uri);
    if (top() !== view || !root.querySelector("#songs")) return;
    let note = root.querySelector(".notice");
    if (!note) {
      note = Object.assign(document.createElement("p"), { className: "notice" });
      root.querySelector("#songs").before(note);
    }
    note.textContent = view.tracks.length ? "Spotify does not show the whole list of this mix to other apps. These are the songs Nachklang has seen so far, it gets longer while the mix plays." : "Spotify does not show the list of this mix to other apps. Press play, then the next songs appear here.";
    paintSongs(view);
  }

  function detailCover(view, image) {
    if (view.kind === "liked") return `<span class="thumb detail-cover liked-thumb">${icon("heartFilled")}</span>`;
    const round = view.kind === "artist" ? " round" : "";
    if (!image) return `<span class="thumb detail-cover${round}"></span>`;
    // the small picture stays visible until the large one has loaded
    const small = view.preview?.image ? ` style="background-image:url('${esc(view.preview.image)}')"` : "";
    return `<img class="detail-cover${round}" src="${esc(image)}" alt=""${small}>`;
  }

  function backBar() {
    const prev = stack[stack.length - 2];
    const label = !prev ? "Home" : prev.kind === "search" ? "Search" : prev.title || "Back";
    return `<div class="lib-top"><button class="back-btn" data-back>${icon("back")}<span>${esc(label)}</span></button></div>`;
  }

  // ------------------------------------------------------------
  // Data for detail views
  // ------------------------------------------------------------

  async function loadDetail(view) {
    const api = ctx.api();
    if (view.kind === "liked") {
      const res = await api.savedTracks(0);
      Object.assign(view, {
        label: "Playlist", title: "Liked Songs", sub: `${res.total ?? 0} songs`,
        tracks: (res.items || []).map(entryTrack).filter(Boolean), next: !!res.next, offset: 50, total: res.total,
      });
    } else if (view.kind === "playlist") {
      let meta = view.meta || findPlaylist(view.id) || (await api.playlist(view.id).catch(() => null));
      view.foreign = !(home?.playlists || []).some((p) => p.id === view.id);
      if (!meta) {
        // made by Spotify: the API hides it, the link preview knows its name
        if (!ctx.links.get(view.id)?.name) await ctx.links.note(view.id);
        const card = ctx.links.get(view.id);
        meta = { name: card?.name, images: card?.img ? [{ url: card.img }] : [], owner: { display_name: card?.spotify ? "Spotify" : "" } };
      }
      Object.assign(view, {
        label: "Playlist", title: meta.name || "Playlist", sub: [meta.owner?.display_name, countOf(meta) != null ? `${countOf(meta)} songs` : ""].filter(Boolean).join(" · "),
        image: pickImage(meta.images, 300), uri: meta.uri || `spotify:playlist:${view.id}`, tracks: [], total: countOf(meta),
      });
      try {
        const res = await api.playlistItems(view.id, 0);
        view.tracks = (res.items || []).map(entryTrack).filter((x) => x && x.uri && !x.uri.startsWith("spotify:local:"));
        view.next = !!res.next;
        view.offset = 50;
      } catch (e) {
        if (e.status !== 403 && e.status !== 404) throw e;
        // Spotify's own window shows the songs instead
        view.closed = /^[A-Za-z0-9]{22}$/.test(view.id);
        if (!view.closed) view.notice = "Spotify does not show other apps what is inside this playlist. You can still play it.";
      }
    } else if (view.kind === "show") {
      const [show, res] = await Promise.all([api.show(view.id), api.showEpisodes(view.id, 0)]);
      Object.assign(view, {
        label: "Podcast", title: show.name, sub: [show.publisher, `${show.total_episodes ?? res.total ?? 0} episodes`].filter(Boolean).join(" · "),
        image: pickImage(show.images, 300), uri: show.uri, tracks: (res.items || []).filter(Boolean).map((x) => ({ ...x, type: "episode", show })), next: !!res.next, offset: 50, total: res.total,
      });
    } else if (view.kind === "album") {
      const al = await api.album(view.id);
      const tracks = (al.tracks?.items || []).map((x) => ({ ...x, album: x.album || { images: al.images, name: al.name } }));
      Object.assign(view, {
        label: al.album_type === "single" ? "Single" : "Album", title: al.name,
        sub: [artistNames(al), (al.release_date || "").slice(0, 4), `${al.total_tracks ?? tracks.length} songs`].filter(Boolean).join(" · "),
        image: pickImage(al.images, 300), uri: al.uri, tracks, next: !!al.tracks?.next, offset: 50, total: al.total_tracks,
      });
    } else if (view.kind === "mix") {
      const artist = ctx.artist(view.id);
      const tracks = await ctx.mix(artist);
      Object.assign(view, { label: "Mix by Nachklang", title: `${artist.name} Mix`, sub: `Your favorites and new songs around them · ${tracks.length} songs`, image: pickImage(artist.images, 300), tracks });
    } else if (view.kind === "artist") {
      const [ar, albums] = await Promise.all([api.artist(view.id), api.artistAlbums(view.id).catch(() => ({ items: [] }))]);
      Object.assign(view, {
        label: "Artist", title: ar.name, sub: (ar.genres || []).slice(0, 3).join(", ") || "Artist",
        image: pickImage(ar.images, 300), uri: ar.uri, tracks: [], albums: (albums.items || []).filter(Boolean),
      });
    }
    view.loaded = true;
  }

  function findPlaylist(id) {
    const lists = [home?.playlists, ...stack.map((v) => v.result?.playlists?.items)];
    for (const l of lists) {
      const hit = (l || []).find((p) => p?.id === id);
      if (hit) return hit;
    }
    return null;
  }

  async function loadMore(view = top()) {
    const api = ctx.api();
    try {
      const res = view.kind === "liked" ? await api.savedTracks(view.offset)
        : view.kind === "album" ? await api.albumTracks(view.id, view.offset)
        : view.kind === "show" ? await api.showEpisodes(view.id, view.offset)
        : await api.playlistItems(view.id, view.offset);
      const more = (res.items || []).map((e) => (view.kind === "album" ? { ...e, album: { images: view.tracks[0]?.album?.images } } : view.kind === "show" ? { ...e, type: "episode", show: view.tracks[0]?.show } : entryTrack(e))).filter(Boolean);
      const from = view.tracks.length;
      view.tracks = [...view.tracks, ...more];
      view.offset += 50;
      view.next = !!res.next;
      if (top() !== view) return;
      const last = root.querySelector("#songs .more-btn")?.parentElement;
      if (view.find || !last) return paintSongs(view);
      // only add the new ones, so that nothing jumps
      last.insertAdjacentHTML("beforebegin", more.map((x, i) => trackRow(x, from + i, { number: view.kind === "album" })).join(""));
      if (view.next) {
        last.firstElementChild.disabled = false;
        atEnd.observe(last.firstElementChild);
      } else last.remove();
      ctx.highlight();
    } catch (e) {
      view.next = false;
      if (top() === view) paintSongs(view);
      ctx.handleError(e);
    }
  }

  // ------------------------------------------------------------
  // Playback
  // ------------------------------------------------------------

  async function playFrom(view, index, shuffle = false) {
    const tracks = view.tracks || [];
    const track = index != null ? tracks[index] : null;
    try {
      if (view.kind === "stats" || view.kind === "mix") {
        // the other favorites follow
        await ctx.play({ uris: tracks.map((x) => x.uri), offset: { position: index ?? 0 } });
      } else if (view.kind === "dj") {
        // jump ahead to the clicked song
        for (let i = 0; i < Math.min(index, 20); i++) await ctx.api().next(ctx.deviceId());
        ctx.settle();
      } else if (view.kind === "search") {
        await ctx.playSong(track);
      } else if (track?.type === "episode") {
        await ctx.play({ uris: [track.uri] });
      } else if (view.kind === "liked") {
        const user = await getMe();
        const start = shuffle ? Math.floor(Math.random() * Math.max(1, tracks.length)) : index ?? 0;
        try {
          if (!user?.id) throw new Error("no user");
          await ctx.play({ context_uri: `spotify:user:${user.id}:collection`, offset: { uri: tracks[start]?.uri } }, { quiet: true });
        } catch {
          // fallback: play the loaded Liked Songs as a list
          await ctx.play({ uris: tracks.map((x) => x.uri), offset: { position: start } });
        }
      } else {
        const body = { context_uri: view.uri };
        if (track) body.offset = { uri: track.uri };
        else if (shuffle && view.total > 1) body.offset = { position: Math.floor(Math.random() * view.total) };
        await ctx.play(body);
      }
      if (shuffle) await ctx.setShuffle(true);
      ctx.played();
    } catch (e) {
      ctx.handleError(e);
    }
  }

  // ------------------------------------------------------------
  // Events
  // ------------------------------------------------------------

  function push(view) {
    ahead = [];
    stack.push(view);
    render();
  }

  const onClick = async (e) => {
    const t = e.target.closest("button, a[data-action]");
    if (!t) return;
    if (t.dataset.action === "dj") return ctx.awaitDj(e);
    if (t.dataset.action === "dj-here") return ctx.djHere();
    if (t.dataset.action === "toggle") return ctx.togglePlay();
    if (t.matches("[data-back]")) {
      back();
    } else if (t.dataset.open) {
      const [kind, id] = t.dataset.open.split(":");
      // from the sidebar: start a fresh path instead of stacking endlessly
      open(kind, id, t, list.contains(t));
    } else if (t.dataset.queue) {
      try {
        await ctx.api().addToQueue(t.dataset.queue, ctx.deviceId());
        ctx.toast("Added to queue");
        ctx.queued();
      } catch (err) {
        ctx.handleError(err);
      }
    } else if (t.dataset.play !== undefined) {
      playFrom(top(), Number(t.dataset.play));
    } else if (t.dataset.range) {
      ctx.statsRange(t.dataset.range);
      render();
    } else if (t.dataset.action === "reconnect") {
      ctx.reconnect();
    } else if (t.dataset.action === "keep") {
      const { id } = top();
      if (ctx.links.get(id)?.kept) ctx.links.remove(id);
      else await ctx.links.add(id);
      ctx.toast(ctx.links.get(id) ? "Added to your library here" : "Removed");
      render();
    } else if (t.dataset.action === "pin") {
      const view = top();
      const on = !isPinned(view);
      pin({ kind: view.kind, id: view.id }, on);
      t.setAttribute("aria-pressed", String(on));
      t.setAttribute("aria-label", on ? "Unpin" : "Pin to the top");
      ctx.toast(on ? "Pinned to the top" : "No longer pinned");
    } else if (t.dataset.action === "cells") {
      cells = !cells;
      store.set("nk.libGrid", cells ? "yes" : "no");
      render();
    } else if (t.dataset.order) {
      const view = top();
      view.sort = t.dataset.order;
      for (const b of root.querySelectorAll("[data-order]")) b.setAttribute("aria-pressed", String(b === t));
      glide(root.querySelector("#lib-order"), "order");
      paintLibrary(view);
    } else if (t.dataset.chip) {
      const view = top();
      view.chip = view.chip === t.dataset.chip ? "" : t.dataset.chip;
      for (const b of root.querySelectorAll("[data-chip]")) b.setAttribute("aria-pressed", String(b.dataset.chip === view.chip));
      paintLibrary(view);
    } else if (t.dataset.action === "play") {
      playFrom(top(), null);
    } else if (t.dataset.action === "shuffle") {
      playFrom(top(), null, true);
    } else if (t.dataset.more) {
      t.disabled = true;
      loadMore();
    }
  };
  root.addEventListener("input", (e) => {
    const view = top();
    if (e.target.id === "lib-all") {
      view.find = e.target.value.trim();
      paintLibrary(view);
    } else if (e.target.id === "in-list") {
      view.find = e.target.value.trim();
      paintSongs(view);
      if (view.find) loadRest(view);
    }
  });
  list.addEventListener("click", onClick);
  root.addEventListener("click", onClick);

  // the mouse rests on a search result: look for similar songs already, so
  // that everything is ready when it is clicked
  let resting = null;
  root.addEventListener("pointerover", (e) => {
    clearTimeout(resting);
    const view = top();
    const row = view?.kind === "search" && e.pointerType === "mouse" && e.target.closest("[data-play]");
    if (row) resting = setTimeout(() => ctx.hoverSong(view.tracks[Number(row.dataset.play)]), 180);
  });

  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearBtn.hidden = !input.value;
    clearTimeout(searchTimer);
    const link = parseLink(q);
    if (link) {
      input.value = "";
      clearBtn.hidden = true;
      return openLink(link);
    }
    searchTimer = setTimeout(() => {
      ahead = [];
      if (q.length < 2) {
        if (stack[0]?.kind === "search") {
          stack = [];
          render();
        }
        return;
      }
      if (stack.length === 1 && stack[0].kind === "search" && stack[0].q === q) return;
      stack = [{ kind: "search", q }];
      render();
    }, 350);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur();
  });

  clearBtn.addEventListener("click", () => {
    input.value = "";
    clearBtn.hidden = true;
    stack = [];
    render();
    input.focus();
  });

  const chipBox = document.querySelector("#lib-chips");
  chipBox.addEventListener("click", (e) => {
    const next = e.target.closest("[data-chip]")?.dataset.chip;
    if (!next) return;
    chip = chip === next ? "" : next;
    list.scrollTop = 0;
    renderList();
  });

  return {
    show, reset, open, openStats, openSettings, goHome, playEntity, openLink, openDj, forward,
    nameOf: (uri) => names.get(uri) || "",
    refreshDj: () => top()?.kind === "dj" && renderDj(top(), ++token),
    back: () => stack.length && back(),
    redraw: () => home && renderOverview(),
    openLibrary,
    refreshLive,
    pin,
    isPinned,
    // Ctrl F: the field of the open page
    focusSearch: () => {
      const field = root.querySelector("#in-list, #lib-all");
      field?.focus();
      field?.select();
      return !!field;
    },
    owned: () => home?.playlists && new Set(home.playlists.map((p) => p.id)),
    setFind: (text) => ((find = text.trim()), renderList()),
    getSort: () => sort,
    setSort: (how) => ((sort = how), store.set("nk.libSort", how), renderList()),
  };
}
