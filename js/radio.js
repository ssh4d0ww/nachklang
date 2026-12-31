// Keeps the music going. Spotify gives small apps no recommendations, so after
// a single song (or at the end of a playlist) Nachklang looks for similar ones
// itself: ReccoBeats and Deezer in the desktop app, otherwise more songs by
// the same artists.
import { isDesktop, similarSongs } from "./desktop.js";
import { store } from "./store.js";

const OFF = "nk.radioOff";
const WANT = 24;
const LOOKUPS = 12; // Deezer songs we search on Spotify, one request each

export const radioWanted = () => store.get(OFF) !== "yes";
export const setRadioWanted = (on) => store.set(OFF, on ? "no" : "yes");

// "BLUFF - Slowed" and "Bluff (slowed)" are the same title
const plain = (s) => String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g, "").replace(/[^\p{L}\p{N}]/gu, "");

export function createRadio({ api, heard }) {
  const cache = new Map(); // track id -> promise of a list

  // a song by name; the artist has to match, otherwise it is a cover version
  async function find({ title, artist }) {
    try {
      const r = await api().findTracks(`${title} ${artist}`, 3);
      return (r?.tracks?.items || []).find((t) => t && t.artists?.some((a) => plain(a.name) === plain(artist))) || null;
    } catch (e) {
      if (e.status === 429) throw e;
      return null;
    }
  }

  async function search(track) {
    const from = api();
    if (from.similar) return from.similar(track.id); // demo
    const artists = (track.artists || []).map((a) => a.name).filter(Boolean);
    let found = { ids: [], songs: [] };
    if (isDesktop) {
      try {
        found = await similarSongs({ id: track.id, title: track.name, artist: artists[0] || "", seconds: (track.duration_ms || 0) / 1000 });
      } catch (e) {
        console.info("Similar songs:", String(e));
      }
    }
    const list = found.ids.map((id) => ({ id, uri: `spotify:track:${id}` }));
    try {
      for (let i = 0; i < Math.min(LOOKUPS, found.songs.length) && list.length < WANT; i += 4) {
        list.push(...(await Promise.all(found.songs.slice(i, i + 4).map(find))).filter(Boolean));
      }
      if (list.length < 5) {
        for (const name of artists.slice(0, 2)) {
          const r = await from.findTracks(`artist:"${name}"`, 10);
          list.push(...(r?.tracks?.items || []).filter(Boolean));
        }
      }
    } catch (e) {
      console.info("Similar songs:", e.message);
    }
    return list;
  }

  // songs that go well after this one; never fails, but can be empty
  function similar(track) {
    if (!track?.id || track.type === "episode" || !radioWanted()) return Promise.resolve([]);
    if (!cache.has(track.id)) {
      const job = search(track)
        .catch(() => [])
        .then((list) => {
          if (!list.length) cache.delete(track.id); // try again next time
          const ids = new Set([track.id, ...heard()]);
          const titles = new Set([plain(track.name)]);
          return list.filter((t) => {
            const name = t.name ? plain(t.name) : t.id;
            if (ids.has(t.id) || titles.has(name)) return false;
            ids.add(t.id);
            titles.add(name);
            return true;
          }).slice(0, WANT);
        });
      cache.set(track.id, job);
      if (cache.size > 60) cache.delete(cache.keys().next().value);
    }
    return cache.get(track.id);
  }

  return { similar, reset: () => cache.clear() };
}
