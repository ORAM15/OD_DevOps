import { GRID_SIZE, WORLD_TILE_SIZE } from '@/src/game/state/slice';

const GRID_OFFSET = (GRID_SIZE - 1) / 2;

export function gridToWorld(gridX: number, gridY: number): [number, number, number] {
  return [(gridX - GRID_OFFSET) * WORLD_TILE_SIZE, 0, (gridY - GRID_OFFSET) * WORLD_TILE_SIZE];
}
