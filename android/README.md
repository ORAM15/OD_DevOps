# Clashing DevTools 3D — Android app

Native Android half of the hybrid project (Kotlin, Android Studio). The 3D
village is the web game's production build, bundled into the APK and shown
in a WebView; the Dashboard / Learn / Missions / Profile screens around it
are fully native. This is the Mobile App Development mini-project build.

## What it is — and is not

- **Is:** a real native Android app. `MainActivity` hosts four Fragments
  with bottom navigation; Learn / Missions / Profile read and write a
  SQLite database; a foreground `ProductionService` ticks on a worker
  thread; notifications need the runtime `POST_NOTIFICATIONS` permission.
- **Is not:** a native re-implementation of the game. The village itself
  is the web build in a WebView, in **local demo mode only** — Google
  sign-in and cloud saves stay on the web. The native progress store and
  the WebView's localStorage save are **not synced**; say so in the demo.
- **Simulations stay simulations:** the pipeline / Docker / clan actions
  in the game are labelled simulations and touch no real infrastructure.

## Setup (Android Studio on your machine)

1. From the repo root, build the web bundle for the app:
   ```sh
   npm ci
   npm run build:android   # produces dist-android/ with relative paths
   ```
   The normal web build (`npm run build`) uses absolute asset paths and
   will **not** load from `file:///android_asset/`. Do not skip this step.
2. Open **this `android/` folder** in Android Studio (Ladybug or newer,
   JDK 17 bundled). Let it download Gradle 8.7 and sync.
3. Run on a device or emulator, API 26+ (minSdk 26, targetSdk 34).
4. On first launch, allow notifications when asked — that is the runtime
   permission flow (syllabus item 8). Then tap **Play local demo** in the
   village tab after the short "Connecting…" wait (the web game's Firebase
   check times out offline; that is expected).

The `copyWebGame` Gradle task copies `dist-android/` into
`app/src/main/assets/game/` on every build. If the folder is missing you
get a build warning and the village tab shows a missing-page message.

## Syllabus traceability

| Syllabus item | Where it lives | Examiner evidence |
|---|---|---|
| 1. Dev environment (Android, iOS) | This README + report | Android Studio project structure, `android/` Gradle setup |
| 2. Android Studio setup, basic components | `settings.gradle.kts`, `app/build.gradle.kts`, `AndroidManifest.xml` | Project opens and syncs in Android Studio |
| 3. XML files for interface design | `app/src/main/res/layout/*.xml`, `values/`, `menu/` | All layouts are XML; see below |
| 4. Layouts: relative, grid, linear, table | `item_chapter.xml` (RelativeLayout), `fragment_profile.xml` (GridLayout), `activity_main.xml` + `fragment_village.xml` + `fragment_learn.xml` (LinearLayout), `fragment_missions.xml` (TableLayout) | Open each file; each layout type is used for a real screen |
| 5. Fragment + Intent interactivity | `MainActivity.kt` (Fragments + bottom nav), `LearnFragment.kt` → `ChapterDetailActivity.kt` (explicit Intent + extras), `ChapterDetailActivity.kt` (ACTION_SEND share Intent) | Tap Learn → a chapter → Share; tap "Open in village" |
| 6. SQLite persistent storage | `data/GameProgressDbHelper.kt` (tables `player_progress`, `missions`, `chapters`) | Complete a chapter / start the service, force-stop the app, reopen — totals persist. `adb shell` + `sqlite3` can inspect the DB |
| 7. Service + threads | `service/ProductionService.kt` (foreground Service + worker Thread, 30 s ticks) | Profile tab → Start production service; notification updates; Logcat `CDT:Service` |
| 8. Permissions (hardware components) | `AndroidManifest.xml` + `MainActivity.kt` (runtime `POST_NOTIFICATIONS` request) | First launch asks for notification permission; Profile tab shows its status. Note: this app needs no camera/mic/location, so notifications is the honest working permission — do not claim a hardware permission that is not used |
| 9. Logcat / ADB / DDMS | All classes log with `CDT:*` tags (`CDT:Main`, `CDT:DB`, `CDT:Service`, `CDT:Village`, `CDT:Missions`, `CDT:Chapter`) | `adb logcat -s CDT:Main CDT:DB CDT:Service`; Android Studio Logcat + Device Manager |

## Demo script (10 minutes)

1. **Village tab** — the 3D village loads offline from bundled assets.
   Tap Play local demo. Point out the resource bar and a building.
2. **Learn tab** — open Git Fundamentals, tap *Mark chapter complete*,
   tap *Share progress* (ACTION_SEND chooser), tap *Open in village*.
3. **Missions tab** — the eight daily missions in a TableLayout, read
   from SQLite.
4. **Profile tab** — totals in a GridLayout; start the production
   service, watch the notification tick every 30 s, stop it.
5. **Logcat** — filter `CDT:` and show the service tick and DB writes.
6. Say the honest limits out loud: WebView local demo only, native and
   web saves are separate, pipeline lights are hidden offline.

## Known limits

- **Not compiled here.** This environment has no Java / Android SDK /
  adb, so the app is authored and structure-checked here but must be
  built and run in Android Studio on your machine. The first build is
  the real verification step; report any Gradle error back with the
  message text.
- No emulator/device testing was possible from here; touch targets and
  the 390 px layout need a look on a real phone.
- The Cloud chapter is a preview (same as the web game): a guided tour,
  not a deploy.
