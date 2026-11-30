# Clashing DevTools 3D — Setup & Submission Instructions (DRAFT, prepared 2026-11-16)

Status: draft. PR #3, #4, #5 merged 2026-11-16 and live (bundle
index-Pc_E7z3o.js); PR #1 rebased, still open. Placeholders marked TODO.
This file is the source for the repo README's setup section and the
report's appendix.

## 1. What this project is

Clashing DevTools 3D is a Clash-of-Clans-inspired browser game that teaches
DevOps by playing: build a 3D village, learn Git / CI-CD / Docker through
lesson → practical challenge → quiz chapters, run a farm/order economy, and
complete daily missions. It is also the Mobile App Development mini project:
the same game runs inside a native Android app (WebView + native screens).

- Web repo: https://github.com/ORAM15/Clashing-DevTools-3D
- Live web game: https://clashing-dev-tools-3d.vercel.app/
- Stack: React 19 + TypeScript + Three.js / React Three Fiber + Zustand +
  Express (simulation API) + Firebase (optional cloud save).
- Android: Kotlin, Android Studio, minSdk 26 / targetSdk 34, in `android/`.

## 2. Run the web game (examiner / reviewer)

```bash
git clone https://github.com/ORAM15/Clashing-DevTools-3D
cd Clashing-DevTools-3D
npm ci
npm run dev        # → http://localhost:3000
```

On the landing page choose **Play local demo** — no sign-in, no account, no
network services. (Google sign-in needs a Firebase project configured; the
public demo intentionally works without it. The pipeline API is a labelled
deterministic simulation, not real Jenkins/Docker.)

Checks that must pass before a demo:

```bash
npm run lint       # tsc --noEmit
npm test           # 48 tests
npm run build      # Vite production build + server build
```

Verified 2026-11-16: all three pass on main (after PR #5). The production
site serves the same build (verify by the JS bundle hash in page source:
`index-Pc_E7z3o.js` after the #3/#4/#5 merges).

## 3. Run the Android app (examiner / reviewer)

Prerequisites: Android Studio (Hedgehog or newer), JDK 17, an emulator
(API 34, e.g. Pixel 7) or a physical Android phone.

1. Open Android Studio → Open → select the repo's `android/` folder.
   (First import downloads Gradle 8.7 + AGP 8.5.2 + Kotlin 2.0.20.)
2. Build the web game into the app's assets first (from the repo root):
   `npm run build:android` — this produces `dist-android/` with relative
   `./assets/...` paths, which the Gradle `copyWebGame` task copies into
   `app/src/main/assets/game/` on every build.
3. In Android Studio: Run → Run 'app' (or `./gradlew installDebug`).
4. The app opens on Dashboard → tap Village: the game loads from local
   assets, offline, in local-demo mode. Learn / Missions / Profile are
   native screens (Fragments + SQLite + Service — see §5).

First-build note: the VM used to author this code has no Android SDK, so
the first Android Studio build on a real machine is the real verification.
TODO: paste the first build result / screenshot here once Oram runs it.

## 4. Demo script (10 minutes)

1. (1 min) Landing page → Play local demo. Point out the top resource bar.
2. (2 min) Talk to Patch (Village Mentor) → Start the first sprint →
   place the Git Base. The village is the game: menus are a slim dock and
   docked panels, never full-screen.
3. (2 min) Open the Git Fundamentals lesson; show Lesson → Practical →
   Quiz gating and the DevOps Roadmap panel.
4. (2 min) Claim a daily mission; toggle Builder AI and watch an upgrade.
5. (2 min) Android app: show Dashboard / Learn / Missions / Profile as
   native screens, open the game in the WebView, show the SQLite-backed
   mission table and the ProductionService notification.
6. (1 min) Close: syllabus mapping (report §5) + what is simulated vs real.

## 5. Syllabus traceability (summary)

Full table: `clashing-devtools-stage2-hybrid-plan.md` + `android/README.md`.

| Syllabus item | Where it is proven |
|---|---|
| 1–2. Android env / Android Studio | `android/` Gradle project, setup in §3 |
| 3–4. XML layouts (relative, grid, linear, table) | `activity_chapter_detail.xml` (Relative), `fragment_profile.xml` (Grid), `activity_main.xml` (Linear), `fragment_missions.xml` (Table) |
| 5. Fragment + Intent | `MainActivity` bottom-nav Fragments; explicit Intent to `ChapterDetailActivity`; `ACTION_SEND` share Intent |
| 6. SQLite | `GameProgressDbHelper` (`player_progress`, `missions`, `chapters`) |
| 7. Service + threads | `ProductionService` foreground service + worker thread, 30 s ticks |
| 8. Permissions | Runtime `POST_NOTIFICATIONS` request (notifications — NOT a hardware permission; see note) |
| 9. Logcat / ADB / DDMS | `CDT:*` Logcat tags; debugging appendix in `android/README.md` |

Note on item 8: the syllabus mentions hardware-component permissions. The
app's honest working permission is notifications. If the examiner's rubric
expects a hardware permission (e.g. camera), that must be added before
submission — TODO: Oram to confirm.

## 6. Submission checklist

- [x] PR #3 (double X), PR #4 (scenery), PR #5 (Settings panel) merged
- [ ] PR #1 (Android app) merged — needs Oram's Android Studio first build
- [ ] `npm run lint`, `npm test` (48), `npm run build` green on main
- [ ] Live site verified on desktop (2026-11-16 walkthrough running) + Oram's phone (portrait + landscape)
- [ ] Android Studio first build succeeds; APK runs on emulator/phone
- [ ] Report (8–10 pages) final: group members, deadline, screenshots
- [ ] Demo rehearsed once against §4

## 7. Known honest limits (say these out loud in the demo)

- Native and WebView saves are NOT synced; cloud save is web-only.
- "Cloud / deployment" chapter is a preview, not playable.
- Pipeline, Docker and clan actions are labelled simulations, not real
  infrastructure. The clan is a local NPC demo, not multiplayer.
- First launch shows the web game's entry screen after a ~7 s Firebase
  timeout offline, then "Play local demo".
