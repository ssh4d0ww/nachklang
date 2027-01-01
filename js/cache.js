// Answers from Spotify that are still good, so that nothing is asked twice. They
// also survive a restart and fill in while Spotify does not answer.
const NAME = "nachklang";
const ROOM = "answers";
const OLD = 30 * 24 * 3600e3;
const memory = new Map();

const open = new Promise((resolve) => {
  try {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ROOM);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
});

async function run(mode, work) {
  const db = await open;
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const t = db.transaction(ROOM, mode);
      const r = work(t.objectStore(ROOM));
      t.oncomplete = () => resolve(r?.result);
      t.onerror = t.onabort = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

export const cache = {
  // { at, data } or undefined
  async get(key) {
    return memory.get(key) || (await run("readonly", (s) => s.get(key)));
  },
  set(key, data) {
    const entry = { at: Date.now(), data };
    memory.set(key, entry);
    if (memory.size > 120) memory.delete(memory.keys().next().value);
    run("readwrite", (s) => s.put(entry, key));
  },
  // everything that starts like this, or everything
  drop(start = "") {
    for (const k of memory.keys()) if (k.startsWith(start)) memory.delete(k);
    return run("readwrite", (s) => (start ? s.delete(IDBKeyRange.bound(start, `${start}\uffff`)) : s.clear()));
  },
  // throws away what nobody needs any more
  tidy() {
    run("readwrite", (s) => {
      s.openCursor().onsuccess = (e) => {
        const c = e.target.result;
        if (!c) return;
        if (Date.now() - c.value.at > OLD) c.delete();
        c.continue();
      };
    });
  },
};
