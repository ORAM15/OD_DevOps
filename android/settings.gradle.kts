// Top-level build file for the Clashing DevTools 3D Android app.
//
// This is the native Android half of the hybrid project: a Kotlin app that
// hosts the web game's production build in a WebView and wraps it in native
// screens (Dashboard / Learn / Missions / Profile). See android/README.md.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "ClashingDevTools3D"
include(":app")
