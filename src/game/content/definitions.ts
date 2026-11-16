export type ChapterId = 'git' | 'cicd' | 'docker';
export type ResourceId = 'gold' | 'elixir' | 'data' | 'containers';
export type CropId = 'wheat' | 'berries' | 'herbs';
export type ProcessedGoodId = 'flour' | 'jam' | 'tonic';
export type OrderId = 'wheat_dispatch' | 'berry_basket' | 'flour_delivery' | 'jam_delivery' | 'tonic_delivery';
export type DailyMissionId = 'harvest_crops' | 'fulfill_order' | 'finish_construction' | 'upgrade_building' | 'fork_repository' | 'run_container' | 'complete_expedition' | 'infiltration_drill';
export type RepositoryId = 'web_starter' | 'pipeline_patterns' | 'container_blueprints';
export type ContainerImageId = 'web_service' | 'api_service';

export const REPOSITORY_NETWORK = {
  web_starter: { name: 'Greenfield Web Starter', focus: 'A small application for learning repositories, branches, commits, and upstream synchronization.', headquartersLevel: 1, dataCost: 10, reward: { buildPower: 75, data: 20, xp: 15 } },
  pipeline_patterns: { name: 'Pipeline Patterns', focus: 'Example build and test workflows for learning continuous integration and delivery.', headquartersLevel: 2, dataCost: 15, reward: { buildPower: 100, data: 30, xp: 20 } },
  container_blueprints: { name: 'Container Blueprints', focus: 'Educational Dockerfile and Compose examples for understanding images and services.', headquartersLevel: 3, dataCost: 20, reward: { buildPower: 125, data: 40, xp: 25 } },
} satisfies Record<RepositoryId, { name: string; focus: string; headquartersLevel: number; dataCost: number; reward: { buildPower: number; data: number; xp: number } }>;

export const DEVOPS_RESOURCE_CAPACITY = {
  dataPerGitBaseLevel: 500,
  containersPerDockerYardLevel: 5,
} as const;

export const CONTAINER_IMAGES = {
  web_service: { name: 'Greenfield Web', imageTag: 'greenfield-web:1.0', description: 'A static training web service packaged as a simulated container image.', portMapping: '3000:80', environment: 'APP_ENV=training', buildPowerCost: 30, goldCost: 25 },
  api_service: { name: 'Village API', imageTag: 'village-api:1.0', description: 'A small API service used to learn ports and environment configuration.', portMapping: '8080:8080', environment: 'LOG_LEVEL=info', buildPowerCost: 40, goldCost: 35 },
} satisfies Record<ContainerImageId, { name: string; imageTag: string; description: string; portMapping: string; environment: string; buildPowerCost: number; goldCost: number }>;

export const DAILY_MISSIONS = {
  harvest_crops: { title: 'Harvest crops', description: 'Collect crops from three growing plots.', target: 3, reward: { buildPower: 100, gold: 0, xp: 15 } },
  fulfill_order: { title: 'Fill a village order', description: 'Deliver one completed order to the village board.', target: 1, reward: { buildPower: 120, gold: 50, xp: 20 } },
  finish_construction: { title: 'Finish construction', description: 'Complete one building project in your village.', target: 1, reward: { buildPower: 80, gold: 0, xp: 15 } },
  upgrade_building: { title: 'Upgrade a structure', description: 'Complete one building upgrade in your village.', target: 1, reward: { buildPower: 100, gold: 0, xp: 20 } },
  fork_repository: { title: 'Fork a repository', description: 'Complete a simulated repository fork operation.', target: 1, reward: { buildPower: 80, gold: 0, xp: 15 } },
  run_container: { title: 'Run a container', description: 'Start one built training container image.', target: 1, reward: { buildPower: 90, gold: 0, xp: 15 } },
  complete_expedition: { title: 'Complete an expedition', description: 'Resolve one simulated Scout expedition.', target: 1, reward: { buildPower: 70, gold: 0, xp: 15 } },
  infiltration_drill: { title: 'Run a sandbox drill', description: 'Complete one authorized fictional pipeline security drill.', target: 1, reward: { buildPower: 80, gold: 0, xp: 20 } },
} satisfies Record<DailyMissionId, { title: string; description: string; target: number; reward: { buildPower: number; gold: number; xp: number } }>;

