# Testing

## Local commands

```sh
npm ci
npm run lint
npm test
npm run build
npm run dev
```

The Node test runner covers production caps and offline accrual, building and save rules, farming and orders, progression rewards, daily mission progress/reward idempotency/UTC reset, builder capacity and FIFO queues, deterministic Builder AI priorities and explanations, staged repository fork timing/reward idempotency, Docker image build/run/stop lifecycle, expeditions, and pipeline simulation timing/failure behavior. New map tests cover the 17 by 17 bounds, edge footprints, Town Hall centering, coordinate migration, and one-time migration behavior.

## Browser walkthrough

Use **Play local demo**, continue Patch's welcome, open the building catalog, place the Git Base on the map, and inspect the learning and economy overlays. Test camera orbit/zoom, building selection, a crop plot, and the expedition panel where the Automation Guild is available. Check both desktop and a narrow viewport.

Builder Management, the daily mission panel, Repository Network, and Docker Yard can be inspected from the active mission card when their buildings are available. Docker Yard actions are simulated and do not start real containers. Clan membership is not yet integrated into the active UI. Browser acceptance evidence must be added to the project-state validation record after an actual run.
