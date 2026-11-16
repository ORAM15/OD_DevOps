import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_BUILDPOWER, useGame } from './slice';

function freshLocalState() {
  useGame.setState({
    localMode: true,
    userId: null,
    loaded: true,
    lastSavedAt: null,
    saveError: null,
    placing: null,
    selectedId: null,
  });
}

test('persist() stamps lastSavedAt in local mode', () => {
  freshLocalState();
  useGame.getState().persist();
  const state = useGame.getState();
  assert.equal(typeof state.lastSavedAt, 'number');
  assert.ok((state.lastSavedAt ?? 0) > 0);
  assert.equal(state.saveError, null);
});

test('export/import round-trips the village', () => {
  freshLocalState();
  useGame.setState({ buildPower: 123 });
  const exported = useGame.getState().exportSaveJson();
  const parsed = JSON.parse(exported) as { buildPower: number };
  assert.equal(parsed.buildPower, 123);

  useGame.setState({ buildPower: 999 });
  const error = useGame.getState().importSaveJson(exported);
  assert.equal(error, null);
  assert.equal(useGame.getState().buildPower, 123);
});

test('importing invalid JSON changes nothing and reports an error', () => {
  freshLocalState();
  useGame.setState({ buildPower: 456 });
  const error = useGame.getState().importSaveJson('not json at all {');
  assert.match(error ?? '', /not valid JSON/);
  assert.equal(useGame.getState().buildPower, 456);

  const wrongShape = useGame.getState().importSaveJson('[1,2,3]');
  assert.match(wrongShape ?? '', /does not contain a village save/);
  assert.equal(useGame.getState().buildPower, 456);
});

test('resetVillage restores the starting totals and clears selection', async () => {
  freshLocalState();
  useGame.setState({ buildPower: 123, selectedId: 'some-building' });
  await useGame.getState().resetVillage();
  const state = useGame.getState();
  assert.equal(state.buildPower, INITIAL_BUILDPOWER);
  assert.equal(state.selectedId, null);
  assert.equal(typeof state.lastSavedAt, 'number');
  assert.equal(state.saveError, null);
});
