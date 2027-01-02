// Nachklang – app logic
import { CONFIG } from "./config.js";
import { store } from "./store.js";
import * as auth from "./auth.js";
import { createSpotifyApi } from "./api.js";
import { createDemoApi } from "./demo.js";
import { blurredCover, coverTint, sceneColors, vivid } from "./color.js";
import { icon, deviceIcon, hydrateIcons } from "./icons.js";
import { createLibrary } from "./library.js";
import { createHome } from "./home.js";
import { createBeat } from "./beat.js";
import { autostart, isDesktop, keepInTray, mediaKeys, setupDesktop, openPage } from "./desktop.js";
import { allow, connect as connectPhone, createPhoneApi, isPhone, openSpotify, phoneReport, setupPhone, turning, wakeSpotify } from "./phone.js";
import { adjust, chosenColors, setupAdjust } from "./adjust.js";
import { createCinema } from "./cinema.js";
import { cache } from "./cache.js";
import * as gate from "./gate.js";
import { createListening } from "./listening.js";
import { add, createStats, record, load as loadPlays } from "./stats.js";
import { createSync, REPO as SYNC_REPO } from "./sync.js";
import { hearts, nudge, rings, setupPlay } from "./play.js";
import { createSpeaker, levelWanted, setLevelWanted, setSpeakerWanted, speakerWanted } from "./speaker.js";
import { factsAvailable, factsWanted, knownFacts, lookUp, setFactsWanted, typicalTempo } from "./facts.js";
import { createThemePicker, gradient, rgb, savedTheme, themeColors, THEMES } from "./themes.js";
import { glide, growPanel, setupTips, shrinkPanel } from "./ui.js";
import { createEcho } from "./echo.js";
import { createLooks } from "./looks.js";
import { createLinks, DJ_URI, parseLink, parseLinks } from "./links.js";
import { createTaste, surpriseStyle } from "./taste.js";
import { createRadio, radioWanted, setRadioWanted } from "./radio.js";
import { setupScroll } from "./scroll.js";
import { calm } from "./calm.js";
import { log, report } from "./log.js";
import { applyMotion, FLIP_MS, motionOn, motionChosen, setMotion, fly, flipTo, setTitle } from "./motion.js";

const $ = (sel) => document.querySelector(sel);

const el = {
  login: $("#login"),
  player: $("#player"),
  clientSetup: $("#client-setup"),
  clientId: $("#client-id"),
  redirectUri: $("#redirect-uri"),
  cover: $("#cover"),
  title: $("#title"),
  artist: $("#artist"),
  like: $("#btn-like"),
  play: $("#btn-play"),
  shuffle: $("#btn-shuffle"),
  repeat: $("#btn-repeat"),
  progress: $("#progress"),
  track: $("#progress-track"),
  fill: $("#progress-fill"),
  tPos: $("#t-pos"),
  tDur: $("#t-dur"),
  deviceBtn: $("#btn-device"),
  deviceName: $("#device-name"),
  deviceIcon: $("#device-icon"),
  volumeRow: $("#volume-row"),
  volume: $("#volume"),
  demoBadge: $("#demo-badge"),
  side: $("#side"),
  list: $("#list"),
  paneLists: $("#pane-lists"),
  paneLib: $("#pane-lib"),
  coverWrap: $("#cover-wrap"),
  main: $("#main"),
  home: $("#home"),
  page: $("#page"),
  np: $("#np"),
  dockImg: $("#dock-img"),
  dockTitle: $("#dock-title"),
  dockArtist: $("#dock-artist"),
  dockPlay: $("#dock-play"),
  dockProgress: $("#dock-progress"),
  dockTrack: $("#dock-track"),
  dockFill: $("#dock-fill"),
  dockPos: $("#dock-pos"),
  cinemaFill: $("#cinema-fill"),
  dockDur: $("#dock-dur"),
  dockVolumeRow: $("#dock-volume-row"),
  dockVolume: $("#dock-volume"),
  devices: $("#sheet-devices"),
  deviceList: $("#device-list"),
  menu: $("#sheet-menu"),
  menuTitle: $("#menu-title"),
  logout: $("#btn-logout"),
  // the settings move in and out of the page, so keep hold of them
  settings: $("#settings"),
  motion: $("#btn-motion"),
  speaker: $("#btn-speaker"),
  speakerStatus: $("#speaker-status"),
  themeName: $("#theme-name"),
  themeSwatch: $("#theme-swatch"),
  fillKnob: $("#progress-fill-knob"),
  dockKnob: $("#dock-fill-knob"),
  scrim: $("#scrim"),
  toast: $("#toast"),
  bdLayers: [...document.querySelectorAll(".bd-layer")],
};

const MODE_KEY = "nk.mode";

const library = createLibrary({
  api: () => api,
  deviceId: () => deviceId(),
  play: (body) => playBody(body),
  playSong: (track) => playSong(track),
  hoverSong: (track) => radio.similar(track),
  setShuffle: async (on) => {
    try {
      await api.shuffle(on, deviceId());
    } catch {
      /* shuffle is just a bonus */
    }
  },
  played: () => {
    if (!wide.matches) closeSheet();
  },
  queued: () => {
    loadNextUp();
    if (tab === "queue") loadList();
  },
  highlight: () => highlight(),
  needsReconnect: () => asksSpotify() && auth.missingScopes(["playlist-read-private"]).length > 0,
  reconnect: () => connect(),
  toast: (t) => toast(t),
  handleError: (e) => handleError(e),
  overview: (data) => {
    stars = data.artists;
    home.setLibrary({ ...data, score: (x) => (api.kind === "demo" ? 0 : taste.score(x)) });
    learnLinks();
    learnTaste(data.playlists);
  },
  scroller: () => scroller(),
  cardCover: (kind, id) => home.cardCover(kind, id),
  get links() {
    return links;
  },
  dj: () => ({ on: onDj(), here: api.kind === "demo" || isOwnDevice(state?.device), playing: !!state?.playing, talking: !!state?.talking, device: state?.device?.name || "another device" }),
  djHere: () => djHere(),
  awaitDj: (e) => awaitDj(e),
  togglePlay: () => togglePlay(),
  settle: () => settle([500, 1500, 3000]),
  lastUse: (x) => (api.kind === "demo" ? 0 : taste.lastUse(x)),
  score: (x) => (api.kind === "demo" ? 0 : taste.score(x)),
  tint: (box) => home.tint(box),
  songsOf: (uri) => songsOf(uri),
  mix: (artist) => taste.mix(artist),
  artist: (id) => stars.find((a) => a.id === id) || { id, name: "" },
  viewChanged: (open, can) => {
    $("#btn-back").disabled = !can.back;
    $("#btn-forward").disabled = !can.forward;
    showPage(open);
  },
  renderStats: (view, paint) => stats.render(view, paint),
  statsRange: (range) => stats.setRange(range),
  settings: () => {
    el.settings.hidden = false;
    return el.settings;
  },
});

// Spotify's own playlists (js/links.js)
const links = createLinks({
  changed: () => {
    library.redraw();
    home.setMixes(links.all());
  },
});
let stars = []; // favorite artists

// the same numbers on every device (js/sync.js)
const sync = createSync({
  own: loadPlays,
  name: () => (isPhone ? phoneName : isDesktop ? "Windows PC" : /iPhone|iPad/.exec(navigator.userAgent)?.[0] || "Browser"),
  changed: () => {
    if (api && api.kind !== "demo" && recentAt) paintTimes();
  },
});
let phoneName = "Phone";

// the demo only remembers plays until it is closed
const listening = createListening({ done: (play) => {
  if (api?.kind === "demo") return api.addPlay(play);
  add(play);
  sync.soon();
} });

const stats = createStats({
  others: () => sync.others(),
  devices: () => sync.status()?.devices.length || 1,
  live: () => listening.play(),
  api: () => api,
  locked: () => api?.kind === "phone" && !api.lists || asksSpotify() && auth.missingScopes(["user-top-read"]).length > 0,
});

const cinema = createCinema({
  jump: (n) => jump(n),
  busy: () => !!openSheetEl,
  look: () => looks.current(),
  togglePlay: () => togglePlay(),
  toast: (t) => toast(t),
  swipe: (dir) => skip(dir),
});

const looks = createLooks({ canvas: $("#look-canvas"), heroCanvas: $("#hero-canvas"), sheet: $("#sheet-looks"), picked: () => cinema.lookChanged(true) });
let lookedAt = null; // the song the current look belongs to
let adjusting = null;
adjusting = setupAdjust({
  box: $("#adjust"),
  song: () => lights,
  changed(key) {
    if (key === "colors") paintLights();
    looks.redraw();
    cinema.adjusted();
  },
});

// the same API for everything that can wait
let patient = null;
const patientApi = () => {
  if (patient?.of !== api) patient = { of: api, api: asksSpotify() ? calm(api) : api };
  return patient.api;
};

const taste = createTaste({ api: patientApi, history: () => history });

const radio = createRadio({ taste, api: patientApi, heard: () => trail.map((t) => t.id) });

const home = createHome({
  openStats: () => library.openStats(),
  openDj: (e) => {
    if (onDj()) e.preventDefault();
    else awaitDj(e);
    library.openDj();
  },
  open: (kind, id, source) => library.open(kind, id, source),
  playEntity: (kind, id, shuffle) => library.playEntity(kind, id, shuffle),
  playRecent: (uri, context) => playFromList(uri, context),
  playList: (uris, position) => playBody({ uris, offset: { position } }).catch(handleError),
  togglePlay: () => togglePlay(),
  openPlayer: (from) => openPlayer(from),
});

const echo = createEcho($("#echo"), $("#hero-img"));
const beat = createBeat({ button: $("#beat"), label: $("#beat-label"), clear: $("#beat-clear"), cover: el.cover, glow: $("#cover-glow"), chip: $("#dock-bpm") });
const embedded = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
const wide = window.matchMedia("(min-width: 900px) and (min-height: 560px)");

let api = null;
// does it get its lists from Spotify's servers? On the phone that needs a login.
const asksSpotify = () => api?.kind === "spotify" || !!api?.lists;
let state = null; // processed playback state (see normalize)
let fetchedAt = 0; // when state.progress was measured
let pollTimer = null;
let quietUntil = 0; // after our own actions: ignore stale responses
let pollErrors = 0;
let likeFor = null;
let seekMs = null;
let tab = "library";
let openSheetEl = null;
let lastSecond = -1;

// ------------------------------------------------------------------
// Startup
// ------------------------------------------------------------------

async function init() {
  applyMotion();
  hydrateIcons();
  bindEvents();
  setupPlay();
  setupTips();
  createThemePicker({ root: $("#theme-picker"), onPick: applyTheme });
  applyTheme();
  setupDesktop({ toggle: () => press("play"), next: () => press("next"), previous: () => press("prev") });
  registerServiceWorker();
  const phone = isPhone ? await preparePhone() : null;

  try {
    if (!isPhone && await auth.handleRedirect()) {
      store.set(MODE_KEY, "spotify");
      toast("Connected to Spotify");
    }
  } catch (e) {
    toast(e.message, 4000);
  }

  const wanted = new URLSearchParams(location.search).has("demo") ? "demo" : store.get(MODE_KEY);
  if (wanted === "demo") startDemo();
  else if (isPhone) {
    showLogin();
    if (wanted === "phone" && auth.getClientId()) startPhone();
  } else if (auth.isLoggedIn()) startSpotify();
  else showLogin();
  phone?.start();

  sync.start();
  paintSync();
  requestAnimationFrame(tick);
}

// ---- Settings: the same stats on all devices ----

function paintSync() {
  const s = sync.status();
  $("#sync-setup").hidden = !!s;
  $("#sync-on").hidden = !s;
  const ago = (at) => {
    const m = Math.round((Date.now() - at) / 60000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
  };
  $("#sync-state").textContent = !s ? "Off. Right now every device counts for itself" : s.error || (s.last ? `${s.devices.length} ${s.devices.length === 1 ? "device" : "devices"}, up to date ${ago(s.last)}` : "Connecting…");
  if (!s) return;
  $("#sync-devices").innerHTML = s.devices.map(() => `<li><b></b><small></small></li>`).join("");
  s.devices.forEach((d, i) => {
    const li = $("#sync-devices").children[i];
    li.querySelector("b").textContent = d.here ? `${d.name} (this one)` : d.name;
    li.querySelector("small").textContent = d.at ? `Last song ${ago(d.at * 1000)}` : "Nothing heard yet";
  });
  $("#sync-info").textContent = s.error || `In the private repository ${s.owner}/${SYNC_REPO}. New plays arrive within about ten minutes, or at once when you open Nachklang.`;
}

function bindSync() {
  const links = { repo: `https://github.com/new?${new URLSearchParams({ name: SYNC_REPO, visibility: "private", description: "Listening times of Nachklang" })}`, key: `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: "Nachklang", description: "Lets Nachklang keep the listening stats of your devices in sync", expires_in: "none", contents: "write" })}` };
  for (const a of document.querySelectorAll("#sheet-sync [data-web]")) {
    a.href = links[a.dataset.web];
    a.addEventListener("click", (e) => {
      if (!isDesktop) return;
      e.preventDefault();
      openPage(a.href).catch((err) => toast(String(err), 4000));
    });
  }
  const error = $("#sync-error");
  $("#sync-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const field = $("#sync-key");
    const button = e.currentTarget.querySelector("button");
    button.disabled = true;
    error.textContent = "";
    try {
      await sync.connect(field.value);
      field.value = "";
      toast("Your devices count together now");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      button.disabled = false;
      paintSync();
    }
  });
  $("#sync-now").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    await sync.now();
    $("#sync-now").disabled = false;
    paintSync();
  });
  $("#sync-off").addEventListener("click", () => {
    sync.disconnect();
    paintSync();
    toast("This device counts for itself again");
  });
  $("#btn-sync").addEventListener("click", (e) => {
    paintSync();
    openSheet($("#sheet-sync"), e.currentTarget);
  });
  setInterval(() => !el.settings.hidden && paintSync(), 20000);
}

