import { create } from 'zustand';
import { doc, getDoc, increment, runTransaction, setDoc } from 'firebase/firestore';
import { BUILDING_CATALOG, BUILDING_UPGRADE_RULES, CHAPTERS, CROPS, EXPEDITION_RULES, FARM_RULES, INITIAL_ELIXIR, INITIAL_GOLD, PROCESSING_RECIPES, PRODUCTION_SAVE_INTERVAL_MS, SCOUT, VILLAGE_ORDERS, type BuildingId, type ChapterId, type CropId, type OrderId, type ProcessedGoodId } from '@/src/game/content/definitions';
import { calculateProduction, evaluateExpedition, settleExpedition, type ExpeditionSummary } from '@/src/game/state/activities';

// ---- Vertical Slice #1 domain --------------------------------------------
// Isolated from the legacy UserStats schema: persisted under slice1_players/{uid}.

export type SliceBuildingType = 'townhall' | BuildingId;
export type BuildingStatus = 'active' | 'constructing';

export interface ChapterProgress {
  lessonSections: string[];
  lessonCompleted: boolean;
  challengeStep: number;
  challengeCompleted: boolean;
  quizAnswers: Record<string, string>;
  quizAttempts: number;
  quizPassed: boolean;
  completed: boolean;
  rewardClaimed: boolean;
}

export interface QuizResult {
  passed: boolean;
  score: number;
  total: number;
  missing: number;
}

export interface SliceBuilding {
  id: string;
  type: SliceBuildingType;
  gridX: number;
  gridY: number;
  level: number;
  status: BuildingStatus;
  /** ms timestamp when construction finishes, else null */
  underConstructionUntil: number | null;
  /** total construction duration in ms, for progress rendering */
  constructionDuration: number | null;
}

export interface FarmPlot {
  cropId: CropId;
  plantedAt: number;
  readyAt: number;
}

export interface ProcessingJob {
  recipeId: ProcessedGoodId;
  startedAt: number;
  readyAt: number;
}

export type GuideStep =
  | 'intro'         // welcome + grant BuildPower
  | 'placeGit'      // directed to place the Git Base
  | 'constructing'  // build in progress
  | 'gitActive'     // git base done, explain version control
  | 'claim'         // mission claimable
  | 'techRevealed'  // CI/CD revealed
  | 'cicdPlacing'
  | 'cicdConstructing'
  | 'cicdComplete'
  | 'dockerNext';

export const GRID_SIZE = 12;
export const GIT_CONSTRUCTION_MS = 15000;
export const GIT_MISSION_REWARD = 250;
export const CICD_COST = 200;
export const CICD_CONSTRUCTION_MS = 20000;
export const CICD_MISSION_REWARD = 300;
export const INITIAL_BUILDPOWER = 500;
export const GIT_COST = BUILDING_CATALOG.git_base.buildPowerCost;
export const SAVE_SCHEMA_VERSION = 5;
const LOCAL_SAVE_KEY = 'clashing-devtools-village-v1';
const initRequests = new Map<string, Promise<void>>();
const persistQueues = new Map<string, Promise<void>>();
let initGeneration = 0;
let lastProductionPersistAt = 0;

function emptyChapterProgress(): ChapterProgress {
  return { lessonSections: [], lessonCompleted: false, challengeStep: 0, challengeCompleted: false, quizAnswers: {}, quizAttempts: 0, quizPassed: false, completed: false, rewardClaimed: false };
}

function initialChapterProgress(): Record<ChapterId, ChapterProgress> {
  return { git: emptyChapterProgress(), cicd: emptyChapterProgress(), docker: emptyChapterProgress() };
}

export interface PersistShape {
  schemaVersion: number;
  buildPower: number;
  gold: number;
  elixir: number;
  lastProductionAt: number;
  xp: number;
  buildings: SliceBuilding[];
  missionGitComplete: boolean;
  missionGitClaimed: boolean;
  techCiCdRevealed: boolean;
  missionCicdComplete: boolean;
  missionCicdClaimed: boolean;
  guideStep: GuideStep;
  chapterProgress: Record<ChapterId, ChapterProgress>;
  scouts: number;
  scoutTrainingUntil: number | null;
  expeditionCompletions: number;
  expeditionAttemptsToday: number;
  expeditionDay: string;
  lastExpeditionAt: number;
  lastExpeditionResult: ExpeditionSummary | null;
  cropSeeds: Record<CropId, number>;
  cropInventory: Record<CropId, number>;
  processedInventory: Record<ProcessedGoodId, number>;
  farmPlots: Array<FarmPlot | null>;
  processingJob: ProcessingJob | null;
  cropHarvests: number;
  ordersFulfilled: Record<OrderId, number>;
}

interface SliceState extends PersistShape {
  userId: string | null;
  localMode: boolean;
  loaded: boolean;
  claimPending: boolean;
  actionPending: boolean;
  placing: SliceBuildingType | null;
  selectedId: string | null;
  focusRequested: number; // increment to ask the camera to re-frame

  // lifecycle
  init: (userId: string) => Promise<void>;
  initDemo: () => void;
  persist: () => void;

  // player actions
  advanceIntro: () => void;
  beginPlacingGit: () => void;
  beginPlacingCicd: () => string | null;
  beginPlacingBuilding: (type: BuildingId) => string | null;
  cancelPlacement: () => void;
  placeGitBase: (gridX: number, gridY: number) => void;
  placeCicdWorkshop: (gridX: number, gridY: number) => void;
  placeBuilding: (gridX: number, gridY: number) => void;
  claimGitMission: () => Promise<boolean>;
  claimCicdMission: () => Promise<boolean>;
  markLessonSection: (chapter: ChapterId, sectionId: string) => boolean;
  completeChallengeStep: (chapter: ChapterId, choiceId: string) => string;
  answerQuiz: (chapter: ChapterId, questionId: string, answerId: string) => void;
  submitQuiz: (chapter: ChapterId) => QuizResult;
  claimChapterReward: (chapter: ChapterId) => Promise<boolean>;
  upgradeHeadquarters: () => Promise<string | null>;
  collectProductionNow: () => void;
  trainScout: () => Promise<string | null>;
  runExpedition: (deployed: number) => Promise<ExpeditionActionResult>;
  plantCrop: (plotIndex: number, cropId: CropId, now?: number) => string | null;
  harvestCrop: (plotIndex: number, now?: number) => string | null;
  startProcessing: (recipeId: ProcessedGoodId, now?: number) => string | null;
  collectProcessed: (now?: number) => string | null;
  sellCrop: (cropId: CropId, amount?: number, now?: number) => string | null;
  sellProduct: (goodId: ProcessedGoodId, amount?: number, now?: number) => string | null;
  fulfillOrder: (orderId: OrderId, now?: number) => string | null;
  upgradeBuilding: (buildingId: string) => string | null;
  select: (id: string | null) => void;
  requestFocus: () => void;

  // simulation
  tick: (now?: number) => void;
}

export type ExpeditionActionResult =
  | { status: 'victory' | 'defeat'; summary: ExpeditionSummary }
  | { status: 'blocked'; message: string };

function makeInitial(): PersistShape {
  const now = Date.now();
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: INITIAL_BUILDPOWER,
    gold: INITIAL_GOLD,
    elixir: INITIAL_ELIXIR,
    lastProductionAt: now,
    xp: 0,
    buildings: [
      {
        id: 'main-repository',
        type: 'townhall',
        gridX: 6,
        gridY: 6,
        level: 1,
        status: 'active',
        underConstructionUntil: null,
        constructionDuration: null,
      },
    ],
    missionGitComplete: false,
    missionGitClaimed: false,
    techCiCdRevealed: false,
    missionCicdComplete: false,
    missionCicdClaimed: false,
    guideStep: 'intro',
    chapterProgress: initialChapterProgress(),
    scouts: 0,
    scoutTrainingUntil: null,
    expeditionCompletions: 0,
    expeditionAttemptsToday: 0,
    expeditionDay: '',
    lastExpeditionAt: 0,
    lastExpeditionResult: null,
    cropSeeds: { wheat: FARM_RULES.starterSeedsPerCrop, berries: FARM_RULES.starterSeedsPerCrop, herbs: FARM_RULES.starterSeedsPerCrop },
    cropInventory: { wheat: 0, berries: 0, herbs: 0 },
    processedInventory: { flour: 0, jam: 0, tonic: 0 },
    farmPlots: Array.from({ length: FARM_RULES.plotCount }, () => null),
    processingJob: null,
    cropHarvests: 0,
    ordersFulfilled: { wheat_dispatch: 0, berry_basket: 0, flour_delivery: 0, jam_delivery: 0, tonic_delivery: 0 },
  };
}

