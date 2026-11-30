# Clashing DevTools 3D — Stage 2 hybrid plan (WebView + one native screen set)

Date: 2026-11-16. Decision by Oram (tapped option, 20:23 IST): **Hybrid —
WebView plus one native screen set**. This plan maps the syllabus
screenshot to that design. It is a plan, not a claim: no Android code
exists yet, and nothing here has been built or verified.

## 1. The design in one paragraph

The existing web game stays exactly as it is and stays runnable on its
own. A new Android Studio app (Kotlin, proposed package
`com.oram.clashingdevtools`, in `android/` in the same repo) hosts the
game in a WebView fragment and wraps it in one coherent set of native
Android screens: Dashboard, Learn (chapters), Missions, and Profile /
Settings. The native screens are where the syllabus evidence lives —
XML layouts, Fragments, Intents, SQLite, a Service, runtime
permissions — while the 3D village itself is the WebView. The APK is
self-contained for the demo: a Gradle task copies the web `dist/` build
into `app/src/main/assets/game/`, so the WebView loads
`file:///android_asset/game/index.html` offline, with JavaScript and
DOM storage on, in **local demo mode only** (Google sign-in popups are
unreliable inside a WebView, so cloud save is honestly out of scope
for the app; the web version keeps it).

## 2. What is WebView, what is native

| Part | Implementation | Why |
|---|---|---|
| 3D village, building placement, chapters' in-game play, economy, expeditions, Docker/pipeline sims | WebView fragment (`VillageFragment`, WebView + `WebChromeClient`/`WebViewClient`) | Reuses the whole verified web game; no rewrite of Three.js |
| App shell, bottom navigation, Dashboard | Native `MainActivity` + Fragments | Syllabus: Fragments, layouts |
| Chapter list + chapter detail | Native `LearnFragment` (RecyclerView) + `ChapterDetailActivity` opened by explicit Intent with extras | Syllabus: Fragment, Intent, layouts |
| Daily missions / orders table | Native `MissionsFragment` | Syllabus: TableLayout |
| Resource overview | Native Dashboard | Syllabus: GridLayout |
| Progress, missions, chapter completion | Native SQLite (`SQLiteOpenHelper`, no Room — the syllabus says SQLite) | Syllabus: persistent storage |
| Background production tick + mission reminder | Native `ProductionService` (Service + worker thread) with a foreground notification | Syllabus: Service + multithreading |
| Notification permission | Runtime `POST_NOTIFICATIONS` request with rationale | Syllabus: permissions |
| Report / demo / presentation | Native to the mini-project deliverable, not code | Syllabus: mini project |

## 3. Traceability — syllabus item → planned implementation → evidence

| # | Syllabus requirement (screenshot wording) | Planned implementation | Evidence to show the examiner |
|---|---|---|---|
| 1 | Android Development Environment: study design aspects of development environment like Android, iOS | `android/` project + a short section in the report comparing the Android Studio environment with the web (Vite) environment; iOS noted as out of scope (no iOS build) | Android Studio project open; report § on environments |
| 2 | Android Development Environment: set up Android Studio and study its basic components | Project created in Android Studio (Gradle, manifest, `MainActivity`, resource folders); components named in report | Project structure on screen; `settings.gradle`, `AndroidManifest.xml` |
| 3 | Android UI Design: study various XML files needed for interface design | One XML file per screen (see §4); no UI built in code | `res/layout/*.xml` files |
| 4 | Android UI Design: layouts — relative, grid, linear, table | RelativeLayout: home header / chapter card; GridLayout: resource grid; LinearLayout: activity + lists; TableLayout: missions/orders table | Each layout visible on its screen; XML shown |
| 5 | Apps Interactivity: Fragment and Intent class | `MainActivity` hosts 4 Fragments via bottom nav; chapter tap → explicit Intent to `ChapterDetailActivity` (extras: chapter id); share-progress → `ACTION_SEND` implicit Intent | Tap chapter → detail opens; Share → system share sheet |
| 6 | Persistent Data Storage: database connectivity using SQLite | `GameProgressDbHelper extends SQLiteOpenHelper`: tables `player_progress`, `missions`, `chapters`; native screens read/write it; WebView progress is the game's own localStorage, and the native DB is the syllabus evidence (do not claim the WebView uses SQLite) | `adb` dump / in-app Profile screen showing stored rows; DB file inspected |
| 7 | Android Services and Threads: multithreading using Android Service class | `ProductionService extends Service`, worker `Thread`/`Handler` ticking production every N seconds, foreground notification; started/stopped from Settings | Service running in Settings; Logcat `CDT:ProductionService`; `adb shell dumpsys activity services` |
| 8 | Android Security and Debugging: permission — request permission to access different hardware components | Runtime `POST_NOTIFICATIONS` permission with rationale dialog (Android 13+); request flow demonstrated on first run of the Service. **Flag:** the syllabus wording mentions hardware components; notifications is the honest, working permission for this app. If the rubric demands a hardware permission (e.g. camera), that is a separate scope decision — say so before building it. | Permission dialog on screen; Settings → app permissions |
| 9 | Android Security and Debugging: debugging/testing using Logcat, Android Debug Bridge, DDMS | `Log` calls with tag `CDT:*` in every native screen/service; a debugging appendix in the report with the exact `adb logcat`, `adb shell`, `adb install` commands used and a Device Monitor / Profiler (DDMS successor) screenshot | Live Logcat filter `CDT`; report appendix |
| M1 | Mini Project: group of 2–3, project assigned from course contents | Confirm group with Oram (names, who does what: web game / Android app / report+demo) | Report title page |
| M2 | Mini Project: report 8–10 pages (approx.) | Report outline in §5; target 9 pages | PDF in repo `docs/mini-project/` |
| M3 | Mini Project: demonstrate + give a presentation | Demo script + slides outline in §5; demo runs on a real Android device / emulator, local demo mode, offline | Demo video / live demo |

