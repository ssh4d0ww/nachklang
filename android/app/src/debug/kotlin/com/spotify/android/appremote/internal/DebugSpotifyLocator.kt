package com.spotify.android.appremote.internal

import android.content.Context

/**
 * Only in the debug build: Spotify's library looks for a class with this name
 * before it checks the signature of the real app. So the check in the emulator
 * can use a stand-in (see android/fake).
 */
@Suppress("unused")
class DebugSpotifyLocator : PackageProvider {
    override fun getPackageName(context: Context): String? =
        runCatching { context.packageManager.getPackageInfo("com.spotify.music", 0).packageName }.getOrNull()
}
