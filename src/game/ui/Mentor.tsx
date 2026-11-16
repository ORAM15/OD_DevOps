import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, BookOpen, Hammer, X } from 'lucide-react';
import { BUILDING_CATALOG, CHAPTERS, PLAYER_LEVEL_XP_THRESHOLDS, playerLevelForXp, type BuildingId, type ChapterId } from '@/src/game/content/definitions';
import { CICD_MISSION_REWARD, GIT_MISSION_REWARD, chapterAccessRequirement, headquartersLevel, useGame, type QuizResult, type SliceBuilding } from '@/src/game/state/slice';
import type { LastOperationSummary } from '@/src/game/state/activities';
import type { GameOverlay, LearningTab, OpenLearning } from '@/src/game/ui/overlay';

type MentorIntent =
  | { kind: 'start-sprint' }
  | { kind: 'open-learning'; chapter: ChapterId; tab: LearningTab }
  | { kind: 'open-buildings' }
  | { kind: 'open-economy' }
  | { kind: 'open-expedition' }
  | { kind: 'open-army' }
  | { kind: 'open-opponents' }
  | { kind: 'claim-git' }
  | { kind: 'claim-cicd' }
  | { kind: 'claim-chapter'; chapter: ChapterId }
  | { kind: 'upgrade-headquarters' }
  | { kind: 'select-building'; buildingType: BuildingId }
  | { kind: 'dismiss' };

interface MentorMoment {
  id: string;
  title: string;
  message: string;
  required?: boolean;
  primary: { label: string; intent: MentorIntent };
  secondary?: { label: string; intent: MentorIntent };
  welcomeKey?: string;
  celebration?: {
    level: number;
    xp: number;
    previousXp: number;
    buildPowerCost: number;
    goldCost: number;
    elixirCost: number;
    unlocks: string[];
    chapter: ChapterId | null;
  };
}

type GameSnapshot = ReturnType<typeof useGame.getState>;
type StateEvent =
  | { id: string; kind: 'sprint-started' }
  | { id: string; kind: 'building-complete'; building: SliceBuilding }
  | { id: string; kind: 'scout-trained' }
  | { id: string; kind: 'troop-trained'; armyTotal: number }
  | { id: string; kind: 'opponent-searched' }
  | { id: string; kind: 'battle-won'; battlesWon: number; trophies: number }
  | { id: string; kind: 'expedition'; result: LastOperationSummary }
  | { id: string; kind: 'lesson-complete'; chapter: ChapterId }
  | { id: string; kind: 'challenge-complete'; chapter: ChapterId }
  | { id: string; kind: 'quiz-pass'; chapter: ChapterId; result: QuizResult }
  | { id: string; kind: 'quiz-fail'; chapter: ChapterId; result: QuizResult }
  | { id: string; kind: 'mission-claim'; chapter: 'git' | 'cicd' }
  | { id: string; kind: 'chapter-reward'; chapter: ChapterId }
  | { id: string; kind: 'headquarters-upgrade'; level: number; previousLevel: number; previousXp: number };

function xpProgress(xp: number) {
  const level = playerLevelForXp(xp);
  const previous = PLAYER_LEVEL_XP_THRESHOLDS[level - 1] ?? 0;
  const next = PLAYER_LEVEL_XP_THRESHOLDS[level];
  return { level, previous, next, percent: next ? Math.min(100, Math.max(0, ((xp - previous) / (next - previous)) * 100)) : 100 };
}

function actionForNextStep(state: GameSnapshot): MentorMoment['primary'] {
  const hq = headquartersLevel(state.buildings);
  const git = state.buildings.find((building) => building.type === 'git_base');
  if (!git) return { label: 'Open building catalogue', intent: { kind: 'open-buildings' } };
  if (git.status !== 'active') return { label: 'Inspect the Git Base', intent: { kind: 'select-building', buildingType: 'git_base' } };
  if (!state.missionGitClaimed) return state.missionGitComplete
    ? { label: `Claim +${GIT_MISSION_REWARD} BuildPower`, intent: { kind: 'claim-git' } }
    : { label: 'Inspect the Git Base', intent: { kind: 'select-building', buildingType: 'git_base' } };

  const chapter: ChapterId = hq >= 3 ? 'docker' : hq >= 2 ? 'cicd' : 'git';
  const progress = state.chapterProgress[chapter];
  const building = chapter === 'cicd'
    ? state.buildings.find((item) => item.type === 'pipeline_workshop')
    : chapter === 'docker'
      ? state.buildings.find((item) => item.type === 'docker_yard')
      : null;

  if (chapter === 'cicd' && building?.status === 'active' && !state.missionCicdClaimed && state.missionCicdComplete) {
    return { label: `Claim +${CICD_MISSION_REWARD} BuildPower`, intent: { kind: 'claim-cicd' } };
  }
  if (chapter !== 'git' && (!building || building.status !== 'active')) {
    const buildingType = building && building.type !== 'townhall' ? building.type : null;
    return { label: buildingType ? `Inspect ${BUILDING_CATALOG[buildingType].name}` : 'Open building catalogue', intent: buildingType ? { kind: 'select-building', buildingType } : { kind: 'open-buildings' } };
  }
  if (chapter === 'cicd' && !state.missionCicdClaimed) return state.missionCicdComplete
    ? { label: `Claim +${CICD_MISSION_REWARD} BuildPower`, intent: { kind: 'claim-cicd' } }
    : { label: 'Inspect the Pipeline Workshop', intent: { kind: 'select-building', buildingType: 'pipeline_workshop' } };
  if (!progress.lessonCompleted) return { label: `Open ${CHAPTERS[chapter].title} lesson`, intent: { kind: 'open-learning', chapter, tab: 'lesson' } };
  if (!progress.challengeCompleted) return { label: 'Continue the practical activity', intent: { kind: 'open-learning', chapter, tab: 'challenge' } };
  if (!progress.quizPassed) return { label: 'Open the chapter quiz', intent: { kind: 'open-learning', chapter, tab: 'quiz' } };

  const missingBuilding = CHAPTERS[chapter].requiredBuildings.find((type) => !state.buildings.some((item) => item.type === type && item.status === 'active'));
  if (missingBuilding) return { label: `Build ${BUILDING_CATALOG[missingBuilding].name}`, intent: { kind: 'open-buildings' } };
  if (!progress.rewardClaimed) return { label: `Claim ${CHAPTERS[chapter].title} reward`, intent: { kind: 'claim-chapter', chapter } };
  if (chapter !== 'docker') return { label: 'Upgrade the headquarters', intent: { kind: 'upgrade-headquarters' } };
  return state.buildings.some((building) => building.type === 'automation_guild' && building.status === 'active')
    ? { label: 'Open training & expeditions', intent: { kind: 'open-expedition' } }
    : { label: 'Build Automation Guild', intent: { kind: 'open-buildings' } };
}

