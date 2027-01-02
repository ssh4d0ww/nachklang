// The same listening stats on every device. They meet in a private repository
// of your own GitHub account: every device only writes its own files there and
// reads those of the others, so nothing can get into each other's way.
//   plays/<device>/<year>-<month>.json
// What two devices have both noticed is put together in js/stats.js.
import { store } from "./store.js";

const API = "https://api.github.com";
export const REPO = "nachklang-stats";

const SETUP = "nk.sync"; // { key, owner, branch, device, name }
const OTHERS = "nk.syncOthers"; // { path: { sha, name, plays } }
const MONTHS = 12; // how far back the other devices are read
const OFTEN = 10 * 60000; // look for news
const SOON = 3 * 60000; // at most this often after a song

const PATH = /^plays\/([0-9a-f]{8})\/(\d{4}-\d{2})\.json$/;

const read = (key, otherwise) => {
  try {
    return JSON.parse(store.get(key)) ?? otherwise;
  } catch {
    return otherwise;
  }
};

const monthOf = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 7);

export class SyncError extends Error {}

// only what really looks like a play; the files could come from anywhere
const clean = (plays) =>
  (Array.isArray(plays) ? plays : []).filter(
    (p) => Array.isArray(p) && (p.length === 3 || p.length === 4) && /^[A-Za-z0-9_-]{1,64}$/.test(p[2]) && [p[0], p[1], p[3] ?? 0].every((n) => Number.isFinite(n) && n >= 0) && p[1] <= 6 * 3600
  );