function showLogin() {
  stopPolling();
  speaker.stop();
  cinema.hide();
  api = null;
  el.player.hidden = true;
  el.login.hidden = false;
  el.redirectUri.textContent = CONFIG.redirectUri;
  const missing = !auth.getClientId();
  el.clientSetup.hidden = !missing && !!CONFIG.clientId;
  el.clientId.value = auth.getClientId();
  setBackdrop(null);
  // Spotify login does not work inside an embedded preview (iframe)
  if (embedded) {
    el.clientSetup.hidden = true;
    $("#btn-login").hidden = true;
    $("#embed-note").hidden = false;
  }
}

function startSpotify() {
  api = createSpotifyApi();
  paintLimit();
  store.set(MODE_KEY, "spotify");
  enterPlayer();
}

// ------------------------------------------------------------------
// The Android app: the music plays in the Spotify app on the same phone
// ------------------------------------------------------------------

const phoneStatus = $("#phone-status");
const phoneSteps = []; // what happened while connecting, for "Copy details"
let phoneBusy = false;

// how: "ask" after pressing the button, "wake" to open Spotify first, otherwise quietly
async function startPhone(how = "") {
  if (phoneBusy) return;
  phoneBusy = true;
  const button = $("#btn-login");
  button.disabled = true;
  button.textContent = "Connecting…";
  phoneStatus.hidden = true;
  const step = (text) => {
    phoneSteps.push(`${new Date().toLocaleTimeString("en-GB")} ${text}`);
    phoneSteps.splice(0, phoneSteps.length - 30);
    log(`phone: ${text}`);
  };
  try {
    const id = auth.getClientId();
    if (how === "wake") {
      step("wake Spotify");
      await wakeSpotify(id);
    } else await connectPhone(id, how === "ask", () => permitPhone(step), step);
    step("connected");
    if (api?.kind === "demo") return; // started in the meantime
    phoneTries = 0;
    store.set(MODE_KEY, "phone");
    if (api?.kind === "phone") refresh();
    else {
      api = phoneApi();
      enterPlayer();
    }
  } catch (e) {
    step(`failed: ${e.code} ${e.detail || ""}`);
    if (api?.kind === "phone") lostPhone(e.message, e.code);
    else if (!api) {
      if (el.login.hidden) showLogin();
      phoneStatus.hidden = false;
      $("#phone-error").textContent = e.message;
      $("#phone-code").textContent = [e.code, e.detail].filter(Boolean).join(": ");
      $("#btn-wake").hidden = e.code !== "NoAnswer";
      phoneStatus.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  } finally {
    phoneBusy = false;
    button.disabled = false;
    button.textContent = "Connect with Spotify";
  }
}

const phoneApi = () => createPhoneApi(auth.isLoggedIn() && !auth.missingScopes().length ? createSpotifyApi() : null);

// Spotify's window asks for everything at once. What it gives back is the login
// for the library; without it, controlling the music still works.
async function permitPhone(step = () => {}) {
  let allowed = false;
  try {
    await auth.loginWith(async (wanted) => {
      const answer = await allow(wanted);
      allowed = true;
      return answer;
    }, "nachklang://login");
    step("library: yes");
  } catch (e) {
    step(`library: ${e.code || ""} ${e.detail || e.message}`);
    if (!allowed) throw e;
    return e;
  }
}

// the music goes on, only the library needs a new login
function loseLibrary() {
  if (api?.kind !== "phone" || !api.lists) return;
  auth.logout();
  api = createPhoneApi();
  enterPlayer();
}

async function connectLibrary(e) {
  const button = e.currentTarget;
  button.disabled = true;
  try {
    const failed = await permitPhone((text) => log(`phone: ${text}`));
    if (failed) throw failed;
    api = phoneApi();
    enterPlayer();
    toast("Your library is here");
  } catch (error) {
    toast(error.detail ? `${error.message} (${error.detail})` : error.message, 5000);
  } finally {
    button.disabled = false;
  }
}

// Android closes the Spotify app now and then. Try twice, then ask.
let phoneTries = 0;

function lostPhone(message, code) {
  log(`phone lost: ${code}`);
  if (api?.kind !== "phone") return;
  if (phoneTries++ < 2) return setTimeout(() => startPhone(), 1500 * phoneTries);
  phoneTries = 0;
  toast(message, 5000);
  api = null;
  showLogin();
}

// the back gesture closes what is open; false: nothing was
function goBack() {
  if (openSheetEl) closeSheet();
  else if (cinema.pickerOpen()) cinema.closePicker();
  else if (cinema.isOpen()) cinema.hide();
  else if (el.player.hidden) return false;
  else if (el.player.classList.contains("np-open")) closePlayer();
  else if (!el.page.hidden) library.back();
  else return false;
  return true;
}

async function preparePhone() {
  const about = await setupPhone({
    changed: () => api?.kind === "phone" && refresh(),
    lost: lostPhone,
    back: goBack,
    cinema: { isOpen: cinema.isOpen, hide: cinema.hide, show: () => !el.player.hidden && (closeSheet(), cinema.show()) },
    playing: () => !!state?.playing,
  });
  if (about.phone) phoneName = about.phone;
  for (const [id, value] of [["package", about.package], ["fingerprint", about.fingerprint], ["redirect", about.redirect]]) {
    const row = $(`#phone-setup [data-copy="${id}"]`);
    row.querySelector("code").textContent = value;
    row.addEventListener("click", () => navigator.clipboard.writeText(value).then(() => toast("Copied")));
  }
  $("#web-setup").hidden = true;
  $("#phone-setup").hidden = false;
  $("#btn-wake").addEventListener("click", () => startPhone("wake"));
  $("#btn-details").addEventListener("click", () => {
    const facts = `Nachklang ${about.version}, Android ${about.android}, ${about.phone}, Spotify ${about.spotify}\n${about.package}\n${about.fingerprint}`;
    navigator.clipboard.writeText([facts, ...phoneSteps].join("\n")).then(() => toast("Copied"));
  });
  const open = $("#btn-open-spotify");
  open.hidden = false;
  open.addEventListener("click", () => {
    closeSheet();
    openSpotify().catch(handleError);
  });
  auth.onLost(loseLibrary);
  $("#btn-lists").addEventListener("click", connectLibrary);
  const turn = $("#btn-turn");
  turn.hidden = false;
  turn.setAttribute("aria-checked", String(turning.get()));
  turn.addEventListener("click", () => {
    turning.set(!turning.get());
    turn.setAttribute("aria-checked", String(turning.get()));
  });
  return about;
}

// log in to Spotify; the browser leaves the page here, the desktop app stays
async function connect() {
  if (isPhone) return startPhone("ask");
  try {
    if (isDesktop) toast("Continue in your browser…", 4000);
    if (await auth.login({ speaker: speakerWanted() })) {
      toast("Connected to Spotify");
      startSpotify();
    }
  } catch (e) {
    toast(e.message, 4000);
  }
}

// ------------------------------------------------------------------
// Playing on this device
// ------------------------------------------------------------------

const speaker = createSpeaker({
  onChange: (s) => {
    el.speakerStatus.textContent = s.message;
    if (s.state === "ready") {
      ownId = s.id;
      if (lost && Date.now() - lost.at < 180000) {
        // the connection was gone for a moment: go on where it stopped
        log("player back, going on");
        const from = lost.state;
        patiently(() => playResume(s.id, from)).then(() => settle([600, 1600, 3200]), (e) => log(`going on failed: ${e.message}`));
      } else refresh();
      lost = null;
    } else if (s.state === "starting" && state?.playing && state.device?.id === ownId) {
      log("player lost its connection");
      lost = { at: Date.now(), state: { ...state, progress: currentPosition() } };
    } else if (s.state !== "starting") {
      if (s.state === "error") log(`player error: ${s.message}`);
      lost = null;
    }
  },
  // a song that cannot be played: go on with the next one
  onError: (message) => {
    log(`song cannot be played: ${message}`);
    setTimeout(async () => {
      await refresh();
      if (state?.playing && currentPosition() > 1500) return;
      if (upcoming.length) api.next(deviceId()).then(() => settle(), () => carryOn(state));
      else carryOn(state);
    }, 1500);
  },
  // Our own player says what it does, that costs no request to Spotify
  onState: (s) => {
    clearTimeout(ownTimer);
    ownTimer = setTimeout(() => (s ? takeOwn(s) : refresh()), s?.loading ? 500 : 60);
  },
});

let ownTimer = null;
let ownId = null; // our own player, also while it is reconnecting
let lost = null; // what played when the connection broke

const isOwnDevice = (d) => !!d?.id && d.id === speaker.status().id;

const speakerAllowed = () => auth.missingScopes(CONFIG.speakerScopes).length === 0;

function updateSpeaker() {
  const spotify = api?.kind === "spotify";
  const on = spotify && speakerWanted();
  el.speaker.hidden = !spotify;
  el.speaker.setAttribute("aria-checked", String(on));
  if (on && speakerAllowed()) speaker.start();
  else {
    speaker.stop();
    if (on) el.speakerStatus.textContent = "Log in again to allow it";
  }
}

async function toggleSpeaker() {
  const on = !speakerWanted();
  setSpeakerWanted(on);
  updateSpeaker();
  if (on && !speakerAllowed()) connect();
}

// where to play when nothing is active
const fallbackDevice = (list) => list.find((d) => d.is_active) || list.find((d) => d.id === speaker.status().id) || null;

function startDemo() {
  api = createDemoApi();
  store.set(MODE_KEY, "demo");
  toast("Demo: music and devices are simulated");
  enterPlayer();
}

function enterPlayer() {
  el.login.hidden = true;
  el.player.hidden = false;
  document.documentElement.classList.toggle("phone-live", api.kind === "phone");
  document.documentElement.classList.toggle("phone-plain", api.kind === "phone" && !api.lists);
  el.demoBadge.hidden = api.kind !== "demo";
  $("#logout-label").textContent = api.kind === "demo" ? "End demo" : "Log out";
  el.menuTitle.textContent = "Nachklang";
  state = null;
  likeFor = null;
  recentTried = false;
  library.reset();
  home.reset();
  stats.reset();
  radio.reset();
  taste.reset();
  tasteFor = null;
  history = [];
  upcoming = [];
  trail = [];
  plan = null;
  recentAt = 0;
  showPlayer(false);
  showPage(false);
  paintMotion();
  if (!motionOn() && !motionChosen()) toast("Animations are off in your system settings. You can turn them on in the settings.", 6000);
  render();
  refresh();
  startPolling();
  updateSpeaker();
  library.show(); // also fills the home screen
  if (wide.matches && tab !== "library") showTab(tab);
  if (api.mixes) links.demo(api.mixes());
  else links.load();
  home.setMixes(links.all());
  loadRecent();
  loadLoved();
  api
    .me()
    .then((me) => {
      if (!me?.display_name) return;
      el.menuTitle.textContent = me.display_name;
      paintMe(me);
      home.setName(api.kind === "demo" ? "" : me.display_name);
    })
    .catch(() => {});
}

// ------------------------------------------------------------------
// Fetching playback state
// ------------------------------------------------------------------

function normalize(raw) {
  if (!raw || !raw.item) {
    return raw?.device ? { device: raw.device, empty: true } : null;
  }
  const item = raw.item;
  const episode = item.type === "episode";
  const images = (episode ? item.images || item.show?.images : item.album?.images) || [];
  return {
    id: item.id,
    uri: item.uri,
    name: item.name,
    artists: episode ? item.show?.name || "" : (item.artists || []).map((a) => a.name).join(", "),
    album: item.album?.name || "",
    cover: pickImage(images, 640),
    duration: item.duration_ms || 0,
    progress: raw.progress_ms || 0,
    playing: !!raw.is_playing,
    shuffle: !!raw.shuffle_state,
    repeat: raw.repeat_state || "off",
    device: raw.device || null,
    contextUri: raw.context?.uri || null,
    contextName: raw.context?.name || "",
    item,
  };
}

// ------------------------------------------------------------------
// Remember the last track: when you pause on an iPhone, Spotify reports
// "nothing active" after a short while. The app then keeps showing the last
// track and can resume it from there.
// ------------------------------------------------------------------

const LAST_KEY = "nk.last";
let lastSaved = 0;
let recentTried = false;

function slimItem(item) {
  const img = (list) => (list || []).map(({ url, width, height }) => ({ url, width, height }));
  return {
    id: item.id,
    uri: item.uri,
    type: item.type,
    name: item.name,
    duration_ms: item.duration_ms,
    explicit: item.explicit,
    artists: (item.artists || []).map((a) => ({ id: a.id, name: a.name })),
    album: item.album ? { name: item.album.name, images: img(item.album.images) } : undefined,
    images: item.images ? img(item.images) : undefined,
    show: item.show ? { name: item.show.name, images: img(item.show.images) } : undefined,
  };
}

function saveSnapshot(s, force = false) {
  if (api?.kind !== "spotify" || !s?.id || s.inactive) return;
  if (!force && Date.now() - lastSaved < 5000) return;
  lastSaved = Date.now();
  const snap = {
    item: slimItem(s.item),
    progress: Math.round(s === state ? currentPosition() : s.progress),
    context: s.contextUri,
    shuffle: s.shuffle,
    repeat: s.repeat,
    device: s.device ? { id: s.device.id, name: s.device.name, type: s.device.type } : null,
    at: Date.now(),
  };
  try {
    store.set(LAST_KEY, JSON.stringify(snap));
  } catch {
    /* storage full or blocked: carry on without it */
  }
}

function readSnapshot() {
  try {
    const snap = JSON.parse(store.get(LAST_KEY) || "null");
    // after a week the last track is no longer interesting
    if (!snap?.item?.uri || Date.now() - snap.at > 7 * 864e5) return null;
    return snap;
  } catch {
    return null;
  }
}

// turns the remembered track into a paused state
function snapshotState(raw) {
  const snap = readSnapshot();
  if (!snap) return null;
  const s = normalize({
    item: snap.item,
    progress_ms: snap.progress,
    is_playing: false,
    shuffle_state: snap.shuffle,
    repeat_state: snap.repeat,
    device: raw?.device || snap.device,
    context: snap.context ? { uri: snap.context } : null,
  });
  s.inactive = true;
  return s;
}

// nothing remembered yet: fetch the most recently played track from Spotify
async function seedFromRecent() {
  if (recentTried || api?.kind !== "spotify") return;
  recentTried = true;
  try {
    const r = await api.recent();
    const last = r?.items?.find((i) => i.track);
    if (!last || readSnapshot()) return;
    store.set(LAST_KEY, JSON.stringify({ item: slimItem(last.track), progress: 0, context: last.context?.uri || null, shuffle: false, repeat: "off", device: null, at: Date.now() }));
    if (!state?.id) applyState(snapshotState(null));
  } catch {
    /* then we stay on "Nothing playing" */
  }
}

function pickImage(images, want) {
  if (!images.length) return "";
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  return (sorted.find((i) => (i.width || 0) >= want) || sorted[sorted.length - 1]).url;
}

// What Spotify's player in this app reports, in the form of the Web API
function fromOwn(s) {
  const t = s?.track_window?.current_track;
  if (!t?.id) return null; // nothing, or the DJ talks
  const idOf = (uri) => uri?.split(":").pop();
  // the full answer of the Web API if we have it, it knows a bit more
  const known = [state?.item, ...upcoming, recentTracks.get(t.uri)].find((k) => k?.id === t.id && k.album?.images?.length);
  return {
    item: known || { ...t, duration_ms: t.duration_ms || s.duration, album: { ...t.album, id: idOf(t.album?.uri) }, artists: (t.artists || []).map((a) => ({ id: idOf(a.uri), ...a })) },
    is_playing: !s.paused,
    progress_ms: s.position,
    shuffle_state: !!s.shuffle,
    repeat_state: ["off", "context", "track"][s.repeat_mode] || "off",
    context: s.context?.uri ? { uri: s.context.uri } : null,
    device: { id: speaker.status().id, name: "Nachklang", type: "Computer", is_active: true, supports_volume: true, volume_percent: speaker.volume() },
  };
}

function takeOwn(s) {
  const raw = fromOwn(s);
  if (!raw) return false;
  // right after a click the old song may still be reported
  if (Date.now() < quietUntil && raw.item.id !== state?.id) {
    clearTimeout(ownTimer);
    ownTimer = setTimeout(refresh, quietUntil - Date.now() + 50);
    return true;
  }
  const next = normalize(raw);
  speaker.followVolume();
  saveSnapshot(next);
  applyState(next);
  return true;
}

async function refresh() {
  if (!api) return;
  if (api.kind === "spotify") {
    const own = await speaker.current();
    if (own && takeOwn(own)) return;
  }
  const asked = Date.now();
  try {
    const raw = await api.playbackState();
    pollErrors = 0;
    // an action was faster than this response -> drop it
    if (asked < quietUntil) return;
    let next = normalize(raw);
    // between two songs the DJ talks: there is no track then, but music goes on
    if (!next?.id && raw?.context?.uri === DJ_URI && state?.id) next = { ...state, device: raw.device || state.device, contextUri: DJ_URI, playing: !!raw.is_playing, progress: state.duration, talking: true, inactive: false };
    if (isOwnDevice(next?.device)) speaker.followVolume();
    if (next?.id) next.talking || saveSnapshot(next);
    else if (api.kind === "spotify") {
      next = snapshotState(raw) || next;
      if (!next?.id) seedFromRecent();
    }
    applyState(next);
  } catch (e) {
    handleError(e, true);
  }
}

function applyState(next) {
  const before = state;
  const prevId = state?.id;
  const heard = currentPosition();
  state = next;
  fetchedAt = performance.now();
  render();
  if (state?.id && state.id !== prevId) {
    remember(before);
    learnFrom(before, heard);
    onTrackChange();
    library.refreshLive();
  }
  watch(before, heard);
  followDj();
  if (!state?.id && prevId) {
    setBackdrop(null);
    likeFor = null;
    el.like.setAttribute("aria-pressed", "false");
  }
}

// How long until the next look at what is playing, in milliseconds. Spotify only
// allows an app so many questions, so look when something is likely to change.
function nextLook() {
  const shown = document.visibilityState === "visible";
  if (api?.kind === "demo") return 2000;
  if (api?.kind === "phone") return 5000; // it reports changes by itself
  if (isOwnDevice(state?.device) && !state.inactive) return 5000; // costs no request
  const closed = gate.until("player");
  if (closed) return Math.min(closed - Date.now() + 500, 3600e3);
  if (state?.playing) {
    const left = Math.max(0, state.duration - currentPosition()) + 900; // the next song
    return Math.min(Math.max(left, 2500), !shown ? 60000 : document.hasFocus() ? 10000 : 20000);
  }
  return shown ? (Date.now() - lastMusic < 300000 ? 12000 : 30000) : 180000;
}

let lastMusic = Date.now();

function startPolling() {
  stopPolling();
  const look = async () => {
    if (state?.playing) lastMusic = Date.now();
    await refresh().catch(() => {});
    if (pollTimer) pollTimer = setTimeout(look, nextLook());
  };
  pollTimer = setTimeout(look, nextLook());
}

function stopPolling() {
  clearTimeout(pollTimer);
  pollTimer = null;
}

// ------------------------------------------------------------------
// The DJ. Only Spotify's own app can start it; then Nachklang takes over.
// ------------------------------------------------------------------

const onDj = () => !state?.inactive && state?.contextUri === DJ_URI;
let djUntil = 0; // waiting for it to start somewhere

function awaitDj(e) {
  if (api.kind === "demo") {
    e.preventDefault();
    return playBody({ context_uri: DJ_URI }).catch(handleError);
  }
  djUntil = Date.now() + 3 * 60000;
  toast("Press play on the DJ in Spotify, then it comes over here.", 5000);
}

async function djHere() {
  const id = speaker.status().id;
  if (!id) return openDevices();
  try {
    await api.transfer(id, true);
    toast("The DJ plays here now");
    settle([600, 1600, 3000]);
  } catch (e) {
    handleError(e);
  }
}

let djShown = "";

// after every new state: is the DJ there, and does its page show the truth?
function followDj() {
  const now = onDj() ? [state.device?.id, state.id, state.playing, state.talking].join() : "";
  if (now && state.playing && Date.now() < djUntil && speaker.status().id && !isOwnDevice(state.device)) {
    djUntil = 0;
    djHere();
  }
  if (now === djShown) return;
  djShown = now;
  library.refreshDj();
}

// what the music comes from, above the title
function paintFrom() {
  const uri = state?.id && !state.inactive ? state.contextUri : "";
  const name = !uri ? "" : uri === DJ_URI ? "DJ" : uri.endsWith(":collection") ? "Liked Songs" : library.nameOf(uri) || state.contextName;
  const text = state?.talking ? "The DJ is talking…" : name && `Playing from ${name}`;
  for (const box of [$("#hero-from"), $("#np-from")]) {
    box.hidden = !text;
    if (box.textContent !== text) box.textContent = text;
    box.classList.toggle("is-dj", uri === DJ_URI);
  }
}

// after an action: wait a little, then ask again
function settle(delays = [500, 1500]) {
  // one early and one late look are enough
  if (api?.kind === "spotify") delays = [...new Set([delays[0], delays.at(-1)])];
  quietUntil = Date.now() + delays[0] - 50;
  for (const d of delays) setTimeout(refresh, d);
}

// ------------------------------------------------------------------
// Rendering
// ------------------------------------------------------------------

function render() {
  const s = state;
  const hasTrack = !!s?.id;
  const root = el.player;
  root.classList.toggle("has-track", hasTrack);
  root.classList.toggle("no-track", !hasTrack);
  root.classList.toggle("is-playing", !!s?.playing);
  root.classList.toggle("is-paused", !s?.playing);
  root.classList.toggle("is-inactive", !!s?.inactive);

  if (hasTrack) {
    setTitle(el.title, s.name);
    el.artist.textContent = s.artists;
    if (el.cover.dataset.src !== s.cover) setCover(s.cover);
    el.tDur.textContent = el.dockDur.textContent = fmt(s.duration);
    document.title = `${s.name} · ${s.artists}`;
  } else {
    setTitle(el.title, "Nothing playing");
    el.artist.textContent = s?.device ? `Ready on ${s.device.name}` : "Start Spotify or pick a device.";
    setCover("");
    el.tDur.textContent = el.dockDur.textContent = "0:00";
    el.tPos.textContent = el.dockPos.textContent = "0:00";
    el.fill.style.transform = el.dockFill.style.transform = "scaleX(0)";
    el.fillKnob.style.transform = el.dockKnob.style.transform = "";
    document.title = "Nachklang";
  }

  el.dockTitle.textContent = hasTrack ? s.name : "Nothing playing";
  beat.setTrack(hasTrack ? s.id : null);
  cinema.setTrack(hasTrack ? s : null);
  if (hasTrack && s.id !== lookedAt) {
    if (lookedAt && adjust.change) {
      looks.random();
      cinema.lookChanged(false);
    }
    lookedAt = s.id;
  }
  document.documentElement.classList.toggle("music-on", !!s?.playing);
  el.dockArtist.textContent = el.artist.textContent;
  home.setState(s);
  paintFrom();
  paintDetails();

  el.play.setAttribute("aria-label", s?.playing ? "Pause" : "Play");
  el.dockPlay.setAttribute("aria-label", s?.playing ? "Pause" : "Play");
  el.shuffle.setAttribute("aria-pressed", String(!!s?.shuffle));
  el.repeat.setAttribute("aria-pressed", String(!!s && s.repeat !== "off"));
  el.repeat.classList.toggle("is-one", s?.repeat === "track");

  const dev = s?.device;
  el.deviceName.textContent = dev ? (s?.inactive ? `${dev.name} · paused` : dev.name) : "Choose device";
  el.deviceIcon.innerHTML = dev ? deviceIcon(dev.type) : icon("device");
  el.deviceBtn.classList.toggle("is-live", !!s?.playing);

  const canVolume = !s?.inactive && !!dev && dev.supports_volume !== false && dev.volume_percent != null;
  el.volumeRow.hidden = el.dockVolumeRow.hidden = !canVolume;
  if (canVolume && !volumeTimer) {
    for (const input of [el.volume, el.dockVolume]) {
      if (document.activeElement === input) continue;
      // our own device: the slider position, not the amplitude Spotify reports
      input.value = isOwnDevice(dev) ? speaker.volume() : dev.volume_percent;
      paintRange(input);
    }
  }
}

function setCover(url) {
  el.cover.dataset.src = url;
  if (!url) {
    el.cover.classList.remove("is-loaded");
    el.cover.removeAttribute("src");
    el.dockImg.removeAttribute("src");
    return;
  }
  const img = new Image();
  img.onload = async () => {
    if (el.cover.dataset.src !== url) return;
    // decode before the animation starts, not in the middle of it
    await img.decode().catch(() => {});
    if (el.cover.dataset.src !== url) return;
    // swiped covers slide in from the side, all others flip over like a card
    if (swipeEnter) el.cover.src = url;
    else flipTo(el.cover, url);
    flipTo(el.dockImg, url);
    el.cover.classList.add("is-loaded");
    coverEnter();
  };
  img.src = url;
}

let afterFlip = null;
let laterList = null;

// the musical key in the notation DJs use, every number in its own color
function paintKey(key, approx) {
  for (const box of [$("#dock-key"), $("#np-key")]) {
    box.hidden = !key;
    if (!key) continue;
    box.textContent = key.code;
    box.style.setProperty("--h", String((545 - key.number * 30) % 360));
    box.classList.toggle("is-minor", !key.major);
    box.setAttribute("aria-label", `${approx ? "Probably " : ""}${key.name}. Mixes well with ${key.number}${key.major ? "A" : "B"}, ${(key.number % 12) + 1}${key.code.at(-1)} and ${((key.number + 10) % 12) + 1}${key.code.at(-1)}`);
  }
}

// small print about the song and the stream
function paintDetails() {
  const explicit = !!state?.item?.explicit;
  $("#dock-e").hidden = $("#np-e").hidden = !explicit;
  // only our own player tells how good the sound is
  const quality = state?.id && !state.inactive && isOwnDevice(state.device) ? speaker.quality() : "";
  for (const box of [$("#dock-quality"), $("#np-quality")]) {
    box.textContent = quality;
    box.classList.toggle("is-lossless", quality === "Lossless");
  }
}

// tempo for the heartbeat, loudness for the volume
async function applyFacts() {
  const track = state;
  if (!track?.id) return;
  const use = (f) => {
    beat.setTempo(track.id, f.bpm, f.approx);
    if (state?.id !== track.id) return;
    speaker.setLoudness(f.loudness);
    paintKey(f.key, f.approx);
  };
  beat.setFree(typicalTempo());
  use(knownFacts(track.id));
  use(await lookUp(track, (q, n) => api.findTracks(q, n)));
}

function onTrackChange() {
  applyFacts();
  checkLiked();
  highlight();
  // same cover (e.g. same album): still finish the swipe animation
  if (swipeEnter && el.cover.dataset.src === state.cover) coverEnter();
  // everything else waits until the cover has turned, so nothing gets in its way
  clearTimeout(afterFlip);
  afterFlip = setTimeout(
    () => {
      if (!state?.id) return;
      setBackdrop(state.cover);
      loadRecent();
      loadNextUp();
      if ((wide.matches || openSheetEl === el.side) && tab !== "library") loadList();
    },
    motionOn() ? FLIP_MS + 60 : 0
  );
  // Spotify needs a moment until its queue belongs to the new song
  clearTimeout(laterList);
  laterList = setTimeout(() => (wide.matches || openSheetEl === el.side) && tab === "queue" && loadList(), 1500);
}

// ------------------------------------------------------------------
// What was and what comes: the queue is known in advance, so "next" can react
// immediately, and the cinema mode shows the covers around the current one.
// ------------------------------------------------------------------

let upcoming = []; // tracks from the queue, the next one first
let trail = []; // tracks played before, the latest one last
let plan = null; // similar songs for when the queue ends: { id, list, sent }

const small = (item) => {
  if (!item) return item;
  const t = normalize({ item });
  return { id: item.id, name: t.name, artists: t.artists, cover: t.cover };
};

function showAround() {
  const next = upcoming.length ? upcoming : (plan?.id === state?.id && plan?.list) || [];
  cinema.setAround(trail.slice(-8).reverse().map((t) => small(t.item)), next.slice(0, 8).map((t) => t.name && small(t)));
}

function remember(before) {
  const at = upcoming.findIndex((t) => t.id === state.id);
  if (trail.at(-1)?.id === state.id) {
    // went back
    trail.pop();
    if (before?.item) upcoming.unshift(before.item);
  } else {
    // tracks that were jumped over count too, "previous" leads to them
    const past = [before?.id && before.item, ...(at > 0 ? upcoming.slice(0, at) : [])].filter(Boolean);
    for (const item of past) trail.push({ id: item.id, item, uri: item.uri, context: before.contextUri });
    trail = trail.slice(-40);
    upcoming = at >= 0 ? upcoming.slice(at + 1) : [];
  }
  showAround();
}

let nextFor = null; // the song for which we know what follows
let nextAsked = 0;
let nextTries = { id: null, n: 0 };

async function loadNextUp() {
  const id = state?.id;
  nextAsked = Date.now();
  nextTries = { id, n: nextTries.id === id ? nextTries.n + 1 : 1 };
  try {
    const q = await api.queue();
    // right after a change the queue still belongs to the old song: keepGoing asks again
    if (!id || state?.id !== id || q?.currently_playing?.id !== id) return;
    nextFor = id;
    // with nothing left Spotify repeats the current track
    upcoming = (q.queue || []).filter((t) => t && t.id !== id);
    for (const t of upcoming.slice(0, 4)) {
      const { cover } = normalize({ item: t });
      if (cover) new Image().src = cover;
    }
    showAround();
    if (!upcoming.length) planAhead();
  } catch {
    /* keepGoing asks again */
  }
}

// ------------------------------------------------------------------
// Similar songs (js/radio.js)
// ------------------------------------------------------------------

async function planAhead() {
  const { id, item } = state;
  // found nothing? Try again after a while
  if (plan?.id === id && (plan.list.length || plan.busy || plan.tries > 4 || Date.now() - plan.at < 15000 * 3 ** (plan.tries - 1))) return;
  if (!goesOn() || onDj()) return; // the DJ chooses its own songs
  // this song came from the last plan: what is left of it fits as well
  const place = plan?.list.findIndex((t) => t.id === id) ?? -1;
  const left = place >= 0 ? plan.list.slice(place + 1) : [];
  const mine = (plan = { id, list: [], sent: false, busy: true, at: Date.now(), tries: plan?.id === id ? plan.tries + 1 : 1 });
  let list = left.length >= 5 ? left : await radio.similar(item);
  if (!list.length && mine.tries > 1) list = await taste.safe().catch(() => []);
  mine.busy = false;
  if (plan !== mine) return;
  // some sources only know ids: get name and cover of the first few
  const first = await Promise.all(list.slice(0, 5).map((t) => (t.name ? t : api.track(t.id).catch(() => t))));
  if (plan !== mine) return;
  mine.list = [...first.filter(Boolean), ...list.slice(5)].filter((t) => t.id !== id);
  if (!mine.list.length) log("no similar songs found yet");
  showAround();
  if (tab === "queue") loadList();
}

// Every second: is it clear what comes next? Before the song ends, a similar
// one goes into the queue.
function keepGoing() {
  if (!state?.id || !state.playing || state.inactive || state.repeat !== "off" || onDj() || !api || (api.kind === "phone" && !api.lists)) return;
  // again after 4, 8, 16 ... seconds, and not for ever
  const tries = nextTries.id === state.id ? nextTries.n : 0;
  if (nextFor !== state.id && tries < 6 && Date.now() - nextAsked > 2000 * 2 ** tries) return loadNextUp();
  if (nextFor !== state.id || upcoming.length || !goesOn()) return;
  planAhead();
  if (!plan?.list.length || plan.sent || plan.id !== state.id || state.duration - currentPosition() > 40000) return;
  const mine = plan;
  mine.sent = true;
  judge(mine.list[0]);
  api.addToQueue(mine.list[0].uri, deviceId()).then(
    () => {
      if (plan === mine) upcoming = mine.list[0].name ? [mine.list[0]] : [];
    },
    (e) => {
      if (e.status !== 429) log(`next song not accepted: ${e.status} ${e.message}`);
      setTimeout(() => (mine.sent = false), e.status === 429 ? 20000 : 4000);
    }
  );
}

// on the phone the Spotify app goes on with similar songs by itself
const goesOn = () => radioWanted() && api?.kind !== "phone";

// Something that keeps the music going: if Spotify only asks for a short break,
// do it right after that
async function patiently(job) {
  try {
    return await job();
  } catch (e) {
    if (e.status !== 429 || !(e.retryAfter <= 130)) throw e;
    await new Promise((r) => setTimeout(r, (e.retryAfter + 1) * 1000));
    return job();
  }
}

// The safety net: the music ended although it should go on
let pausedByHand = 0;
let rescues = [];

async function carryOn(from) {
  if (!from?.item || !goesOn() || from.contextUri === DJ_URI) return;
  rescues = rescues.filter((t) => Date.now() - t < 120000);
  if (rescues.length > 3 || Date.now() - (rescues.at(-1) || 0) < 6000) return log("stopped again, giving up");
  rescues.push(Date.now());
  const planned = plan?.id === from.id ? plan.list : [];
  let list = planned.length ? planned : await Promise.race([radio.similar(from.item), new Promise((r) => setTimeout(r, 5000, []))]);
  if (!list.length) list = await taste.safe().catch(() => []);
  if (state?.playing || !list.length) return;
  log(`music ended, going on with ${list.length} songs`);
  list.forEach(judge);
  patiently(() => (state?.playing ? null : playBody({ uris: list.map((t) => t.uri) }))).catch((e) => log(`going on failed: ${e.message}`));
}

// called with every new state
function watch(before, heard) {
  if (!before?.playing || !before.id || !state || state.playing || Date.now() - pausedByHand < 5000 || !isOwnDevice(before.device)) return;
  const ended = heard > before.duration - 7000 || (state.id && !state.inactive && state.progress < 2500 && heard > 6000);
  log(`${ended ? "ended" : "paused"} at ${Math.round(heard / 1000)} of ${Math.round(before.duration / 1000)} s, next known: ${nextFor === before.id ? upcoming.length : "no"}, ${document.visibilityState}`);
  if (ended && before.repeat === "off") carryOn(before);
}

// One song from the search or the history. Similar ones follow, if we find
// them quickly; otherwise they are added while the song is playing.
async function playSong(track) {
  if (track.album && !state?.inactive && state?.device) {
    // show it right away
    quietUntil = Date.now() + 4000;
    upcoming = [];
    applyState({ ...state, ...normalize({ item: track, is_playing: true, device: state.device, shuffle_state: state.shuffle, repeat_state: state.repeat }) });
  }
  try {
    patientApi().hurry?.();
    const more = track.id ? await Promise.race([radio.similar(track), new Promise((r) => setTimeout(r, 1300, []))]) : [];
    more.forEach(judge);
    await playBody({ uris: [track.uri, ...more.map((t) => t.uri)] });
    quietUntil = Date.now() + 850; // Spotify needs a moment, until then it reports the old song
  } catch (e) {
    quietUntil = 0;
    refresh();
    throw e;
  }
}

// mark the current track in all lists
function highlight() {
  const uri = state?.uri;
  for (const row of el.player.querySelectorAll(".row[data-uri]")) row.classList.toggle("is-current", !!uri && row.dataset.uri === uri);
}

let bdIndex = 0;
let bdUrl = null;

let coverUrl = ""; // what the backdrop shows when it follows the cover

function swapBackdrop(image, needsBlur = false) {
  const [a, b] = [el.bdLayers[bdIndex], el.bdLayers[bdIndex ^ 1]];
  b.style.backgroundImage = image;
  b.classList.toggle("needs-blur", needsBlur);
  b.classList.add("is-on");
  a.classList.remove("is-on");
  bdIndex ^= 1;
}

// the two colors of everything that glows
let lights = [[150, 130, 255], [255, 110, 190]];
let lightRing;

function setLights(a, b, ring) {
  lights = [a, b];
  lightRing = ring;
  paintLights();
  adjusting?.paint();
}

// the chosen ones (js/adjust.js) come before those of the song or the theme
function paintLights() {
  const own = chosenColors();
  const [a, b] = own || lights;
  const ring = own ? undefined : lightRing;
  cinema.setColors(a, b);
  echo.setColors(a, b, ring);
  looks.setColors(a, b);
  document.documentElement.style.setProperty("--light-a", a.map(Math.round).join(" "));
  document.documentElement.style.setProperty("--light-b", b.map(Math.round).join(" "));
}

function applyTheme(name = savedTheme()) {
  const theme = themeColors(name);
  el.themeName.textContent = THEMES[name]?.label || "Your own";
  el.themeSwatch.classList.toggle("swatch-cover", name === "cover");
  el.themeSwatch.style.background = name === "cover" ? "" : gradient(theme);
  const style = document.documentElement.style;
  const fixed = name !== "cover";
  document.documentElement.classList.toggle("has-theme", fixed);
  document.documentElement.classList.toggle("has-backdrop", !!theme.backdrop);
  bdUrl = null;
  for (const name of ["--text", "--text-2", "--text-3"]) style.removeProperty(name);
  if (!fixed) {
    style.removeProperty("--bottom");
    setBackdrop(coverUrl);
    return;
  }
  const t = themeColors(name);
  swapBackdrop(gradient(t));
  style.setProperty("--tint", rgb(t.a).map((v, i) => Math.round(v * 0.3 + rgb(t.ground)[i] * 0.7)).join(" "));
  style.setProperty("--vivid", vivid(rgb(t.a)).join(" "));
  style.setProperty("--bottom", rgb(t.ground).map((v) => Math.round(v * 0.55)).join(" "));
  for (const [name, value] of Object.entries(t.vars || {})) style.setProperty(name, value);
  setLights(rgb(t.a), rgb(t.b), t.ring?.map(rgb));
}

function setBackdrop(url) {
  coverUrl = url;
  if (savedTheme() !== "cover") return;
  if (url === bdUrl) return;
  bdUrl = url;
  const [a, b] = [el.bdLayers[bdIndex], el.bdLayers[bdIndex ^ 1]];
  if (!url) {
    a.classList.remove("is-on");
    b.classList.remove("is-on");
    document.documentElement.style.removeProperty("--tint");
    document.documentElement.style.removeProperty("--bottom");
    document.documentElement.style.removeProperty("--vivid");
    return;
  }
  blurredCover(url).then((blurred) => {
    if (bdUrl !== url) return;
    swapBackdrop(`url("${blurred || url}")`, !blurred);
  });
  coverTint(url).then((rgb) => {
    if (bdUrl !== url) return;
    const rootStyle = document.documentElement.style;
    if (rgb) {
      rootStyle.setProperty("--tint", rgb.join(" "));
      rootStyle.setProperty("--vivid", vivid(rgb).join(" "));
      setLights(...sceneColors(rgb));
      // color at the very bottom of the background, also used for the strip below the home indicator
      rootStyle.setProperty("--bottom", rgb.map((v) => Math.round(7 + v * 0.18)).join(" "));
    } else {
      rootStyle.removeProperty("--tint");
      rootStyle.removeProperty("--bottom");
      rootStyle.removeProperty("--vivid");
    }
  });
}

// runs every frame: advance the progress smoothly
let shownRatio = -1;

let lastTick = 0;

function tick(at) {
  requestAnimationFrame(tick);
  // the displays of new phones show 120 pictures a second, half of that saves the battery
  if (isPhone && at - lastTick < 14) return;
  lastTick = at;
  if (!state?.id) return;
  const hit = beat.frame(currentPosition(), { playing: state.playing, visible: !cinema.isOpen() && el.player.classList.contains("np-open") });
  cinema.frame({ beat: hit, playing: state.playing, position: currentPosition() });
  const npOpen = el.player.classList.contains("np-open");
  const atHome = !document.hidden && !el.home.hidden && !cinema.isOpen() && !npOpen && scroller().scrollTop < 320;
  looks.frame({ beat: hit, playing: state.playing, visible: npOpen && !cinema.isOpen(), atHome });
  echo.frame(hit, { playing: state.playing, visible: atHome });
  const pos = seekMs ?? currentPosition();
  const ratio = state.duration ? Math.min(1, pos / state.duration) : 0;
  // the bars creep: moving them by a third of a pixel is enough, and most
  // frames then have nothing to do
  if (Math.abs(ratio - shownRatio) > 0.0007 || seekMs !== null || ratio === 0) {
    shownRatio = ratio;
    el.fill.style.transform = el.dockFill.style.transform = el.cinemaFill.style.transform = `scaleX(${ratio})`;
    el.fillKnob.style.transform = el.dockKnob.style.transform = `translateX(${ratio * 100}%)`;
  }
  const sec = Math.floor(pos / 1000);
  if (sec !== lastSecond) {
    lastSecond = sec;
    el.tPos.textContent = el.dockPos.textContent = fmt(pos);
    for (const t of [el.track, el.dockTrack]) t.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
  }
  // track finished -> ask right away instead of waiting for the next poll
  if (state.playing && pos >= state.duration && performance.now() - fetchedAt > 900) {
    fetchedAt = performance.now();
    setTimeout(refresh, 300);
  }
}

function currentPosition() {
  if (!state) return 0;
  const elapsed = state.playing ? performance.now() - fetchedAt : 0;
  return Math.min(state.duration, state.progress + elapsed);
}

function fmt(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

// ------------------------------------------------------------------
// Actions
// ------------------------------------------------------------------

const deviceId = () => state?.device?.id;

// Spotify's player in this app, if the music plays here: needs no requests
const own = () => (isOwnDevice(state?.device) && !state.inactive ? speaker.controls : null);

async function togglePlay() {
  if (!state?.id) return openDevices();
  if (state.inactive) return resume();
  const pos = currentPosition();
  const wasPlaying = state.playing;
  if (wasPlaying) pausedByHand = Date.now();
  state.progress = pos;
  state.playing = !wasPlaying;
  fetchedAt = performance.now();
  render();
  try {
    await (own() ? (wasPlaying ? own().pause() : own().resume()) : wasPlaying ? api.pause(deviceId()) : api.play(deviceId()));
    settle();
  } catch (e) {
    handleError(e);
    refresh();
  }
}

// resume the remembered track at the same position, preferably on the same device
async function resume(targetId) {
  const s = state;
  if (!s?.inactive) return;
  try {
    let id = targetId;
    if (!id) {
      const list = (await api.devices())?.devices || [];
      const dev = list.find((d) => d.id === s.device?.id) || fallbackDevice(list) || (list.length === 1 ? list[0] : null);
      if (!dev) {
        openDevices({ resume: true });
        if (!list.length) toast("No device reachable. Open Spotify briefly, then try again.", 3500);
        return;
      }
      id = dev.id;
    }
    s.playing = true;
    fetchedAt = performance.now();
    render();
    await playResume(id, s);
    settle([600, 1600, 3200]);
  } catch (e) {
    s.playing = false;
    render();
    if (e.status === 404 || e.reason === "NO_ACTIVE_DEVICE") {
      toast("That device is asleep. Pick another one or open Spotify briefly.", 3800);
      openDevices({ resume: true });
      return;
    }
    handleError(e);
  }
}

async function playResume(id, s) {
  const position_ms = Math.max(0, Math.round(s.progress || 0));
  const ctxOk = s.contextUri && /^spotify:(album|playlist|show|user:[^:]+:collection)/.test(s.contextUri);
  if (ctxOk) {
    try {
      return await api.play(id, { context_uri: s.contextUri, offset: { uri: s.uri }, position_ms });
    } catch (e) {
      // context not playable (anymore): play just the track
      if (e.status === 404 && e.reason === "NO_ACTIVE_DEVICE") throw e;
      if (![400, 403, 404].includes(e.status)) throw e;
    }
  }
  return api.play(id, { uris: [s.uri], position_ms });
}

// a cover in the cinema mode: n places to the right or left
async function jump(n) {
  if (n === 1 || n === -1) return skip(n);
  try {
    if (n < 0) {
      const t = trail.at(n);
      if (t) await playFromList(t.uri, t.context ? { type: t.context.split(":").at(-2) === "user" ? "" : t.context.split(":")[1], uri: t.context } : null, t.item);
      return;
    }
    const item = upcoming[n - 1];
    if (!item) return playBody({ uris: (plan?.list || []).slice(n - 1).map((t) => t.uri) });
    quietUntil = Date.now() + 6000;
    applyState({ ...state, ...normalize({ item, is_playing: true, device: state.device, shuffle_state: state.shuffle, repeat_state: state.repeat }), contextUri: state.contextUri });
    for (let i = 0; i < n; i++) await (own() ? own().next() : api.next(deviceId()));
    settle([900, 2200]);
  } catch (e) {
    handleError(e);
    quietUntil = 0;
    refresh();
  }
}

// The button that is on screen does it, so that every key also shows.
function press(name) {
  if (!state?.id) return;
  const where = cinema.isOpen() ? "cinema" : el.player.classList.contains("np-open") ? "btn" : "dock";
  $(`#${where}-${name}`).click();
}

// Like in every player: first to the start of the song, and when it has only
// just begun, to the one before.
let backAt = 0;

async function back() {
  if (!state?.id) return;
  const again = performance.now() - backAt < 2500;
  backAt = performance.now();
  if (again || currentPosition() < 3500) return skip(-1);
  return seekTo(0);
}

async function skip(dir) {
  if (!state?.id) return;
  // nothing left: go on with similar songs
  if (dir > 0 && !upcoming.length && plan?.id === state.id && plan.list.length) {
    return playBody({ uris: plan.list.map((t) => t.uri) }).catch(handleError);
  }
  const guess = dir > 0 && !state.inactive ? upcoming[0] : null;
  if (guess) {
    quietUntil = Date.now() + 4000; // until the request below is through
    applyState({ ...state, ...normalize({ item: guess, is_playing: true, device: state.device, shuffle_state: state.shuffle, repeat_state: state.repeat }), contextUri: state.contextUri });
  }
  try {
    await (own() ? (dir > 0 ? own().next() : own().previous()) : dir > 0 ? api.next(deviceId()) : api.previous(deviceId()));
    settle(guess ? [900, 2000] : [400, 1200, 2500]);
  } catch (e) {
    handleError(e);
    quietUntil = 0;
    refresh();
  }
}

async function toggleShuffle() {
  if (!state?.id) return;
  state.shuffle = !state.shuffle;
  upcoming = [];
  render();
  try {
    await api.shuffle(state.shuffle, deviceId());
    settle();
    setTimeout(loadNextUp, 700);
    if ((wide.matches || openSheetEl === el.side) && tab === "queue") setTimeout(loadList, 700);
  } catch (e) {
    handleError(e);
    refresh();
  }
}

async function cycleRepeat() {
  if (!state?.id) return;
  const order = ["off", "context", "track"];
  state.repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
  render();
  try {
    await api.repeat(state.repeat, deviceId());
    settle();
  } catch (e) {
    handleError(e);
    refresh();
  }
}

async function seekTo(ms) {
  state.progress = ms;
  fetchedAt = performance.now();
  if (state.inactive) {
    // nothing active: only remember the position, resuming starts there
    const snap = readSnapshot();
    if (snap) store.set(LAST_KEY, JSON.stringify({ ...snap, progress: Math.round(ms) }));
    return;
  }
  try {
    await (own() ? own().seek(ms) : api.seek(ms, deviceId()));
    settle();
  } catch (e) {
    handleError(e);
    refresh();
  }
}

async function checkLiked() {
  const uri = state?.uri;
  likeFor = uri;
  el.like.setAttribute("aria-pressed", "false");
  if (!uri || uri.startsWith("spotify:local:")) return;
  try {
    const [saved] = await api.isSaved(uri);
    if (likeFor === uri) el.like.setAttribute("aria-pressed", String(!!saved));
  } catch {
    /* not a problem: the heart stays empty */
  }
}

async function toggleLike() {
  const uri = state?.uri;
  if (!uri) return;
  const saved = el.like.getAttribute("aria-pressed") === "true";
  el.like.setAttribute("aria-pressed", String(!saved));
  if (!saved) hearts(el.player.classList.contains("np-open") ? el.like : $("#dock-like"));
  try {
    await (saved ? api.unsave(uri) : api.save(uri));
    toast(saved ? "Removed from Liked Songs" : "Added to Liked Songs");
    if (!saved && state?.item) taste.learn(state.item, 2);
  } catch (e) {
    el.like.setAttribute("aria-pressed", String(saved));
    handleError(e);
  }
}

let volumeTimer = null;

function onVolumeInput(e) {
  const input = e.currentTarget;
  paintRange(input);
  clearTimeout(volumeTimer);
  if (isOwnDevice(state?.device)) {
    speaker.setVolume(Number(input.value));
    // the other slider follows with the next render
    volumeTimer = setTimeout(() => {
      volumeTimer = null;
      render();
    }, 200);
    return;
  }
  volumeTimer = setTimeout(async () => {
    volumeTimer = null;
    const v = Number(input.value);
    if (state?.device) state.device.volume_percent = v;
    try {
      await api.volume(v, deviceId());
      settle([800]);
    } catch (e) {
      handleError(e);
      refresh();
    }
  }, 250);
}

function paintRange(input) {
  input.style.setProperty("--pct", `${input.value}%`);
}

// Swipe the cover: left = next track, right = previous
let swipeEnter = 0; // direction the next cover slides in from
let swipeTimer = null;

function bindCoverSwipe() {
  const wrap = el.coverWrap;
  let x0 = null;
  let y0 = 0;
  let dx = 0;
  let axis = null;

  wrap.addEventListener("pointerdown", (e) => {
    if (!state?.id || state.inactive || e.button > 0) return;
    x0 = e.clientX;
    y0 = e.clientY;
    dx = 0;
    axis = null;
    wrap.setPointerCapture(e.pointerId);
  });

  wrap.addEventListener("pointermove", (e) => {
    if (x0 === null) return;
    const mx = e.clientX - x0;
    const my = e.clientY - y0;
    if (!axis && Math.hypot(mx, my) > 8) {
      axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (axis === "x") el.cover.style.transition = "none";
    }
    if (axis !== "x") return;
    dx = mx;
    el.cover.style.transform = `translateX(${dx}px) rotate(${dx / 45}deg)`;
    el.cover.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / 500));
  });

  const end = (e) => {
    if (x0 === null) return;
    x0 = null;
    if (axis !== "x") return;
    el.cover.style.transition = "";
    const width = wrap.clientWidth || 300;
    if (e.type !== "pointercancel" && Math.abs(dx) > Math.min(90, width * 0.22)) {
      const dir = dx < 0 ? 1 : -1;
      el.cover.style.transform = `translateX(${dir > 0 ? -110 : 110}%) rotate(${dir > 0 ? -8 : 8}deg)`;
      el.cover.style.opacity = "0";
      swipeEnter = dir;
      skip(dir);
      // if the new track takes too long: bring the old cover back
      clearTimeout(swipeTimer);
      swipeTimer = setTimeout(() => coverEnter(), 2500);
    } else {
      el.cover.style.transform = "";
      el.cover.style.opacity = "";
    }
  };
  wrap.addEventListener("pointerup", end);
  wrap.addEventListener("pointercancel", end);
}

