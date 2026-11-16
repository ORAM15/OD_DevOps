// Root Gradle build file. Plugin versions are declared here and referenced
// in app/build.gradle.kts via the version catalog-free `alias` form is not
// used: keep versions in one place in this file for easy review.
plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.20" apply false
}
