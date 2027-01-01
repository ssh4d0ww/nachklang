// Questions that nobody is waiting for (js/taste.js, js/radio.js): at most three
// at a time, and none while Spotify asks for a break. Otherwise they would take
// the place of the questions that keep the music going.
const AT_ONCE = 3;

export function calm(api) {
  let running = 0;
  let until = 0;
  const line = [];

  function next() {
    while (running < AT_ONCE && line.length) {
      const { run, resolve, reject } = line.shift();
      if (Date.now() < until) {
        reject(Object.assign(new Error("Taking a break."), { status: 429 }));
        continue;
      }
      running++;
      run()
        .then(resolve, (e) => {
          if (e.status === 429) until = Date.now() + ((e.retryAfter || 5) + 3) * 1000;
          reject(e);
        })
        .finally(() => {
          running--;
          next();
        });
    }
  }

  return new Proxy(api, {
    get(target, name) {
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
