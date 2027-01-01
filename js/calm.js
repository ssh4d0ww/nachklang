// Questions that nobody is waiting for (js/taste.js, js/radio.js). They go out
// slowly and leave room for the ones that keep the music going. What is already
// known (js/cache.js) costs nothing and is not slowed down. hurry(): somebody
// is waiting after all.
import { pace, strained, total } from "./gate.js";

const AT_ONCE = 2;
const GAP = 900; // milliseconds between two questions
const ROOM = 14; // no more of them if this many went out in the last half minute

export function calm(api) {
  let running = 0;
  let last = 0;
  let urgent = 0;
  let timer = null;
  const line = [];

  function next() {
    clearTimeout(timer);
    while (running < AT_ONCE * (Date.now() < urgent ? 3 : 1) && line.length) {
      const now = Date.now();
      const pause = now < urgent ? 0 : pace() >= ROOM ? 3000 : last + GAP - now;
      if (pause > 0) {
        timer = setTimeout(next, pause);
        return;
      }
      const before = total();
      const { run, resolve, reject } = line.shift();
      // Spotify has closed something: only ask if somebody is waiting for it
      if (strained() && now >= urgent) {
        reject(Object.assign(new Error("Spotify wants a break."), { status: 429 }));
        continue;
      }
      running++;
      run()
        .then(resolve, reject)
        .finally(() => {
          running--;
          if (total() > before) last = Date.now(); // known answers cost nothing
          next();
        });
    }
  }

  const hurry = (ms = 6000) => {
    urgent = Date.now() + ms;
    next();
  };

  return new Proxy(api, {
    get(target, name) {
      if (name === "hurry") return hurry;
      const f = target[name];
      if (typeof f !== "function") return f;
      return (...args) =>
        new Promise((resolve, reject) => {
          line.push({ run: async () => f.apply(target, args), resolve, reject });
          next();
        });
    },
  });
}
