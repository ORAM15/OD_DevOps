# Deployment and CI

## Local production image

```sh
docker compose up --build
```

The multi-stage Dockerfile installs from the lockfile, runs type checking, tests, and the Vite build, prunes development dependencies, then runs the Express server as the unprivileged Node user. Port 3000 is the only published application port. `/healthz` is checked by both Docker and Compose.

The image has not been built in the current environment because the Docker Desktop Linux engine is not running.

## Firebase

Configure the Firebase web app and Firestore database identifiers in `firebase-applet-config.json`. Enable Google sign-in in Firebase Authentication. Deploy `firestore.rules` with Firebase CLI after selecting the intended Firebase project. Before enabling cloud saves for a shared deployment, run the checked-in emulator suite:

```sh
npx --yes firebase-tools@15.34.2 emulators:exec --config firebase.json --project demo-clashing-devtools --only firestore "npm run test:firestore"
```

`firebase.json` binds the local Firestore emulator to `127.0.0.1:8085`. The emulator project ID is demo-only. No production Firebase project or Firebase Admin credentials are configured in this repository.

## Jenkins

Create a Pipeline job connected to this repository so `checkout scm` resolves the job's SCM. Provide Node.js 22 and npm on the agent. The pipeline runs `npm audit --audit-level=low`; the Firestore emulator rules suite runs when Java is available. Docker image construction is skipped when the agent has no Docker CLI. If a staging test service is deployed independently, configure `STAGING_HEALTH_URL`; Jenkins will make an actual request to its `/healthz` endpoint. The pipeline does not deploy or contact a real Jenkins service from the game.

No Jenkins job run has been verified for this repository.
