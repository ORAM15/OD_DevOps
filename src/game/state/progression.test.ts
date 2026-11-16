import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_CATALOG, CHAPTERS, CROPS, type BuildingId, type ChapterId } from '../content/definitions';
import { normalizeSave, useGame, chapterRequirements, headquartersLevel } from './slice';
import { currentMoment } from '../ui/Mentor';

const positions: Record<BuildingId, { x: number; y: number }> = {
  git_base: { x: 8, y: 11 },
  gold_mine: { x: 5, y: 8 },
  gold_storage: { x: 11, y: 5 },
  elixir_collector: { x: 5, y: 5 },
  elixir_storage: { x: 11, y: 11 },
  pipeline_workshop: { x: 10, y: 8 },
  docker_yard: { x: 8, y: 4 },
  automation_guild: { x: 5, y: 11 },
  crop_farm: { x: 13, y: 8 },
  processing_workshop: { x: 2, y: 11 },
  barracks: { x: 13, y: 11 },
};

let testNow = 0;

function advance(ms: number) {
  testNow += ms;
  useGame.getState().tick(testNow);
}

async function placeAndFinish(type: BuildingId) {
  const game = useGame.getState();
  assert.equal(game.beginPlacingBuilding(type), null, `${type} placement should be available`);
  const position = positions[type];
  game.placeBuilding(position.x, position.y);
  const building = useGame.getState().buildings.find((item) => item.type === type);
  assert.ok(building, `${type} should be recorded`);
  advance(BUILDING_CATALOG[type].constructionMs);
  assert.equal(useGame.getState().buildings.find((item) => item.type === type)?.status, 'active');
}

async function fulfillWheatOrder() {
  for (let plot = 0; plot < 3; plot += 1) {
    assert.match(useGame.getState().plantCrop(plot, 'wheat', testNow) ?? '', /planted/);
  }
  advance(CROPS.wheat.growthMs);
  for (let plot = 0; plot < 3; plot += 1) {
    assert.match(useGame.getState().harvestCrop(plot, testNow) ?? '', /Harvested 4 wheat/);
  }
  assert.match(useGame.getState().fulfillOrder('wheat_dispatch', testNow) ?? '', /Order fulfilled/);
}

async function finishChapter(chapter: ChapterId) {
  const definition = CHAPTERS[chapter];
  const game = useGame.getState();
  for (const section of definition.lessonSections) assert.equal(game.markLessonSection(chapter, section.id), true);
  for (const step of definition.challengeSteps) {
    const before = useGame.getState().chapterProgress[chapter].challengeStep;
    assert.ok(game.completeChallengeStep(chapter, step.correctChoiceId).length > 0);
    assert.equal(useGame.getState().chapterProgress[chapter].challengeStep, before + 1);
  }
  for (const question of definition.quiz) game.answerQuiz(chapter, question.id, question.correctAnswerId);
  assert.deepEqual(await game.submitQuiz(chapter), { passed: true, score: definition.quiz.length, total: definition.quiz.length, missing: 0 });
  const current = useGame.getState();
  const missing = chapterRequirements({ buildings: current.buildings, chapterProgress: current.chapterProgress, missionGitClaimed: current.missionGitClaimed, missionCicdClaimed: current.missionCicdClaimed }, chapter);
  assert.deepEqual(missing, []);
  assert.equal(await current.claimChapterReward(chapter), true);
  assert.equal(await useGame.getState().claimChapterReward(chapter), false);
}

test('mentor recommends the repeatable farm route when an HQ upgrade lacks resources', () => {
  const initial = normalizeSave(undefined);
  const active = (type: BuildingId, id: string, gridX: number, gridY: number) => ({ id, type, gridX, gridY, level: 1, status: 'active' as const, underConstructionUntil: null, constructionDuration: null });
  const git = CHAPTERS.git;
  useGame.setState({
    ...initial,
    localMode: true,
    loaded: true,
    missionGitComplete: true,
    missionGitClaimed: true,
    buildings: [
      initial.buildings[0],
      active('git_base', 'mentor-git', 6, 9),
      active('gold_mine', 'mentor-mine', 3, 6),
      active('gold_storage', 'mentor-gold-storage', 9, 3),
      active('elixir_collector', 'mentor-collector', 3, 3),
      active('elixir_storage', 'mentor-elixir-storage', 9, 9),
      active('crop_farm', 'mentor-farm', 11, 6),
    ],
    chapterProgress: {
      ...initial.chapterProgress,
      git: { lessonSections: git.lessonSections.map((section) => section.id), lessonCompleted: true, challengeStep: git.challengeSteps.length, challengeCompleted: true, quizAnswers: {}, quizAttempts: 1, quizPassed: true, completed: true, rewardClaimed: true },
    },
    xp: git.headquartersUpgrade!.xp,
    buildPower: 0,
    gold: 0,
    elixir: 150,
  });

  const moment = currentMoment(useGame.getState());
  assert.equal(moment.primary.label, 'Open farm & repeatable orders');
  assert.match(moment.message, /300 BuildPower/);
  assert.match(moment.message, /200 Gold/);
  assert.match(moment.message, /repeatable BuildPower/);
});

