// Spotify links, and playlists that Spotify makes itself (Daily Mix, Discover
// Weekly, Radio ...). The Web API hides those from small apps. What is left:
// the history says which ones were played, Spotify's public link preview
// (oEmbed) gives the name and the cover, and the player accepts them.
import { isDesktop, linkCard } from "./desktop.js";
import { isPhone, linkCard as phoneCard } from "./phone.js";
import { store } from "./store.js";

const KEY = "nk.links"; // { playlistId: { name, img, at (last played), seen (looked up), kept } }
const DAY = 24 * 3600e3;
const MAX = 40; // playlists that were only played, not added by hand

export const DJ = "37i9dQZF1EYkqdzj48dyYq";
export const DJ_URI = `spotify:playlist:${DJ}`;
export const bySpotify = (id) => String(id).startsWith("37i9dQZ");

// "https://open.spotify.com/intl-de/playlist/<id>?si=..." or "spotify:playlist:<id>"
export function parseLink(text) {
  const m = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(playlist|album|artist|track|show|episode)[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/.exec(text || "");
  return m && { kind: m[1], id: m[2] };
}

// all links in a text, for example several dropped at once
export const parseLinks = (text) => String(text || "").split(/(?=https?:|spotify:)/).map(parseLink).filter(Boolean);

async function describe(kind, id) {
  try {
    if (isDesktop) return await linkCard(kind, id);
    if (isPhone) return await phoneCard(kind, id);
    const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${kind}/${id}`)}`);
    if (!r.ok) return null;
    const card = await r.json();
    return { title: card.title, image: card.thumbnail_url };
  } catch (e) {
    console.info("Link preview:", String(e));
    return null;
  }
}

export function createLinks({ changed }) {
  let list = {};
  let saved = true;

  function load() {
    saved = true;
    try {
      list = JSON.parse(store.get(KEY) || "{}") || {};
    } catch {
      list = {};
    }
  }
  load();

  const busy = new Map();
  const asked = new Set(); // once per start is enough if there was no answer

  function save() {
    const played = Object.keys(list).filter((id) => !list[id].kept).sort((a, b) => list[b].at - list[a].at);
    for (const id of played.slice(MAX)) delete list[id];
    if (!saved) return;
    try {
      store.set(KEY, JSON.stringify(list));
    } catch {
      /* storage full: known until the app closes */
    }
  }

  // remember a playlist; cover: what to show if Spotify tells us nothing
  function note(id, { at = 0, cover = "", keep = false } = {}) {
    const old = list[id];
    list[id] = { name: "", img: cover, seen: 0, kept: false, ...old, at: Math.max(at, old?.at || 0) };
    if (keep) list[id].kept = true;
    // the covers of the mixes change every day
    if (Date.now() - list[id].seen < DAY || busy.has(id) || asked.has(id)) return busy.get(id) || Promise.resolve(!old || keep);
    asked.add(id);
    const job = describe("playlist", id).then((card) => {
      busy.delete(id);
      if (!list[id]) return false;
      if (card?.title) Object.assign(list[id], { name: card.title, img: card.image || list[id].img, seen: Date.now() });
      return !old || !!card?.title;
    });
    busy.set(id, job);
    return job;
  }

  // the history, newest first. own: ids the library already shows
  async function learn(items, own) {
    const last = new Map();
    for (const { context, played_at, track } of items) {
      const link = context?.type === "playlist" && parseLink(context.uri);
      if (link && !own.has(link.id) && !last.has(link.id)) last.set(link.id, { at: new Date(played_at).getTime() || Date.now(), cover: track?.album?.images?.[0]?.url });
    }
    const news = await Promise.all([...last].map(([id, about]) => note(id, about)));
    if (!news.some(Boolean)) return;
    save();
    changed();
  }

  async function add(id) {
    await note(id, { keep: true, at: Date.now() });
    save();
    changed();
  }

  function remove(id) {
    delete list[id];
    save();
    changed();
  }

  // the demo brings its own
  function demo(items) {
    saved = false;
    list = Object.fromEntries(items.map((p, i) => [p.id, { name: p.name, img: p.img, at: items.length - i, seen: Date.now(), kept: false }]));
  }

  const entry = (id) => list[id] && { id, name: id === DJ ? "DJ" : list[id].name || (bySpotify(id) ? "Made by Spotify" : "Playlist"), img: list[id].img, kept: list[id].kept, spotify: bySpotify(id) || !saved, at: list[id].at };

  return { load, note, learn, add, remove, demo, get: entry, all: () => Object.keys(list).map(entry).sort((a, b) => b.at - a.at) };
}