## 4. Proposed Android file structure (to be created, not yet created)

```
android/
  settings.gradle / build.gradle (app: Kotlin, minSdk 26*, targetSdk 34*)
  app/src/main/AndroidManifest.xml
    (MainActivity, ChapterDetailActivity, ProductionService, POST_NOTIFICATIONS)
  app/src/main/java/com/oram/clashingdevtools/
    MainActivity.kt, VillageFragment.kt (WebView),
    LearnFragment.kt, ChapterDetailActivity.kt,
    MissionsFragment.kt, ProfileFragment.kt,
    data/GameProgressDbHelper.kt, service/ProductionService.kt
  app/src/main/res/layout/
    activity_main.xml        (LinearLayout + FragmentContainer + BottomNavigationView)
    fragment_village.xml     (WebView, full-bleed)
    fragment_learn.xml       (LinearLayout + RecyclerView)
    item_chapter.xml         (RelativeLayout card)
    activity_chapter_detail.xml (LinearLayout)
    fragment_missions.xml    (TableLayout for missions/orders)
    fragment_profile.xml     (GridLayout resource overview + LinearLayout settings)
  app/src/main/assets/game/  (copied from web dist/ by a Gradle task — generated, not hand-written)
```

\* minSdk 26 / targetSdk 34 are proposals. Confirm against the syllabus
/ lab machines before scaffolding; if the lab uses a different target,
change these two numbers and nothing else in the design.

## 5. Mini-project deliverables (outline)

- **Report (target 9 pages):** 1 title/abstract, 2 environment + tools,
  3 system design (WebView vs native split, diagram), 4 layouts/XML,
  5 Fragment/Intent navigation, 6 SQLite schema + sample rows,
  7 Service + threading + permissions, 8 testing/debugging (Logcat/ADB,
  test table), 9 limitations + future work. Screenshots: Dashboard,
  Learn, Missions table, permission dialog, Logcat.
- **Demo script (10 min):** open app → Dashboard (native) → Village
  (WebView, place Git Base) → Learn → chapter detail (Intent) →
  Missions table → share progress (Intent) → Settings → start Service,
  grant notification permission → show Logcat + SQLite rows.
- **Presentation:** same arc, one slide per syllabus item with its
  evidence (file + screen).

## 6. What this VM can and cannot verify

- This VM has **no Java, no Android SDK, no adb** (checked 2026-11-16).
  I can author the Android project files here, but I cannot compile
  it, run the emulator, or produce an APK here. The build/verify
  environment is Android Studio on Oram's machine (or a lab machine).
  Do not claim a build passes until it has run there.
- The web visual walkthrough is still blocked (cloud browser cannot
  reach `localhost:3000`; see Stage 1 report). It needs either a
  temporary public tunnel (Oram's OK needed) or a run on his device.
- The web game itself is verified: lint pass, 44 tests pass, build
  pass, dev server + pipeline simulation live.

## 7. Open questions for Oram (Stage 2)

1. Full syllabus / rubric — anything beyond the screenshot (marks per
   item? a required minSdk, language Java vs Kotlin, or a hardware
   permission the examiner expects)?
2. Group: who are the other 1–2 members, and who owns what?
3. Demo / submission deadline and date?
4. Tunnel: may I expose the dev server temporarily for the web visual
   check, or wait for a run on your device?
5. Confirm the native screen set above (Dashboard / Learn / Missions /
   Profile) — or swap one screen (e.g. Clan instead of Profile)?
