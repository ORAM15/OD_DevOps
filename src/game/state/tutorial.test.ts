import assert from 'node:assert/strict';
import test from 'node:test';
import type { BuildingId, ChapterId } from '../content/definitions';
import type { ChapterProgress } from './slice';
import { currentMoment } from '../ui/Mentor';
import { normalizeSave, useGame } from './slice';

const initialState = useGame.getState();

const active = (type: BuildingId, id: string, gridX: number, gridY: number, level = 1) => ({
  id, type, gridX, gridY, level, status: 'active' as const, underConstructionUntil: null, constructionDuration: null,
});

const completeChapter = (): ChapterProgress => ({
  lessonSections: ['image-container', 'dockerfile', 'registry'],
  lessonCompleted: true,
  challengeStep: 3,
  challengeCompleted: true,
  quizAnswers: {},
  quizAttempts: 1,
  quizPassed: true,
  completed: true,
  rewardClaimed: true,
});

/** A village that finished the whole chapter curriculum: HQ 3, all chapters done. */
function curriculumCompleteState(overrides: Record<string, unknown> = {}) {
  const initial = normalizeSave(undefined);
  const chapterProgress = {
    git: completeChapter(),
    cicd: completeChapter(),
    docker: completeChapter(),
  } as Record<ChapterId, ChapterProgress>;
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    buildPower: 500,
    gold: 400,
    elixir: 300,
    missionGitComplete: true,
    missionGitClaimed: true,
    missionCicdComplete: true,
    missionCicdClaimed: true,
    guideStep: 'dockerNext',
    chapterProgress,
    buildings: [
      { ...initial.buildings[0], level: 3 },
      active('git_base', 't-git', 6, 9),
      active('pipeline_workshop', 't-pipe', 10, 6),
      active('docker_yard', 't-docker', 6, 10),
    ],
    ...overrides,
  });
  return useGame.getState();
}

test.afterEach(() => {
  useGame.setState(initialState, true);
});

test('Patch guides the battle path: Barracks, first troop, first search, first battle', () => {
  let state = curriculumCompleteState();
  assert.equal(currentMoment(state).id, 'next:barracks');
  assert.match(currentMoment(state).primary.label, /building catalogue/);

  state = curriculumCompleteState({
    buildings: [
      { ...normalizeSave(undefined).buildings[0], level: 3 },
      active('git_base', 't-git', 6, 9),
      active('pipeline_workshop', 't-pipe', 10, 6),
      active('docker_yard', 't-docker', 6, 10),
      active('barracks', 't-barracks', 10, 10),
    ],
  });
  assert.equal(currentMoment(state).id, 'next:train-troop');
  assert.match(currentMoment(state).primary.label, /Army panel/);

  state = curriculumCompleteState({
    buildings: [
      { ...normalizeSave(undefined).buildings[0], level: 3 },
      active('git_base', 't-git', 6, 9),
      active('pipeline_workshop', 't-pipe', 10, 6),
      active('docker_yard', 't-docker', 6, 10),
      active('barracks', 't-barracks', 10, 10),
    ],
    army: { docker_runner: 1 },
  });
  assert.equal(currentMoment(state).id, 'next:search-opponent');
  assert.match(currentMoment(state).primary.label, /Rivals/);

  state = curriculumCompleteState({
    buildings: [
      { ...normalizeSave(undefined).buildings[0], level: 3 },
      active('git_base', 't-git', 6, 9),
      active('pipeline_workshop', 't-pipe', 10, 6),
      active('docker_yard', 't-docker', 6, 10),
      active('barracks', 't-barracks', 10, 10),
    ],
    army: { docker_runner: 1 },
    hasSearchedOpponent: true,
  });
  assert.equal(currentMoment(state).id, 'next:first-battle');

  state = curriculumCompleteState({
    buildings: [
      { ...normalizeSave(undefined).buildings[0], level: 3 },
      active('git_base', 't-git', 6, 9),
      active('pipeline_workshop', 't-pipe', 10, 6),
      active('docker_yard', 't-docker', 6, 10),
      active('barracks', 't-barracks', 10, 10),
    ],
    army: { docker_runner: 1 },
    hasSearchedOpponent: true,
    battlesWon: 1,
    infiltrationTrophies: 15,
  });
  const complete = currentMoment(state);
  assert.equal(complete.id, 'next:battle-training-complete');
  assert.match(complete.message, /1 battle victory/);
});

test('a finishing Barracks advances the guide step to the battle path', () => {
  const initial = normalizeSave(undefined);
  const now = Date.now();
  useGame.setState({
    ...initial,
    userId: null,
    localMode: true,
    loaded: true,
    guideStep: 'dockerNext',
    buildings: [
      initial.buildings[0],
      { id: 't-barracks', type: 'barracks', gridX: 10, gridY: 10, level: 1, status: 'constructing' as const, underConstructionUntil: now - 1000, constructionDuration: 12_000, builderQueuedAt: null },
    ],
    lastProductionAt: now,
  });
  useGame.getState().tick(now);
  assert.equal(useGame.getState().guideStep, 'battlePath');
  assert.equal(useGame.getState().buildings.find((b) => b.type === 'barracks')?.status, 'active');
});
