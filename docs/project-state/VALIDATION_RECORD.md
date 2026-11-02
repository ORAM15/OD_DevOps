# Validation Record

Date: 2 November 2026 (local client date)

## Baseline before CR-2026-11-02

| Command | Result | Evidence |
|---|---|---|
| `npm run lint` | PASS | `tsc --noEmit` exited successfully. |
| `npm test` | PASS | 20 tests passed, 0 failed. |
| `npm run build` | PASS | Vite built successfully; the main JavaScript chunk was 1,724.70 kB. |

## Current implementation checkpoint

| Check | Result | Evidence |
|---|---|---|
| `npm ci` | PASS | 326 packages installed from the lockfile; 327 packages audited; 0 vulnerabilities. |
| `npm run lint` | PASS | `tsc --noEmit` exited successfully after the clean install. |
| `npm test` | PASS | 44 tests passed, 0 failed. Coverage includes map bounds and migrations, progression/rewards, farming and orders, resources/capacity, builders/AI, daily mission progress, repository forks, Docker simulation, clan demo, expeditions/infiltration, world coordinates, and pipeline timing/failures. |
| `npm run build` | PASS | Vite and the production server compiled. Main JavaScript chunk: 2,029.82 kB (541.33 kB gzip), above Vite's 500 kB advisory threshold. |
| `npm audit --audit-level=low` | PASS | 0 known vulnerabilities. |
| Firestore rules emulator | PASS | Firebase CLI 15.34.2, demo project, 2 tests passed. Covers owner-only save access, cross-user/unauthenticated denial, list denial, bounded resources, and invalid infiltration targets. |
| Development HTTP smoke | PASS | Port 3000: `/healthz`, `/`, and transformed `GameCanvas.tsx` returned HTTP 200. The transformed scene includes the pipeline, Docker, and crop-state visuals. The pipeline API returned an explicitly simulated run. |
| Production HTTP smoke | PASS | Port 3002: `/healthz`, `/`, and the 2,029,822-byte JavaScript bundle returned HTTP 200. The bundle contains infiltration, Docker simulation, pipeline state visuals, and crop growth. |
| Built asset secret scan | PASS | The production bundle contains no `GEMINI_API_KEY` or `sk-gemini` strings. |
| Browser walkthrough | BLOCKED | The in-app browser runtime failed before opening the app: `failed to write kernel assets: The system cannot find the path specified.` HTTP checks do not establish visual or small-screen acceptance. |
| Docker image/Compose | NOT RUN | Docker CLI is installed, but the Docker Desktop Linux engine is unavailable. |
| Jenkins pipeline | NOT RUN | No Jenkins agent or job is configured. |
| Production Firebase deployment | NOT RUN | The checked-in emulator config is local-only; no target production Firebase project was selected for deployment. |

## Remaining validation

Complete the desktop and small-screen browser walkthrough after the in-app browser runtime is available. Build and run the project image with an active Docker daemon. Run the Jenkinsfile on a configured Jenkins agent. Review the main bundle size before calling performance work complete. Live multiplayer clans and global rankings are not implemented; the clan panel is a local NPC demo.
