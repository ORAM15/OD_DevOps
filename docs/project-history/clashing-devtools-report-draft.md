# Mini Project Report — DRAFT (Clashing DevTools 3D)

Target: 8–10 pages. Prepared 2026-11-16; updated after the bundle
landed (PR #3/#4/#5 merged and live). Still needs Oram's TODO items
(group members, deadline, Android build result, phone check).
Stable sections are written; placeholders are marked TODO.

---

## Page 1 — Title page

- Title: **Clashing DevTools 3D: Learning DevOps by Building a Village**
- Course: Mobile App Development (Mini Project)
- Team: TODO — Oram + group members (2–3 total), roles
  (web game / Android app / report + demo)
- Institution: Guru Nanak Dev Engineering College, Ludhiana (IKGPTU)
- Date / submission deadline: TODO
- Live demo: https://clashing-dev-tools-3d.vercel.app/
- Repo: https://github.com/ORAM15/Clashing-DevTools-3D

## Page 2 — Introduction & objectives

Clashing DevTools 3D is a Clash-of-Clans-inspired browser game that teaches
DevOps tools by playing. The player builds a 3D village, completes Git,
CI/CD and Docker chapters (lesson → practical challenge → quiz), runs a
farm/order economy, and finishes daily missions. The same game is delivered
as a native Android app (hybrid: WebView + native screens), which is the
Mobile App Development deliverable for this project.

Objectives:
1. Make the core game loop (build → learn → earn → upgrade) work reliably.
2. Make the village the dominant screen on desktop and phones — menus must
   never cover the gameplay.
3. Deliver the game inside a native Android app that demonstrates the
   course's required components (layouts, Fragments, Intents, SQLite,
   Service, permissions, Logcat).
4. Verify everything with automated checks and a live walkthrough, and
   document honest limits (what is simulated, what is not synced).

## Page 3 — System architecture

- Web: React 19 + TypeScript + Three.js / React Three Fiber (17×17 3D
  village, procedural low-poly buildings, no external 3D assets) + Zustand
  (single store, `src/game/state/slice.ts`) + Express (deterministic
  pipeline simulation API) + Firebase (optional cloud save; local demo
  needs no account).
- Persistence: save schema v9; localStorage `clashing-devtools-village-v1`
  in demo mode, Firestore `slice1_players/{uid}` when signed in.
  Offline production capped at 4 h; timers stored as finish timestamps.
- Android (hybrid): Kotlin app in `android/` (minSdk 26, targetSdk 34).
  A Gradle task copies the web build into `app/src/main/assets/game/`;
  a WebView Fragment loads `file:///android_asset/game/index.html`
  offline. Native screens (Dashboard / Learn / Missions / Profile) wrap
  it. Native and WebView saves are NOT synced; cloud save is web-only.
- Diagram TODO: simple block diagram (Web UI → Zustand store → save;
  Android app → WebView + SQLite + Service).

## Page 4 — Features: the game

- Village & economy: Town Hall/HQ, Git Base, Pipeline Workshop, Docker
  Yard, gold/elixir resources, crop farm and orders.
- Learning chapters: Git Fundamentals, CI/CD Pipelines, Docker &
  Containers (each lesson → practical task → 3-question quiz), plus a
  locked Cloud/deployment preview chapter.
- Progression: 8 UTC daily missions, Builder AI (2 builders), mentor
  "Patch" guiding the first sprint (place the Git Base → open the lesson
  → claim the reward).
- Simulations (labelled in the UI, never presented as real infrastructure):
  repo forks, Jenkins-style pipelines, Docker image/container lifecycle,
  scout expeditions, infiltration drills; local NPC demo clan "ID Hunters".

## Page 5 — Features: gameplay-first layout (the redesign)

Problem (found by Oram on his phone): the roadmap, missions and mentor
card sat permanently on screen and every menu opened full-screen, so the
village was a thin strip on mobile.

