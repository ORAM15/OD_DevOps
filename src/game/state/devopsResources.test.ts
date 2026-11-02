import assert from 'node:assert/strict';
import test from 'node:test';
import { devopsResourceCapacities } from './devopsResources';

const now = 100_000;

test('Git Base and Docker Yard levels provide fixed resource capacity only while online', () => {
  const capacities = devopsResourceCapacities([
    { type: 'git_base', level: 1, status: 'active', underConstructionUntil: null },
    { type: 'docker_yard', level: 2, status: 'active', underConstructionUntil: null },
    { type: 'git_base', level: 1, status: 'queued', underConstructionUntil: null },
  ], now);
  assert.deepEqual(capacities, { data: 500, containers: 10 });
});

test('completed building upgrades raise capacity from their saved finish time', () => {
  const capacities = devopsResourceCapacities([
    { type: 'git_base', level: 1, status: 'constructing', underConstructionUntil: now - 1, pendingUpgradeLevel: 2 },
    { type: 'docker_yard', level: 1, status: 'constructing', underConstructionUntil: now + 1, pendingUpgradeLevel: 2 },
  ], now);
  assert.deepEqual(capacities, { data: 1_000, containers: 0 });
});
