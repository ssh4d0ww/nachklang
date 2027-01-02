# Nachklang for Android (first test)

A small native shell around the same web app. The music plays in the Spotify app
on the phone; Nachklang controls it with Spotify's own [App Remote
library](https://github.com/spotify/android-sdk) (in `app/libs`, Apache License 2.0)
and asks for permission with its [login library](https://github.com/spotify/android-auth).
That needs no requests to Spotify's servers. The library, search and the queue come
from the Web API once you tap "Connect your library".

Your app in the [Spotify dashboard](https://developer.spotify.com/dashboard)
needs three entries (Settings, Edit). Nachklang shows them on its first page:

| | |
| --- | --- |
| Redirect URI | `nachklang://login` |
| Android package name | `io.github.ssh4d0ww.nachklang.test` |
| SHA-1 fingerprint | `C3:17:85:9E:A7:DE:C7:A7:F3:F3:94:A5:4A:54:44:61:D8:29:60:E7` |

`app/test.keystore` is public on purpose: it only signs test builds, so that
their fingerprint never changes. A release needs its own secret key and another
package name.

Build: `gradle assembleRelease` in this folder (JDK 17, Gradle 8.11, Android SDK 35),
or download the artifact of the "Android app" workflow. `check.mjs` tests the app
in an emulator.
