// Spotify's own playlist window (an embedded page of open.spotify.com). It is
// the only official way to see what is inside the playlists Spotify makes. It
// tells its surroundings when somebody starts a song; that song then plays in
// Nachklang, not in the window. Spotify's helper script for this needs eval,
// which is not allowed here, so the few messages are handled directly.
const HOST = "https://open.spotify.com";

// fills the box; picked(uri) is called for every song that is clicked, failed()
// if the window stays empty. For personal mixes Spotify often does not answer.
export function showPlaylist(box, id, picked, failed = () => {}) {
  const frame = document.createElement("iframe");
  frame.src = `${HOST}/embed/playlist/${id}?theme=0`;
  frame.title = "Songs in this playlist";
  frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
  frame.width = "100%";
  frame.height = Math.round(Math.max(420, Math.min(760, window.innerHeight * 0.66)));
  const send = (command) => frame.contentWindow?.postMessage({ command }, HOST);
  let last = "";
  let at = 0;

  function listen(e) {
    if (!frame.isConnected) return window.removeEventListener("message", listen);
    if (e.source !== frame.contentWindow || e.origin !== HOST) return;
    const { type, payload } = e.data || {};
    if (type === "ready") {
      clearTimeout(patience);
      box.classList.add("is-ready");
      return send("load_complete_ack");
    }
    if (type !== "playback_started" && type !== "playback_update") return;
    const song = payload?.playingURI;
    if (!song || payload.isPaused) return;
    send("pause");
    // the same click is reported several times
    if (song === last && Date.now() - at < 2500) return;
    last = song;
    at = Date.now();
    picked(song);
  }

  let tries = 0;
  let patience = null;
  const wait = () => {
    patience = setTimeout(() => {
      if (!frame.isConnected) return;
      if (++tries > 1) return failed();
      frame.src += "&again=1";
      wait();
    }, 9000);
  };
  wait();
  box.replaceChildren(frame);
  window.addEventListener("message", listen);
}
