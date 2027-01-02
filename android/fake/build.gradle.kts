// A stand-in for the Spotify app, only for the check in the emulator. It opens a
// window when somebody connects and then never answers, the worst case we know.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "fake"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.spotify.music"
        minSdk = 30
        targetSdk = 35
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
