// Starts the built app and looks inside: does the page load, does the demo
// run, and can the web view play Spotify's protected music (Widevine)?
// Usage: node check.mjs <nachklang.exe> <output folder>
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const [exe, out] = process.argv.slice(2);
const app = spawn(exe, {
  stdio: "inherit",
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333" },
});
app.on("exit", (code) => console.log("app ended with", code));

let browser;
for (let i = 0; i < 40 && !browser; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  browser = await chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => null);
}
if (!browser) throw new Error("The app did not start.");

const page = browser.contexts()[0].pages()[0];
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.reload();
await page.waitForSelector("#btn-demo");
console.log("address:", page.url(), "secure:", await page.evaluate(() => isSecureContext));
console.log("port for login:", await page.evaluate(() => window.__TAURI__.core.invoke("login_listen")));
console.log("autostart:", await page.evaluate(() => window.__TAURI__.core.invoke("plugin:autostart|is_enabled")));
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
console.log("page errors:", errors);
const ok = (await page.isVisible("#home")) && sdk === "loaded" && !errors.length;
app.kill();
process.exit(ok ? 0 : 1);
