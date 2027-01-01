// How long was something really heard? Nachklang counts every second itself, so
// the numbers are right at once. Spotify's list of recent plays arrives late
// and only adds what was played elsewhere (js/stats.js puts both together).
import { store } from "./store.js";

const LIVE = "nk.listening"; // the song that is playing, in case the app closes
const GAP = 90000; // longer than this without a look: the computer was asleep

// done(play) gets [end in s, heard seconds, track id, start in s] after every song
export function createListening({ done }) {
  let live = null; // { id, start, heard, at }, heard in milliseconds
  let seen = 0;
  let saved = 0;
  let last = 0; // position at the last look

  const play = () => live && [Math.round(live.at / 1000), Math.round(live.heard / 1000), live.id, Math.round(live.start / 1000)];

  function finish() {
    const p = play();
    live = null;
    store.remove(LIVE);
    if (p && p[1] >= 5) done(p);
    return !!p;
  }

  // left over from the last time
  try {
    live = JSON.parse(store.get(LIVE));
    if (live?.id && live.heard > 0) finish();
  } catch {
    /* unreadable, then there is nothing to add */
  }
  live = null;

  // about once a second; returns true when a song has just ended
  function tick({ id, duration, position, playing }) {
    const now = Date.now();
    const passed = now - seen;
    seen = now;
    const again = live && live.id === id && position < 5000 && last > position + 20000 && live.heard > 30000;
    const ended = live && (live.id !== id || again) ? finish() : false;
    last = position;
    if (!id) return ended;
    if (playing && position < duration) {
      live ||= { id, start: now, heard: 0, at: now };
      if (passed > 0 && passed < GAP && !ended) live.heard += passed;
      live.at = now;
      if (now - saved > 10000) {
        saved = now;
        store.set(LIVE, JSON.stringify(live));
      }
    }
    return ended;
  }

  return { tick, play };
}
