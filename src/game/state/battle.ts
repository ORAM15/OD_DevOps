/**
 * Headless battle engine — pure, deterministic, no rendering.
 *
 * A battle is a tick simulation: troops move in straight lines toward their
 * chosen target, attack in range with continuous DPS, and defenses shoot
 * back the same way. Buildings fall, loot accrues, stars are earned, and the
 * battle ends on total destruction, total wipeout, or the timer running out.
 * The BattleCanvas renders this state; the engine never touches the DOM.
 */

import { TROOP_CATALOG, type TroopId } from '../content/definitions';
import type { DemoPlayer } from '../content/demoPlayers';

export const BATTLE_DURATION_S = 180;
export const BATTLE_GRID_SIZE = 17;

export interface BattleTroop {
  id: number;
  troopId: TroopId;
  x: number;
  y: number;
  hp: number;
  targetId: number | null;
}

export interface BattleBuilding {
  id: number;
  type: string;
  x: number;
  y: number;
  level: number;
  hp: number;
  maxHp: number;
  isDefense: boolean;
  dps: number;
  range: number;
  lootGold: number;
  lootElixir: number;
  destroyed: boolean;
}

export interface BattleState {
  opponent: DemoPlayer;
  army: Partial<Record<TroopId, number>>;
  deployed: Partial<Record<TroopId, number>>;
  troops: BattleTroop[];
  buildings: BattleBuilding[];
  timeLeft: number;
  lootGold: number;
  lootElixir: number;
  status: 'deploying' | 'fighting' | 'won' | 'lost';
  nextTroopId: number;
}

export function createBattle(opponent: DemoPlayer, army: Partial<Record<TroopId, number>>): BattleState {
  return {
    opponent,
    army: { ...army },
    deployed: {},
    troops: [],
    buildings: opponent.buildings.map((item, index) => ({
      id: index,
      type: item.type,
      x: item.gridX,
      y: item.gridY,
      level: item.level,
      hp: item.hp,
      maxHp: item.hp,
      isDefense: item.isDefense,
      dps: item.dps,
      range: item.range,
      lootGold: item.lootGold,
      lootElixir: item.lootElixir,
      destroyed: false,
    })),
    timeLeft: BATTLE_DURATION_S,
    lootGold: 0,
    lootElixir: 0,
    status: 'deploying',
    nextTroopId: 1,
  };
}

export function troopsLeftToDeploy(state: BattleState, troopId: TroopId): number {
  return (state.army[troopId] ?? 0) - (state.deployed[troopId] ?? 0);
}

export function totalTroopsLeft(state: BattleState): number {
  return (Object.keys(state.army) as TroopId[]).reduce((total, id) => total + troopsLeftToDeploy(state, id), 0);
}

export function deployTroop(state: BattleState, troopId: TroopId, x: number, y: number): BattleState | string {
  if (state.status === 'won' || state.status === 'lost') return 'This battle is already over.';
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x >= BATTLE_GRID_SIZE || y < 0 || y >= BATTLE_GRID_SIZE) {
    return 'Deploy inside the battlefield.';
  }
  if (troopsLeftToDeploy(state, troopId) < 1) return `No ${TROOP_CATALOG[troopId].name} left to deploy.`;
  const troop = TROOP_CATALOG[troopId];
  const deployed = { ...state.deployed, [troopId]: (state.deployed[troopId] ?? 0) + 1 };
  const next: BattleState = {
    ...state,
    deployed,
    troops: [
      ...state.troops,
      { id: state.nextTroopId, troopId, x, y, hp: troop.hp, targetId: null },
    ],
    nextTroopId: state.nextTroopId + 1,
    status: state.status === 'deploying' ? 'fighting' : state.status,
  };
  return next;
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function pickTarget(troop: BattleTroop, buildings: BattleBuilding[]): BattleBuilding | null {
  const alive = buildings.filter((item) => !item.destroyed);
  if (alive.length === 0) return null;
  const preference = TROOP_CATALOG[troop.troopId].preferredTarget;
  const preferred = alive.filter((item) => {
    if (preference === 'resources') return item.lootGold > 0 || item.lootElixir > 0;
    if (preference === 'defenses') return item.isDefense;
    if (preference === 'townhall') return item.type === 'townhall';
    return true;
  });
  const candidates = preferred.length > 0 ? preferred : alive;
  let best: BattleBuilding | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of candidates) {
    const d = distance(troop.x, troop.y, item.x, item.y);
    if (d < bestDistance || (d === bestDistance && best !== null && item.id < best.id)) {
      best = item;
      bestDistance = d;
    }
  }
  return best;
}

