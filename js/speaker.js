// Lets Nachklang play the music itself, using Spotify's official Web Playback
// SDK. It then shows up as a device of its own, next to phone and computer.
// Needs Spotify Premium and a browser with Widevine.
import { getAccessToken } from "./auth.js";
import { store } from "./store.js";
import { isDesktop } from "./desktop.js";

const SDK = "https://sdk.scdn.co/spotify-player.js";
const KEY = "nk.speaker";

export const speakerWanted = () => (store.get(KEY) ?? (isDesktop ? "on" : "off")) === "on";
export const setSpeakerWanted = (on) => store.set(KEY, on ? "on" : "off");

// ------------------------------------------------------------------
// Volume
// The SDK takes the slider position as plain amplitude, which is far too loud
// in the lower half. Ears work logarithmically, a cubic curve comes close.
// Spotify's own app also turns loud masters down to -14 LUFS, the SDK does
// not; so we do it with the loudness of the track, or a typical value.
// ------------------------------------------------------------------

const VOLUME_KEY = "nk.volume"; // slider position, 0 to 100
const LEVEL_KEY = "nk.levelOff";
const TARGET = -14;
const TYPICAL = -8;

export const levelWanted = () => store.get(LEVEL_KEY) !== "yes";
export const setLevelWanted = (on) => store.set(LEVEL_KEY, on ? "no" : "yes");

// slider position (0 to 100) and loudness of the track -> amplitude (0 to 1)
export function amplitude(slider, loudness, level = true) {
  const db = level ? Math.min(0, Math.max(-14, TARGET - (loudness ?? TYPICAL))) : 0;
  return Math.min(1, Math.max(0, slider / 100)) ** 3 * 10 ** (db / 20);
}

let sdk = null;

function loadSdk() {
  sdk ??= new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify);
    const s = document.createElement("script");
    s.src = SDK;
    s.onerror = () => {
      sdk = null;
      s.remove();
      reject(new Error("Spotify's player could not be loaded."));
    };
    document.head.append(s);
  });
  return sdk;
}

// Spotify's player says how good the stream is right now. Not every version does.
const QUALITY = { LOW: "Low", NORMAL: "Normal", HIGH: "High", VERY_HIGH: "Very high", LOSSLESS: "Lossless", HIFI: "Lossless", HIFI_24: "Lossless" };
const qualityOf = (s) => (/^(ON|HIFI|LOSSLESS|ACTIVE)/.test(s?.playback_features?.hifi_status || "") ? "Lossless" : QUALITY[s?.playback_quality] || "");

export function createSpeaker({ onChange, onState, onError }) {
  let player = null;
  let run = 0;
  let status = { state: "off", id: null, message: "Off" };
  let slider = Math.min(100, Math.max(0, Number(store.get(VOLUME_KEY) ?? 65) || 0));
  let loudness = null;
  let sent = null; // the last amplitude we set
  let quality = "";
  let sentAt = 0;

  function applyVolume() {
    if (!player) return;
    sent = amplitude(slider, loudness, levelWanted());
    sentAt = Date.now();
    player.setVolume(sent).catch?.(() => {});
  }

  function setVolume(v) {
    slider = v;
    store.set(VOLUME_KEY, String(v));
    applyVolume();
  }

  function setLoudness(db) {
    if (db === loudness) return;
    loudness = db;
    applyVolume();
  }

  // Somebody used the volume on another device (phone, Spotify app). Those set
  // the amplitude, so go back through the curve to find our slider position.
  // That keeps the sound as it is, up to the ceiling of the curve.
  async function followVolume() {
    if (Date.now() - sentAt < 2000) return; // our own change may still be on its way
    const now = await player?.getVolume?.().catch(() => null);
    if (now == null || sent == null || Date.now() - sentAt < 2000 || Math.abs(now - sent) < 0.012) return;
    setVolume(Math.min(100, Math.round(100 * Math.cbrt(now / amplitude(100, loudness, levelWanted())))));
  }

  function set(state, message, id = null) {
    status = { state, id, message };
    onChange(status);
  }

  async function start() {
    if (player) return;
    const mine = ++run;
    set("starting", "Connecting…");
    try {
      const Spotify = await loadSdk();
      if (mine !== run) return;
      player = new Spotify.Player({
        name: isDesktop ? "Nachklang" : "Nachklang (browser)",
        volume: (sent = amplitude(slider, loudness, levelWanted())),
        getOAuthToken: (cb) => getAccessToken().then(cb, () => {}),
      });
      const fail = (text) => ({ message }) => {
        console.warn("Spotify player:", message);
        stop();
        set("error", text);
      };
      player.addListener("ready", ({ device_id }) => {
        applyVolume();
        set("ready", "Ready, shows up as a device", device_id);
      });
      player.addListener("not_ready", () => set("starting", "Connection lost, trying again…"));
      player.addListener("initialization_error", fail("This browser cannot play protected music."));
      player.addListener("authentication_error", fail("Please log in again to allow playback."));
      player.addListener("account_error", fail("This requires Spotify Premium."));
      player.addListener("playback_error", ({ message }) => {
        console.warn("Spotify playback:", message);
        onError(message);
      });
      player.addListener("player_state_changed", (s) => {
        quality = qualityOf(s);
        onState(s);
      });
      if (!(await player.connect())) throw new Error("Could not connect.");
    } catch (e) {
      if (mine !== run) return;
      player = null;
      set("error", e.message);
    }
  }

  function stop() {
    run++;
    player?.disconnect();
    player = null;
    set("off", "Off");
  }

  // browsers only allow sound after a click
  const unlock = () => player?.activateElement?.();

  // what our own player does; Spotify's player answers this without a request.
  // null if the music plays somewhere else
  const current = async () => (status.state === "ready" && (await player?.getCurrentState?.().catch(() => null))) || null;
  // these need no request either
  const controls = {
    pause: () => player.pause(),
    resume: () => player.resume(),
    seek: (ms) => player.seek(Math.round(ms)),
    next: () => player.nextTrack(),
    previous: () => player.previousTrack(),
  };

  return { current, controls, quality: () => quality, start, stop, unlock, status: () => status, volume: () => slider, setVolume, setLoudness, applyVolume, followVolume };
}