export const PLAYER_LEVEL_XP_THRESHOLDS = [0, 250, 600, 1_100, 1_800] as const;

export function playerLevelForXp(xp: number) {
  return PLAYER_LEVEL_XP_THRESHOLDS.reduce((level, threshold, index) => xp >= threshold ? index + 1 : level, 0);
}

export interface BuildingDefinition {
  id: string;
  name: string;
  purpose: string;
  chapter: ChapterId;
  headquartersLevel: number;
  buildPowerCost: number;
  goldCost?: number;
  elixirCost?: number;
  constructionMs: number;
  clearance: number;
  unique: boolean;
  produces?: ResourceId;
  productionPerSecond?: number;
  capacityBonus?: number;
}

export const BUILDING_CATALOG = {
  git_base: {
    id: 'git_base', name: 'Git Base', purpose: 'Stores version history and supports collaborative development.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 50, constructionMs: 15_000, clearance: 4.7, unique: true,
  },
  gold_mine: {
    id: 'gold_mine', name: 'Gold Mine', purpose: 'Produces Gold over time, up to your storage capacity.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 70, constructionMs: 8_000, clearance: 3.5, unique: true, produces: 'gold', productionPerSecond: 1,
  },
  gold_storage: {
    id: 'gold_storage', name: 'Gold Storage', purpose: 'Raises the maximum Gold your village can hold by 1,000.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 50, constructionMs: 8_000, clearance: 3.5, unique: true, capacityBonus: 1_000,
  },
  elixir_collector: {
    id: 'elixir_collector', name: 'Elixir Collector', purpose: 'Produces Elixir over time, up to your storage capacity.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 70, constructionMs: 8_000, clearance: 3.5, unique: true, produces: 'elixir', productionPerSecond: 1,
  },
  elixir_storage: {
    id: 'elixir_storage', name: 'Elixir Storage', purpose: 'Raises the maximum Elixir your village can hold by 1,000.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 50, constructionMs: 8_000, clearance: 3.5, unique: true, capacityBonus: 1_000,
  },
  crop_farm: {
    id: 'crop_farm', name: 'Crop Farm', purpose: 'Plants three reusable plots of wheat, berries, and herbs for harvesting and village orders.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 0, constructionMs: 8_000, clearance: 4.2, unique: true,
  },
  processing_workshop: {
    id: 'processing_workshop', name: 'Processing Workshop', purpose: 'Turns harvested crops into flour, jam, and herbal tonic for higher-value orders.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 30, constructionMs: 12_000, clearance: 4.4, unique: true,
  },
  pipeline_workshop: {
    id: 'pipeline_workshop', name: 'Pipeline Workshop', purpose: 'Automates source checkout, builds, tests, and release delivery.', chapter: 'cicd', headquartersLevel: 2,
    buildPowerCost: 200, constructionMs: 20_000, clearance: 5.4, unique: true,
  },
  docker_yard: {
    id: 'docker_yard', name: 'Docker Yard', purpose: 'Builds container images and runs isolated application containers.', chapter: 'docker', headquartersLevel: 3,
    buildPowerCost: 250, constructionMs: 20_000, clearance: 5.6, unique: true,
  },
  automation_guild: {
    id: 'automation_guild', name: 'Automation Guild', purpose: 'Trains Scouts for single-player engineering expeditions. Encounters use a deterministic game simulation.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 10, constructionMs: 12_000, clearance: 3.8, unique: true,
  },
  barracks: {
    id: 'barracks', name: 'Barracks', purpose: 'Trains DevOps troops for your army. Each Barracks level raises army capacity by 10 housing.', chapter: 'git', headquartersLevel: 1,
    buildPowerCost: 100, constructionMs: 12_000, clearance: 4.4, unique: true,
  },
} satisfies Record<string, BuildingDefinition>;

export type BuildingId = keyof typeof BUILDING_CATALOG;

export type TroopTargetPreference = 'any' | 'resources' | 'defenses' | 'townhall';

export interface TroopDefinition {
  id: string;
  name: string;
  description: string;
  hp: number;
  dps: number;
  speed: number; // tiles per second on the battlefield
  range: number; // tiles
  housing: number;
  trainingCostElixir: number;
  trainingMs: number;
  unlockHeadquartersLevel: number;
  preferredTarget: TroopTargetPreference;
}

