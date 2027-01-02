// Tempo and loudness of tracks, looked up once and then remembered.
// Spotify does not share them with small apps and forbids analyzing its audio,
// so the desktop app asks ReccoBeats, which knows Spotify's track ids.
// Slowed and sped-up versions are often missing there. Then another version of
// the same song helps: twice as long means half the tempo.
import { isDesktop, trackFacts as askDesktop } from "./desktop.js";
import { isPhone, trackFacts as askPhone } from "./phone.js";
import { store } from "./store.js";
import { base, isRemix, isRetimed, plain } from "./titles.js";

const KEY = "nk.facts3"; // { trackId: [bpm or 0, loudness or 0, 1 if calculated from another version, key or -1, major] }
const OFF = "nk.factsOff";
const MAX = 1500;

for (const old of ["nk.facts", "nk.facts2"]) store.remove(old);

let cache = null;

function all() {
  try {
    cache ??= JSON.parse(store.get(KEY) || "{}") || {};
  } catch {
    cache = {};
  }
  return cache;
}

const trackFacts = isPhone ? askPhone : askDesktop;

export const factsAvailable = isDesktop || isPhone;
export const factsWanted = () => factsAvailable && store.get(OFF) !== "yes";
export const setFactsWanted = (on) => store.set(OFF, on ? "no" : "yes");

const NOTES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

// The wheel DJs use: songs with the same number, or one next to it, go well
// together. 8B is C major, 8A is A minor.
export function camelot(key, major) {
  const number = ((key * 7 + (major ? 7 : 4)) % 12) + 1;
  return { code: `${number}${major ? "B" : "A"}`, number, major: !!major, name: `${NOTES[key]} ${major ? "major" : "minor"}` };
}

// played slower, a song also gets lower
const shifted = (key, tempo) => (key == null ? -1 : (((key + Math.round(12 * Math.log2(tempo))) % 12) + 12) % 12);

const pack = (f) => ({ bpm: f?.[0] || null, loudness: f?.[1] || null, approx: !!f?.[2], key: f?.[3] >= 0 ? camelot(f[3], f[4]) : null });

// what we already know, without asking anyone
export const knownFacts = (id) => pack(factsWanted() ? all()[id] : null);

// the tempo this listener usually hears, for tracks nobody knows
export function typicalTempo() {
  const list = Object.values(all()).map((f) => f[0]).filter(Boolean).sort((a, b) => a - b);
  return list.length > 4 ? Math.round(list[list.length >> 1]) : 120;
}

// Other entries of the same song. tempo: factor from their tempo to ours.
export function versions(track, candidates) {
  const list = [];
  for (const c of candidates) {
    if (!c?.id || c.id === track.id || base(c.name) !== base(track.name)) continue;
    if (!c.artists?.some((a) => track.artists.some((b) => plain(a.name) === plain(b.name)))) continue;
    const ratio = c.duration_ms / track.duration_ms;
    if (plain(c.name) === plain(track.name) && Math.abs(c.duration_ms - track.duration_ms) < 2000) list.push({ id: c.id, tempo: 1, exact: true });
    else if (isRemix(c.name) !== isRemix(track.name)) continue;
    else if (isRetimed(c.name) || isRetimed(track.name)) {
      if (ratio > 0.5 && ratio < 1.9) list.push({ id: c.id, tempo: ratio, exact: false });
    } else list.push({ id: c.id, tempo: 1, exact: false }); // shorter or longer cut
  }
  return list.sort((a, b) => b.exact - a.exact).slice(0, 8);
}

async function search(item, findTracks) {
  const [own] = await trackFacts([item.id]);
  if (own?.bpm) return [own.bpm, own.loudness || 0, 0, own.key ?? -1, own.mode ?? 1];
  const title = item.name.replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g, "").trim() || item.name;
  const found = await findTracks(`${title} ${item.artists?.[0]?.name || ""}`, 10).catch(() => null);
  const others = versions(item, found?.tracks?.items || []);
  const facts = others.length ? await trackFacts(others.map((o) => o.id)) : [];
  const i = facts.findIndex((f) => f?.bpm);
  if (i < 0) return [0, own?.loudness || 0, 0];
  const bpm = Math.round(facts[i].bpm * others[i].tempo * 10) / 10;
  return [bpm, own?.loudness || facts[i].loudness || 0, others[i].exact ? 0 : 1, shifted(facts[i].key, others[i].tempo), facts[i].mode ?? 1];
}

export async function lookUp(track, findTracks) {
  if (!factsWanted() || !track?.id || !track.item || track.item.type === "episode") return pack(null);
  const facts = all();
  if (!facts[track.id]) {
    let found;
    try {
      found = await search(track.item, findTracks);
    } catch (e) {
      console.info("Tempo lookup:", String(e));
      return pack(null); // offline or similar: try again next time
    }
    // the phone cannot look for other versions yet
    if (isPhone && !found[0]) return pack(null);
    facts[track.id] = found;
    const keys = Object.keys(facts);
    if (keys.length > MAX) delete facts[keys[0]];
    try {
      store.set(KEY, JSON.stringify(facts));
    } catch {
      /* storage full: remembered until the app closes */
    }
  }
  return pack(facts[track.id]);
}
