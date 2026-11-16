import assert from 'node:assert/strict';
import test from 'node:test';
import { TROOP_CATALOG, type BuildingId, type TroopId } from '../content/definitions';
import { armyCapacity, armyHousing, normalizeSave, queuedHousing, useGame } from './slice';

let testNow = 1_000_000;

function advance(ms: number) {
  testNow += ms;
  useGame.getState().tick(testNow);
}

const active = (type: BuildingId, id: string, gridX: number, gridY: number, level = 1) => ({
  id, type, gridX, gridY, level, status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
});

function freshState(withBarracks = true) {
  const initial = normalizeSave(undefined);
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    elixir: 500,
    buildPower: 500,
    buildings: [
      initial.buildings[0],
      active('git_base', 't-git', 6, 9),
      ...(withBarracks ? [active('barracks', 't-barracks', 10, 10)] : []),
    ],
  });
  testNow = 1_000_000;
}

test('training requires a Barracks', () => {
  freshState(false);
  assert.equal(armyCapacity(useGame.getState().buildings), 0);
  assert.match(useGame.getState().trainTroop('docker_runner', 1, testNow) ?? '', /Build a Barracks/);
  assert.equal(useGame.getState().trainingQueue.length, 0);
});

test('training deducts elixir and chains queue finish times', () => {
  freshState();
  assert.equal(useGame.getState().trainTroop('docker_runner', 3, testNow), null);
  const state = useGame.getState();
  assert.equal(state.elixir, 500 - TROOP_CATALOG.docker_runner.trainingCostElixir * 3);
  assert.equal(state.trainingQueue.length, 3);
  assert.deepEqual(state.trainingQueue.map((item) => item.finishesAt), [
    testNow + 10_000, testNow + 20_000, testNow + 30_000,
  ]);
  assert.equal(queuedHousing(state.trainingQueue), 3);
});

test('tick completes finished troops into the army', () => {
  freshState();
  assert.equal(useGame.getState().trainTroop('jenkins_bot', 2, testNow), null);
  advance(12_001);
  let state = useGame.getState();
  assert.equal(state.army.jenkins_bot, 1);
  assert.equal(state.trainingQueue.length, 1);
  advance(12_000);
  state = useGame.getState();
  assert.equal(state.army.jenkins_bot, 2);
  assert.equal(state.trainingQueue.length, 0);
  assert.equal(armyHousing(state.army), 2);
});

test('army capacity is enforced', () => {
  freshState();
  useGame.setState({ army: { docker_runner: 19 } });
  assert.match(useGame.getState().trainTroop('docker_runner', 2, testNow) ?? '', /army space/);
  assert.equal(useGame.getState().trainTroop('docker_runner', 1, testNow), null);
  assert.match(useGame.getState().trainTroop('docker_runner', 1, testNow) ?? '', /army space/);
});

test('locked troops need a higher Town Hall level', () => {
  freshState();
  assert.match(useGame.getState().trainTroop('k8s_pod', 1, testNow) ?? '', /Town Hall to level 2/);
  assert.match(useGame.getState().trainTroop('firewall_guard', 1, testNow) ?? '', /Town Hall to level 3/);
});

test('cancel refunds elixir and shifts later items earlier', () => {
  freshState();
  assert.equal(useGame.getState().trainTroop('docker_runner', 2, testNow), null);
  const before = useGame.getState();
  assert.equal(before.elixir, 500 - 40);
  const message = useGame.getState().cancelTraining(0);
  assert.match(message ?? '', /refunded 20 Elixir/);
  const after = useGame.getState();
  assert.equal(after.elixir, 500 - 20);
  assert.equal(after.trainingQueue.length, 1);
  assert.equal(after.trainingQueue[0].finishesAt, testNow + 10_000);
  assert.equal(useGame.getState().cancelTraining(5), 'Nothing to cancel in that training slot.');
});

test('normalizeSave drops invalid queue and army entries', () => {
  const normalized = normalizeSave({
    trainingQueue: [
      { troopId: 'docker_runner', finishesAt: 123 },
      { troopId: 'nope', finishesAt: 1 },
      { troopId: 'docker_runner', finishesAt: 'soon' },
    ],
    army: { docker_runner: 5, nope: 3 },
  } as never);
  assert.equal(normalized.trainingQueue.length, 1);
  assert.equal(normalized.trainingQueue[0].troopId, 'docker_runner');
  assert.deepEqual(normalized.army, { docker_runner: 5 });
});

test('training queue cap is enforced', () => {
  freshState();
  assert.match(useGame.getState().trainTroop('docker_runner', 11, testNow) ?? '', /queue holds 10/);
  assert.equal(useGame.getState().trainTroop('docker_runner', 10, testNow), null);
  assert.match(useGame.getState().trainTroop('docker_runner', 1, testNow) ?? '', /queue holds 10/);
});