export function battleStars(state: BattleState): number {
  const total = state.buildings.length;
  const destroyed = state.buildings.filter((item) => item.destroyed).length;
  if (total === 0 || destroyed === 0) return 0;
  if (destroyed === total) return 3;
  const townhallDown = state.buildings.some((item) => item.type === 'townhall' && item.destroyed);
  if (townhallDown) return 2;
  if (destroyed / total >= 0.5) return 1;
  return 0;
}

export function endBattle(state: BattleState): BattleState {
  if (state.status === 'won' || state.status === 'lost') return state;
  return { ...state, status: battleStars(state) >= 1 ? 'won' : 'lost' };
}

export function battleTick(state: BattleState, dt: number): BattleState {
  if (state.status !== 'fighting' || dt <= 0) return state;
  const timeLeft = Math.max(0, state.timeLeft - dt);
  // Copy the mutable parts; the rest is shared (opponent, army, deployed).
  const buildings = state.buildings.map((item) => ({ ...item }));
  let troops = state.troops.map((item) => ({ ...item }));
  let lootGold = state.lootGold;
  let lootElixir = state.lootElixir;

  // Troops: retarget, move, attack.
  for (const troop of troops) {
    const definition = TROOP_CATALOG[troop.troopId];
    let target = troop.targetId !== null ? buildings[troop.targetId] ?? null : null;
    if (!target || target.destroyed) {
      target = pickTarget(troop, buildings);
      troop.targetId = target ? target.id : null;
    }
    if (!target) continue;
    const dist = distance(troop.x, troop.y, target.x, target.y);
    const reach = definition.range + 0.6;
    if (dist > reach) {
      const step = Math.min(definition.speed * dt, dist - reach);
      troop.x += ((target.x - troop.x) / dist) * step;
      troop.y += ((target.y - troop.y) / dist) * step;
    } else {
      target.hp -= definition.dps * dt;
      if (target.hp <= 0) {
        target.hp = 0;
        target.destroyed = true;
        lootGold += target.lootGold;
        lootElixir += target.lootElixir;
        troop.targetId = null;
      }
    }
  }

  // Defenses: each shoots the nearest troop in range.
  for (const building of buildings) {
    if (!building.isDefense || building.destroyed || building.dps <= 0) continue;
    let nearest: BattleTroop | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const troop of troops) {
      const d = distance(troop.x, troop.y, building.x, building.y);
      if (d <= building.range + 0.6 && d < nearestDistance) {
        nearest = troop;
        nearestDistance = d;
      }
    }
    if (nearest) nearest.hp -= building.dps * dt;
  }
  troops = troops.filter((troop) => troop.hp > 0);

  const next: BattleState = {
    ...state,
    troops,
    buildings,
    timeLeft,
    lootGold,
    lootElixir,
  };
  const allDestroyed = buildings.every((item) => item.destroyed);
  if (allDestroyed) return { ...next, status: 'won' };
  if (troops.length === 0 && totalTroopsLeft(next) === 0) {
    return { ...next, status: battleStars(next) >= 1 ? 'won' : 'lost' };
  }
  if (timeLeft <= 0) return { ...next, status: battleStars(next) >= 1 ? 'won' : 'lost' };
  return next;
}