// slide the new cover in from the side
function coverEnter() {
  clearTimeout(swipeTimer);
  if (!swipeEnter) return;
  const from = swipeEnter > 0 ? 70 : -70;
  swipeEnter = 0;
  el.cover.style.transition = "none";
  el.cover.style.transform = `translateX(${from}%)`;
  el.cover.style.opacity = "0";
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      el.cover.style.transition = "";
      el.cover.style.transform = "";
      el.cover.style.opacity = "";
    })
  );
}

// Dragging the progress bar
function bindSeek(track, wrap) {
  const toMs = (clientX) => {
    const r = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return ratio * (state?.duration || 0);
  };
  track.addEventListener("pointerdown", (e) => {
    if (!state?.id) return;
    track.setPointerCapture(e.pointerId);
    wrap.classList.add("is-seeking");
    seekMs = toMs(e.clientX);
  });
  track.addEventListener("pointermove", (e) => {
    if (seekMs === null) return;
    seekMs = toMs(e.clientX);
  });
  const end = (e) => {
    if (seekMs === null) return;
    const ms = e.type === "pointercancel" ? null : toMs(e.clientX);
    seekMs = null;
    wrap.classList.remove("is-seeking");
    if (ms !== null) seekTo(ms);
  };
  track.addEventListener("pointerup", end);
  track.addEventListener("pointercancel", end);
  track.addEventListener("keydown", (e) => {
    if (!state?.id) return;
    const step = e.key === "ArrowRight" ? 10000 : e.key === "ArrowLeft" ? -10000 : 0;
    if (!step) return;
    e.preventDefault();
    seekTo(Math.max(0, Math.min(state.duration - 1000, currentPosition() + step)));
  });
}

