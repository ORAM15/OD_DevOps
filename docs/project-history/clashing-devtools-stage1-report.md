# Clashing DevTools 3D — Stage 1 report (Understand and report)

Date: 2026-11-16. Repo: ORAM15/Clashing-DevTools-3D, main @ 21a3550
("Fix game modal layering and dismissal", 2026-11-02). Last push 2026-11-02.
No repo files were changed in this stage. Dev server was run locally only.

## 1. What it is

A browser game prototype, Clash-of-Clans-inspired, with a DevOps learning
theme. You build a 3D village of DevOps infrastructure (Town Hall / HQ,
Git Base, Pipeline Workshop, Docker Yard, gold/elixir economy, crop farm),
complete Git / CI-CD / Docker learning chapters (lesson → practical
challenge → 3-question quiz), and run deterministic, labelled simulations:
repository forks, Jenkins-style pipeline runs, Docker image/container
lifecycle, Scout expeditions and "infiltration drills" against fixed
fictional targets. A mentor ("Patch") guides the next step. There is a
daily-mission loop (8 UTC missions), a 2-builder workforce with a
deterministic Builder AI, and a local-only NPC clan demo ("ID Hunters").

It is explicitly a prototype, not production-ready (README + FEATURES.md).

## 2. Architecture (verified by reading code, not by assertion)

- Entry: `index.html` → `src/main.tsx` → `src/game/GameApp.tsx`
  (StrictMode). `src/App.tsx` is **orphaned legacy code** — nothing imports
  it. It still uses the old `users/{uid}` + `users/{uid}/buildings`
  Firestore schema, mock clan members with random names/trophies, and the
  old `IsometricGrid`. The active game does not use it.
- 3D scene: `src/game/scene/GameCanvas.tsx` — React Three Fiber + Three.js.
  17×17 grid, tile size 4, HQ centred at (8,8). Buildings are procedural
  low-poly meshes (no GLB assets in repo); crop growth, fork progress,
  pipeline stage lights, Docker activity, building levels and a 5-second
  Scout-deployment animation are driven from saved state. OrbitControls:
  drag to orbit, scroll to zoom, min/max distance and polar limits.
- UI: `src/game/ui/GameUI.tsx` (611 lines) — top resource bar
  (BuildPower / Gold / Elixir / Data / Containers + HQ level + XP),
  left rail, right DevOps-roadmap / building-inspector rail, bottom dock
  (Mentor + Build & learn + mission card), and 8 overlays: Learning,
  Building catalogue, Expedition, Economy (farm/workshop/orders),
  Orchestration (pipeline), Repository Network, Docker Yard, Clan demo.
  Styling is Tailwind v4 (`src/index.css`) + `src/game/ui/experience.css`
  (368 lines of modal/responsive rules). Responsive breakpoints exist at
  900 / 700 / 560 / 420 px, but the mission card is `display:none` below
  700 px and the guide card is hidden 701–900 px — mobile hides core
  progression UI instead of reflowing it.
- State: `src/game/state/slice.ts` (2,312 lines) — one Zustand store,
  the save boundary. Pure logic split into `activities.ts`,
  `pipelineSimulation.ts`, `repositoryFork.ts`, `dockerLifecycle.ts`,
  `devopsResources.ts`, `clanDemo.ts`, `progression.ts` (implied by tests).
  Content (buildings, chapters, crops, recipes, orders, missions) lives
  in `src/game/content/definitions.ts` (346 lines).
- Persistence: save schema v9. Cloud: Firestore doc
  `slice1_players/{uid}`, owner-only rules (`firestore.rules`, 165 lines),
  list/delete denied, resource bounds validated. Local demo:
  `localStorage` key `clashing-devtools-village-v1`. Migrations: schema ≤5
  (12×12) → 17×17 with a +2 offset, HQ centred; v7 adds Data/Containers,
  v8 clan demo, v9 daily missions + infiltration trophies. Timers are
  saved as finish timestamps, so refresh does not restart them.
  Offline production is capped at 4 hours.
- Backend/API: `server.ts` (Express). Serves Vite middleware in dev,
  `dist/` in prod, port 3000. `GET /healthz`. `POST /api/pipeline/runs`
  and `GET /api/pipeline/status` are an **in-memory, deterministic
  simulation** (max 25 runs, lost on restart) — no Jenkins, Docker,
  GitHub or deployment environment is contacted. Verified live:
  `/healthz` → 200 `{"status":"ok"}`, pipeline run → 202, simulation true.