export const TROOP_CATALOG = {
  docker_runner: {
    id: 'docker_runner', name: 'Docker Runner', description: 'A lightweight container that charges resource buildings and cracks them open.',
    hp: 120, dps: 12, speed: 1.2, range: 1, housing: 1, trainingCostElixir: 20, trainingMs: 10_000, unlockHeadquartersLevel: 1, preferredTarget: 'resources',
  },
  jenkins_bot: {
    id: 'jenkins_bot', name: 'Jenkins Bot', description: 'A fast automation runner that overwhelms defenses with rapid builds.',
    hp: 60, dps: 18, speed: 2.0, range: 1, housing: 1, trainingCostElixir: 30, trainingMs: 12_000, unlockHeadquartersLevel: 1, preferredTarget: 'defenses',
  },
  k8s_pod: {
    id: 'k8s_pod', name: 'Kubernetes Pod', description: 'A heavily orchestrated pod that soaks up damage while the army advances.',
    hp: 400, dps: 10, speed: 0.7, range: 1, housing: 3, trainingCostElixir: 80, trainingMs: 25_000, unlockHeadquartersLevel: 2, preferredTarget: 'any',
  },
  cicd_deployer: {
    id: 'cicd_deployer', name: 'CI/CD Deployer', description: 'A ranged deployment specialist that shells the Town Hall from a distance.',
    hp: 90, dps: 15, speed: 1.0, range: 3, housing: 2, trainingCostElixir: 60, trainingMs: 20_000, unlockHeadquartersLevel: 2, preferredTarget: 'townhall',
  },
  monitor_sentry: {
    id: 'monitor_sentry', name: 'Monitoring Sentry', description: 'A long-range observer that picks off defensive structures before they fire.',
    hp: 70, dps: 20, speed: 0.9, range: 4, housing: 2, trainingCostElixir: 70, trainingMs: 22_000, unlockHeadquartersLevel: 3, preferredTarget: 'defenses',
  },
  firewall_guard: {
    id: 'firewall_guard', name: 'Firewall Guardian', description: 'A walking firewall. Very tough, very slow, and hard to stop.',
    hp: 700, dps: 8, speed: 0.5, range: 1, housing: 4, trainingCostElixir: 100, trainingMs: 30_000, unlockHeadquartersLevel: 3, preferredTarget: 'any',
  },
} satisfies Record<string, TroopDefinition>;

export type TroopId = keyof typeof TROOP_CATALOG;

export const MAX_TRAINING_QUEUE = 10;

export const SCOUT = {
  id: 'scout',
  name: 'Scout',
  trainingCostElixir: 30,
  trainingMs: 12_000,
  capacity: 3,
  strength: 4,
} as const;

export const EXPEDITION_RULES = {
  title: 'Broken Build Camp',
  description: 'A single-player tactical drill. Choose how many Scouts to deploy against a known threat. The result is simulated; no multiplayer raid or external service is involved.',
  threat: 7,
  cooldownMs: 30_000,
  attemptsPerUtcDay: 8,
  reward: { xp: 15, buildPower: 35, gold: 80 },
} as const;

export const FARM_RULES = {
  plotCount: 3,
  cropCapacity: 100,
  productCapacity: 30,
  starterSeedsPerCrop: 3,
  maxSeedsPerCrop: 12,
} as const;

export const CROPS = {
  wheat: { id: 'wheat', name: 'Wheat', growthMs: 12_000, yield: 4, seedReturn: 1, goldPerUnit: 2, processing: 'flour' },
  berries: { id: 'berries', name: 'Berries', growthMs: 20_000, yield: 3, seedReturn: 1, goldPerUnit: 6, processing: 'jam' },
  herbs: { id: 'herbs', name: 'Herbs', growthMs: 32_000, yield: 2, seedReturn: 1, goldPerUnit: 12, processing: 'tonic' },
} satisfies Record<CropId, { id: CropId; name: string; growthMs: number; yield: number; seedReturn: number; goldPerUnit: number; processing: ProcessedGoodId }>;