function serialize(s: SliceState): PersistShape {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: s.buildPower,
    gold: s.gold,
    elixir: s.elixir,
    lastProductionAt: s.lastProductionAt,
    xp: s.xp,
    buildings: s.buildings,
    missionGitComplete: s.missionGitComplete,
    missionGitClaimed: s.missionGitClaimed,
    techCiCdRevealed: s.techCiCdRevealed,
    missionCicdComplete: s.missionCicdComplete,
    missionCicdClaimed: s.missionCicdClaimed,
    guideStep: s.guideStep,
    chapterProgress: s.chapterProgress,
    scouts: s.scouts,
    scoutTrainingUntil: s.scoutTrainingUntil,
    expeditionCompletions: s.expeditionCompletions,
    expeditionAttemptsToday: s.expeditionAttemptsToday,
    expeditionDay: s.expeditionDay,
    lastExpeditionAt: s.lastExpeditionAt,
    lastExpeditionResult: s.lastExpeditionResult,
    cropSeeds: s.cropSeeds,
    cropInventory: s.cropInventory,
    processedInventory: s.processedInventory,
    farmPlots: s.farmPlots,
    processingJob: s.processingJob,
    cropHarvests: s.cropHarvests,
    ordersFulfilled: s.ordersFulfilled,
  };
}

function normalizeBuildings(value: unknown, fallback: SliceBuilding[]): SliceBuilding[] {
  const saved = Array.isArray(value) ? value as SliceBuilding[] : fallback;
  const valid = saved.filter((building) => building && (building.type === 'townhall' || building.type in BUILDING_CATALOG));
  const headquarters = valid.find((building) => building.type === 'townhall') ?? fallback[0];
  const otherBuildings = valid.filter((building) => building.type !== 'townhall');
  const level = Number.isFinite(headquarters.level) ? Math.max(1, Math.floor(headquarters.level)) : 1;
  return [{ ...headquarters, type: 'townhall', level, status: 'active', underConstructionUntil: null, constructionDuration: null }, ...otherBuildings];
}

function normalizeChapterProgress(value: unknown): Record<ChapterId, ChapterProgress> {
  const source = value && typeof value === 'object' ? value as Partial<Record<ChapterId, Partial<ChapterProgress>>> : {};
  const result = initialChapterProgress();
  for (const chapterId of Object.keys(CHAPTERS) as ChapterId[]) {
    const saved = source[chapterId];
    if (!saved || typeof saved !== 'object') continue;
    const definition = CHAPTERS[chapterId];
    const sectionIds = new Set(definition.lessonSections.map((section) => section.id));
    const questionIds = new Map(definition.quiz.map((question) => [question.id, new Set(question.answers.map((answer) => answer.id))]));
    const lessonSections = Array.isArray(saved.lessonSections) ? [...new Set(saved.lessonSections.filter((id): id is string => typeof id === 'string' && sectionIds.has(id)))] : [];
    const quizAnswers = Object.fromEntries(Object.entries(saved.quizAnswers ?? {}).filter(([questionId, answerId]) => questionIds.get(questionId)?.has(answerId)));
    result[chapterId] = {
      lessonSections,
      lessonCompleted: Boolean(saved.lessonCompleted) || lessonSections.length === definition.lessonSections.length,
      challengeStep: Math.min(definition.challengeSteps.length, Math.max(0, Number.isFinite(saved.challengeStep) ? Math.floor(saved.challengeStep!) : 0)),
      challengeCompleted: Boolean(saved.challengeCompleted),
      quizAnswers,
      quizAttempts: Math.max(0, Number.isFinite(saved.quizAttempts) ? Math.floor(saved.quizAttempts!) : 0),
      quizPassed: Boolean(saved.quizPassed),
      completed: Boolean(saved.completed),
      rewardClaimed: Boolean(saved.rewardClaimed),
    };
  }
  return result;
}

export function normalizeSave(value: Partial<PersistShape> | undefined, fallback = makeInitial()): PersistShape {
  const source = value ?? {};
  const numberOr = (candidate: unknown, defaultValue: number) => Number.isFinite(candidate) ? Math.max(0, candidate as number) : defaultValue;
  const normalizeCounts = <T extends string>(candidate: unknown, keys: readonly T[], defaults: Record<T, number>, max: number): Record<T, number> => {
    const saved = candidate && typeof candidate === 'object' ? candidate as Partial<Record<T, unknown>> : undefined;
    return Object.fromEntries(keys.map((key) => [key, Math.min(max, Math.floor(numberOr(saved?.[key], defaults[key])))])) as Record<T, number>;
  };
  const cropIds = Object.keys(CROPS) as CropId[];
  const productIds = Object.keys(PROCESSING_RECIPES) as ProcessedGoodId[];
  const orderIds = Object.keys(VILLAGE_ORDERS) as OrderId[];
  const savedPlots = Array.isArray(source.farmPlots) ? source.farmPlots : fallback.farmPlots;
  const farmPlots: Array<FarmPlot | null> = Array.from({ length: FARM_RULES.plotCount }, (_, index) => {
    const plot = savedPlots[index] as Partial<FarmPlot> | null | undefined;
    if (!plot || typeof plot.cropId !== 'string' || !(plot.cropId in CROPS) || !Number.isFinite(plot.plantedAt) || !Number.isFinite(plot.readyAt) || plot.readyAt! < plot.plantedAt!) return null;
    return { cropId: plot.cropId as CropId, plantedAt: Math.max(0, plot.plantedAt!), readyAt: Math.max(0, plot.readyAt!) };
  });
  const savedJob = source.processingJob as Partial<ProcessingJob> | null | undefined;
  const recipeId = savedJob?.recipeId as ProcessedGoodId | undefined;
  const processingJob: ProcessingJob | null = savedJob && typeof recipeId === 'string' && recipeId in PROCESSING_RECIPES && Number.isFinite(savedJob.startedAt) && Number.isFinite(savedJob.readyAt) && savedJob.readyAt! >= savedJob.startedAt!
    ? { recipeId, startedAt: Math.max(0, savedJob.startedAt!), readyAt: Math.max(0, savedJob.readyAt!) }
    : null;
  const savedResult = source.lastExpeditionResult;
  const lastExpeditionResult = savedResult && (savedResult.outcome === 'victory' || savedResult.outcome === 'defeat')
    ? {
        outcome: savedResult.outcome,
        deployed: Math.min(SCOUT.capacity, Math.floor(numberOr(savedResult.deployed, 0))),
        survivors: Math.min(SCOUT.capacity, Math.floor(numberOr(savedResult.survivors, 0))),
        strength: numberOr(savedResult.strength, 0),
        threat: numberOr(savedResult.threat, 0),
        completedAt: numberOr(savedResult.completedAt, 0),
        reward: {
          xp: numberOr(savedResult.reward?.xp, 0),
          buildPower: numberOr(savedResult.reward?.buildPower, 0),
          gold: numberOr(savedResult.reward?.gold, 0),
        },
      } as ExpeditionSummary
    : null;
  return {
    ...fallback,
    ...source,
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: numberOr(source.buildPower, fallback.buildPower),
    gold: numberOr(source.gold, fallback.gold),
    elixir: numberOr(source.elixir, fallback.elixir),
    lastProductionAt: numberOr(source.lastProductionAt, fallback.lastProductionAt),
    xp: numberOr(source.xp, fallback.xp),
    buildings: normalizeBuildings(source.buildings, fallback.buildings),
    missionGitComplete: Boolean(source.missionGitComplete ?? fallback.missionGitComplete),
    missionGitClaimed: Boolean(source.missionGitClaimed ?? fallback.missionGitClaimed),
    techCiCdRevealed: Boolean(source.techCiCdRevealed ?? fallback.techCiCdRevealed),
    missionCicdComplete: Boolean(source.missionCicdComplete ?? fallback.missionCicdComplete),
    missionCicdClaimed: Boolean(source.missionCicdClaimed ?? fallback.missionCicdClaimed),
    guideStep: (source.guideStep as GuideStep) ?? fallback.guideStep,
    chapterProgress: normalizeChapterProgress(source.chapterProgress),
    scouts: Math.min(SCOUT.capacity, Math.floor(numberOr(source.scouts, fallback.scouts))),
    scoutTrainingUntil: source.scoutTrainingUntil === null || source.scoutTrainingUntil === undefined
      ? fallback.scoutTrainingUntil
      : Number.isFinite(source.scoutTrainingUntil) && source.scoutTrainingUntil > 0
        ? source.scoutTrainingUntil
        : fallback.scoutTrainingUntil,
    expeditionCompletions: Math.floor(numberOr(source.expeditionCompletions, fallback.expeditionCompletions)),
    expeditionAttemptsToday: Math.min(EXPEDITION_RULES.attemptsPerUtcDay, Math.floor(numberOr(source.expeditionAttemptsToday, fallback.expeditionAttemptsToday))),
    expeditionDay: typeof source.expeditionDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.expeditionDay) ? source.expeditionDay : fallback.expeditionDay,
    lastExpeditionAt: numberOr(source.lastExpeditionAt, fallback.lastExpeditionAt),
    lastExpeditionResult,
    cropSeeds: normalizeCounts(source.cropSeeds, cropIds, fallback.cropSeeds, FARM_RULES.maxSeedsPerCrop),
    cropInventory: normalizeCounts(source.cropInventory, cropIds, fallback.cropInventory, FARM_RULES.cropCapacity),
    processedInventory: normalizeCounts(source.processedInventory, productIds, fallback.processedInventory, FARM_RULES.productCapacity),
    farmPlots,
    processingJob,
    cropHarvests: Math.floor(numberOr(source.cropHarvests, fallback.cropHarvests)),
    ordersFulfilled: normalizeCounts(source.ordersFulfilled, orderIds, fallback.ordersFulfilled, Number.MAX_SAFE_INTEGER),
  };
}