- Auth: Firebase Auth (Google sign-in) + Firestore. `GameApp` falls back
  to local demo on a 12 s cloud-init timeout or a 7 s auth silence, with
  a notice. `firebase-applet-config.json` holds a Firebase web client
  config (project `gen-lang-client-0263300464`); the API key there is a
  public client identifier, not a secret — but no production Firebase
  project has been selected/deployed for this repo.
- Build/deploy: Vite 6 + React 19 + TypeScript 5.8, `npm run dev`
  (`tsx server.ts`), `npm run build` (Vite + `tsc -p tsconfig.server.json`),
  `npm run lint` is just `tsc --noEmit` (no ESLint). Dockerfile
  (multi-stage, node:22-alpine, runs lint+tests+build, non-root user,
  `/healthz` healthcheck) + `docker-compose.yml` (port 3000) + `Jenkinsfile`
  (npm ci, audit, typecheck, tests, build, Firestore emulator tests when
  Java is available, Docker build when available; does not deploy).
  No Jenkins run, Docker build, or production deploy has been verified
  (see §5).
- Frozen foundation: `Foundation-DevOps-COT/` (12 docs, ~408 KB) is the
  v1.0 baseline and must not be edited; new scope lives in
  `docs/change-requests/CR-2026-11-02-game-expansion.md`.
- Git history: 13 commits, 2026-09-22 → 2026-11-02. All the game systems
  landed in a burst on 2026-11-02 (10 commits). No open issues or PRs
  (0 open issues, repo created 2026-10-10). No branches besides main.

## 3. How to run (verified 2026-11-16)

```sh
git clone https://github.com/ORAM15/Clashing-DevTools-3D.git
cd Clashing-DevTools-3D
npm ci            # 328 packages, Node 22 (verified v24.22.1 / npm 10.9.4)
npm run dev       # http://localhost:3000
```

Choose **Play local demo** — no sign-in, save stays on the device.
Google sign-in needs the Firebase project configured
(`firebase-applet-config.json`, Google provider enabled,
`firestore.rules` deployed). Checks: `npm run lint`, `npm test`,
`npm run build`, `docker compose up --build`.

## 4. Checks run this stage (evidence, not claims)

