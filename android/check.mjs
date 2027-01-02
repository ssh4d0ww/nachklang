// Starts the debug build in an emulator and looks inside the page over adb.
// Spotify is not installed there, so the demo plays and connecting has to fail nicely.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const APP = "io.github.ssh4d0ww.nachklang.test";
const OUT = "android/check";
mkdirSync(OUT, { recursive: true });
const adb = (...a) => execFileSync("adb", a, { maxBuffer: 1 << 28 });
const sh = (cmd) => adb("shell", cmd).toString();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => writeFileSync(`${OUT}/${name}.png`, adb("exec-out", "screencap", "-p"));
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name} ${more}`);
};

const errors = [];

async function look() {
  for (let i = 0; i < 40; i++) {
    try {
      const pid = sh(`pidof ${APP}`).trim();
      adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
      const [page] = (await (await fetch("http://127.0.0.1:9333/json")).json()).filter((p) => p.type === "page");
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
      let id = 0;
      const open = new Map();
      ws.onclose = () => open.forEach((answer) => answer(null)); // null: the page is gone
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value || a.description).join(" "));
        open.get(m.id)?.(m.result);
      };
      const send = (method, params = {}) => new Promise((r) => (open.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
      await send("Runtime.enable");
      const run = async (expression) => {
        const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (!r) throw new Error("gone");
        if (r.exceptionDetails) errors.push(`${expression}: ${r.exceptionDetails.exception?.description}`);
        return r.result?.value;
      };
      return { run, close: () => ws.close() };
    } catch {
      await wait(1000);
    }
  }
  throw new Error("The app does not show its page.");
}

// The page can go away when Android ends its process. Say so and look again.
let gone = 0;
async function follow() {
  let now = await look();
  return {
    async run(expression) {
      for (let i = 0; i < 4; i++) {
        try {
          return await now.run(expression);
        } catch {
          gone++;
          console.log(`page gone (${expression.slice(0, 50)}), process ${sh(`pidof ${APP} || true`).trim() || "none"}`);
          console.log(adb("logcat", "-d", "-t", "4000").toString().split("\n").filter((l) => /nachklang|AndroidRuntime|RenderProcess|lowmemory|Killing|chromium/i.test(l)).slice(-14).join("\n"));
          await wait(3000);
          now = await look();
        }
      }
      throw new Error("The page keeps going away.");
    },
    close: () => now.close(),
    again: async () => (now = await look()),
  };
}

const start = (extra = "") => sh(`am start -W -n ${APP}/io.github.ssh4d0ww.nachklang.MainActivity ${extra}`);
const turn = async (sideways) => {
  adb("emu", "sensor", "set", "acceleration", sideways ? "9.81:0:0" : "0:9.81:0");
  await wait(6000);
};
// only our own window, others may keep the display on as well
const ours = () => sh("dumpsys window windows").split(/\n\s*Window #\d+ /).filter((w) => w.slice(0, 200).includes(`${APP}/`)).join("\n");
// Android keeps the display on while somebody inspects the page, so let go first
async function awake() {
  page.close();
  await wait(2500);
  const answer = /KEEP_SCREEN_ON/.test(ours());
  await page.again();
  return answer;
}
const cinema = "!document.querySelector('#cinema').hidden";

adb("install", "-r", "android/app/build/outputs/apk/debug/app-debug.apk");
sh("settings put system accelerometer_rotation 0"); // the rotation lock is on
await wait(20000); // a phone that has just started is busy with itself
sh("settings put secure immersive_mode_confirmations confirmed");

start();
const page = await follow();
await wait(4000);
shot("1-login");
console.log("web view", await page.run("navigator.userAgent"));
console.log("entries", await page.run("[...document.querySelectorAll('#phone-setup code')].map((x) => x.textContent).join(' | ')"));
check("bridge", await page.run("!!window.nkPhone && document.documentElement.classList.contains('phone')"));
await page.run("document.querySelector('#client-id').value = 'abcdefabcdefabcdefabcdefabcdefab'; document.querySelector('#btn-login').click()");
await wait(2500);
check("without the Spotify app", (await page.run("document.querySelector('#phone-code').textContent")) === "CouldNotFindSpotifyApp", await page.run("document.querySelector('#phone-error').textContent"));
shot("2-no-spotify");

// a stand-in for Spotify that asks for permission and then never answers
const front = () => sh("dumpsys activity activities | grep -m1 topResumedActivity || true").trim();
adb("install", "-r", "android/fake/build/outputs/apk/debug/fake-debug.apk");
await page.run("document.querySelector('#btn-login').click()");
await wait(6000);
check("Spotify may open its question", front().includes("com.spotify.music"), front());
shot("2-question");
await wait(15000);
start(); // back to Nachklang without an answer
await wait(3000);
check("nobody is hurried while answering", await page.run("document.querySelector('#btn-login').disabled"), front());
await wait(13000);
check("silence ends with a message", (await page.run("document.querySelector('#phone-code').textContent")).startsWith("NoAnswer") && !(await page.run("document.querySelector('#btn-login').disabled")), await page.run("document.querySelector('#phone-status').innerText"));
console.log("the stand-in heard:", adb("logcat", "-d", "-s", "StandIn").toString().split("\n").slice(1, 5).join(" | ").slice(0, 700));
check("the connection is let go", /StandIn.*let go/.test(adb("logcat", "-d").toString()));
await page.run("document.querySelector('#btn-login').click()");
await wait(5000);
check("trying again really tries again", front().includes("com.spotify.music"), front());
start();
await wait(16000);
check("and ends as well", !(await page.run("document.querySelector('#btn-login').disabled")));
await page.run("document.querySelector('#btn-details').click()");
console.log("details", await page.run("document.querySelector('#phone-code').textContent"));
adb("uninstall", "com.spotify.music");
await wait(1500);
if (!front().includes(APP)) start();
await wait(1500);

await page.run("document.querySelector('#btn-demo').click()");
await wait(5000);
shot("3-home");
check("edges", (await page.run("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))")) > 10, await page.run("['top','right','bottom','left'].map((x) => document.documentElement.style.getPropertyValue('--safe-' + x)).join(' ')"));
if (!(await page.run("document.querySelector('#player').classList.contains('is-playing')"))) await page.run("document.querySelector('#dock-play').click()");
check("display may turn off upright", ours().length > 200 && !(await awake()));

const github = await page.run("fetch('https://api.github.com/rate_limit', { headers: { 'X-GitHub-Api-Version': '2022-11-28' } }).then((r) => r.status, (e) => String(e))");
check("may talk to GitHub", github === 200 || github === 403 || github === 429, String(github));

await turn(true);
check("sideways: cinema", await page.run(cinema), await page.run("`${innerWidth} x ${innerHeight} at ${devicePixelRatio}`"));
check("sideways: display stays on", await awake());
const pictures = `new Promise((done) => { let n = 0; const gl = document.querySelector("#cinema-canvas").getContext("webgl"); const old = gl.drawArrays; gl.drawArrays = (...a) => (n++, old.apply(gl, a)); setTimeout(() => (gl.drawArrays = old, done(n / 3)), 3000); })`;
const canvas = "(({ width, height }) => `${width} x ${height}`)(document.querySelector('#cinema-canvas'))";
check("sideways: pictures a second", (await page.run(pictures)) <= 36, `${Math.round(await page.run(pictures))} at ${await page.run(canvas)}`);
check("sideways: full screen", !/mVisible=true/.test(sh("dumpsys window | grep -A2 'type=statusBars' | grep -m1 mVisible || true")));
await wait(6000);
shot("4-sideways");
sh("input tap 1400 500");
await wait(700);
check("first tap only wakes", await page.run("document.querySelector('#player').classList.contains('is-playing')"));
shot("5-buttons");
console.log("places", await page.run(`JSON.stringify([".cinema-top", ".cinema-bottom", "#cinema-stage", "#cinema-stage .sg-row, #cinema-stage h2"].map((q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b && [q, ...[b.left, b.top, b.right, b.bottom].map(Math.round)].join(" "); }))`), await page.run("['top','right','bottom','left'].map((x) => document.documentElement.style.getPropertyValue('--safe-' + x)).join(' ')"));
const song = "document.querySelector('#title').textContent";
for (const [name, from, to] of [["swipe left", 1900, 1100], ["swipe right", 1100, 1900], ["swipe left again", 1900, 1100]]) {
  const before = await page.run(song);
  sh(`input swipe ${from} 700 ${to} 700 250`);
  let after = before;
  // the emulator has no graphics card and is very slow
  for (let i = 0; i < 12 && after === before; i++) {
    await wait(1000);
    after = await page.run(song);
  }
  check(name, before !== after, `${before} -> ${after}`);
}
for (const scene of ["sea", "peaks", "deep"]) {
  await page.run("document.querySelector('#cinema-look').click(); document.querySelector('#picker [data-show=scenes]').click()");
  await wait(1500);
  await page.run(`document.querySelector('.pk-item[data-key="${scene}"]').click()`);
  await wait(6000);
  shot(`6-${scene}`);
  check(`scene ${scene}`, (await page.run("document.querySelector('#cinema').dataset.scene")) === scene && (await page.run("document.querySelector('#picker').hidden")), `${Math.round(await page.run(pictures))} a second at ${await page.run(canvas)}`);
}
await page.run("document.querySelector('#picker').hidden || document.querySelector('#picker-close').click()");

if (process.env.LONG) {
  await page.run("document.querySelector('#cinema-play').click()");
  await wait(60000);
  check("paused for a minute: still on", await awake());
  await wait(135000);
  check("paused for three minutes: may turn off", !(await awake()));
  await page.run("document.querySelector('#cinema-play').click()");
  await wait(2000);
  check("playing again: stays on", await awake());
}

await turn(false);
check("upright: cinema is gone", !(await page.run(cinema)));
check("upright: display may turn off", !(await awake()));
shot("7-upright");

// the back gesture: first closes the menu, then puts the app away
await page.run("document.querySelector('#btn-menu').click()");
await wait(900);
sh("input keyevent BACK");
await wait(900);
const inFront = () => sh("dumpsys activity activities | grep -m1 topResumedActivity").includes(APP);
check("back closes the menu", inFront());
sh("input keyevent BACK");
await wait(1500);
check("back puts the app away", !inFront());
start();
await wait(2000);
check("and it comes back", inFront() && (await page.run("!document.querySelector('#player').hidden")));
console.log(sh(`dumpsys meminfo ${APP} | grep -E "TOTAL PSS|TOTAL:" || true`));
const crash = adb("logcat", "-d", "-b", "crash").toString();
check("page never went away", !gone, String(gone));
check("no crash", !crash.includes(APP), crash.slice(0, 1500));
check("page errors", !errors.length, JSON.stringify(errors));
writeFileSync(`${OUT}/log.txt`, adb("logcat", "-d", "-t", "1500"));
page.close();
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);
