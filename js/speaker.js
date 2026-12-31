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

export function createSpeaker({ onChange, onState }) {
  let player = null;
  let run = 0;
  let status = { state: "off", id: null, message: "Off" };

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
        volume: 0.6,
        getOAuthToken: (cb) => getAccessToken().then(cb, () => {}),
      });
      const fail = (text) => ({ message }) => {
        console.warn("Spotify player:", message);
        stop();
        set("error", text);
      };
      player.addListener("ready", ({ device_id }) => set("ready", "Ready, shows up as a device", device_id));
      player.addListener("not_ready", () => set("starting", "Connection lost, trying again…"));
      player.addListener("initialization_error", fail("This browser cannot play protected music."));
      player.addListener("authentication_error", fail("Please log in again to allow playback."));
      player.addListener("account_error", fail("This requires Spotify Premium."));
      player.addListener("playback_error", ({ message }) => console.warn("Spotify playback:", message));
      player.addListener("player_state_changed", () => onState());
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

  return { start, stop, unlock, status: () => status };
}
