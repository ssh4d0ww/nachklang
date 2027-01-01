// The heartbeat. The desktop app looks up the tempo by itself (js/facts.js);
// where the beat falls is not in any catalog. Most electronic tracks start
// right on it, otherwise a single tap moves it into place. If nobody knows the
// tempo, the heart beats freely until you tap along.
import { adjust } from "./adjust.js";
import { store } from "./store.js";
import { motionOn } from "./motion.js";

const KEY = "nk.beats"; // { trackId: [bpm, offset in ms] }
const MIN_TAPS = 4;
const MAX_TRACKS = 500;

function load() {
  try {
    return JSON.parse(store.get(KEY) || "{}") || {};
  } catch {
    return {};
  }
}

const mod = (a, n) => ((a % n) + n) % n;

// Best fitting beat grid through all taps (least squares). Tapping is
// imprecise, so the result gets better with every tap.
export function fitBeat(taps) {
  if (taps.length < MIN_TAPS) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
  const typical = gaps[Math.floor(gaps.length / 2)];
  // a missed tap counts as two beats
  let n = 0;
  const idx = taps.map((t, i) => (i ? (n += Math.max(1, Math.round((t - taps[i - 1]) / typical))) : 0));
  const mx = idx.reduce((a, b) => a + b) / idx.length;
  const my = taps.reduce((a, b) => a + b) / taps.length;
  let num = 0;
  let den = 0;
  idx.forEach((x, i) => {
    num += (x - mx) * (taps[i] - my);
    den += (x - mx) ** 2;
  });
  let bpm = 60000 / (num / den);
  if (!(bpm >= 40 && bpm <= 260)) return null;
  // most tracks have a whole number of beats per minute
  const whole = Math.round(bpm);
  bpm = Math.abs(bpm - whole) < Math.max(0.15, 6 / taps.length ** 1.5) ? whole : Math.round(bpm * 10) / 10;
  const period = 60000 / bpm;
  return { bpm, offset: mod(my - mx * period, period) };
}

export function createBeat({ button, label, clear, cover, glow, chip }) {
  let beats = load();
  let id = null;
  let clock = 0; // own, smooth copy of the track position
  let last = 0;
  let taps = [];
  let resting = true;

  let auto = null; // tempo from the catalog
  let approx = false; // calculated from another version of the song
  let free = 120; // tempo of the free heartbeat

  const known = () => {
    if (id && beats[id]) return { bpm: beats[id][0], offset: beats[id][1] };
    return auto ? { bpm: auto, offset: 0 } : null;
  };

  function save() {
    const keys = Object.keys(beats);
    if (keys.length > MAX_TRACKS) delete beats[keys[0]];
    try {
      store.set(KEY, JSON.stringify(beats));
    } catch {
      /* storage full: the beat then only lasts until the page closes */
    }
  }

  function paint() {
    const b = known();
    const left = MIN_TAPS - taps.length;
    const own = !!(id && beats[id]);
    if (!b && taps.length && left > 0) label.textContent = `Keep tapping: ${left}`;
    else if (!b) label.textContent = "Free heartbeat · tap along to match it";
    else label.textContent = `${approx && !own ? "about " : ""}${Math.round(b.bpm)} BPM${own ? "" : " · tap once on the beat"}`;
    clear.hidden = !own;
    chip.textContent = b ? `${approx && !own ? "~" : ""}${Math.round(b.bpm)} BPM` : "";
  }

  function setTrack(next) {
    if (next === id) return;
    id = next;
    auto = null;
    approx = false;
    taps = [];
    button.disabled = !id;
    paint();
  }

  function setTempo(track, bpm, guessed = false) {
    if (track !== id || auto === bpm) return;
    auto = bpm;
    approx = guessed;
    paint();
  }

  function tap() {
    if (!id) return;
    if (taps.length && clock - taps[taps.length - 1] > 2500) taps = [];
    // jumped back in the track
    if (taps.length && clock <= taps[taps.length - 1]) taps = [];
    taps.push(clock);
    let fit = fitBeat(taps);
    // the catalog knows the tempo better than our fingers: only take the
    // position from the taps. A calculated tempo gives way to four taps.
    if (auto && (!fit || (!approx && Math.abs(fit.bpm / auto - 1) < 0.05))) fit = { bpm: auto, offset: mod(taps[taps.length - 1], 60000 / auto) };
    if (fit) {
      delete beats[id]; // move to the end, the oldest entries go first
      beats[id] = [fit.bpm, Math.round(fit.offset)];
      save();
    }
    paint();
    if (motionOn()) button.animate([{ transform: "scale(0.94)" }, { transform: "scale(1)" }], { duration: 180, easing: "ease-out" });
  }

  function rest() {
    if (resting) return;
    resting = true;
    cover.style.scale = "";
    glow.style.opacity = "";
  }

  // called every frame while the app is open, returns how strong the beat is (0 to 1)
  function frame(position, { playing, visible }) {
    const now = performance.now();
    if (playing) clock += now - last;
    last = now;
    // Reported positions jump around a little. Follow them slowly so the
    // beat stays even, but jump along when the user seeks.
    const drift = position - clock;
    clock = Math.abs(drift) > 350 || !playing ? position : clock + drift * 0.006;
    if (!playing || !motionOn() || !adjust.beat) {
      rest();
      return 0;
    }
    const b = known();
    let hit; // 1 right on the beat, then falling to 0
    if (b) hit = Math.exp((-5 * mod(clock - b.offset, 60000 / b.bpm)) / (60000 / b.bpm));
    else hit = Math.exp((-5 * mod(clock, 60000 / free)) / (60000 / free)) * 0.8;
    if (!visible) {
      rest();
      return hit;
    }
    resting = false;
    cover.style.scale = adjust.cover ? String(1 + (hit * 0.024 * adjust.music) / 100) : "";
    glow.style.opacity = String(0.3 + hit * 0.45);
    return hit;
  }

  button.addEventListener("pointerdown", (e) => {
    if (e.button === 0) tap();
  });
  // keyboard: clicks without a pointer have detail 0
  button.addEventListener("click", (e) => {
    if (e.detail === 0) tap();
  });
  clear.addEventListener("click", () => {
    delete beats[id];
    taps = [];
    save();
    paint();
  });

  return { setTrack, setTempo, setFree: (bpm) => (free = bpm), frame };
}
