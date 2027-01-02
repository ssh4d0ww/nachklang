// Everything that only exists in the Android app (see android/). There the music
// plays in the Spotify app of the phone. Spotify's library for Android tells us
// what happens there and passes on commands, so nothing of this costs a request
// to Spotify's servers. Only the library, search and the queue need those.
import { cache } from "./cache.js";
import { store } from "./store.js";

const P = window.nkPhone;
export const isPhone = !!P;

const TURN_KEY = "nk.turn";
const RECENT_KEY = "nk.phoneRecent";
const MAX_RECENT = 30;
const MAX_QUEUE = 20;
const PAUSE_MS = 3 * 60000; // after this long without music the display may turn off

export class PhoneError extends Error {
  constructor(message, code, detail = "") {
    super(message);
    this.code = code;
    this.detail = detail; // what Spotify said
  }
}

const SETUP =
  "Spotify does not recognise Nachklang yet. Usually the Android package name or the SHA-1 fingerprint is missing in the dashboard. Add both there in one go and press Save, then try again.";

const HINTS = {
  CouldNotFindSpotifyApp: "The Spotify app is not installed on this phone.",
  NotLoggedInException: "Please log in to the Spotify app first.",
  AuthenticationFailedException: SETUP,
  UserNotAuthorizedException: SETUP,
  NotAllowed: SETUP,
  NoAnswer: "Spotify does not answer. Open it with the button below, wait a moment and come back here.",
  OfflineModeException: "The Spotify app is in offline mode. Please turn that off for connecting.",
  UnsupportedFeatureVersionException: "Please update the Spotify app.",
};

// ---- messages ----

let calls = 0;
const open = new Map();
const on = {}; // event -> function

function call(what, more = {}) {
  return new Promise((resolve, reject) => {
    const id = ++calls;
    open.set(id, { resolve, reject });
    P.postMessage(JSON.stringify({ ...more, id, do: what }));
  });
}

function hear(m) {
  if (m.event) return on[m.event]?.(m);
  const waiting = open.get(m.id);
  open.delete(m.id);
  if (!waiting) return;
  if (m.code) waiting.reject(new PhoneError(HINTS[m.code] || m.error || m.code, m.code, m.error));
  else waiting.resolve(m.value);
}

// ---- what is playing ----

let now = null; // the last state Spotify has told, and when
let context = null;
let changed = () => {};

const idOf = (uri) => String(uri || "").split(":").pop();

// "spotify:image:ab67…" -> the address of the picture
function imageUrl(raw) {
  const id = /^spotify:image:([0-9a-f]{20,})$/.exec(raw || "")?.[1];
  return id ? `https://i.scdn.co/image/${id}` : /^https:/.test(raw || "") ? raw : "";
}

// the same shape as the answers of Spotify's Web API
function toTrack(t) {
  const url = imageUrl(t.image);
  const images = url ? [{ url, width: 640, height: 640 }] : [];
  const album = { id: idOf(t.album?.uri), uri: t.album?.uri, name: t.album?.name || "", images };
  const same = { id: idOf(t.uri), uri: t.uri, name: t.name, duration_ms: t.duration };
  if (t.episode) return { ...same, type: "episode", images, show: { name: t.album?.name || t.artists?.[0]?.name || "", images } };
  return { ...same, type: "track", album, artists: (t.artists || []).map((a) => ({ id: idOf(a.uri), uri: a.uri, name: a.name })) };
}

on.state = (m) => {
  const item = m.track ? toTrack(m.track) : null;
  if (item && item.id !== now?.item?.id && item.type === "track" && m.playing) remember(item);
  now = { ...m, item, at: performance.now() };
  changed();
};

on.context = (m) => {
  context = m.uri ? m : null;
  changed();
};

