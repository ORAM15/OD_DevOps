import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateExpedition, calculateProduction, resolveExpedition, settleExpedition, utcDayKey, type ExpeditionReadiness } from './activities';
import { BUILDING_CATALOG, BUILDING_UPGRADE_RULES, CHAPTERS, CROPS, EXPEDITION_RULES, FARM_RULES, PROCESSING_RECIPES } from '../content/definitions';
import { chooseBuilderAiUpgrade, isPlacementValid, normalizeSave, SAVE_SCHEMA_VERSION, useGame } from './slice';
import { REPOSITORY_FORK_DURATION_MS } from './repositoryFork';
import { CONTAINER_IMAGE_BUILD_MS } from './dockerLifecycle';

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
    schemaVersion: 5,
    buildPower: 123,
    gold: 290,
    elixir: 80,
    lastProductionAt: 12345,
    xp: 430,
    missionGitClaimed: true,
    guideStep: 'gitActive',
    chapterProgress: {
      ...initial.chapterProgress,
      git: { ...initial.chapterProgress.git, lessonSections: [CHAPTERS.git.lessonSections[0].id], quizAttempts: 2 },
    },
    cropInventory: { wheat: 3, berries: 2, herbs: 1 },
    cropSeeds: { wheat: 4, berries: 5, herbs: 6 },
    buildings: [{ ...initial.buildings[0], level: 2 }, git],
  }, initial);

  assert.equal(oldSave.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(oldSave.buildPower, 123);
  assert.equal(oldSave.gold, 290);
  assert.equal(oldSave.elixir, 80);
  assert.equal(oldSave.lastProductionAt, 12345);
  assert.equal(oldSave.xp, 430);
  assert.equal(oldSave.missionGitClaimed, true);
  assert.equal(oldSave.guideStep, 'gitActive');
  assert.deepEqual(oldSave.chapterProgress.git.lessonSections, [CHAPTERS.git.lessonSections[0].id]);
  assert.equal(oldSave.chapterProgress.git.quizAttempts, 2);
  assert.deepEqual(oldSave.cropInventory, { wheat: 3, berries: 2, herbs: 1 });
  assert.deepEqual(oldSave.cropSeeds, { wheat: 4, berries: 5, herbs: 6 });
  assert.equal(oldSave.buildings.find((building) => building.type === 'townhall')?.level, 2);
  assert.deepEqual(
    [oldSave.buildings.find((building) => building.type === 'townhall')?.gridX, oldSave.buildings.find((building) => building.type === 'townhall')?.gridY],
    [8, 8],
    'the legacy headquarters is recentered on the expanded 17 by 17 world',
  );
  assert.deepEqual(
    [oldSave.buildings.find((building) => building.type === 'git_base')?.gridX, oldSave.buildings.find((building) => building.type === 'git_base')?.gridY],
    [8, 11],
    'legacy building coordinates receive the two-tile migration offset',
  );
  assert.equal(oldSave.scouts, 0);
  assert.equal(oldSave.scoutTrainingUntil, null);
  assert.equal(oldSave.lastExpeditionResult, null);
  assert.equal(oldSave.cropSeeds.wheat, 4);
  assert.equal(oldSave.farmPlots.length, FARM_RULES.plotCount);
  assert.equal(oldSave.cropHarvests, 0);
  assert.ok('automation_guild' in BUILDING_CATALOG);

  const gitAt = { ...git, gridX: 10, gridY: 12 };
  const yardAt = { id: 'yard-schema-six', type: 'docker_yard' as const, gridX: 8, gridY: 4, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const schemaSix = normalizeSave({ schemaVersion: 6, buildings: [initial.buildings[0], gitAt, yardAt] }, initial);
  assert.deepEqual([schemaSix.buildings[1].gridX, schemaSix.buildings[1].gridY], [10, 12], 'schema-6 expanded-world coordinates do not receive the legacy offset twice');
  assert.equal(schemaSix.data, 0, 'schema-6 saves receive empty Data because the resource was introduced later');
  assert.equal(schemaSix.containers, 0, 'schema-6 saves receive empty container credits because the resource was introduced later');
  const schemaSeven = normalizeSave({ schemaVersion: 7, data: 120, containers: 2, buildings: [initial.buildings[0], gitAt, yardAt] }, initial);
  assert.deepEqual([schemaSeven.buildings[1].gridX, schemaSeven.buildings[1].gridY], [10, 12], 'schema-7 expanded-world coordinates do not receive the legacy offset twice');
  assert.equal(schemaSeven.data, 120);
  assert.equal(schemaSeven.containers, 2);
  assert.equal(normalizeSave({ schemaVersion: 6, buildings: [initial.buildings[0]] }, initial).data, 0, 'older saves receive empty DevOps balances');

  const migratedAgain = normalizeSave(oldSave, initial);
  assert.deepEqual(migratedAgain.buildings, oldSave.buildings, 'schema version prevents a second coordinate shift');

  const malformed = normalizeSave({ farmPlots: [{}] as never, processingJob: {} as never });
  assert.deepEqual(malformed.farmPlots, Array.from({ length: FARM_RULES.plotCount }, () => null));
  assert.equal(malformed.processingJob, null);
});