// how GitHub names a file with this content
async function shaOf(bytes) {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

// own(): the plays of this device; name(): what to call it; changed(): news
export function createSync({ own, name, changed }) {
  let setup = read(SETUP, null);
  let others = read(OTHERS, {});
  let last = 0;
  let quiet = 0; // GitHub wants a break until then
  let error = "";
  let running = null;
  let timer = null;

  async function ask(method, path, { body, raw = false, key = setup?.key } = {}) {
    let r;
    try {
      r = await fetch(API + path, {
        method,
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new SyncError("No connection to GitHub.");
    }
    if (r.ok) return r.json();
    const text = (await r.json().catch(() => null))?.message || "";
    if (r.status === 401) throw Object.assign(new SyncError("GitHub does not accept this key. Maybe it has expired or was deleted."), { status: 401 });
    if (r.status === 429 || (r.status === 403 && /rate limit/i.test(text))) {
      quiet = Date.now() + 15 * 60000;
      throw new SyncError("GitHub wants a short break.");
    }
    throw Object.assign(new SyncError(`GitHub says: ${text || r.status}`), { status: r.status });
  }

  const at = (path) => `/repos/${setup.owner}/${REPO}/${path}`;

  // all files with their fingerprints; a new repository has none
  async function list() {
    try {
      const t = await ask("GET", at(`git/trees/${encodeURIComponent(setup.branch)}?recursive=1`));
      return new Map((t.tree || []).filter((f) => f.type === "blob" && PATH.test(f.path)).map((f) => [f.path, f.sha]));
    } catch (e) {
      if (e.status === 409 || e.status === 404) return new Map();
      throw e;
    }
  }

  async function pull(files) {
    const from = monthOf(Date.now() / 1000 - MONTHS * 30.5 * 86400);
    const next = {};
    let news = false;
    for (const [path, sha] of files) {
      const [, device, month] = PATH.exec(path);
      if (device === setup.device || month < from) continue;
      if (others[path]?.sha === sha) next[path] = others[path];
      else {
        const file = await ask("GET", at(`contents/${path}`), { raw: true });
        next[path] = { sha, name: String(file?.device || "Another device").slice(0, 40), plays: clean(file?.plays) };
        news = true;
      }
    }
    if (Object.keys(others).length !== Object.keys(next).length) news = true;
    others = next;
    if (!news) return;
    try {
      store.set(OTHERS, JSON.stringify(others));
    } catch {
      /* storage full: then they are read again next time */
    }
    changed();
  }

  // this month and the one before, older ones do not change any more
  async function push(files) {
    const now = new Date();
    const months = [monthOf(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15) / 1000), monthOf(Date.now() / 1000)];
    const plays = own();
    for (const month of months) {
      const mine = plays.filter((p) => monthOf(p[0]) === month);
      if (!mine.length) continue;
      const text = `{"version":1,"device":${JSON.stringify(setup.name)},"plays":[\n${mine.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`;
      const bytes = new TextEncoder().encode(text);
      const path = `plays/${setup.device}/${month}.json`;
      const sha = files.get(path);
      if (sha === (await shaOf(bytes))) continue;
      const body = { message: `Listening on ${setup.name}`, content: base64(bytes), sha };
      try {
        await ask("PUT", at(`contents/${path}`), { body });
      } catch (e) {
        // another device wrote at the same moment
        if (e.status !== 409) throw e;
        await new Promise((r) => setTimeout(r, 1000 + Math.random() * 2000));
        await ask("PUT", at(`contents/${path}`), { body: { ...body, sha: (await list()).get(path) } });
      }
    }
  }

  async function run() {
    const files = await list();
    await pull(files);
    await push(files);
    last = Date.now();
    error = "";
  }

  // returns when everything is up to date; never fails, see status()
  function now() {
    if (!setup || Date.now() < quiet) return Promise.resolve();
    clearTimeout(timer);
    timer = null;
    running ??= run()
      .catch((e) => {
        error = e.message;
        if (e.status === 401) quiet = Infinity; // only a new key helps
      })
      .finally(() => (running = null));
    return running;
  }

  // the key opens exactly one private repository, this checks it
  async function connect(key) {
    key = key.trim();
    if (!key.startsWith("github_pat_")) throw new SyncError("That does not look like the key from step 2. It begins with “github_pat_”.");
    const owner = (await ask("GET", "/user", { key })).login;
    const repo = await ask("GET", `/repos/${owner}/${REPO}`, { key }).catch((e) => {
      throw e.status === 404 ? new SyncError(`I cannot find “${REPO}”. Did you create it, and choose it under “Only select repositories”?`) : e;
    });
    if (!repo.private) throw new SyncError(`“${REPO}” is public, so everybody could see when you listen to what. Please make it private first.`);
    const old = setup;
    const id = old?.device || [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
    setup = { key, owner, branch: repo.default_branch || "main", device: id, name: name() };
    quiet = 0;
    try {
      await running;
      const files = await list();
      await pull(files);
      await push(files);
      last = Date.now();
      error = "";
    } catch (e) {
      setup = old;
      throw e.status === 403 ? new SyncError("This key may only read. Under “Contents” it needs “Read and write”.") : e;
    }
    store.set(SETUP, JSON.stringify(setup));
    changed();
  }

  // the files on GitHub stay, this device only forgets the key
  function disconnect() {
    setup = null;
    others = {};
    error = "";
    clearTimeout(timer);
    store.remove(SETUP);
    store.remove(OTHERS);
    changed();
  }

  function start() {
    if (setup) setTimeout(now, 4000);
    setInterval(() => !document.hidden && now(), OFTEN);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden ? timer : Date.now() - last > 60000) now();
    });
  }

  // a song has ended
  function soon() {
    if (setup) timer ??= setTimeout(now, Math.max(5000, last + SOON - Date.now()));
  }

  function status() {
    if (!setup) return null;
    const devices = new Map([[setup.device, { name: setup.name, here: true, at: own().at(-1)?.[0] || 0 }]]);
    for (const [path, { name: called, plays }] of Object.entries(others)) {
      const id = PATH.exec(path)[1];
      const at = Math.max(devices.get(id)?.at || 0, plays.at(-1)?.[0] || 0);
      devices.set(id, { name: called, here: false, at });
    }
    return { owner: setup.owner, last, error, busy: !!running, devices: [...devices.values()] };
  }

  return { connect, disconnect, now, soon, start, status, others: () => Object.values(others).map((f) => f.plays) };
}
