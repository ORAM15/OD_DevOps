# Project State

- **Project:** DevOps COT — Clashing DevTools 3D
- **Primary repository:** ORAM15/Clashing-DevTools-3D
- **Active branch:** `main`
- **Baseline commit:** `896b61d` (before CR-2026-11-02 implementation changes)
- **Current work:** CR-2026-11-02, game expansion
- **Status:** In progress
- **Frozen foundation:** v1.0; files under `Foundation-DevOps-COT/` remain unchanged

## Verified baseline before this change request

- Active entry point: `src/main.tsx` → `src/game/GameApp.tsx`.
- Active gameplay uses React, TypeScript, React Three Fiber/Three.js, Zustand, Firebase Auth, Firestore, and an Express/Vite server.
- The existing vertical slice already includes Town Hall levels, Git/CI/CD/Docker lessons, three-step challenges and quizzes, reward guards, crop farming/orders, production/storage, Scout training, deterministic expeditions, and local demo/cloud save paths.
- Baseline `npm run lint`: PASS.
- Baseline `npm test`: PASS, 20 tests.
- Baseline `npm run build`: PASS, with a large JavaScript chunk warning.
- The baseline grid was 12 by 12 and the save schema was version 5.

## Current validation state

`npm ci`, `npm run lint`, `npm test` (37 tests), `npm run build`, and `npm audit` pass. Development and production HTTP smoke checks pass, including Docker Yard UI delivery from the production bundle. The active game includes a local-only NPC clan demo; live multi-user clan membership, communication, and rankings are not configured. Browser walkthrough, Docker daemon build, Firestore emulator verification, and Jenkins execution remain unverified. The main JavaScript chunk remains above Vite's advisory size threshold. See `VALIDATION_RECORD.md` for evidence and `docs/FEATURES.md` for remaining feature gaps.
