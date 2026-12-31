// Tempo and loudness of tracks, looked up once and then remembered.
// Only in the desktop app: browsers may not ask the databases directly.
import { isDesktop, trackFacts } from "./desktop.js";
import { store } from "./store.js";

const KEY = "nk.facts"; // { trackId: [bpm or 0, loudness or 0] }
const OFF = "nk.factsOff";
const MAX = 1500;

let cache = null;

function all() {
  try {
    cache ??= JSON.parse(store.get(KEY) || "{}") || {};
  } catch {
    cache = {};
  }
  return cache;
}

export const factsAvailable = isDesktop;
export const factsWanted = () => isDesktop && store.get(OFF) !== "yes";
export const setFactsWanted = (on) => store.set(OFF, on ? "no" : "yes");

const pack = (f) => ({ bpm: f?.[0] || null, loudness: f?.[1] || null });

// what we already know, without asking anyone
export const knownFacts = (id) => pack(factsWanted() ? all()[id] : null);

export async function lookUp(track) {
  if (!factsWanted() || !track?.id || track.item?.type === "episode") return pack(null);
  const facts = all();
  if (!facts[track.id]) {
    const artist = track.item?.artists?.[0]?.name || track.artists;
    let found;
    try {
      found = await trackFacts({ id: track.id, title: track.name, artist, seconds: track.duration / 1000 });
    } catch (e) {
      console.info("Tempo lookup:", String(e));
      return pack(null); // offline or similar: try again next time
    }
    facts[track.id] = [found?.bpm || 0, found?.loudness || 0];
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
