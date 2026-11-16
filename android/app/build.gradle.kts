plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.oram.clashingdevtools"
    compileSdk = 34

    defaultConfig {
        // Package and version for the student mini-project build.
        applicationId = "com.oram.clashingdevtools"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        // The app deliberately uses findViewById (no View Binding) so the
        // code stays readable for the course examiners.
        viewBinding = false
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.fragment:fragment-ktx:1.8.2")
    implementation("androidx.recyclerview:recyclerview:1.3.2")
}

// ---------------------------------------------------------------------------
// Bundle the web game into the app.
//
// The 3D village is the web build (Vite) copied into the APK's assets, so
// the game works offline in the WebView. Build it first from the repo root:
//
//     npm run build:android
//
// That produces dist-android/ with relative asset paths (base './'), which
// is what a file:// WebView needs. The normal web build (npm run build)
// uses absolute paths and will NOT load from assets.
// ---------------------------------------------------------------------------
val webGameDir = file("${rootDir}/../dist-android")
val copyWebGame = tasks.register<Copy>("copyWebGame") {
    onlyIf { webGameDir.exists() }
    from(webGameDir)
    into("src/main/assets/game")
    doFirst {
        if (!webGameDir.exists()) {
            logger.warn(
                "Web game build not found at ${webGameDir.path}. " +
                    "Run 'npm run build:android' from the repo root first; " +
                    "the village tab will show a missing-page message until then."
            )
        }
    }
}
tasks.named("preBuild") {
    dependsOn(copyWebGame)
}