test('fresh local progression funds optional spending, reaches Docker, farms, trains, expeditions, and reloads', async () => {
  const originalDateNow = Date.now;
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const localValues = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => localValues.get(key) ?? null,
      setItem: (key: string, value: string) => { localValues.set(key, value); },
      removeItem: (key: string) => { localValues.delete(key); },
    },
  });
  testNow = Date.UTC(2026, 9, 12, 12);
  Date.now = () => testNow;
  try {
    const initial = normalizeSave(undefined);
    useGame.setState({ ...initial, localMode: true, loaded: true, userId: null, actionPending: false, claimPending: false });
    useGame.getState().advanceIntro();

    await placeAndFinish('git_base');
    assert.equal(useGame.getState().missionGitComplete, true);
    assert.equal(await useGame.getState().claimGitMission(), true);
    assert.equal(await useGame.getState().claimGitMission(), false);

    await placeAndFinish('crop_farm');
    await placeAndFinish('processing_workshop');
    await fulfillWheatOrder();
    await fulfillWheatOrder();
    assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 2);
    assert.equal(useGame.getState().cropInventory.wheat, 0);

    await placeAndFinish('gold_mine');
    await placeAndFinish('gold_storage');
    await placeAndFinish('elixir_collector');
    await placeAndFinish('elixir_storage');
    const beforeProduction = { gold: useGame.getState().gold, elixir: useGame.getState().elixir };
    advance(550_000);
    assert.ok(useGame.getState().gold > beforeProduction.gold, 'Gold Mine should fund the HQ requirements');
    assert.ok(useGame.getState().elixir > beforeProduction.elixir, 'Elixir Collector should fund the HQ requirements');
    await finishChapter('git');
    assert.equal(useGame.getState().data, 100, 'the completed Git chapter funds repository work with Data');
    assert.ok(useGame.getState().xp >= CHAPTERS.git.headquartersUpgrade!.xp);
    assert.equal(await useGame.getState().upgradeHeadquarters(), null);
    assert.equal(headquartersLevel(useGame.getState().buildings), 2);

    await placeAndFinish('pipeline_workshop');
    assert.equal(useGame.getState().missionCicdComplete, true);
    assert.equal(await useGame.getState().claimCicdMission(), true);
    assert.equal(await useGame.getState().claimCicdMission(), false);
    await finishChapter('cicd');
    assert.equal(await useGame.getState().upgradeHeadquarters(), null);
    assert.equal(headquartersLevel(useGame.getState().buildings), 3);

    await placeAndFinish('docker_yard');
    await finishChapter('docker');
    assert.equal(useGame.getState().chapterProgress.docker.rewardClaimed, true);
    assert.ok(useGame.getState().buildPower >= BUILDING_CATALOG.automation_guild.buildPowerCost, 'Repeatable farm orders must leave an achievable route to the Guild after optional processing spend');
    await placeAndFinish('automation_guild');

    assert.equal(await useGame.getState().trainScout(), null);
    advance(12_000);
    assert.equal(useGame.getState().scouts, 1);
    assert.equal(await useGame.getState().trainScout(), null);
    advance(12_000);
    assert.equal(useGame.getState().scouts, 2);

    const before = { xp: useGame.getState().xp, buildPower: useGame.getState().buildPower };
    const expedition = await useGame.getState().runExpedition(2);
    assert.equal(expedition.status, 'victory');
    assert.equal(useGame.getState().xp, before.xp + 15);
    assert.equal(useGame.getState().buildPower, before.buildPower + 35);
    assert.equal(useGame.getState().scouts, 1);
    assert.equal(useGame.getState().lastExpeditionResult?.outcome, 'victory');

    for (let plot = 0; plot < 3; plot += 1) assert.match(useGame.getState().plantCrop(plot, 'berries', testNow) ?? '', /planted/);
    const savedReadyAt = useGame.getState().farmPlots[0]?.readyAt;
    useGame.getState().initDemo();
    assert.equal(headquartersLevel(useGame.getState().buildings), 3);
    assert.equal(useGame.getState().chapterProgress.docker.rewardClaimed, true);
    assert.equal(useGame.getState().missionGitClaimed, true);
    assert.equal(useGame.getState().missionCicdClaimed, true);
    assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 2);
    assert.equal(useGame.getState().expeditionCompletions, 1);
    assert.equal(useGame.getState().farmPlots[0]?.readyAt, savedReadyAt);

    advance(CROPS.berries.growthMs);
    for (let plot = 0; plot < 3; plot += 1) assert.match(useGame.getState().harvestCrop(plot, testNow) ?? '', /Harvested 3 berries/);
    assert.match(useGame.getState().fulfillOrder('berry_basket', testNow) ?? '', /Order fulfilled/);
    await fulfillWheatOrder();
    assert.equal(useGame.getState().ordersFulfilled.wheat_dispatch, 3);
    assert.equal(useGame.getState().ordersFulfilled.berry_basket, 1);
    assert.equal(useGame.getState().cropInventory.wheat, 0);
  } finally {
    Date.now = originalDateNow;
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
