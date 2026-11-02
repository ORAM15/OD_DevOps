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
| `npm test` | PASS | 37 tests passed, 0 failed. Includes schema-5 coordinate migration, schema-6/7 coordinate preservation and schema-7 resource/schema-8 clan initialization, 17 by 17 placement bounds, production/farming/progression and Data grants, six daily mission progress and once-only claims with UTC reset, builder capacity/FIFO queues/timed upgrades, deterministic Builder AI priorities, Data-priced repository fork timing/rewards, Docker image build/run/stop and deployment-credit lifecycle, local NPC clan membership/invite/role/contribution checks, resource capacity rules, and pipeline state. |
| `npm run build` | PASS | Vite and compiled production server succeeded. The main JavaScript chunk is 2,012.83 kB (536.80 kB gzip), above Vite's 500 kB advisory threshold. |
| `npm audit` | PASS | 0 known vulnerabilities after compatible dependency updates and overrides. |
| Development HTTP smoke | PASS | On port 3000, `/healthz`, `/`, transformed `ClanDemoModal.tsx`, and `clanDemo.ts` returned HTTP 200. The server remains available at `http://localhost:3000`. |
| Production HTTP smoke | PASS | Started the built server on port 3002; `/healthz`, `/`, and the 2,012,829-byte generated JavaScript bundle returned HTTP 200. The bundle includes ID Hunters, the NPC demo disclosure, cloud-unavailable notice, and Data/Containers. |
| Built asset secret scan | PASS | No `GEMINI_API_KEY` or `sk-gemini` strings in `dist/`. |
| Browser walkthrough | NOT RUN | The in-app browser runtime failed before connecting: `failed to write kernel assets: The system cannot find the path specified.` No visual or small-screen acceptance is claimed. |
| Docker image/Compose | NOT RUN | Docker CLI is installed, but the Docker Desktop Linux engine pipe is unavailable, so Compose could not connect to the daemon. |
| Firestore rules emulator | NOT RUN | No emulator project is configured in this repository. Owner rules are implemented but not emulator-tested. |
| Jenkins pipeline | NOT RUN | No Jenkins agent or job is configured. |

## Remaining validation

Complete the visual walkthrough at desktop and mobile widths when the browser runtime is available. Run the project Docker build with an active Docker daemon, deploy and test the Firestore rules in an emulator/project, and run the Jenkinsfile on a configured Jenkins agent. Review the reported JavaScript chunk size before calling the presentation/performance work complete.
