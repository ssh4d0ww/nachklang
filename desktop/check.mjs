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
const ask = (cmd, args) => page.evaluate(([c, a]) => window.__TAURI__.core.invoke(c, a).catch((e) => `error: ${e}`), [cmd, args]);
console.log("facts:", JSON.stringify(await ask("track_facts", { ids: songs.map((s) => s[0]) })));
for (const [id, title] of songs) console.log("similar:", title, (await ask("similar_songs", { seeds: [id] })).length);
console.log("similar, five seeds:", (await ask("similar_songs", { seeds: songs.slice(1).map((s) => s[0]) })).length);
for (const id of ["37i9dQZF1DXcBWIGoYBM5M", "37i9dQZF1EYkqdzj48dyYq", "0000000000000000000000"]) console.log("link:", id, JSON.stringify(await ask("link_card", { kind: "playlist", id })));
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
// Spotify's playlist window: do the songs show up, and does a click arrive?
await page.evaluate(async () => {
  const { showPlaylist } = await import("./js/embed.js");
  const box = Object.assign(document.createElement("div"), { id: "try" });
  box.style.cssText = "position:fixed;inset:0;z-index:99";
  document.body.append(box);
  window.picks = [];
  window.said = [];
  window.addEventListener("message", (e) => e.origin.includes("open.spotify") && window.said.push(JSON.stringify(e.data).slice(0, 200)));
  showPlaylist(box, "37i9dQZF1DXcBWIGoYBM5M", (uri) => window.picks.push(uri));
});
await page.waitForTimeout(9000);
const inside = page.frames().find((f) => f.url().includes("/embed/playlist/"));
console.log("embed songs:", await inside?.locator('[aria-label="Track list"] > *').count().catch((e) => e.message));
await inside?.locator('[aria-label="Track list"] button').nth(2).click({ timeout: 6000, force: true }).catch((e) => console.log("embed click:", e.message.slice(0, 300)));
await page.waitForTimeout(5000);
await page.screenshot({ path: `${out}/embed.png` });
console.log("embed picks:", JSON.stringify(await page.evaluate(() => window.picks)), "said:", JSON.stringify(await page.evaluate(() => window.said.slice(0, 8))));
console.log("embed errors:", JSON.stringify(errors.splice(0).map((e) => e.slice(0, 160))));
await page.evaluate(() => document.querySelector("#try").remove());
await page.click("#btn-demo");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/app.png` });
console.log("greeting:", await page.innerText("#greeting"), "| track:", await page.innerText("#dock-title"));
// the media keys of a real keyboard, while another window may be in front
const press = (code) => execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -Name K -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte b, byte s, uint f, System.UIntPtr e);'; [N.K]::keybd_event(${code}, 0, 1, [UIntPtr]::Zero); [N.K]::keybd_event(${code}, 0, 3, [UIntPtr]::Zero)`]);
const heard = () => page.evaluate(() => `${document.documentElement.classList.contains("music-on") ? "plays" : "paused"} ${document.querySelector("#dock-title").textContent}`);
// what Spotify tells a stranger: nothing useful, but the way there has to work
console.log("github:", await page.evaluate(() => fetch("https://api.github.com/rate_limit", { headers: { "X-GitHub-Api-Version": "2022-11-28" } }).then((r) => r.status, String)));
console.log("open a strange page:", await ask("open_page", { url: "https://example.com/" }));
console.log("limit:", JSON.stringify(await ask("ask_limit", { token: "nobody", path: "/me/player" })));
console.log("media keys held:", await ask("media_keys", { on: true }));
await page.evaluate(() => window.__TAURI__.event.listen("tray", ({ payload }) => (window.keys ||= []).push(payload)));
const keys = [await heard()];
for (const code of [0xb3, 0xb3, 0xb0, 0xb1]) {
  press(code);
  await page.waitForTimeout(1500);
  keys.push(await heard());
}
console.log("media keys:", keys.join(" > "), "| events:", JSON.stringify(await page.evaluate(() => window.keys)));
// does the graphics driver of Windows understand every scene?
console.log(
  "scenes:",
  await page.evaluate(async () => {
    const { SCENES, createScenes } = await import("./js/scenes.js");
    const s = createScenes(document.createElement("canvas"), { fixed: [64, 40] });
    const bad = [];
    const from = performance.now();
    for (const name of Object.keys(SCENES)) {
      const t = performance.now();
      while (!s.snap(name, 0.5) && performance.now() - t < 30000) await new Promise((r) => setTimeout(r, 30));
      if (performance.now() - t > 30000) bad.push(name);
    }
    return `${Object.keys(SCENES).length}, failed: ${bad.join(", ") || "none"}, ${Math.round(performance.now() - from)} ms`;
  })
);
await page.click("#dock-cinema");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/cinema.png` });
console.log("cinema:", await page.isVisible("#cinema"), await page.getAttribute("#cinema", "data-scene"));
await page.click("#cinema-look");
await page.waitForTimeout(9000);
await page.screenshot({ path: `${out}/styles.png` });
await page.click(".pk-item[data-key=hole]");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/hole.png` });
await page.keyboard.press("Escape");
await page.click("#week-strip");
await page.waitForTimeout(1500);
console.log("stats:", await page.locator(".st-songs li").count(), "songs");
console.log("page errors:", errors);
const ok = (await page.locator(".st-songs li").count()) > 0 && sdk === "loaded" && !errors.length;
app.kill();
process.exit(ok ? 0 : 1);
