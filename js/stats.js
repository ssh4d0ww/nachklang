// Listening stats. Top songs and artists come from Spotify. Spotify has no
// listening times, only the last 50 plays, so Nachklang keeps its own small log
// of when something was played. It stays on this device, unless you connect your
// devices (js/sync.js). Two kinds of plays:
//   counted here (js/listening.js): [end in s, heard seconds, track id, start in s]
//   reported by Spotify:            [time in s, length in s, track id]
import { icon } from "./icons.js";
import { pickImage } from "./library.js";
import { store } from "./store.js";

const KEY = "nk.plays"; // oldest first
const MAX = 6000;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const RANGES = [
  ["short_term", "4 weeks"],
  ["medium_term", "6 months"],
  ["long_term", "1 year"],
];

export function load() {
  try {
    const list = JSON.parse(store.get(KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// add the plays Spotify reports; the same play is never counted twice
export function record(items) {
  const list = load();
  const times = new Set(list.map(([at]) => at));
  const own = list.filter((p) => p.length === 4);
  for (const { played_at, track } of items) {
    const at = Math.round(new Date(played_at).getTime() / 1000);
    if (!at || !track?.duration_ms || times.has(at)) continue;
    // Spotify reports a play somewhere around its start or its end
    if (own.some(([end, , id, start]) => id === track.id && at > start - 45 && at < end + 90)) continue;
    times.add(at);
    list.push([at, Math.round(track.duration_ms / 1000), track.id]);
  }
  save(list);
}

// a play that Nachklang has counted itself
export function add(play) {
  save([...load(), play]);
}

function save(plays) {
  const list = plays.sort((a, b) => a[0] - b[0]).slice(-MAX);
  try {
    store.set(KEY, JSON.stringify(list));
  } catch {
    /* storage full: the log then stays as it is */
  }
}

// The plays of several devices in one list. One device plays, another one often
// watches and counts as well, so the same seconds must not count twice.
export function together(own, others) {
  if (!others.some((l) => l.length)) return own;
  const all = [own, ...others].flat();
  const songs = new Map(); // id -> what was counted, never overlapping
  const out = [];
  for (const [end, heard, id, start] of all.filter((p) => p.length === 4).sort((a, b) => a[3] - b[3])) {
    const list = songs.get(id) || songs.set(id, []).get(id);
    const before = list.at(-1);
    const shared = before ? Math.min(before[0], end) - start : -1;
    if (shared > 0 || (before && start === before[3])) {
      // both heard it, or one went on where the other one stopped
      const span = Math.max(before[0], end) - before[3];
      before[1] = Math.min(span, Math.max(before[1], heard, before[1] + heard - shared));
      before[0] = Math.max(before[0], end);
      continue;
    }
    const play = [end, heard, id, start];
    list.push(play);
    out.push(play);
  }
  const reported = new Set();
  for (const play of all) {
    if (play.length !== 3) continue;
    const [at, , id] = play;
    if (reported.has(at) || songs.get(id)?.some(([end, , , start]) => at > start - 45 && at < end + 90)) continue;
    reported.add(at);
    out.push(play);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

// played_at is the end of a play. A skipped track must not count in full, so
// it can never be longer than the gap to the play before.
export function summarize(log, now = new Date()) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push({ date: d, seconds: 0, plays: 0 });
  }
  const byDay = new Map(days.map((d) => [d.date.toDateString(), d]));
  const hours = Array(24).fill(0);
  let before = 0;
  for (const [at, length, , start] of log) {
    const counted = start !== undefined; // counted here, second by second
    const seconds = counted ? length : Math.max(0, Math.min(length, before ? at - before : length));
    before = Math.max(before, at);
    const t = new Date(at * 1000);
    const day = byDay.get(t.toDateString());
    if (!day) continue;
    day.seconds += seconds;
    if (!counted || seconds >= 30) day.plays++; // what Spotify calls a play
    hours[t.getHours()] += seconds;
  }
  // days in a row; today still counts as open
  const played = new Set(log.map(([at]) => new Date(at * 1000).toDateString()));
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!played.has(day.toDateString())) day.setDate(day.getDate() - 1);
  let streak = 0;
  for (; played.has(day.toDateString()); streak++) day.setDate(day.getDate() - 1);
  const max = Math.max(...hours);
  return { streak, days, total: days.reduce((a, d) => a + d.seconds, 0), plays: days.reduce((a, d) => a + d.plays, 0), peak: max ? hours.indexOf(max) : null, since: log[0]?.[0] || null };
}

export function duration(seconds) {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

// Changes only what is different, so that bars grow instead of starting over.
export function sync(node, html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  const walk = (a, b) => {
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    if (a.children.length !== b.children.length) a.replaceChildren(...b.childNodes);
    else if (b.children.length) [...b.children].forEach((c, i) => walk(a.children[i], c));
    else if (a.textContent !== b.textContent) a.textContent = b.textContent;
  };
  walk(node, t.content.firstElementChild);
}

export function createStats(ctx) {
  let range = "short_term";
  const cache = new Map();

  function reset() {
    cache.clear();
  }

  // the song that is playing now counts too
  const log = () => {
    if (ctx.api().kind === "demo") return [...ctx.api().plays(), ctx.live()].filter(Boolean);
    return together([...load(), ctx.live()].filter(Boolean), ctx.others());
  };

  function week() {
    const s = summarize(log());
    const today = s.days[6];
    const max = Math.max(...s.days.map((d) => d.seconds), 1);
    const day = (d) => d.toLocaleDateString("en", { weekday: "short" });
    return `<section class="st-week">
        <div class="st-figures">
          <div><strong>${duration(today.seconds)}</strong><span>today</span></div>
          <div><strong>${duration(s.total)}</strong><span>last 7 days, ${s.plays} plays</span></div>
          <div><strong>${s.peak === null ? "–" : `${String(s.peak).padStart(2, "0")}:00`}</strong><span>your loudest hour</span></div>
        </div>
        <div class="st-bars">${s.days.map((d, i) => `<div class="st-day${i === 6 ? " is-today" : ""}">
          <span class="st-value">${d.seconds ? duration(d.seconds) : ""}</span>
          <span class="st-bar" style="--h:${(d.seconds / max).toFixed(3)};--i:${i}"></span><span>${day(d.date)}</span></div>`).join("")}</div>
        <p class="fine">Counted by Nachklang on ${ctx.devices() > 1 ? `your ${ctx.devices()} devices` : "this device"}${s.since ? ` since ${new Date(s.since * 1000).toLocaleDateString("en", { day: "numeric", month: "long" })}` : ""}. Every second heard here counts at once. What you play elsewhere comes from Spotify, which only reports the last 50 plays.</p>
      </section>`;
  }

  // the short version for the home screen
  function strip() {
    const s = summarize(log());
    const max = Math.max(...s.days.map((d) => d.seconds), 1);
    const fact = (value, text) => `<span class="ws-fact"><strong>${value}</strong><span>${text}</span></span>`;
    return `${fact(duration(s.days[6].seconds), "Today")}${fact(duration(s.total), "Last 7 days")}${fact(s.streak, s.streak === 1 ? "Day in a row" : "Days in a row")}
      <span class="ws-bars" aria-hidden="true">${s.days.map((d, i) => `<i class="${i === 6 ? "is-today" : ""}${d.seconds ? "" : " is-empty"}" style="--h:${(d.seconds / max).toFixed(3)};--i:${i}"></i>`).join("")}</span>`;
  }

  const seg = () => `<div class="segmented st-range">${RANGES.map(([k, l]) => `<button data-range="${k}" class="${k === range ? "is-active" : ""}">${l}</button>`).join("")}</div>`;

  // returns the html; view.tracks makes the rows playable
  async function render(view, paint) {
    const head = `<h2 class="st-title">Your listening</h2>${week()}`;
    const top = `<div class="st-top-head"><h3>Your favorites</h3>${seg()}</div>`;
    if (ctx.locked()) {
      return paint(`${head}${top}<button class="row st-unlock" data-action="reconnect"><span class="thumb liked-thumb">${icon("stats")}</span>
        <span class="row-text"><span class="row-title">Show top songs and artists</span><span class="row-sub">Reconnect to Spotify once to allow it</span></span></button>`);
    }
    if (!cache.has(range)) {
      paint(`${head}${top}<div class="st-loading"></div>`);
      const wanted = range;
      const [t, a] = await Promise.all([ctx.api().top("tracks", wanted), ctx.api().top("artists", wanted)]);
      cache.set(wanted, { tracks: (t?.items || []).filter(Boolean), artists: (a?.items || []).filter(Boolean) });
      if (wanted !== range) return;
    }
    const { tracks, artists } = cache.get(range);
    view.tracks = tracks;
    const song = (x, i) => `<li><button class="row" data-play="${i}" data-uri="${esc(x.uri)}"><span class="st-rank">${i + 1}</span><img src="${esc(pickImage(x.album?.images, 120))}" alt="" loading="lazy">
      <span class="row-text"><span class="row-title">${esc(x.name)}</span><span class="row-sub">${esc((x.artists || []).map((y) => y.name).join(", "))}</span></span></button></li>`;
    const person = (x, i) => `<button class="st-artist" data-open="artist:${esc(x.id)}" style="--i:${i}"><img src="${esc(pickImage(x.images, 300))}" alt="" loading="lazy"><span class="row-title">${esc(x.name)}</span><span class="row-sub">#${i + 1}</span></button>`;
    paint(`${head}${top}
      ${artists.length ? `<div class="st-artists">${artists.slice(0, 6).map(person).join("")}</div>` : ""}
      ${tracks.length ? `<ol class="track-list st-songs">${tracks.slice(0, 10).map(song).join("")}</ol>` : `<p class="list-empty">Not enough plays in this time yet.</p>`}`);
  }

  // brings the numbers on a page up to date, without painting it again
  function update() {
    const box = document.querySelector(".st-week");
    if (box) sync(box, week());
  }

  return { render, strip, update, reset, setRange: (r) => (range = r) };
}
