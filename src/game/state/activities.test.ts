import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateExpedition, calculateProduction, resolveExpedition, settleExpedition, utcDayKey, type ExpeditionReadiness } from './activities';
import { BUILDING_CATALOG, CROPS, EXPEDITION_RULES, FARM_RULES, PROCESSING_RECIPES } from '../content/definitions';
import { isPlacementValid, normalizeSave, SAVE_SCHEMA_VERSION, useGame } from './slice';

const timestamp = Date.UTC(2026, 9, 12, 12);
const readyState: ExpeditionReadiness = {
  guildOnline: true,
  scouts: 2,
  trainingUntil: null,
  lastExpeditionAt: 0,
  attemptsToday: 0,
  attemptDay: utcDayKey(timestamp),
};

test('production accrues after construction and respects the active storage cap', () => {
  const result = calculateProduction([
    { type: 'gold_mine', level: 1, status: 'active', underConstructionUntil: null },
    { type: 'gold_storage', level: 1, status: 'active', underConstructionUntil: null },
  ], 1_490, 0, timestamp, timestamp + 20_000);

  assert.equal(result.rates.gold, 1);
  assert.equal(result.caps.gold, 1_500);
  assert.equal(result.gold, 1_500);
});

test('a producer still under construction contributes nothing before its finish time', () => {
  const result = calculateProduction([
    { type: 'elixir_collector', level: 1, status: 'constructing', underConstructionUntil: timestamp + 10_000 },
  ], 0, 25, timestamp, timestamp + 5_000);

  assert.equal(result.rates.elixir, 0);
  assert.equal(result.elixir, 25);
});

test('a storage building begins raising the cap as soon as its saved construction time ends', () => {
  const finishedAt = timestamp + 9_000;
  const result = calculateProduction([
    { type: 'gold_mine', level: 1, status: 'active', underConstructionUntil: null },
    { type: 'gold_storage', level: 1, status: 'constructing', underConstructionUntil: finishedAt },
  ], 500, 0, timestamp, timestamp + 10_000);

  assert.equal(result.caps.gold, 1_500);
  assert.equal(result.gold, 501);
});

test('offline production accrues only within the four-hour window', () => {
  const started = timestamp - 10 * 60 * 60 * 1000;
  const storage = Array.from({ length: 16 }, () => ({ type: 'gold_storage', level: 1, status: 'active' as const, underConstructionUntil: null }));
  const result = calculateProduction([
    { type: 'gold_mine', level: 1, status: 'active', underConstructionUntil: null },
    ...storage,
  ], 0, 0, started, timestamp);

  assert.equal(result.caps.gold, 16_500);
  assert.equal(result.gold, 14_400);
});

test('a future production timestamp does not subtract resources after a clock rollback', () => {
  const result = calculateProduction([
    { type: 'gold_mine', level: 1, status: 'active', underConstructionUntil: null },
  ], 100, 50, timestamp + 60_000, timestamp);

  assert.equal(result.gold, 100);
  assert.equal(result.elixir, 50);
});

test('expedition gates require a training guild, trained units, and a valid deployment', () => {
  const reason = (gate: ReturnType<typeof evaluateExpedition>) => gate.ready === false ? gate.reason : null;
  assert.equal(reason(evaluateExpedition({ ...readyState, guildOnline: false }, 1, timestamp)), 'guild');
  assert.equal(reason(evaluateExpedition({ ...readyState, trainingUntil: timestamp + 1 }, 1, timestamp)), 'training');
  assert.equal(reason(evaluateExpedition({ ...readyState, scouts: 0 }, 1, timestamp)), 'army');
  assert.equal(reason(evaluateExpedition(readyState, 3, timestamp)), 'deployment');
  assert.equal(evaluateExpedition(readyState, 2, timestamp).ready, true);
});

