package io.github.ssh4d0ww.nachklang

import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.ServiceConnection
import android.os.Build

/**
 * What Spotify's library gets to see of this app, one for every attempt to connect.
 *
 * Since Android 14 the Spotify app may only open its question "Do you allow this
 * app?" if we say so when we connect to it. Its library (0.8.0) is older than that
 * and then waits for the answer up to 30 hours. So this adds the permission and
 * can end an attempt that the library itself never gives up.
 */
class Room(activity: Context) : ContextWrapper(activity.applicationContext) {
    private val open = mutableSetOf<ServiceConnection>()

    override fun getApplicationContext(): Context = this

    override fun bindService(service: Intent, to: ServiceConnection, flags: Int): Boolean {
        val more = if (Build.VERSION.SDK_INT >= 34) flags or BIND_ALLOW_ACTIVITY_STARTS else flags
        open += to
        return super.bindService(service, to, more)
    }

    override fun unbindService(from: ServiceConnection) {
        if (open.remove(from)) super.unbindService(from)
    }

    fun leave() = open.toList().forEach {
        try {
            unbindService(it)
        } catch (_: IllegalArgumentException) {
            // it was never there
        }
    }
}