function readLocalSave(): PersistShape {
  const base = makeInitial();
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_SAVE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<PersistShape>;
    return normalizeSave(saved, base);
  } catch {
    return base;
  }
}

function writeLocalSave(state: SliceState) {
  try {
    globalThis.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(serialize(state)));
  } catch (error) {
    console.warn('Local save is unavailable; progress will remain for this session.', error);
  }
}

function buildingClearance(type: SliceBuildingType): number {
  if (type === 'townhall') return 4.9;
  return BUILDING_CATALOG[type].clearance;
}

export function isPlacementValid(
  buildings: SliceBuilding[],
  gridX: number,
  gridY: number,
  type: SliceBuildingType = 'git_base',
): boolean {
  if (!Number.isInteger(gridX) || !Number.isInteger(gridY) || gridX < 0 || gridY < 0 || gridX >= GRID_SIZE || gridY >= GRID_SIZE) return false;
  return buildings.every((building) => {
    const dx = (building.gridX - gridX) * 4;
    const dz = (building.gridY - gridY) * 4;
    const clearance = Math.max(buildingClearance(building.type), buildingClearance(type));
    return dx * dx + dz * dz >= clearance * clearance;
  });
}

export function headquartersLevel(buildings: SliceBuilding[]): number {
  return Math.max(1, buildings.find((building) => building.type === 'townhall')?.level ?? 1);
}

export function chapterRequirements(state: Pick<SliceState, 'buildings' | 'chapterProgress' | 'missionGitClaimed' | 'missionCicdClaimed'>, chapter: ChapterId): string[] {
  const definition = CHAPTERS[chapter];
  const progress = state.chapterProgress[chapter];
  const missing: string[] = [];
  if (headquartersLevel(state.buildings) < definition.headquartersLevel) missing.push(`Upgrade the Town Hall to level ${definition.headquartersLevel}.`);
  if (!progress.lessonCompleted) missing.push('Complete every lesson section.');
  if (!progress.challengeCompleted) missing.push('Complete the practical challenge.');
  if (!progress.quizPassed) missing.push('Pass the three-question quiz.');
  if (chapter === 'git' && !state.missionGitClaimed) missing.push('Claim the First Sprint reward.');
  if (chapter === 'cicd' && !state.missionCicdClaimed) missing.push('Claim the CI/CD milestone reward.');
  if (chapter === 'docker' && !state.chapterProgress.cicd.rewardClaimed) missing.push('Complete the CI/CD chapter first.');
  for (const type of definition.requiredBuildings) {
    const building = state.buildings.find((candidate) => candidate.type === type && candidate.status === 'active');
    if (!building) missing.push(`Build and finish the ${BUILDING_CATALOG[type].name}.`);
  }
  return missing;
}

export function chapterAccessRequirement(
  state: Pick<SliceState, 'buildings' | 'missionGitClaimed' | 'missionCicdClaimed' | 'chapterProgress'>,
  chapter: ChapterId,
): string | null {
  const definition = CHAPTERS[chapter];
  if (headquartersLevel(state.buildings) < definition.headquartersLevel) {
    return `Upgrade the Town Hall to level ${definition.headquartersLevel} to unlock ${definition.title}.`;
  }
  if (chapter === 'git') {
    const git = state.buildings.find((building) => building.type === 'git_base');
    if (!git || git.status !== 'active') return 'Build and finish the Git Base before starting the Git lesson.';
    if (!state.missionGitClaimed) return 'Claim the First Sprint reward to start the Git learning chapter.';
  }
  if (chapter === 'cicd') {
    const workshop = state.buildings.find((building) => building.type === 'pipeline_workshop');
    if (!workshop || workshop.status !== 'active') return 'Build and finish the Pipeline Workshop before starting the CI/CD lesson.';
    if (!state.missionCicdClaimed) return 'Claim the CI/CD milestone reward to start its learning chapter.';
  }
  if (chapter === 'docker') {
    if (!state.chapterProgress.cicd.rewardClaimed) return 'Complete and claim the CI/CD chapter before starting Docker.';
    const yard = state.buildings.find((building) => building.type === 'docker_yard');
    if (!yard || yard.status !== 'active') return 'Build and finish the Docker Yard before starting the container lesson.';
  }
  return null;
}

function chapterReady(state: Pick<SliceState, 'buildings' | 'chapterProgress' | 'missionGitClaimed' | 'missionCicdClaimed'>, chapter: ChapterId): boolean {
  return chapterRequirements(state, chapter).length === 0;
}

function scoutGuildOnline(buildings: SliceBuilding[]) {
  return buildings.some((building) => building.type === 'automation_guild' && building.status === 'active');
}

function scoutTrainingError(state: Pick<SliceState, 'buildings' | 'scouts' | 'scoutTrainingUntil' | 'elixir'>, now: number): string | null {
  const guild = state.buildings.find((building) => building.type === 'automation_guild');
  if (!guild) return 'Build the Automation Guild before training Scouts.';
  if (guild.status !== 'active') return 'Finish Automation Guild construction before training Scouts.';
  if (state.scoutTrainingUntil !== null && state.scoutTrainingUntil > now) return 'A Scout is already training. Wait for that training slot to finish.';
  if (state.scouts >= SCOUT.capacity) return `Your Scout unit capacity is ${SCOUT.capacity}. Deploy Scouts before training more.`;
  if (state.elixir < SCOUT.trainingCostElixir) return `Training costs ${SCOUT.trainingCostElixir} Elixir; collect more from the Elixir Collector first.`;
  return null;
}

function completeExpiredTraining(state: PersistShape, now: number): PersistShape {
  if (state.scoutTrainingUntil === null || state.scoutTrainingUntil > now) return state;
  return {
    ...state,
    scouts: Math.min(SCOUT.capacity, state.scouts + 1),
    scoutTrainingUntil: null,
  };
}

function expeditionInput(state: PersistShape, now: number) {
  const capacity = calculateProduction(state.buildings, state.gold, state.elixir, state.lastProductionAt, now).caps.gold;
  return {
    guildOnline: scoutGuildOnline(state.buildings),
    scouts: state.scouts,
    trainingUntil: state.scoutTrainingUntil,
    lastExpeditionAt: state.lastExpeditionAt,
    attemptsToday: state.expeditionAttemptsToday,
    attemptDay: state.expeditionDay,
    xp: state.xp,
    buildPower: state.buildPower,
    gold: state.gold,
    goldCap: capacity,
    expeditionCompletions: state.expeditionCompletions,
  };
}