test('expedition attempts have a cooldown and a UTC daily limit that resets on a new day', () => {
  const reason = (gate: ReturnType<typeof evaluateExpedition>) => gate.ready === false ? gate.reason : null;
  assert.equal(reason(evaluateExpedition({ ...readyState, lastExpeditionAt: timestamp - 10_000 }, 1, timestamp)), 'cooldown');
  assert.equal(reason(evaluateExpedition({ ...readyState, attemptsToday: 8 }, 1, timestamp)), 'daily-limit');

  const tomorrow = timestamp + 24 * 60 * 60 * 1000;
  const nextDay = evaluateExpedition({ ...readyState, attemptsToday: 8 }, 1, tomorrow);
  assert.equal(nextDay.ready, true);
  if (nextDay.ready) assert.equal(nextDay.attemptsToday, 0);
});

test('expedition result depends on deployed Scout strength and applies losses', () => {
  assert.deepEqual(resolveExpedition(1), { won: false, strength: 4, threat: 7, losses: 1 });
  assert.deepEqual(resolveExpedition(2), { won: true, strength: 8, threat: 7, losses: 1 });
  assert.deepEqual(resolveExpedition(3), { won: true, strength: 12, threat: 7, losses: 2 });
});

test('expedition success grants only capped Gold and the configured XP and BuildPower', () => {
  const success = settleExpedition({ ...readyState, scouts: 2, xp: 10, buildPower: 20, gold: 490, goldCap: 500, expeditionCompletions: 0 }, 2, timestamp);
  assert.equal(success.ready, true);
  if (success.ready) {
    assert.deepEqual(success.lastExpeditionResult.reward, { xp: 15, buildPower: 35, gold: 10 });
    assert.equal(success.xp, 25);
    assert.equal(success.buildPower, 55);
    assert.equal(success.gold, 500);
    assert.equal(success.scouts, 1);
  }
  assert.equal(EXPEDITION_RULES.attemptsPerUtcDay, 8);
});

test('schema migration preserves legacy progress and initializes the optional activity', () => {
  const initial = normalizeSave(undefined);
  const git = { id: 'git-old', type: 'git_base' as const, gridX: 6, gridY: 9, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const oldSave = normalizeSave({
    schemaVersion: 3,
    buildPower: 123,
    xp: 430,
    missionGitClaimed: true,
    buildings: [{ ...initial.buildings[0], level: 2 }, git],
  }, initial);

  assert.equal(oldSave.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(oldSave.buildPower, 123);
  assert.equal(oldSave.xp, 430);
  assert.equal(oldSave.missionGitClaimed, true);
  assert.equal(oldSave.buildings.find((building) => building.type === 'townhall')?.level, 2);
  assert.equal(oldSave.scouts, 0);
  assert.equal(oldSave.scoutTrainingUntil, null);
  assert.equal(oldSave.lastExpeditionResult, null);
  assert.equal(oldSave.cropSeeds.wheat, FARM_RULES.starterSeedsPerCrop);
  assert.equal(oldSave.farmPlots.length, FARM_RULES.plotCount);
  assert.equal(oldSave.cropHarvests, 0);
  assert.ok('automation_guild' in BUILDING_CATALOG);

  const malformed = normalizeSave({ farmPlots: [{}] as never, processingJob: {} as never });
  assert.deepEqual(malformed.farmPlots, Array.from({ length: FARM_RULES.plotCount }, () => null));
  assert.equal(malformed.processingJob, null);
});

test('fresh placement rejects an occupied tile and charges a valid first build once', () => {
  const initial = normalizeSave(undefined);
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false });
  useGame.getState().advanceIntro();
  assert.equal(useGame.getState().buildPower, 500);
  assert.equal(useGame.getState().beginPlacingBuilding('git_base'), null);
  useGame.getState().placeBuilding(6, 6);
  assert.equal(useGame.getState().buildPower, 500);
  assert.equal(useGame.getState().buildings.length, 1);
  assert.equal(isPlacementValid(useGame.getState().buildings, 6, 6, 'git_base'), false);

  useGame.getState().placeBuilding(6, 9);
  assert.equal(useGame.getState().buildPower, 450);
  assert.equal(useGame.getState().buildings.filter((building) => building.type === 'git_base').length, 1);
  useGame.getState().placeBuilding(6, 9);
  assert.equal(useGame.getState().buildPower, 450);
});

