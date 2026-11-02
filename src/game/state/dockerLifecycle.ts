import type { ContainerImageId } from '../content/definitions';

export const CONTAINER_IMAGE_BUILD_MS = 8_000;
export const CONTAINER_IMAGE_BUILD_STAGES = [
  { id: 'base', name: 'Select base image', log: 'Selected the configured training base image.' },
  { id: 'layers', name: 'Assemble image layers', log: 'Assembled the application layers in the game simulation.' },
  { id: 'config', name: 'Apply service configuration', log: 'Attached the declared port and environment settings.' },
  { id: 'tag', name: 'Tag training image', log: 'Saved the configured training image in the local game registry.' },
] as const;

export interface ActiveContainerImageBuild {
  imageId: ContainerImageId;
  startedAt: number;
}

export function snapshotContainerImageBuild(activeBuild: ActiveContainerImageBuild, now: number) {
  const elapsedMs = Math.max(0, now - activeBuild.startedAt);
  const completedCount = Math.min(CONTAINER_IMAGE_BUILD_STAGES.length, Math.floor(elapsedMs / (CONTAINER_IMAGE_BUILD_MS / CONTAINER_IMAGE_BUILD_STAGES.length)));
  const ready = completedCount === CONTAINER_IMAGE_BUILD_STAGES.length;
  const activeIndex = ready ? -1 : completedCount;
  return {
    simulation: true as const,
    imageId: activeBuild.imageId,
    elapsedMs,
    ready,
    activeStage: ready ? null : CONTAINER_IMAGE_BUILD_STAGES[activeIndex].id,
    stages: CONTAINER_IMAGE_BUILD_STAGES.map((stage, index) => ({
      ...stage,
      status: index < completedCount ? 'complete' as const : index === activeIndex ? 'running' as const : 'pending' as const,
      terminal: index < completedCount ? `SIMULATION: ${stage.log}` : index === activeIndex ? `SIMULATION: ${stage.name} in progress.` : null,
    })),
  };
}
