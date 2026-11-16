import { create } from 'zustand';
import { doc, getDoc, increment, runTransaction, setDoc } from 'firebase/firestore';
import { BUILDING_CATALOG, BUILDING_UPGRADE_RULES, CHAPTERS, CONTAINER_IMAGES, CROPS, DAILY_MISSIONS, EXPEDITION_RULES, FARM_RULES, INITIAL_ELIXIR, INITIAL_GOLD, MAX_TRAINING_QUEUE, PROCESSING_RECIPES, PRODUCTION_SAVE_INTERVAL_MS, REPOSITORY_NETWORK, SCOUT, TROOP_CATALOG, VILLAGE_ORDERS, type BuildingId, type ChapterId, type ContainerImageId, type CropId, type DailyMissionId, type OrderId, type ProcessedGoodId, type RepositoryId, type TroopId } from '@/src/game/content/definitions';
import { calculateProduction, evaluateExpedition, settleExpedition, settleInfiltration, INFILTRATION_TARGETS, INFILTRATION_STRATEGIES, utcDayKey, type InfiltrationStrategyId, type InfiltrationTargetId, type LastOperationSummary } from '@/src/game/state/activities';
import { battleStars, battleTick, createBattle, deployTroop, endBattle, type BattleState } from '@/src/game/state/battle';
import { DEMO_PLAYERS } from '@/src/game/content/demoPlayers';
import { DEMO_CLANS, clanDisplayName, clanJoinError, demoClanById, validateClanName, type CustomClan } from '@/src/game/content/demoClans';
import { REPOSITORY_FORK_DURATION_MS, type ActiveRepositoryFork } from '@/src/game/state/repositoryFork';
import { CONTAINER_IMAGE_BUILD_MS, type ActiveContainerImageBuild } from '@/src/game/state/dockerLifecycle';
import { devopsResourceCapacities } from '@/src/game/state/devopsResources';
import { DEFAULT_DEMO_CLAN_OFFICERS, DEFAULT_DEMO_CLAN_ROSTER, DEMO_CLAN_NPCS, demoClanContributionReputation, type ClanDemoInviteStatus, type ClanDemoNpcId, type ClanDemoResourceId } from '@/src/game/state/clanDemo';

// ---- Vertical Slice #1 domain --------------------------------------------
// Isolated from the legacy UserStats schema: persisted under slice1_players/{uid}.

export type SliceBuildingType = 'townhall' | BuildingId;
export type BuildingStatus = 'active' | 'constructing' | 'queued';
export type BuilderAiPriority = 'resource' | 'level' | 'balanced';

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
  /** next level being built, when this construction is an upgrade */
  pendingUpgradeLevel?: number | null;
  /** insertion time for a queued builder order */
  builderQueuedAt?: number | null;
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
  | 'dockerNext'
  | 'battlePath'    // Barracks built; Patch guides troops → search → battle
  | 'battleComplete'; // first battle won

export const GRID_SIZE = 17;
export const WORLD_TILE_SIZE = 4;
export const LEGACY_GRID_SIZE = 12;
export const LEGACY_GRID_OFFSET = Math.floor((GRID_SIZE - LEGACY_GRID_SIZE) / 2);
export const GIT_CONSTRUCTION_MS = 15000;
export const GIT_MISSION_REWARD = 250;
export const CICD_COST = 200;
export const CICD_CONSTRUCTION_MS = 20000;
export const CICD_MISSION_REWARD = 300;
export const INITIAL_BUILDPOWER = 500;
export const STARTING_BUILDER_COUNT = 2;
export const GIT_COST = BUILDING_CATALOG.git_base.buildPowerCost;
export const SAVE_SCHEMA_VERSION = 10;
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

function emptyDailyMissionProgress(): Record<DailyMissionId, number> {
  return { harvest_crops: 0, fulfill_order: 0, finish_construction: 0, upgrade_building: 0, fork_repository: 0, run_container: 0, complete_expedition: 0, infiltration_drill: 0 };
}

type DailyMissionState = Pick<PersistShape, 'dailyMissionDay' | 'dailyMissionProgress' | 'dailyMissionClaimed'>;

function dailyMissionStateFor(state: DailyMissionState, now: number): DailyMissionState {
  const day = utcDayKey(now);
  if (state.dailyMissionDay === day) {
    return { dailyMissionDay: day, dailyMissionProgress: state.dailyMissionProgress, dailyMissionClaimed: state.dailyMissionClaimed };
  }
  return { dailyMissionDay: day, dailyMissionProgress: emptyDailyMissionProgress(), dailyMissionClaimed: [] };
}

function recordDailyMissionEvent(state: DailyMissionState, missionId: DailyMissionId, amount: number, now: number): DailyMissionState {
  const today = dailyMissionStateFor(state, now);
  const target = DAILY_MISSIONS[missionId].target;
  return {
    ...today,
    dailyMissionProgress: {
      ...today.dailyMissionProgress,
      [missionId]: Math.min(target, today.dailyMissionProgress[missionId] + amount),
    },
  };
}

function dailyMissionReward(s: PersistShape, missionId: DailyMissionId, now: number): Pick<PersistShape, 'buildPower' | 'gold' | 'elixir' | 'xp' | 'lastProductionAt'> {
  const reward = DAILY_MISSIONS[missionId].reward;
  const production = calculateProduction(s.buildings, s.gold, s.elixir, s.lastProductionAt, now);
  return {
    buildPower: s.buildPower + reward.buildPower,
    gold: Math.min(production.caps.gold, production.gold + reward.gold),
    elixir: production.elixir,
    xp: s.xp + reward.xp,
    lastProductionAt: now,
  };
}

export function chooseBuilderAiUpgrade(buildings: SliceBuilding[], buildPower: number, gold: number, priority: BuilderAiPriority): { building: SliceBuilding; reason: string } | null {
  const candidates = buildings.filter((building) => building.type !== 'townhall'
    && building.status === 'active'
    && building.level < BUILDING_UPGRADE_RULES.maxLevel
    && buildPower >= BUILDING_UPGRADE_RULES.buildPowerPerLevel * building.level
    && gold >= BUILDING_UPGRADE_RULES.goldPerLevel * building.level);
  if (priority === 'resource') {
    const resourceBuildings = new Set<SliceBuildingType>(['gold_mine', 'elixir_collector', 'gold_storage', 'elixir_storage', 'crop_farm', 'processing_workshop']);
    const resourceCandidates = candidates.filter((building) => resourceBuildings.has(building.type));
    resourceCandidates.sort((a, b) => {
      const resourceValue = (building: SliceBuilding) => building.type === 'gold_mine' || building.type === 'elixir_collector' ? 5
        : building.type === 'crop_farm' || building.type === 'processing_workshop' ? 4 : 3;
      return resourceValue(b) - resourceValue(a) || a.level - b.level || a.id.localeCompare(b.id);
    });
    return resourceCandidates[0] ? { building: resourceCandidates[0], reason: 'improves village resource production or storage' } : null;
  }
  if (priority === 'level') {
    candidates.sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
    return candidates[0] ? { building: candidates[0], reason: 'raises one of the village’s lowest-level structures' } : null;
  }
  const efficiency = (building: SliceBuilding) => {
    const value = building.type === 'gold_mine' || building.type === 'elixir_collector' ? 10
      : building.type === 'crop_farm' || building.type === 'processing_workshop' ? 8
        : building.type === 'gold_storage' || building.type === 'elixir_storage' ? 6 : 3;
    return value / (BUILDING_UPGRADE_RULES.buildPowerPerLevel + BUILDING_UPGRADE_RULES.goldPerLevel) / building.level;
  };
  candidates.sort((a, b) => efficiency(b) - efficiency(a) || a.level - b.level || a.id.localeCompare(b.id));
  return candidates[0] ? { building: candidates[0], reason: 'has the strongest deterministic value per upgrade cost' } : null;
}

function appendBuilderLog(log: string[], message: string): string[] {
  return [...log, message].slice(-12);
}

function appendClanDemoLog(log: string[], message: string): string[] {
  return [...log, message].slice(-12);
}

export interface TrainingQueueItem {
  troopId: TroopId;
  finishesAt: number;
}

export interface PersistShape {
  schemaVersion: number;
  buildPower: number;
  gold: number;
  elixir: number;
  data: number;
  containers: number;
  clanId: string | null; // demo clan id or a created clan id; null = no clan
  customClans: CustomClan[];
  clanDemoRoster: ClanDemoNpcId[];
  clanDemoOfficers: ClanDemoNpcId[];
  clanDemoInvites: Partial<Record<ClanDemoNpcId, ClanDemoInviteStatus>>;
  clanDemoContributions: Record<ClanDemoResourceId, number>;
  clanDemoReputation: number;
  clanDemoActivityLog: string[];
  battlesWon: number;
  hasSearchedOpponent: boolean;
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
  trainingQueue: TrainingQueueItem[];
  army: Partial<Record<TroopId, number>>;
  expeditionCompletions: number;
  expeditionAttemptsToday: number;
  expeditionDay: string;
  lastExpeditionAt: number;
  lastExpeditionResult: LastOperationSummary | null;
  infiltrationTrophies: number;
  cropSeeds: Record<CropId, number>;
  cropInventory: Record<CropId, number>;
  processedInventory: Record<ProcessedGoodId, number>;
  farmPlots: Array<FarmPlot | null>;
  processingJob: ProcessingJob | null;
  cropHarvests: number;
  ordersFulfilled: Record<OrderId, number>;
  dailyMissionDay: string;
  dailyMissionProgress: Record<DailyMissionId, number>;
  dailyMissionClaimed: DailyMissionId[];
  builderCount: number;
  builderAiEnabled: boolean;
  builderAiPriority: BuilderAiPriority;
  builderActivityLog: string[];
  activeRepositoryFork: ActiveRepositoryFork | null;
  forkedRepositories: RepositoryId[];
  activeContainerImageBuild: ActiveContainerImageBuild | null;
  containerImages: ContainerImageId[];
  runningContainers: ContainerImageId[];
  containerActivityLog: string[];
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
  lastSavedAt: number | null; // session-only save status, never persisted
  saveError: string | null; // session-only save status, never persisted
  battle: BattleState | null; // session-only live battle, never persisted

