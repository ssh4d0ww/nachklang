// A short diary of what happened to the music, for finding mistakes. It stays on
// this device until somebody copies it in the settings.
import { store } from "./store.js";

const KEY = "nk.log";
const MAX = 80;
let lines = [];
try {
  lines = JSON.parse(store.get(KEY) || "[]") || [];
} catch {
  /* start empty */
}

export function log(text) {
  lines.push(`${new Date().toISOString().slice(0, 19).replace("T", " ")} ${text}`);
  lines = lines.slice(-MAX);
  try {
    store.set(KEY, JSON.stringify(lines));
  } catch {
    /* only until the app closes */
  }
}

export const report = () => [`Nachklang report, ${navigator.userAgent}`, ...lines].join("\n");
