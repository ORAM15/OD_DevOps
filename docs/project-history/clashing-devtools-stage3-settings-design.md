# Stage 3 — Settings / save & recovery: design note (prepared 2026-11-16)

Status: design ready, implementation BLOCKED on Oram's four decisions below.
No code changed. This is the proposal to present when he next engages.

## What exists today (verified in code)

- Save shape: `serialize(state)` → `PersistShape` (`src/game/state/slice.ts`).
  `writeLocalSave` → localStorage `clashing-devtools-village-v1`.
  Cloud → Firestore `slice1_players/{uid}` via `setDoc(..., { merge: true })`,
  queued per user in `persistQueues`.
- Load: `readLocalSave` → `normalizeSave(saved, makeInitial())`; corrupt data
  falls back to a fresh village. `normalizeSave` is already tolerant — it can
  validate an imported file too.
- `persist()` is fire-and-forget. Local write failures only `console.warn`.
  Cloud failures fall back to local mode, also silently. There is NO
  `lastSavedAt` / `saveStatus` / `saveError` anywhere in the store.
- No reset or export action exists. Firestore rules deny list/delete, so a
  cloud "reset" cannot delete the doc — it must OVERWRITE it with a fresh
  base via `setDoc` (write is allowed; that is how `persist` works).
- Topbar (`ResourceBar` in `src/game/ui/GameUI.tsx`) already shows
  `● LOCAL SAVE` / `● CLOUD SAVE` in the brand sub-line. That is the natural
  home for a settings entry point.

## Proposed feature (one small PR)

A gear button at the topbar's right end opens a settings panel (bottom sheet
on phones, like the other panels) with:

1. **Save status** — "Local save" or "Cloud save" + "Saved HH:MM" (or
   "Save failed — playing locally" when the cloud write errors). Needs store
   additions: `lastSavedAt: number | null`, `saveError: string | null`,
   set on the local-write and cloud-write paths.
2. **Export save** — downloads `clashing-devtools-save.json`
   (`JSON.stringify(serialize(get()))`). Reuses `serialize`, no new logic.
3. **Import save** — file picker → `JSON.parse` → `normalizeSave(parsed,
   makeInitial())` → set state + `persist()`. Reuses existing validation.
4. **Reset village** — clears the save and restarts from `makeInitial()`.
   Must drain/replace `persistQueues[userId]` first, or a queued stale
   write can land after the reset and resurrect the old village. Local:
   remove the localStorage key + re-init store. Cloud: `setDoc` fresh base
   (overwrite, not delete — rules forbid delete).

## Decisions needed from Oram (the blockers)

1. **Reset scope**: local-only reset, or reset local AND cloud when signed
   in? (Cloud reset overwrites his Firestore doc — irreversible.)
2. **Reset confirmation**: two-tap confirm inside the panel, or
   type-to-confirm? (Recommendation: two-tap; this is a game, not a bank.)
3. **Import**: include import, or export-only for now? (Import adds the file
   picker + validation UI; export-only is half the feature but shippable.)
4. **Save-status placement**: "Saved HH:MM" in the topbar itself, or only
   inside the settings panel? (Recommendation: panel only — the topbar is
   already crowded at 390 px.)

## Onboarding (remaining Stage 3 gap, optional same-PR or follow-up)

Patch's welcome + first-sprint flow already exists. The one gap the new
layout created: roadmap/missions now hide behind rail icons, so a first-time
player may not find them. Small, well-scoped addition: a one-time hint
("Roadmap & missions live in the rail on the right") using the same
localStorage-dismiss pattern as the rotate hint
(`cdt-rotate-hint-dismissed`). Needs Oram's yes/no only — no design work.

## Out of scope for this PR

- Changing Firestore rules (not needed — reset overwrites, it does not delete).
- Cloud save conflict handling (last-write-wins today; unchanged).
- The orphaned `src/App.tsx` (separate decision, still awaiting Oram).
