# Nachklang

**A Spotify remote control in the Liner look: an installable web app (PWA) for iPhone, Android and desktop.**
Built on the Spotify Web API with a glassy, cover-tinted interface. No framework, no build step, no backend.

**Live:** https://ssh4d0ww.github.io/nachklang/ (tap “Try the demo” to use it without a Spotify account)

<p>
  <img src="docs/screenshots/home.jpg" width="200" alt="Home screen with greeting, current track and library cards">
  <img src="docs/screenshots/player.jpg" width="200" alt="Player with a blurred, tinted cover background">
  <img src="docs/screenshots/playlist.jpg" width="200" alt="Playlist view with play and shuffle">
  <img src="docs/screenshots/search.jpg" width="200" alt="Search for songs, artists and albums">
</p>

<img src="docs/screenshots/desktop.jpg" width="820" alt="Desktop layout with sidebar, home screen and floating player bar">

<sub>Screenshots from demo mode: titles, artists and covers are made up.</sub>

## What it is

The official Spotify app can't be restyled on a phone. Nachklang is a separate interface that remote-controls Spotify: the music keeps playing in the Spotify app (on your phone, computer or speaker), and Nachklang shows and controls it with a calmer design. The look is inspired by the Liner desktop app: glass surfaces, the blurred cover as background, and a base color computed from the cover.

## Features

- **Home:** a greeting with the current track in front of the chosen look, your week and days in a row, library cards in the colors of their own covers, playlists made for you, recently played tracks, what is on repeat and your artists. It grows with the window
- **Surprise me:** one song that fits you, mostly a new one, and then more like it. Nachklang looks for public playlists with your current favorite artists and picks songs from them that you do not know yet and that sound like your favorites. It learns from what you skip, finish and like, and can be set closer to your taste or bolder
- **Your mixes and new releases:** a mix around each favorite artist, and what they released lately
- **Player bar:** always at hand; click the track to open the full player
- **Player:** large cover, play/pause, previous/next, seek by dragging, shuffle, repeat (off / all / one), volume
- **Motion:** covers fly between cards, playlists and the player, titles come into focus letter by letter, buttons spring back. Follows the system setting for reduced motion, with its own switch in the menu
- **Cinema mode:** just the music in front of a living scene. 39 ready-made styles, from a turntable, a concert ticket and a radio dial to a black hole, rain on a window, a sunrise in orbit and northern lights; 30 scenes and 25 layouts can be mixed freely, or every song gets another style. The window to choose one shows each style live with the current song
- **Your listening:** time per day, your loudest hour, top songs and artists. Your devices can share their numbers through a private repository of your own GitHub account
- **One design language:** glass panels that grow out of their button, a thumb that glides between tabs, colors from the music, and echo rings that travel on the beat
- **Looks:** the same 30 living backgrounds for the player and the home screen, drawn on the graphics card and with live previews
- **Worlds with real physics:** six scenes are small ray traced 3D worlds: light bent by a black hole, scattered in the air of the earth and bundled by waves under water, rings that follow Kepler, an ocean with real wave speeds and a flight over eroded mountains. The app measures the graphics card and picks the finest resolution that stays smooth
- **Adjust:** speed, brightness, pattern size, colors, heartbeat, shape of the cover and letters, with everything changing live. In the cinema the chosen look and the blurred cover shine through behind the layout
- **Careful with Spotify:** answers are kept and reused, background questions go out slowly, and when Spotify asks for a break, nothing is sent until the time is up. Music in the app itself is controlled without any request
- **Keys:** F7 back (or to the start of the song), F8 pause, F9 next, Space, C for the cinema. In the desktop app the media keys of the keyboard work in every window
- **Keeps going:** when nothing else is up next, similar songs follow (from public playlists with the same artists, the people they work with, and ReccoBeats; can be switched off)
- **Themes:** colors from the cover, nine gradients or two colors of your own. “Ultraviolet” uses the colors of the Overglow theme of the same name by Vizek
- **Heartbeat:** the cover pulses with the tempo. The desktop app looks the tempo up (ReccoBeats gets the track id, can be switched off) and calculates it for slowed and sped-up versions from the original. One tap puts it exactly on the beat; without a known tempo the heart beats freely until you tap along
- **Small print:** tempo, the key in the notation DJs use (3B and so on), explicit songs, and the sound quality when Nachklang plays the music itself
- **Swipe:** swipe the cover left for the next track, right for the previous one
- **Pause and resume:** after pausing, the last track stays on screen and resumes at the same position, even when Spotify has gone idle
- **Library:** Liked Songs, playlists, albums, artists and podcasts with filters, search and sorting in a sidebar as wide as you like or as a whole page of covers. Right click to pin something to the top. Every playlist has its own search
- **Made by Spotify:** the API hides Daily Mix, Discover Weekly and the like. Nachklang finds the ones you played in your history, or you drag them over from Spotify or paste their link; name and cover come from Spotify's link preview. They can be played, and Spotify's own embedded window shows the songs inside; a click there plays the song in Nachklang
- **DJ:** Spotify's app has to start it, then Nachklang brings it over and shows what plays and what comes next
- **Search:** songs, artists, albums and playlists; artist pages with albums and singles
- **Queue:** see what's up next and add tracks (+), plus a history of recently played tracks
- **Devices:** move playback between phone, computer and speakers (Spotify Connect)
- **Liked Songs:** save and remove tracks with the heart
- **Installable:** runs full screen from the home screen, and the app shell works offline
- **Demo mode:** fully usable without a Spotify account
- **Responsive:** bottom sheets on phones, a sidebar with library and queue on large screens