  // lifecycle
  init: (userId: string) => Promise<void>;
  initDemo: () => void;
  persist: () => void;
  exportSaveJson: () => string;
  importSaveJson: (json: string) => string | null;
  resetVillage: () => Promise<void>;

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
  claimDailyMission: (missionId: DailyMissionId, now?: number) => Promise<boolean>;
  setBuilderAiEnabled: (enabled: boolean) => void;
  setBuilderAiPriority: (priority: BuilderAiPriority) => void;
  startRepositoryFork: (repositoryId: RepositoryId, now?: number) => string;
  completeRepositoryFork: (repositoryId: RepositoryId, now?: number) => Promise<boolean>;
  startContainerImageBuild: (imageId: ContainerImageId, now?: number) => string;
  completeContainerImageBuild: (imageId: ContainerImageId, now?: number) => Promise<boolean>;
  runContainer: (imageId: ContainerImageId, now?: number) => string;
  stopContainer: (imageId: ContainerImageId) => string;
  joinDemoClan: () => string;
  leaveDemoClan: () => string;
  joinClan: (clanId: string) => string;
  leaveClan: () => string;
  createClan: (name: string) => string;
  markOpponentSearched: () => void;
  inviteDemoClanNpc: (npcId: ClanDemoNpcId) => string;
  respondToDemoClanInvite: (npcId: ClanDemoNpcId, accept: boolean) => string;
  setDemoClanNpcOfficer: (npcId: ClanDemoNpcId, officer: boolean) => string;
  removeDemoClanNpc: (npcId: ClanDemoNpcId) => string;
  contributeToDemoClan: (resource: ClanDemoResourceId, amount: number) => string;
  markLessonSection: (chapter: ChapterId, sectionId: string) => boolean;
  completeChallengeStep: (chapter: ChapterId, choiceId: string) => string;
  answerQuiz: (chapter: ChapterId, questionId: string, answerId: string) => void;
  submitQuiz: (chapter: ChapterId) => QuizResult;
  claimChapterReward: (chapter: ChapterId) => Promise<boolean>;
  upgradeHeadquarters: () => Promise<string | null>;
  collectProductionNow: () => void;
  trainScout: () => Promise<string | null>;
  trainTroop: (troopId: TroopId, qty?: number, now?: number) => string | null;
  cancelTraining: (index: number) => string | null;
  startBattle: (opponentId: string) => string | null;
  deployBattleTroop: (troopId: TroopId, gridX: number, gridY: number) => string | null;
  advanceBattle: (dt: number) => void;
  endBattleEarly: () => void;
  finishBattle: () => BattleReward | null;
  runExpedition: (deployed: number) => Promise<ExpeditionActionResult>;
  runInfiltration: (targetId: InfiltrationTargetId, strategyId: InfiltrationStrategyId, deployed: number) => Promise<ExpeditionActionResult>;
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
  | { status: 'victory' | 'defeat'; summary: LastOperationSummary }
  | { status: 'blocked'; message: string };

export interface BattleReward {
  stars: number;
  opponentName: string;
  destroyed: number;
  total: number;
  goldBanked: number;
  goldLost: number;
  elixirBanked: number;
  elixirLost: number;
  xpGained: number;
  trophiesGained: number;
}

function makeInitial(now = Date.now()): PersistShape {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: INITIAL_BUILDPOWER,
    gold: INITIAL_GOLD,
    elixir: INITIAL_ELIXIR,
    data: 0,
    containers: 0,
    clanId: null,
    customClans: [],
    clanDemoRoster: [...DEFAULT_DEMO_CLAN_ROSTER],
    clanDemoOfficers: [...DEFAULT_DEMO_CLAN_OFFICERS],
    clanDemoInvites: {},
    clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
    clanDemoReputation: 0,
    clanDemoActivityLog: [],
    battlesWon: 0,
    hasSearchedOpponent: false,
    lastProductionAt: now,
    xp: 0,
    buildings: [
      {
        id: 'main-repository',
        type: 'townhall',
        gridX: Math.floor(GRID_SIZE / 2),
        gridY: Math.floor(GRID_SIZE / 2),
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
    trainingQueue: [],
    army: {},
    expeditionCompletions: 0,
    expeditionAttemptsToday: 0,
    expeditionDay: '',
    lastExpeditionAt: 0,
    lastExpeditionResult: null,
    infiltrationTrophies: 0,
    cropSeeds: { wheat: FARM_RULES.starterSeedsPerCrop, berries: FARM_RULES.starterSeedsPerCrop, herbs: FARM_RULES.starterSeedsPerCrop },
    cropInventory: { wheat: 0, berries: 0, herbs: 0 },
    processedInventory: { flour: 0, jam: 0, tonic: 0 },
    farmPlots: Array.from({ length: FARM_RULES.plotCount }, () => null),
    processingJob: null,
    cropHarvests: 0,
    ordersFulfilled: { wheat_dispatch: 0, berry_basket: 0, flour_delivery: 0, jam_delivery: 0, tonic_delivery: 0 },
    dailyMissionDay: utcDayKey(now),
    dailyMissionProgress: emptyDailyMissionProgress(),
    dailyMissionClaimed: [],
    builderCount: STARTING_BUILDER_COUNT,
    builderAiEnabled: false,
    builderAiPriority: 'balanced',
    builderActivityLog: [],
    activeRepositoryFork: null,
    forkedRepositories: [],
    activeContainerImageBuild: null,
    containerImages: [],
    runningContainers: [],
    containerActivityLog: [],
  };
}

function serialize(s: SliceState): PersistShape {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: s.buildPower,
    gold: s.gold,
    elixir: s.elixir,
    data: s.data,
    containers: s.containers,
    clanId: s.clanId,
    customClans: s.customClans,
    clanDemoRoster: s.clanDemoRoster,
    clanDemoOfficers: s.clanDemoOfficers,
    clanDemoInvites: s.clanDemoInvites,
    clanDemoContributions: s.clanDemoContributions,
    clanDemoReputation: s.clanDemoReputation,
    clanDemoActivityLog: s.clanDemoActivityLog,
    battlesWon: s.battlesWon,
    hasSearchedOpponent: s.hasSearchedOpponent,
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
    trainingQueue: s.trainingQueue,
    army: s.army,
    expeditionCompletions: s.expeditionCompletions,
    expeditionAttemptsToday: s.expeditionAttemptsToday,
    expeditionDay: s.expeditionDay,
    lastExpeditionAt: s.lastExpeditionAt,
    lastExpeditionResult: s.lastExpeditionResult,
    infiltrationTrophies: s.infiltrationTrophies,
    cropSeeds: s.cropSeeds,
    cropInventory: s.cropInventory,
    processedInventory: s.processedInventory,
    farmPlots: s.farmPlots,
    processingJob: s.processingJob,
    cropHarvests: s.cropHarvests,
    ordersFulfilled: s.ordersFulfilled,
    dailyMissionDay: s.dailyMissionDay,
    dailyMissionProgress: s.dailyMissionProgress,
    dailyMissionClaimed: s.dailyMissionClaimed,
    builderCount: s.builderCount,
    builderAiEnabled: s.builderAiEnabled,
    builderAiPriority: s.builderAiPriority,
    builderActivityLog: s.builderActivityLog,
    activeRepositoryFork: s.activeRepositoryFork,
    forkedRepositories: s.forkedRepositories,
    activeContainerImageBuild: s.activeContainerImageBuild,
    containerImages: s.containerImages,
    runningContainers: s.runningContainers,
    containerActivityLog: s.containerActivityLog,
  };
}

function migrateLegacyBuildings(value: unknown, schemaVersion: number | undefined, fallback: SliceBuilding[]): SliceBuilding[] {
  const saved = Array.isArray(value) ? value as SliceBuilding[] : fallback;
  // Schema 6 already uses the expanded 17 by 17 coordinates; only schema 5
  // and earlier saves need the legacy two-tile offset.
  if ((schemaVersion ?? 0) >= 6) return saved;
  return saved.map((building) => {
    if (!building || !Number.isInteger(building.gridX) || !Number.isInteger(building.gridY)) return building;
    if (building.type === 'townhall') {
      return { ...building, gridX: Math.floor(GRID_SIZE / 2), gridY: Math.floor(GRID_SIZE / 2) };
    }
    const isLegacyCoordinate = building.gridX >= 0 && building.gridY >= 0
      && building.gridX < LEGACY_GRID_SIZE && building.gridY < LEGACY_GRID_SIZE;
    return isLegacyCoordinate
      ? { ...building, gridX: building.gridX + LEGACY_GRID_OFFSET, gridY: building.gridY + LEGACY_GRID_OFFSET }
      : building;
  });
}

function normalizeBuildings(value: unknown, fallback: SliceBuilding[]): SliceBuilding[] {
  const saved = Array.isArray(value) ? value as SliceBuilding[] : fallback;
  const valid = saved.filter((building) => building && (building.type === 'townhall' || building.type in BUILDING_CATALOG)
    && Number.isFinite(building.gridX) && Number.isFinite(building.gridY));
  const headquarters = valid.find((building) => building.type === 'townhall') ?? fallback[0];
  const otherBuildings = valid.filter((building) => building.type !== 'townhall');
  const level = Number.isFinite(headquarters.level) ? Math.max(1, Math.floor(headquarters.level)) : 1;
  const normalizeBuilding = (building: SliceBuilding): SliceBuilding => {
    const status: BuildingStatus = building.status === 'constructing' ? 'constructing' : building.status === 'queued' ? 'queued' : 'active';
    const pendingUpgradeLevel = Number.isInteger(building.pendingUpgradeLevel) && building.pendingUpgradeLevel! > building.level && building.pendingUpgradeLevel! <= BUILDING_UPGRADE_RULES.maxLevel
      ? building.pendingUpgradeLevel!
      : null;
    return {
      ...building,
      level: Number.isFinite(building.level) ? Math.max(1, Math.floor(building.level)) : 1,
      status,
      underConstructionUntil: status === 'constructing' && Number.isFinite(building.underConstructionUntil) ? building.underConstructionUntil : null,
      constructionDuration: Number.isFinite(building.constructionDuration) ? Math.max(1, Math.floor(building.constructionDuration!)) : null,
      pendingUpgradeLevel: status !== 'active' ? pendingUpgradeLevel : null,
      builderQueuedAt: status === 'queued' && Number.isFinite(building.builderQueuedAt) ? building.builderQueuedAt : null,
    };
  };
  return [
    { ...headquarters, type: 'townhall', level, status: 'active', underConstructionUntil: null, constructionDuration: null, pendingUpgradeLevel: null, builderQueuedAt: null },
    ...otherBuildings.map(normalizeBuilding),
  ];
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
  const migratedBuildings = migrateLegacyBuildings(source.buildings, source.schemaVersion, fallback.buildings);
  const numberOr = (candidate: unknown, defaultValue: number) => Number.isFinite(candidate) ? Math.max(0, candidate as number) : defaultValue;
  const normalizeCounts = <T extends string>(candidate: unknown, keys: readonly T[], defaults: Record<T, number>, max: number): Record<T, number> => {
    const saved = candidate && typeof candidate === 'object' ? candidate as Partial<Record<T, unknown>> : undefined;
    return Object.fromEntries(keys.map((key) => [key, Math.min(max, Math.floor(numberOr(saved?.[key], defaults[key])))])) as Record<T, number>;
  };
  const cropIds = Object.keys(CROPS) as CropId[];
  const productIds = Object.keys(PROCESSING_RECIPES) as ProcessedGoodId[];
  const orderIds = Object.keys(VILLAGE_ORDERS) as OrderId[];
  const dailyMissionIds = Object.keys(DAILY_MISSIONS) as DailyMissionId[];
  const repositoryIds = Object.keys(REPOSITORY_NETWORK) as RepositoryId[];
  const containerImageIds = Object.keys(CONTAINER_IMAGES) as ContainerImageId[];
  const clanDemoNpcIds = Object.keys(DEMO_CLAN_NPCS) as ClanDemoNpcId[];
  const today = fallback.dailyMissionDay;
  const normalizedBuildings = normalizeBuildings(migratedBuildings, fallback.buildings);
  const resourceCaps = devopsResourceCapacities(normalizedBuildings, fallback.lastProductionAt);
  const savedDailyMissionProgress = normalizeCounts(source.dailyMissionDay === today ? source.dailyMissionProgress : undefined, dailyMissionIds, emptyDailyMissionProgress(), Number.MAX_SAFE_INTEGER);
  const dailyMissionProgress = Object.fromEntries(dailyMissionIds.map((id) => [id, Math.min(DAILY_MISSIONS[id].target, savedDailyMissionProgress[id])])) as Record<DailyMissionId, number>;
  const dailyMissionClaimed = source.dailyMissionDay === today && Array.isArray(source.dailyMissionClaimed)
    ? [...new Set(source.dailyMissionClaimed.filter((id): id is DailyMissionId => typeof id === 'string' && id in DAILY_MISSIONS))]
    : [];
  const forkedRepositories = Array.isArray(source.forkedRepositories)
    ? [...new Set(source.forkedRepositories.filter((id): id is RepositoryId => typeof id === 'string' && id in REPOSITORY_NETWORK))]
    : [];
  const savedFork = source.activeRepositoryFork as Partial<ActiveRepositoryFork> | null | undefined;
  const activeRepositoryFork: ActiveRepositoryFork | null = savedFork && typeof savedFork.repositoryId === 'string' && repositoryIds.includes(savedFork.repositoryId as RepositoryId)
    && Number.isFinite(savedFork.startedAt) && !forkedRepositories.includes(savedFork.repositoryId as RepositoryId)
    ? { repositoryId: savedFork.repositoryId as RepositoryId, startedAt: Math.max(0, savedFork.startedAt!) }
    : null;
  const containerImages = Array.isArray(source.containerImages)
    ? [...new Set(source.containerImages.filter((id): id is ContainerImageId => typeof id === 'string' && id in CONTAINER_IMAGES))]
    : [];
  const clanDemoRoster = Array.isArray(source.clanDemoRoster)
    ? [...new Set(source.clanDemoRoster.filter((id): id is ClanDemoNpcId => typeof id === 'string' && clanDemoNpcIds.includes(id as ClanDemoNpcId)))]
    : [...fallback.clanDemoRoster];
  const clanDemoOfficers = Array.isArray(source.clanDemoOfficers)
    ? [...new Set(source.clanDemoOfficers.filter((id): id is ClanDemoNpcId => clanDemoRoster.includes(id as ClanDemoNpcId)))]
    : [...fallback.clanDemoOfficers].filter((id) => clanDemoRoster.includes(id));
  const savedClanInvites = source.clanDemoInvites && typeof source.clanDemoInvites === 'object'
    ? source.clanDemoInvites as Partial<Record<ClanDemoNpcId, unknown>>
    : {};
  const clanDemoInvites = Object.fromEntries(clanDemoNpcIds.flatMap((id) => {
    const status = savedClanInvites[id];
    return status === 'pending' || status === 'accepted' || status === 'declined' ? [[id, status]] : [];
  })) as Partial<Record<ClanDemoNpcId, ClanDemoInviteStatus>>;
  const runningContainers = Array.isArray(source.runningContainers)
    ? [...new Set(source.runningContainers.filter((id): id is ContainerImageId => typeof id === 'string' && containerImages.includes(id as ContainerImageId)))]
    : [];
  const savedContainerBuild = source.activeContainerImageBuild as Partial<ActiveContainerImageBuild> | null | undefined;
  const activeContainerImageBuild: ActiveContainerImageBuild | null = savedContainerBuild && typeof savedContainerBuild.imageId === 'string'
    && containerImageIds.includes(savedContainerBuild.imageId as ContainerImageId) && Number.isFinite(savedContainerBuild.startedAt)
    && !containerImages.includes(savedContainerBuild.imageId as ContainerImageId)
    ? { imageId: savedContainerBuild.imageId as ContainerImageId, startedAt: Math.max(0, savedContainerBuild.startedAt!) }
    : null;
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
  const savedResult = source.lastExpeditionResult as unknown as (Record<string, unknown> & { reward?: Record<string, unknown> }) | null | undefined;
  const lastExpeditionResult: LastOperationSummary | null = savedResult
    && (savedResult.outcome === 'victory' || savedResult.outcome === 'defeat')
    ? (() => {
        const common = {
          outcome: savedResult.outcome as 'victory' | 'defeat',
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
        };
        const targetId = savedResult.targetId;
        const strategyId = savedResult.strategyId;
        if (savedResult.activity === 'infiltration'
          && typeof targetId === 'string' && Object.prototype.hasOwnProperty.call(INFILTRATION_TARGETS, targetId)
          && typeof strategyId === 'string' && Object.prototype.hasOwnProperty.call(INFILTRATION_STRATEGIES, strategyId)) {
          const target = INFILTRATION_TARGETS[targetId as InfiltrationTargetId];
          return {
            ...common,
            activity: 'infiltration' as const,
            targetId: targetId as InfiltrationTargetId,
            targetName: target.name,
            strategyId: strategyId as InfiltrationStrategyId,
            defense: target.defense,
            trophiesEarned: Math.min(target.trophies, Math.floor(numberOr(savedResult.trophiesEarned, 0))),
          };
        }
        return { ...common, activity: 'expedition' as const };
      })()
    : null;
  const troopIds = Object.keys(TROOP_CATALOG) as TroopId[];
  const trainingQueue: TrainingQueueItem[] = Array.isArray(source.trainingQueue)
    ? source.trainingQueue
      .filter((item): item is TrainingQueueItem => !!item && typeof item === 'object'
        && typeof (item as TrainingQueueItem).troopId === 'string'
        && troopIds.includes((item as TrainingQueueItem).troopId)
        && Number.isFinite((item as TrainingQueueItem).finishesAt))
      .map((item) => ({ troopId: item.troopId, finishesAt: Math.max(0, item.finishesAt) }))
      .slice(0, MAX_TRAINING_QUEUE)
    : [];
  const savedArmy = source.army && typeof source.army === 'object' ? source.army as Partial<Record<TroopId, unknown>> : {};
  const army = Object.fromEntries(troopIds
    .map((id) => [id, Math.min(999, Math.floor(numberOr(savedArmy[id], 0)))] as const)
    .filter(([, count]) => count > 0)) as Partial<Record<TroopId, number>>;
  return {
    ...fallback,
    ...source,
    schemaVersion: SAVE_SCHEMA_VERSION,
    buildPower: numberOr(source.buildPower, fallback.buildPower),
    gold: numberOr(source.gold, fallback.gold),
    elixir: numberOr(source.elixir, fallback.elixir),
    data: Math.min(resourceCaps.data, Math.floor(numberOr(source.data, fallback.data))),
    containers: Math.min(resourceCaps.containers, Math.floor(numberOr(source.containers, fallback.containers))),
    // Schema v10: clanDemoJoined became clanId (null = no clan). Old saves
    // that were members migrate to the default clan, ID Hunters.
    clanId: typeof source.clanId === 'string'
      ? source.clanId
      : ((source as { clanDemoJoined?: unknown }).clanDemoJoined === true ? 'id-hunters' : null),
    customClans: Array.isArray(source.customClans)
      ? (source.customClans as unknown[]).filter((entry): entry is CustomClan =>
          typeof entry === 'object' && entry !== null
          && typeof (entry as CustomClan).id === 'string'
          && typeof (entry as CustomClan).name === 'string'
          && Number.isFinite((entry as CustomClan).createdAt)).slice(0, 5)
      : [...fallback.customClans],
    clanDemoRoster,
    clanDemoOfficers,
    clanDemoInvites,
    clanDemoContributions: {
      buildPower: Math.min(1_000_000_000, Math.floor(numberOr((source.clanDemoContributions as Partial<Record<ClanDemoResourceId, unknown>> | undefined)?.buildPower, fallback.clanDemoContributions.buildPower))),
      data: Math.min(1_000_000_000, Math.floor(numberOr((source.clanDemoContributions as Partial<Record<ClanDemoResourceId, unknown>> | undefined)?.data, fallback.clanDemoContributions.data))),
      containers: Math.min(1_000_000_000, Math.floor(numberOr((source.clanDemoContributions as Partial<Record<ClanDemoResourceId, unknown>> | undefined)?.containers, fallback.clanDemoContributions.containers))),
    },
    clanDemoReputation: Math.min(1_000_000_000, Math.floor(numberOr(source.clanDemoReputation, fallback.clanDemoReputation))),
    clanDemoActivityLog: Array.isArray(source.clanDemoActivityLog)
      ? source.clanDemoActivityLog.filter((entry): entry is string => typeof entry === 'string').slice(-12)
      : [...fallback.clanDemoActivityLog],
    battlesWon: Math.max(0, Math.floor(numberOr(source.battlesWon, fallback.battlesWon))),
    hasSearchedOpponent: Boolean(source.hasSearchedOpponent ?? fallback.hasSearchedOpponent),
    lastProductionAt: numberOr(source.lastProductionAt, fallback.lastProductionAt),
    xp: numberOr(source.xp, fallback.xp),
    buildings: normalizedBuildings,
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
    trainingQueue,
    army,
    expeditionCompletions: Math.floor(numberOr(source.expeditionCompletions, fallback.expeditionCompletions)),
    expeditionAttemptsToday: Math.min(EXPEDITION_RULES.attemptsPerUtcDay, Math.floor(numberOr(source.expeditionAttemptsToday, fallback.expeditionAttemptsToday))),
    expeditionDay: typeof source.expeditionDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.expeditionDay) ? source.expeditionDay : fallback.expeditionDay,
    lastExpeditionAt: numberOr(source.lastExpeditionAt, fallback.lastExpeditionAt),
    lastExpeditionResult,
    infiltrationTrophies: Math.min(1_000_000_000, Math.floor(numberOr(source.infiltrationTrophies, fallback.infiltrationTrophies))),
    cropSeeds: normalizeCounts(source.cropSeeds, cropIds, fallback.cropSeeds, FARM_RULES.maxSeedsPerCrop),
    cropInventory: normalizeCounts(source.cropInventory, cropIds, fallback.cropInventory, FARM_RULES.cropCapacity),
    processedInventory: normalizeCounts(source.processedInventory, productIds, fallback.processedInventory, FARM_RULES.productCapacity),
    farmPlots,
    processingJob,
    cropHarvests: Math.floor(numberOr(source.cropHarvests, fallback.cropHarvests)),
    ordersFulfilled: normalizeCounts(source.ordersFulfilled, orderIds, fallback.ordersFulfilled, Number.MAX_SAFE_INTEGER),
    dailyMissionDay: today,
    dailyMissionProgress,
    dailyMissionClaimed,
    builderCount: Math.min(5, Math.max(1, Math.floor(numberOr(source.builderCount, fallback.builderCount)))),
    builderAiEnabled: Boolean(source.builderAiEnabled ?? fallback.builderAiEnabled),
    builderAiPriority: source.builderAiPriority === 'resource' || source.builderAiPriority === 'level' || source.builderAiPriority === 'balanced'
      ? source.builderAiPriority
      : fallback.builderAiPriority,
    builderActivityLog: Array.isArray(source.builderActivityLog)
      ? source.builderActivityLog.filter((entry): entry is string => typeof entry === 'string').slice(-12)
      : fallback.builderActivityLog,
    activeRepositoryFork,
    forkedRepositories,
    activeContainerImageBuild,
    containerImages,
    runningContainers,
    containerActivityLog: Array.isArray(source.containerActivityLog)
      ? source.containerActivityLog.filter((entry): entry is string => typeof entry === 'string').slice(-12)
      : [],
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

function writeLocalSave(state: SliceState): boolean {
  try {
    globalThis.localStorage?.setItem(LOCAL_SAVE_KEY, JSON.stringify(serialize(state)));
    return true;
  } catch (error) {
    console.warn('Local save is unavailable; progress will remain for this session.', error);
    return false;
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
  const mapHalfExtent = GRID_SIZE * WORLD_TILE_SIZE / 2;
  const worldX = (gridX - (GRID_SIZE - 1) / 2) * WORLD_TILE_SIZE;
  const worldZ = (gridY - (GRID_SIZE - 1) / 2) * WORLD_TILE_SIZE;
  const footprint = buildingClearance(type) / 2;
  if (Math.abs(worldX) + footprint > mapHalfExtent || Math.abs(worldZ) + footprint > mapHalfExtent) return false;
  return buildings.every((building) => {
    const dx = (building.gridX - gridX) * WORLD_TILE_SIZE;
    const dz = (building.gridY - gridY) * WORLD_TILE_SIZE;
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

export function barracksLevel(buildings: SliceBuilding[]): number {
  const barracks = buildings.find((building) => building.type === 'barracks' && building.status === 'active');
  return barracks ? barracks.level : 0;
}

export function armyCapacity(buildings: SliceBuilding[]): number {
  const level = barracksLevel(buildings);
  return level > 0 ? 20 + 10 * (level - 1) : 0;
}

export function armyHousing(army: Partial<Record<TroopId, number>>): number {
  return (Object.keys(army) as TroopId[]).reduce((total, id) => total + (army[id] ?? 0) * TROOP_CATALOG[id].housing, 0);
}

export function queuedHousing(queue: TrainingQueueItem[]): number {
  return queue.reduce((total, item) => total + TROOP_CATALOG[item.troopId].housing, 0);
}

export function troopTrainingError(
  state: Pick<SliceState, 'buildings' | 'elixir' | 'trainingQueue' | 'army'>,
  troopId: TroopId,
  qty: number,
): string | null {
  const troop = TROOP_CATALOG[troopId];
  if (!Number.isInteger(qty) || qty < 1) return 'Train at least one troop.';
  if (barracksLevel(state.buildings) === 0) return 'Build a Barracks first — find it in the Build catalogue.';
  if (headquartersLevel(state.buildings) < troop.unlockHeadquartersLevel) return `Locked: upgrade the Town Hall to level ${troop.unlockHeadquartersLevel} to train ${troop.name}.`;
  if (state.trainingQueue.length + qty > MAX_TRAINING_QUEUE) return `The training queue holds ${MAX_TRAINING_QUEUE} troops at a time.`;
  const cost = troop.trainingCostElixir * qty;
  if (state.elixir < cost) return `Need ${cost} Elixir to train ${qty} ${troop.name}; you have ${Math.floor(state.elixir)}.`;
  const capacity = armyCapacity(state.buildings);
  const used = armyHousing(state.army) + queuedHousing(state.trainingQueue);
  if (used + troop.housing * qty > capacity) return `Not enough army space: ${troop.name} needs ${troop.housing * qty} housing, you have ${capacity - used} free. Upgrade the Barracks for more room.`;
  return null;
}

export function completeTrainingQueue(
  state: Pick<SliceState, 'trainingQueue' | 'army'>,
  now: number,
): { trainingQueue: TrainingQueueItem[]; army: Partial<Record<TroopId, number>>; completed: number } {
  const finished = state.trainingQueue.filter((item) => now >= item.finishesAt);
  if (finished.length === 0) return { trainingQueue: state.trainingQueue, army: state.army, completed: 0 };
  const army = { ...state.army };
  for (const item of finished) army[item.troopId] = (army[item.troopId] ?? 0) + 1;
  return { trainingQueue: state.trainingQueue.filter((item) => now < item.finishesAt), army, completed: finished.length };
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
  lastSavedAt: null,
  saveError: null,
  battle: null,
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
      else if ((data.schemaVersion ?? 0) < SAVE_SCHEMA_VERSION
        || !Number.isFinite(data.builderCount)
        || typeof data.builderAiEnabled !== 'boolean'
        || (data.builderAiPriority !== 'resource' && data.builderAiPriority !== 'level' && data.builderAiPriority !== 'balanced')
        || !Array.isArray(data.builderActivityLog)
        || !Array.isArray(data.forkedRepositories)
        || data.activeRepositoryFork === undefined
        || !Array.isArray(data.containerImages)
        || !Array.isArray(data.runningContainers)
        || !Array.isArray(data.containerActivityLog)
        || data.activeContainerImageBuild === undefined
        || !Number.isFinite(data.data)
        || !Number.isFinite(data.containers)
        || !(data.clanId === null || typeof data.clanId === 'string')
        || !Array.isArray(data.customClans)
        || !Array.isArray(data.clanDemoRoster)
        || !Array.isArray(data.clanDemoOfficers)
        || !data.clanDemoInvites
        || !data.clanDemoContributions
        || !Number.isFinite(data.clanDemoReputation)
        || !Array.isArray(data.clanDemoActivityLog)
        || !Number.isFinite(data.infiltrationTrophies)
        || Boolean((data.dailyMissionDay || data.dailyMissionProgress || data.dailyMissionClaimed)
          && (!data.dailyMissionDay || !data.dailyMissionProgress || typeof data.dailyMissionProgress.run_container !== 'number' || typeof data.dailyMissionProgress.complete_expedition !== 'number' || typeof data.dailyMissionProgress.infiltration_drill !== 'number' || !Array.isArray(data.dailyMissionClaimed)))) {
        await setDoc(ref, migrated, { merge: true });
      }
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
    // Persist schema upgrades immediately so local migrations are only committed once.
    if (writeLocalSave(get())) set({ lastSavedAt: Date.now(), saveError: null });
    lastProductionPersistAt = Date.now();
    get().tick();
  },

  persist: () => {
    const s = get();
    if (s.localMode || !s.userId) {
      if (writeLocalSave(s)) set({ lastSavedAt: Date.now(), saveError: null });
      else set({ saveError: 'Local save is unavailable in this browser.' });
      return;
    }
    const userId = s.userId;
    const payload = serialize(s);
    const previous = persistQueues.get(userId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(async () => {
      const { db } = await import('@/src/lib/firebase');
      await setDoc(doc(db, 'slice1_players', userId), payload, { merge: true });
      set({ lastSavedAt: Date.now(), saveError: null });
    });
    persistQueues.set(userId, next);
    void next.catch((error: unknown) => {
      console.warn('Cloud save unavailable; continuing with a local save.', error);
      set({ userId: null, localMode: true, saveError: 'Cloud save failed — playing on a local save.' });
      writeLocalSave(get());
    });
  },

  exportSaveJson: () => JSON.stringify(serialize(get()), null, 2),

  importSaveJson: (json) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return 'That file is not valid JSON. Nothing was changed.';
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return 'That file does not contain a village save. Nothing was changed.';
    }
    const fresh = normalizeSave(parsed as Partial<PersistShape>, makeInitial());
    const state = get();
    set({
      ...fresh,
      userId: state.userId,
      localMode: state.localMode,
      loaded: true,
      placing: null,
      selectedId: null,
      claimPending: false,
      actionPending: false,
    });
    lastProductionPersistAt = Date.now();
    get().persist();
    get().tick();
    return null;
  },

  resetVillage: async () => {
    const state = get();
    initGeneration += 1;
    initRequests.clear();
    // Drain any queued cloud write first, so a stale payload cannot land
    // after the reset and resurrect the old village.
    if (state.userId) {
      await (persistQueues.get(state.userId) ?? Promise.resolve()).catch(() => undefined);
      persistQueues.delete(state.userId);
    }
    const fresh = makeInitial();
    if (!state.localMode && state.userId) {
      // Firestore rules deny delete, so a cloud reset overwrites the doc
      // with a fresh village instead of deleting it.
      try {
        const { db } = await import('@/src/lib/firebase');
        await setDoc(doc(db, 'slice1_players', state.userId), fresh);
      } catch {
        set({ saveError: 'Could not reset the cloud save. Your village was not changed.' });
        return;
      }
    } else {
      try { globalThis.localStorage?.removeItem(LOCAL_SAVE_KEY); } catch { /* Fresh state still applies in-memory. */ }
    }
    set({
      ...fresh,
      userId: state.userId,
      localMode: state.localMode,
      loaded: true,
      placing: null,
      selectedId: null,
      claimPending: false,
      actionPending: false,
      lastSavedAt: Date.now(),
      saveError: null,
    });
    lastProductionPersistAt = Date.now();
    get().persist();
    get().tick();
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
      return `${BUILDING_CATALOG[type].name} is ${existing.status === 'active' ? 'already online' : existing.status === 'queued' ? 'waiting in the builder queue' : 'already under construction'}.`;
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
    const hasBuilder = state.buildings.filter((building) => building.status === 'constructing').length < state.builderCount;
    const building: SliceBuilding = {
      id: `${type}-${now}-${gridX}-${gridY}`,
      type,
      gridX,
      gridY,
      level: 1,
      status: hasBuilder ? 'constructing' : 'queued',
      underConstructionUntil: hasBuilder ? now + definition.constructionMs : null,
      constructionDuration: definition.constructionMs,
      pendingUpgradeLevel: null,
      builderQueuedAt: hasBuilder ? null : now,
    };
    const builderActivityLog = appendBuilderLog(state.builderActivityLog, `${hasBuilder ? 'Started' : 'Queued'} ${definition.name} construction${hasBuilder ? '.' : ' because all builders are busy.'}`);
    set({
      buildings: [...state.buildings, building],
      buildPower: Math.max(0, state.buildPower - definition.buildPowerCost),
      placing: null,
      selectedId: building.id,
      builderActivityLog,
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

  claimDailyMission: async (missionId, now = Date.now()) => {
    if (!(missionId in DAILY_MISSIONS)) return false;
    const state = get();
    if (state.claimPending || state.actionPending) return false;
    const mission = DAILY_MISSIONS[missionId];
    const daily = dailyMissionStateFor(state, now);
    if (daily.dailyMissionProgress[missionId] < mission.target || daily.dailyMissionClaimed.includes(missionId)) return false;
    set({ claimPending: true });

    if (!state.localMode && state.userId) {
      const userId = state.userId;
      try {
        await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
        if (get().localMode || get().userId !== userId) {
          const current = dailyMissionStateFor(get(), now);
          if (current.dailyMissionProgress[missionId] < mission.target || current.dailyMissionClaimed.includes(missionId)) {
            set({ claimPending: false });
            return false;
          }
          const dailyMissionClaimed = [...current.dailyMissionClaimed, missionId];
          const reward = dailyMissionReward(get(), missionId, now);
          set({
            claimPending: false,
            ...current,
            dailyMissionClaimed,
            ...reward,
          });
          get().persist();
          return true;
        }
        const { db } = await import('@/src/lib/firebase');
        const ref = doc(db, 'slice1_players', userId);
        const result = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) return { status: 'not-ready' as const };
          const remote = snapshot.data() as Partial<PersistShape>;
          const remoteState = normalizeSave(remote, makeInitial(now));
          const remoteDaily = dailyMissionStateFor(remoteState, now);
          if (remoteDaily.dailyMissionClaimed.includes(missionId)) return { status: 'already-claimed' as const, remoteState, remoteDaily };
          if (remoteDaily.dailyMissionProgress[missionId] < mission.target) return { status: 'not-ready' as const };
          const dailyMissionClaimed = [...remoteDaily.dailyMissionClaimed, missionId];
          const dailyMissionProgress = remoteDaily.dailyMissionProgress;
          const reward = dailyMissionReward(remoteState, missionId, now);
          transaction.update(ref, {
            dailyMissionDay: remoteDaily.dailyMissionDay,
            dailyMissionProgress,
            dailyMissionClaimed,
            ...reward,
          });
          return {
            status: 'awarded' as const,
            dailyMissionDay: remoteDaily.dailyMissionDay,
            dailyMissionProgress,
            dailyMissionClaimed,
            ...reward,
          };
        });
        if (result.status === 'not-ready') {
          set({ claimPending: false });
          return false;
        }
        if (result.status === 'already-claimed') {
          set({
            claimPending: false,
            dailyMissionDay: result.remoteDaily.dailyMissionDay,
            dailyMissionProgress: result.remoteDaily.dailyMissionProgress,
            dailyMissionClaimed: result.remoteDaily.dailyMissionClaimed,
          });
          return false;
        }
        set({
          claimPending: false,
          dailyMissionDay: result.dailyMissionDay,
          dailyMissionProgress: result.dailyMissionProgress,
          dailyMissionClaimed: result.dailyMissionClaimed,
          buildPower: result.buildPower,
          gold: result.gold,
          xp: result.xp,
          lastProductionAt: result.lastProductionAt,
        });
        return true;
      } catch (error) {
        console.warn('Daily mission reward could not be saved yet.', error);
        set({ userId: null, localMode: true, claimPending: false });
        const current = dailyMissionStateFor(get(), now);
        if (current.dailyMissionProgress[missionId] < mission.target || current.dailyMissionClaimed.includes(missionId)) return false;
        const reward = dailyMissionReward(get(), missionId, now);
        set({
          ...current,
          dailyMissionClaimed: [...current.dailyMissionClaimed, missionId],
          ...reward,
        });
        get().persist();
        return true;
      }
    }

    const current = dailyMissionStateFor(get(), now);
    if (current.dailyMissionProgress[missionId] < mission.target || current.dailyMissionClaimed.includes(missionId)) {
      set({ claimPending: false });
      return false;
    }
    const reward = dailyMissionReward(get(), missionId, now);
    set({
      claimPending: false,
      ...current,
      dailyMissionClaimed: [...current.dailyMissionClaimed, missionId],
      ...reward,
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
        data: Math.min(devopsResourceCapacities(state.buildings).data, state.data + (definition.completionReward.data ?? 0)),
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
        const data = Math.min(devopsResourceCapacities(remote.buildings).data, remote.data + (definition.completionReward.data ?? 0));
        const updated = { ...remote, xp: remote.xp + definition.completionReward.xp, buildPower: remote.buildPower + definition.completionReward.buildPower, data, chapterProgress: updatedProgress };
        transaction.update(ref, {
          xp: updated.xp,
          buildPower: updated.buildPower,
          data: updated.data,
          chapterProgress: updatedProgress,
        });
        return { awarded: true, data: updated };
      });
      if (result.awarded) {
        set({ actionPending: false, xp: result.data.xp, buildPower: result.data.buildPower, data: result.data.data, chapterProgress: result.data.chapterProgress });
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

  trainTroop: (troopId, qty = 1, now = Date.now()) => {
    get().tick(now);
    const state = get();
    const error = troopTrainingError(state, troopId, qty);
    if (error) return error;
    const troop = TROOP_CATALOG[troopId];
    let cursor = Math.max(now, ...state.trainingQueue.map((item) => item.finishesAt));
    const items: TrainingQueueItem[] = [];
    for (let i = 0; i < qty; i += 1) {
      cursor += troop.trainingMs;
      items.push({ troopId, finishesAt: cursor });
    }
    set({
      elixir: state.elixir - troop.trainingCostElixir * qty,
      trainingQueue: [...state.trainingQueue, ...items],
    });
    get().persist();
    return null;
  },

  cancelTraining: (index) => {
    const state = get();
    const item = state.trainingQueue[index];
    if (!item) return 'Nothing to cancel in that training slot.';
    const troop = TROOP_CATALOG[item.troopId];
    const remaining = state.trainingQueue.filter((_, i) => i !== index).map((queued, i) => (i >= index
      ? { ...queued, finishesAt: queued.finishesAt - troop.trainingMs }
      : queued));
    set({
      elixir: state.elixir + troop.trainingCostElixir,
      trainingQueue: remaining,
    });
    get().persist();
    return `Cancelled ${troop.name} training and refunded ${troop.trainingCostElixir} Elixir.`;
  },

  startBattle: (opponentId) => {
    const state = get();
    if (state.battle) return 'Finish the current battle first.';
    const opponent = DEMO_PLAYERS.find((player) => player.id === opponentId);
    if (!opponent) return 'That rival could not be found.';
    const total = (Object.values(state.army) as number[]).reduce((sum, count) => sum + count, 0);
    if (total < 1) return 'Your army is empty — train troops in the Barracks first.';
    set({ battle: createBattle(opponent, state.army) });
    return null;
  },

  deployBattleTroop: (troopId, gridX, gridY) => {
    const state = get();
    if (!state.battle) return 'No battle is running.';
    const next = deployTroop(state.battle, troopId, gridX, gridY);
    if (typeof next === 'string') return next;
    set({ battle: next });
    return null;
  },

  advanceBattle: (dt) => {
    const state = get();
    if (!state.battle || state.battle.status !== 'fighting') return;
    set({ battle: battleTick(state.battle, dt) });
  },

  endBattleEarly: () => {
    const state = get();
    if (!state.battle || state.battle.status === 'won' || state.battle.status === 'lost') return;
    set({ battle: endBattle(state.battle) });
  },

  finishBattle: () => {
    const state = get();
    const battle = state.battle;
    if (!battle || (battle.status !== 'won' && battle.status !== 'lost')) return null;
    const stars = battleStars(battle);
    const now = Date.now();
    const caps = calculateProduction(state.buildings, state.gold, state.elixir, state.lastProductionAt, now).caps;
    const goldBanked = Math.max(0, Math.min(battle.lootGold, Math.max(0, caps.gold - state.gold)));
    const elixirBanked = Math.max(0, Math.min(battle.lootElixir, Math.max(0, caps.elixir - state.elixir)));
    const xpGained = battle.status === 'won' ? 20 + 10 * stars : 5 * stars;
    const trophiesGained = battle.status === 'won' ? 5 * stars : 0;
    const army = { ...state.army };
    for (const [troopId, count] of Object.entries(battle.deployed) as [TroopId, number][]) {
      army[troopId] = Math.max(0, (army[troopId] ?? 0) - count);
    }
    set({
      battle: null,
      army,
      gold: state.gold + goldBanked,
      elixir: state.elixir + elixirBanked,
      xp: state.xp + xpGained,
      infiltrationTrophies: state.infiltrationTrophies + trophiesGained,
      battlesWon: state.battlesWon + (battle.status === 'won' ? 1 : 0),
      guideStep: battle.status === 'won' && state.battlesWon === 0 ? 'battleComplete' : state.guideStep,
    });
    get().persist();
    return {
      stars,
      opponentName: battle.opponent.name,
      destroyed: battle.buildings.filter((item) => item.destroyed).length,
      total: battle.buildings.length,
      goldBanked,
      goldLost: battle.lootGold - goldBanked,
      elixirBanked,
      elixirLost: battle.lootElixir - elixirBanked,
      xpGained,
      trophiesGained,
    };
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
      const daily = recordDailyMissionEvent(state, 'complete_expedition', 1, now);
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
        ...daily,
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
        const daily = recordDailyMissionEvent(remote, 'complete_expedition', 1, now);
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
          ...daily,
        });
        return { settled: true as const, settlement, scoutTrainingUntil: remote.scoutTrainingUntil, daily };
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
        ...result.daily,
      });
      return { status: settlement.lastExpeditionResult.outcome, summary: settlement.lastExpeditionResult };
    } catch (error) {
      console.warn('The expedition result could not be confirmed in the cloud save.', error);
      set({ actionPending: false });
      return { status: 'blocked', message: 'The result could not be confirmed with the cloud save. Reconnect and refresh before another expedition.' };
    }
  },

  runInfiltration: async (targetId, strategyId, deployed) => {
    get().tick();
    const initial = get();
    const now = Date.now();
    if (initial.actionPending || initial.claimPending) return { status: 'blocked', message: 'Wait for the current village action to finish.' };
    const initialSettlement = settleInfiltration({ ...expeditionInput(initial, now), infiltrationTrophies: initial.infiltrationTrophies }, targetId, strategyId, deployed, now);
    if (initialSettlement.ready === false) return { status: 'blocked', message: initialSettlement.message };
    set({ actionPending: true });
    const applyLocal = (): ExpeditionActionResult => {
      const state = get();
      const settlement = settleInfiltration({ ...expeditionInput(state, now), infiltrationTrophies: state.infiltrationTrophies }, targetId, strategyId, deployed, now);
      if (settlement.ready === false) {
        set({ actionPending: false });
        return { status: 'blocked', message: settlement.message };
      }
      const daily = recordDailyMissionEvent(state, 'infiltration_drill', 1, now);
      set({
        actionPending: false,
        scouts: settlement.scouts,
        expeditionDay: settlement.today,
        expeditionAttemptsToday: settlement.attemptsToday,
        lastExpeditionAt: settlement.lastExpeditionAt,
        lastExpeditionResult: settlement.lastExpeditionResult,
        infiltrationTrophies: settlement.infiltrationTrophies,
        xp: settlement.xp,
        buildPower: settlement.buildPower,
        gold: settlement.gold,
        ...daily,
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
        if (!snapshot.exists()) return { settled: false as const, message: 'The village cloud save is missing. Reload it before starting an infiltration drill.' };
        const remote = completeExpiredTraining(normalizeSave(snapshot.data() as Partial<PersistShape>), now);
        const settlement = settleInfiltration({ ...expeditionInput(remote, now), infiltrationTrophies: remote.infiltrationTrophies }, targetId, strategyId, deployed, now);
        if (settlement.ready === false) return { settled: false as const, message: settlement.message };
        const daily = recordDailyMissionEvent(remote, 'infiltration_drill', 1, now);
        transaction.update(ref, {
          scouts: settlement.scouts,
          scoutTrainingUntil: remote.scoutTrainingUntil,
          expeditionDay: settlement.today,
          expeditionAttemptsToday: settlement.attemptsToday,
          lastExpeditionAt: settlement.lastExpeditionAt,
          lastExpeditionResult: settlement.lastExpeditionResult,
          infiltrationTrophies: settlement.infiltrationTrophies,
          xp: settlement.xp,
          buildPower: settlement.buildPower,
          gold: settlement.gold,
          ...daily,
        });
        return { settled: true as const, settlement, scoutTrainingUntil: remote.scoutTrainingUntil, daily };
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
        lastExpeditionResult: settlement.lastExpeditionResult,
        infiltrationTrophies: settlement.infiltrationTrophies,
        xp: settlement.xp,
        buildPower: settlement.buildPower,
        gold: settlement.gold,
        ...result.daily,
      });
      return { status: settlement.lastExpeditionResult.outcome, summary: settlement.lastExpeditionResult };
    } catch (error) {
      console.warn('The infiltration drill could not be confirmed in the cloud save.', error);
      set({ actionPending: false });
      return { status: 'blocked', message: 'The result could not be confirmed with the cloud save. Reconnect and refresh before another drill.' };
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
    const dailyMission = recordDailyMissionEvent(state, 'harvest_crops', 1, now);
    set({
      farmPlots,
      cropSeeds: { ...state.cropSeeds, [plot.cropId]: Math.min(FARM_RULES.maxSeedsPerCrop, state.cropSeeds[plot.cropId] + crop.seedReturn) },
      cropInventory: { ...state.cropInventory, [plot.cropId]: state.cropInventory[plot.cropId] + crop.yield },
      cropHarvests: state.cropHarvests + 1,
      ...dailyMission,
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
    const dailyMission = recordDailyMissionEvent(state, 'fulfill_order', 1, now);
    set({
      cropInventory,
      processedInventory,
      buildPower: state.buildPower + order.reward.buildPower,
      gold: state.gold + goldReward,
      xp: state.xp + order.reward.xp,
      ordersFulfilled: { ...state.ordersFulfilled, [orderId]: state.ordersFulfilled[orderId] + 1 },
      ...dailyMission,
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
    const now = Date.now();
    const duration = BUILDING_UPGRADE_RULES.constructionMsPerLevel * building.level;
    const hasBuilder = state.buildings.filter((item) => item.status === 'constructing').length < state.builderCount;
    const builderActivityLog = appendBuilderLog(state.builderActivityLog, `${hasBuilder ? 'Started' : 'Queued'} ${BUILDING_CATALOG[building.type].name} upgrade to level ${building.level + 1}${hasBuilder ? '.' : ' because all builders are busy.'}`);
    set({
      buildings: state.buildings.map((item) => item.id === building.id ? {
        ...item,
        status: hasBuilder ? 'constructing' : 'queued',
        underConstructionUntil: hasBuilder ? now + duration : null,
        constructionDuration: duration,
        pendingUpgradeLevel: building.level + 1,
        builderQueuedAt: hasBuilder ? null : now,
      } : item),
      buildPower: state.buildPower - buildPowerCost,
      gold: state.gold - goldCost,
      builderActivityLog,
    });
    get().persist();
    return `${BUILDING_CATALOG[building.type].name} upgrade to level ${building.level + 1} ${hasBuilder ? 'started' : 'added to the builder queue'}.`;
  },

  setBuilderAiEnabled: (enabled) => {
    set({ builderAiEnabled: enabled });
    get().persist();
    if (enabled) get().tick();
  },

  setBuilderAiPriority: (priority) => {
    if (priority !== 'resource' && priority !== 'level' && priority !== 'balanced') return;
    set({ builderAiPriority: priority });
    get().persist();
  },

  startRepositoryFork: (repositoryId, now = Date.now()) => {
    if (!(repositoryId in REPOSITORY_NETWORK)) return 'Select a supported educational repository.';
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    if (state.activeRepositoryFork) return 'Finish the current simulated fork before starting another.';
    if (state.forkedRepositories.includes(repositoryId)) return 'This educational repository has already been forked in your village.';
    const definition = REPOSITORY_NETWORK[repositoryId];
    if (!state.chapterProgress.git.rewardClaimed) return 'Complete and claim the Git Fundamentals chapter to earn Data for repository work.';
    if (headquartersLevel(state.buildings) < definition.headquartersLevel) return `Upgrade the Town Hall to level ${definition.headquartersLevel} to access ${definition.name}.`;
    if (state.data < definition.dataCost) return `This fork costs ${definition.dataCost} Data; you have ${Math.floor(state.data)}.`;
    set({ activeRepositoryFork: { repositoryId, startedAt: now }, data: state.data - definition.dataCost });
    get().persist();
    return `Simulated fork started for ${definition.name}. No GitHub request was made.`;
  },

  completeRepositoryFork: async (repositoryId, now = Date.now()) => {
    const definition = REPOSITORY_NETWORK[repositoryId];
    if (!definition) return false;
    const state = get();
    const active = state.activeRepositoryFork;
    if (state.actionPending || state.claimPending || !active || active.repositoryId !== repositoryId
      || now - active.startedAt < REPOSITORY_FORK_DURATION_MS || state.forkedRepositories.includes(repositoryId)) return false;

    const applyLocalFork = () => {
      const current = get();
      const currentFork = current.activeRepositoryFork;
      if (!currentFork || currentFork.repositoryId !== repositoryId || now - currentFork.startedAt < REPOSITORY_FORK_DURATION_MS
        || current.forkedRepositories.includes(repositoryId)) return false;
      const daily = recordDailyMissionEvent(current, 'fork_repository', 1, now);
      const data = Math.min(devopsResourceCapacities(current.buildings, now).data, current.data + definition.reward.data);
      set({
        ...daily,
        activeRepositoryFork: null,
        forkedRepositories: [...current.forkedRepositories, repositoryId],
        buildPower: current.buildPower + definition.reward.buildPower,
        data,
        xp: current.xp + definition.reward.xp,
      });
      get().persist();
      return true;
    };

    if (!state.localMode && state.userId) {
      const userId = state.userId;
      set({ claimPending: true });
      try {
        await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
        if (get().localMode || get().userId !== userId) {
          set({ claimPending: false });
          return applyLocalFork();
        }
        const { db } = await import('@/src/lib/firebase');
        const ref = doc(db, 'slice1_players', userId);
        const result = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) return { status: 'not-ready' as const };
          const remote = normalizeSave(snapshot.data() as Partial<PersistShape>, makeInitial(now));
          if (remote.forkedRepositories.includes(repositoryId)) return { status: 'already-complete' as const, remote };
          const remoteFork = remote.activeRepositoryFork;
          if (!remoteFork || remoteFork.repositoryId !== repositoryId || now - remoteFork.startedAt < REPOSITORY_FORK_DURATION_MS) return { status: 'not-ready' as const };
          const daily = recordDailyMissionEvent(remote, 'fork_repository', 1, now);
          const forkedRepositories = [...remote.forkedRepositories, repositoryId];
          const buildPower = remote.buildPower + definition.reward.buildPower;
          const data = Math.min(devopsResourceCapacities(remote.buildings, now).data, remote.data + definition.reward.data);
          const xp = remote.xp + definition.reward.xp;
          transaction.update(ref, {
            activeRepositoryFork: null,
            forkedRepositories,
            buildPower,
            data,
            xp,
            dailyMissionDay: daily.dailyMissionDay,
            dailyMissionProgress: daily.dailyMissionProgress,
            dailyMissionClaimed: daily.dailyMissionClaimed,
          });
          return { status: 'awarded' as const, daily, forkedRepositories, buildPower, data, xp };
        });
        if (result.status === 'not-ready') {
          set({ claimPending: false });
          return false;
        }
        if (result.status === 'already-complete') {
          set({
            claimPending: false,
            activeRepositoryFork: result.remote.activeRepositoryFork,
            forkedRepositories: result.remote.forkedRepositories,
          });
          return false;
        }
        set({
          claimPending: false,
          activeRepositoryFork: null,
          forkedRepositories: result.forkedRepositories,
          buildPower: result.buildPower,
          data: result.data,
          xp: result.xp,
          dailyMissionDay: result.daily.dailyMissionDay,
          dailyMissionProgress: result.daily.dailyMissionProgress,
          dailyMissionClaimed: result.daily.dailyMissionClaimed,
        });
        return true;
      } catch (error) {
        console.warn('The simulated fork could not be confirmed in the cloud save.', error);
        set({ claimPending: false });
        return false;
      }
    }
    return applyLocalFork();
  },

  startContainerImageBuild: (imageId, now = Date.now()) => {
    if (!(imageId in CONTAINER_IMAGES)) return 'Select a supported training image.';
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    const yard = state.buildings.find((building) => building.type === 'docker_yard');
    if (!yard || yard.status !== 'active') return 'Finish building the Docker Yard before building training images.';
    if (state.activeContainerImageBuild) return 'Finish the current simulated image build first.';
    if (state.containerImages.includes(imageId)) return 'This training image is already in your simulated registry.';
    const definition = CONTAINER_IMAGES[imageId];
    if (state.buildPower < definition.buildPowerCost || state.gold < definition.goldCost) return `Image build costs ${definition.buildPowerCost} BuildPower and ${definition.goldCost} Gold.`;
    const containerActivityLog = [...state.containerActivityLog, `Started simulated image build: ${definition.imageTag}.`].slice(-12);
    set({
      activeContainerImageBuild: { imageId, startedAt: now },
      buildPower: state.buildPower - definition.buildPowerCost,
      gold: state.gold - definition.goldCost,
      containerActivityLog,
    });
    get().persist();
    return `Simulated image build started for ${definition.imageTag}. No Docker daemon was contacted.`;
  },

  completeContainerImageBuild: async (imageId, now = Date.now()) => {
    const state = get();
    const active = state.activeContainerImageBuild;
    if (!(imageId in CONTAINER_IMAGES) || state.actionPending || state.claimPending || !active || active.imageId !== imageId
      || now - active.startedAt < CONTAINER_IMAGE_BUILD_MS || state.containerImages.includes(imageId)) return false;
    const addCompletedImage = (current: SliceState) => {
      const currentBuild = current.activeContainerImageBuild;
      if (!currentBuild || currentBuild.imageId !== imageId || now - currentBuild.startedAt < CONTAINER_IMAGE_BUILD_MS || current.containerImages.includes(imageId)) return false;
      set({
        activeContainerImageBuild: null,
        containerImages: [...current.containerImages, imageId],
        containers: Math.min(devopsResourceCapacities(current.buildings, now).containers, current.containers + 1),
        containerActivityLog: [...current.containerActivityLog, `Completed simulated image build: ${CONTAINER_IMAGES[imageId].imageTag}.`].slice(-12),
      });
      get().persist();
      return true;
    };

    if (!state.localMode && state.userId) {
      const userId = state.userId;
      set({ claimPending: true });
      try {
        await (persistQueues.get(userId) ?? Promise.resolve()).catch(() => undefined);
        if (get().localMode || get().userId !== userId) {
          set({ claimPending: false });
          return addCompletedImage(get());
        }
        const { db } = await import('@/src/lib/firebase');
        const ref = doc(db, 'slice1_players', userId);
        const result = await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) return { status: 'not-ready' as const };
          const remote = normalizeSave(snapshot.data() as Partial<PersistShape>, makeInitial(now));
          if (remote.containerImages.includes(imageId)) return { status: 'already-built' as const, remote };
          const remoteBuild = remote.activeContainerImageBuild;
          if (!remoteBuild || remoteBuild.imageId !== imageId || now - remoteBuild.startedAt < CONTAINER_IMAGE_BUILD_MS) return { status: 'not-ready' as const };
          const containerImages = [...remote.containerImages, imageId];
          const containers = Math.min(devopsResourceCapacities(remote.buildings, now).containers, remote.containers + 1);
          const containerActivityLog = [...remote.containerActivityLog, `Completed simulated image build: ${CONTAINER_IMAGES[imageId].imageTag}.`].slice(-12);
          transaction.update(ref, { activeContainerImageBuild: null, containerImages, containers, containerActivityLog });
          return { status: 'completed' as const, containerImages, containers, containerActivityLog };
        });
        if (result.status === 'not-ready') {
          set({ claimPending: false });
          return false;
        }
        if (result.status === 'already-built') {
          set({ claimPending: false, activeContainerImageBuild: result.remote.activeContainerImageBuild, containerImages: result.remote.containerImages, containers: result.remote.containers });
          return false;
        }
        set({ claimPending: false, activeContainerImageBuild: null, containerImages: result.containerImages, containers: result.containers, containerActivityLog: result.containerActivityLog });
        return true;
      } catch (error) {
        console.warn('The simulated image build could not be confirmed in the cloud save.', error);
        set({ claimPending: false });
        return false;
      }
    }
    return addCompletedImage(get());
  },

