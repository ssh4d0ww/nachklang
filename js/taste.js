// What this listener likes, worked out from what Spotify shares: recent plays,
// top songs, the newest likes. It answers three questions: which songs would
// fit (people who made playlists with the same artists know best), which
// playlists matter most right now, and what is new from the favorite artists.
import { store } from "./store.js";
import { isDesktop, trackFacts } from "./desktop.js";
import { base, plain } from "./titles.js";

const DAY = 24 * 3600e3;
const PLAYS = "nk.contexts"; // { uri: [songs heard from it, last time], "": [0, newest entry seen] }
const LISTS = "nk.lists2"; // { playlistId: [snapshot, artist ids of the newest songs, last change by the listener, song ids] }
const LIKING = "nk.liking"; // { artistId: what skips and likes said, -4 to 6 }
const STYLE = "nk.surprise"; // how daring "Surprise me" is
const NEWS = "nk.news"; // { at, albums }
const POOL = "nk.pool"; // new songs found for "Surprise me", so that a restart does not search again
const SCAN = "nk.scan"; // { at, n }: playlists looked into within the last hour
const PER_HOUR = 12;

// favorites: how often an old favorite comes, known: weight of artists the
// listener knows, unknown: weight of all others
const STYLES = {
  close: { favorites: 0.35, known: 1.9, unknown: 0.55 },
  balanced: { favorites: 0.18, known: 1.25, unknown: 1 },
  bold: { favorites: 0.04, known: 0.45, unknown: 1.5 },
};
export const surpriseStyle = () => (STYLES[store.get(STYLE)] ? store.get(STYLE) : "balanced");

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
// some songs in playlists of others do not exist in this country; the music would stop there
export const playable = (t) => t?.is_playable !== false && !(Array.isArray(t?.available_markets) && !t.available_markets.length);

