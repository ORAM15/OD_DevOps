import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_DEMO_CLAN_OFFICERS, DEFAULT_DEMO_CLAN_ROSTER, type ClanDemoNpcId } from './clanDemo';
import { normalizeSave, useGame } from './slice';

const initialState = useGame.getState();

function prepareLocalClanDemo() {
  useGame.setState({
    localMode: true,
    actionPending: false,
    claimPending: false,
    buildPower: 500,
    data: 100,
    containers: 2,
    clanId: null,
    clanDemoRoster: [...DEFAULT_DEMO_CLAN_ROSTER],
    clanDemoOfficers: [...DEFAULT_DEMO_CLAN_OFFICERS],
    clanDemoInvites: {},
    clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
    clanDemoReputation: 0,
    clanDemoActivityLog: [],
  });
}

test.afterEach(() => {
  useGame.setState(initialState, true);
});

test('clan demo membership, invitations, and member roles stay local and require leader access', () => {
  prepareLocalClanDemo();
  const state = useGame.getState();

  assert.match(state.inviteDemoClanNpc('patch_helper'), /Join ID Hunters/);
  assert.equal(useGame.getState().clanDemoInvites.patch_helper, undefined);

  assert.match(state.joinDemoClan(), /local demo save/);
  assert.match(state.inviteDemoClanNpc('patch_helper'), /No user was contacted/);
  assert.equal(useGame.getState().clanDemoInvites.patch_helper, 'pending');
  assert.match(state.respondToDemoClanInvite('patch_helper', true), /NPC demo member/);
  assert.ok(useGame.getState().clanDemoRoster.includes('patch_helper'));

  assert.match(state.setDemoClanNpcOfficer('patch_helper', true), /Officer/);
  assert.ok(useGame.getState().clanDemoOfficers.includes('patch_helper'));
  assert.match(state.removeDemoClanNpc('patch_helper'), /removed/);
  assert.ok(!useGame.getState().clanDemoRoster.includes('patch_helper'));
  assert.ok(!useGame.getState().clanDemoOfficers.includes('patch_helper'));
  assert.ok(useGame.getState().clanDemoActivityLog.length >= 5);

  assert.match(state.inviteDemoClanNpc('toString' as ClanDemoNpcId), /supported NPC/);

  useGame.setState({ localMode: false, clanId: null });
  assert.match(state.joinDemoClan(), /not configured/);
  assert.match(state.inviteDemoClanNpc('quality_bot'), /local demo save/);
  assert.equal(useGame.getState().clanId, null);
});

test('clan demo contributions spend saved balances, award reputation, and reject invalid attempts', () => {
  prepareLocalClanDemo();
  const state = useGame.getState();
  assert.match(state.contributeToDemoClan('buildPower', 100), /Join ID Hunters/);
  assert.match(state.joinDemoClan(), /local demo save/);

  assert.match(state.contributeToDemoClan('buildPower', 100), /10 local demo reputation/);
  assert.match(state.contributeToDemoClan('data', 10), /20 local demo reputation/);
  assert.match(state.contributeToDemoClan('containers', 1), /20 local demo reputation/);
  assert.deepEqual(
    [useGame.getState().buildPower, useGame.getState().data, useGame.getState().containers],
    [400, 90, 1],
  );
  assert.deepEqual(useGame.getState().clanDemoContributions, { buildPower: 100, data: 10, containers: 1 });
  assert.equal(useGame.getState().clanDemoReputation, 50);
  assert.equal(useGame.getState().clanDemoActivityLog.length, 4);

  assert.match(state.contributeToDemoClan('data', 1_000), /need 1000 Data/);
  assert.match(state.contributeToDemoClan('data', 0), /positive whole-number/);
  useGame.setState({ actionPending: true });
  assert.match(state.contributeToDemoClan('buildPower', 1), /current village action/);

  useGame.setState({ localMode: false, actionPending: false });
  assert.match(state.contributeToDemoClan('buildPower', 1), /only in the ID Hunters local demo/);
  assert.equal(useGame.getState().buildPower, 400);
});

test('clan demo save normalization clamps counters and filters unknown NPCs', () => {
  const normalized = normalizeSave({
    schemaVersion: 8,
    clanDemoJoined: true,
    clanDemoRoster: ['branch_guide', 'toString', 'branch_guide'] as never,
    clanDemoOfficers: ['release_coach', 'branch_guide'],
    clanDemoInvites: { branch_guide: 'pending', toString: 'accepted' } as never,
    clanDemoContributions: { buildPower: 1_000_000_001, data: -1, containers: 12.8 },
    clanDemoReputation: 1_000_000_001,
    clanDemoActivityLog: Array.from({ length: 15 }, (_, index) => `event ${index}`),
  } as never);

  assert.deepEqual(normalized.clanDemoRoster, ['branch_guide']);
  assert.equal(normalized.clanId, 'id-hunters');
  assert.deepEqual(normalized.clanDemoOfficers, ['branch_guide']);
  assert.deepEqual(normalized.clanDemoInvites, { branch_guide: 'pending' });
  assert.deepEqual(normalized.clanDemoContributions, { buildPower: 1_000_000_000, data: 0, containers: 12 });
  assert.equal(normalized.clanDemoReputation, 1_000_000_000);
  assert.deepEqual(normalized.clanDemoActivityLog, Array.from({ length: 12 }, (_, index) => `event ${index + 3}`));
});
