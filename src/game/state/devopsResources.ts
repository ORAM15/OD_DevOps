import { DEVOPS_RESOURCE_CAPACITY } from '../content/definitions';

export interface DevOpsResourceBuilding {
  type: string;
  level: number;
  status: 'active' | 'constructing' | 'queued';
  underConstructionUntil: number | null;
  pendingUpgradeLevel?: number | null;
}

function onlineLevel(buildings: DevOpsResourceBuilding[], type: string, now: number) {
  return buildings.reduce((total, building) => {
    const constructionFinished = building.status === 'constructing'
      && building.underConstructionUntil !== null
      && building.underConstructionUntil <= now;
    if (building.type !== type || (building.status !== 'active' && !constructionFinished)) return total;
    const level = constructionFinished && building.pendingUpgradeLevel ? building.pendingUpgradeLevel : building.level;
    return total + Math.max(1, level);
  }, 0);
}

export function devopsResourceCapacities(buildings: DevOpsResourceBuilding[], now = Date.now()) {
  return {
    data: onlineLevel(buildings, 'git_base', now) * DEVOPS_RESOURCE_CAPACITY.dataPerGitBaseLevel,
    containers: onlineLevel(buildings, 'docker_yard', now) * DEVOPS_RESOURCE_CAPACITY.containersPerDockerYardLevel,
  };
}