export function createTaste({ api, history }) {
  let job = null; // promise of what we know
  let run = 0; // goes up when somebody else logs in
  const pages = new Map(); // playlist page -> songs
  let pool = savedPool(); // new songs for "Surprise me", best first
  let ready = null; // the next surprise, chosen in advance
  let liking = read(LIKING);
  let sound = null; // promise of how the favorites sound
  let filling = null;
  let last = "";

  function savedPool() {
    const p = read(POOL);
    return Array.isArray(p.songs) && Date.now() - p.at < 7 * DAY ? p.songs : [];
  }

  function savePool() {
    if (api().similar) return; // demo
    write(POOL, {
      at: Date.now(),
      songs: pool.slice(0, 40).map((t) => ({ id: t.id, uri: t.uri, name: t.name, type: t.type, explicit: t.explicit, duration_ms: t.duration_ms, artists: t.artists?.map((a) => ({ id: a.id, name: a.name, uri: a.uri })), album: t.album && { id: t.album.id, name: t.album.name, uri: t.album.uri, images: t.album.images } })),
    });
  }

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
        // what was on in the last hour says most about the mood
        ...history().map((h, i) => [h.track, i < 12 ? 5 : 2.5]),
        ...(now?.items || []).map((t) => [t, 3]),
        ...(likes?.items || []).map((e) => [songOf(e), 2]),
        ...(longer?.items || []).map((t) => [t, 1]),
      ].filter(([t]) => t?.artists?.length);
      const artists = new Map(); // id -> { name, weight }
      const count = (a, w) => a?.id && artists.set(a.id, { name: a.name, weight: (artists.get(a.id)?.weight || 0) + w });
      for (const [t, w] of songs) t.artists.forEach((a, i) => count(a, i ? w / 2 : w));
      (stars?.items || []).forEach((a) => count(a, 4));
      for (const [id, a] of artists) a.weight = Math.max(0, a.weight * Math.exp(0.22 * (liking[id] || 0)));
      return {
        artists,
        ids: new Set(songs.map(([t]) => t.id)),
        titles: new Set(songs.map(([t]) => songKey(t))),
        loved: [...(now?.items || []), ...(likes?.items || []).map(songOf)].filter((t) => t?.uri),
      };
    })();
    return job;
  }

  const opinion = (t) => (t.artists || []).reduce((s, a) => s + (liking[a.id] || 0), 0);

  // A song that Nachklang chose was skipped, heard to the end or liked
  function learn(track, by) {
    for (const a of track?.artists || []) if (a.id) liking[a.id] = Math.max(-4, Math.min(6, (liking[a.id] || 0) + by));
    const ids = Object.keys(liking);
    if (ids.length > 600) delete liking[ids[0]];
    write(LIKING, liking);
    if (by < 0) {
      pool = pool.filter((t) => opinion(t) > -2);
      if (ready?.track && opinion(ready.track) <= -2) ready = null;
    }
  }

  // ------------------------------------------------------------------
  // How it sounds (only in the desktop app): energy, mood and so on
  // ------------------------------------------------------------------

  const soundOf = async (list) => {
    const out = [];
    for (let i = 0; i < list.length; i += 8) out.push(...(await trackFacts(list.slice(i, i + 8).map((t) => t.id))));
    return out;
  };

  // middle and spread of every value over the current favorites
  function profile() {
    sound ??= (async () => {
      const me = await know();
      const known = (await soundOf([...history().slice(0, 12).map((h) => h.track), ...me.loved.slice(0, 28)].filter((t) => t?.id))).map((f) => f?.sound).filter(Boolean);
      if (known.length < 6) return null;
      return known[0].map((_, i) => {
        const v = known.map((s) => s[i]);
        const middle = v.reduce((a, b) => a + b) / v.length;
        return [middle, Math.max(0.09, Math.sqrt(v.reduce((a, b) => a + (b - middle) ** 2, 0) / v.length))];
      });
    })().catch(() => null);
    return sound;
  }

  // the best sounding first; songs nobody has measured stay in the middle
  async function bySound(songs) {
    const like = isDesktop && songs.length ? await profile() : null;
    if (!like) return songs;
    const facts = await soundOf(songs.slice(0, 24)).catch(() => []);
    const far = songs.map((_, i) => {
      const s = facts[i]?.sound;
      return s ? like.reduce((sum, [m, w], k) => sum + Math.abs(s[k] - m) / w, 0) / like.length : 1.15;
    });
    return songs
      .map((t, i) => [t, far[i] + i * 0.03])
      .filter(([, d], i) => far[i] < 2.1)
      .sort((a, b) => a[1] - b[1])
      .map(([t]) => t);
  }

  async function page(list) {
    const total = list.items?.total ?? list.tracks?.total ?? 0;
    const offset = total > 100 ? Math.floor(Math.random() * Math.min(12, Math.floor(total / 50))) * 50 : 0;
    const key = `${list.id}:${offset}`;
    if (!pages.has(key)) pages.set(key, (await api().playlistItems(list.id, offset, 3 * 24 * 60)).items?.map(songOf).filter((t) => t?.uri?.startsWith("spotify:track:") && playable(t)) || []);
    if (pages.size > 80) pages.delete(pages.keys().next().value);
    return pages.get(key);
  }

  // Songs from other people's public playlists that share this taste. A song
  // counts more the more of the artists around it the listener knows.
  // terms: what to look for, extra: artists that count as known too
  async function around(terms, extra = [], weigh = { known: 1.15, unknown: 1 }) {
    if (!api().findPlaylists) return [];
    const me = await know();
    const near = new Set(extra.map((a) => a.id));
    const found = await Promise.all(terms.map((q) => api().findPlaylists(q, 10).catch(() => null)));
    const lists = new Map();
    for (const p of found.flatMap((r) => r?.playlists?.items || [])) {
      const total = p?.items?.total ?? p?.tracks?.total;
      if (p?.id && p.owner?.id !== "spotify" && (total == null || total >= 12)) lists.set(p.id, p);
    }
    const loaded = await Promise.all(mixed([...lists.values()]).slice(0, 5).map((p) => page(p).catch(() => [])));
    const songs = new Map();
    for (const list of loaded) {
      if (list.length < 8) continue;
      const fits = list.filter((t) => t.artists.some((a) => near.has(a.id) || me.artists.has(a.id))).length / list.length;
      if (fits < 0.08) continue; // only the name was similar
      for (const t of list) {
        const s = songs.get(t.id) || { t, score: 0 };
        s.score += fits * (t.artists.some((a) => near.has(a.id)) ? 1.3 : t.artists.some((a) => me.artists.has(a.id)) ? weigh.known : weigh.unknown);
        songs.set(t.id, s);
      }
    }
    // a little luck, otherwise it would always be the same songs
    for (const s of songs.values()) s.score *= (0.7 + Math.random() * 0.6) * Math.exp(0.22 * opinion(s.t));
    return [...songs.values()].filter((s) => opinion(s.t) > -2).sort((a, b) => b.score - a.score).map((s) => s.t);
  }

  // other songs by these artists and, one step further, by the people they work with
  async function family(artists) {
    if (!api().findTracks) return [];
    const by = async (a) => ((await api().findTracks(`artist:"${a.name}"`, 10).catch(() => null))?.tracks?.items || []).filter((t) => t?.artists?.some((x) => x.id === a.id) && playable(t));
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
      let songs = await around(stars.map((a) => a.name), [], STYLES[surpriseStyle()]);
      if (songs.length < 10) songs = [...songs, ...(await family(stars))];
      const seen = new Set([...me.titles, ...pool.map(songKey)]);
      const fresh = songs.filter((t) => !me.ids.has(t.id) && !seen.has(songKey(t)) && seen.add(songKey(t))).slice(0, 40);
      // the likes further down are only known to Spotify
      const saved = fresh.length ? await api().isSaved(fresh.map((t) => t.uri)).catch(() => []) : [];
      const best = await bySound(fresh.filter((t, i) => !saved[i] && opinion(t) > -2));
      if (mine === run) {
        pool.push(...best);
        savePool();
      }
    })().finally(() => (filling = null));
    return filling;
  }

  // { track, isNew } or null
  async function choose() {
    const me = await know();
    const heard = new Set(history().map((h) => h.track?.id));
    const favorite = () => {
      const list = me.loved.filter((t) => t.id !== last && !heard.has(t.id) && opinion(t) > -2);
      return any(list.length ? list : me.loved);
    };
    let track = null;
    if (Math.random() > STYLES[surpriseStyle()].favorites) {
      if (!pool.length) {
        api().hurry?.(); // somebody waits for this
        await fill().catch(() => {});
      }
      if (!pool.length && api().similar) pool = await api().similar("");
      // mostly the best one, now and then one of the next
      track = pool.splice(Math.floor(Math.random() ** 2 * Math.min(6, pool.length)), 1)[0];
      savePool();
      if (pool.length < 6) fill().catch(() => {}); // ready for the next click
    }
    const isNew = !!track;
    track ??= favorite();
    last = track?.id || "";
    return track ? { track, isNew } : null;
  }

  async function surprise() {
    const now = ready || (await choose());
    ready = null;
    return now;
  }

  // the surprise after this one, so that everything around it can be prepared
  const peek = async () => (ready ??= await choose());

  function setStyle(name) {
    store.set(STYLE, name);
    pool = [];
    savePool();
    ready = null;
    fill().catch(() => {});
  }

  // ------------------------------------------------------------------
  // Which playlists matter most
  // ------------------------------------------------------------------

  let plays = read(PLAYS);
  let lists = read(LISTS);
  let favorites = new Set(); // artist ids, once they are known
  let loved = new Set(); // ids of the songs that are on right now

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

  // when it was heard last; for what was never heard: when the listener added
  // something. What other people add to their playlists does not count.
  const lastUse = ({ kind, id, added = 0 }) => plays[`spotify:${kind}:${id}`]?.[1] || Math.max(lists[id]?.[2] || 0, added);

  function score({ kind, id, added = 0 }) {
    const ago = (at) => (Date.now() - at) / DAY;
    const p = plays[`spotify:${kind}:${id}`];
    const l = lists[id];
    let s = p ? 4 * Math.exp(-ago(p[1]) / 5) + 1.1 * Math.log2(1 + p[0]) : 0;
    // songs from right now in it, and artists that fit
    if (l?.[3]?.length) s += 0.9 * Math.min(6, l[3].filter((t) => loved.has(t)).length);
    if (l?.[1]?.length && favorites.size) s += 3 * (l[1].filter((a) => favorites.has(a)).length / l[1].length);
    const changed = Math.max(l?.[2] || 0, added);
    if (changed) s += 1.8 * Math.exp(-ago(changed) / 40);
    return s;
  }

  // Looks into every playlist once, and again when it has changed. A few per
  // hour: with many playlists this takes some days, but Spotify stays friendly.
  async function scan(playlists, who, changed) {
    if (!api().findPlaylists) return;
    const mine = run;
    const me = await know();
    loved = me.ids;
    favorites = new Set([...me.artists].filter(([, a]) => a.weight >= 2).map(([id]) => id));
    if (mine !== run) return;
    changed();
    let news = 0;
    let hour = read(SCAN);
    if (!(Date.now() - hour.at < 3600e3)) hour = { at: Date.now(), n: 0 };
    for (const p of playlists.slice(0, 120)) {
      const mark = p.snapshot_id || "-";
      if (lists[p.id]?.[0] === mark) continue;
      if (hour.n >= PER_HOUR && !api().similar) break;
      hour.n++;
      write(SCAN, hour);
      try {
        const total = p.items?.total ?? p.tracks?.total ?? 0;
        const entries = (await api().playlistItems(p.id, Math.max(0, total - 50))).items || [];
        if (mine !== run) return;
        const mineToo = (e) => (e.added_by?.id ? e.added_by.id === who : p.owner?.id === who);
        lists[p.id] = [mark, entries.map((e) => songOf(e)?.artists?.[0]?.id).filter(Boolean), Math.max(0, ...entries.filter(mineToo).map((e) => new Date(e.added_at || 0).getTime() || 0)), entries.map((e) => songOf(e)?.id).filter(Boolean)];
      } catch (e) {
        if (e.status !== 403 && e.status !== 404) break; // too many questions or offline: go on next time
        lists[p.id] = [mark, [], 0, []];
      }
      if (++news % 6 === 0) changed();
      await wait(api().similar ? 50 : 4000);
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
    if (Date.now() - (saved.at || 0) < (saved.partly ? DAY / 6 : DAY)) return saved.albums;
    const me = await know();
    const stars = [...me.artists].sort((a, b) => b[1].weight - a[1].weight).slice(0, 12);
    const found = [];
    let partly = false;
    for (const [id] of stars) {
      try {
        found.push(...((await api().artistAlbums(id)).items || []));
      } catch (e) {
        partly = true;
        if (e.status === 429) break;
      }
      await wait(api().similar ? 20 : 4000);
    }
    const seen = new Set();
    const albums = found
      .filter((a) => a?.id && !seen.has(a.id) && seen.add(a.id) && (api().similar || Date.now() - new Date(a.release_date).getTime() < 100 * DAY))
      .sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)))
      .slice(0, 20)
      .map((a) => ({ id: a.id, name: a.name, images: a.images, artists: a.artists?.map((x) => ({ id: x.id, name: x.name })) }));
    const all = partly && albums.length < (saved.albums?.length || 0) ? saved.albums : albums;
    if (!api().similar) write(NEWS, { at: Date.now(), albums: all, partly });
    return all;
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
    job = filling = sound = ready = null;
    liking = read(LIKING);
    loved = new Set();
    pool = savedPool();
    pages.clear();
    plays = read(PLAYS);
    lists = read(LISTS);
    favorites = new Set();
  }

  // if everything else fails: something the listener likes for sure
  const safe = async () => mixed((await know()).loved).slice(0, 20);

  return { safe, know, around, family, surprise, peek, setStyle, learn, prepare: () => pool.length || fill().catch(() => {}), note, lastUse, score, scan, releases, mix, reset };
}
