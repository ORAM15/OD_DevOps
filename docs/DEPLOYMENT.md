# Deployment and CI

## Local production image

```sh
docker compose up --build
```

The multi-stage Dockerfile installs from the lockfile, runs type checking, tests, and the Vite build, prunes development dependencies, then runs the Express server as the unprivileged Node user. Port 3000 is the only published application port. `/healthz` is checked by both Docker and Compose.

The image has not been built in the current environment because the Docker Desktop Linux engine is not running.

## Firebase

Configure the Firebase web app and Firestore database identifiers in `firebase-applet-config.json`. Enable Google sign-in in Firebase Authentication. Deploy `firestore.rules` with Firebase CLI after selecting the intended Firebase project. Verify rules against an emulator before enabling cloud saves for a shared deployment. The repository does not include Firebase Admin credentials or a configured emulator project.

## Jenkins

Create a Pipeline job connected to this repository so `checkout scm` resolves the job's SCM. Provide Node.js 22 and npm on the agent. Docker image construction is skipped when the agent has no Docker CLI. If a staging test service is deployed independently, configure `STAGING_HEALTH_URL`; Jenkins will make an actual request to its `/healthz` endpoint. The pipeline does not deploy, run a security scan, or contact a real Jenkins service from the game.

No Jenkins job run has been verified for this repository.