  runContainer: (imageId, now = Date.now()) => {
    if (!(imageId in CONTAINER_IMAGES)) return 'Select a supported training image.';
    const state = get();
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    if (!state.containerImages.includes(imageId)) return 'Build this training image before running a container.';
    if (state.runningContainers.includes(imageId)) return 'This simulated container is already running.';
    if (state.containers < 1) return 'No Containers deployment credits remain. Complete another training image build first.';
    const yard = state.buildings.find((building) => building.type === 'docker_yard');
    if (!yard || yard.status !== 'active') return 'The Docker Yard must be active to run this training container.';
    const daily = recordDailyMissionEvent(state, 'run_container', 1, now);
    set({
      runningContainers: [...state.runningContainers, imageId],
      containers: state.containers - 1,
      containerActivityLog: [...state.containerActivityLog, `Started simulated container from ${CONTAINER_IMAGES[imageId].imageTag} on ${CONTAINER_IMAGES[imageId].portMapping}.`].slice(-12),
      ...daily,
    });
    get().persist();
    return `${CONTAINER_IMAGES[imageId].name} container is running in the game simulation.`;
  },

  stopContainer: (imageId) => {
    if (!(imageId in CONTAINER_IMAGES)) return 'Select a supported training image.';
    const state = get();
    if (!state.runningContainers.includes(imageId)) return 'This simulated container is not running.';
    set({
      runningContainers: state.runningContainers.filter((id) => id !== imageId),
      containerActivityLog: [...state.containerActivityLog, `Stopped simulated container from ${CONTAINER_IMAGES[imageId].imageTag}.`].slice(-12),
    });
    get().persist();
    return `${CONTAINER_IMAGES[imageId].name} container stopped.`;
  },

