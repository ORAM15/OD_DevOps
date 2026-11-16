import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_PLAYERS,
  opponentDefenses,
  opponentLoot,
  recommendedOpponents,
  searchDemoPlayers,
} from './demoPlayers';

test('demo players have unique IDs and valid layouts', () => {
  const ids = new Set(DEMO_PLAYERS.map((player) => player.id));
  assert.equal(ids.size, DEMO_PLAYERS.length);
  for (const player of DEMO_PLAYERS) {
    assert.match(player.id, /^CDT-\d{4}$/);
    assert.ok(player.buildings.length >= 5);
    const positions = new Set(player.buildings.map((item) => `${item.gridX},${item.gridY}`));
    assert.equal(positions.size, player.buildings.length, `${player.id} has two buildings on one tile`);
    for (const item of player.buildings) {
      assert.ok(item.gridX >= 0 && item.gridX < 17 && item.gridY >= 0 && item.gridY < 17);
      assert.ok(item.hp > 0);
      assert.ok(item.level >= 1 && item.level <= 3);
      if (item.isDefense) assert.ok(item.dps > 0 && item.range > 0);
    }
    const loot = opponentLoot(player);
    assert.ok(loot.gold > 0 && loot.elixir > 0, `${player.id} should offer both resources`);
    const townhall = player.buildings.filter((item) => item.type === 'townhall');
    assert.equal(townhall.length, 1, `${player.id} needs exactly one Town Hall`);
  }
});

test('search finds players by ID and by name', () => {
  assert.deepEqual(searchDemoPlayers('CDT-1003').map((player) => player.id), ['CDT-1003']);
  assert.deepEqual(searchDemoPlayers('cdt-1003').map((player) => player.id), ['CDT-1003']);
  assert.deepEqual(searchDemoPlayers('priya').map((player) => player.id), ['CDT-1001']);
  assert.deepEqual(searchDemoPlayers('CDT-100').map((player) => player.id), [
    'CDT-1001', 'CDT-1002', 'CDT-1003', 'CDT-1004', 'CDT-1005', 'CDT-1006',
  ]);
  assert.deepEqual(searchDemoPlayers('nobody here'), []);
  assert.equal(searchDemoPlayers('').length, DEMO_PLAYERS.length);
});

test('recommendations put the closest Town Hall level first', () => {
  const forTh1 = recommendedOpponents(1, 100).map((player) => player.townhallLevel);
  assert.deepEqual(forTh1.slice(0, 2), [1, 1]);
  const forTh3 = recommendedOpponents(3, 1200).map((player) => player.id);
  assert.equal(forTh3[0], 'CDT-1006');
  assert.equal(forTh3[1], 'CDT-1005');
});

test('defense counts grow with Town Hall level', () => {
  const th1 = DEMO_PLAYERS.filter((player) => player.townhallLevel === 1);
  const th3 = DEMO_PLAYERS.filter((player) => player.townhallLevel === 3);
  const avg = (players: typeof DEMO_PLAYERS) =>
    players.reduce((total, player) => total + opponentDefenses(player), 0) / players.length;
  assert.ok(avg(th3) > avg(th1));
});
