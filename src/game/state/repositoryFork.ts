import type { RepositoryId } from '../content/definitions';

export const REPOSITORY_FORK_DURATION_MS = 9_000;
export const REPOSITORY_FORK_STAGES = [
  { id: 'clone', name: 'Clone repository', log: 'Copied the educational source into a separate game workspace.' },
  { id: 'branch', name: 'Create working branch', log: 'Created a branch so changes stay separate from the upstream example.' },
  { id: 'metadata', name: 'Copy fork metadata', log: 'Recorded the fork relationship and source revision in the simulation.' },
  { id: 'upstream', name: 'Link upstream', log: 'Configured the source repository as the upstream reference.' },
  { id: 'sync', name: 'Synchronize initial branch', log: 'Synchronized the starting branch and completed the simulated fork.' },
] as const;

export interface ActiveRepositoryFork {
  repositoryId: RepositoryId;
  startedAt: number;
}

export function snapshotRepositoryFork(activeFork: ActiveRepositoryFork, now: number) {
  const elapsedMs = Math.max(0, now - activeFork.startedAt);
  const completedCount = Math.min(REPOSITORY_FORK_STAGES.length, Math.floor(elapsedMs / (REPOSITORY_FORK_DURATION_MS / REPOSITORY_FORK_STAGES.length)));
  const ready = completedCount === REPOSITORY_FORK_STAGES.length;
  const activeIndex = ready ? -1 : completedCount;
  return {
    simulation: true as const,
    repositoryId: activeFork.repositoryId,
    elapsedMs,
    ready,
    activeStage: ready ? null : REPOSITORY_FORK_STAGES[activeIndex].id,
    stages: REPOSITORY_FORK_STAGES.map((stage, index) => ({
      ...stage,
      status: index < completedCount ? 'complete' as const : index === activeIndex ? 'running' as const : 'pending' as const,
      terminal: index < completedCount ? `SIMULATION: ${stage.log}` : index === activeIndex ? `SIMULATION: ${stage.name} in progress.` : null,
    })),
  };
}