const recent = () => {
  try {
    return JSON.parse(store.get(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
};

// Spotify only tells its history on the web, so we keep a short one ourselves
function remember(track) {
  const list = recent();
  if (list[0]?.track.id === track.id) return;
  store.set(RECENT_KEY, JSON.stringify([{ played_at: new Date().toISOString(), track, context: null }, ...list].slice(0, MAX_RECENT)));
}

const DEVICE = { id: "this-phone", name: "This phone", type: "Smartphone", is_active: true, supports_volume: false, volume_percent: 100 };
const REPEAT = ["off", "track", "context"];

// lists: the Web API (js/api.js) once the login allows it. The library, search
// and the queue come from there; what plays is always up to the Spotify app.
export function createPhoneApi(lists = null) {
  const none = async () => ({ items: [], total: 0, next: null });
  const nothing = async () => null;
  const later = async () => {
    throw new PhoneError("Connect your library first.", "later");
  };

  async function play(device, body) {
    if (!body || (!body.uris && !body.context_uri)) return call("resume");
    // the Spotify app can start a list, but not at a certain song without its place
    if (lists && (body.uris?.length > 1 || body.offset?.uri)) {
      try {
        return await lists.play(undefined, body);
      } catch {
        // for example if nothing has played for a while: do it step by step
      }
    }
    if (body.context_uri) {
      if (body.offset?.position != null) return call("playAt", { uri: body.context_uri, index: body.offset.position });
      return call("play", { uri: body.offset?.uri || body.context_uri });
    }
    const [first, ...rest] = body.uris.slice(body.offset?.position || 0);
    await call("play", { uri: first });
    for (const uri of rest.slice(0, MAX_QUEUE)) await call("queue", { uri });
    return null;
  }

  // the library is different now: forget what was known about it
  const heart = async (what, uri) => {
    const r = await call(what, { uri });
    for (const path of ["/me/library", "/me/tracks"]) cache.drop(path);
    return r;
  };
  const single = (uris) => typeof uris === "string" && uris.startsWith("spotify:track:");

  return {
    me: nothing, search: async () => ({}), findTracks: async () => ({ tracks: { items: [] } }), findPlaylists: async () => ({ playlists: { items: [] } }),
    top: none, myPlaylists: none, playlistItems: none, savedTracks: none, savedAlbums: none, savedShows: none,
    albumTracks: none, showEpisodes: none, artistAlbums: none,
    playlist: later, show: later, album: later, artist: later, track: later,
    queue: async () => ({ currently_playing: now?.item || null, queue: [] }),
    recent: async () => ({ items: recent() }),
    ...lists,

    kind: "phone",
    lists: !!lists,
    async playbackState() {
      if (!now?.item) return now ? { device: DEVICE, item: null } : null;
      const progress = Math.min(now.item.duration_ms, now.position + (now.playing ? performance.now() - now.at : 0));
      return {
        device: DEVICE,
        shuffle_state: now.shuffle,
        repeat_state: REPEAT[now.repeat] || "off",
        progress_ms: progress,
        is_playing: now.playing,
        item: now.item,
        context: context && { uri: context.uri, type: context.type, name: context.title },
      };
    },
    play,
    pause: () => call("pause"),
    next: () => call("next"),
    previous: () => call("previous"),
    seek: (ms) => call("seek", { to: Math.round(ms) }),
    shuffle: (wanted) => call("shuffle", { on: !!wanted }),
    repeat: (mode) => call("repeat", { mode: Math.max(0, REPEAT.indexOf(mode)) }),
    volume: nothing,
    devices: async () => ({ devices: [DEVICE] }),
    transfer: () => call("here"),
    addToQueue: (uri) => call("queue", { uri }),
    isSaved: async (uris) => (single(uris) || !lists ? [await call("isSaved", { uri: [uris].flat()[0] })] : lists.isSaved(uris)),
    save: (uris) => (single(uris) || !lists ? heart("save", [uris].flat()[0]) : lists.save(uris)),
    unsave: (uris) => (single(uris) || !lists ? heart("unsave", [uris].flat()[0]) : lists.unsave(uris)),
  };
}

// ---- connecting ----

// Spotify's window "Do you allow this app?". wanted: { clientId, scopes, state, challenge }
export async function allow(wanted) {
  const answer = await call("allow", wanted);
  if (answer.error === "cancelled") throw new PhoneError("The permission window was closed before you agreed.", "Cancelled");
  if (!answer.ok) throw new PhoneError(HINTS.NotAllowed, "NotAllowed", answer.error);
  return answer;
}

// ask: a person has pressed the button, so Spotify may open its own window.
// permit() asks for everything Nachklang needs. The phone itself makes sure that
// there is always an answer.
export async function connect(clientId, ask, permit, step = () => {}) {
  try {
    step(`connect, ask ${ask}`);
    return await call("connect", { clientId, ask });
  } catch (e) {
    step(`${e.code}: ${e.detail}`);
    if (!ask || e.code !== "UserNotAuthorizedException") throw e;
  }
  step("open Spotify's permission window");
  await permit();
  step("permission: yes");
  try {
    return await call("connect", { clientId, ask });
  } catch (e) {
    step(`${e.code}: ${e.detail}`);
    throw e;
  }
}

// opens Spotify and connects while it is in front
export const wakeSpotify = (clientId) => call("wake", { clientId });
export const openSpotify = () => call("openSpotify");

// ---- tempo and key of songs, like desktop/src/facts.rs does it ----

const within = (v, from, to) => (v >= from && v <= to ? v : null);

const ask = async (path) => JSON.parse(await call("facts", { path })).content || [];

export const trackFacts = (ids) =>
  Promise.all(
    ids.slice(0, 8).map(async (id) => {
      const [f] = await ask(`/audio-features?ids=${encodeURIComponent(id)}`);
      return f ? { bpm: within(f.tempo, 40, 260), loudness: within(f.loudness, -40, -0.01), key: within(f.key, 0, 11), mode: f.mode, sound: null } : {};
    })
  );

// name and cover behind a link, like desktop/src/links.rs does it
export async function linkCard(kind, id) {
  const { title, thumbnail_url } = JSON.parse(await call("card", { kind, id }));
  return title ? { title, image: thumbnail_url } : null;
}

// ---- turning the phone, full screen, display on ----

export const turning = {
  get: () => store.get(TURN_KEY) !== "off",
  set(wanted) {
    store.set(TURN_KEY, wanted ? "on" : "off");
    call("turn", { on: wanted });
  },
};

// actions: { changed, lost, back, cinema, playing }
export async function setupPhone(actions) {
  if (!isPhone) return null;
  const root = document.documentElement;
  root.classList.add("phone");
  P.onmessage = (e) => hear(JSON.parse(e.data));
  changed = actions.changed;
  on.lost = (m) => actions.lost(HINTS[m.code] || "The connection to Spotify is gone.", m.code);
  on.back = () => actions.back() || call("leave");

  const edges = ({ top = 0, right = 0, bottom = 0, left = 0 }) => {
    for (const [name, v] of Object.entries({ top, right, bottom, left })) root.style.setProperty(`--safe-${name}`, `${v}px`);
  };
  on.insets = (m) => edges(m.insets);

  // sideways: the cinema, upright: back to the app
  let opened = false; // by turning
  on.turn = ({ sideways }) => {
    if (!turning.get()) return;
    if (sideways && !actions.cinema.isOpen()) {
      actions.cinema.show();
      opened = actions.cinema.isOpen();
    } else if (!sideways && opened) {
      opened = false;
      actions.cinema.hide();
    }
  };

  // tell the phone when that matters, not more often
  let told = "";
  let lastMusic = 0;
  setInterval(() => {
    const showing = actions.cinema.isOpen();
    if (actions.playing()) lastMusic = Date.now();
    const awake = showing && Date.now() - lastMusic < PAUSE_MS;
    if (told === `${showing} ${awake}`) return;
    told = `${showing} ${awake}`;
    call("cinema", { open: showing, awake });
  }, 400);

  // the web page's own clipboard does not always work here
  Object.defineProperty(navigator, "clipboard", { value: { writeText: (text) => call("copy", { text }) } });

  const about = await call("hello");
  edges(about.insets);
  if (!turning.get()) call("turn", { on: false });
  return { ...about, start: () => on.turn({ sideways: about.sideways }) };
}

// one line for the report: what Spotify would recommend, to plan the home screen
export async function phoneReport() {
  const lists = await call("lists").catch((e) => `failed: ${e.code} ${e.message}`);
  const demand = await call("canPlayOnDemand").catch((e) => `failed: ${e.code}`);
  return [`android, on demand: ${demand}`, `state: ${now ? `${now.playing ? "playing" : "paused"}, ${now.item?.uri}, context ${context?.uri || "none"}` : "none"}`, `lists: ${Array.isArray(lists) ? lists.map(([title, uri, playable, more]) => `${title} (${uri.split(":").slice(0, 3).join(":")}${playable ? ", playable" : ""}${more ? ", more" : ""})`).join("; ") || "none" : lists}`];
}