test('farm crops persist across reload, return starter seeds, and repeatable orders consume goods once', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } },
  });
  try {
    const initial = normalizeSave(undefined);
    const farm = { id: 'farm-test', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
    const now = Date.now();
    useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, farm], lastProductionAt: now });
    for (let plot = 0; plot < FARM_RULES.plotCount; plot += 1) assert.match(useGame.getState().plantCrop(plot, 'wheat', now) ?? '', /planted/);
    assert.match(useGame.getState().harvestCrop(0, now) ?? '', /still growing/);
    useGame.getState().initDemo();
    assert.equal(useGame.getState().farmPlots.filter(Boolean).length, 3);

    for (let plot = 0; plot < FARM_RULES.plotCount; plot += 1) assert.match(useGame.getState().harvestCrop(plot, now + CROPS.wheat.growthMs) ?? '', /Harvested 4 wheat/);
    assert.equal(useGame.getState().cropInventory.wheat, 12);
    assert.equal(useGame.getState().cropSeeds.wheat, FARM_RULES.starterSeedsPerCrop);
    const beforePower = useGame.getState().buildPower;
    assert.match(useGame.getState().fulfillOrder('wheat_dispatch', now + CROPS.wheat.growthMs) ?? '', /Order fulfilled/);
    assert.equal(useGame.getState().buildPower, beforePower + 25);
    assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 1);
    assert.match(useGame.getState().fulfillOrder('wheat_dispatch', now + CROPS.wheat.growthMs) ?? '', /12 more wheat/);
    assert.equal(useGame.getState().buildPower, beforePower + 25);
    useGame.getState().initDemo();
    assert.equal(useGame.getState().cropInventory.wheat, 0);
    assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 1);
    assert.equal(useGame.getState().buildPower, beforePower + 25);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('orders keep delivered goods when Gold storage cannot hold the full reward', () => {
  const initial = normalizeSave(undefined);
  useGame.setState({
    ...initial,
    localMode: true,
    loaded: true,
    userId: null,
    actionPending: false,
    claimPending: false,
    gold: 490,
    buildPower: 90,
    cropInventory: { wheat: 12, berries: 0, herbs: 0 },
    lastProductionAt: timestamp,
  });
  assert.match(useGame.getState().fulfillOrder('wheat_dispatch', timestamp) ?? '', /free 15 more Gold storage/);
  assert.equal(useGame.getState().cropInventory.wheat, 12);
  assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 0);
  assert.equal(useGame.getState().buildPower, 90);
  assert.equal(useGame.getState().gold, 490);
});

test('processing consumes crop inputs once, completes from timestamps, and produces sellable goods', () => {
  const initial = normalizeSave(undefined);
  const workshop = { id: 'workshop-test', type: 'processing_workshop' as const, gridX: 0, gridY: 9, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const now = Date.now();
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, workshop], cropInventory: { wheat: 6, berries: 0, herbs: 0 }, lastProductionAt: now, gold: 400 });
  assert.match(useGame.getState().startProcessing('flour', now) ?? '', /started/);
  assert.equal(useGame.getState().cropInventory.wheat, 3);
  const readyAt = useGame.getState().processingJob!.readyAt;
  assert.match(useGame.getState().collectProcessed(now) ?? '', /still processing/);
  assert.match(useGame.getState().collectProcessed(readyAt) ?? '', /Collected 1 flour/);
  assert.equal(useGame.getState().processedInventory.flour, 1);
  assert.match(useGame.getState().collectProcessed(readyAt) ?? '', /no finished product/);
  assert.match(useGame.getState().sellProduct('flour', 1, readyAt) ?? '', /Sold 1 flour for 30 Gold/);
  assert.equal(useGame.getState().processedInventory.flour, 0);
  assert.equal(useGame.getState().gold, 430);
  assert.equal(PROCESSING_RECIPES.flour.durationMs, 10_000);
});