test('expanded placement rejects map-edge footprints and coordinates outside the 17 by 17 world', () => {
  const initial = normalizeSave(undefined);
  assert.equal(initial.buildings.find((building) => building.type === 'townhall')?.gridX, 8);
  assert.equal(initial.buildings.find((building) => building.type === 'townhall')?.gridY, 8);
  assert.equal(isPlacementValid(initial.buildings, 0, 8, 'git_base'), false, 'the building footprint cannot cross the west boundary');
  assert.equal(isPlacementValid(initial.buildings, 1, 8, 'git_base'), true);
  assert.equal(isPlacementValid(initial.buildings, 17, 8, 'git_base'), false);
  assert.equal(isPlacementValid(initial.buildings, 8, -1, 'git_base'), false);
});

test('local demo applies and saves the legacy grid migration once while retaining progress and timers', () => {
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
    const oldSave = {
      ...initial,
      schemaVersion: 5,
      buildPower: 321,
      xp: 280,
      lastProductionAt: Date.now(),
      buildings: [
        { ...initial.buildings[0], gridX: 6, gridY: 6, level: 2 },
        { id: 'local-git-old', type: 'git_base' as const, gridX: 6, gridY: 9, level: 1, status: 'constructing' as const, underConstructionUntil: Date.now() + 5_000, constructionDuration: 15_000 },
      ],
    };
    values.set('clashing-devtools-village-v1', JSON.stringify(oldSave));

    useGame.getState().initDemo();
    const migrated = useGame.getState();
    assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION);
    assert.equal(migrated.buildPower, 321);
    assert.equal(migrated.xp, 280);
    assert.deepEqual([migrated.buildings[0].gridX, migrated.buildings[0].gridY, migrated.buildings[0].level], [8, 8, 2]);
    assert.deepEqual([migrated.buildings[1].gridX, migrated.buildings[1].gridY], [8, 11]);
    assert.equal(migrated.buildings[1].underConstructionUntil, oldSave.buildings[1].underConstructionUntil);

    const committed = JSON.parse(values.get('clashing-devtools-village-v1')!) as typeof oldSave;
    assert.equal(committed.schemaVersion, SAVE_SCHEMA_VERSION);
    assert.deepEqual([committed.buildings[1].gridX, committed.buildings[1].gridY], [8, 11]);
    useGame.getState().initDemo();
    assert.deepEqual([useGame.getState().buildings[1].gridX, useGame.getState().buildings[1].gridY], [8, 11]);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('fresh placement rejects an occupied tile and charges a valid first build once', () => {
  const initial = normalizeSave(undefined);
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false });
  useGame.getState().advanceIntro();
  assert.equal(useGame.getState().buildPower, 500);
  assert.equal(useGame.getState().beginPlacingBuilding('git_base'), null);
  useGame.getState().placeBuilding(8, 8);
  assert.equal(useGame.getState().buildPower, 500);
  assert.equal(useGame.getState().buildings.length, 1);
  assert.equal(isPlacementValid(useGame.getState().buildings, 8, 8, 'git_base'), false);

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

test('daily missions track real village actions, grant rewards once, and reset at the next UTC day', async () => {
  const initial = normalizeSave(undefined);
  const now = timestamp;
  const nextDay = Date.UTC(2026, 9, 13, 0);
  const farm = { id: 'daily-farm', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const construction = { id: 'daily-git', type: 'git_base' as const, gridX: 4, gridY: 4, level: 1, status: 'constructing' as const, underConstructionUntil: now + 1_000, constructionDuration: 1_000 };
  useGame.setState({
    ...initial,
    localMode: true,
    loaded: true,
    userId: null,
    actionPending: false,
    claimPending: false,
    buildings: [...initial.buildings, farm, construction],
    farmPlots: Array.from({ length: FARM_RULES.plotCount }, () => ({ cropId: 'wheat' as const, plantedAt: now - CROPS.wheat.growthMs, readyAt: now })),
    dailyMissionDay: utcDayKey(now),
    dailyMissionProgress: { ...initial.dailyMissionProgress, harvest_crops: 0, fulfill_order: 0, finish_construction: 0, upgrade_building: 0, fork_repository: 0, run_container: 0 },
    dailyMissionClaimed: [],
    lastProductionAt: now,
  });

  useGame.getState().tick(now + 1_000);
  assert.equal(useGame.getState().dailyMissionProgress.finish_construction, 1);
  for (let plot = 0; plot < FARM_RULES.plotCount; plot += 1) assert.match(useGame.getState().harvestCrop(plot, now + 1_000) ?? '', /Harvested/);
  assert.equal(useGame.getState().dailyMissionProgress.harvest_crops, 3);
  assert.match(useGame.getState().fulfillOrder('wheat_dispatch', now + 1_000) ?? '', /Order fulfilled/);
  assert.equal(useGame.getState().dailyMissionProgress.fulfill_order, 1);

  const beforeRewards = { buildPower: useGame.getState().buildPower, gold: useGame.getState().gold, xp: useGame.getState().xp };
  assert.equal(await useGame.getState().claimDailyMission('harvest_crops', now + 1_000), true);
  assert.equal(await useGame.getState().claimDailyMission('fulfill_order', now + 1_000), true);
  assert.equal(await useGame.getState().claimDailyMission('finish_construction', now + 1_000), true);
  assert.equal(await useGame.getState().claimDailyMission('harvest_crops', now + 1_000), false);
  assert.equal(useGame.getState().buildPower, beforeRewards.buildPower + 300);
  assert.equal(useGame.getState().gold, beforeRewards.gold + 50);
  assert.equal(useGame.getState().xp, beforeRewards.xp + 50);

  useGame.getState().tick(nextDay);
  assert.equal(useGame.getState().dailyMissionDay, utcDayKey(nextDay));
  assert.deepEqual(useGame.getState().dailyMissionProgress, { ...initial.dailyMissionProgress, harvest_crops: 0, fulfill_order: 0, finish_construction: 0, upgrade_building: 0, fork_repository: 0, run_container: 0 });
  assert.deepEqual(useGame.getState().dailyMissionClaimed, []);
});

test('repository fork simulation requires its timer, awards once, and advances the daily mission', async () => {
  const initial = normalizeSave(undefined);
  const now = timestamp;
  useGame.setState({
    ...initial,
    localMode: true,
    loaded: true,
    userId: null,
    actionPending: false,
    claimPending: false,
    buildings: [...initial.buildings, { id: 'git-base-repository-test', type: 'git_base' as const, gridX: 8, gridY: 11, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null }],
    chapterProgress: { ...initial.chapterProgress, git: { ...initial.chapterProgress.git, completed: true, rewardClaimed: true } },
    data: 25,
    dailyMissionDay: utcDayKey(now),
    dailyMissionProgress: { ...initial.dailyMissionProgress, harvest_crops: 0, fulfill_order: 0, finish_construction: 0, upgrade_building: 0, fork_repository: 0, run_container: 0 },
    activeRepositoryFork: null,
    forkedRepositories: [],
    lastProductionAt: now,
  });
  assert.match(useGame.getState().startRepositoryFork('web_starter', now), /No GitHub request was made/);
  assert.equal(await useGame.getState().completeRepositoryFork('web_starter', now + REPOSITORY_FORK_DURATION_MS - 1), false);
  assert.equal(useGame.getState().data, 15, 'the fork reserves its Data cost when the operation starts');
  const before = { buildPower: useGame.getState().buildPower, xp: useGame.getState().xp };
  assert.equal(await useGame.getState().completeRepositoryFork('web_starter', now + REPOSITORY_FORK_DURATION_MS), true);
  assert.equal(useGame.getState().buildPower, before.buildPower + 75);
  assert.equal(useGame.getState().data, 35, 'a completed fork grants its configured Data reward');
  assert.equal(useGame.getState().xp, before.xp + 15);
  assert.equal(useGame.getState().dailyMissionProgress.fork_repository, 1);
  assert.deepEqual(useGame.getState().forkedRepositories, ['web_starter']);
  assert.match(useGame.getState().startRepositoryFork('web_starter', now + 20_000), /already been forked/);
  assert.equal(await useGame.getState().completeRepositoryFork('web_starter', now + 20_000), false);
});

test('Docker Yard builds a training image, runs it once per instance, and stops it without a daemon', async () => {
  const initial = normalizeSave(undefined);
  const now = timestamp;
  const yard = { id: 'docker-yard-test', type: 'docker_yard' as const, gridX: 8, gridY: 3, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({
    ...initial,
    localMode: true,
    loaded: true,
    userId: null,
    actionPending: false,
    claimPending: false,
    buildings: [...initial.buildings, yard],
    buildPower: 100,
    gold: 100,
    lastProductionAt: now,
    activeContainerImageBuild: null,
    containerImages: [],
    runningContainers: [],
    dailyMissionDay: utcDayKey(now),
    dailyMissionProgress: { ...initial.dailyMissionProgress, harvest_crops: 0, fulfill_order: 0, finish_construction: 0, upgrade_building: 0, fork_repository: 0, run_container: 0 },
  });
  assert.match(useGame.getState().startContainerImageBuild('web_service', now), /No Docker daemon was contacted/);
  assert.equal(useGame.getState().buildPower, 70);
  assert.equal(useGame.getState().gold, 75);
  assert.equal(await useGame.getState().completeContainerImageBuild('web_service', now + CONTAINER_IMAGE_BUILD_MS - 1), false);
  assert.equal(await useGame.getState().completeContainerImageBuild('web_service', now + CONTAINER_IMAGE_BUILD_MS), true);
  assert.deepEqual(useGame.getState().containerImages, ['web_service']);
  assert.equal(useGame.getState().containers, 1, 'a completed image build grants one deployment credit');
  assert.match(useGame.getState().runContainer('web_service', now + CONTAINER_IMAGE_BUILD_MS), /is running/);
  assert.equal(useGame.getState().containers, 0, 'running a container spends its deployment credit');
  assert.equal(useGame.getState().dailyMissionProgress.run_container, 1);
  assert.match(useGame.getState().runContainer('web_service', now + CONTAINER_IMAGE_BUILD_MS), /already running/);
  assert.match(useGame.getState().stopContainer('web_service'), /stopped/);
  assert.match(useGame.getState().runContainer('web_service', now + CONTAINER_IMAGE_BUILD_MS + 1), /No Containers deployment credits/);
  assert.match(useGame.getState().stopContainer('web_service'), /not running/);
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

test('building upgrades occupy builders, complete on timers, and change production and farm speed', () => {
  const initial = normalizeSave(undefined);
  const now = Date.now();
  const mine = { id: 'mine-upgrade', type: 'gold_mine' as const, gridX: 3, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const farm = { id: 'farm-upgrade', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, buildings: [...initial.buildings, mine, farm], buildPower: 80, gold: 160, lastProductionAt: now });
  assert.match(useGame.getState().upgradeBuilding(mine.id) ?? '', /upgrade to level 2 started/);
  assert.equal(useGame.getState().gold, 80);
  assert.equal(useGame.getState().buildings.find((building) => building.id === mine.id)?.level, 1);
  useGame.getState().tick(useGame.getState().buildings.find((building) => building.id === mine.id)!.underConstructionUntil!);
  assert.equal(useGame.getState().buildings.find((building) => building.id === mine.id)?.level, 2);
  assert.equal(calculateProduction(useGame.getState().buildings, 0, 0, now, now + 1_000).rates.gold, 2);
  assert.match(useGame.getState().upgradeBuilding(farm.id) ?? '', /upgrade to level 2 started/);
  assert.equal(useGame.getState().buildPower, 0);
  const farmFinish = useGame.getState().buildings.find((building) => building.id === farm.id)!.underConstructionUntil!;
  useGame.getState().tick(farmFinish);
  assert.equal(useGame.getState().buildings.find((building) => building.id === farm.id)?.level, 2);
  assert.match(useGame.getState().plantCrop(0, 'wheat', farmFinish) ?? '', /ready in 6 seconds/);
});

test('builder queue starts the oldest order when a builder becomes free', () => {
  const initial = normalizeSave(undefined);
  const now = Date.now();
  const mine = { id: 'queue-mine', type: 'gold_mine' as const, gridX: 3, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const farm = { id: 'queue-farm', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, builderCount: 1, buildings: [...initial.buildings, mine, farm], buildPower: 80, gold: 160, lastProductionAt: now });
  assert.match(useGame.getState().upgradeBuilding(mine.id) ?? '', /started/);
  assert.match(useGame.getState().upgradeBuilding(farm.id) ?? '', /builder queue/);
  assert.equal(useGame.getState().buildings.filter((building) => building.status === 'constructing').length, 1);
  assert.equal(useGame.getState().buildings.find((building) => building.id === farm.id)?.status, 'queued');
  assert.equal(useGame.getState().gold, 0);
  useGame.getState().tick(useGame.getState().buildings.find((building) => building.id === mine.id)!.underConstructionUntil!);
  assert.equal(useGame.getState().buildings.find((building) => building.id === mine.id)?.level, 2);
  assert.equal(useGame.getState().buildings.find((building) => building.id === farm.id)?.status, 'constructing');
  assert.equal(useGame.getState().buildings.filter((building) => building.status === 'queued').length, 0);
});

test('new construction waits in the queue without taking a builder or losing its reserved tile', () => {
  const initial = normalizeSave(undefined);
  const now = Date.now();
  const busyMine = { id: 'busy-mine', type: 'gold_mine' as const, gridX: 2, gridY: 13, level: 1, status: 'constructing' as const, underConstructionUntil: now + 2_000, constructionDuration: 5_000 };
  const busyFarm = { id: 'busy-farm', type: 'crop_farm' as const, gridX: 13, gridY: 8, level: 1, status: 'constructing' as const, underConstructionUntil: now + 4_000, constructionDuration: 6_000 };
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, builderCount: 2, buildings: [...initial.buildings, busyMine, busyFarm], buildPower: 500, placing: 'git_base', guideStep: 'placeGit', lastProductionAt: now });
  useGame.getState().placeBuilding(2, 2);
  const queued = useGame.getState().buildings.find((building) => building.type === 'git_base');
  assert.equal(queued?.status, 'queued');
  assert.equal(queued?.underConstructionUntil, null);
  assert.equal(useGame.getState().buildPower, 450);
  assert.equal(isPlacementValid(useGame.getState().buildings, 2, 2, 'git_base'), false);
  const queueStart = busyFarm.underConstructionUntil!;
  useGame.getState().tick(queueStart);
  const started = useGame.getState().buildings.find((building) => building.type === 'git_base');
  assert.equal(started?.status, 'constructing');
  assert.equal(started?.underConstructionUntil, queueStart + BUILDING_CATALOG.git_base.constructionMs);
});

test('Builder AI chooses deterministic explainable upgrades and respects its selected priority', () => {
  const initial = normalizeSave(undefined);
  const now = Date.now();
  const mine = { id: 'ai-mine', type: 'gold_mine' as const, gridX: 3, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  const farm = { id: 'ai-farm', type: 'crop_farm' as const, gridX: 11, gridY: 6, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null };
  assert.equal(chooseBuilderAiUpgrade([farm, mine], 1_000, 1_000, 'resource')?.building.id, mine.id);
  assert.equal(chooseBuilderAiUpgrade([{ ...mine, level: 2 }, farm], 1_000, 1_000, 'level')?.building.id, farm.id);
  useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false, builderCount: 1, buildings: [...initial.buildings, mine, farm], buildPower: 80, gold: 160, lastProductionAt: now, builderAiPriority: 'resource' });
  useGame.getState().setBuilderAiEnabled(true);
  assert.equal(useGame.getState().buildings.find((building) => building.id === mine.id)?.pendingUpgradeLevel, 2);
  assert.equal(useGame.getState().buildPower, 40);
  assert.ok(useGame.getState().gold >= 80 && useGame.getState().gold < 81);
  assert.match(useGame.getState().builderActivityLog.at(-1) ?? '', /selected Gold Mine level 2: improves village resource production/);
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
