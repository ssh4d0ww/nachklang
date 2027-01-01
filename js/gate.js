// The doorkeeper for every question to Spotify. Spotify limits how many an app
// may ask, per half minute and over longer times, and can close the door for
// hours. Asking on regardless makes it worse. So: when Spotify says "too many
// requests", nothing leaves this app until the time is up, not even after a
// restart, and then a single question tries the door first.
import { store } from "./store.js";
import { log } from "./log.js";

const KEY = "nk.gate";
const COUNT = "nk.asked";
const LONG = 120; // seconds; such long breaks only ever concern one kind of question
const STEPS = [30, 120, 300, 900, 1800, 3600]; // seconds to wait if Spotify names no time

const read = (key) => {
  try {
    return JSON.parse(store.get(key)) || {};
  } catch {
    return {};
  }
};

// name of a group of questions, or "*" for all -> { until, strikes, told }
let doors = read(KEY);
// version 0.13.0 closed everything at once; nobody knows which one it was
if (doors["*"]?.until - Date.now() > LONG * 1000) {
  doors.player = doors["*"];
  delete doors["*"];
}
let trying = {}; // door -> since when one question is trying it
let asked = read(COUNT); // hour -> { group: number }
let lately = []; // times of the last questions
const listeners = [];

const save = () => store.set(KEY, JSON.stringify(doors));
const tell = () => listeners.forEach((f) => f(closedUntil()));

export const onDoor = (f) => listeners.push(f);

export function groupOf(method, path) {
  if (path.startsWith("/me/player")) {
    if (method !== "GET") return "controls";
    return { devices: "devices", queue: "queue", "recently-played": "recent" }[path.split("/")[3]] || "player";
  }
  if (path.startsWith("/me/")) return path.split("/")[2] === "top" ? "top" : "library";
  return path.split("/")[1];
}

// seconds until this question may be asked, 0 if it may go now
export function wait(group) {
  const now = Date.now();
  for (const name of ["*", group]) {
    const door = doors[name];
    if (!door) continue;
    if (now < door.until) return Math.ceil((door.until - now) / 1000);
    if (now - (trying[name] || 0) < 12000) return 5; // somebody is trying it
    trying[name] = now;
  }
  return 0;
}

export function count(group) {
  const now = new Date();
  const hour = now.toISOString().slice(0, 13);
  (asked[hour] ||= {})[group] = (asked[hour][group] || 0) + 1;
  for (const h of Object.keys(asked).sort().slice(0, -6)) delete asked[h];
  store.set(COUNT, JSON.stringify(asked));
  lately = lately.filter((t) => now - t < 30000);
  lately.push(Number(now));
  sum++;
}

// how many questions since the start
let sum = 0;
export const total = () => sum;

// how many questions in the last half minute
export const pace = () => lately.filter((t) => Date.now() - t < 30000).length;

export function opened(group) {
  if (!doors["*"] && !doors[group]) return;
  log("Spotify answers again");
  delete doors["*"];
  delete doors[group];
  trying = {};
  save();
  tell();
}

// seconds: what Spotify said, or null. A short break counts for all questions, a
// long one or a used up quota only for this group: the others may still work.
export function closed(group, seconds, reason) {
  const now = Date.now();
  const name = reason === "QUOTA_EXCEEDED" || seconds > LONG || (!seconds && (doors["*"] || doors[group])) ? group : "*";
  const before = doors[name] || (name === group ? doors["*"] : null);
  if (before && now < before.until) return; // several questions were on their way
  const strikes = Math.min((before?.strikes || 0) + 1, STEPS.length);
  // if the time Spotify names was not enough, wait longer anyway
  const own = seconds ? (strikes > 1 ? STEPS[strikes - 2] : 0) : STEPS[strikes - 1];
  const time = Math.max((seconds || 0) + 1, own);
  if (name === group) delete doors["*"];
  doors[name] = { until: now + time * 1000, strikes, told: !!seconds };
  delete trying[name];
  save();
  log(`too many requests (${group}${reason ? `, ${reason}` : ""}), Spotify says ${seconds ? `${seconds} s` : "no time"}, waiting ${time} s, ${pace()} in the last 30 s`);
  tell();
}

// Spotify named the time after all (the desktop app can read it)
export function heard(group, seconds, reason) {
  const name = reason === "QUOTA_EXCEEDED" || seconds > LONG || doors[group] ? group : "*";
  if (name !== "*" && doors["*"]) {
    doors[name] = doors["*"];
    delete doors["*"];
  }
  if (!doors[name]) return;
  doors[name].until = Math.max(Date.now() + (seconds + 1) * 1000, doors[name].strikes > 1 ? doors[name].until : 0);
  doors[name].told = true;
  save();
  log(`Spotify says ${seconds} s${reason ? `, ${reason}` : ""}`);
  tell();
}

// when the music itself can be controlled again; 0 if it can be now
export function closedUntil() {
  const until = Math.max(0, ...["*", "player", "controls"].map((n) => doors[n]?.until || 0));
  return until > Date.now() ? until : 0;
}

// until when this group is closed, 0 if it is open
export const until = (group) => Math.max(0, ...["*", group].map((n) => (doors[n]?.until > Date.now() ? doors[n].until : 0)));

// is anything closed? Then nobody should ask without need
export const strained = () => Object.values(doors).some((d) => d.until > Date.now());

// did Spotify name the time, or is it our own guess?
export const isTold = () => ["*", "player", "controls"].some((n) => doors[n]?.told && doors[n].until > Date.now());

export function clock(until) {
  const d = new Date(until);
  const time = d.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("en", { weekday: "long" })}, ${time}`;
}

export const usage = () =>
  Object.entries(asked).map(([hour, groups]) => `requests from ${hour.slice(11)}:00 UTC: ${Object.values(groups).reduce((a, b) => a + b, 0)} (${Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} ${n}`).join(", ")})`);
