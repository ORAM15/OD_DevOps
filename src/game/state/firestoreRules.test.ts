import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { normalizeSave } from './slice';

const projectId = 'demo-clashing-devtools';
let environment: RulesTestEnvironment;

before(async () => {
  const rules = await readFile(new URL('../../../firestore.rules', import.meta.url), 'utf8');
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: 8085, rules },
  });
});

beforeEach(async () => {
  await environment.clearFirestore();
});

after(async () => {
  await environment?.cleanup();
});

test('only the authenticated owner can create and read a private game save', async () => {
  const alice = environment.authenticatedContext('alice').firestore();
  const bob = environment.authenticatedContext('bob').firestore();
  const unsigned = environment.unauthenticatedContext().firestore();
  const save = normalizeSave(undefined);

  await assertSucceeds(setDoc(doc(alice, 'slice1_players/alice'), save));
  await assertSucceeds(getDoc(doc(alice, 'slice1_players/alice')));
  await assertFails(getDoc(doc(bob, 'slice1_players/alice')));
  await assertFails(setDoc(doc(bob, 'slice1_players/alice'), save));
  await assertFails(getDoc(doc(unsigned, 'slice1_players/alice')));
  await assertFails(getDocs(collection(alice, 'slice1_players')));
});

test('owner saves enforce bounded resources and a valid saved sandbox operation', async () => {
  const owner = environment.authenticatedContext('alice').firestore();
  const save = normalizeSave({
    infiltrationTrophies: 3,
    dailyMissionProgress: { ...normalizeSave(undefined).dailyMissionProgress, infiltration_drill: 1 },
    lastExpeditionResult: {
      activity: 'infiltration',
      outcome: 'victory',
      targetId: 'artifact_vault',
      targetName: 'Artifact Integrity Vault',
      strategyId: 'artifact_integrity',
      defense: 13,
      trophiesEarned: 3,
      deployed: 3,
      survivors: 1,
      strength: 15,
      threat: 13,
      completedAt: Date.now(),
      reward: { xp: 35, buildPower: 50, gold: 80 },
    },
  });
  await assertSucceeds(setDoc(doc(owner, 'slice1_players/alice'), save));

  const invalidBalance = { ...save, buildPower: 1_000_000_001 };
  await assertFails(setDoc(doc(owner, 'slice1_players/alice'), invalidBalance));
  const invalidTarget = {
    ...save,
    lastExpeditionResult: { ...save.lastExpeditionResult!, activity: 'infiltration', targetId: 'external-host' },
  };
  await assertFails(setDoc(doc(owner, 'slice1_players/alice'), invalidTarget as never));
});
