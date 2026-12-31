// Spotify's own playlist window (iFrame API). It is the only official way to
// see what is inside the playlists Spotify makes. A click on a song there
// arrives here as an event; the song then plays in Nachklang, not in the window.
const API = "https://open.spotify.com/embed/iframe-api/v1";

let loading = null;

function load() {
  loading ??= new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const s = document.createElement("script");
    s.src = API;
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("Spotify's playlist window could not be loaded."));
    };
    document.head.append(s);
  });
  return loading;
}

// fills the box; picked(uri) is called for every song that is clicked
export async function showPlaylist(box, uri, picked) {
  const api = await load();
  if (!box.isConnected) return;
  const place = document.createElement("div");
  box.append(place);
  api.createController(place, { uri, width: "100%", height: Math.round(Math.max(420, Math.min(760, window.innerHeight * 0.66))) }, (player) => {
    let last = "";
    let at = 0;
    const stop = ({ data }) => {
      const song = data?.playingURI;
      if (!song || data.isPaused) return;
      player.pause();
      // the window reports the same click several times
      if (song === last && Date.now() - at < 2500) return;
      last = song;
      at = Date.now();
      picked(song);
    };
    player.addListener("playback_started", stop);
    player.addListener("playback_update", stop);
    player.addListener("ready", () => box.classList.add("is-ready"));
  });
}
