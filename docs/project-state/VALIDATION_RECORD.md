# Validation Record

Date: 2 November 2026 (local client date)

## Baseline before CR-2026-11-02

| Command | Result | Evidence |
|---|---|---|
| `npm run lint` | PASS | `tsc --noEmit` exited successfully. |
| `npm test` | PASS | 20 tests passed, 0 failed. |
| `npm run build` | PASS | Vite built successfully; the main JavaScript chunk was 1,724.70 kB. |

## CR-2026-11-02 implementation

| Check | Result | Evidence |
|---|---|---|
| `npm ci` | PASS | 325 packages installed from the lockfile; npm reported 0 vulnerabilities. |
| `npm run lint` | PASS | TypeScript check exited successfully. |
| `npm test` | PASS | 34 tests passed, 0 failed. Includes schema-5 coordinate migration, schema-6 coordinate preservation and schema-7 resource initialization, 17 by 17 placement bounds, production/farming/progression and Data grants, six daily mission progress and once-only claims with UTC reset, builder capacity/FIFO queues/timed upgrades, deterministic Builder AI priorities, Data-priced repository fork timing/rewards, Docker image build/run/stop and deployment-credit lifecycle, resource capacity rules, and pipeline state. |
| `npm run build` | PASS | Vite and compiled production server succeeded. The main JavaScript chunk is 1,992.75 kB (532.25 kB gzip), above Vite's 500 kB advisory threshold. |
| `npm audit` | PASS | 0 known vulnerabilities after compatible dependency updates and overrides. |
| Development HTTP smoke | PASS | On port 3000, `/healthz`, `/`, transformed `GameUI.tsx`, and `dockerLifecycle.ts` returned HTTP 200; daily missions, Builder Management, Repository Network, Docker Yard, and animated workers are served. |
| Production HTTP smoke | PASS | Started the built server on port 3002; `/healthz`, `/`, and the 1,992,745-byte generated JavaScript bundle returned HTTP 200. The bundle includes Docker Yard, Data, Containers, and the no-daemon disclosure. A configured tests-stage pipeline simulation starts and reports `simulation: true`. |
| Built asset secret scan | PASS | No `GEMINI_API_KEY` or `sk-gemini` strings in `dist/`. |
| Browser walkthrough | NOT RUN | The in-app browser runtime failed before connecting on this run as well: `failed to write kernel assets: The system cannot find the path specified.` No visual or small-screen acceptance is claimed. |
| Docker image/Compose | NOT RUN | Docker CLI is installed, but the Docker Desktop Linux engine pipe is unavailable, so Compose could not connect to the daemon. |
| Firestore rules emulator | NOT RUN | No emulator project is configured in this repository. Owner rules are implemented but not emulator-tested. |
| Jenkins pipeline | NOT RUN | No Jenkins agent or job is configured. |

## Remaining validation

Complete the visual walkthrough at desktop and mobile widths when the browser runtime is available. Run the project Docker build with an active Docker daemon, deploy and test the Firestore rules in an emulator/project, and run the Jenkinsfile on a configured Jenkins agent. Review the reported JavaScript chunk size before calling the presentation/performance work complete.
