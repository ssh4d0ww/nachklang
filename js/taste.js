// What this listener likes, worked out from what Spotify shares: recent plays,
// top songs, the newest likes. It answers three questions: which songs would
// fit (people who made playlists with the same artists know best), which
// playlists matter most right now, and what is new from the favorite artists.
import { store } from "./store.js";
import { base, plain } from "./titles.js";

const DAY = 24 * 3600e3;
const PLAYS = "nk.contexts"; // { uri: [songs heard from it, last time], "": [0, newest entry seen] }
const LISTS = "nk.lists"; // { playlistId: [snapshot, artist ids of the newest songs, last change] }
const NEWS = "nk.news"; // { at, albums }

const read = (key) => {
  try {
    return JSON.parse(store.get(key) || "{}") || {};
  } catch {
    return {};
  }
};
const write = (key, value) => {
  try {
    store.set(key, JSON.stringify(value));
  } catch {
    /* storage full: known until the app closes */
  }
};

const any = (list) => list[Math.floor(Math.random() * list.length)];
export const mixed = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const songKey = (t) => `${base(t.name)}|${plain(t.artists?.[0]?.name)}`;
const songOf = (e) => e?.item || e?.track || null;

export function createTaste({ api, history }) {
  let job = null; // promise of what we know
  let run = 0; // goes up when somebody else logs in
  const pages = new Map(); // playlist page -> songs
  let pool = []; // new songs for "Surprise me", best first
  let filling = null;
  let last = "";

  // ids and artists the listener knows. weight: how much they matter right now
  function know() {
    job ??= (async () => {
      const get = (p) => p.catch(() => null);
      const [now, longer, likes, stars] = await Promise.all([
        get(api().top("tracks", "short_term", 50)),
        get(api().top("tracks", "medium_term", 50)),
        get(api().savedTracks(0)),
        get(api().top("artists", "short_term", 30)),
      ]);
      const songs = [
        ...history().map((h) => [h.track, 3]),
        ...(now?.items || []).map((t) => [t, 3]),
        ...(likes?.items || []).map((e) => [songOf(e), 2]),
        ...(longer?.items || []).map((t) => [t, 1]),
      ].filter(([t]) => t?.artists?.length);
      const artists = new Map(); // id -> { name, weight }
      const count = (a, w) => a?.id && artists.set(a.id, { name: a.name, weight: (artists.get(a.id)?.weight || 0) + w });
      for (const [t, w] of songs) t.artists.forEach((a, i) => count(a, i ? w / 2 : w));
      (stars?.items || []).forEach((a) => count(a, 4));
      return {
        artists,
        ids: new Set(songs.map(([t]) => t.id)),
        titles: new Set(songs.map(([t]) => songKey(t))),
        loved: [...(now?.items || []), ...(likes?.items || []).map(songOf)].filter((t) => t?.uri),
      };
    })();
    return job;
  }

  async function page(list) {
    const total = list.items?.total ?? list.tracks?.total ?? 0;
    const offset = total > 100 ? Math.floor(Math.random() * Math.min(12, Math.floor(total / 50))) * 50 : 0;
    const key = `${list.id}:${offset}`;
    if (!pages.has(key)) pages.set(key, (await api().playlistItems(list.id, offset)).items?.map(songOf).filter((t) => t?.uri?.startsWith("spotify:track:")) || []);
    if (pages.size > 80) pages.delete(pages.keys().next().value);
    return pages.get(key);
  }

  // Songs from other people's public playlists that share this taste. A song
  // counts more the more of the artists around it the listener knows.
  // terms: what to look for, extra: artists that count as known too
  async function around(terms, extra = []) {
    if (!api().findPlaylists) return [];
    const me = await know();
    const near = new Set(extra.map((a) => a.id));
    const found = await Promise.all(terms.map((q) => api().findPlaylists(q, 10).catch(() => null)));
    const lists = new Map();
    for (const p of found.flatMap((r) => r?.playlists?.items || [])) {
      const total = p?.items?.total ?? p?.tracks?.total;
      if (p?.id && p.owner?.id !== "spotify" && (total == null || total >= 12)) lists.set(p.id, p);
    }
    const loaded = await Promise.all(mixed([...lists.values()]).slice(0, 7).map((p) => page(p).catch(() => [])));
    const songs = new Map();
    for (const list of loaded) {
      if (list.length < 8) continue;
      const fits = list.filter((t) => t.artists.some((a) => near.has(a.id) || me.artists.has(a.id))).length / list.length;
      if (fits < 0.08) continue; // only the name was similar
      for (const t of list) {
        const s = songs.get(t.id) || { t, score: 0 };
        s.score += fits * (t.artists.some((a) => near.has(a.id)) ? 1.3 : t.artists.some((a) => me.artists.has(a.id)) ? 1.15 : 1);
        songs.set(t.id, s);
      }
    }
    // a little luck, otherwise it would always be the same songs
    for (const s of songs.values()) s.score *= 0.7 + Math.random() * 0.6;
    return [...songs.values()].sort((a, b) => b.score - a.score).map((s) => s.t);
  }

  // other songs by these artists and, one step further, by the people they work with
  async function family(artists) {
    if (!api().findTracks) return [];
    const by = async (a) => ((await api().findTracks(`artist:"${a.name}"`, 10).catch(() => null))?.tracks?.items || []).filter((t) => t?.artists?.some((x) => x.id === a.id));
    const own = (await Promise.all(artists.slice(0, 3).map(by))).flat();
    const ids = new Set(artists.map((a) => a.id));
    const friends = [...new Map(own.flatMap((t) => t.artists).filter((a) => !ids.has(a.id)).map((a) => [a.id, a])).values()];
    const more = (await Promise.all(mixed(friends).slice(0, 3).map(by))).flat();
    return mixed([...own, ...more]);
  }

  // one of the artists that matter right now
  function pickArtist(me, not) {
    const list = [...me.artists].filter(([id]) => !not.has(id));
    let x = Math.random() * list.reduce((s, [, a]) => s + a.weight, 0);
    for (const [id, a] of list) if ((x -= a.weight) <= 0) return { id, ...a };
    return null;
  }

  function fill() {
    const mine = run;
    filling ??= (async () => {
      const me = await know();
      const stars = [];
      for (let i = 0; i < 4; i++) {
        const a = pickArtist(me, new Set(stars.map((s) => s.id)));
        if (a) stars.push(a);
      }
      let songs = await around(stars.map((a) => a.name));
      if (songs.length < 10) songs = [...songs, ...(await family(stars))];
      const seen = new Set([...me.titles, ...pool.map(songKey)]);
      const fresh = songs.filter((t) => !me.ids.has(t.id) && !seen.has(songKey(t)) && seen.add(songKey(t))).slice(0, 40);
      // the likes further down are only known to Spotify
      const saved = fresh.length ? await api().isSaved(fresh.map((t) => t.uri)).catch(() => []) : [];
      if (mine === run) pool.push(...fresh.filter((_, i) => !saved[i]));
    })().finally(() => (filling = null));
    return filling;
  }

  // { track, isNew } or null
  async function surprise() {
    const me = await know();
    const heard = new Set(history().map((h) => h.track?.id));
    const favorite = () => {
      const list = me.loved.filter((t) => t.id !== last && !heard.has(t.id));
      return any(list.length ? list : me.loved);
    };
    let track = null;
    if (Math.random() > 0.22) {
      if (!pool.length) await fill().catch(() => {});
      if (!pool.length && api().similar) pool = await api().similar("");
      track = pool.splice(Math.floor(Math.random() * Math.min(8, pool.length)), 1)[0];
      if (pool.length < 8) fill().catch(() => {}); // ready for the next click
    }
    const isNew = !!track;
    track ??= favorite();
    last = track?.id || "";
    return track ? { track, isNew } : null;
  }

  // ------------------------------------------------------------------
  // Which playlists matter most
  // ------------------------------------------------------------------

  let plays = read(PLAYS);
  let lists = read(LISTS);
  let favorites = new Set(); // artist ids, once they are known

  function note(items) {
    const before = plays[""]?.[1] || 0;
    let newest = before;
    for (const { context, played_at } of items) {
      const at = new Date(played_at).getTime();
      if (!context?.uri || !(at > before)) continue;
      newest = Math.max(newest, at);
      const uri = context.uri.endsWith(":collection") ? "liked" : context.uri;
      const p = plays[uri] || [0, 0];
      plays[uri] = [p[0] + 1, Math.max(p[1], at)];
    }
    if (newest === before) return;
    plays[""] = [0, newest];
    write(PLAYS, plays);
  }

  // what was heard lately, then what was changed lately
  const lastUse = ({ kind, id, added = 0 }) => Math.max(plays[`spotify:${kind}:${id}`]?.[1] || 0, lists[id]?.[2] || 0, added);

  function score({ kind, id, added = 0 }) {
    const ago = (at) => (Date.now() - at) / DAY;
    const p = plays[`spotify:${kind}:${id}`];
    const l = lists[id];
    let s = p ? 4 * Math.exp(-ago(p[1]) / 5) + 1.1 * Math.log2(1 + p[0]) : 0;
    if (l?.[1]?.length && favorites.size) s += 3 * (l[1].filter((a) => favorites.has(a)).length / l[1].length);
    const changed = Math.max(l?.[2] || 0, added);
    if (changed) s += 1.5 * Math.exp(-ago(changed) / 40);
    return s;
  }

  // looks into every playlist once, and again when it has changed
  async function scan(playlists, changed) {
    if (!api().findPlaylists) return;
    const mine = run;
    favorites = new Set([...(await know()).artists].filter(([, a]) => a.weight >= 2).map(([id]) => id));
    if (mine !== run) return;
    changed();
    let news = 0;
    for (const p of playlists.slice(0, 80)) {
      const mark = p.snapshot_id || "-";
      if (lists[p.id]?.[0] === mark) continue;
      try {
        const total = p.items?.total ?? p.tracks?.total ?? 0;
        const entries = (await api().playlistItems(p.id, Math.max(0, total - 50))).items || [];
        if (mine !== run) return;
        lists[p.id] = [mark, entries.map((e) => songOf(e)?.artists?.[0]?.id).filter(Boolean), Math.max(0, ...entries.map((e) => new Date(e.added_at || 0).getTime() || 0))];
      } catch (e) {
        if (e.status !== 403 && e.status !== 404) break; // too many questions or offline: go on next time
        lists[p.id] = [mark, [], 0];
      }
      if (++news % 12 === 0) changed();
      await wait(280);
    }
    if (!news) return;
    write(LISTS, lists);
    changed();
  }

  // ------------------------------------------------------------------
  // New albums and singles by the favorite artists, looked up once a day
  // ------------------------------------------------------------------

  async function releases() {
    const saved = read(NEWS);
    if (Date.now() - (saved.at || 0) < DAY) return saved.albums;
    const me = await know();
    const stars = [...me.artists].sort((a, b) => b[1].weight - a[1].weight).slice(0, 14);
    const found = [];
    for (const [id] of stars) {
      try {
        found.push(...((await api().artistAlbums(id)).items || []));
      } catch (e) {
        if (e.status === 429) break;
      }
      await wait(200);
    }
    const seen = new Set();
    const albums = found
      .filter((a) => a?.id && !seen.has(a.id) && seen.add(a.id) && (api().similar || Date.now() - new Date(a.release_date).getTime() < 100 * DAY))
      .sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)))
      .slice(0, 20)
      .map((a) => ({ id: a.id, name: a.name, images: a.images, artists: a.artists?.map((x) => ({ id: x.id, name: x.name })) }));
    if (!api().similar && found.length) write(NEWS, { at: Date.now(), albums });
    return albums;
  }

  // an endless-feeling playlist around one artist
  async function mix(artist) {
    const me = await know();
    const loved = mixed(me.loved.filter((t) => t.artists.some((a) => a.id === artist.id))).slice(0, 5);
    const [near, own] = await Promise.all([around([artist.name, `${artist.name} mix`], [artist]), family([artist])]);
    const rest = near.length ? near : api().similar ? await api().similar("") : [];
    const seen = new Set();
    const list = [];
    for (let i = 0; i < Math.max(rest.length, own.length) && list.length < 50; i++) {
      // two of the neighborhood, one of the family, now and then a favorite
      for (const t of [rest[i * 2], rest[i * 2 + 1], own[i], i % 3 ? null : loved[i / 3]]) if (t && !seen.has(songKey(t)) && seen.add(songKey(t))) list.push(t);
    }
    return list;
  }

  function reset() {
    run++;
    job = filling = null;
    pool = [];
    pages.clear();
    plays = read(PLAYS);
    lists = read(LISTS);
    favorites = new Set();
  }

  return { know, around, family, surprise, prepare: () => pool.length || fill().catch(() => {}), note, lastUse, score, scan, releases, mix, reset };
}
