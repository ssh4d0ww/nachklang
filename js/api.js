// Thin wrapper around the Spotify Web API (only the parts Nachklang needs).
// Playback commands (play, pause, skip ...) require Spotify Premium.
import { getAccessToken, AuthError } from "./auth.js";
import { cache } from "./cache.js";
import { askLimit } from "./desktop.js";
import * as gate from "./gate.js";

const BASE = "https://api.spotify.com/v1";

export class ApiError extends Error {
  constructor(status, message, reason, retryAfter) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
}

const busy = (seconds) => new ApiError(429, `Spotify is not answering Nachklang right now. Again from about ${gate.clock(Date.now() + seconds * 1000)}.`, "RATE_LIMIT", seconds);

async function request(method, path, { query, body } = {}, retried = false) {
  const group = gate.groupOf(method, path);
  const seconds = retried ? 0 : gate.wait(group);
  if (seconds) throw busy(seconds);
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  }
  const token = await getAccessToken(retried);
  let res;
  gate.count(group);
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "No connection to Spotify.");
  }

  if (res.status === 401 && !retried) return request(method, path, { query, body }, true);
  if (res.status === 401) throw new AuthError("Please reconnect to Spotify.");
  if (res.status === 429) {
    const told = Number(res.headers.get("Retry-After")) || null;
    const reason = (await res.json().catch(() => null))?.error?.reason;
    gate.closed(group, told, reason);
    // browsers may hide the time from us
    if (!told) askLimit(token, path).then((l) => l?.retry_after && gate.heard(group, l.retry_after, l.reason || reason)).catch(() => {});
    throw busy(gate.wait(group) || 5);
  }
  if (res.status < 500) gate.opened(group);
  if (res.status === 204 || res.status === 202) return null;

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const reason = data?.error?.reason;
    throw new ApiError(res.status, friendlyMessage(res.status, reason, data?.error?.message), reason);
  }
  return data;
}

function friendlyMessage(status, reason, fallback) {
  if (reason === "NO_ACTIVE_DEVICE" || status === 404) return "No active device. Pick one.";
  if (reason === "PREMIUM_REQUIRED") return "This requires Spotify Premium.";
  if (reason === "VOLUME_CONTROL_DISALLOW") return "This device does not allow remote volume control.";
  if (status === 403) return "That is not possible on this device right now.";
  return fallback || `Spotify error ${status}`;
}

// Answers that stay good for a while, in minutes
const MINUTE = 60e3;
const HOUR = 60;
const DAY = 24 * HOUR;
const asking = new Map(); // the same question at the same time is asked once

const keyOf = (path, query) => `${path}?${Object.entries(query || {}).filter(([, v]) => v !== undefined).map((e) => e.join("=")).join("&")}`;

async function keep(minutes, path, query) {
  const key = keyOf(path, query);
  const known = await cache.get(key);
  if (known && Date.now() - known.at < minutes * MINUTE) return known.data;
  if (!asking.has(key)) {
    asking.set(
      key,
      request("GET", path, { query })
        .then((data) => {
          if (data) cache.set(key, data);
          return data;
        })
        .finally(() => asking.delete(key))
    );
  }
  try {
    return await asking.get(key);
  } catch (e) {
    // better the old answer than none
    if (known && minutes >= 1 && (e.status === 429 || e.status === 0)) return known.data;
    throw e;
  }
}

const uriList = (uris) => (Array.isArray(uris) ? uris : [uris]).join(",");

// the library is different now
const changed = (job) =>
  job.then((r) => {
    for (const path of ["/me/library", "/me/tracks", "/me/albums"]) cache.drop(path);
    return r;
  });

export function createSpotifyApi() {
  cache.tidy();
  return {
    kind: "spotify",
    me: () => keep(DAY, "/me"),
    playbackState: () => request("GET", "/me/player", { query: { additional_types: "episode" } }),
    play: (deviceId, body) => request("PUT", "/me/player/play", { query: { device_id: deviceId }, body }),
    pause: (deviceId) => request("PUT", "/me/player/pause", { query: { device_id: deviceId } }),
    next: (deviceId) => request("POST", "/me/player/next", { query: { device_id: deviceId } }),
    previous: (deviceId) => request("POST", "/me/player/previous", { query: { device_id: deviceId } }),
    seek: (ms, deviceId) => request("PUT", "/me/player/seek", { query: { position_ms: Math.round(ms), device_id: deviceId } }),
    shuffle: (on, deviceId) => request("PUT", "/me/player/shuffle", { query: { state: on, device_id: deviceId } }),
    repeat: (mode, deviceId) => request("PUT", "/me/player/repeat", { query: { state: mode, device_id: deviceId } }),
    volume: (pct, deviceId) => request("PUT", "/me/player/volume", { query: { volume_percent: Math.round(pct), device_id: deviceId } }),
    devices: () => request("GET", "/me/player/devices"),
    transfer: (deviceId, play) => request("PUT", "/me/player", { body: { device_ids: [deviceId], play } }),
    queue: () => keep(0.05, "/me/player/queue"),
    recent: () => keep(0.5, "/me/player/recently-played", { limit: 50 }),
    top: (type, range, limit = 10) => keep(12 * HOUR, `/me/top/${type}`, { time_range: range, limit }),
    addToQueue: (uri, deviceId) => request("POST", "/me/player/queue", { query: { uri, device_id: deviceId } }),

    // Library
    myPlaylists: (offset = 0) => keep(20, "/me/playlists", { limit: 50, offset }),
    // since February 2026 the endpoint is /items (formerly /tracks) and only
    // returns contents for playlists you own
    playlistItems: (id, offset = 0, minutes = 15) => keep(minutes, `/playlists/${id}/items`, { limit: 50, offset, additional_types: "track,episode" }),
    savedTracks: (offset = 0) => keep(offset ? HOUR : 10, "/me/tracks", { limit: 50, offset }),
    savedAlbums: (offset = 0) => keep(HOUR, "/me/albums", { limit: 50, offset }),
    playlist: (id) => keep(HOUR, `/playlists/${id}`),
    show: (id) => keep(DAY, `/shows/${id}`),
    showEpisodes: (id, offset = 0) => keep(HOUR, `/shows/${id}/episodes`, { limit: 50, offset }),
    savedShows: () => keep(2 * HOUR, "/me/shows", { limit: 20 }),
    album: (id) => keep(7 * DAY, `/albums/${id}`),
    albumTracks: (id, offset = 0) => keep(7 * DAY, `/albums/${id}/tracks`, { limit: 50, offset }),
    artist: (id) => keep(7 * DAY, `/artists/${id}`),
    artistAlbums: (id) => keep(DAY, `/artists/${id}/albums`, { include_groups: "album,single", limit: 20 }),
    // since February 2026: at most 10 results per type
    search: (q) => keep(DAY, "/search", { q, type: "track,artist,album,playlist", limit: 10 }),

    findTracks: (q, limit) => keep(3 * DAY, "/search", { q, type: "track", limit }),
    findPlaylists: (q, limit) => keep(3 * DAY, "/search", { q, type: "playlist", limit }),
    track: (id) => keep(30 * DAY, `/tracks/${id}`),

    // since February 2026: library via Spotify URIs
    isSaved: (uris) => keep(10, "/me/library/contains", { uris: uriList(uris) }),
    save: (uris) => changed(request("PUT", "/me/library", { query: { uris: uriList(uris) } })),
    unsave: (uris) => changed(request("DELETE", "/me/library", { query: { uris: uriList(uris) } })),
  };
}
