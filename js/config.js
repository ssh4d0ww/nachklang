// Nachklang – settings
//
// clientId: the Client ID of your app from the Spotify Developer Dashboard.
// You can leave it empty: the app then asks for it on first start
// and remembers it in the browser.
const desktop = !!window.__TAURI__;

export const CONFIG = {
  clientId: "",

  // Must be registered exactly like this as a Redirect URI in the Spotify Dashboard.
  // Default: the address the app runs at (without index.html and without ?...).
  // The desktop app picks a free port for every login; Spotify accepts any port
  // on 127.0.0.1 as long as the rest matches.
  redirectUri: desktop ? "http://127.0.0.1:8080/" : location.origin + location.pathname.replace(/index\.html$/, ""),

  scopes: [
    "user-read-playback-state",
    "user-modify-playback-state",
    "user-read-currently-playing",
    "user-read-recently-played",
    "user-top-read",
    "user-library-read",
    "user-library-modify",
    "playlist-read-private",
    "playlist-read-collaborative",
  ],

  // additionally needed when Nachklang plays the music itself (js/speaker.js)
  speakerScopes: ["streaming", "user-read-email", "user-read-private"],

  // how often the playback state is polled (ms)
  pollMs: 2000,
};
