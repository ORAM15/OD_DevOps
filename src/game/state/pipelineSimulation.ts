export const PIPELINE_STAGES = [
  { id: 'trigger', name: 'Repository trigger', completedLog: 'A repository change triggered this simulated run.' },
  { id: 'checkout', name: 'Source checkout', completedLog: 'The run selected a source revision for the exercise.' },
  { id: 'dependencies', name: 'Dependency installation', completedLog: 'The dependency stage completed in the simulation.' },
  { id: 'validation', name: 'Validation and quality checks', completedLog: 'Configured validation checks passed in the simulation.' },
  { id: 'tests', name: 'Unit tests', completedLog: 'The test stage completed in the simulation.' },
  { id: 'build', name: 'Build', completedLog: 'The application build completed in the simulation.' },
  { id: 'artifact', name: 'Artifact creation', completedLog: 'A simulated build artifact is ready for the next stage.' },
  { id: 'containerize', name: 'Containerization', completedLog: 'A simulated container image was assembled.' },
  { id: 'deploy', name: 'Deployment simulation', completedLog: 'The release was deployed to a game-owned simulated environment.' },
  { id: 'health', name: 'Health verification', completedLog: 'The simulated environment passed its configured health check.' },
] as const;

export type PipelineStageId = (typeof PIPELINE_STAGES)[number]['id'];
export type PipelineStageStatus = 'pending' | 'running' | 'succeeded' | 'failed';
export type PipelineRunStatus = 'running' | 'succeeded' | 'failed';
export const PIPELINE_STAGE_DURATION_MS = 750;

export interface PipelineRunRecord {
  runId: string;
  startedAt: number;
  failureAt: PipelineStageId | null;
}

export interface PipelineRunSnapshot {
  simulation: true;
  runId: string;
  status: PipelineRunStatus;
  activeStage: PipelineStageId | null;
  startedAt: number;
  completedAt: number | null;
  stages: Array<{ id: PipelineStageId; name: string; status: PipelineStageStatus; log: string | null }>;
  logs: string[];
}

export function isPipelineStageId(value: unknown): value is PipelineStageId {
  return typeof value === 'string' && PIPELINE_STAGES.some((stage) => stage.id === value);
}

export function snapshotPipelineRun(run: PipelineRunRecord, now: number): PipelineRunSnapshot {
  const elapsed = Math.max(0, now - run.startedAt);
  const completedCount = Math.min(PIPELINE_STAGES.length, Math.floor(elapsed / PIPELINE_STAGE_DURATION_MS));
  const failedIndex = run.failureAt === null ? -1 : PIPELINE_STAGES.findIndex((stage) => stage.id === run.failureAt);
  const failed = failedIndex >= 0 && completedCount > failedIndex;
  const succeeded = failedIndex < 0 && completedCount >= PIPELINE_STAGES.length;
  const status: PipelineRunStatus = failed ? 'failed' : succeeded ? 'succeeded' : 'running';
  const activeIndex = status === 'running' ? completedCount : -1;
  const stages = PIPELINE_STAGES.map((stage, index) => {
    let stageStatus: PipelineStageStatus = 'pending';
    if (failed && index < failedIndex) stageStatus = 'succeeded';
    else if (failed && index === failedIndex) stageStatus = 'failed';
    else if (succeeded || index < completedCount) stageStatus = 'succeeded';
    else if (index === activeIndex) stageStatus = 'running';
    const log = stageStatus === 'succeeded'
      ? `SIMULATION: ${stage.completedLog}`
      : stageStatus === 'failed'
        ? `SIMULATION: ${stage.name} reported the configured training failure. Review the stage and retry after correcting it.`
        : stageStatus === 'running'
          ? `SIMULATION: ${stage.name} is in progress.`
          : null;
    return { id: stage.id, name: stage.name, status: stageStatus, log };
  });
  const logs = stages.flatMap((stage) => stage.log ? [stage.log] : []);
  const completedAt = status === 'running'
    ? null
    : run.startedAt + (failed ? (failedIndex + 1) * PIPELINE_STAGE_DURATION_MS : PIPELINE_STAGES.length * PIPELINE_STAGE_DURATION_MS);

  return {
    simulation: true,
    runId: run.runId,
    status,
    activeStage: activeIndex >= 0 ? PIPELINE_STAGES[activeIndex]?.id ?? null : null,
    startedAt: run.startedAt,
    completedAt,
    stages,
    logs,
  };
}
