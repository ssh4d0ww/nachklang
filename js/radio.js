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

  // One song that fits this listener: sometimes an old favorite, more often one
  // that is new but close to what they love. { track, isNew } or null.
  let lastSurprise = null;

  async function surprise() {
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    const mixed = (list) => [...list].sort(() => Math.random() - 0.5);
    const total = (await api().savedTracks(0).catch(() => null))?.total || 0;
    const [liked, now, longer] = await Promise.all([
      api().savedTracks(Math.floor(Math.random() * Math.max(1, total - 49))).catch(() => null),
      api().top("tracks", "short_term").catch(() => null),
      api().top("tracks", "medium_term").catch(() => null),
    ]);
    const likes = (liked?.items || []).map((e) => e.track || e.item).filter((t) => t?.id);
    const loved = [...(now?.items || []), ...(longer?.items || [])].filter((t) => t?.id);
    const fresh = (t) => t && t.id !== lastSurprise && !heard().includes(t.id);
    const favorite = () => any(likes.filter(fresh)) || any(loved.filter(fresh)) || any(likes);

    if (Math.random() > 0.35) {
      // two songs from right now, one from this year, two from all the likes
      const seeds = [...mixed(now?.items || []).slice(0, 2), ...mixed(longer?.items || []).slice(0, 1), ...mixed(likes).slice(0, 2)].filter((t) => t?.id);
      let found = api().similar ? await api().similar(seeds[0]?.id) : await recommended(seeds.map((t) => t.id));
      if (!found.length && seeds.length) found = await byArtists(any(seeds));
      const known = new Set([...likes, ...loved].map((t) => t.id));
      found = mixed(found.filter((t) => fresh(t) && (api().similar || !known.has(t.id))).slice(0, 15)).slice(0, 6);
      const saved = found.length ? await api().isSaved(found.map((t) => t.uri)).catch(() => []) : [];
      for (const [i, t] of found.entries()) {
        if (saved[i]) continue;
        const track = t.name ? t : await api().track(t.id).catch(() => null);
        if (track?.uri) return (lastSurprise = track.id), { track, isNew: true };
      }
    }
    const track = favorite();
    lastSurprise = track?.id;
    return track ? { track, isNew: false } : null;
  }

  return { similar, surprise, reset: () => cache.clear() };
}
