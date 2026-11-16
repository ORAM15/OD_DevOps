import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_CATALOG, DAILY_MISSIONS, SCOUT } from '../content/definitions';
import { INFILTRATION_TARGETS, settleInfiltration } from './activities';
import { normalizeSave, useGame } from './slice';

const now = Date.UTC(2026, 10, 2, 12);
const readyState = {
  guildOnline: true,
  scouts: 3,
  trainingUntil: null,
  lastExpeditionAt: 0,
  attemptsToday: 0,
  attemptDay: '',
  xp: 0,
  buildPower: 0,
  gold: 100,
  goldCap: 500,
  expeditionCompletions: 0,
  infiltrationTrophies: 0,
};

test('controlled infiltration targets use deterministic defenses and matching review strategies', () => {
  const lane = settleInfiltration(readyState, 'build_lane', 'patch_validation', 1, now);
  assert.equal(lane.ready, true);
  if (!lane.ready) return;
  assert.equal(lane.lastExpeditionResult.activity, 'infiltration');
  assert.equal(lane.lastExpeditionResult.outcome, 'victory');
  assert.equal(lane.lastExpeditionResult.strength, SCOUT.strength + 3);
  assert.equal(lane.lastExpeditionResult.defense, INFILTRATION_TARGETS.build_lane.defense);
  assert.equal(lane.infiltrationTrophies, 1);
  assert.deepEqual(lane.lastExpeditionResult.reward, { xp: 10, buildPower: 20, gold: 30 });
  assert.equal(lane.scouts, 2, 'only the one deployed Scout is lost');

  const mismatch = settleInfiltration(readyState, 'release_gate', 'patch_validation', 1, now);
  assert.equal(mismatch.ready, true);
  if (!mismatch.ready) return;
  assert.equal(mismatch.lastExpeditionResult.outcome, 'defeat');
  assert.equal(mismatch.lastExpeditionResult.strength, SCOUT.strength);
  assert.equal(mismatch.infiltrationTrophies, 0);
  assert.deepEqual(mismatch.lastExpeditionResult.reward, { xp: 0, buildPower: 0, gold: 0 });

  const vault = settleInfiltration(readyState, 'artifact_vault', 'artifact_integrity', 3, now);
  assert.equal(vault.ready, true);
  if (vault.ready) {
    assert.equal(vault.lastExpeditionResult.outcome, 'victory');
    assert.equal(vault.lastExpeditionResult.strength, 15);
    assert.equal(vault.infiltrationTrophies, 3);
  }
});

test('infiltration drills enforce valid targets, strategies, training, and shared attempt limits', () => {
  assert.equal(settleInfiltration(readyState, 'outside_target' as never, 'patch_validation', 1, now).ready, false);
  assert.equal(settleInfiltration(readyState, 'build_lane', 'unknown_strategy' as never, 1, now).ready, false);
  assert.equal(settleInfiltration({ ...readyState, trainingUntil: now + 1 }, 'build_lane', 'patch_validation', 1, now).ready, false);
  assert.equal(settleInfiltration({ ...readyState, attemptsToday: 8, attemptDay: '2026-11-02' }, 'build_lane', 'patch_validation', 1, now).ready, false);
  assert.equal(settleInfiltration({ ...readyState, scouts: 0 }, 'build_lane', 'patch_validation', 1, now).ready, false);
});

test('a completed local infiltration saves trophies, losses, rewards, and its daily mission once per action', async () => {
  const original = useGame.getState();
  const guild = {
    id: 'sandbox-guild', type: 'automation_guild' as const, gridX: 5, gridY: 11, level: 1,
    status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
  };
  useGame.setState({
    ...original,
    localMode: true,
    userId: null,
    loaded: true,
    actionPending: false,
    claimPending: false,
    buildings: [...original.buildings, guild],
    scouts: 1,
    scoutTrainingUntil: null,
    expeditionAttemptsToday: 0,
    expeditionDay: '',
    lastExpeditionAt: 0,
    infiltrationTrophies: 0,
    xp: 0,
    buildPower: 100,
    gold: 0,
    dailyMissionProgress: { ...original.dailyMissionProgress, infiltration_drill: 0 },
  });

  const result = await useGame.getState().runInfiltration('build_lane', 'patch_validation', 1);
  assert.equal(result.status, 'victory');
  assert.equal(useGame.getState().lastExpeditionResult?.activity, 'infiltration');
  assert.equal(useGame.getState().infiltrationTrophies, 1);
  assert.equal(useGame.getState().dailyMissionProgress.infiltration_drill, 1);
  assert.equal(useGame.getState().expeditionAttemptsToday, 1);
  assert.equal(useGame.getState().scouts, 0);
  assert.equal(useGame.getState().buildPower, 120);

  useGame.setState(original, true);
});

test('expeditions advance their daily mission on a resolved outcome', async () => {
  const original = useGame.getState();
  const guild = {
    id: 'expedition-guild', type: 'automation_guild' as const, gridX: 5, gridY: 11, level: 1,
    status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
  };
  useGame.setState({
    ...original,
    localMode: true,
    userId: null,
    loaded: true,
    actionPending: false,
    claimPending: false,
    buildings: [...original.buildings, guild],
    scouts: 2,
    scoutTrainingUntil: null,
    expeditionAttemptsToday: 0,
    expeditionDay: '',
    lastExpeditionAt: 0,
    dailyMissionProgress: { ...original.dailyMissionProgress, complete_expedition: 0 },
  });

  const result = await useGame.getState().runExpedition(2);
  assert.equal(result.status, 'victory');
  assert.equal(useGame.getState().dailyMissionProgress.complete_expedition, 1);

  useGame.setState(original, true);
});

test('schema-8 saves migrate to the new daily missions and saved infiltration trophy counter', () => {
  const oldResult = { outcome: 'victory' as const, deployed: 2, survivors: 1, strength: 8, threat: 7, completedAt: now, reward: { xp: 15, buildPower: 35, gold: 80 } };
  const migrated = normalizeSave({ schemaVersion: 8, lastExpeditionResult: oldResult as never });
  assert.equal(migrated.schemaVersion, 10);
  assert.equal(migrated.infiltrationTrophies, 0);
  assert.equal(migrated.dailyMissionProgress.complete_expedition, 0);
  assert.equal(migrated.dailyMissionProgress.infiltration_drill, 0);
  assert.equal(migrated.lastExpeditionResult?.activity, 'expedition');
  assert.equal(DAILY_MISSIONS.infiltration_drill.target, 1);
  assert.equal(BUILDING_CATALOG.automation_guild.unique, true);
});
