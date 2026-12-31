// Starts the app (built with check.conf.json) and looks inside: does the page load, does the demo
// run, and can the web view play Spotify's protected music (Widevine)?
// Usage: node check.mjs <nachklang.exe> <output folder>
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright-core";

const [exe, out] = process.argv.slice(2);
const app = spawn(exe, { stdio: "inherit" });
app.on("exit", (code) => console.log("app ended with", code));

let browser;
for (let i = 0; i < 40 && !browser; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  browser = await chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => null);
}
if (!browser) {
  // show what is going on on the build machine
  const ps = (script) => console.log(execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }));
  ps("Get-CimInstance Win32_Process -Filter \"Name='nachklang.exe' or Name='msedgewebview2.exe'\" | ForEach-Object { $_.CommandLine.Substring(0, [Math]::Min(900, $_.CommandLine.Length)) }");
  ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${out.replace(/\\/g, "/")}/desktop.png')`);
  app.kill();
  throw new Error("Could not look inside the app.");
}

let page;
for (let i = 0; i < 30 && !page; i++) {
  page = browser.contexts().flatMap((c) => c.pages())[0];
  if (!page) await new Promise((r) => setTimeout(r, 1000));
}
if (!page) throw new Error("The app has no page.");
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
// the window may still be busy opening the page
await page.waitForSelector("#btn-demo", { timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => location.reload());
await page.waitForTimeout(3000);
await page.waitForSelector("#btn-demo");
console.log("address:", page.url(), "secure:", await page.evaluate(() => isSecureContext));
console.log("port for login:", await page.evaluate(() => window.__TAURI__.core.invoke("login_listen")));
console.log("autostart:", await page.evaluate(() => window.__TAURI__.core.invoke("plugin:autostart|is_enabled")));
const songs = [
  ["0DiWol3AO6WpXZgp0goxAV", "One More Time", "Daft Punk", 320],
  ["0VjIjW4GlUZAMYd2vXMi3b", "Blinding Lights", "The Weeknd", 200],
  ["003vvx7Niy0yvhvHt4a68B", "Mr. Brightside", "The Killers", 222],
  ["2nLtzopw4rPReszdYBJU6h", "Numb", "Linkin Park", 187],
  ["2Foc5Q5nqNiosCNqttzHof", "Get Lucky (feat. Pharrell Williams and Nile Rodgers)", "Daft Punk", 369],
  ["0000000000000000000000", "No such song at all", "Nobody", 200],
];
for (const [id, title, artist, seconds] of songs) {
  const found = await page.evaluate((a) => window.__TAURI__.core.invoke("track_facts", a).catch((e) => `error: ${e}`), { id, title, artist, seconds });
  console.log("facts:", title, JSON.stringify(found));
}
for (const [id, title, artist, seconds] of [...songs, ["1111111111111111111111", "CRAMPS - Slowed", "nevora", 88], ["2222222222222222222222", "KINETIC - Slowed", "DJ Javi26", 91]]) {
  const s = await page.evaluate((a) => window.__TAURI__.core.invoke("similar_songs", a).catch((e) => `error: ${e}`), { id, title, artist, seconds });
  console.log("similar:", title, typeof s === "string" ? s : `${s.ids.length} ids, ${s.songs.length} songs ${s.songs.slice(0, 3).map((x) => `${x.artist}: ${x.title}`).join(" | ")}`);
}
const widevine = await page.evaluate(() =>
  navigator
    .requestMediaKeySystemAccess("com.widevine.alpha", [{ initDataTypes: ["cenc"], audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"', robustness: "SW_SECURE_CRYPTO" }] }])
    .then((a) => a.createMediaKeys())
    .then(() => "yes", (e) => `no (${e.message})`)
);
console.log("widevine:", widevine);
const sdk = await page.evaluate(
  () =>
    new Promise((resolve) => {
      window.onSpotifyWebPlaybackSDKReady = () => resolve("loaded");
      const s = document.createElement("script");
      s.src = "https://sdk.scdn.co/spotify-player.js";
      s.onerror = () => resolve("blocked");
      document.head.append(s);
      setTimeout(() => resolve("timeout"), 15000);
    })
);
console.log("spotify player:", sdk);
await page.click("#btn-demo");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/app.png` });
console.log("greeting:", await page.innerText("#greeting"), "| track:", await page.innerText("#dock-title"));
await page.click("#dock-cinema");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/cinema.png` });
console.log("cinema:", await page.isVisible("#cinema"), await page.getAttribute("#cinema", "data-scene"));
await page.keyboard.press("Escape");
await page.click("#btn-stats");
await page.waitForTimeout(1500);
console.log("stats:", await page.locator(".st-songs li").count(), "songs");
console.log("page errors:", errors);
const ok = (await page.locator(".st-songs li").count()) > 0 && sdk === "loaded" && !errors.length;
app.kill();
process.exit(ok ? 0 : 1);
