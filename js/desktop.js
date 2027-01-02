// Everything that only exists in the desktop app (see desktop/): window
// buttons, tray, autostart and the login through the system browser.
import { store } from "./store.js";
import { icon } from "./icons.js";

const T = window.__TAURI__;
export const isDesktop = !!T;

const KEEP_KEY = "nk.keepInTray";
const KEYS_KEY = "nk.mediaKeys";

export const listenForLogin = () => T.core.invoke("login_listen");
export const trackFacts = (ids) => T.core.invoke("track_facts", { ids });
export const similarSongs = (seeds) => T.core.invoke("similar_songs", { seeds });
export const linkCard = (kind, id) => T.core.invoke("link_card", { kind, id });
export const openPage = (url) => T.core.invoke("open_page", { url });
export const waitForLogin = (url) => T.core.invoke("login_wait", { url });

// actions: { toggle, next, previous }
export function setupDesktop(actions) {
  if (!isDesktop) return;
  document.documentElement.classList.add("desktop");
  const win = T.window.getCurrentWindow();

  // our own window buttons, the system title bar is off
  const bar = document.createElement("div");
  bar.className = "win-buttons";
  bar.innerHTML = `
    <button data-win="minimize" aria-label="Minimize">${icon("winMin")}</button>
    <button data-win="toggleMaximize" aria-label="Maximize">${icon("winMax")}</button>
    <button data-win="close" class="win-close" aria-label="Close">${icon("close")}</button>`;
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-win]");
    if (b) win[b.dataset.win]();
  });
  document.body.append(bar);

  // empty areas at the top move the window
  for (const el of document.querySelectorAll(".mainbar, .np .topbar, .cinema-top, #login")) el.setAttribute("data-tauri-drag-region", "");
  document.querySelector(".side-brand").setAttribute("data-tauri-drag-region", "deep");

  win.onCloseRequested((e) => {
    if (store.get(KEEP_KEY) !== "on") return;
    e.preventDefault();
    win.hide();
  });

  T.event.listen("tray", ({ payload }) => actions[payload]?.());
  if (store.get(KEYS_KEY) !== "off") T.core.invoke("media_keys", { on: true }).catch(() => {});

  // no browser behavior in an app
  document.addEventListener("contextmenu", (e) => {
    if (!e.target.closest("input")) e.preventDefault();
  });
}

export const keepInTray = {
  get: async () => store.get(KEEP_KEY) === "on",
  set: async (on) => store.set(KEEP_KEY, on ? "on" : "off"),
};

// previous, play/pause and next on the keyboard, in every window
export const mediaKeys = {
  get: async () => store.get(KEYS_KEY) !== "off",
  set: async (on) => {
    store.set(KEYS_KEY, on ? "on" : "off");
    await T.core.invoke("media_keys", { on });
  },
};

export const autostart = {
  get: () => T.core.invoke("plugin:autostart|is_enabled"),
  set: (on) => T.core.invoke(`plugin:autostart|${on ? "enable" : "disable"}`),
};

// How long does Spotify want us to wait? Browsers do not always show the answer's
// header, the desktop app can read it: { status, retry_after, reason } or null
export const askLimit = async (token, path) => (T ? T.core.invoke("ask_limit", { token, path }) : null);