## Desktop app

`desktop/` wraps the same web app into a small Windows program using [Tauri](https://tauri.app): own window, tray icon, autostart, login through the system browser. It can also play the music itself with Spotify's official Web Playback SDK and then shows up as a device called “Nachklang”.

GitHub Actions builds the installer (Actions → Desktop app → latest run → Artifacts). It is not signed, so Windows warns on first start.

Build it yourself (needs Rust and Node):

```
node desktop/prepare.mjs
cd desktop
npx @tauri-apps/cli build
```

For the login, register `http://127.0.0.1:8080/` as a Redirect URI (the port does not matter) and tick **Web Playback SDK** next to Web API in the Spotify dashboard.

## Tech

| Area | Approach |
|---|---|
| UI | HTML, CSS, JavaScript (ES modules), no libraries |
| Login | OAuth 2.0 Authorization Code with PKCE in the browser, automatic token refresh |
| Data | Spotify Web API; playback state is polled every 2 s and progress advances locally in between |
| Interaction | optimistic updates: actions show immediately and are reconciled with Spotify afterwards |
| Offline | service worker with “network first, cache as fallback”, so updates arrive immediately |
| Hosting | GitHub Pages |

```mermaid
flowchart LR
  UI["UI<br/>app.js · home.js · library.js"] --> API["api.js<br/>Spotify Web API"]
  UI --> DEMO["demo.js<br/>simulated API"]
  API --> AUTH["auth.js<br/>PKCE login"]
  API --> SP[("Spotify")]
  SP --> APP["Spotify app<br/>plays the music"]
```

**Some decisions in detail:**

- **No framework, no build step:** the project stays small, loads fast and runs straight from GitHub Pages.
- **Demo mode with the same data format:** `demo.js` returns objects shaped like the real API. The UI can't tell the difference, so everything can be tested without an account.
- **Handles the February 2026 Spotify API changes:** playlist contents come from `/playlists/{id}/items`, Liked Songs are saved via `/me/library`, and search returns at most 10 results per type. Spotify no longer shows the contents of playlists you don't own; Nachklang explains this and still plays them.
- **Resuming after a pause:** on iPhone, Spotify reports “nothing active” shortly after pausing. Nachklang remembers the last track, position and context and resumes on the same device; if that device is asleep, it offers the device picker and a link to open Spotify.
- **iOS details:** safe areas (notch, home indicator), separate storage for Safari and home screen apps, and a fallback for the empty strip iOS 26 leaves at the bottom of web apps.

- **Smooth on purpose:** the background is blurred once per cover instead of live, and data for the next track loads only after the cover has turned. The next track is known in advance, so “next” reacts immediately instead of waiting for Spotify.
- **Scenes are shaders:** each background is a single WebGL fragment shader, so it runs on the graphics card. If a device is too slow, the resolution drops step by step.
- **Honest numbers:** Spotify has no listening times in its API, only the last 50 plays. Nachklang logs them locally and never counts a skipped track for longer than it was playing.
- **Volume that fits the ear:** the SDK takes the slider as plain amplitude and skips the loudness normalization of the Spotify app. `speaker.js` adds a cubic curve and turns loud masters down to about -14 LUFS.
- **Tapped tempo:** new Spotify apps get no tempo data from the API. `beat.js` fits a beat grid through your taps (least squares) and follows the reported track position smoothly, so the pulse stays even between polls.

## Project structure

```
index.html            page structure
css/app.css           styles (glass, sheets, phone and desktop layouts)
js/app.js             state, player, devices, queue, swipe gestures, resume
js/home.js            home screen: greeting, cards, recently played
js/library.js         library, playlists, albums, artists, search
js/api.js             Spotify Web API (only the endpoints needed)
js/auth.js            PKCE login, storing and refreshing tokens
js/demo.js            simulation for demo mode
js/motion.js          flying covers, card flip, title animation, on/off switch
js/calm.js            questions to Spotify that can wait
js/cinema.js          cinema mode with the cover carousel
js/scenes.js          its backgrounds (WebGL shaders)
js/stats.js           listening stats and the local listening log
js/sync.js            the same stats on all devices, through a private GitHub repository
js/phone.js           the Android app: controls the Spotify app (shell in android/)
js/play.js            tilting covers, light that follows the mouse, rings and hearts
js/themes.js          color themes
js/scroll.js          a wheel that glides
js/taste.js           what fits: new songs, playlist order, releases
js/titles.js          comparing song titles
js/embed.js           Spotify's own playlist window
js/links.js           Spotify links and playlists made by Spotify
js/log.js             what happened to the music, for reports
js/looks.js           the look behind the player, window to pick looks and layouts
js/shaders.js         more scenes for js/scenes.js
js/radio.js           finds similar songs
js/ui.js              panels, gliding tabs, tooltips
js/echo.js            the rings around the cover on the home screen
css/design.css        the design language: material, color, motion
fonts/                Onest (SIL Open Font License)
js/facts.js           tempo and loudness of tracks (desktop app)
js/beat.js            tapped tempo and the pulsing cover
js/color.js           base and accent color from the cover
js/icons.js           custom line icons
js/speaker.js         playing on this device (Web Playback SDK)
js/desktop.js         window buttons, tray and login in the desktop app
desktop/              Tauri shell for the desktop app
js/store.js           storage with a fallback when localStorage is blocked
js/config.js          Client ID, Redirect URI, scopes
sw.js                 service worker
manifest.webmanifest  app name, icons, full screen
```

## Run it yourself

1. **Create a Spotify app:** go to developer.spotify.com/dashboard → “Create app” and choose the **Web API**.
2. **Add a Redirect URI:** exactly the address Nachklang runs at, with a trailing `/`, e.g. `https://YOURNAME.github.io/nachklang/`. Locally `http://127.0.0.1:8080/` works; Spotify does not allow `localhost`.
3. **Client ID:** copy it from the dashboard and paste it on first start, or set it in `js/config.js`. No client secret is needed.
4. **Development mode:** the app owner needs Spotify Premium. Up to five more people can be added in the dashboard under “User Management”.

**Run locally:**

```
python -m http.server 8080 --bind 127.0.0.1
```

**On iPhone:** open the address in Safari → Share → “Add to Home Screen”. Then log in inside the installed app.

## Limitations

- Controlling playback requires Spotify Premium.
- Tracks in the queue can't be jumped to or removed; there is no endpoint for that.
- Some devices, such as iPhones, don't allow remote volume control.
- When iOS fully suspends the Spotify app after a long pause, nothing can wake it remotely; open Spotify briefly and resume from Nachklang.
- Playing music in Nachklang itself needs Spotify Premium and a browser with Widevine. Everywhere else it is the remote for the Spotify app.

## Ideas

- TypeScript and automated tests (e.g. Vitest), checks with GitHub Actions
- Lyrics view
- More gestures, e.g. long-press a track for more options

---

Built with help from Claude (Anthropic). A personal learning project, not affiliated with Spotify or Liner. License: [MIT](LICENSE).
