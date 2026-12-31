// Library and search: Liked Songs, playlists, albums, artists.
// The overview list lives in the sidebar. Search results and detail views open
// in the main area; they live on a stack and "Back" pops the top one. An empty
// stack means the home screen is showing.
import { glide } from "./ui.js";
import { icon } from "./icons.js";
import { fly, landed } from "./motion.js";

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
  let home = null; // { playlists, albums, liked, at }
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
    const cover = source?.querySelector("img, .thumb");
    const view = {
      kind, id, meta: kind === "playlist" ? findPlaylist(id) : null,
      preview: { image: cover?.currentSrc || "", title: source?.querySelector(".row-title")?.textContent || "" },
    };
    fly(cover, () => {
      if (fresh) stack = [];
      push(view);
    }, () => root.querySelector(".detail-cover"));
  }

  function back() {
    const view = top();
    fly(root.querySelector(".detail-cover"), () => {
      stack.pop();
      if (stack.length) render();
      else goHome();
    }, () => (stack.length ? root.querySelector(`[data-open="${CSS.escape(`${view.kind}:${view.id}`)}"] img`) : ctx.cardCover(view.kind, view.id)));
  }

  // back to the home screen
  function goHome() {
    stack = [];
    input.value = "";
    clearBtn.hidden = true;
    render();
  }

  // play something without opening it first
  async function playEntity(kind, id, shuffle = false) {
    const view = { kind, id, uri: `spotify:${kind}:${id}` };
    try {
      if (kind === "liked") await loadDetail(view);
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
    ctx.viewChanged(!!view);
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
    return renderDetail(view, t);
  }

  const done = (t) => t !== token;

  function entityRow({ open, img, title, sub, round = false, chevron = true }) {
    return `<li><button class="row" data-open="${esc(open)}">
      ${img ? `<img class="${round ? "round" : ""}" src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb${round ? " round" : ""}"></span>`}
      <span class="row-text"><div class="row-title">${esc(title)}</div><div class="row-sub">${esc(sub)}</div></span>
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
        <span class="row-text"><div class="row-title">${esc(t.name)}</div><div class="row-sub">${esc(t.type === "episode" ? t.show?.name : artistNames(t))}</div></span>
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

  async function renderOverview() {
    const t = ++listToken;
    if (!home) {
      if (!list.children.length) list.innerHTML = `<ul class="track-list">${skeleton(7)}</ul>`;
      const api = ctx.api();
      const [pl, al, li, sh] = await Promise.allSettled([api.myPlaylists(0), api.savedAlbums(0), api.savedTracks(0), api.savedShows()]);
      if (t !== listToken) return;
      const val = (r) => (r.status === "fulfilled" ? r.value : null);
      home = {
        playlists: val(pl), albums: val(al), liked: val(li), shows: val(sh), at: Date.now(),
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
    const playlists = (home.playlists?.items || []).filter(Boolean);
    // login from before the update: no permission for private playlists
    const reconnect = ctx.needsReconnect?.()
      ? `<li><button class="row" data-action="reconnect">
          <span class="thumb liked-thumb">${icon("library")}</span>
          <span class="row-text"><div class="row-title">Unlock playlists</div><div class="row-sub">Reconnect to Spotify once</div></span>
          <span class="row-chev">${icon("chevron")}</span>
        </button></li>`
      : "";
    const playlistError = !home.playlists && home.playlistError ? `<li class="list-empty small">Playlists could not be loaded: ${esc(home.playlistError)}</li>` : "";
    const albums = (home.albums?.items || []).map((e) => e?.album).filter(Boolean);
    const likedTotal = home.liked?.total ?? 0;
    const shows = (home.shows?.items || []).map((e) => e?.show).filter(Boolean);
    ctx.overview({ playlists, albums, shows, likedTotal });
    list.innerHTML = `<ul class="track-list">
        <li><button class="row" data-open="liked:">
          <span class="thumb liked-thumb">${icon("heartFilled")}</span>
          <span class="row-text"><div class="row-title">Liked Songs</div><div class="row-sub">${likedTotal} songs</div></span>
          <span class="row-chev">${icon("chevron")}</span>
        </button></li>
        <li class="list-label">Playlists</li>
        ${reconnect}
        ${playlists.length ? playlists.map(playlistRow).join("") : playlistError || (reconnect ? "" : `<li class="list-empty small">No playlists yet.</li>`)}
        ${home.playlists?.next ? `<li><button class="more-btn" data-more="playlists">Load more playlists</button></li>` : ""}
        <li class="list-label">Albums</li>
        ${albums.length ? albums.map(albumRow).join("") : `<li class="list-empty small">No saved albums yet.</li>`}
      </ul>`;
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
    const list = view.kind === "artist"
      ? `<li class="list-label">Albums &amp; singles</li>${view.albums.length ? view.albums.map(albumRow).join("") : `<li class="list-empty small">No albums found.</li>`}`
      : view.tracks.length
        ? view.tracks.map((x, i) => trackRow(x, i, { number: view.kind === "album" })).join("")
        : view.notice ? "" : `<li class="list-empty small">Nothing in here yet.</li>`;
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
      </div>
      ${view.notice ? `<p class="notice">${esc(view.notice)}</p>` : ""}
      <ul class="track-list">${list}
        ${view.next ? `<li><button class="more-btn" data-more="detail">Load more</button></li>` : ""}
      </ul>`;
    ctx.highlight();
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
      const meta = view.meta || findPlaylist(view.id) || {};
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
        view.notice = "Spotify no longer shows the contents of playlists you don't own. You can still play them.";
      }
    } else if (view.kind === "album") {
      const al = await api.album(view.id);
      const tracks = (al.tracks?.items || []).map((x) => ({ ...x, album: x.album || { images: al.images, name: al.name } }));
      Object.assign(view, {
        label: al.album_type === "single" ? "Single" : "Album", title: al.name,
        sub: [artistNames(al), (al.release_date || "").slice(0, 4), `${al.total_tracks ?? tracks.length} songs`].filter(Boolean).join(" · "),
        image: pickImage(al.images, 300), uri: al.uri, tracks, next: !!al.tracks?.next, offset: 50, total: al.total_tracks,
      });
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
    const lists = [home?.playlists?.items, ...stack.map((v) => v.result?.playlists?.items)];
    for (const l of lists) {
      const hit = (l || []).find((p) => p?.id === id);
      if (hit) return hit;
    }
    return null;
  }

  async function loadMore(which) {
    const api = ctx.api();
    try {
      if (which === "playlists" && home?.playlists) {
        const res = await api.myPlaylists(home.playlists.items.length);
        home.playlists = { ...res, items: [...home.playlists.items, ...(res.items || [])] };
        const scroll = list.scrollTop;
        await renderOverview();
        list.scrollTop = scroll;
      } else {
        const view = top();
        const res = view.kind === "liked" ? await api.savedTracks(view.offset)
          : view.kind === "album" ? await api.albumTracks(view.id, view.offset)
          : await api.playlistItems(view.id, view.offset);
        const more = (res.items || []).map((e) => (view.kind === "album" ? { ...e, album: { images: view.tracks[0]?.album?.images } } : entryTrack(e))).filter(Boolean);
        view.tracks = [...view.tracks, ...more];
        view.offset += 50;
        view.next = !!res.next;
        const scroll = ctx.scroller().scrollTop;
        render();
        ctx.scroller().scrollTop = scroll;
      }
    } catch (e) {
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
      if (view.kind === "stats") {
        // the other favorites follow
        await ctx.play({ uris: tracks.map((x) => x.uri), offset: { position: index ?? 0 } });
      } else if (view.kind === "search") {
        await ctx.playSong(track);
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
    stack.push(view);
    render();
  }

  const onClick = async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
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
    } else if (t.dataset.action === "play") {
      playFrom(top(), null);
    } else if (t.dataset.action === "shuffle") {
      playFrom(top(), null, true);
    } else if (t.dataset.more) {
      t.disabled = true;
      loadMore(t.dataset.more);
    }
  };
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
    searchTimer = setTimeout(() => {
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

  return { show, reset, open, openStats, openSettings, goHome, playEntity };
}