Redesign (PR #2, merged 2026-11-16, verified live):
- Bottom 3-column grid → slim centred action dock (Build / Learn / Farm /
  Clan); Learn shows the current chapter with an in-progress dot.
- Roadmap, missions, inspection → docked side panels opened from a right
  icon rail (missions button carries an unclaimed-rewards badge): beside
  the village on desktop, bottom sheets (62dvh) on phones, right-docked
  in landscape.
- All dialogs → bottom sheets on phones; Patch's dialogue 44dvh; mentor
  launcher collapses to a pill; dismissible rotate tip on portrait phones.
- Walkthrough fixes in the same PR: dragging to orbit no longer deselects
  a building (only a real tap does); building name labels appear on hover;
  the catalogue's gate message ("Start the first sprint…") now sits at the
  top of the dialog instead of under the fold.
- Follow-ups, all merged 2026-11-16 and live: PR #3 (single close button
  on the inspection panel), PR #4 (scenery props moved onto the island —
  they had stood on water), PR #5 (Settings panel: save status, export /
  import, reset, plus a one-time rail hint "Roadmap & missions live
  here"). Desktop verification of all three ran the same evening.
- Screenshots TODO: desktop village + phone portrait/landscape (after merge).

## Page 6 — Features: the Android app

- Four native screens: Dashboard, Learn (chapter list → detail via
  explicit Intent, with share Intent), Missions (TableLayout from SQLite),
  Profile (GridLayout totals, service controls, permission status).
- Layouts: LinearLayout (activity/lists), RelativeLayout (home header,
  chapter card), GridLayout (resource overview), TableLayout (missions).
- SQLite via `SQLiteOpenHelper` (no Room): `player_progress`, `missions`,
  `chapters`, seeded with the game's starting totals.
- `ProductionService`: foreground service + worker thread, 30 s ticks into
  SQLite + notification; runtime `POST_NOTIFICATIONS` permission.
- Debugging: `CDT:*` Logcat tags; ADB/DDMS appendix in `android/README.md`.
- Screenshot TODO: emulator/phone screenshots of the four native screens
  + WebView village (after Oram's first Android Studio build).

## Page 7 — Testing & verification

- Automated: `npm run lint` (tsc), `npm test` (48 tests), `npm run build`
  — all green on main (verified 2026-11-16 after PR #5). Android: first Android
  Studio build is the real verification — TODO: result.
- Live walkthroughs (desktop, production URL):
  - 2026-11-16 (old layout): core loop verified end-to-end (sprint →
    place Git Base → lesson unlocks → mission claim +80 BP/+15 XP;
    Builder AI upgrades work); found the orbit-deselect, hidden-label
    and buried-feedback bugs, all fixed in PR #2.
  - 2026-11-16 (new layout, after PR #2 merge): all 5 checks passed —
    dock, rail + panels, inspection surviving orbit, hover labels,
    catalogue feedback at the top; one cosmetic bug (double X) → PR #3.
  - 2026-11-16 (after PR #3/#4/#5 merges): all 7 checks passed on the
    live site — rail hint appears and dismisses, settings panel shows
    "● Local save" + "Saved 10:11:24 PM" with Export/Import/Reset, a
    4 KB save file downloads on export, exactly one X on the inspection
    panel, zero scenery props on water, dock/roadmap/missions all work,
    no console errors, and reset (two taps) restores 500 BP / 0 XP.
    One quirk found: a slow second tap on Reset missed the 5 s confirm
    window while the confirm note stayed visible — fixed in PR #6
    (10 s window, stale note cleared on lapse), merged and live the
    same evening (bundle index-DLQNUSVy.js).
- Mobile: desktop verification cannot substitute for it — TODO: Oram's
  phone check (portrait + landscape) result.
- Known limits (stated honestly): no hardware permission (notifications
  only); clan is a local demo; pipeline/Docker actions are simulations;
  native and WebView saves are not synced.

## Page 8 — Syllabus mapping

Full traceability table: see `android/README.md` and the Stage 2 plan.
One row per syllabus item (1–9 + mini project) → implementation file →
examiner evidence. (Keep the table itself in the report; one page.)

## Page 9 — Conclusion & future work

What was delivered, what the redesign changed and why, what remains:
Settings panel, hardware-permission decision (if the rubric requires
one), multiplayer clan, cloud chapter playable, save sync between
native and WebView. References: repo, live URL, Android docs, course
syllabus (screenshot, 2026-11-16).

---

## TODOs before submission (Oram)

- [ ] Group members + roles; submission deadline
- [ ] Merge PR #1 (after rebase) — needs Android Studio first build
- [ ] Android Studio first-build result + screenshots
- [ ] Phone check result (portrait + landscape) + screenshots
- [ ] Hardware permission: confirm notifications suffices, or add one