  joinClan: (clanId) => {
    const state = get();
    if (!state.localMode) return 'Clan membership is a local demo feature; cloud membership and live multiplayer are not configured.';
    const demo = demoClanById(clanId);
    const custom = state.customClans.find((clan) => clan.id === clanId);
    if (!demo && !custom) return 'That clan could not be found.';
    const name = demo?.name ?? custom!.name;
    if (state.clanId === clanId) return `You are already a member of ${name}.`;
    if (demo) {
      const gate = clanJoinError(demo, state.infiltrationTrophies);
      if (gate) return gate;
    }
    set({
      clanId,
      clanDemoRoster: demo ? [...demo.defaultRoster] : [],
      clanDemoOfficers: demo ? [...demo.defaultOfficers] : [],
      clanDemoInvites: {},
      clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
      clanDemoReputation: 0,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `You joined ${name} as the local demo leader.`),
    });
    get().persist();
    return `You joined ${name} as its leader in this local demo save.`;
  },

  leaveClan: () => {
    const state = get();
    if (!state.localMode) return 'Local NPC demo clan actions are disabled for cloud saves.';
    if (!state.clanId) return 'You are not a member of any clan.';
    const name = clanDisplayName(state.clanId, state.customClans);
    set({
      clanId: null,
      clanDemoRoster: [],
      clanDemoOfficers: [],
      clanDemoInvites: {},
      clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
      clanDemoReputation: 0,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `You left ${name}.`),
    });
    get().persist();
    return `You left ${name}. Its NPC demo roster remains available.`;
  },

  createClan: (name) => {
    const state = get();
    if (!state.localMode) return 'Clan creation is a local demo feature; cloud membership and live multiplayer are not configured.';
    const taken = [...DEMO_CLANS.map((clan) => clan.name), ...state.customClans.map((clan) => clan.name)];
    const error = validateClanName(name, taken);
    if (error) return error;
    const trimmed = name.trim();
    const id = `custom-${Date.now()}`;
    set({
      customClans: [...state.customClans, { id, name: trimmed, createdAt: Date.now() }],
      clanId: id,
      clanDemoRoster: [],
      clanDemoOfficers: [],
      clanDemoInvites: {},
      clanDemoContributions: { buildPower: 0, data: 0, containers: 0 },
      clanDemoReputation: 0,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `You created the local clan ${trimmed} and lead it.`),
    });
    get().persist();
    return `Created the local clan "${trimmed}" — you lead it in this local demo save.`;
  },

  markOpponentSearched: () => {
    const state = get();
    if (state.hasSearchedOpponent) return;
    set({ hasSearchedOpponent: true });
    get().persist();
  },

  joinDemoClan: () => get().joinClan('id-hunters'),

  leaveDemoClan: () => get().leaveClan(),

  inviteDemoClanNpc: (npcId) => {
    const state = get();
    if (!Object.prototype.hasOwnProperty.call(DEMO_CLAN_NPCS, npcId)) return 'Choose a supported NPC demo member.';
    if (!state.localMode) return 'NPC demo invitations are available only in the local demo save.';
    if (!state.clanId) return `Join ${clanDisplayName('id-hunters', state.customClans)} before sending demo invitations.`;
    if (state.clanDemoRoster.includes(npcId)) return `This NPC demo member is already in ${clanDisplayName(state.clanId, state.customClans)}.`;
    if (state.clanDemoInvites[npcId] === 'pending') return 'A local demo invitation is already pending for this NPC.';
    const clanDemoInvites = { ...state.clanDemoInvites, [npcId]: 'pending' as const };
    set({
      clanDemoInvites,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `Sent a local demo invitation to ${DEMO_CLAN_NPCS[npcId].name} (NPC).`),
    });
    get().persist();
    return `${DEMO_CLAN_NPCS[npcId].name} received a simulated NPC invitation. No user was contacted.`;
  },

  respondToDemoClanInvite: (npcId, accept) => {
    const state = get();
    if (!Object.prototype.hasOwnProperty.call(DEMO_CLAN_NPCS, npcId)) return 'Choose a supported NPC demo invitation.';
    if (!state.localMode || !state.clanId) return `Join ${clanDisplayName('id-hunters', state.customClans)} in the local demo before responding to invitations.`;
    if (state.clanDemoInvites[npcId] !== 'pending') return 'This local demo invitation is not pending.';
    const name = DEMO_CLAN_NPCS[npcId].name;
    set({
      clanDemoRoster: accept ? [...state.clanDemoRoster, npcId] : state.clanDemoRoster,
      clanDemoInvites: { ...state.clanDemoInvites, [npcId]: accept ? 'accepted' : 'declined' },
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `${accept ? 'Simulated acceptance' : 'Declined'} for ${name} (NPC demo invitation).`),
    });
    get().persist();
    return accept ? `${name} joined as an NPC demo member.` : `${name}'s NPC demo invitation was declined.`;
  },

  setDemoClanNpcOfficer: (npcId, officer) => {
    const state = get();
    if (!Object.prototype.hasOwnProperty.call(DEMO_CLAN_NPCS, npcId)) return 'Choose a supported NPC demo member.';
    if (!state.localMode || !state.clanId) return `Join ${clanDisplayName('id-hunters', state.customClans)} in the local demo to manage NPC roles.`;
    if (!state.clanDemoRoster.includes(npcId)) return 'Only current NPC demo members can receive a role.';
    const clanDemoOfficers = officer
      ? [...new Set([...state.clanDemoOfficers, npcId])]
      : state.clanDemoOfficers.filter((id) => id !== npcId);
    set({
      clanDemoOfficers,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `${DEMO_CLAN_NPCS[npcId].name} (NPC) was ${officer ? 'promoted to Officer' : 'returned to Member'}.`),
    });
    get().persist();
    return `${DEMO_CLAN_NPCS[npcId].name} is now ${officer ? 'an Officer' : 'a Member'} in the local demo.`;
  },

  removeDemoClanNpc: (npcId) => {
    const state = get();
    if (!Object.prototype.hasOwnProperty.call(DEMO_CLAN_NPCS, npcId)) return 'Choose a supported NPC demo member.';
    if (!state.localMode || !state.clanId) return `Join ${clanDisplayName('id-hunters', state.customClans)} in the local demo to manage its NPC roster.`;
    if (!state.clanDemoRoster.includes(npcId)) return 'This NPC demo member is not in the clan.';
    set({
      clanDemoRoster: state.clanDemoRoster.filter((id) => id !== npcId),
      clanDemoOfficers: state.clanDemoOfficers.filter((id) => id !== npcId),
      clanDemoInvites: { ...state.clanDemoInvites, [npcId]: 'declined' },
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `${DEMO_CLAN_NPCS[npcId].name} (NPC) was removed by the local demo leader.`),
    });
    get().persist();
    return `${DEMO_CLAN_NPCS[npcId].name} was removed from the local demo roster.`;
  },

  contributeToDemoClan: (resource, amount) => {
    const state = get();
    if (resource !== 'buildPower' && resource !== 'data' && resource !== 'containers') return 'Choose BuildPower, Data, or Containers.';
    if (!state.localMode) return `Resource contributions are available only in the ${clanDisplayName('id-hunters', state.customClans)} local demo.`;
    if (!state.clanId) return `Join ${clanDisplayName('id-hunters', state.customClans)} before contributing resources.`;
    if (state.actionPending || state.claimPending) return 'Wait for the current village action to finish.';
    if (!Number.isInteger(amount) || amount <= 0) return 'Enter a positive whole-number contribution.';
    if (state[resource] < amount) return `You need ${amount} ${resource === 'buildPower' ? 'BuildPower' : resource === 'containers' ? 'Containers' : 'Data'} for this contribution.`;
    const reputation = demoClanContributionReputation(resource, amount);
    if (state.clanDemoContributions[resource] + amount > 1_000_000_000 || state.clanDemoReputation + reputation > 1_000_000_000) {
      return 'This contribution would exceed the saved clan demo limits.';
    }
    const label = resource === 'buildPower' ? 'BuildPower' : resource === 'containers' ? 'Containers' : 'Data';
    set({
      [resource]: state[resource] - amount,
      clanDemoContributions: { ...state.clanDemoContributions, [resource]: state.clanDemoContributions[resource] + amount },
      clanDemoReputation: state.clanDemoReputation + reputation,
      clanDemoActivityLog: appendClanDemoLog(state.clanDemoActivityLog, `Contributed ${amount} ${label}; gained ${reputation} local demo reputation.`),
    });
    get().persist();
    return `Contributed ${amount} ${label} to ${clanDisplayName(state.clanId, state.customClans)} and gained ${reputation} local demo reputation.`;
  },

  select: (id) => set({ selectedId: id }),

  requestFocus: () => set((s) => ({ focusRequested: s.focusRequested + 1 })),

  tick: (now = Date.now()) => {
    const s = get();
    let changed = false;
    const finished = s.buildings.filter((building) => building.status === 'constructing' && building.underConstructionUntil !== null && now >= building.underConstructionUntil);
    const newlyConstructed = finished.filter((building) => !building.pendingUpgradeLevel).length;
    const newlyUpgraded = finished.filter((building) => Boolean(building.pendingUpgradeLevel)).length;
    let daily = dailyMissionStateFor(s, now);
    if (newlyConstructed) daily = recordDailyMissionEvent(daily, 'finish_construction', newlyConstructed, now);
    if (newlyUpgraded) daily = recordDailyMissionEvent(daily, 'upgrade_building', newlyUpgraded, now);
    const dailyMissionChanged = daily.dailyMissionDay !== s.dailyMissionDay || newlyConstructed > 0 || newlyUpgraded > 0;
    let builderActivityLog = s.builderActivityLog;
    let buildings = s.buildings.map((building) => {
      if (building.status !== 'constructing' || building.underConstructionUntil === null || now < building.underConstructionUntil) return building;
      changed = true;
      if (building.pendingUpgradeLevel) {
        builderActivityLog = appendBuilderLog(builderActivityLog, `Completed ${BUILDING_CATALOG[building.type as BuildingId].name} upgrade to level ${building.pendingUpgradeLevel}.`);
        return { ...building, level: building.pendingUpgradeLevel, pendingUpgradeLevel: null, status: 'active' as const, underConstructionUntil: null, constructionDuration: null, builderQueuedAt: null };
      }
      builderActivityLog = appendBuilderLog(builderActivityLog, `Completed ${BUILDING_CATALOG[building.type as BuildingId].name} construction.`);
      return { ...building, status: 'active' as const, underConstructionUntil: null, constructionDuration: null, builderQueuedAt: null };
    });

    // Assign newly free builders to queued orders in the order they were placed.
    let freeBuilders = Math.max(0, s.builderCount - buildings.filter((building) => building.status === 'constructing').length);
    const queuedBuildings = buildings.filter((building) => building.status === 'queued')
      .sort((a, b) => (a.builderQueuedAt ?? 0) - (b.builderQueuedAt ?? 0) || a.id.localeCompare(b.id));
    for (const queued of queuedBuildings) {
      if (freeBuilders < 1) break;
      const duration = queued.constructionDuration ?? BUILDING_CATALOG[queued.type as BuildingId].constructionMs;
      buildings = buildings.map((building) => building.id === queued.id
        ? { ...building, status: 'constructing' as const, underConstructionUntil: now + duration, constructionDuration: duration, builderQueuedAt: null }
        : building);
      builderActivityLog = appendBuilderLog(builderActivityLog, `Started queued ${BUILDING_CATALOG[queued.type as BuildingId].name} order.`);
      freeBuilders -= 1;
      changed = true;
    }
    const patch: Partial<SliceState> = {};
    if (dailyMissionChanged) Object.assign(patch, daily);
    if (s.scoutTrainingUntil !== null && now >= s.scoutTrainingUntil) {
      patch.scouts = Math.min(SCOUT.capacity, s.scouts + 1);
      patch.scoutTrainingUntil = null;
      changed = true;
    }
    const completedTraining = completeTrainingQueue(s, now);
    if (completedTraining.completed > 0) {
      patch.trainingQueue = completedTraining.trainingQueue;
      patch.army = completedTraining.army;
      changed = true;
    }
    const gitDone = buildings.some((b) => b.type === 'git_base' && b.status === 'active');
    const cicdDone = buildings.some((b) => b.type === 'pipeline_workshop' && b.status === 'active');
    const production = calculateProduction(s.buildings, s.gold, s.elixir, s.lastProductionAt, now);
    let currentBuildPower = s.buildPower;
    let currentGold = production.gold;
    let currentElixir = production.elixir;
    if (s.builderAiEnabled && buildings.filter((building) => building.status === 'constructing').length < s.builderCount) {
      const choice = chooseBuilderAiUpgrade(buildings, currentBuildPower, currentGold, s.builderAiPriority);
      if (choice) {
        const targetLevel = choice.building.level + 1;
        const buildPowerCost = BUILDING_UPGRADE_RULES.buildPowerPerLevel * choice.building.level;
        const goldCost = BUILDING_UPGRADE_RULES.goldPerLevel * choice.building.level;
        const duration = BUILDING_UPGRADE_RULES.constructionMsPerLevel * choice.building.level;
        buildings = buildings.map((building) => building.id === choice.building.id ? {
          ...building,
          status: 'constructing' as const,
          underConstructionUntil: now + duration,
          constructionDuration: duration,
          pendingUpgradeLevel: targetLevel,
          builderQueuedAt: null,
        } : building);
        currentBuildPower -= buildPowerCost;
        currentGold -= goldCost;
        builderActivityLog = appendBuilderLog(builderActivityLog, `Builder AI (${s.builderAiPriority}) selected ${BUILDING_CATALOG[choice.building.type].name} level ${targetLevel}: ${choice.reason}.`);
        changed = true;
      }
    }
    if (changed) patch.buildings = buildings;
    if (changed || production.rates.gold > 0 || production.rates.elixir > 0) {
      patch.lastProductionAt = now;
      patch.buildPower = currentBuildPower;
      patch.gold = currentGold;
      patch.elixir = currentElixir;
    }
    if (builderActivityLog !== s.builderActivityLog) patch.builderActivityLog = builderActivityLog;
    if (gitDone && !s.missionGitComplete) {
      patch.missionGitComplete = true;
      // only advance the guide if the player hasn't moved past it
      if (s.guideStep === 'constructing') patch.guideStep = 'gitActive';
    }
    if (cicdDone && !s.missionCicdComplete) {
      patch.missionCicdComplete = true;
      if (s.guideStep === 'cicdConstructing') patch.guideStep = 'cicdComplete';
    }
    const barracksDone = buildings.some((b) => b.type === 'barracks' && b.status === 'active');
    if (barracksDone && s.guideStep === 'dockerNext') patch.guideStep = 'battlePath';
    const shouldPersist = changed || dailyMissionChanged || now - lastProductionPersistAt >= PRODUCTION_SAVE_INTERVAL_MS;
    if (Object.keys(patch).length > 0) set(patch as SliceState);
    if (shouldPersist) {
      lastProductionPersistAt = now;
      get().persist();
    }
  },
}));
