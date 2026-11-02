import assert from 'node:assert/strict';
import test from 'node:test';
import { REPOSITORY_FORK_DURATION_MS, snapshotRepositoryFork } from './repositoryFork';

test('repository fork stages advance deterministically and finish without external Git access', () => {
  const run = { repositoryId: 'web_starter' as const, startedAt: 50_000 };
  const first = snapshotRepositoryFork(run, run.startedAt);
  assert.equal(first.simulation, true);
  assert.equal(first.ready, false);
  assert.equal(first.stages[0].status, 'running');
  assert.match(first.stages[0].terminal ?? '', /SIMULATION/);

  const middle = snapshotRepositoryFork(run, run.startedAt + REPOSITORY_FORK_DURATION_MS / 2);
  assert.equal(middle.stages[0].status, 'complete');
  assert.equal(middle.stages[2].status, 'running');
  assert.equal(middle.stages[4].status, 'pending');

  const complete = snapshotRepositoryFork(run, run.startedAt + REPOSITORY_FORK_DURATION_MS);
  assert.equal(complete.ready, true);
  assert.equal(complete.activeStage, null);
  assert.equal(complete.stages.every((stage) => stage.status === 'complete'), true);
});
