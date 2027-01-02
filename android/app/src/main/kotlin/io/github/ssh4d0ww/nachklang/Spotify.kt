package io.github.ssh4d0ww.nachklang

import android.app.Activity
import com.spotify.android.appremote.api.ConnectionParams
import com.spotify.android.appremote.api.Connector
import com.spotify.android.appremote.api.ContentApi
import com.spotify.android.appremote.api.SpotifyAppRemote
import com.spotify.protocol.client.CallResult
import com.spotify.protocol.types.ImageUri
import com.spotify.protocol.types.PlayerState
import org.json.JSONArray
import org.json.JSONObject

/**
 * The connection to the Spotify app on this phone. Spotify tells us by itself
 * when something changes, so this needs no requests to Spotify's servers.
 */
class Spotify(private val activity: Activity, private val tell: (JSONObject) -> Unit) {
    private var clientId: String? = null
    private var remote: SpotifyAppRemote? = null
    private var connecting = false
    private var attempt = 0

    private val connected get() = remote?.isConnected == true

    fun connect(id: String, done: (Throwable?) -> Unit) {
        if (connected && id == clientId) return done(null)
        leave()
        clientId = id
        connecting = true
        val mine = ++attempt
        var answered = false
        val params = ConnectionParams.Builder(id).setRedirectUri(REDIRECT).showAuthView(true).build()
        SpotifyAppRemote.connect(activity, params, object : Connector.ConnectionListener {
            override fun onConnected(r: SpotifyAppRemote) {
                if (mine != attempt) return SpotifyAppRemote.disconnect(r)
                connecting = false
                answered = true
                remote = r
                listen(r)
                done(null)
            }

            // also called when an existing connection breaks
            override fun onFailure(e: Throwable) {
                if (mine != attempt) return
                connecting = false
                remote = null
                if (answered) tell(JSONObject().put("event", "lost").put("code", e.javaClass.simpleName))
                else {
                    answered = true
                    done(e)
                }
            }
        })
    }

    /** Back on the screen: connect again if we were connected before. */
    fun comeBack() {
        val id = clientId ?: return
        if (connected || connecting) return
        connect(id) { e ->
            if (e != null) tell(JSONObject().put("event", "lost").put("code", e.javaClass.simpleName))
            else tell(JSONObject().put("event", "back again"))
        }
    }

    /** Nobody looks any more. While Spotify asks for permission, keep waiting. */
    fun leave() {
        val r = remote ?: return
        remote = null
        attempt++
        SpotifyAppRemote.disconnect(r)
    }

    private fun listen(r: SpotifyAppRemote) {
        r.playerApi.subscribeToPlayerState().setEventCallback { s -> if (remote === r) tell(describe(s)) }
        r.playerApi.subscribeToPlayerContext().setEventCallback { c ->
            if (remote === r) tell(JSONObject().put("event", "context").put("uri", c.uri).put("title", c.title).put("type", c.type))
        }
    }

    private fun describe(s: PlayerState): JSONObject {
        val out = JSONObject().put("event", "state")
        val t = s.track ?: return out
        return out
            .put("playing", !s.isPaused)
            .put("position", s.playbackPosition)
            .put("shuffle", s.playbackOptions?.isShuffling ?: false)
            .put("repeat", s.playbackOptions?.repeatMode ?: 0)
            .put("track", JSONObject()
                .put("uri", t.uri)
                .put("name", t.name)
                .put("duration", t.duration)
                .put("image", raw(t.imageUri))
                .put("episode", t.isEpisode)
                .put("album", JSONObject().put("name", t.album?.name).put("uri", t.album?.uri))
                .put("artists", JSONArray((t.artists ?: listOfNotNull(t.artist)).map { JSONObject().put("name", it.name).put("uri", it.uri) })))
    }

    private fun raw(uri: ImageUri?) = uri?.raw ?: ""

    fun run(what: String, m: JSONObject, done: (Any?, Throwable?) -> Unit) {
        val r = remote ?: return done(null, IllegalStateException("Spotify is not connected."))
        val player = r.playerApi
        val uri = m.optString("uri")

        fun <T> CallResult<T>.answer(value: (T) -> Any? = { null }) {
            setResultCallback { done(value(it), null) }.setErrorCallback { done(null, it) }
        }
        when (what) {
            "pause" -> player.pause().answer()
            "resume" -> player.resume().answer()
            "next" -> player.skipNext().answer()
            "previous" -> player.skipPrevious().answer()
            "seek" -> player.seekTo(m.getLong("to")).answer()
            "shuffle" -> player.setShuffle(m.getBoolean("on")).answer()
            "repeat" -> player.setRepeat(m.getInt("mode")).answer()
            "play" -> player.play(uri).answer()
            "playAt" -> player.skipToIndex(uri, m.getInt("index")).answer()
            "queue" -> player.queue(uri).answer()
            "here" -> r.connectApi.connectSwitchToLocalDevice().answer()
            "state" -> player.playerState.answer { describe(it) }
            "isSaved" -> r.userApi.getLibraryState(uri).answer { it.isAdded }
            "save" -> r.userApi.addToLibrary(uri).answer()
            "unsave" -> r.userApi.removeFromLibrary(uri).answer()
            "canPlayOnDemand" -> r.userApi.capabilities.answer { it.canPlayOnDemand }
            // what Spotify recommends: [title, uri, playable, has children]
            "lists" -> r.contentApi.getRecommendedContentItems(ContentApi.ContentType.DEFAULT).answer { l ->
                JSONArray((l.items ?: emptyArray()).map { JSONArray(listOf(it.title ?: "", it.uri ?: "", it.playable, it.hasChildren)) })
            }
            else -> done(null, IllegalArgumentException("Unknown: $what"))
        }
    }

    companion object {
        const val REDIRECT = "nachklang://login"
    }
}
