// Keeps the music going. Spotify gives small apps no recommendations, so after
// a single song (or at the end of a playlist) Nachklang looks for similar ones
// itself. The desktop app asks ReccoBeats. It does not know every small artist;
// then other songs by the same artists, and at last the songs heard before,
// are the starting point.
import { isDesktop, similarSongs } from "./desktop.js";
import { store } from "./store.js";
import { base } from "./titles.js";

const OFF = "nk.radioOff";
const WANT = 24;
const ENOUGH = 8;

export const radioWanted = () => store.get(OFF) !== "yes";
export const setRadioWanted = (on) => store.set(OFF, on ? "no" : "yes");

export function createRadio({ api, heard }) {
  const cache = new Map(); // track id -> promise of a list

  async function recommended(seeds) {
    if (!isDesktop || !seeds.length) return [];
    try {
      return (await similarSongs(seeds.slice(0, 5))).map((id) => ({ id, uri: `spotify:track:${id}` }));
    } catch (e) {
      console.info("Similar songs:", String(e));
      return [];
    }
  }

  async function byArtists(track) {
    const names = (track.artists || []).map((a) => a.name).filter(Boolean).slice(0, 2);
    const found = await Promise.all(names.map((n) => api().findTracks(`artist:"${n}"`, 10).catch(() => null)));
    return found.flatMap((r) => (r?.tracks?.items || []).filter((t) => t && t.id !== track.id));
  }

  async function search(track) {
    if (api().similar) return api().similar(track.id); // demo
    const list = await recommended([track.id]);
    if (list.length >= ENOUGH) return list;
    const own = await byArtists(track);
    let more = await recommended(own.map((t) => t.id));
    if (own.length + more.length < ENOUGH) more = [...more, ...(await recommended(heard().slice(-5).reverse()))];
    // take turns, so that it does not become an album of one artist
    for (let i = 0; i < Math.max(own.length, more.length); i++) list.push(...[more[i], own[i]].filter(Boolean));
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
          const titles = new Set([base(track.name)]);
          return list.filter((t) => {
            const name = t.name ? base(t.name) : t.id;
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