export const PROCESSING_RECIPES = {
  flour: { id: 'flour', name: 'Flour', inputCrop: 'wheat', inputAmount: 3, outputAmount: 1, durationMs: 10_000, goldPerUnit: 30 },
  jam: { id: 'jam', name: 'Berry Jam', inputCrop: 'berries', inputAmount: 2, outputAmount: 1, durationMs: 16_000, goldPerUnit: 55 },
  tonic: { id: 'tonic', name: 'Herbal Tonic', inputCrop: 'herbs', inputAmount: 2, outputAmount: 1, durationMs: 22_000, goldPerUnit: 70 },
} satisfies Record<ProcessedGoodId, { id: ProcessedGoodId; name: string; inputCrop: CropId; inputAmount: number; outputAmount: number; durationMs: number; goldPerUnit: number }>;

export interface VillageOrder {
  id: OrderId;
  name: string;
  description: string;
  cropRequirements: Partial<Record<CropId, number>>;
  productRequirements: Partial<Record<ProcessedGoodId, number>>;
  reward: { buildPower: number; gold: number; xp: number };
}

export const VILLAGE_ORDERS: Record<OrderId, VillageOrder> = {
  wheat_dispatch: { id: 'wheat_dispatch', name: 'Greenfield Grain Run', description: 'Deliver one full harvest of wheat to the village kitchen.', cropRequirements: { wheat: 12 }, productRequirements: {}, reward: { buildPower: 25, gold: 25, xp: 10 } },
  berry_basket: { id: 'berry_basket', name: 'Market Berry Basket', description: 'Deliver a basket of fresh berries to the meadow market.', cropRequirements: { berries: 9 }, productRequirements: {}, reward: { buildPower: 20, gold: 40, xp: 15 } },
  flour_delivery: { id: 'flour_delivery', name: 'Baker’s Flour Order', description: 'Deliver two batches of flour from the Processing Workshop.', cropRequirements: {}, productRequirements: { flour: 2 }, reward: { buildPower: 35, gold: 55, xp: 25 } },
  jam_delivery: { id: 'jam_delivery', name: 'Preserve the Harvest', description: 'Deliver two jars of berry jam.', cropRequirements: {}, productRequirements: { jam: 2 }, reward: { buildPower: 40, gold: 75, xp: 30 } },
  tonic_delivery: { id: 'tonic_delivery', name: 'Herbal Supply Crate', description: 'Deliver two herbal tonics prepared for the outpost.', cropRequirements: {}, productRequirements: { tonic: 2 }, reward: { buildPower: 45, gold: 90, xp: 35 } },
};

export const BUILDING_UPGRADE_RULES = {
  maxLevel: 3,
  buildPowerPerLevel: 40,
  goldPerLevel: 80,
  constructionMsPerLevel: 8_000,
} as const;

export interface LessonSection {
  id: string;
  title: string;
  body: string;
  objective: string;
  example: string;
  whyItMatters: string;
}

export interface ChallengeChoice {
  id: string;
  label: string;
  response: string;
}

export interface ChallengeStep {
  id: string;
  prompt: string;
  objective: string;
  hint: string;
  correctChoiceId: string;
  choices: ChallengeChoice[];
  success: string;
}

export interface QuizAnswer {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  objective: string;
  answers: QuizAnswer[];
  correctAnswerId: string;
  explanation: string;
}

export interface ChapterDefinition {
  id: ChapterId;
  headquartersLevel: number;
  title: string;
  topic: string;
  summary: string;
  objectives: string[];
  lessonSections: LessonSection[];
  xpRewards: { lesson: number; challenge: number; quiz: number };
  challengeTitle: string;
  challengeSteps: ChallengeStep[];
  quiz: QuizQuestion[];
  requiredBuildings: BuildingId[];
  completionReward: { xp: number; buildPower: number; data?: number };
  headquartersUpgrade?: { buildPower: number; gold: number; elixir: number; xp: number };
}

