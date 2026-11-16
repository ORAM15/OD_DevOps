# DevOps COT — Clashing DevTools 3D

Clashing DevTools 3D is a browser game prototype where players build a village of DevOps infrastructure, progress through Git, CI/CD, and Docker learning chapters, grow crops, and run fictional engineering activities. Jenkins and Docker activities inside the game are simulations; they do not control external infrastructure.

The active application entry point is `src/main.tsx`. See [the current feature status](docs/FEATURES.md), [architecture](docs/ARCHITECTURE.md), [testing](docs/TESTING.md), [deployment](docs/DEPLOYMENT.md), and the [change request](docs/change-requests/CR-2026-11-02-game-expansion.md).

## Requirements

- Node.js 22 or newer
- npm

Docker is optional for containerized deployment. Firebase is required for Google sign-in and cloud saves; local demo mode works without a Firebase connection.

## Local development

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Choose **Play local demo** to use a save stored on the current device. To use Google sign-in and Firestore saves, configure `firebase-applet-config.json` with the Firebase web app and database IDs, enable Google as an Authentication provider, and deploy `firestore.rules` to that Firebase project. The Firebase web API key is a client identifier; Firestore rules and Firebase Auth enforce access. Do not place private provider credentials in frontend configuration.

## Checks

```sh
npm run lint
npm test
npm run build
```

## Android app (Mobile App Development mini project)

A native Android app (Kotlin, `android/`) hosts this web game in a WebView
and wraps it in native Dashboard / Learn / Missions / Profile screens, with
SQLite storage, a foreground ProductionService, and a runtime notification
permission — the four layout types, Fragment + Intent, SQLite, Service and
permissions from the course syllabus. See
[`android/README.md`](android/README.md) for setup, the syllabus map, and
the demo script. Build the web bundle for it first with
`npm run build:android`; the normal web build is unaffected.

Run the Firestore owner and save-validation tests with the local emulator:

```sh
npx --yes firebase-tools@15.34.2 emulators:exec --config firebase.json --project demo-clashing-devtools --only firestore "npm run test:firestore"
```

This uses the checked-in emulator configuration on port 8085. The emulator project ID is local-only; it does not connect to a Firebase production project.

The Express server exposes `/healthz` and a deterministic in-memory training simulation at `/api/pipeline/runs` and `/api/pipeline/status`. These endpoints do not call Jenkins, Docker, GitHub, or a deployment environment.

## Docker

```sh
docker compose up --build
```

The production image serves the Vite build from the Express server on port 3000, runs as the unprivileged Node user, and checks `/healthz`. It has no required Gemini key or other provider secret.

## Jenkins

The `Jenkinsfile` uses the job's SCM checkout, then runs `npm ci`, `npm audit`, type checking, unit tests, the production build, and (when Java is available) Firestore emulator rules tests. It builds a Docker image when Docker is available on the agent. Set `STAGING_HEALTH_URL` to a deployed test instance's base URL to enable a real HTTP health request; this pipeline does not deploy the application. No Jenkins execution has been recorded yet.

## Scope and status

The 17 by 17 world migration, daily mission loop, Builder Management, Data/Containers resource economy, repository fork simulation, simulated Docker image/container lifecycle, safe fictional infiltration drills, and deployment hardening are part of the current implementation request. The active game includes an ID Hunters local NPC demo with saved roles, simulated invitations, resource contributions, reputation, activity, and repository-fork history. It has no live clan membership, communication, or global rankings. Infiltration drills use fixed in-game targets and deterministic outcomes; they never connect to outside systems. The Docker Yard is a deterministic training simulation and does not launch real containers. See [feature status](docs/FEATURES.md) for the exact current state. This repository is an active prototype and is not described as production-ready.