export function currentMoment(state: GameSnapshot, welcomeKey?: string): MentorMoment {
  const git = state.buildings.find((building) => building.type === 'git_base');
  if (!git && state.guideStep === 'intro') {
    return {
      id: `welcome:${state.userId ?? 'local'}`,
      welcomeKey,
      title: 'Welcome to Greenfield',
      message: `I’m Patch, your village mentor. The Main Repository is our headquarters. BuildPower pays for construction; Gold and Elixir are produced and stored by village structures. Your first sprint is to bring version control online, then learn repositories, commits, branches, and merges. This is a learning simulation; no external Git service is connected.`,
      required: true,
      primary: { label: 'Start the first sprint', intent: { kind: 'start-sprint' } },
      secondary: { label: 'Explore first', intent: { kind: 'dismiss' } },
    };
  }
  if (!git) return {
    id: 'next:git-base', title: 'Let’s bring version control online',
    message: state.placing === 'git_base'
      ? 'Choose a clear grid tile for the Git Base. A green preview is valid; red means occupied or outside the build area.'
      : 'The first build is a Git Base. It represents the repository history your team will use to record and review changes.',
    required: true,
    primary: state.placing === 'git_base'
      ? { label: 'Continue placing Git Base', intent: { kind: 'dismiss' } }
      : { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
  };
  if (git.status !== 'active') return {
    id: `next:git-construction:${git.id}`, title: git.status === 'queued' ? 'The Git Base is waiting for a builder' : 'The Git Base is taking shape',
    message: git.status === 'queued' ? 'Both builders are occupied. The Git Base is reserved in the construction queue and will start when a builder is free.' : 'Construction progress is saved with its finish time. When it completes, the First Sprint reward becomes available. You can orbit and zoom around the village while you wait.',
    required: true,
    primary: { label: 'Inspect the Git Base', intent: { kind: 'select-building', buildingType: 'git_base' } },
  };
  if (!state.missionGitClaimed && state.missionGitComplete) return {
    id: 'next:first-sprint-reward', title: 'Version control is online',
    message: `Your Git Base is active. Claim the First Sprint reward to add ${GIT_MISSION_REWARD} BuildPower and open the Git learning path.`,
    required: true,
    primary: { label: `Claim +${GIT_MISSION_REWARD} BuildPower`, intent: { kind: 'claim-git' } },
  };
  if (!state.missionGitClaimed) return {
    id: 'next:first-sprint-recording', title: 'The Git Base is online',
    message: 'The village is recording the First Sprint milestone. Its reward becomes available as soon as that milestone is confirmed.',
    required: true,
    primary: { label: 'Inspect the Git Base', intent: { kind: 'select-building', buildingType: 'git_base' } },
  };

  const hq = headquartersLevel(state.buildings);
  const chapter: ChapterId = hq >= 3 ? 'docker' : hq >= 2 ? 'cicd' : 'git';
  const definition = CHAPTERS[chapter];
  const progress = state.chapterProgress[chapter];
  if (chapter === 'cicd') {
    const workshop = state.buildings.find((item) => item.type === 'pipeline_workshop');
    if (!workshop || workshop.status !== 'active') return {
      id: 'next:pipeline-workshop', title: workshop ? workshop.status === 'queued' ? 'Pipeline Workshop is in the builder queue' : 'Pipeline Workshop under construction' : 'Build the Pipeline Workshop',
      message: workshop
        ? workshop.status === 'queued' ? 'The builders will start the workshop as soon as one is free. It models the stages a CI/CD pipeline uses to check out source, build, test, and deliver a release.' : 'The workshop is still building. It models the stages a CI/CD pipeline uses to check out source, build, test, and deliver a release.'
        : 'Town Hall 2 makes the Pipeline Workshop available. It models an automated path from source checkout through build, tests, and release delivery.',
      required: true,
      primary: workshop ? { label: 'Inspect the Pipeline Workshop', intent: { kind: 'select-building', buildingType: 'pipeline_workshop' } } : { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
    };
    if (!state.missionCicdClaimed && state.missionCicdComplete) return {
      id: 'next:cicd-milestone', title: 'The pipeline workshop is online',
      message: `Claim the CI/CD milestone to add ${CICD_MISSION_REWARD} BuildPower. Then I’ll walk you through safe builds, tests, artifacts, and Jenkins concepts.`,
      required: true,
      primary: { label: `Claim +${CICD_MISSION_REWARD} BuildPower`, intent: { kind: 'claim-cicd' } },
    };
    if (!state.missionCicdClaimed) return {
      id: 'next:cicd-recording', title: 'The Pipeline Workshop is online',
      message: 'The village is recording the CI/CD milestone. Its reward becomes available as soon as the milestone is confirmed.',
      required: true,
      primary: { label: 'Inspect the Pipeline Workshop', intent: { kind: 'select-building', buildingType: 'pipeline_workshop' } },
    };
  }
  if (chapter === 'docker') {
    const yard = state.buildings.find((item) => item.type === 'docker_yard');
    if (!yard || yard.status !== 'active') return {
      id: 'next:docker-yard', title: yard ? yard.status === 'queued' ? 'Docker Yard is in the builder queue' : 'Docker Yard under construction' : 'Build the Docker Yard',
      message: yard
        ? yard.status === 'queued' ? 'The builders will start the Docker Yard as soon as one is free. It represents a place to learn image builds and isolated containers; the game does not run a Docker daemon.' : 'The Docker Yard is still building. It represents a place to learn image builds and isolated containers; the game does not run a Docker daemon.'
        : 'Town Hall 3 and the completed CI/CD chapter make the Docker Yard available. Build it to unlock the container lesson.',
      required: true,
      primary: yard ? { label: 'Inspect the Docker Yard', intent: { kind: 'select-building', buildingType: 'docker_yard' } } : { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
    };
  }
  const gate = chapterAccessRequirement(state, chapter);
  if (gate) return {
    id: `next:gate:${chapter}`, title: `${definition.title} is waiting`, message: gate,
    required: true, primary: actionForNextStep(state),
  };
  if (!progress.lessonCompleted) return {
    id: `next:lesson:${chapter}`, title: `Learn ${definition.topic}`,
    message: `${definition.summary} We’ll connect each idea to a concrete software-team example before the practical activity.`,
    required: true, primary: { label: 'Open the lesson', intent: { kind: 'open-learning', chapter, tab: 'lesson' } },
  };
  if (!progress.challengeCompleted) return {
    id: `next:activity:${chapter}`, title: definition.challengeTitle,
    message: 'This is a simulated decision exercise. Choose the safe action at each step; correct choices are recorded in your chapter progress. It does not run an external Git, Jenkins, or Docker service.',
    required: true, primary: { label: 'Continue the practical activity', intent: { kind: 'open-learning', chapter, tab: 'challenge' } },
  };
  if (!progress.quizPassed) return {
    id: `next:quiz:${chapter}`, title: `Ready for the ${definition.title} quiz?`,
    message: `There are ${definition.quiz.length} questions and all must be correct to pass. A missed answer gives no quiz XP; you can review the explanation and retry.`,
    required: true, primary: { label: 'Open the quiz', intent: { kind: 'open-learning', chapter, tab: 'quiz' } },
  };
  const missingBuilding = definition.requiredBuildings.find((type) => !state.buildings.some((item) => item.type === type && item.status === 'active'));
  if (missingBuilding) return {
    id: `next:building:${chapter}:${missingBuilding}`, title: `Build ${BUILDING_CATALOG[missingBuilding].name}`,
    message: `${BUILDING_CATALOG[missingBuilding].purpose} This structure is part of the chapter’s real village objectives.`,
    required: true, primary: { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
  };
  if (!progress.rewardClaimed) return {
    id: `next:reward:${chapter}`, title: `${definition.title} objectives are complete`,
    message: `Claim the chapter reward to receive ${definition.completionReward.buildPower} BuildPower${definition.completionReward.data ? ` and ${definition.completionReward.data} Data` : ''} and ${definition.completionReward.xp} XP. The state store validates every objective and awards it once.`,
    required: true, primary: { label: 'Claim chapter reward', intent: { kind: 'claim-chapter', chapter } },
  };
  if (chapter !== 'docker') {
    const cost = definition.headquartersUpgrade;
    const shortfalls = cost ? {
      xp: Math.max(0, cost.xp - state.xp),
      buildPower: Math.max(0, cost.buildPower - state.buildPower),
      gold: Math.max(0, cost.gold - state.gold),
      elixir: Math.max(0, cost.elixir - state.elixir),
    } : null;
    const farm = state.buildings.find((building) => building.type === 'crop_farm');
    const elixirCollector = state.buildings.find((building) => building.type === 'elixir_collector');
    const elixirRate = state.buildings
      .filter((building) => building.type === 'elixir_collector' && building.status === 'active')
      .reduce((rate, building) => rate + building.level, 0);
    const needsTrade = Boolean(shortfalls && (shortfalls.buildPower > 0 || shortfalls.gold > 0));
    const needsXp = Boolean(shortfalls && shortfalls.xp > 0);
    const needsElixir = Boolean(shortfalls && shortfalls.elixir > 0);
    const recoveryAction: MentorMoment['primary'] = needsTrade
      ? farm?.status === 'active'
        ? { label: 'Open farm & repeatable orders', intent: { kind: 'open-economy' } }
        : farm
          ? { label: 'Inspect Crop Farm progress', intent: { kind: 'select-building', buildingType: 'crop_farm' } }
          : { label: 'Build the free Crop Farm', intent: { kind: 'open-buildings' } }
      : needsElixir
        ? elixirCollector
          ? { label: 'Inspect Elixir production', intent: { kind: 'select-building', buildingType: 'elixir_collector' } }
          : { label: 'Open building catalogue', intent: { kind: 'open-buildings' } }
        : needsXp
          ? farm?.status === 'active'
            ? { label: 'Open repeatable farm orders', intent: { kind: 'open-economy' } }
            : state.buildings.some((building) => building.type === 'automation_guild' && building.status === 'active')
              ? { label: 'Open repeatable expeditions', intent: { kind: 'open-expedition' } }
              : { label: 'Open the building catalogue', intent: { kind: 'open-buildings' } }
          : { label: 'Upgrade headquarters', intent: { kind: 'upgrade-headquarters' } };
    const shortfallText = shortfalls ? [
      shortfalls.xp > 0 ? `${shortfalls.xp} more XP` : null,
      shortfalls.buildPower > 0 ? `${shortfalls.buildPower} more BuildPower` : null,
      shortfalls.gold > 0 ? `${shortfalls.gold} more Gold` : null,
      shortfalls.elixir > 0 ? `${shortfalls.elixir} more Elixir` : null,
    ].filter(Boolean).join(', ') : '';
    return {
      id: `next:upgrade:${chapter}:${shortfallText || 'ready'}`, title: shortfallText ? `Prepare Town Hall ${hq + 1}` : `Town Hall ${hq + 1} is ready`,
      message: cost
        ? shortfallText
          ? `The next headquarters upgrade costs ${cost.xp} XP, ${cost.buildPower} BuildPower, ${cost.gold} Gold, and ${cost.elixir} Elixir. You still need ${shortfallText}.${needsTrade ? farm?.status === 'active' ? ' The Crop Farm gives three reusable plots. Deliver 12 wheat through Greenfield Grain Run for repeatable BuildPower, Gold, and XP; selling crops also makes Gold.' : ' Build the 0 BuildPower Crop Farm, then use its repeatable village orders to earn BuildPower and Gold. This route stays available after one-time rewards are claimed.' : ''}${needsElixir ? ` Your active Elixir Collector produces ${elixirRate} Elixir per second; inspect it and let production continue${elixirCollector?.status === 'constructing' ? ' after construction finishes' : ''}.` : ''}${needsXp ? ' An available Automation Guild expedition or repeatable farm order can provide more XP.' : ''}`
          : `Your next path opens by upgrading the headquarters. You have the ${cost.xp} XP, ${cost.buildPower} BuildPower, ${cost.gold} Gold, and ${cost.elixir} Elixir required.`
        : 'The next curriculum stage is not available yet.',
      required: true, primary: recoveryAction,
    };
  }
  // The chapter curriculum is complete. The final tutorial phase is the
  // battle path: Barracks → first troop → first search → first battle.
  const barracks = state.buildings.find((building) => building.type === 'barracks' && building.status === 'active');
  if (!barracks) return {
    id: 'next:barracks', title: 'Build the Barracks',
    message: 'You finished the chapter curriculum. The next step is battle training: build a Barracks (100 BuildPower, Git chapter) to start training DevOps troops for your army.',
    required: true, primary: { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
  };
  const armyTotal = Object.values(state.army).reduce((total, count) => total + (count ?? 0), 0);
  if (armyTotal === 0 && state.trainingQueue.length === 0 && state.battlesWon === 0) return {
    id: 'next:train-troop', title: 'Train your first troop',
    message: 'Your Barracks is ready. Open the Army panel and train a Docker Runner — 20 Elixir, 10 seconds. Housing is reserved when training starts, and finished troops join your army automatically.',
    required: true, primary: { label: 'Open the Army panel', intent: { kind: 'open-army' } },
  };
  if (!state.hasSearchedOpponent && state.battlesWon === 0) return {
    id: 'next:search-opponent', title: 'Find a rival',
    message: 'Your army is ready. Open Rivals and search a demo opponent by ID — try CDT-1001 for Pipeline Priya — or pick a recommended rival. Inspect their village layout and loot before you attack.',
    required: true, primary: { label: 'Open Rivals', intent: { kind: 'open-opponents' } },
  };
  if (state.battlesWon === 0) return {
    id: 'next:first-battle', title: 'Win your first battle',
    message: 'You inspected a rival. Open Rivals, pick an opponent, and attack: deploy troops by tapping the battlefield, watch them fight, and claim the stars and loot. Victory needs at least one star.',
    required: true, primary: { label: 'Open Rivals', intent: { kind: 'open-opponents' } },
  };
  const guildReady = state.buildings.some((building) => building.type === 'automation_guild' && building.status === 'active');
  return {
    id: 'next:battle-training-complete', title: 'Battle training complete',
    message: `You finished the full tutorial: village, chapters, troops, rivals, and ${state.battlesWon} battle ${state.battlesWon === 1 ? 'victory' : 'victories'} with ${state.infiltrationTrophies} trophies. ${guildReady ? 'The optional Scout expedition is still open for resources and XP.' : 'The optional Automation Guild costs 10 BuildPower and opens the Scout expedition.'} Your clan and the Rivals screen are always open from the dock.`,
    primary: { label: 'Keep playing', intent: { kind: 'dismiss' } },
  };
}

function collectStateEvents(next: GameSnapshot, previous: GameSnapshot): StateEvent[] {
  const events: StateEvent[] = [];
  if (previous.guideStep === 'intro' && next.guideStep !== 'intro') events.push({ id: 'first-sprint-started', kind: 'sprint-started' });
  const armyTotal = (state: GameSnapshot) => Object.values(state.army).reduce((total, count) => total + (count ?? 0), 0);
  if (armyTotal(previous) === 0 && armyTotal(next) > 0) events.push({ id: `troop-trained:${armyTotal(next)}`, kind: 'troop-trained', armyTotal: armyTotal(next) });
  if (!previous.hasSearchedOpponent && next.hasSearchedOpponent) events.push({ id: 'opponent-searched', kind: 'opponent-searched' });
  if (next.battlesWon > previous.battlesWon) events.push({ id: `battle-won:${next.battlesWon}`, kind: 'battle-won', battlesWon: next.battlesWon, trophies: next.infiltrationTrophies });
  for (const building of next.buildings) {
    const old = previous.buildings.find((item) => item.id === building.id);
    if (old?.status === 'constructing' && building.status === 'active') events.push({ id: `building-complete:${building.id}`, kind: 'building-complete', building });
  }
  if (previous.scoutTrainingUntil !== null && next.scoutTrainingUntil === null && next.scouts > previous.scouts) {
    events.push({ id: `scout-trained:${next.scouts}:${previous.scoutTrainingUntil}`, kind: 'scout-trained' });
  }
  if (next.lastExpeditionAt > previous.lastExpeditionAt && next.lastExpeditionResult) {
    events.push({ id: `expedition:${next.lastExpeditionAt}`, kind: 'expedition', result: next.lastExpeditionResult });
  }
  for (const chapter of Object.keys(CHAPTERS) as ChapterId[]) {
    const before = previous.chapterProgress[chapter];
    const after = next.chapterProgress[chapter];
    if (!before.lessonCompleted && after.lessonCompleted) events.push({ id: `lesson-complete:${chapter}`, kind: 'lesson-complete', chapter });
    if (!before.challengeCompleted && after.challengeCompleted) events.push({ id: `challenge-complete:${chapter}`, kind: 'challenge-complete', chapter });
    if (after.quizAttempts > before.quizAttempts) {
      const result = CHAPTERS[chapter].quiz.reduce<QuizResult>((score, question) => {
        const answer = after.quizAnswers[question.id];
        return { ...score, total: score.total + 1, missing: score.missing + (answer ? 0 : 1), score: score.score + (answer === question.correctAnswerId ? 1 : 0) };
      }, { passed: after.quizPassed, score: 0, total: 0, missing: 0 });
      result.passed = after.quizPassed;
      events.push({ id: `quiz:${chapter}:${after.quizAttempts}`, kind: after.quizPassed ? 'quiz-pass' : 'quiz-fail', chapter, result });
    }
    if (!before.rewardClaimed && after.rewardClaimed) events.push({ id: `chapter-reward:${chapter}`, kind: 'chapter-reward', chapter });
  }
  if (!previous.missionGitClaimed && next.missionGitClaimed) events.push({ id: 'mission-reward:git', kind: 'mission-claim', chapter: 'git' });
  if (!previous.missionCicdClaimed && next.missionCicdClaimed) events.push({ id: 'mission-reward:cicd', kind: 'mission-claim', chapter: 'cicd' });
  const oldHq = headquartersLevel(previous.buildings);
  const newHq = headquartersLevel(next.buildings);
  if (newHq > oldHq) events.push({ id: `headquarters-upgrade:${newHq}`, kind: 'headquarters-upgrade', level: newHq, previousLevel: oldHq, previousXp: previous.xp });
  return events;
}

function eventMoment(event: StateEvent, state: GameSnapshot): MentorMoment {
  if (event.kind === 'sprint-started') return {
    id: event.id,
    title: 'Your first sprint begins',
    message: 'Place the Git Base on an open tile. It represents the shared repository where your team records and reviews changes.',
    required: true,
    primary: { label: 'Open building catalogue', intent: { kind: 'open-buildings' } },
  };
  if (event.kind === 'building-complete') {
    if (event.building.type === 'automation_guild') return {
      id: event.id,
      title: 'The Automation Guild is ready',
      message: 'The Guild trains Scouts for the village’s deterministic single-player expedition. Inspect the camp threat and deploy enough strength to win.',
      primary: { label: 'Train and deploy Scouts', intent: { kind: 'open-expedition' } },
    };
    const definition = event.building.type === 'townhall' ? null : BUILDING_CATALOG[event.building.type as BuildingId];
    const next = actionForNextStep(state);
    const subject = definition?.name ?? 'Main Repository';
    const purpose = definition?.purpose ?? 'the permanent headquarters for chapter progression';
    const simulation = event.building.type === 'pipeline_workshop'
      ? ' It represents a pipeline workflow; the game does not connect to a Jenkins server.'
      : event.building.type === 'docker_yard'
        ? ' It represents container learning; the game does not run Docker.'
        : '';
    return { id: event.id, title: `${subject} is online`, message: `${purpose}${simulation} Your next village objective is ready.`, required: true, primary: next };
  }
  if (event.kind === 'troop-trained') return {
    id: event.id,
    title: 'Your first troop is ready',
    message: `A troop finished training and joined your army — you now have ${event.armyTotal} ready. Troops are spent when they deploy in battle, so keep the Barracks working. The next step is to find a rival worth raiding.`,
    primary: { label: 'Find a rival', intent: { kind: 'open-opponents' } },
  };
  if (event.kind === 'opponent-searched') return {
    id: event.id,
    title: 'You found a rival',
    message: 'That profile is a demo opponent — a fixed village with its own loot and defenses, not a real player. Check its Town Hall level and loot before you attack, and make sure your army is trained.',
    primary: { label: 'Open your army', intent: { kind: 'open-army' } },
  };
  if (event.kind === 'battle-won') return {
    id: event.id,
    title: event.battlesWon === 1 ? 'First battle won!' : 'Victory!',
    message: event.battlesWon === 1
      ? `That was your first battle victory. Your loot was banked up to storage, and you earned XP and trophies — you now hold ${event.trophies} trophies. Battle training is complete; the Rivals screen and your clan are open whenever you want a rematch.`
      : `Another victory — ${event.battlesWon} battles won, ${event.trophies} trophies held. Loot was banked up to storage; anything that did not fit was reported, not silently lost.`,
    primary: { label: 'Find the next rival', intent: { kind: 'open-opponents' } },
  };
  if (event.kind === 'scout-trained') return {
    id: event.id,
    title: 'Scout training complete',
    message: `A Scout joined your army. You now have ${state.scouts} of 3 available units. Review the expedition threat before choosing how many to deploy.`,
    primary: { label: 'Inspect the expedition', intent: { kind: 'open-expedition' } },
  };
  if (event.kind === 'expedition') {
    const won = event.result.outcome === 'victory';
    if (event.result.activity === 'infiltration') {
      return {
        id: event.id,
        title: won ? 'Sandbox drill complete' : 'Sandbox defenses held',
        message: won
          ? `The controlled ${event.result.targetName} drill reached strength ${event.result.strength} against defense ${event.result.defense}. ${event.result.survivors} Scout returned. The saved result awarded ${event.result.trophiesEarned} trophies, ${event.result.reward.xp} XP, ${event.result.reward.buildPower} BuildPower, and ${event.result.reward.gold} Gold. Review the defensive check that matched the target.`
          : `The controlled ${event.result.targetName} drill had strength ${event.result.strength} against defense ${event.result.defense}. The sandbox defenses held, no reward was granted, and the attempt is saved. Review the target's defensive requirements before the next drill.`,
        primary: { label: 'Review training results', intent: { kind: 'open-expedition' } },
      };
    }
    return {
      id: event.id,
      title: won ? 'Expedition won' : 'Expedition lost',
      message: won
        ? `Your deployment had strength ${event.result.strength} against ${event.result.threat}. ${event.result.survivors} Scout returned. The validated reward added ${event.result.reward.xp} XP, ${event.result.reward.buildPower} BuildPower, and ${event.result.reward.gold} Gold.`
        : `Your deployment had strength ${event.result.strength} against ${event.result.threat}. The camp held and no victory reward was granted. Retrain Scouts and deploy enough strength next time.`,
      primary: { label: 'Review the expedition', intent: { kind: 'open-expedition' } },
    };
  }
  if (event.kind === 'lesson-complete') {
    const definition = CHAPTERS[event.chapter];
    return { id: event.id, title: 'Lesson recorded', message: `You completed the ${definition.title} lesson and earned ${definition.xpRewards.lesson} XP. Next, apply the concept in the practical exercise.`, required: true, primary: { label: 'Open practical activity', intent: { kind: 'open-learning', chapter: event.chapter, tab: 'challenge' } } };
  }
  if (event.kind === 'challenge-complete') {
    const definition = CHAPTERS[event.chapter];
    return { id: event.id, title: 'Practical objective complete', message: `You recorded every step and earned ${definition.xpRewards.challenge} XP. The next step is a ${definition.quiz.length}-question quiz; all answers must be correct to pass.`, required: true, primary: { label: 'Open the quiz', intent: { kind: 'open-learning', chapter: event.chapter, tab: 'quiz' } } };
  }
  if (event.kind === 'quiz-pass') {
    const definition = CHAPTERS[event.chapter];
    const next = currentMoment(state);
    return { id: event.id, title: `${definition.title} quiz passed!`, message: `You scored ${event.result.score}/${event.result.total} and earned ${definition.xpRewards.quiz} XP once. ${next.message}`, required: true, primary: next.primary };
  }
  if (event.kind === 'quiz-fail') {
    const definition = CHAPTERS[event.chapter];
    return { id: event.id, title: 'Good attempt—let’s review', message: `You scored ${event.result.score}/${event.result.total}. No quiz XP or completion reward was granted. Review the explanations, revisit the lesson, and try again when ready.`, primary: { label: 'Review the lesson', intent: { kind: 'open-learning', chapter: event.chapter, tab: 'lesson' } }, secondary: { label: 'Try the quiz again', intent: { kind: 'open-learning', chapter: event.chapter, tab: 'quiz' } } };
  }
  if (event.kind === 'mission-claim') {
    const reward = event.chapter === 'git' ? GIT_MISSION_REWARD : CICD_MISSION_REWARD;
    const name = event.chapter === 'git' ? 'First Sprint' : 'CI/CD milestone';
    const next = currentMoment(state);
    return { id: event.id, title: `${name} reward claimed`, message: `The village added ${reward} BuildPower exactly once. ${next.message}`, required: true, primary: next.primary };
  }
  if (event.kind === 'chapter-reward') {
    const definition = CHAPTERS[event.chapter];
    const reward = definition.completionReward;
    const next = currentMoment(state);
    return { id: event.id, title: `${definition.title} complete`, message: `You completed the chapter objectives: ${definition.objectives.join(' ')} The validated reward added ${reward.buildPower} BuildPower${reward.data ? ` and ${reward.data} Data` : ''} and ${reward.xp} XP. ${next.message}`, required: true, primary: next.primary };
  }

  const level = event.level;
  const chapter = (Object.keys(CHAPTERS) as ChapterId[]).find((id) => CHAPTERS[id].headquartersLevel === level) ?? null;
  const unlocks = Object.values(BUILDING_CATALOG).filter((building) => building.headquartersLevel === level).map((building) => building.name);
  const previousCost = (Object.keys(CHAPTERS) as ChapterId[]).map((id) => CHAPTERS[id]).find((definition) => definition.headquartersLevel === event.previousLevel)?.headquartersUpgrade;
  const nextChapterName = chapter ? CHAPTERS[chapter].title : 'the next chapter';
  const chapterGate = chapter ? chapterAccessRequirement(state, chapter) : null;
  return {
    id: event.id,
    title: `Headquarters level ${level}!`,
    message: chapterGate
      ? `Town Hall ${level} meets the level requirement for ${nextChapterName}. ${chapterGate}`
      : `Town Hall ${level} opens ${nextChapterName}. ${unlocks.length ? `New building available: ${unlocks.join(', ')}.` : ''}`,
    required: true,
    primary: chapter ? { label: `Meet ${nextChapterName}`, intent: { kind: 'open-learning', chapter, tab: 'lesson' } } : { label: 'Continue', intent: { kind: 'dismiss' } },
    celebration: {
      level,
      xp: state.xp,
      previousXp: event.previousXp,
      buildPowerCost: previousCost?.buildPower ?? 0,
      goldCost: previousCost?.gold ?? 0,
      elixirCost: previousCost?.elixir ?? 0,
      unlocks,
      chapter,
    },
  };
}

export function MentorPortrait({ size = 58 }: { size?: number }) {
  return <svg className="mentor-portrait" width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="Patch, the village mentor">
    <ellipse cx="48" cy="88" rx="28" ry="5" fill="#445b42" opacity=".15" />
    <path d="M19 84c2-18 11-28 29-28s27 10 29 28v3H19z" fill="#518b72" />
    <path d="M31 68l17 9 17-9 6 18H25z" fill="#e6b85a" />
    <path d="M40 49h16v17c-4 5-12 5-16 0z" fill="#c8835f" />
    <path d="M29 34c0-17 8-25 20-25 14 0 21 10 19 27l-4 15c-3 10-10 15-17 15s-15-5-18-15z" fill="#d99670" />
    <path d="M29 37c-4-18 3-30 18-32 14-2 27 8 25 27-4-4-8-9-9-15-7 7-18 11-33 11z" fill="#584833" />
    <path d="M26 26c9-12 30-17 48-7l4 8c-18-4-34-2-53 5z" fill="#6b9e57" />
    <path d="M25 28c15-6 35-8 53-2l-2 6c-18-5-35-3-50 3z" fill="#8ab76c" />
    <path d="M37 42h4m15 0h4" stroke="#483c32" strokeWidth="3" strokeLinecap="round" />
    <path d="M42 53c4 4 9 4 13 0" fill="none" stroke="#874d43" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="32" cy="50" r="3" fill="#d47b68" opacity=".55" />
    <circle cx="64" cy="50" r="3" fill="#d47b68" opacity=".55" />
  </svg>;
}

function MentorDialogue({ moment, pending, error, onRun, onDismiss }: { moment: MentorMoment; pending: boolean; error: string; onRun: (intent: MentorIntent) => void; onDismiss: () => void }) {
  const xp = moment.celebration ? xpProgress(moment.celebration.xp) : null;
  return <section className="mentor-dialogue" role="dialog" aria-label="Village mentor dialogue" aria-live="polite">
    <div className="mentor-dialogue-top"><span className="mentor-speaker"><MentorPortrait size={68}/><span><small>VILLAGE MENTOR</small><strong>Patch</strong></span></span><button type="button" className="mentor-dismiss" onClick={onDismiss} aria-label="Close mentor dialogue"><X size={16}/></button></div>
    <div className="mentor-speech">
      {moment.required && <span className="mentor-required"><BookOpen size={12}/> REQUIRED OBJECTIVE</span>}
      <h2>{moment.title}</h2><p>{moment.message}</p>
      {moment.celebration && xp && <div className="mentor-level-up">
        <div className="mentor-level-badge">HQ {moment.celebration.level}</div>
        <div className="mentor-xp-copy"><strong>Architect XP · {moment.celebration.xp}</strong><small>{xp.next ? `${moment.celebration.xp} / ${xp.next} XP to level ${xp.level + 1}` : 'Maximum displayed architect level'}</small><span className="xp-track"><i style={{ width: `${xp.percent}%` }}/></span></div>
        <small className="mentor-cost-line">Upgrade cost paid: {moment.celebration.buildPowerCost} BP · {moment.celebration.goldCost} Gold · {moment.celebration.elixirCost} Elixir. The upgrade itself granted no XP.</small>
        {moment.celebration.unlocks.length > 0 && <div className="mentor-unlocks"><strong>New building</strong><span>{moment.celebration.unlocks.join(' · ')}</span></div>}
      </div>}
      {error && <p className="mentor-action-error" role="status">{error}</p>}
      <div className="mentor-actions"><button type="button" className="mentor-primary" disabled={pending} onClick={() => onRun(moment.primary.intent)}>{pending ? 'Saving…' : moment.primary.label}<ArrowRight size={15}/></button>
        {moment.secondary && <button type="button" className="mentor-secondary" onClick={() => onRun(moment.secondary!.intent)}>{moment.secondary.label}</button>}
      </div>
    </div>
  </section>;
}

function getWelcomeKey(userId: string | null) {
  return `clashing-devtools-mentor-welcome-v1:${userId ?? 'local'}`;
}

export function MentorSystem({ overlay, onOpenLearning, onOpenBuildings, onOpenEconomy, onOpenExpedition, onOpenArmy, onOpenOpponents, onOverlayChange }: { overlay: GameOverlay; onOpenLearning: OpenLearning; onOpenBuildings: () => void; onOpenEconomy: () => void; onOpenExpedition: () => void; onOpenArmy: () => void; onOpenOpponents: () => void; onOverlayChange: (next: GameOverlay) => void }) {
  const loaded = useGame((state) => state.loaded);
  const userId = useGame((state) => state.userId);
  const [active, setActive] = useState<MentorMoment | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const activeRef = useRef<MentorMoment | null>(null);
  const overlayRef = useRef(overlay);
  const queue = useRef<MentorMoment[]>([]);
  const seen = useRef(new Set<string>());
  overlayRef.current = overlay;

  const show = useCallback((moment: MentorMoment) => {
    activeRef.current = moment;
    setError('');
    setActive(moment);
  }, []);

  const enqueueOrShow = useCallback((moment: MentorMoment) => {
    if (seen.current.has(moment.id)) return;
    seen.current.add(moment.id);
    if (overlayRef.current || activeRef.current) queue.current.push(moment);
    else show(moment);
  }, [show]);

  useEffect(() => {
    const unsubscribe = useGame.subscribe((next, previous) => {
      for (const event of collectStateEvents(next, previous)) enqueueOrShow(eventMoment(event, next));
    });
    return unsubscribe;
  }, [enqueueOrShow]);

  useEffect(() => {
    if (!loaded) return;
    const state = useGame.getState();
    if (state.guideStep !== 'intro' || state.buildings.some((building) => building.type === 'git_base')) return;
    const welcomeKey = getWelcomeKey(state.userId);
    try {
      if (window.localStorage.getItem(welcomeKey)) return;
    } catch {
      // A blocked storage API should not prevent the in-session welcome.
    }
    enqueueOrShow(currentMoment(state, welcomeKey));
  }, [enqueueOrShow, loaded, userId]);

  useEffect(() => {
    if (overlay || active || activeRef.current || queue.current.length === 0) return;
    show(queue.current.shift()!);
  }, [active, overlay, show]);

  const dismiss = useCallback(() => {
    const current = activeRef.current;
    if (current?.welcomeKey) {
      try { window.localStorage.setItem(current.welcomeKey, '1'); } catch { /* Keep the acknowledgement for this session only. */ }
    }
    activeRef.current = null;
    setActive(null);
    setError('');
  }, []);

  const openManualGuidance = () => {
    if (activeRef.current || overlayRef.current) return;
    const state = useGame.getState();
    const welcomeKey = getWelcomeKey(state.userId);
    show(currentMoment(state, welcomeKey));
  };

  const runIntent = async (intent: MentorIntent) => {
    const game = useGame.getState();
    switch (intent.kind) {
      case 'start-sprint':
        game.advanceIntro();
        dismiss();
        return;
      case 'open-learning':
        onOverlayChange({ type: 'learning', chapter: intent.chapter, tab: intent.tab });
        dismiss();
        return;
      case 'open-buildings':
        onOpenBuildings();
        dismiss();
        return;
      case 'open-economy':
        onOpenEconomy();
        dismiss();
        return;
      case 'open-expedition':
        onOpenExpedition();
        dismiss();
        return;
      case 'open-army':
        onOpenArmy();
        dismiss();
        return;
      case 'open-opponents':
        onOpenOpponents();
        dismiss();
        return;
      case 'select-building': {
        const building = game.buildings.find((item) => item.type === intent.buildingType);
        if (building) game.select(building.id);
        dismiss();
        return;
      }
      case 'dismiss':
        dismiss();
        return;
      case 'claim-git':
      case 'claim-cicd':
      case 'claim-chapter':
      case 'upgrade-headquarters':
        setPending(true);
        setError('');
        try {
          if (intent.kind === 'claim-git') {
            if (!await game.claimGitMission()) { setError('The First Sprint reward is not ready or was already claimed. Check the mission panel.'); return; }
          } else if (intent.kind === 'claim-cicd') {
            if (!await game.claimCicdMission()) { setError('The CI/CD milestone is not ready or was already claimed. Check the roadmap.'); return; }
          } else if (intent.kind === 'claim-chapter') {
            if (!await game.claimChapterReward(intent.chapter)) { setError('The chapter reward is not ready. Review its lesson, practical task, quiz, and required buildings.'); return; }
          } else {
            const message = await game.upgradeHeadquarters();
            if (message) { setError(message); return; }
          }
          dismiss();
        } catch {
          setError('That action could not be completed. Your saved progression was not bypassed. Try again or review the objective panel.');
        } finally {
          setPending(false);
        }
    }
  };

  return <>
    <section className="guide-card mentor-launcher" aria-label="Village mentor">
      <MentorPortrait size={48}/><div className="mentor-launcher-copy"><small>VILLAGE MENTOR</small><strong>Patch has guidance</strong><button type="button" onClick={openManualGuidance}><BookOpen size={13}/> Talk to Patch</button></div>
    </section>
    {active && !overlay && <MentorDialogue moment={active} pending={pending} error={error} onRun={(intent) => { void runIntent(intent); }} onDismiss={dismiss}/>}
  </>;
}

export function MentorTeachingNote({ title, children }: { title: string; children: ReactNode }) {
  return <aside className="mentor-teaching-note"><MentorPortrait size={42}/><div><small>PATCH’S FIELD NOTE</small><strong>{title}</strong><p>{children}</p></div></aside>;
}
