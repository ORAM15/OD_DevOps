import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattle } from './battle';
import { DEMO_CLANS } from '../content/demoClans';
import { DEMO_PLAYERS } from '../content/demoPlayers';
import { normalizeSave, useGame } from './slice';
import type { BuildingId } from '../content/definitions';

const initialState = useGame.getState();

const active = (type: BuildingId, id: string, gridX: number, gridY: number, level = 1) => ({
  id, type, gridX, gridY, level, status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
});

function prepareLocalClan() {
  const initial = normalizeSave(undefined);
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    buildPower: 500,
    gold: 400,
    elixir: 300,
    infiltrationTrophies: 0,
    clanId: null,
    customClans: [],
    clanDemoRoster: [],
    clanDemoOfficers: [],
    clanDemoInvites: {},
    clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
    clanDemoReputation: 0,
    clanDemoActivityLog: [],
  });
}

test.afterEach(() => {
  useGame.setState(initialState, true);
});

test('clan discovery lists four demo clans with a trophy gate on Container Crew', () => {
  assert.equal(DEMO_CLANS.length, 4);
  assert.deepEqual(DEMO_CLANS.map((clan) => clan.id), ['id-hunters', 'merge-masters', 'pipeline-pros', 'container-crew']);
  const crew = DEMO_CLANS.find((clan) => clan.id === 'container-crew')!;
  assert.equal(crew.requiredTrophies, 15);
  assert.ok(DEMO_CLANS.every((clan) => clan.requiredTrophies === 0 || clan.id === 'container-crew'));
});

test('joinClan switches clans, resets local standing, and enforces the trophy gate', () => {
  prepareLocalClan();
  const state = useGame.getState();

  assert.match(state.joinClan('container-crew'), /needs 15 trophies/);
  assert.equal(useGame.getState().clanId, null);

  assert.match(state.joinClan('merge-masters'), /local demo save/);
  assert.equal(useGame.getState().clanId, 'merge-masters');
  assert.deepEqual(useGame.getState().clanDemoRoster, ['branch_guide', 'quality_bot']);
  assert.deepEqual(useGame.getState().clanDemoOfficers, ['branch_guide']);
  assert.match(state.joinClan('merge-masters'), /already a member/);

  // Switching clans forfeits local standing in the old clan.
  useGame.setState({ clanDemoReputation: 40, clanDemoContributions: { buildPower: 100, data: 0, containers: 0 } });
  assert.match(state.joinClan('pipeline-pros'), /Pipeline Pros/);
  assert.equal(useGame.getState().clanId, 'pipeline-pros');
  assert.deepEqual(useGame.getState().clanDemoRoster, ['release_coach', 'patch_helper']);
  assert.equal(useGame.getState().clanDemoReputation, 0);
  assert.deepEqual(useGame.getState().clanDemoContributions, { buildPower: 0, data: 0, containers: 0 });

  // The gate opens once the player earns trophies.
  useGame.setState({ infiltrationTrophies: 15 });
  assert.match(state.joinClan('container-crew'), /Container Crew/);
  assert.equal(useGame.getState().clanId, 'container-crew');
  assert.deepEqual(useGame.getState().clanDemoRoster, ['quality_bot', 'branch_guide', 'release_coach']);

  assert.match(state.joinClan('no-such-clan'), /could not be found/);
});

test('leaveClan clears membership and local standing', () => {
  prepareLocalClan();
  const state = useGame.getState();
  assert.match(state.leaveClan(), /not a member of any clan/);
  state.joinClan('id-hunters');
  assert.equal(useGame.getState().clanId, 'id-hunters');
  assert.match(state.leaveClan(), /You left ID Hunters/);
  assert.equal(useGame.getState().clanId, null);
  assert.deepEqual(useGame.getState().clanDemoRoster, []);
});

test('createClan validates names and joins the new local clan', () => {
  prepareLocalClan();
  const state = useGame.getState();

  assert.match(state.createClan('ab'), /at least 3 characters/);
  assert.match(state.createClan('A'.repeat(21)), /at most 20 characters/);
  assert.match(state.createClan('Bad!Name'), /letters, numbers/);
  assert.match(state.createClan('ID Hunters'), /already exists/);
  assert.equal(useGame.getState().clanId, null);

  assert.match(state.createClan('  DevOps Den  '), /Created the local clan "DevOps Den"/);
  const created = useGame.getState().customClans[0];
  assert.equal(created.name, 'DevOps Den');
  assert.equal(useGame.getState().clanId, created.id);
  assert.deepEqual(useGame.getState().clanDemoRoster, []);

  assert.match(state.createClan('devops den'), /already exists/);
});

test('old saves with clanDemoJoined migrate to clanId', () => {
  assert.equal(normalizeSave({ schemaVersion: 9, clanDemoJoined: true } as never).clanId, 'id-hunters');
  assert.equal(normalizeSave({ schemaVersion: 9, clanDemoJoined: false } as never).clanId, null);
  assert.equal(normalizeSave({ schemaVersion: 10, clanId: 'merge-masters' } as never).clanId, 'merge-masters');
});

test('markOpponentSearched records the tutorial step once', () => {
  prepareLocalClan();
  const state = useGame.getState();
  assert.equal(state.hasSearchedOpponent, false);
  state.markOpponentSearched();
  assert.equal(useGame.getState().hasSearchedOpponent, true);
  state.markOpponentSearched();
  assert.equal(useGame.getState().hasSearchedOpponent, true);
});

test('a first battle win records battlesWon and completes the tutorial guide', () => {
  const initial = normalizeSave(undefined);
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    gold: 0,
    elixir: 0,
    buildPower: 500,
    buildings: [
      initial.buildings[0],
      active('git_base', 't-git', 6, 9),
      active('barracks', 't-barracks', 10, 10),
    ],
    army: { docker_runner: 5 },
    battle: null,
    guideStep: 'battlePath',
    battlesWon: 0,
  });
  const battle = createBattle(DEMO_PLAYERS[0], { docker_runner: 5 });
  const won = {
    ...battle,
    status: 'won' as const,
    lootGold: 720,
    lootElixir: 720,
    deployed: { docker_runner: 5 },
    buildings: battle.buildings.map((item) => ({ ...item, destroyed: true, hp: 0 })),
  };
  useGame.setState({ battle: won });
  const reward = useGame.getState().finishBattle();
  assert.ok(reward);
  assert.equal(reward?.stars, 3);
  assert.equal(useGame.getState().battlesWon, 1);
  assert.equal(useGame.getState().guideStep, 'battleComplete');
  assert.equal(useGame.getState().infiltrationTrophies, 15);
});