function buildingRequirementError(
  state: Pick<SliceState, 'buildings' | 'buildPower' | 'missionGitClaimed' | 'techCiCdRevealed' | 'guideStep' | 'chapterProgress'>,
  type: BuildingId,
): string | null {
  const definition = BUILDING_CATALOG[type];
  const currentHeadquarters = headquartersLevel(state.buildings);
  if (currentHeadquarters < definition.headquartersLevel) return `Locked: upgrade the Town Hall to level ${definition.headquartersLevel} to unlock ${definition.name}.`;
  if (type === 'git_base' && state.guideStep !== 'placeGit') return 'Start the first sprint with the Village Advisor before building the Git Base.';
  if (type !== 'git_base') {
    const git = state.buildings.find((building) => building.type === 'git_base');
    if (!git) return 'Locked: build a Git Base first.';
    if (git.status !== 'active') return 'Locked: wait for the Git Base construction to finish.';
  }
  if (type === 'pipeline_workshop' && (!state.missionGitClaimed || !state.techCiCdRevealed)) return 'Locked: claim the First Sprint reward to unlock the CI/CD chapter.';
  if (type === 'docker_yard' && !state.chapterProgress.cicd.rewardClaimed) return 'Locked: complete the CI/CD lesson, pipeline exercise, quiz, and chapter reward first.';
  if (state.buildPower < definition.buildPowerCost) return `Need ${definition.buildPowerCost} BuildPower for ${definition.name}; you have ${Math.floor(state.buildPower)}.`;
  return null;
}

