plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The screens are the same files as on the website, see the folder above this one.
val web = layout.buildDirectory.dir("web")
val copyWeb = tasks.register<Sync>("copyWeb") {
    from(rootDir.parentFile) { include("index.html", "css/**", "js/**", "fonts/**", "icons/**") }
    into(web)
}

android {
    namespace = "io.github.ssh4d0ww.nachklang"
    compileSdk = 35

    defaultConfig {
        // a real version will get its own name and its own, secret key
        applicationId = "io.github.ssh4d0ww.nachklang.test"
        minSdk = 30
        targetSdk = 34
        versionCode = 2
        versionName = "0.2.0-test"
    }

    // Only for test builds. This key is public, so that Spotify always sees the
    // same fingerprint, no matter who or what has built the app.
    signingConfigs {
        create("test") {
            storeFile = file("test.keystore")
            storePassword = "nachklang-test"
            keyAlias = "test"
            keyPassword = "nachklang-test"
        }
    }

    buildTypes {
        // the check in the emulator looks inside the debug build
        debug { signingConfig = signingConfigs.getByName("test") }
        release { signingConfig = signingConfigs.getByName("test") }
    }

    buildFeatures { buildConfig = true }
    sourceSets["main"].assets.srcDir(web)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    // Spotify's own library to control the installed Spotify app (Apache License 2.0)
    implementation(files("libs/spotify-app-remote-release-0.8.0.aar"))
    // and its login library, for the question "Do you allow this app?"
    implementation("com.spotify.android:auth:5.0.0")
    implementation("com.google.code.gson:gson:2.11.0")
}