// ------------------------------------------------------------------
// Lists: queue and recently played
// ------------------------------------------------------------------

function trackRow(item, { button = false, meta = "" } = {}) {
  const episode = item.type === "episode";
  const images = (episode ? item.images || item.show?.images : item.album?.images) || [];
  const img = pickImage(images, 120);
  const sub = episode ? item.show?.name || "" : (item.artists || []).map((a) => a.name).join(", ");
  const tag = button ? "button" : "div";
  return `<li><${tag} class="row" data-uri="${esc(item.uri)}"${button ? " data-recent" : ""}>
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb"></span>`}
      <span class="row-text"><div class="row-title">${esc(item.name)}</div><div class="row-sub">${item.explicit ? `<i class="explicit" title="Explicit">E</i>` : ""}${esc(sub)}</div></span>
      ${meta ? `<span class="row-meta">${esc(meta)}</span>` : ""}
    </${tag}></li>`;
}

function skeleton(n = 6) {
  return Array.from({ length: n }, () => `<li><div class="row skeleton"><span class="thumb"></span><span class="row-text"><div class="bar" style="width:60%"></div><div class="bar" style="width:38%"></div></span></div></li>`).join("");
}

let listToken = 0;

async function loadList() {
  if (!api) return;
  const token = ++listToken;
  if (!el.list.children.length || el.list.dataset.tab !== tab) el.list.innerHTML = skeleton();
  el.list.dataset.tab = tab;
  try {
    let html = "";
    if (tab === "queue") {
      const q = await api.queue();
      const items = (q?.queue || []).filter((t) => t && t.id !== q.currently_playing?.id).slice(0, 40);
      const similar = plan?.id === q?.currently_playing?.id ? plan.list.filter((t) => t.name) : [];
      if (q?.currently_playing) html += `<li class="list-label">Now playing</li>` + trackRow(q.currently_playing, { meta: fmt(q.currently_playing.duration_ms) });
      html += items.length
        ? `<li class="list-label">Up next</li>` + items.map((t) => trackRow(t, { meta: fmt(t.duration_ms) })).join("")
        : similar.length
          ? `<li class="list-label">Similar songs, up next</li>` + similar.map((t) => trackRow(t, { meta: fmt(t.duration_ms) })).join("")
          : `<li class="list-empty">The queue is empty.</li>`;
    } else {
      const r = await api.recent();
      const seen = new Set();
      const items = (r?.items || []).filter((i) => i.track && !seen.has(i.track.id) && seen.add(i.track.id));
      recentContext = new Map(items.map((i) => [i.track.uri, i.context]));
      for (const i of items) recentTracks.set(i.track.uri, i.track);
      html = items.length
        ? items.map((i) => trackRow(i.track, { button: true, meta: ago(i.played_at) })).join("")
        : `<li class="list-empty">Nothing played yet.</li>`;
    }
    if (token === listToken) {
      el.list.innerHTML = html;
      highlight();
    }
  } catch (e) {
    if (token === listToken) el.list.innerHTML = `<li class="list-empty">${esc(e.message || "Could not be loaded.")}</li>`;
  }
}

let recentContext = new Map();

// starts playback; without an active device the first available one is used
async function playBody(body) {
  let id = deviceId();
  if (!id) {
    const mine = speaker.status().id;
    // while Spotify does not tell which devices there are: play it here
    const d = mine && gate.until("player") ? null : await api.devices().catch((e) => {
      if (e.status === 429 && mine) return null;
      throw e;
    });
    id = (d ? fallbackDevice(d.devices || []) || d.devices?.[0] : { id: mine })?.id;
    if (!id) throw Object.assign(new Error("No device found. Open Spotify on a device."), { status: 404 });
  }
  await api.play(id, body);
  settle([400, 1200, 2500]);
}

const recentTracks = new Map(); // uri -> track, to find similar songs

async function playFromList(uri, ctx = recentContext.get(uri), track = recentTracks.get(uri)) {
  try {
    if (ctx && /^(album|playlist)$/.test(ctx.type)) await playBody({ context_uri: ctx.uri, offset: { uri } });
    else await playSong(track || { uri });
    if (!wide.matches) closeSheet();
  } catch (e) {
    handleError(e);
  }
}

function ago(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

// ------------------------------------------------------------------
// Devices
// ------------------------------------------------------------------

let resumeMode = false;

async function openDevices(opts = {}) {
  resumeMode = !!opts.resume || !!state?.inactive;
  openSheet(el.devices, opts.anchor || (el.player.classList.contains("np-open") ? el.deviceBtn : $("#dock-device")));
  if (openSheetEl !== el.devices) return;
  el.deviceList.innerHTML = skeleton(3);
  try {
    const mine = speaker.status().id;
    let closed = null;
    const d = await api.devices().catch((e) => {
      if (e.status !== 429 || !mine) throw e;
      closed = e;
      return { devices: [{ id: mine, name: "Nachklang", type: "Computer", is_active: isOwnDevice(state?.device) && !state.inactive }] };
    });
    const list = d?.devices || [];
    const note = closed ? `<li class="list-empty">Spotify shows the other devices again from about <b>${esc(gate.clock(Date.now() + closed.retryAfter * 1000))}</b>. Until then you can choose Nachklang in Spotify itself.</li>` : "";
    el.deviceList.innerHTML = list.length
      ? list
          .map(
            (x) => `<li><button class="row${x.is_active ? " is-active" : ""}" data-device="${esc(x.id)}">
              <span class="dev-icon">${deviceIcon(x.type)}</span>
              <span class="row-text"><div class="row-title">${esc(x.name)}</div>
              <div class="row-sub">${x.is_active ? (state?.playing ? "Playing" : "Active") : typeLabel(x.type)}</div></span>
            </button></li>`
          )
          .join("") + note
      : `<li class="list-empty">No device found.<br>Open Spotify on your phone or computer.</li>`;
  } catch (e) {
    el.deviceList.innerHTML = `<li class="list-empty">${e.status === 429 ? `<b>Spotify is taking a break from Nachklang</b><br>It got too many questions and only answers again from about <b>${esc(gate.clock(Date.now() + e.retryAfter * 1000))}</b>. Until then use Spotify itself, your music is not affected.` : esc(e.message)}</li>`;
  }
}

async function chooseDevice(id) {
  closeSheet();
  if (resumeMode && state?.inactive) return resume(id);
  if (id === deviceId()) return;
  pausedByHand = Date.now();
  try {
    await api.transfer(id, state?.playing ?? true);
    toast("Playback moved");
    settle([600, 1600, 3000]);
  } catch (e) {
    handleError(e);
  }
}

function typeLabel(type) {
  const map = { Computer: "Computer", Smartphone: "Phone", Speaker: "Speaker", TV: "TV", Tablet: "Tablet", CastAudio: "Cast speaker", CastVideo: "Chromecast", AVR: "Receiver", GameConsole: "Console", Automobile: "Car" };
  return map[type] || type || "Device";
}

// ------------------------------------------------------------------
// Home, pages and the full player
// ------------------------------------------------------------------

// large screens scroll inside the main column, phones scroll the document
const scroller = () => (wide.matches ? el.main : document.scrollingElement);

let homeScroll = 0;

// true: search results or a playlist/album page, false: the home screen
function showPage(open) {
  if (el.page.hidden === !open && !open) return;
  if (open && !el.home.hidden) homeScroll = scroller().scrollTop;
  el.home.hidden = open;
  el.page.hidden = !open;
  $("#btn-home").classList.toggle("is-here", !open);
  if (open) showPlayer(false);
  if (!wide.matches) closeSheet();
  scroller().scrollTop = open ? 0 : homeScroll;
}

const showPlayer = (open) => el.player.classList.toggle("np-open", open);

// the cover flies from the dock (or the home screen) into the player and back
function openPlayer(from) {
  fly(from?.getAttribute("src") ? from : null, () => showPlayer(true), () => el.cover);
}

function closePlayer() {
  if (!el.player.classList.contains("np-open")) return;
  fly(state?.id ? el.cover : null, () => showPlayer(false), () => el.dockImg);
}

function paintMotion() {
  el.motion.setAttribute("aria-checked", String(motionOn()));
}

// your own picture, or the first letter of your name, opens the menu
function paintMe({ display_name: name, images }) {
  const box = $("#me");
  const url = images?.length ? images[images.length - 1].url : "";
  box.replaceChildren(url ? Object.assign(new Image(), { src: url, alt: "" }) : name[0].toUpperCase());
}

async function loadLoved() {
  const from = api;
  // the same question as in js/taste.js, so that it is asked once
  const r = await api.top("tracks", "short_term", 50).catch(() => null);
  if (api === from) home.setLoved((r?.items || []).filter(Boolean).slice(0, 10));
}

// One song that fits you, then similar ones follow (js/radio.js)
let surprising = false;

// Songs that Nachklang chose itself: skipping one soon, hearing it to the end
// or liking it says something about the artists
const offered = new Map(); // id -> true until it has been judged
const judge = (track) => track?.id && offered.set(track.id, true);

function learnFrom(before, heard) {
  if (!before?.item || !offered.delete(before.id) || before.duration < 30000) return;
  const part = heard / before.duration;
  if (part < 0.3) taste.learn(before.item, heard < 15000 ? -1.5 : -0.8);
  else if (part > 0.75) taste.learn(before.item, 0.6);
}

async function surprise(button) {
  if (surprising) return;
  surprising = true;
  button.classList.add("is-busy");
  try {
    const found = await taste.surprise();
    if (!found) return toast("Listen to a few songs first, then I can surprise you.");
    toast(found.isNew ? `New for you: ${found.track.name}` : `One of your favorites: ${found.track.name}`, 3200);
    rings(button);
    judge(found.track);
    await playSong(found.track);
    // the next one is chosen now, and what follows it is looked up in advance
    setTimeout(() => taste.peek().then((n) => n && radio.similar(n.track)).catch(() => {}), 2500);
  } catch (e) {
    handleError(e);
  } finally {
    surprising = false;
    button.classList.remove("is-busy");
  }
}

let recentAt = 0;
let history = [];

// playlists in the history that are not in the library: known once both are here
function learnLinks() {
  const own = asksSpotify() && library.owned();
  if (own && history.length) links.learn(history, own);
}

// Songs of a playlist that Spotify keeps closed: what was heard from it, what is
// on and what the queue says comes next. Remembered until tomorrow.
const MIXES = "nk.mixSongs"; // { uri: { day, songs } }
let mixSongs = null;

async function songsOf(uri) {
  const day = new Date().toDateString();
  try {
    mixSongs ??= JSON.parse(store.get(MIXES) || "{}") || {};
  } catch {
    mixSongs = {};
  }
  if (mixSongs[uri]?.day !== day) mixSongs[uri] = { day, songs: history.filter((h) => h.context?.uri === uri && h.track && new Date(h.played_at).toDateString() === day).map((h) => h.track).reverse() };
  const mix = mixSongs[uri];
  if (state?.contextUri === uri && !state.inactive) {
    const q = await api.queue().catch(() => null);
    const next = [q?.currently_playing, ...(q?.queue || [])].filter((t) => t?.uri);
    // with little left, the queue repeats itself or goes on with something else
    for (const t of next) if (!mix.songs.some((s) => s.uri === t.uri)) mix.songs.push(slimItem(t));
    if (asksSpotify()) {
      const keep = Object.entries(mixSongs).filter(([, m]) => m.day === day).slice(-8);
      store.set(MIXES, JSON.stringify(Object.fromEntries(keep)));
    }
  }
  return mix.songs;
}

// Once per login, when the library and the history are here: find out what fits
// (js/taste.js). In the background and slowly, Spotify limits the questions.
let tasteFor = null;

async function learnTaste(playlists) {
  if (tasteFor === api || !recentAt) return;
  const from = (tasteFor = api);
  try {
    await new Promise((r) => setTimeout(r, 1500));
    if (api !== from) return;
    await taste.prepare();
    // the phone shares the limit with the other devices, so it asks for less
    if (from.kind === "phone") return;
    const who = (await api.me().catch(() => null))?.id;
    await taste.scan(playlists, who, () => api === from && library.redraw());
    const albums = await taste.releases();
    if (api === from) home.setNews(albums || []);
  } catch (e) {
    console.info("Taste:", String(e));
  }
}

// "Recently played" on the home screen, at most once a minute
async function loadRecent(now = false) {
  if (!api || (!now && Date.now() - recentAt < 60000)) return;
  recentAt = Date.now();
  const from = api;
  try {
    const r = await api.recent();
    if (api !== from) return;
    home.setRecent(r?.items || []);
    for (const { track } of r?.items || []) {
      if (!track) continue;
      recentTracks.set(track.uri, track);
    }
    history = r?.items || [];
    if (asksSpotify()) taste.note(history);
    library.redraw();
    learnLinks();
    if (!trail.length) {
      trail = (r?.items || []).filter((i) => i.track && i.track.id !== state?.id).slice(0, 12).reverse().map((i) => ({ id: i.track.id, item: i.track, uri: i.track.uri, context: i.context?.uri || null }));
      showAround();
    }
    if (asksSpotify()) record(r?.items || []);
    paintTimes();
  } catch {
    /* just a bonus, the section stays hidden */
  }
}

function paintTimes() {
  home.setStrip(stats.strip());
  stats.update();
}

// Spotify has closed the door for a while (js/gate.js)
let limited = 0;

function paintLimit() {
  const until = asksSpotify() ? gate.closedUntil() : 0;
  const box = $("#limit");
  box.hidden = !until;
  const commands = !gate.until("controls");
  $("#limit-text").textContent = commands ? "Spotify does not show Nachklang other devices," : "Spotify is taking a break from Nachklang,";
  $("#limit-tip").textContent = commands
    ? "Spotify limits how much an app may ask. Starting and controlling music still works, only what plays on other devices is hidden for now. Music that plays on Nachklang itself is not affected."
    : "Spotify limits how much an app may ask, and that limit was reached. New songs can only be started in Spotify itself for now. Choose Nachklang as the device there: then pause, skip, the cinema and your listening time work here as usual.";
  if (until) $("#limit-time").textContent = `${gate.isTold() ? "until" : "next try at"} ${gate.clock(until)}`;
  else if (limited) {
    startPolling();
    refresh();
  }
  limited = until;
}

// counts along every second; the numbers follow every few seconds
let listened = 0;

function listen() {
  if (!api) return;
  const ended = listening.tick({ id: state?.id, duration: state?.duration || 0, position: currentPosition(), playing: !!state?.playing });
  if (ended) setTimeout(() => loadRecent(true), 8000); // what Spotify knows by then
  if (limited !== gate.closedUntil()) paintLimit();
  if ((ended || ++listened % 5 === 0) && recentAt && !document.hidden) paintTimes();
}

// ------------------------------------------------------------------
// Sheets, toast, errors
// ------------------------------------------------------------------

// The lower half of the side panel: Library, Up next or Recents
const TABS = { library: "Library", queue: "Up next", recent: "Recents" };

function showTab(name) {
  tab = name;
  for (const b of el.side.querySelectorAll(".side-nav [data-tab]")) b.setAttribute("aria-current", String(b.dataset.tab === name));
  $("#dock-queue").setAttribute("aria-pressed", String(name === "queue"));
  $("#side-title").textContent = TABS[name];
  el.side.dataset.tab = name;
  el.paneLib.hidden = name !== "library";
  el.paneLists.hidden = name === "library";
  if (name === "library") library.show();
  else loadList();
}

// a second click brings the library back
const toggleTab = (name) => showTab(tab === name && wide.matches ? "library" : name);

const options = () => $("#sheet-item");

function bindSide() {
  // the title opens the whole library; from another tab it first comes back
  $("#lib-open").addEventListener("click", () => {
    if (tab !== "library") showTab("library");
    closeSheet();
    showPlayer(false);
    library.openLibrary();
  });
  for (const b of el.side.querySelectorAll("[data-tab]")) b.addEventListener("click", () => toggleTab(b.dataset.tab));
  const go = {
    search: () => {
      closeSheet();
      showPlayer(false);
      $("#search").focus();
    },
    liked: (b) => {
      closeSheet();
      showPlayer(false);
      library.open("liked", "", b, true);
    },
    theme: (b) => openSheet($("#sheet-theme"), b),
  };
  for (const b of el.side.querySelectorAll("[data-nav]")) b.addEventListener("click", () => go[b.dataset.nav](b));
  $("#side-settings").addEventListener("click", () => {
    closeSheet();
    showPlayer(false);
    library.openSettings();
  });

  const box = $("#lib-search");
  const query = $("#lib-query");
  const finding = (on) => {
    box.hidden = !on;
    $("#lib-find").setAttribute("aria-expanded", String(on));
    if (on) return query.focus();
    query.value = "";
    library.setFind("");
  };
  $("#lib-find").addEventListener("click", () => finding(box.hidden));
  query.addEventListener("input", () => library.setFind(query.value));
  query.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    finding(false);
  });

  const sorts = $("#sheet-sort");
  const paintSort = () => sorts.querySelectorAll("[data-sort]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sort === library.getSort())));
  $("#lib-sort").addEventListener("click", (e) => {
    paintSort();
    openSheet(sorts, e.currentTarget);
  });
  sorts.addEventListener("click", (e) => {
    const how = e.target.closest("[data-sort]")?.dataset.sort;
    if (!how) return;
    library.setSort(how);
    paintSort();
    closeSheet();
  });

  // right click (or a long press) on a playlist, album, artist or podcast
  const options = $("#sheet-item");
  let item = null;
  document.addEventListener("contextmenu", (e) => {
    const node = e.target.closest("[data-open], [data-kind][data-id]");
    const [kind, id] = node?.dataset.open?.split(":") || [node?.dataset.kind, node?.dataset.id];
    if (!id || !["playlist", "album", "artist", "show"].includes(kind)) return;
    e.preventDefault();
    item = { kind, id };
    $("#item-title").textContent = node.querySelector(".row-title")?.textContent || "";
    $("#item-pin").textContent = library.isPinned(item) ? "Unpin" : "Pin to the top";
    options.querySelector('[data-item="shuffle"]').hidden = kind === "show" || kind === "artist";
    openSheet(options, node);
  });
  options.addEventListener("click", async (e) => {
    const what = e.target.closest("[data-item]")?.dataset.item;
    if (!what || !item) return;
    closeSheet();
    if (what === "play" || what === "shuffle") library.playEntity(item.kind, item.id, what === "shuffle");
    if (what === "pin") library.pin(item, !library.isPinned(item));
    if (what === "copy") navigator.clipboard.writeText(`https://open.spotify.com/${item.kind}/${item.id}`).then(() => toast("Link copied"), () => toast("The link could not be copied."));
  });

  $("#lib-add").addEventListener("click", (e) => {
    openSheet($("#sheet-add"), e.currentTarget);
    setTimeout(() => $("#add-link").focus({ preventScroll: true }), 80);
  });
  // one or many links; playlists stay in the library
  async function take(text) {
    const all = parseLinks(text);
    if (!all.length) return toast("That is not a Spotify link.");
    const lists = [...new Set(all.filter((l) => l.kind === "playlist").map((l) => l.id))];
    await Promise.all(lists.map((id) => links.add(id)));
    if (lists.length) toast(lists.length > 1 ? `${lists.length} playlists added` : `Added: ${links.get(lists[0])?.name}`);
    if (all.length === 1) library.openLink(all[0]);
  }
  $("#add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("#add-link").value;
    if (parseLink(text)) {
      $("#add-link").value = "";
      closeSheet();
    }
    take(text);
  });

  // drag a playlist, album or song from Spotify and drop it here
  const spotifyDrag = (e) => [...(e.dataTransfer?.types || [])].some((t) => t === "text/uri-list" || t === "text/plain" || t.startsWith("text/x-spotify"));
  const root = document.documentElement;
  document.addEventListener("dragover", (e) => {
    if (!api || !spotifyDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    root.classList.add("is-dropping");
  });
  document.addEventListener("dragleave", (e) => !e.relatedTarget && root.classList.remove("is-dropping"));
  document.addEventListener("drop", (e) => {
    root.classList.remove("is-dropping");
    if (!api || !spotifyDrag(e) || e.target.closest?.("input")) return;
    e.preventDefault();
    take([...e.dataTransfer.types].filter((t) => t.startsWith("text/")).map((t) => e.dataTransfer.getData(t)).find((t) => parseLink(t)) || "");
  });

  // drag the edge to make the sidebar wider
  const edge = $("#side-resize");
  const layout = el.side.parentElement;
  const setWidth = (w) => layout.style.setProperty("--side", `${Math.round(Math.min(460, Math.max(236, w)))}px`);
  const saved = Number(store.get("nk.sideWidth"));
  if (saved) setWidth(saved);
  edge.addEventListener("pointerdown", (e) => {
    edge.setPointerCapture(e.pointerId);
    const left = el.side.getBoundingClientRect().left;
    const move = (m) => setWidth(Math.min(m.clientX - left, window.innerWidth * 0.42));
    edge.addEventListener("pointermove", move);
    edge.addEventListener("lostpointercapture", () => {
      edge.removeEventListener("pointermove", move);
      store.set("nk.sideWidth", String(el.side.offsetWidth));
    }, { once: true });
  });
  edge.addEventListener("dblclick", () => {
    layout.style.removeProperty("--side");
    store.remove("nk.sideWidth");
  });
}

