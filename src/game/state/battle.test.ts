import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_PLAYERS } from '../content/demoPlayers';
import {
  battleStars,
  battleTick,
  createBattle,
  deployTroop,
  endBattle,
  totalTroopsLeft,
  troopsLeftToDeploy,
  type BattleState,
} from './battle';

const priya = DEMO_PLAYERS[0]; // CDT-1001, TH1, no defenses
const ravi = DEMO_PLAYERS[5]; // CDT-1006, TH3, 2 firewall towers + 2 watchtowers

function fight(state: BattleState, seconds: number, step = 0.5): BattleState {
  let current = state;
  const steps = Math.ceil(seconds / step);
  for (let i = 0; i < steps && current.status === 'fighting'; i += 1) {
    current = battleTick(current, step);
  }
  return current;
}

test('createBattle copies the opponent village and starts in deploying', () => {
  const state = createBattle(priya, { docker_runner: 5 });
  assert.equal(state.status, 'deploying');
  assert.equal(state.timeLeft, 180);
  assert.equal(state.buildings.length, priya.buildings.length);
  assert.equal(state.buildings[0].type, 'townhall');
  assert.equal(state.buildings[0].hp, state.buildings[0].maxHp);
  assert.equal(state.lootGold, 0);
  assert.equal(totalTroopsLeft(state), 5);
});

test('deployTroop starts the fight and enforces army limits and bounds', () => {
  let state = createBattle(priya, { docker_runner: 1 });
  const deployed = deployTroop(state, 'docker_runner', 1, 1);
  assert.equal(typeof deployed === 'object', true);
  if (typeof deployed === 'string') throw new Error(deployed);
  state = deployed;
  assert.equal(state.status, 'fighting');
  assert.equal(state.troops.length, 1);
  assert.equal(troopsLeftToDeploy(state, 'docker_runner'), 0);
  assert.match(deployTroop(state, 'docker_runner', 1, 1) as string, /No Docker Runner left/);
  assert.match(deployTroop(state, 'docker_runner', 99, 1) as string, /inside the battlefield/);
  assert.match(deployTroop(state, 'docker_runner', 1, 1) as string, /No Docker Runner left/);
});

test('troops walk toward their target and damage it in range', () => {
  let state = createBattle(priya, { docker_runner: 1 });
  const deployed = deployTroop(state, 'docker_runner', 1, 1);
  if (typeof deployed === 'string') throw new Error(deployed);
  state = deployed;
  const startX = state.troops[0].x;
  state = battleTick(state, 1);
  assert.ok(state.troops[0].x > startX, 'troop should move toward the village');
  // Teleport next to the Town Hall and check damage lands.
  const th = state.buildings.find((item) => item.type === 'townhall')!;
  state = { ...state, troops: [{ ...state.troops[0], x: th.x, y: th.y - 1, targetId: null }] };
  const hpBefore = state.buildings[th.id].hp;
  state = battleTick(state, 1);
  assert.ok(state.buildings[th.id].hp < hpBefore, 'troop in range should damage the Town Hall');
});

test('preferred targets are honoured', () => {
  // Jenkins Bot prefers defenses: drop it next to Karan's firewall and a storage.
  const karan = DEMO_PLAYERS[2];
  let state = createBattle(karan, { jenkins_bot: 1 });
  const deployed = deployTroop(state, 'jenkins_bot', 5, 7);
  if (typeof deployed === 'string') throw new Error(deployed);
  state = battleTick(deployed, 0.5);
  const target = state.buildings[state.troops[0].targetId ?? -1];
  assert.equal(target?.type, 'firewall_tower');
});

test('destroyed buildings pay out their loot', () => {
  let state = createBattle(priya, { docker_runner: 20 });
  for (let i = 0; i < 20; i += 1) {
    const next = deployTroop(state, 'docker_runner', 0, i % 17);
    if (typeof next === 'string') throw new Error(next);
    state = next;
  }
  state = fight(state, 120);
  assert.equal(state.status, 'won');
  assert.equal(battleStars(state), 3);
  assert.ok(state.lootGold > 0 && state.lootElixir > 0);
  assert.equal(state.lootGold, 720);
  assert.equal(state.lootElixir, 720);
});

test('a lone runner cannot beat the toughest demo village', () => {
  let state = createBattle(ravi, { docker_runner: 1 });
  const deployed = deployTroop(state, 'docker_runner', 0, 0);
  if (typeof deployed === 'string') throw new Error(deployed);
  state = fight(deployed, 180);
  assert.equal(state.status, 'lost');
  assert.equal(state.troops.length, 0);
  assert.equal(battleStars(state), 0);
});

test('the timer ends the battle', () => {
  let state = createBattle(priya, { docker_runner: 1 });
  const deployed = deployTroop(state, 'docker_runner', 0, 0);
  if (typeof deployed === 'string') throw new Error(deployed);
  state = { ...deployed, timeLeft: 1 };
  state = battleTick(state, 2);
  assert.notEqual(state.status, 'fighting');
  assert.equal(state.status, 'lost');
});

test('battleStars counts destruction, Town Hall and total wipeout', () => {
  const state = createBattle(priya, {});
  const half = { ...state, buildings: state.buildings.map((item, i) => (i >= 1 && i <= 3 ? { ...item, destroyed: true, hp: 0 } : item)) };
  assert.equal(battleStars(half), 1);
  const thDown = { ...state, buildings: state.buildings.map((item) => (item.type === 'townhall' ? { ...item, destroyed: true, hp: 0 } : item)) };
  assert.equal(battleStars(thDown), 2);
  const allDown = { ...state, buildings: state.buildings.map((item) => ({ ...item, destroyed: true, hp: 0 })) };
  assert.equal(battleStars(allDown), 3);
  assert.equal(battleStars(state), 0);
});

test('endBattle keeps earned loot and awards a win from one star', () => {
  const state = createBattle(priya, { docker_runner: 1 });
  const half = { ...state, buildings: state.buildings.map((item, i) => (i < 3 ? { ...item, destroyed: true, hp: 0 } : item)), lootGold: 400, status: 'fighting' as const };
  const ended = endBattle(half);
  assert.equal(ended.status, 'won');
  assert.equal(ended.lootGold, 400);
  const none = endBattle(state);
  assert.equal(none.status, 'lost');
});
