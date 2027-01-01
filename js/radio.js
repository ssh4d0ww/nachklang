// Keeps the music going. Spotify gives small apps no recommendations, so after
// a single song (or at the end of a playlist) Nachklang looks for similar ones
// itself: first in public playlists with the same artists (js/taste.js), then
// among songs by them and the people they work with, and last at ReccoBeats,
// which does not know many small artists.
import { isDesktop, similarSongs } from "./desktop.js";
import { store } from "./store.js";
import { base } from "./titles.js";

const OFF = "nk.radioOff";
const WANT = 24;
const ENOUGH = 8;

export const radioWanted = () => store.get(OFF) !== "yes";
export const setRadioWanted = (on) => store.set(OFF, on ? "no" : "yes");

export function createRadio({ api, heard, taste }) {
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

  async function search(track) {
    if (api().similar) return api().similar(track.id); // demo
    const artists = (track.artists || []).filter((a) => a?.name);
    const near = await taste.around([artists[0]?.name, `${base(track.name).length > 2 ? track.name.replace(/\(.*?\)|\s-\s.*$/g, "") : track.name} ${artists[0]?.name || ""}`].filter(Boolean), artists).catch(() => []);
    const own = await taste.family(near.length < WANT ? artists : artists.slice(0, 1)).catch(() => []);
    const list = [];
    // take turns, so that it does not become an album of one artist
    for (let i = 0; i < Math.max(near.length, own.length); i++) list.push(...[near[i * 2], near[i * 2 + 1], own[i]].filter(Boolean));
    if (list.length < ENOUGH) list.push(...(await recommended([track.id, ...own.slice(0, 4).map((t) => t.id)])));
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