// Large screens: the panel grows out of the button (js/ui.js).
// Phones: it slides up from the bottom.
function openSheet(sheet, anchor) {
  if (openSheetEl === sheet) return closeSheet();
  if (openSheetEl) closeSheet();
  openSheetEl = sheet;
  el.scrim.hidden = false;
  const panel = wide.matches && sheet !== el.side;
  document.documentElement.classList.toggle("sheet-open", !panel);
  el.scrim.classList.toggle("is-clear", panel);
  if (panel) growPanel(sheet, anchor?.isConnected && anchor.offsetWidth ? anchor : $("#btn-menu"));
  else sheet.classList.add("is-open");
}

function closeSheet() {
  if (!openSheetEl) return;
  if (el.scrim.classList.contains("is-clear")) shrinkPanel(openSheetEl);
  else openSheetEl.classList.remove("is-open");
  openSheetEl = null;
  el.scrim.hidden = true;
  document.documentElement.classList.remove("sheet-open");
}

// Sidebar in and out. The layout switches at once, then everything glides to
// its new place; that is much cheaper than resizing it in every frame.
function toggleSide(off = !document.documentElement.classList.contains("side-off"), animate = true) {
  const parts = [el.main, el.np, $("#dock")];
  const x = () => el.main.getBoundingClientRect().left;
  const old = x();
  document.documentElement.classList.toggle("side-off", off);
  store.set("nk.side", off ? "off" : "on");
  if (!animate || !motionOn() || !wide.matches) return;
  const d = old - x();
  const options = { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
  for (const p of parts) p.animate([{ translate: `${d}px` }, { translate: "0" }], options);
  const away = { translate: `${-Math.abs(d) - 20}px`, visibility: "visible" };
  const here = { translate: "0", visibility: "visible" };
  el.side.animate(off ? [here, away] : [away, here], options);
}

// Swipe a sheet down to close it
function bindSheetSwipe(sheet) {
  let startY = null;
  let dy = 0;
  const grip = sheet.querySelector(".sheet-grip");
  const head = sheet.querySelector(".side-head");
  for (const handle of [grip, head]) {
    handle.addEventListener("pointerdown", (e) => {
      if (wide.matches && sheet === el.side) return;
      if (e.target.closest("button")) return;
      startY = e.clientY;
      dy = 0;
      sheet.style.transition = "none";
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", (e) => {
      if (startY === null) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (startY === null) return;
      startY = null;
      sheet.style.transition = "";
      sheet.style.transform = "";
      if (dy > 80) closeSheet();
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }
}

let toastTimer = null;

function toast(text, ms = 2400) {
  el.toast.textContent = text;
  el.toast.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("is-on"), ms);
}

function handleError(e, fromPoll = false) {
  if (e instanceof auth.AuthError) {
    toast(e.message, 3500);
    if (api?.kind === "phone") return loseLibrary();
    store.remove(MODE_KEY);
    showLogin();
    return;
  }
  if (e.status === 429) {
    if (!fromPoll) toast(e.message, 4200); // js/gate.js takes care of the rest
    return;
  }
  if (fromPoll) {
    // while polling, only report errors that happen several times in a row
    if (++pollErrors === 3) toast(e.message || "Connection trouble.", 3000);
    return;
  }
  toast(e.message || "That did not work.", 3000);
  if (e.status === 404 || e.reason === "NO_ACTIVE_DEVICE") openDevices();
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ------------------------------------------------------------------
// Events
// ------------------------------------------------------------------

function bindEvents() {
  $("#btn-login").addEventListener("click", async () => {
    const typed = el.clientId.value.trim();
    if (typed) auth.setClientId(typed);
    if (!auth.getClientId()) {
      el.clientSetup.hidden = false;
      el.clientId.focus();
      toast("Please enter your Client ID first.");
      return;
    }
    connect();
  });
  $("#btn-demo").addEventListener("click", startDemo);
  $("#copy-redirect").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(CONFIG.redirectUri);
      toast("Redirect URI copied");
    } catch {
      toast("Copy failed, please select it manually.");
    }
  });

  for (const where of ["btn", "dock", "cinema"]) {
    for (const [name, dir] of [["next", 1], ["prev", -1]]) {
      const b = $(`#${where}-${name}`);
      b.addEventListener("click", () => {
        nudge(b, dir);
        if (dir < 0) back();
        else skip(1);
      });
    }
    const play = $(`#${where}-play`);
    play.addEventListener("click", () => {
      rings(play);
      togglePlay();
    });
  }
  const lookSheet = $("#sheet-looks");
  const lookTabs = lookSheet.querySelector(".segmented");
  const lookTab = (name) => {
    for (const b of lookTabs.querySelectorAll("button")) b.classList.toggle("is-active", b.dataset.show === name);
    $("#looks").hidden = name !== "looks";
    $("#adjust").hidden = name !== "adjust";
    glide(lookTabs, "looks");
  };
  for (const [id, tab] of [["#btn-look", "looks"], ["#hero-look", "looks"], ["#cinema-adjust", "adjust"]]) {
    $(id).addEventListener("click", (e) => {
      looks.prepare(state?.cover);
      adjusting.paint();
      openSheet(lookSheet, e.currentTarget);
      lookTab(tab);
    });
  }
  lookTabs.addEventListener("click", (e) => {
    const name = e.target.closest("[data-show]")?.dataset.show;
    if (name !== "cinema") return name && lookTab(name);
    closeSheet();
    cinema.showStyles();
  });
  setInterval(keepGoing, 1000);
  setInterval(listen, 1000);
  for (const id of ["#btn-cinema", "#dock-cinema"]) $(id).addEventListener("click", () => cinema.show());
  const lucky = $("#hero-surprise");
  lucky.addEventListener("click", () => surprise(lucky));
  $("#btn-back").addEventListener("click", () => library.back());
  $("#btn-forward").addEventListener("click", () => library.forward());
  // the two extra buttons of many mice
  document.addEventListener("mouseup", (e) => {
    if (e.button === 3) library.back();
    if (e.button === 4) library.forward();
  });
  $("#dock-queue").addEventListener("click", () => {
    if (document.documentElement.classList.contains("side-off")) {
      toggleSide(false);
      if (tab === "queue") return;
    }
    toggleTab("queue");
  });
  bindSide();
  setupScroll();
  el.shuffle.addEventListener("click", toggleShuffle);
  el.repeat.addEventListener("click", cycleRepeat);
  el.like.addEventListener("click", toggleLike);
  el.volume.addEventListener("input", onVolumeInput);
  el.dockVolume.addEventListener("input", onVolumeInput);
  $("#dock-open").addEventListener("click", () => openPlayer(el.dockImg));
  $("#dock-device").addEventListener("click", (e) => openDevices({ anchor: e.currentTarget }));
  $("#btn-collapse").addEventListener("click", closePlayer);
  $("#btn-home").addEventListener("click", () => {
    showPlayer(false);
    library.goHome();
    scroller().scrollTop = 0;
  });
  bindSeek(el.track, el.progress);
  bindSeek(el.dockTrack, el.dockProgress);
  bindCoverSwipe();

  el.deviceBtn.addEventListener("click", () => openDevices());
  $("#btn-queue").addEventListener("click", () => {
    if (!wide.matches) openSheet(el.side);
    showTab("queue");
  });
  $("#btn-library").addEventListener("click", () => {
    openSheet(el.side);
    showTab("library");
  });
  const themes = $("#sheet-theme");
  const menuBtn = $("#btn-menu");
  menuBtn.addEventListener("click", () => openSheet(el.menu, menuBtn));
  $("#btn-theme").addEventListener("click", () => openSheet(themes, el.themeSwatch));
  for (const [id, run] of [
    ["#menu-stats", () => library.openStats()],
    ["#menu-theme", () => openSheet(themes, menuBtn)],
    ["#menu-devices", () => openDevices({ anchor: menuBtn })],
    ["#menu-cinema", () => cinema.show()],
    ["#menu-settings", () => library.openSettings()],
  ]) {
    $(id).addEventListener("click", () => {
      closeSheet();
      run();
    });
  }
  $("#btn-side").addEventListener("click", () => toggleSide());
  toggleSide(store.get("nk.side") === "off", false);

  // the dock has its own copies of some player buttons
  for (const name of ["like", "shuffle", "repeat"]) {
    const [from, copy] = [$(`#btn-${name}`), $(`#dock-${name}`)];
    const sync = () => {
      copy.setAttribute("aria-pressed", from.getAttribute("aria-pressed"));
      copy.classList.toggle("is-one", from.classList.contains("is-one"));
    };
    new MutationObserver(sync).observe(from, { attributes: true, attributeFilter: ["aria-pressed", "class"] });
    sync();
  }
  const heart = $("#hero-like");
  new MutationObserver(() => heart.setAttribute("aria-pressed", el.like.getAttribute("aria-pressed"))).observe(el.like, { attributes: true, attributeFilter: ["aria-pressed"] });
  heart.addEventListener("click", toggleLike);
  $("#dock-like").addEventListener("click", toggleLike);
  $("#dock-shuffle").addEventListener("click", toggleShuffle);
  $("#dock-repeat").addEventListener("click", cycleRepeat);

  // the top bar turns to glass once something is behind it
  const scrolled = () => el.main.classList.toggle("is-scrolled", scroller().scrollTop > 6);
  el.main.addEventListener("scroll", scrolled, { passive: true });
  document.addEventListener("scroll", scrolled, { passive: true });
  for (const [sel, get, set, shown] of [
    ["#btn-level", levelWanted, (on) => (setLevelWanted(on), speaker.applyVolume()), isDesktop],
    ["#btn-radio", radioWanted, setRadioWanted, true],
    ["#btn-facts", factsWanted, (on) => (setFactsWanted(on), applyFacts()), factsAvailable],
  ]) {
    const b = $(sel);
    b.hidden = !shown;
    b.setAttribute("aria-checked", String(get()));
    b.addEventListener("click", () => {
      set(!get());
      b.setAttribute("aria-checked", String(get()));
    });
  }
  const styles = $("#surprise-style");
  const paintStyle = () => {
    for (const b of styles.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.style === surpriseStyle()));
    glide(styles, "surprise");
  };
  styles.addEventListener("click", (e) => {
    const style = e.target.closest("[data-style]")?.dataset.style;
    if (!style) return;
    taste.setStyle(style);
    paintStyle();
  });
  paintStyle();
  el.motion.addEventListener("click", () => {
    setMotion(!motionOn());
    paintMotion();
  });
  el.speaker.addEventListener("click", toggleSpeaker);
  document.addEventListener("pointerdown", () => speaker.unlock());
  if (isDesktop) {
    for (const [sel, option] of [["#btn-tray", keepInTray], ["#btn-autostart", autostart], ["#btn-keys", mediaKeys]]) {
      const b = $(sel);
      const paint = (on) => b.setAttribute("aria-checked", String(on));
      b.hidden = false;
      option.get().then(paint).catch(() => (b.hidden = true));
      b.addEventListener("click", async () => {
        const on = b.getAttribute("aria-checked") !== "true";
        try {
          await option.set(on);
          paint(on);
        } catch (e) {
          toast(String(e?.message || e), 3500);
        }
      });
    }
  }
  bindSync();
  $("#btn-report").addEventListener("click", () => (isPhone ? phoneReport().then((l) => [...l, ...gate.usage()]) : Promise.resolve(gate.usage())).then((more) => navigator.clipboard.writeText([report(), ...more].join("\n"))).then(() => toast("Copied, you can paste it now"), () => toast("The report could not be copied.")));
  $("#btn-reload").addEventListener("click", async () => {
    // ask for the library again, keep what hardly ever changes
    await Promise.all(["/me/playlists", "/playlists", "/me/albums", "/me/tracks", "/me/shows"].map((p) => cache.drop(p)));
    location.reload();
  });
  $("#limit").addEventListener("click", (e) => e.currentTarget.setAttribute("aria-expanded", String(e.currentTarget.getAttribute("aria-expanded") !== "true")));
  gate.onDoor(paintLimit);
  el.logout.addEventListener("click", () => {
    closeSheet();
    if (api?.kind === "phone") setTimeout(() => location.reload(), 200);
    if (asksSpotify()) {
      auth.logout();
      cache.drop();
    }
    store.remove(MODE_KEY);
    if (location.search) history.replaceState(null, "", location.pathname);
    state = null;
    showLogin();
  });

  el.scrim.addEventListener("click", closeSheet);
  for (const btn of document.querySelectorAll("[data-close]")) btn.addEventListener("click", closeSheet);
  for (const sheet of [el.side, el.devices, el.menu, themes, $("#sheet-looks"), $("#sheet-sort"), $("#sheet-add"), $("#sheet-sync"), options()]) bindSheetSwipe(sheet);

  el.list.addEventListener("click", (e) => {
    const row = e.target.closest("button[data-recent]");
    if (row) playFromList(row.dataset.uri);
  });
  el.deviceList.addEventListener("click", (e) => {
    const row = e.target.closest("button[data-device]");
    if (row) chooseDevice(row.dataset.device);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (openSheetEl) closeSheet();
      else if (cinema.pickerOpen()) cinema.closePicker();
      else if (cinema.isOpen()) cinema.hide();
      else closePlayer();
    }
    if (!el.player.hidden && e.ctrlKey && e.key.toLowerCase() === "b" && wide.matches) {
      e.preventDefault();
      toggleSide();
    }
    if (!el.player.hidden && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && !el.page.hidden && !el.player.classList.contains("np-open") && library.focusSearch()) e.preventDefault();
    if (!el.player.hidden && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      showPlayer(false);
      $("#search").focus();
    }
    if (!el.player.hidden && e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT/.test(document.activeElement?.tagName)) {
      closeSheet();
      if (cinema.isOpen()) cinema.hide();
      else cinema.show();
    }
    // the keys with the music symbols on many keyboards
    const key = { F7: "prev", F8: "play", F9: "next" }[e.key];
    if (key && !el.player.hidden && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) press(key);
    }
    if (e.code === "Space" && !el.player.hidden && !/INPUT|BUTTON/.test(document.activeElement?.tagName)) {
      e.preventDefault();
      togglePlay();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveSnapshot(state, true);
    if (document.visibilityState === "visible" && api) {
      refresh();
      home.greet();
      loadRecent();
    }
  });
  wide.addEventListener("change", () => {
    closeSheet();
    if (wide.matches) {
      if (openSheetEl === el.side) closeSheet();
      if (api) showTab(tab);
    }
  });
}

function registerServiceWorker() {
  try {
    if (!("serviceWorker" in navigator) || !window.isSecureContext || embedded || isDesktop || isPhone) return;
    // when a new version takes over: reload once so all files match
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  } catch {
    /* e.g. in a locked-down preview: continue without offline cache */
  }
}

init();