export const useGame = create<SliceState>((set, get) => ({
  userId: null,
  localMode: false,
  loaded: false,
  claimPending: false,
  actionPending: false,
  placing: null,
  selectedId: null,
  focusRequested: 0,
  ...makeInitial(),

  init: (userId: string) => {
    if (get().loaded && get().userId === userId) return Promise.resolve();
    const existing = initRequests.get(userId);
    if (existing) return existing;
    const generation = initGeneration;
    const request = (async () => {
      const { db } = await import('@/src/lib/firebase');
      const ref = doc(db, 'slice1_players', userId);
      const snap = await getDoc(ref);
      if (generation !== initGeneration) return;
      const base = makeInitial();
      const data = snap.exists() ? snap.data() as Partial<PersistShape> : base;
      const migrated = normalizeSave(data, base);
      set({ ...migrated, userId, localMode: false, loaded: true, placing: null, selectedId: null, claimPending: false, actionPending: false });
      if (!snap.exists()) await setDoc(ref, base);
      else if ((data.schemaVersion ?? 0) < SAVE_SCHEMA_VERSION) await setDoc(ref, migrated, { merge: true });
      if (generation !== initGeneration) return;
      lastProductionPersistAt = Date.now();
      get().tick();
    })();
    initRequests.set(userId, request);
    void request.then(
      () => { if (initRequests.get(userId) === request) initRequests.delete(userId); },
      () => { if (initRequests.get(userId) === request) initRequests.delete(userId); },
    );
    return request;
  },

  initDemo: () => {
    initGeneration += 1;
    initRequests.clear();
    const saved = readLocalSave();
    set({ userId: null, localMode: true, loaded: true, placing: null, selectedId: null, claimPending: false, actionPending: false, ...saved });
    lastProductionPersistAt = Date.now();
    get().tick();
  },

  persist: () => {
    const s = get();
    if (s.localMode || !s.userId) {
      writeLocalSave(s);
      return;
    }
    const userId = s.userId;
    const payload = serialize(s);
    const previous = persistQueues.get(userId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(async () => {
      const { db } = await import('@/src/lib/firebase');
      return setDoc(doc(db, 'slice1_players', userId), payload, { merge: true });
    });
    persistQueues.set(userId, next);
    void next.catch((error: unknown) => {
      console.warn('Cloud save unavailable; continuing with a local save.', error);
      set({ userId: null, localMode: true });
      writeLocalSave(get());
    });
  },

  advanceIntro: () => {
    set({ guideStep: 'placeGit', placing: null });
    get().persist();
  },

  beginPlacingGit: () => { void get().beginPlacingBuilding('git_base'); },

  beginPlacingCicd: () => get().beginPlacingBuilding('pipeline_workshop'),

  beginPlacingBuilding: (type) => {
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current save action to finish before building.';
    const existing = state.buildings.find((building) => building.type === type);
    if (existing) {
      set({ selectedId: existing.id, placing: null });
      return `${BUILDING_CATALOG[type].name} is ${existing.status === 'active' ? 'already online' : 'already under construction'}.`;
    }
    const requirement = buildingRequirementError(state, type);
    if (requirement) return requirement;
    if (state.placing === type) { get().cancelPlacement(); return `${BUILDING_CATALOG[type].name} placement cancelled.`; }
    if (state.placing) return 'Finish or cancel the current building placement first.';
    const guideStep = type === 'git_base' ? 'placeGit' : type === 'pipeline_workshop' ? 'cicdPlacing' : state.guideStep;
    set({ placing: type, guideStep, selectedId: null });
    return null;
  },

  cancelPlacement: () => {
    const state = get();
    set({
      placing: null,
      guideStep: state.placing === 'pipeline_workshop' ? 'techRevealed' : state.guideStep,
    });
  },

  placeGitBase: (gridX, gridY) => { if (get().placing === 'git_base') get().placeBuilding(gridX, gridY); },
  placeCicdWorkshop: (gridX, gridY) => { if (get().placing === 'pipeline_workshop') get().placeBuilding(gridX, gridY); },

  placeBuilding: (gridX, gridY) => {
    const state = get();
    const type = state.placing;
    if (state.actionPending || state.claimPending) return;
    if (!type || type === 'townhall' || state.buildings.some((building) => building.type === type)) return;
    if (buildingRequirementError(state, type)) return;
    if (!isPlacementValid(state.buildings, gridX, gridY, type)) return;
    const now = Date.now();
    const definition = BUILDING_CATALOG[type];
    const building: SliceBuilding = {
      id: `${type}-${now}-${gridX}-${gridY}`,
      type,
      gridX,
      gridY,
      level: 1,
      status: 'constructing',
      underConstructionUntil: now + definition.constructionMs,
      constructionDuration: definition.constructionMs,
    };
    set({
      buildings: [...state.buildings, building],
      buildPower: Math.max(0, state.buildPower - definition.buildPowerCost),
      placing: null,
      selectedId: building.id,
      guideStep: type === 'git_base' ? 'constructing' : type === 'pipeline_workshop' ? 'cicdConstructing' : state.guideStep,
    });
    get().persist();
  },

  claimGitMission: async () => {
    const s = get();
    if (!s.missionGitComplete || s.missionGitClaimed || s.claimPending || s.actionPending) return false;
    set({ claimPending: true });
    if (!s.localMode && s.userId) {
      const userId = s.userId;
      try {
        await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
        if (get().localMode || get().userId !== userId) {
          const current = get();
          if (current.missionGitComplete && !current.missionGitClaimed) {
            set({
              claimPending: false,
              missionGitClaimed: true,
              buildPower: current.buildPower + GIT_MISSION_REWARD,
              techCiCdRevealed: true,
              guideStep: 'techRevealed',
            });
            get().persist();
          } else {
            set({ claimPending: false });
          }
          return current.missionGitComplete && !current.missionGitClaimed;
        }
        const { db } = await import('@/src/lib/firebase');
        const ref = doc(db, 'slice1_players', userId);
        const result = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          const remote = snapshot.data() as Partial<PersistShape> | undefined;
          const buildPower = remote?.buildPower ?? get().buildPower;
          if (!snapshot.exists()) return { status: 'not-ready' as const, buildPower };
          if (remote?.missionGitClaimed) return { status: 'already-claimed' as const, buildPower };
          const remoteState = normalizeSave(remote);
          const gitOnline = remoteState.buildings.some((building) => building.type === 'git_base' && building.status === 'active');
          if (!remoteState.missionGitComplete || !gitOnline) return { status: 'not-ready' as const, buildPower };
          transaction.update(ref, {
            buildPower: increment(GIT_MISSION_REWARD),
            missionGitClaimed: true,
            techCiCdRevealed: true,
            guideStep: 'techRevealed',
          });
          return { status: 'awarded' as const, buildPower: buildPower + GIT_MISSION_REWARD };
        });
        if (result.status === 'not-ready') {
          set({ claimPending: false });
          return false;
        }
        set({
          claimPending: false,
          missionGitClaimed: true,
          buildPower: result.buildPower,
          techCiCdRevealed: true,
          guideStep: 'techRevealed',
        });
        return result.status === 'awarded';
      } catch (error) {
        console.warn('Mission reward could not be saved yet.', error);
        const current = get();
        set({ userId: null, localMode: true, claimPending: false });
        if (current.missionGitComplete && !current.missionGitClaimed) {
          set({
            missionGitClaimed: true,
            buildPower: current.buildPower + GIT_MISSION_REWARD,
            techCiCdRevealed: true,
            guideStep: 'techRevealed',
          });
          get().persist();
          return true;
        }
        return false;
      }
    }
    set({
      claimPending: false,
      missionGitClaimed: true,
      buildPower: s.buildPower + GIT_MISSION_REWARD,
      techCiCdRevealed: true,
      guideStep: 'techRevealed',
    });
    get().persist();
    return true;
  },

  claimCicdMission: async () => {
    const state = get();
    if (!state.missionCicdComplete || state.missionCicdClaimed || state.claimPending || state.actionPending) return false;
    set({ claimPending: true });
    if (!state.localMode && state.userId) {
      const userId = state.userId;
      try {
        await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
        if (get().localMode || get().userId !== userId) {
          const current = get();
          if (current.missionCicdComplete && !current.missionCicdClaimed) {
            set({
              claimPending: false,
              missionCicdClaimed: true,
              buildPower: current.buildPower + CICD_MISSION_REWARD,
              guideStep: 'dockerNext',
            });
            get().persist();
            return true;
          }
          set({ claimPending: false });
          return false;
        }
        const { db } = await import('@/src/lib/firebase');
        const ref = doc(db, 'slice1_players', userId);
        const result = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          const remote = snapshot.data() as Partial<PersistShape> | undefined;
          const buildPower = remote?.buildPower ?? get().buildPower;
          if (!snapshot.exists()) return { status: 'not-ready' as const, buildPower };
          if (remote?.missionCicdClaimed) return { status: 'already-claimed' as const, buildPower };
          const remoteState = normalizeSave(remote);
          const pipelineOnline = remoteState.buildings.some((building) => building.type === 'pipeline_workshop' && building.status === 'active');
          if (!remoteState.missionGitClaimed || !remoteState.missionCicdComplete || !pipelineOnline) return { status: 'not-ready' as const, buildPower };
          transaction.update(ref, {
            buildPower: increment(CICD_MISSION_REWARD),
            missionCicdClaimed: true,
            guideStep: 'dockerNext',
          });
          return { status: 'awarded' as const, buildPower: buildPower + CICD_MISSION_REWARD };
        });
        if (result.status === 'not-ready') {
          set({ claimPending: false });
          return false;
        }
        set({
          claimPending: false,
          missionCicdClaimed: true,
          buildPower: result.buildPower,
          guideStep: 'dockerNext',
        });
        return result.status === 'awarded';
      } catch (error) {
        console.warn('CI/CD mission reward could not be saved yet.', error);
        const current = get();
        set({ userId: null, localMode: true, claimPending: false });
        if (current.missionCicdComplete && !current.missionCicdClaimed) {
          set({
            missionCicdClaimed: true,
            buildPower: current.buildPower + CICD_MISSION_REWARD,
            guideStep: 'dockerNext',
          });
          get().persist();
          return true;
        }
        return false;
      }
    }
    set({
      claimPending: false,
      missionCicdClaimed: true,
      buildPower: state.buildPower + CICD_MISSION_REWARD,
      guideStep: 'dockerNext',
    });
    get().persist();
    return true;
  },

  markLessonSection: (chapter, sectionId) => {
    const state = get();
    const definition = CHAPTERS[chapter];
    const progress = state.chapterProgress[chapter];
    if (chapterAccessRequirement(state, chapter) || !definition.lessonSections.some((section) => section.id === sectionId)) return false;
    if (progress.lessonSections.includes(sectionId)) return true;
    const lessonSections = [...progress.lessonSections, sectionId];
    const lessonCompleted = lessonSections.length === definition.lessonSections.length;
    const newlyCompleted = lessonCompleted && !progress.lessonCompleted;
    set({
      chapterProgress: { ...state.chapterProgress, [chapter]: { ...progress, lessonSections, lessonCompleted } },
      xp: state.xp + (newlyCompleted ? definition.xpRewards.lesson : 0),
    });
    get().persist();
    return true;
  },

  completeChallengeStep: (chapter, choiceId) => {
    const state = get();
    const definition = CHAPTERS[chapter];
    const progress = state.chapterProgress[chapter];
    const accessRequirement = chapterAccessRequirement(state, chapter);
    if (accessRequirement) return accessRequirement;
    if (!progress.lessonCompleted) return 'Complete the lesson before starting the practical challenge.';
    if (progress.challengeCompleted) return 'Practical challenge already completed.';
    const step = definition.challengeSteps[progress.challengeStep];
    if (!step) return 'Practical challenge is already complete.';
    const choice = step.choices.find((candidate) => candidate.id === choiceId);
    if (!choice) return 'Choose one of the available actions.';
    if (choice.id !== step.correctChoiceId) return choice.response;
    const challengeStep = progress.challengeStep + 1;
    const challengeCompleted = challengeStep >= definition.challengeSteps.length;
    set({
      chapterProgress: { ...state.chapterProgress, [chapter]: { ...progress, challengeStep, challengeCompleted } },
      xp: state.xp + (challengeCompleted ? definition.xpRewards.challenge : 0),
    });
    get().persist();
    return step.success;
  },

  answerQuiz: (chapter, questionId, answerId) => {
    const state = get();
    const definition = CHAPTERS[chapter];
    const progress = state.chapterProgress[chapter];
    const question = definition.quiz.find((item) => item.id === questionId);
    if (chapterAccessRequirement(state, chapter) || !progress.lessonCompleted || !progress.challengeCompleted || progress.quizPassed || !question?.answers.some((answer) => answer.id === answerId)) return;
    const nextProgress = { ...progress, quizAnswers: { ...progress.quizAnswers, [questionId]: answerId } };
    set({ chapterProgress: { ...state.chapterProgress, [chapter]: nextProgress } });
    get().persist();
  },

  submitQuiz: (chapter) => {
    const state = get();
    const definition = CHAPTERS[chapter];
    const progress = state.chapterProgress[chapter];
    const missing = definition.quiz.filter((question) => !progress.quizAnswers[question.id]).length;
    if (chapterAccessRequirement(state, chapter) || !progress.lessonCompleted || !progress.challengeCompleted || progress.quizPassed || missing > 0) {
      return { passed: false, score: 0, total: definition.quiz.length, missing };
    }
    const score = definition.quiz.filter((question) => progress.quizAnswers[question.id] === question.correctAnswerId).length;
    const passed = score === definition.quiz.length;
    set({
      chapterProgress: { ...state.chapterProgress, [chapter]: { ...progress, quizAttempts: progress.quizAttempts + 1, quizPassed: passed } },
      xp: state.xp + (passed ? definition.xpRewards.quiz : 0),
    });
    get().persist();
    return { passed, score, total: definition.quiz.length, missing: 0 };
  },

  claimChapterReward: async (chapter) => {
    const initial = get();
    const definition = CHAPTERS[chapter];
    const currentProgress = initial.chapterProgress[chapter];
    if (initial.actionPending || currentProgress.rewardClaimed || !chapterReady(initial, chapter)) return false;
    set({ actionPending: true });
    const applyLocal = () => {
      const state = get();
      const progress = state.chapterProgress[chapter];
      if (progress.rewardClaimed || !chapterReady(state, chapter)) { set({ actionPending: false }); return false; }
      set({
        actionPending: false,
        xp: state.xp + definition.completionReward.xp,
        buildPower: state.buildPower + definition.completionReward.buildPower,
        chapterProgress: { ...state.chapterProgress, [chapter]: { ...progress, completed: true, rewardClaimed: true } },
      });
      get().persist();
      return true;
    };
    if (initial.localMode || !initial.userId) return applyLocal();

    const userId = initial.userId;
    try {
      await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
      if (get().localMode || get().userId !== userId) return applyLocal();
      const { db } = await import('@/src/lib/firebase');
      const ref = doc(db, 'slice1_players', userId);
      const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const remote = normalizeSave(snapshot.data() as Partial<PersistShape> | undefined);
        const remoteState = { buildings: remote.buildings, chapterProgress: remote.chapterProgress, missionGitClaimed: remote.missionGitClaimed, missionCicdClaimed: remote.missionCicdClaimed };
        const progress = remote.chapterProgress[chapter];
        if (!snapshot.exists() || progress.rewardClaimed || !chapterReady(remoteState, chapter)) return { awarded: false, data: remote };
        const updatedProgress = { ...remote.chapterProgress, [chapter]: { ...progress, completed: true, rewardClaimed: true } };
        const updated = { ...remote, xp: remote.xp + definition.completionReward.xp, buildPower: remote.buildPower + definition.completionReward.buildPower, chapterProgress: updatedProgress };
        transaction.update(ref, {
          xp: updated.xp,
          buildPower: updated.buildPower,
          chapterProgress: updatedProgress,
        });
        return { awarded: true, data: updated };
      });
      if (result.awarded) {
        set({ actionPending: false, xp: result.data.xp, buildPower: result.data.buildPower, chapterProgress: result.data.chapterProgress });
      } else {
        set({ actionPending: false });
      }
      return result.awarded;
    } catch (error) {
      console.warn('Chapter reward could not be saved to the cloud; continuing in local mode.', error);
      set({ userId: null, localMode: true, actionPending: false });
      return applyLocal();
    }
  },

  upgradeHeadquarters: async () => {
    const initial = get();
    if (initial.actionPending) return 'Another progression action is still saving.';
    const level = headquartersLevel(initial.buildings);
    const chapter: ChapterId | null = level === 1 ? 'git' : level === 2 ? 'cicd' : null;
    if (!chapter) return 'No further headquarters upgrade is implemented in this curriculum slice.';
    const definition = CHAPTERS[chapter];
    const progress = initial.chapterProgress[chapter];
    const requirements = chapterRequirements(initial, chapter);
    if (!progress.rewardClaimed || requirements.length) return `Complete ${definition.title} first: ${requirements.join(' ') || 'claim its chapter reward.'}`;
    const cost = definition.headquartersUpgrade;
    if (!cost) return 'The next curriculum stage is not available yet.';
    const missing: string[] = [];
    if (initial.xp < cost.xp) missing.push(`${cost.xp - initial.xp} more XP`);
    if (initial.buildPower < cost.buildPower) missing.push(`${cost.buildPower - initial.buildPower} more BuildPower`);
    if (initial.gold < cost.gold) missing.push(`${cost.gold - initial.gold} more Gold`);
    if (initial.elixir < cost.elixir) missing.push(`${cost.elixir - initial.elixir} more Elixir`);
    if (missing.length) return `Upgrade requires ${cost.xp} XP, ${cost.buildPower} BuildPower, ${cost.gold} Gold, and ${cost.elixir} Elixir. Still needed: ${missing.join(', ')}.`;
    set({ actionPending: true });
    const applyLocal = () => {
      const state = get();
      const latestLevel = headquartersLevel(state.buildings);
      const latestProgress = state.chapterProgress[chapter];
      if (latestLevel !== level || !latestProgress.rewardClaimed || !chapterReady(state, chapter)) { set({ actionPending: false }); return 'Headquarters state changed; review the upgrade requirements.'; }
      if (state.xp < cost.xp || state.buildPower < cost.buildPower || state.gold < cost.gold || state.elixir < cost.elixir) { set({ actionPending: false }); return 'Resources changed while saving. Review the headquarters upgrade costs.'; }
      const townhall = state.buildings.find((building) => building.type === 'townhall');
      if (!townhall) { set({ actionPending: false }); return 'The headquarters is missing; the village save needs repair.'; }
      const buildings = state.buildings.map((building) => building.id === townhall.id ? { ...building, level: level + 1 } : building);
      set({
        actionPending: false,
        buildings,
        buildPower: state.buildPower - cost.buildPower,
        gold: state.gold - cost.gold,
        elixir: state.elixir - cost.elixir,
        guideStep: 'techRevealed',
      });
      get().persist();
      return null;
    };
    if (initial.localMode || !initial.userId) return applyLocal();

    const userId = initial.userId;
    try {
      await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
      if (get().localMode || get().userId !== userId) return applyLocal();
      const { db } = await import('@/src/lib/firebase');
      const ref = doc(db, 'slice1_players', userId);
      const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        const remote = normalizeSave(snapshot.data() as Partial<PersistShape> | undefined);
        const remoteLevel = headquartersLevel(remote.buildings);
        const remoteChapter: ChapterId | null = remoteLevel === 1 ? 'git' : remoteLevel === 2 ? 'cicd' : null;
        if (!snapshot.exists() || remoteLevel !== level || remoteChapter !== chapter || !remote.chapterProgress[chapter].rewardClaimed || !chapterReady(remote, chapter)) return { upgraded: false, message: 'Cloud progression is not ready for this upgrade.' };
        if (remote.xp < cost.xp || remote.buildPower < cost.buildPower || remote.gold < cost.gold || remote.elixir < cost.elixir) return { upgraded: false, message: 'Cloud resources do not meet the upgrade cost yet.' };
        const townhall = remote.buildings.find((building) => building.type === 'townhall');
        if (!townhall) return { upgraded: false, message: 'The cloud save has no headquarters.' };
        const buildings = remote.buildings.map((building) => building.id === townhall.id ? { ...building, level: level + 1 } : building);
        transaction.update(ref, { buildings, buildPower: remote.buildPower - cost.buildPower, gold: remote.gold - cost.gold, elixir: remote.elixir - cost.elixir });
        return { upgraded: true, buildings, buildPower: remote.buildPower - cost.buildPower, gold: remote.gold - cost.gold, elixir: remote.elixir - cost.elixir };
      });
      if (!result.upgraded) { set({ actionPending: false }); return result.message; }
      set({ actionPending: false, buildings: result.buildings, buildPower: result.buildPower, gold: result.gold, elixir: result.elixir, guideStep: 'techRevealed' });
      return null;
    } catch (error) {
      console.warn('Headquarters upgrade could not be saved to the cloud; continuing in local mode.', error);
      set({ userId: null, localMode: true });
      return applyLocal();
    }
  },

  collectProductionNow: () => get().tick(),

  trainScout: async () => {
    get().tick();
    const initial = get();
    const now = Date.now();
    if (initial.actionPending || initial.claimPending) return 'Wait for the current village action to finish.';
    const initialError = scoutTrainingError(initial, now);
    if (initialError) return initialError;
    set({ actionPending: true });
    const applyLocal = () => {
      const state = get();
      const error = scoutTrainingError(state, Date.now());
      if (error) { set({ actionPending: false }); return error; }
      set({ actionPending: false, elixir: state.elixir - SCOUT.trainingCostElixir, scoutTrainingUntil: now + SCOUT.trainingMs });
      get().persist();
      return null;
    };
    if (initial.localMode || !initial.userId) return applyLocal();

    const userId = initial.userId;
    try {
      await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
      if (get().localMode || get().userId !== userId) return applyLocal();
      const { db } = await import('@/src/lib/firebase');
      const ref = doc(db, 'slice1_players', userId);
      const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) return { started: false as const, message: 'The village cloud save is missing. Reload it before training.' };
        const remote = completeExpiredTraining(normalizeSave(snapshot.data() as Partial<PersistShape>), now);
        const error = scoutTrainingError(remote, now);
        if (error) return { started: false as const, message: error };
        const scoutTrainingUntil = now + SCOUT.trainingMs;
        const elixir = remote.elixir - SCOUT.trainingCostElixir;
        transaction.update(ref, { scouts: remote.scouts, elixir, scoutTrainingUntil });
        return { started: true as const, scouts: remote.scouts, elixir, scoutTrainingUntil };
      });
      if (!result.started) { set({ actionPending: false }); return result.message; }
      set({ actionPending: false, scouts: result.scouts, elixir: result.elixir, scoutTrainingUntil: result.scoutTrainingUntil });
      return null;
    } catch (error) {
      console.warn('Scout training could not be confirmed in the cloud save.', error);
      set({ actionPending: false });
      return 'Training could not be confirmed with the cloud save. Reconnect and refresh before trying again.';
    }
  },

  runExpedition: async (deployed) => {
    get().tick();
    const initial = get();
    const now = Date.now();
    if (initial.actionPending || initial.claimPending) return { status: 'blocked', message: 'Wait for the current village action to finish.' };
    const initialSettlement = settleExpedition(expeditionInput(initial, now), deployed, now);
    if (initialSettlement.ready === false) return { status: 'blocked', message: initialSettlement.gate.message };
    set({ actionPending: true });
    const applyLocal = (): ExpeditionActionResult => {
      const state = get();
      const settlement = settleExpedition(expeditionInput(state, now), deployed, now);
      if (settlement.ready === false) {
        set({ actionPending: false });
        return { status: 'blocked', message: settlement.gate.message };
      }
      set({
        actionPending: false,
        scouts: settlement.scouts,
        expeditionDay: settlement.today,
        expeditionAttemptsToday: settlement.attemptsToday,
        lastExpeditionAt: settlement.lastExpeditionAt,
        expeditionCompletions: settlement.expeditionCompletions,
        lastExpeditionResult: settlement.lastExpeditionResult,
        xp: settlement.xp,
        buildPower: settlement.buildPower,
        gold: settlement.gold,
      });
      get().persist();
      return { status: settlement.lastExpeditionResult.outcome, summary: settlement.lastExpeditionResult };
    };
    if (initial.localMode || !initial.userId) return applyLocal();

    const userId = initial.userId;
    try {
      await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
      if (get().localMode || get().userId !== userId) return applyLocal();
      const { db } = await import('@/src/lib/firebase');
      const ref = doc(db, 'slice1_players', userId);
      const result = await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) return { settled: false as const, message: 'The village cloud save is missing. Reload it before starting an expedition.' };
        const remote = completeExpiredTraining(normalizeSave(snapshot.data() as Partial<PersistShape>), now);
        const settlement = settleExpedition(expeditionInput(remote, now), deployed, now);
        if (settlement.ready === false) return { settled: false as const, message: settlement.gate.message };
        transaction.update(ref, {
          scouts: settlement.scouts,
          scoutTrainingUntil: remote.scoutTrainingUntil,
          expeditionDay: settlement.today,
          expeditionAttemptsToday: settlement.attemptsToday,
          lastExpeditionAt: settlement.lastExpeditionAt,
          expeditionCompletions: settlement.expeditionCompletions,
          lastExpeditionResult: settlement.lastExpeditionResult,
          xp: settlement.xp,
          buildPower: settlement.buildPower,
          gold: settlement.gold,
        });
        return { settled: true as const, settlement, scoutTrainingUntil: remote.scoutTrainingUntil };
      });
      if (!result.settled) {
        set({ actionPending: false });
        return { status: 'blocked', message: result.message };
      }
      const settlement = result.settlement;
      set({
        actionPending: false,
        scouts: settlement.scouts,
        scoutTrainingUntil: result.scoutTrainingUntil,
        expeditionDay: settlement.today,
        expeditionAttemptsToday: settlement.attemptsToday,
        lastExpeditionAt: settlement.lastExpeditionAt,
        expeditionCompletions: settlement.expeditionCompletions,
        lastExpeditionResult: settlement.lastExpeditionResult,
        xp: settlement.xp,
        buildPower: settlement.buildPower,
        gold: settlement.gold,
      });
      return { status: settlement.lastExpeditionResult.outcome, summary: settlement.lastExpeditionResult };
    } catch (error) {
      console.warn('The expedition result could not be confirmed in the cloud save.', error);
      set({ actionPending: false });
      return { status: 'blocked', message: 'The result could not be confirmed with the cloud save. Reconnect and refresh before another expedition.' };
    }
  },

  plantCrop: (plotIndex, cropId, now = Date.now()) => {
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= FARM_RULES.plotCount) return 'Choose one of the three farm plots.';
    const farm = state.buildings.find((building) => building.type === 'crop_farm');
    if (!farm) return 'Build the Crop Farm to plant crops.';
    if (farm.status !== 'active') return 'Wait for Crop Farm construction to finish.';
    if (state.farmPlots[plotIndex]) return 'Harvest or clear this plot before planting again.';
    if (state.cropSeeds[cropId] < 1) return `No ${CROPS[cropId].name} seeds remain. Harvesting a crop returns a seed.`;
    const growthMs = Math.max(1_000, Math.ceil(CROPS[cropId].growthMs / Math.max(1, farm.level)));
    const farmPlots = [...state.farmPlots];
    farmPlots[plotIndex] = { cropId, plantedAt: now, readyAt: now + growthMs };
    set({
      farmPlots,
      cropSeeds: { ...state.cropSeeds, [cropId]: state.cropSeeds[cropId] - 1 },
    });
    get().persist();
    return `${CROPS[cropId].name} planted. It will be ready in ${Math.ceil(growthMs / 1000)} seconds.`;
  },

  harvestCrop: (plotIndex, now = Date.now()) => {
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    const plot = state.farmPlots[plotIndex];
    if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= FARM_RULES.plotCount || !plot) return 'This plot has no crop to harvest.';
    const crop = CROPS[plot.cropId];
    if (now < plot.readyAt) return `${crop.name} is still growing. ${Math.ceil((plot.readyAt - now) / 1000)} seconds remain.`;
    const inventoryCount = Object.values(state.cropInventory).reduce((total, amount) => total + amount, 0);
    if (inventoryCount + crop.yield > FARM_RULES.cropCapacity) return `Crop storage is full (${FARM_RULES.cropCapacity}). Sell or deliver crops before harvesting.`;
    const farmPlots = [...state.farmPlots];
    farmPlots[plotIndex] = null;
    set({
      farmPlots,
      cropSeeds: { ...state.cropSeeds, [plot.cropId]: Math.min(FARM_RULES.maxSeedsPerCrop, state.cropSeeds[plot.cropId] + crop.seedReturn) },
      cropInventory: { ...state.cropInventory, [plot.cropId]: state.cropInventory[plot.cropId] + crop.yield },
      cropHarvests: state.cropHarvests + 1,
    });
    get().persist();
    return `Harvested ${crop.yield} ${crop.name.toLowerCase()} and returned ${crop.seedReturn} seed.`;
  },

  startProcessing: (recipeId, now = Date.now()) => {
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    const workshop = state.buildings.find((building) => building.type === 'processing_workshop');
    if (!workshop) return 'Build the Processing Workshop to make farm products.';
    if (workshop.status !== 'active') return 'Wait for Processing Workshop construction to finish.';
    if (state.processingJob) return `The workshop is already processing ${PROCESSING_RECIPES[state.processingJob.recipeId].name}.`;
    const recipe = PROCESSING_RECIPES[recipeId];
    if (state.cropInventory[recipe.inputCrop] < recipe.inputAmount) return `Need ${recipe.inputAmount} ${CROPS[recipe.inputCrop].name.toLowerCase()} to make ${recipe.name}.`;
    const durationMs = Math.max(1_000, Math.ceil(recipe.durationMs / Math.max(1, workshop.level)));
    set({
      cropInventory: { ...state.cropInventory, [recipe.inputCrop]: state.cropInventory[recipe.inputCrop] - recipe.inputAmount },
      processingJob: { recipeId, startedAt: now, readyAt: now + durationMs },
    });
    get().persist();
    return `${recipe.name} started. It will be ready in ${Math.ceil(durationMs / 1000)} seconds.`;
  },

  collectProcessed: (now = Date.now()) => {
    const state = get();
    const job = state.processingJob;
    if (!job) return 'There is no finished product to collect.';
    if (now < job.readyAt) return `${PROCESSING_RECIPES[job.recipeId].name} is still processing. ${Math.ceil((job.readyAt - now) / 1000)} seconds remain.`;
    const recipe = PROCESSING_RECIPES[job.recipeId];
    const productCount = Object.values(state.processedInventory).reduce((total, amount) => total + amount, 0);
    if (productCount + recipe.outputAmount > FARM_RULES.productCapacity) return `Product storage is full (${FARM_RULES.productCapacity}). Fulfil an order or sell products before collecting.`;
    set({
      processingJob: null,
      processedInventory: { ...state.processedInventory, [job.recipeId]: state.processedInventory[job.recipeId] + recipe.outputAmount },
    });
    get().persist();
    return `Collected ${recipe.outputAmount} ${recipe.name.toLowerCase()}.`;
  },

  sellCrop: (cropId, amount = Number.MAX_SAFE_INTEGER, now = Date.now()) => {
    get().tick(now);
    const state = get();
    const crop = CROPS[cropId];
    if (!Number.isInteger(amount) || amount < 1) return 'Choose a positive amount to sell.';
    const cap = calculateProduction(state.buildings, state.gold, state.elixir, state.lastProductionAt, now).caps.gold;
    const space = Math.max(0, cap - state.gold);
    const quantity = Math.min(Math.floor(amount), state.cropInventory[cropId], Math.floor(space / crop.goldPerUnit));
    if (quantity < 1) return state.cropInventory[cropId] < 1 ? `No ${crop.name.toLowerCase()} to sell.` : 'Gold storage has no room for this sale. Spend Gold or raise the storage cap first.';
    const gold = quantity * crop.goldPerUnit;
    set({ cropInventory: { ...state.cropInventory, [cropId]: state.cropInventory[cropId] - quantity }, gold: state.gold + gold });
    get().persist();
    return `Sold ${quantity} ${crop.name.toLowerCase()} for ${gold} Gold${quantity < amount ? ' (limited by storage space)' : ''}.`;
  },

  sellProduct: (goodId, amount = Number.MAX_SAFE_INTEGER, now = Date.now()) => {
    get().tick(now);
    const state = get();
    const product = PROCESSING_RECIPES[goodId];
    if (!Number.isInteger(amount) || amount < 1) return 'Choose a positive amount to sell.';
    const cap = calculateProduction(state.buildings, state.gold, state.elixir, state.lastProductionAt, now).caps.gold;
    const space = Math.max(0, cap - state.gold);
    const quantity = Math.min(Math.floor(amount), state.processedInventory[goodId], Math.floor(space / product.goldPerUnit));
    if (quantity < 1) return state.processedInventory[goodId] < 1 ? `No ${product.name.toLowerCase()} to sell.` : 'Gold storage has no room for this sale. Spend Gold or raise the storage cap first.';
    const gold = quantity * product.goldPerUnit;
    set({ processedInventory: { ...state.processedInventory, [goodId]: state.processedInventory[goodId] - quantity }, gold: state.gold + gold });
    get().persist();
    return `Sold ${quantity} ${product.name.toLowerCase()} for ${gold} Gold${quantity < amount ? ' (limited by storage space)' : ''}.`;
  },

  fulfillOrder: (orderId, now = Date.now()) => {
    get().tick(now);
    const state = get();
    const order = VILLAGE_ORDERS[orderId];
    const missing: string[] = [];
    for (const [cropId, amount] of Object.entries(order.cropRequirements) as Array<[CropId, number]>) {
      const have = state.cropInventory[cropId];
      if (have < amount) missing.push(`${amount - have} more ${CROPS[cropId].name.toLowerCase()}`);
    }
    for (const [goodId, amount] of Object.entries(order.productRequirements) as Array<[ProcessedGoodId, number]>) {
      const have = state.processedInventory[goodId];
      if (have < amount) missing.push(`${amount - have} more ${PROCESSING_RECIPES[goodId].name.toLowerCase()}`);
    }
    if (missing.length) return `Order not ready. Deliver ${missing.join(' and ')}.`;

    const goldCap = calculateProduction(state.buildings, state.gold, state.elixir, state.lastProductionAt, now).caps.gold;
    const goldSpace = Math.max(0, goldCap - state.gold);
    if (goldSpace < order.reward.gold) return `Order paused: free ${order.reward.gold - goldSpace} more Gold storage before delivery. Your goods are still in storage.`;
    const goldReward = order.reward.gold;
    const cropInventory = { ...state.cropInventory };
    const processedInventory = { ...state.processedInventory };
    for (const [cropId, amount] of Object.entries(order.cropRequirements) as Array<[CropId, number]>) cropInventory[cropId] -= amount;
    for (const [goodId, amount] of Object.entries(order.productRequirements) as Array<[ProcessedGoodId, number]>) processedInventory[goodId] -= amount;
    set({
      cropInventory,
      processedInventory,
      buildPower: state.buildPower + order.reward.buildPower,
      gold: state.gold + goldReward,
      xp: state.xp + order.reward.xp,
      ordersFulfilled: { ...state.ordersFulfilled, [orderId]: state.ordersFulfilled[orderId] + 1 },
    });
    get().persist();
    return `Order fulfilled: +${order.reward.buildPower} BuildPower, +${goldReward} Gold, +${order.reward.xp} XP.`;
  },

  upgradeBuilding: (buildingId) => {
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    const building = state.buildings.find((item) => item.id === buildingId);
    if (!building || building.type === 'townhall') return 'Select a village building before upgrading it.';
    if (building.status !== 'active') return 'Finish construction before upgrading this building.';
    if (building.level >= BUILDING_UPGRADE_RULES.maxLevel) return `This building is already level ${BUILDING_UPGRADE_RULES.maxLevel}.`;
    const buildPowerCost = BUILDING_UPGRADE_RULES.buildPowerPerLevel * building.level;
    const goldCost = BUILDING_UPGRADE_RULES.goldPerLevel * building.level;
    if (state.buildPower < buildPowerCost || state.gold < goldCost) return `Upgrade costs ${buildPowerCost} BuildPower and ${goldCost} Gold. You have ${Math.floor(state.buildPower)} BuildPower and ${Math.floor(state.gold)} Gold.`;
    set({
      buildings: state.buildings.map((item) => item.id === building.id ? { ...item, level: item.level + 1 } : item),
      buildPower: state.buildPower - buildPowerCost,
      gold: state.gold - goldCost,
    });
    get().persist();
    return `${BUILDING_CATALOG[building.type].name} upgraded to level ${building.level + 1}.`;
  },

  select: (id) => set({ selectedId: id }),

  requestFocus: () => set((s) => ({ focusRequested: s.focusRequested + 1 })),

  tick: (now = Date.now()) => {
    const s = get();
    let changed = false;
    const buildings = s.buildings.map((b) => {
      if (b.status === 'constructing' && b.underConstructionUntil && now >= b.underConstructionUntil) {
        changed = true;
        return { ...b, status: 'active' as BuildingStatus, underConstructionUntil: null };
      }
      return b;
    });
    const patch: Partial<SliceState> = {};
    if (s.scoutTrainingUntil !== null && now >= s.scoutTrainingUntil) {
      patch.scouts = Math.min(SCOUT.capacity, s.scouts + 1);
      patch.scoutTrainingUntil = null;
      changed = true;
    }
    const gitDone = buildings.some((b) => b.type === 'git_base' && b.status === 'active');
    const cicdDone = buildings.some((b) => b.type === 'pipeline_workshop' && b.status === 'active');
    const production = calculateProduction(s.buildings, s.gold, s.elixir, s.lastProductionAt, now);
    if (changed) patch.buildings = buildings;
    if (changed || production.rates.gold > 0 || production.rates.elixir > 0) {
      patch.lastProductionAt = now;
      patch.gold = production.gold;
      patch.elixir = production.elixir;
    }
    if (gitDone && !s.missionGitComplete) {
      patch.missionGitComplete = true;
      // only advance the guide if the player hasn't moved past it
      if (s.guideStep === 'constructing') patch.guideStep = 'gitActive';
    }
    if (cicdDone && !s.missionCicdComplete) {
      patch.missionCicdComplete = true;
      if (s.guideStep === 'cicdConstructing') patch.guideStep = 'cicdComplete';
    }
    const shouldPersist = changed || now - lastProductionPersistAt >= PRODUCTION_SAVE_INTERVAL_MS;
    if (Object.keys(patch).length > 0) set(patch as SliceState);
    if (shouldPersist) {
      lastProductionPersistAt = now;
      get().persist();
    }
  },
}));