export const CHAPTERS: Record<ChapterId, ChapterDefinition> = {
  git: {
    id: 'git', headquartersLevel: 1, title: 'Git Fundamentals', topic: 'Version control',
    summary: 'Learn how teams record, isolate, review, and integrate code changes.',
    objectives: ['Explain why teams use version control.', 'Distinguish a repository, commit, and branch.', 'Choose a safe way to integrate reviewed work.'],
    lessonSections: [
      { id: 'history', title: 'A history of changes', body: 'Git records snapshots of a project. A repository contains the project and its history, so teammates can inspect how it changed and recover earlier work.', objective: 'Repositories and version history', example: 'A developer can compare today’s files with the commit that introduced a bug, then restore or fix the change with its history in view.', whyItMatters: 'A shared repository gives a team one reviewable record of how the project changed instead of relying on personal copies.' },
      { id: 'commits', title: 'Commits record work', body: 'A commit is a named snapshot of selected changes. Good commit messages explain the intent, making it easier to review and understand the project later.', objective: 'Commits and recorded changes', example: 'A small commit named “Handle empty search results” records one focused change and why it was made.', whyItMatters: 'Focused commits make code review, debugging, and safe rollback much easier for teammates.' },
      { id: 'branches', title: 'Branches isolate work', body: 'A branch is a movable line of development. A feature branch lets a developer work without changing the shared main branch; after review, the work can be merged.', objective: 'Branches and merging', example: 'A search feature can be developed on `feature/search`, reviewed, and merged into `main` after its checks pass.', whyItMatters: 'Branches let people work in parallel while keeping unfinished changes away from the shared release line.' },
    ],
    xpRewards: { lesson: 50, challenge: 75, quiz: 100 },
    challengeTitle: 'Ship a reviewed feature with Git',
    challengeSteps: [
      { id: 'branch', prompt: 'You need to add a search feature while teammates depend on main. What is your first step?', objective: 'Branches isolate work', hint: 'Keep unfinished work separate from the line your teammates use.', correctChoiceId: 'branch', choices: [
        { id: 'branch', label: 'Create a feature branch from main', response: 'Correct. The branch gives your changes an isolated line of development.' },
        { id: 'edit-main', label: 'Edit main directly and ask teammates to wait', response: 'That exposes unfinished changes to everyone and can block parallel work.' },
        { id: 'copy-folder', label: 'Make an untracked copy of the project folder', response: 'A folder copy has no shared commit history or clear integration path.' },
      ], success: 'Feature branch created. Your work is isolated from the shared main branch.' },
      { id: 'commit', prompt: 'The feature is implemented and reviewed locally. How should you record this change?', objective: 'Commits record changes', hint: 'Choose a durable snapshot that communicates what changed.', correctChoiceId: 'commit', choices: [
        { id: 'commit', label: 'Commit the tested changes with a clear message', response: 'Correct. The commit records a reviewable snapshot and its intent.' },
        { id: 'overwrite', label: 'Replace the repository with the new files', response: 'That loses useful history and can overwrite teammates’ work.' },
        { id: 'wait', label: 'Leave the changes only in your working directory', response: 'Uncommitted changes are not a durable, shareable record.' },
      ], success: 'Commit recorded. The feature now has a durable point in the repository history.' },
      { id: 'merge', prompt: 'The commit passes review and tests. How does it reach the shared main branch?', objective: 'Merging integrates reviewed work', hint: 'The reviewed branch needs to be integrated into the shared line.', correctChoiceId: 'merge', choices: [
        { id: 'merge', label: 'Merge the feature branch into main', response: 'Correct. Merging integrates the reviewed branch while preserving its history.' },
        { id: 'delete', label: 'Delete the feature branch before sharing it', response: 'Deleting the branch does not integrate its changes into main.' },
        { id: 'recreate', label: 'Manually retype the feature on main', response: 'That risks mistakes and bypasses the reviewed history.' },
      ], success: 'Feature merged. The project history shows where the change came from.' },
    ],
    quiz: [
      { id: 'git-q1', prompt: 'What does a Git commit represent?', objective: 'Commits and recorded changes', answers: [{ id: 'snapshot', text: 'A recorded snapshot of selected project changes' }, { id: 'server', text: 'A server that automatically deploys the project' }, { id: 'folder', text: 'A separate untracked copy of the project' }], correctAnswerId: 'snapshot', explanation: 'A commit records a snapshot and message in the repository history.' },
      { id: 'git-q2', prompt: 'Why create a feature branch?', objective: 'Branches isolate work', answers: [{ id: 'isolate', text: 'To isolate work from the shared main branch' }, { id: 'backup', text: 'To replace the need for commits' }, { id: 'deploy', text: 'To deploy code without testing' }], correctAnswerId: 'isolate', explanation: 'Branches let work proceed separately before it is reviewed and integrated.' },
      { id: 'git-q3', prompt: 'What does merging do?', objective: 'Merging integrates reviewed work', answers: [{ id: 'integrate', text: 'Integrates changes from one branch into another' }, { id: 'erase', text: 'Erases the repository history' }, { id: 'snapshot', text: 'Creates a storage server' }], correctAnswerId: 'integrate', explanation: 'A merge combines branch changes while keeping their history available.' },
    ],
    requiredBuildings: ['git_base', 'gold_mine', 'gold_storage', 'elixir_collector', 'elixir_storage'],
    completionReward: { xp: 100, buildPower: 150, data: 100 },
    headquartersUpgrade: { buildPower: 300, gold: 200, elixir: 150, xp: 250 },
  },
  cicd: {
    id: 'cicd', headquartersLevel: 2, title: 'CI/CD and Jenkins', topic: 'Automated delivery',
    summary: 'Build a repeatable release pipeline and understand how automated checks improve delivery.',
    objectives: ['Explain continuous integration and delivery.', 'Understand pipeline stages and artifacts.', 'Explain how Jenkins automates repeatable jobs.'],
    lessonSections: [
      { id: 'ci', title: 'Integrate changes continuously', body: 'Continuous integration brings small code changes into a shared branch frequently. Each change can trigger automated build and test checks, so problems surface sooner.', objective: 'Continuous integration and automated tests', example: 'A push to a feature branch can start a run that checks out the commit, builds the app, and runs unit tests.', whyItMatters: 'Frequent checks catch integration problems while a change is still small and easier to diagnose.' },
      { id: 'pipeline', title: 'Stages and artifacts', body: 'A pipeline divides delivery into visible stages such as checkout, build, test, and delivery. A build artifact is the tested output passed to later stages.', objective: 'Pipeline stages and build artifacts', example: 'A pipeline can build one package, test it, then promote that same package to a later environment.', whyItMatters: 'Passing the verified artifact forward avoids accidentally shipping a different, untested rebuild.' },
      { id: 'jenkins', title: 'Automate with Jenkins', body: 'Jenkins runs jobs and pipelines in response to events or schedules. Continuous delivery keeps a release ready; continuous deployment automatically releases a change that passes its checks.', objective: 'Jenkins and delivery terminology', example: 'A Jenkins pipeline definition can describe checkout, build, test, and artifact steps so each run follows the same sequence.', whyItMatters: 'Repeatable automation makes release steps visible and reduces avoidable manual mistakes. This village models the workflow; it does not connect to a Jenkins server.' },
    ],
    xpRewards: { lesson: 50, challenge: 100, quiz: 100 },
    challengeTitle: 'Run a safe release pipeline',
    challengeSteps: [
      { id: 'checkout', prompt: 'A new commit arrives. Which stage should prepare the exact source revision for this run?', objective: 'Pipeline stages', hint: 'The run must begin from a known, versioned revision.', correctChoiceId: 'checkout', choices: [
        { id: 'checkout', label: 'Check out the commit from source control', response: 'Correct. Each pipeline run should use a known source revision.' },
        { id: 'deploy', label: 'Deploy before retrieving the source', response: 'A release cannot be built reliably before its source is available.' },
        { id: 'skip', label: 'Skip source control and use an old artifact', response: 'That would not validate the new change.' },
      ], success: 'Source checked out. The pipeline is tied to a specific revision.' },
      { id: 'build', prompt: 'The source is ready. What should happen before automated tests can run?', objective: 'Builds and artifacts', hint: 'Tests need the output created from the checked-out source.', correctChoiceId: 'build', choices: [
        { id: 'build', label: 'Build the application and produce an artifact', response: 'Correct. The build creates the output that tests and delivery can use.' },
        { id: 'announce', label: 'Announce success without running a build', response: 'A status message is not evidence that the application builds.' },
        { id: 'deploy', label: 'Deploy unbuilt source directly to production', response: 'Build and verification should happen before a release.' },
      ], success: 'Build artifact created. The same output can now move through later stages.' },
      { id: 'test', prompt: 'The artifact is ready. The test stage reports a failure. What should the pipeline do?', objective: 'Automated tests gate delivery', hint: 'A required check is a safety gate, not just a status message.', correctChoiceId: 'stop', choices: [
        { id: 'stop', label: 'Stop delivery and show the failing check', response: 'Correct. A failed quality gate should prevent an unsafe release.' },
        { id: 'ignore', label: 'Ignore the failure and deploy anyway', response: 'Ignoring a failed test hides risk instead of reducing it.' },
        { id: 'delete', label: 'Delete the test results', response: 'The results are useful evidence for diagnosing the change.' },
      ], success: 'Release held at the failed test. Fix the change, then run the pipeline again.' },
      { id: 'deliver', prompt: 'After the tests pass, what should move to the delivery stage?', objective: 'Continuous delivery and artifacts', hint: 'Promote the same output that passed the checks.', correctChoiceId: 'artifact', choices: [
        { id: 'artifact', label: 'The verified build artifact', response: 'Correct. Promoting the tested artifact keeps the delivered output consistent.' },
        { id: 'source-copy', label: 'A separately rebuilt, unverified copy', response: 'A different build may not be the artifact that passed the checks.' },
        { id: 'logs', label: 'Only the pipeline logs', response: 'Logs explain the run, but the artifact is the application output.' },
      ], success: 'The verified artifact is delivered. This run has a traceable source-to-release path.' },
    ],
    quiz: [
      { id: 'cicd-q1', prompt: 'What is the main purpose of continuous integration?', objective: 'Continuous integration', answers: [{ id: 'integrate', text: 'Integrate changes frequently and check them automatically' }, { id: 'manual', text: 'Wait until the end of a project to combine all changes' }, { id: 'deploy-only', text: 'Deploy without building or testing' }], correctAnswerId: 'integrate', explanation: 'Frequent integration and automated feedback make integration problems easier to find.' },
      { id: 'cicd-q2', prompt: 'What is a build artifact?', objective: 'Pipeline stages and artifacts', answers: [{ id: 'output', text: 'The output produced by a build and passed to later stages' }, { id: 'schedule', text: 'A calendar entry for a release' }, { id: 'branch', text: 'A replacement for source control' }], correctAnswerId: 'output', explanation: 'The artifact is the built output that can be tested and promoted.' },
      { id: 'cicd-q3', prompt: 'What is the safest response when a required pipeline test fails?', objective: 'Automated tests gate delivery', answers: [{ id: 'stop', text: 'Hold delivery, inspect the failure, and fix the change' }, { id: 'deploy', text: 'Deploy anyway and hide the test result' }, { id: 'rebuild', text: 'Create a different untested artifact and deploy it' }], correctAnswerId: 'stop', explanation: 'A failed required check should block delivery until the issue is understood.' },
    ],
    requiredBuildings: ['pipeline_workshop'],
    completionReward: { xp: 200, buildPower: 200 },
    headquartersUpgrade: { buildPower: 350, gold: 500, elixir: 400, xp: 700 },
  },
  docker: {
    id: 'docker', headquartersLevel: 3, title: 'Docker and Containers', topic: 'Containerized applications',
    summary: 'Package an application into an image, run it as a container, and understand why environments stay consistent.',
    objectives: ['Distinguish images from running containers.', 'Understand how a Dockerfile describes a build.', 'Explain why registries and consistent environments matter.'],
    lessonSections: [
      { id: 'image-container', title: 'Image versus container', body: 'An image is a built, versioned template containing an application and its dependencies. A container is a running instance created from an image; several containers can run from the same image.', objective: 'Images and running containers', example: 'A web app image contains the app and runtime; starting that image creates a container process that serves requests.', whyItMatters: 'Separating the packaged template from its running instance makes it easier to run the same application bits in different environments.' },
      { id: 'dockerfile', title: 'Describe the build', body: 'A Dockerfile records instructions for creating an image, such as selecting a base image, copying application files, and defining the startup command. Rebuilding from instructions is more repeatable than configuring a server by hand.', objective: 'Dockerfiles and image building', example: 'A Dockerfile might select a Node base image, copy the application files, install dependencies, and define the startup command.', whyItMatters: 'A checked-in recipe lets teammates rebuild an image instead of relying on undocumented server setup.' },
      { id: 'registry', title: 'Ship a known image', body: 'A registry stores versioned images so environments can retrieve the same build. Pinning and promoting an image helps development, test, and production run consistent application bits.', objective: 'Registries and consistent environments', example: 'A team can tag an image `shop:1.4.2`, test that version, then deploy that same tag to production.', whyItMatters: 'A registry gives environments a shared source for versioned packages. This village teaches the workflow; it does not run Docker or a registry.' },
    ],
    xpRewards: { lesson: 50, challenge: 100, quiz: 100 },
    challengeTitle: 'Package and run a release',
    challengeSteps: [
      { id: 'dockerfile', prompt: 'You need a repeatable image build. What should define the build instructions?', objective: 'Dockerfiles describe image builds', hint: 'Look for a versioned recipe that can be reviewed and rebuilt.', correctChoiceId: 'dockerfile', choices: [
        { id: 'dockerfile', label: 'Create a Dockerfile with the base image and build steps', response: 'Correct. The Dockerfile makes the image recipe reviewable and repeatable.' },
        { id: 'manual', label: 'Install dependencies by hand on each server', response: 'Manual setup can drift between environments and is difficult to reproduce.' },
        { id: 'container', label: 'Save a running container as undocumented state', response: 'An undocumented running container does not provide a repeatable build recipe.' },
      ], success: 'Build recipe recorded. The image can now be recreated from source instructions.' },
      { id: 'image', prompt: 'The build finishes successfully. What did the build produce?', objective: 'An image is a reusable template', hint: 'The reusable package is the template from which running instances start.', correctChoiceId: 'image', choices: [
        { id: 'image', label: 'A versioned image that can start containers', response: 'Correct. The image is the reusable template for runtime instances.' },
        { id: 'running', label: 'A running container on every server', response: 'An image is not itself a running process.' },
        { id: 'registry', label: 'A registry containing no stored image', response: 'The registry stores images; it is not the build output by itself.' },
      ], success: 'Versioned image created. It can be used to start isolated containers.' },
      { id: 'run', prompt: 'How do you launch the application from the built image?', objective: 'Containers are running image instances', hint: 'Choose the action that starts an isolated instance of the template.', correctChoiceId: 'run', choices: [
        { id: 'run', label: 'Run a container from the image', response: 'Correct. A container is a running instance of the image.' },
        { id: 'rebuild', label: 'Edit the image files while it is running', response: 'Images are built artifacts; change the recipe and build a new version.' },
        { id: 'copy', label: 'Copy dependencies manually to the host', response: 'Manual copying bypasses the repeatable image and container workflow.' },
      ], success: 'Container started from the image. The runtime uses the packaged application environment.' },
    ],
    quiz: [
      { id: 'docker-q1', prompt: 'What is the difference between an image and a container?', objective: 'Images and running containers', answers: [{ id: 'template', text: 'An image is a template; a container is a running instance' }, { id: 'same', text: 'They are identical terms for a registry' }, { id: 'host', text: 'An image is a host and a container is a Dockerfile' }], correctAnswerId: 'template', explanation: 'Images are built templates. Containers are instances started from those templates.' },
      { id: 'docker-q2', prompt: 'What is the role of a Dockerfile?', objective: 'Dockerfiles and image building', answers: [{ id: 'recipe', text: 'Describe repeatable instructions for building an image' }, { id: 'registry', text: 'Store running containers permanently' }, { id: 'monitor', text: 'Replace application tests' }], correctAnswerId: 'recipe', explanation: 'A Dockerfile records the steps used to build an image.' },
      { id: 'docker-q3', prompt: 'Why use a container registry?', objective: 'Registries and consistent environments', answers: [{ id: 'share', text: 'Store and distribute versioned images across environments' }, { id: 'edit', text: 'Edit a running process without a rebuild' }, { id: 'branch', text: 'Replace source control branches' }], correctAnswerId: 'share', explanation: 'Registries make versioned images available to the systems that run them.' },
    ],
    requiredBuildings: ['docker_yard'],
    completionReward: { xp: 250, buildPower: 200 },
  },
};

export const ECONOMY_BUILDINGS: BuildingId[] = ['gold_mine', 'gold_storage', 'elixir_collector', 'elixir_storage'];
export const INITIAL_GOLD = 400;
export const INITIAL_ELIXIR = 300;
export const BASE_STORAGE_CAPACITY = 500;
export const MAX_OFFLINE_PRODUCTION_MS = 4 * 60 * 60 * 1000;
export const PRODUCTION_SAVE_INTERVAL_MS = 30_000;