test('building upgrades spend once and change resource production and farm speed', () => {
  const initial = normalizeSave(undefined);
  const mine = { id: 'mine-upgrade', type: 'gold_mine' as const, gridX: 3, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const farm = { id: 'farm-upgrade', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, mine, farm], buildPower: 80, gold: 160 });
  assert.match(useGame.getState().upgradeBuilding(mine.id) ?? '', /level 2/);
  assert.equal(useGame.getState().gold, 80);
  assert.equal(calculateProduction(useGame.getState().buildings, 0, 0, timestamp, timestamp + 1_000).rates.gold, 2);
  assert.match(useGame.getState().upgradeBuilding(farm.id) ?? '', /level 2/);
  assert.equal(useGame.getState().buildPower, 0);
  assert.match(useGame.getState().plantCrop(0, 'wheat', timestamp) ?? '', /ready in 6 seconds/);
});

test('local Scout training charges once and completes from its saved finish timestamp', async () => {
  const initial = normalizeSave(undefined);
  const guild = { id: 'guild-test', type: 'automation_guild' as const, gridX: 3, gridY: 9, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, guild], elixir: 30, scouts: 0, scoutTrainingUntil: null });

  assert.equal(await useGame.getState().trainScout(), null);
  const trainingUntil = useGame.getState().scoutTrainingUntil;
  assert.equal(useGame.getState().elixir, 0);
  assert.ok(trainingUntil && trainingUntil > Date.now());
  assert.match((await useGame.getState().trainScout()) ?? '', /already training/);
  assert.equal(useGame.getState().elixir, 0);

  useGame.setState({ scoutTrainingUntil: Date.now() - 1 });
  useGame.getState().tick();
  assert.equal(useGame.getState().scouts, 1);
  assert.equal(useGame.getState().scoutTrainingUntil, null);
  useGame.getState().tick();
  assert.equal(useGame.getState().scouts, 1);
});

test('local demo reload preserves a training timer and prevents a claimed reward from being granted again', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    },
  });
  try {
    const initial = normalizeSave(undefined);
    const guild = { id: 'guild-save', type: 'automation_guild' as const, gridX: 3, gridY: 9, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
    useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, guild], elixir: 90, missionGitComplete: true });
    assert.equal(await useGame.getState().claimGitMission(), true);
    assert.equal(await useGame.getState().trainScout(), null);
    const savedUntil = useGame.getState().scoutTrainingUntil;
    const savedPower = useGame.getState().buildPower;
    useGame.getState().initDemo();
    assert.equal(useGame.getState().scoutTrainingUntil, savedUntil);
    assert.equal(useGame.getState().buildPower, savedPower);
    assert.equal(useGame.getState().missionGitClaimed, true);
    assert.equal(await useGame.getState().claimGitMission(), false);
    assert.equal(useGame.getState().buildPower, savedPower);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('local expedition losses grant nothing and repeat victory clicks cannot duplicate rewards', async () => {
  const initial = normalizeSave(undefined);
  const guild = { id: 'guild-test', type: 'automation_guild' as const, gridX: 3, gridY: 9, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, guild], scouts: 1, lastExpeditionAt: 0, expeditionAttemptsToday: 0, expeditionDay: '', xp: 0, buildPower: 0, gold: 0 });

  const failed = await useGame.getState().runExpedition(1);
  assert.equal(failed.status, 'defeat');
  assert.equal(useGame.getState().xp, 0);
  assert.equal(useGame.getState().buildPower, 0);
  assert.equal(useGame.getState().scouts, 0);
  assert.equal((await useGame.getState().runExpedition(1)).status, 'blocked');

  useGame.setState({ scouts: 2, lastExpeditionAt: Date.now() - EXPEDITION_RULES.cooldownMs - 1, expeditionAttemptsToday: 1, expeditionDay: utcDayKey(Date.now()) });
  const victory = await useGame.getState().runExpedition(2);
  assert.equal(victory.status, 'victory');
  assert.equal(useGame.getState().xp, EXPEDITION_RULES.reward.xp);
  assert.equal(useGame.getState().buildPower, EXPEDITION_RULES.reward.buildPower);
  const retry = await useGame.getState().runExpedition(1);
  assert.equal(retry.status, 'blocked');
  assert.equal(useGame.getState().xp, EXPEDITION_RULES.reward.xp);
  assert.equal(useGame.getState().buildPower, EXPEDITION_RULES.reward.buildPower);
});
