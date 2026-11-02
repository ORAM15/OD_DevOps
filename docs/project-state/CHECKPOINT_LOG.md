# Checkpoint Log

## CP-0.1: Repository Baseline Verification
- **Status:** Complete
- **Commit Evaluated:** `896b61d` (`main`, before CR-2026-11-02 implementation changes)
- **Notes:** `npm run lint`, `npm test` (20 tests), and `npm run build` passed. The build reported a 1.72 MB main JavaScript chunk.

## CR-2026-11-02: Game Expansion
- **Status:** In progress
- **Scope record:** `docs/change-requests/CR-2026-11-02-game-expansion.md`
- **Current checkpoint:** Expanded-world and schema-9 operation migration, saved-coordinate Town Hall placement, state-driven building/crop/Git/pipeline/Docker visuals, safe Scout infiltration drills, eight daily missions, timed Builder Management/AI, Data-priced repository forks, Docker Yard container credits, local ID Hunters NPC demo, and runtime hardening. `npm ci`, lint, 44 game tests, build, audit, and two Firestore emulator tests pass.
- **Acceptance still required:** desktop/mobile browser walkthrough, Docker daemon build, and Jenkins-agent execution
