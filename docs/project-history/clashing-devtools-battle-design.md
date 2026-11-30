# Clashing DevTools 3D — Full-Scale CoC-Style Transformation: Design & Slice Plan

Prepared 2026-11-16, after Oram's master implementation prompt. Main @ 15330dd
(PRs #1–#6 merged except #1 Android, still open). Live: https://clashing-dev-tools-3d.vercel.app/

## What already exists (do not rebuild)

- 3D village (17×17, Three.js/R3F), Town Hall/HQ, Git Base, Pipeline
  Workshop, Docker Yard, gold/elixir economy, crop farm, 10-building
  catalogue with chapter + HQ-level gating, construction timers, upgrades.
- Chapters Git/CI-CD/Docker (lesson → challenge → quiz), daily missions,
  Builder AI (2 builders), mentor Patch + guideStep first-sprint flow.
- Simulations (labelled): pipeline runs, Docker lifecycle, repo forks,
  Scout expeditions, infiltration drills, local NPC demo clan "ID Hunters".
- Persistence: save schema v9, localStorage + Firestore, Settings panel
  (export/import/reset), 48 tests, gameplay-first layout (dock + rail +
  side panels, bottom sheets on phones).

## Gaps vs the master prompt (acceptance criteria 1–20)

| Area | Status |
|---|---|
| Troop training / army | MISSING — only Scouts exist (expedition-only, no army) |
| Opponent search by ID | MISSING |
| Battle system | MISSING — the core requirement |
| Tutorial | PARTIAL — first sprint only; no troop/battle guidance |
| Clan | PARTIAL — one local NPC demo clan; no discovery/join/create |
| Buildings/upgrades/progression | PARTIAL — 10 buildings, upgrades exist; no Barracks, no defenses, no walls |
| Dead buttons | NONE known — every control works; keep that rule for new UI |

## Slice plan (small PRs, each complete on its own, no dead buttons)

### Slice 1 — Troop training + army (PR #7, this turn)
- `TROOP_CATALOG` in `src/game/content/definitions.ts`: 6 DevOps troops.
  - `docker_runner` — Docker Container. Balanced. Prefers resource
    buildings. HP 120, DPS 12, speed 1.2, range 1, housing 1, cost 20
    elixir, train 10 s, unlock HQ 1.
  - `jenkins_bot` — Jenkins Runner. Fast, fragile, high attack speed.
    HP 60, DPS 18, speed 2.0, range 1, housing 1, cost 30 elixir,
    train 12 s, unlock HQ 1.
  - `k8s_pod` — Kubernetes Pod. Tank. HP 400, DPS 10, speed 0.7,
    range 1, housing 3, cost 80 elixir, train 25 s, unlock HQ 2.
  - `cicd_deployer` — CI/CD Deployer. Ranged, prefers Town Hall.
    HP 90, DPS 15, speed 1.0, range 3, housing 2, cost 60 elixir,
    train 20 s, unlock HQ 2.
  - `monitor_sentry` — Monitoring Sentry. Long range, anti-defense.
    HP 70, DPS 20, speed 0.9, range 4, housing 2, cost 70 elixir,
    train 22 s, unlock HQ 3.
  - `firewall_guard` — Firewall Guardian. Very tanky, slow melee.
    HP 700, DPS 8, speed 0.5, range 1, housing 4, cost 100 elixir,
    train 30 s, unlock HQ 3.
- Store (PersistShape): `trainingQueue: { troopId, finishesAt }[]`,
  `army: Partial<Record<TroopId, number>>`.
  Capacity: 20 housing at Barracks LV1, +10 per Barracks level.
  Actions: `trainTroop(id, qty)` (validates Barracks built+active,
  unlock, elixir, housing incl. queued, queue cap 10; chains
  finishesAt), `cancelTraining(index)` (refunds, shifts later items
  earlier), `armyHousing()` helper. `tick()` completes finished items
  into the army.
- New catalogue building `barracks` (chapter git, HQ 1, 100 BP, 12 s):
  selecting it offers "Train troops". Also a dock "Army" button (badge
  = army size) opening the Army panel: composition, capacity, queue with
  progress + cancel, train buttons (disabled with a reason until the
  Barracks is built). No dead buttons: the panel always works.
- Tests: queue chaining, completion into army, capacity enforcement,
  cancel refund, locked-troop rejection, cost deduction.

### Slice 2 — Demo opponent search (PR #8)
- `DEMO_PLAYERS` (new file `src/game/content/demoPlayers.ts`): 6
  profiles with unique IDs (`CDT-1001` … `CDT-1006`), name, level,
  trophies, TH level, village layout (buildings: type, grid x/z,
  level, hp, isDefense, dps, range, stored loot), total loot.
  Difficulty spread around the player's level; recommended list =
  nearest TH level first.
- Dock "Battle" button opens the Attack modal: search by ID or name,
  recommended list, opponent profile card (TH level, trophies,
  defenses, loot) + village layout diagram (grid of building icons
  with levels). No Attack button yet — it arrives with Slice 3, so
  nothing dead is shipped. (Battle is a real system, not a mockup:
  it is simply the next slice.)

### Slice 3 — Battle system (the core; own turn)
- Pure headless engine `src/game/state/battle.ts`: `createBattle`,
  `battleTick(state, dt)`. Troops move (straight-line, speed),
  pick targets (preferred type, then nearest), attack in range
  (DPS), defenses shoot back (dps/range), buildings fall → loot,
  troops die at 0 HP. Timer 180 s. Stars: 50% destruction / TH
  destroyed / 100%. End: all troops dead, all buildings destroyed,
  or timer out. Loot capped by player storage. Fully unit-testable
  with fake timers — no rendering in the engine.
- `BattleCanvas`: R3F scene reusing village rendering — opponent
  buildings as boxes with HP bars, troops as small meshes moving per
  engine state. Deployment: tap troop in the army bar, tap ground
  (raycast) to deploy. Battle UI: army bar, timer, loot counter,
  stars, end modal (stars, loot, XP, trophies) → loot applied to
  player resources (storage-capped) and persisted.
- "Attack" button appears on opponent profiles. Tutorial guide steps
  `trainFirstTroop` → `searchOpponent` → `winFirstBattle` via Patch.

### Slice 4 — Clan expansion + tutorial completion (DONE, PR #11, 053a919)
- Demo clans (4) to discover/join (ID Hunters, Merge Masters, Pipeline
  Pros, Container Crew — 15-trophy gate on Container Crew), clan creation
  (local, named, validated), roles, member profiles (expandable), contributions,
  activity log. Joining a clan starts fresh local standing there. Save schema
  v10: clanDemoJoined migrates to clanId. All demo data labelled as demo.
- Tutorial: Patch guides Barracks → first troop → first search → first
  battle after the chapter curriculum; progress saved in guideStep
  (battlePath / battleComplete) + battlesWon / hasSearchedOpponent;
  replayable from Talk to Patch. VERIFIED LIVE 2026-11-17 (browser-task
  655398e9, bundle index-jBrkdcVw.js): all 6 steps PASS — Discover lists
  the 4 clans, Container Crew Join locked at 0 trophies, joining and
  creating clans work, member profiles expand, all three Patch dialogues
  appear with working buttons, battle won 3 stars, no console errors.
  Suite is now 82 tests.

### Slice 5 — Defenses & walls (if time allows)
- Defensive buildings (Firewall Tower, Monitoring Sentry post) with
  dps/range, placeable in the village, upgradable; walls as a
  low-cost placeable ring. These feed the opponent villages too
  (defenses in Slice 3 already support them — opponent layouts can
  carry defenses from Slice 2).

## Architecture rules (from the master prompt + repo conventions)

- State lives in the Zustand store (`slice.ts`); new persisted fields
  go through PersistShape + serialize + normalizeSave + migrations.
- Battle engine is pure and headless; rendering is a thin layer over
  engine state. No fake success messages, no decorative buttons.
- Demo/simulated data is labelled in the UI as demo/simulation, never
  presented as real online players.
- Small PRs, lint + tests + build green before each merge, live
  desktop verification after each merge, mobile check by Oram.
- Free-tier constraint stays: no paid services, no card details.

## Acceptance criteria mapping (master prompt §17)

1. Tutorial — Slice 4 (Patch extensions). 2–3. Village/TH — exists.
4. Resources — exists. 5–6. Training — Slice 1. 7–8. Search/inspect —
Slice 2. 9–13. Battle — Slice 3. 14. Loot — Slice 3. 15. Upgrades —
exists + Slice 5. 16. Persistence — exists. 17. Clan — Slice 4.
18. No dead buttons — enforced per slice. 19. Mobile/desktop —
layout exists; verify per slice. 20. No dead ends — per slice.
