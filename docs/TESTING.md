# Testing

## Local commands

```sh
npm ci
npm run lint
npm test
npm run build
npm run dev
```

Firestore rules are tested separately against the configured emulator:

```sh
npx --yes firebase-tools@15.34.2 emulators:exec --config firebase.json --project demo-clashing-devtools --only firestore "npm run test:firestore"
```

The emulator test covers private owner access, cross-user denial, collection-list denial, bounded balances, and infiltration-result validation. It does not require a Firebase project or credentials.

The Node test runner covers production caps and offline accrual, building and save rules, farming and orders, progression rewards and Data grants, daily mission progress/reward idempotency/UTC reset, builder capacity and FIFO queues, deterministic Builder AI priorities and explanations, staged repository fork timing/Data costs/rewards, Docker image build/run/stop and deployment credits, DevOps resource capacity and migration, expedition and safe infiltration outcomes, shared attempt limits, trophies/rewards, daily operation missions, pipeline simulation timing/failure behavior, and local clan membership/invitation/role/contribution checks. Map tests cover 17 by 17 bounds, edge footprints, saved Town Hall centering, schema-5 coordinate migration, preservation of schema-6/7 expanded coordinates, schema-8 clan migration, and schema-9 operation fields.

## Browser walkthrough

Use **Play local demo**, continue Patch's welcome, open the building catalog, place the Git Base on the map, and inspect the learning and economy overlays. Test camera orbit/zoom, building selection, a crop plot, and the expedition panel where the Automation Guild is available. The 3D scene reflects crop growth, Git fork progress, pipeline stage state, Docker image/container activity, and building levels. Check both desktop and a narrow viewport.

Builder Management, the daily mission panel, Repository Network, and Docker Yard can be inspected from the active mission card when their buildings are available. ID Hunters is accessible from the Build Menu and mission panel. In local demo mode, join the clan, inspect the NPC roster, simulate an invitation, contribute a resource, and verify the activity list. Cloud mode should show that live clans are unavailable. Clan NPCs and invitations are local simulations; no other players are contacted. Docker Yard actions are simulated and do not start real containers. Browser acceptance evidence must be added to the project-state validation record after an actual run.
