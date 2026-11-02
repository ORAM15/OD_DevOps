import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSave } from '@/src/game/state/slice';
import { gridToWorld } from './worldCoordinates';

test('saved Town Hall coordinates map to the center of the expanded world', () => {
  const save = normalizeSave(undefined);
  const headquarters = save.buildings.find((building) => building.type === 'townhall');
  assert.ok(headquarters);
  assert.deepEqual([headquarters.gridX, headquarters.gridY], [8, 8]);
  assert.deepEqual(gridToWorld(headquarters.gridX, headquarters.gridY), [0, 0, 0]);
});

test('migrated Town Hall world placement follows its recentered saved tile', () => {
  const initial = normalizeSave(undefined);
  const oldTownHall = { ...initial.buildings[0], gridX: 4, gridY: 7 };
  const migrated = normalizeSave({ schemaVersion: 5, buildings: [oldTownHall] }, initial);
  const headquarters = migrated.buildings.find((building) => building.type === 'townhall');
  assert.ok(headquarters);
  assert.deepEqual(gridToWorld(headquarters.gridX, headquarters.gridY), [0, 0, 0]);
});