| Check | Result |
|---|---|
| `npm ci` | PASS, 328 packages |
| `npm run lint` (`tsc --noEmit`) | PASS |
| `npm test` | PASS — 44 tests, 0 failed (activities, progression, pipeline, forks, Docker, resources, clan demo, infiltration, coordinates, migrations) |
| `npm run build` | PASS — main chunk 2,030.14 kB (541.40 kB gzip), above Vite's 500 kB advisory threshold; CSS 198.83 kB |
| Dev server `/healthz`, `/`, pipeline API | PASS (200 / 202, `simulation: true`) |
| Firestore emulator suite | NOT RUN this stage (recorded PASS in VALIDATION_RECORD.md, 2 tests) |
| Browser walkthrough (desktop + mobile) | **BLOCKED — not verified.** Cloud browser cannot reach `localhost:3000` on this VM (loopback refused); local headless Chromium is blocked by the Hatch WebGL domain policy. Same blocker is recorded in the repo's own VALIDATION_RECORD.md. HTTP checks do not establish visual/mobile acceptance. |
| Temporary tunnel (approved 2026-11-16 20:24 IST) | **FAILED to establish.** localtunnel ran 35 s with no URL (server unreachable from this VM); Cloudflare quick tunnel failed twice (`tls: first record does not look like a TLS handshake`); SSH tunnels (localhost.run, serveo) connection-reset by the environment network. Dev server itself still healthy on `localhost:3000`. Next options: temporary Vercel preview (needs Oram's OK — it is a deploy, not a tunnel) or Oram runs the check locally. |
| Temporary Vercel preview (approved 2026-11-16 20:29 IST) | **BLOCKED — could not be created by Muse.** `create_git_project` for ORAM15/Clashing-DevTools-3D returned 403: "You don't have permission to create the project." Muse's Vercel connection (team "Oram's projects", hobby) can read/deploy existing projects but cannot create a new one; the only project on the team is eyekart-supply-dashboard-s5cu, created by Oram in the dashboard. No Vercel CLI/token fallback exists here, and inline upload is blocked by argument-size limits plus the same permission. Remaining route: Oram creates the project in the Vercel dashboard (Add New → Import ORAM15/Clashing-DevTools-3D → Deploy, Vite, build `npm run build`, output `dist`) and shares the URL, or he runs the check locally. |
| Docker image / Jenkins run | NOT RUN — no Docker daemon / Jenkins agent in this environment (same as repo record) |

## 5. Gaps, broken / confusing / unfinished things (prioritised)

**P0 — must resolve before claiming anything is "done"**
1. **No Android code at all.** The syllabus (see §6) requires a native
   Android Studio app: XML layouts, Fragments, Intents, SQLite, Services,
   runtime permissions, Logcat/ADB/DDMS. The repo is a React web app.
   The web game alone cannot meet the course. Decision needed: native
   Android client (separate app, e.g. WebView shell + native screens, or
   a native re-implementation of the core loop) vs. web-only submission
   with a different justification. Do not call the web app a native
   Android app.
2. **Browser/mobile visual verification is outstanding.** Responsive CSS
   exists, but no desktop or mobile walkthrough has ever passed; the
   mission card disappearing below 700 px is a design smell, and the
   top bar (5 resource chips + brand + level) is the most likely
   overflow point on a 390 px screen. Needs a real device / exposed
   URL / working local browser run.
3. **Orphaned legacy app (`src/App.tsx` + `src/components/game/*`).**
   ~678 lines plus IsometricGrid, ResourceBar, ClanPanel, etc. still
   compile, still reference the old Firestore schema and random mock
   clan data, and will confuse any reviewer reading the repo. Either
   delete it or document it as dead code. (It is not imported, so
   deleting it is low-risk — but verify with a build after removal.)

**P1 — product completeness**
4. **"Cloud / deployment" chapter is a locked preview** — the roadmap's
   4th step says "Preview only · not playable yet". Every other chapter
   is playable; this one is a dead end in the progression.
5. **No live multiplayer.** Clan is a local NPC demo only; no shared
   membership, chat, or rankings. The old `App.tsx` login screen claims
   "1.2k+ deploys / 500+ infiltrations / 99.9% uptime" — fabricated
   telemetry in dead code; the active entry screen does not make those
   claims, but the dead screen must not be revived.
6. **Main bundle 2.03 MB (541 kB gzip).** No code-splitting; Three.js +
   Firebase ship in one chunk. Matters on Android browsers / slow
   networks. Lazy-load the 3D scene or split Firebase.
7. **No onboarding beyond Patch's welcome.** First-time flow is:
   entry screen → village with a Town Hall and 500 BuildPower, no
   guided first build. Patch's guidance exists but the first 60 seconds
   are unscripted.
8. **Save/recovery UX is thin.** Local demo vs cloud is chosen at entry;
   there is no visible "save status / last saved / reset / export"
   control in the HUD, and a cloud-init failure silently falls back to
   a local save (with a notice, but the player may not notice which
   save they are on).

**P2 — polish / hygiene**
9. `npm run lint` is only `tsc`; no ESLint/Prettier config. `bun.lock`
   is an empty file. `metadata.json` / `firebase-blueprint.json` are
   AI-Studio scaffolding, not project docs.
10. No CI badge / hosted deployment. Jenkinsfile and Dockerfile exist
    but have never run against this repo (per repo's own records).
11. `docs/project-state/HANDOFF_RECORD.md` is empty ("No handoffs
    recorded yet"); `PROJECT_STATE.md` baseline still cites commit
    `896b61d`, two commits behind main.
12. Simulations are labelled correctly in the active UI ("Simulation
    only", "SIMULATED PIPELINE", etc.) — keep that discipline; do not
    let any new Android/web copy imply real Jenkins/Docker/clan actions.

## 6. Syllabus requirements — traceable checklist (from the screenshot)

Source: the user's screenshot, "Special Instruction related to resources
requirement: Software like Android Studio", plus the Mini Project note.
This is the *only* syllabus evidence so far — no rubric, marks, or
full syllabus text has been supplied yet.

| # | Requirement (as written) | Status in current repo |
|---|---|---|
| 1 | Android Development Environment: study design aspects of development environment like Android, iOS | NOT MET — no Android/iOS environment material in repo |
| 2 | Android Development Environment: set up Android Studio and study its basic components | NOT MET — no Android Studio project |
| 3 | Android UI Design: study various XML files needed for interface design | NOT MET — UI is React/TSX + CSS, no Android XML layouts |
| 4 | Android UI Design: implement layouts — relative, grid, linear, table | NOT MET — no Android layouts (web CSS grid/flex is not the same evidence) |
| 5 | Apps Interactivity: interactivity using Android Fragment and Intent class | NOT MET — no Fragments / Intents |
| 6 | Persistent Data Storage: database connectivity using SQLite | NOT MET — persistence is Firestore / localStorage, not SQLite |
| 7 | Android Services and Threads: multithreading using Android Service class | NOT MET — no Android Service; web timers are not the same evidence |
| 8 | Android Security and Debugging: permissions — request permission to access different hardware components | NOT MET — no runtime permission flow |
| 9 | Android Security and Debugging: debugging/testing using Logcat, Android Debug Bridge, DDMS | NOT MET — no Android debugging evidence |
| M1 | Mini Project: project assigned from course contents, group of 2–3 students | PARTLY — project exists (solo repo, ORAM15); group / assignment confirmation needed from Oram |
| M2 | Mini Project: project report 8–10 pages (approx.) | NOT MET — no report in repo |
| M3 | Mini Project: team must demonstrate + give a presentation | NOT STARTED — demo/ presentation not prepared |

Implication: the honest Stage 2 question is not "which web tweaks map
to the syllabus" but "what Android artefact do we build, and how much of
the web game does it reuse?" Options to decide with Oram:
(a) Android Studio app with a WebView hosting the game + native Android
screens (layouts, Fragment navigation, Intent sharing, SQLite save,
Service for background production, runtime permission e.g. notifications)
— fastest reuse, but the game itself stays web;
(b) native Android re-implementation of a slice of the game (village,
resources, chapters) in Kotlin/Java with XML layouts — strongest
syllabus evidence, most work, and the 3D village would be simplified;
(c) hybrid: (a) plus one genuinely native screen set.
Do not pick (a)/(b)/(c) without Oram and without the full syllabus/rubric.

## 7. Prioritised plan (Stage 2 → 4, awaiting Oram's decisions)

1. **Stage 2 — requirements (needs Oram):** full syllabus + rubric +
   screenshots/assignment brief; confirm group (2–3?), report format,
   demo date, and the Android approach (a/b/c above). Turn §6 into a
   checklist with evidence links per item.
2. **Stage 1 close-out:** delete or document orphaned `src/App.tsx`
   + unused `src/components/game/*`; update PROJECT_STATE /
   HANDOFF_RECORD; fix the bundle-size warning plan.
3. **Visual verification:** get a reachable URL (temporary tunnel with
   Oram's explicit OK, or a run on his device) and do the desktop +
   390 px walkthrough; fix the mobile mission-card hiding and top-bar
   overflow first.
4. **Game completeness:** guided first-build onboarding; save-status /
   reset / export control; make the Cloud/deployment chapter playable
   or honestly label it out of scope; keep every visible button wired
   (audit pass, as was done for EyeKart PR #12).
5. **Android build (per the Stage 2 decision):** Android Studio
   project with the required layouts, Fragment + Intent, SQLite,
   Service, permissions, and Logcat/ADB evidence; keep the web game
   runnable throughout and preserve schema-v9 saves.
6. **Submission pack:** 8–10 page report, demo script, presentation,
   setup instructions; final `lint + test + build` and a verified
   desktop + Android-browser walkthrough.

## 8. Decisions needed from Oram

1. Android approach: (a) WebView shell + native screens, (b) native
   re-implementation of a slice, or (c) hybrid? (See §6.)
2. May I expose the local dev server through a temporary public tunnel
   so the cloud browser can do the visual walkthrough — or should the
   visual check wait for a run on your device?
3. Group members (2–3 total?) and demo/report deadline, plus the full
   syllabus / rubric if you have it beyond the screenshot.
4. OK to delete the orphaned `src/App.tsx` + unused components, or
   keep them archived?
