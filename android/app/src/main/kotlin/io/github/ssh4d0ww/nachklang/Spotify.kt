package io.github.ssh4d0ww.nachklang

import android.app.Activity
import android.os.Handler
import android.os.Looper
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
    private var attempt: Attempt? = null // at most one at a time
    private val waiting = mutableListOf<(Throwable?) -> Unit>()
    private val clock = Handler(Looper.getMainLooper())

    /** Is our own window in front? Nobody is hurried while answering Spotify's questions. */
    var inFront = false

    private val connected get() = remote?.isConnected == true

    private class Attempt(val room: Room) {
        var seconds = 0
    }

    /** ask: Spotify may open a window and ask for permission. */
    fun connect(id: String, ask: Boolean, done: (Throwable?) -> Unit) {
        if (connected && id == clientId) return done(null)
        leave()
        // a new attempt replaces the old one and answers for it, too
        attempt?.room?.leave()
        waiting += done
        clientId = id
        val mine = Attempt(Room(activity))
        attempt = mine
        val params = ConnectionParams.Builder(id).setRedirectUri(REDIRECT).showAuthView(ask).build()
        SpotifyAppRemote.connect(mine.room, params, object : Connector.ConnectionListener {
            var own: SpotifyAppRemote? = null

            override fun onConnected(r: SpotifyAppRemote) {
                if (own != null) return // Spotify says this again when its user changes
                own = r
                if (attempt !== mine) return SpotifyAppRemote.disconnect(r)
                attempt = null
                remote = r
                listen(r)
                answer(null)
            }

            // also called when an existing connection breaks
            override fun onFailure(e: Throwable) {
                if (attempt === mine) {
                    attempt = null
                    answer(e)
                } else if (own != null && own === remote) {
                    remote = null
                    tell(JSONObject().put("event", "lost").put("code", e.javaClass.simpleName))
                }
            }
        })
        count(mine)
    }

    private fun count(mine: Attempt) {
        clock.postDelayed({
            if (attempt !== mine) return@postDelayed
            if (inFront) mine.seconds++
            if (mine.seconds < PATIENCE) return@postDelayed count(mine)
            attempt = null
            mine.room.leave()
            answer(NoAnswer())
        }, 1000)
    }

    private fun answer(e: Throwable?) {
        val all = waiting.toList()
        waiting.clear()
        all.forEach { it(e) }
    }

    /** Spotify answers best while it is open itself. */
    fun wake(id: String, done: (Throwable?) -> Unit) = clock.postDelayed({ connect(id, true, done) }, 2500)

    /** Back on the screen: connect again if we were connected before. */
    fun comeBack() {
        val id = clientId ?: return
        if (!again || connected || attempt != null) return
        again = false
        connect(id, false) { e ->
            if (e != null) tell(JSONObject().put("event", "lost").put("code", e.javaClass.simpleName))
        }
    }

    private var again = false

    /** Nobody looks any more. An attempt goes on, maybe Spotify is just asking. */
    fun leave() {
        val r = remote ?: return
        remote = null
        again = true
        SpotifyAppRemote.disconnect(r)
    }

    class NoAnswer : Exception("No answer within $PATIENCE seconds.")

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
        const val PATIENCE = 12
    }
}
