/**
 * Demo opponents for the Rivals search.
 *
 * These are fixed, clearly-labelled demo profiles — not real online players.
 * Each has a unique player ID (CDT-####) that can be searched, a village
 * layout on the same 17x17 grid as the player's village, and loot that the
 * battle engine (Slice 3) will let the player win.
 */

export type DemoOpponentBuildingType =
  | 'townhall'
  | 'gold_storage'
  | 'elixir_storage'
  | 'gold_mine'
  | 'elixir_collector'
  | 'barracks'
  | 'firewall_tower'
  | 'watchtower';

export interface DemoOpponentBuilding {
  type: DemoOpponentBuildingType;
  gridX: number;
  gridY: number;
  level: number;
  hp: number;
  isDefense: boolean;
  dps: number;
  range: number; // tiles
  lootGold: number;
  lootElixir: number;
}

export interface DemoPlayer {
  id: string;
  name: string;
  level: number;
  trophies: number;
  townhallLevel: number;
  buildings: DemoOpponentBuilding[];
}

const OPPONENT_BUILDING_STATS: Record<DemoOpponentBuildingType, {
  hp: number; isDefense: boolean; dps: number; range: number; lootGold: number; lootElixir: number;
}> = {
  townhall: { hp: 600, isDefense: false, dps: 0, range: 0, lootGold: 200, lootElixir: 200 },
  gold_storage: { hp: 320, isDefense: false, dps: 0, range: 0, lootGold: 400, lootElixir: 0 },
  elixir_storage: { hp: 320, isDefense: false, dps: 0, range: 0, lootGold: 0, lootElixir: 400 },
  gold_mine: { hp: 220, isDefense: false, dps: 0, range: 0, lootGold: 120, lootElixir: 0 },
  elixir_collector: { hp: 220, isDefense: false, dps: 0, range: 0, lootGold: 0, lootElixir: 120 },
  barracks: { hp: 280, isDefense: false, dps: 0, range: 0, lootGold: 0, lootElixir: 0 },
  firewall_tower: { hp: 380, isDefense: true, dps: 14, range: 4, lootGold: 0, lootElixir: 0 },
  watchtower: { hp: 300, isDefense: true, dps: 9, range: 5, lootGold: 0, lootElixir: 0 },
};

function building(
  type: DemoOpponentBuildingType,
  gridX: number,
  gridY: number,
  level: number,
): DemoOpponentBuilding {
  const stats = OPPONENT_BUILDING_STATS[type];
  const scale = 1 + 0.3 * (level - 1);
  return {
    type,
    gridX,
    gridY,
    level,
    hp: Math.round(stats.hp * scale),
    isDefense: stats.isDefense,
    dps: Math.round(stats.dps * scale),
    range: stats.range,
    lootGold: stats.lootGold,
    lootElixir: stats.lootElixir,
  };
}

export const DEMO_PLAYERS: DemoPlayer[] = [
  {
    id: 'CDT-1001', name: 'Pipeline Priya', level: 4, trophies: 120, townhallLevel: 1,
    buildings: [
      building('townhall', 8, 8, 1),
      building('gold_storage', 6, 6, 1),
      building('elixir_storage', 10, 10, 1),
      building('gold_mine', 5, 10, 1),
      building('elixir_collector', 11, 6, 1),
      building('barracks', 8, 11, 1),
    ],
  },
  {
    id: 'CDT-1002', name: 'Docker Dan', level: 5, trophies: 180, townhallLevel: 1,
    buildings: [
      building('townhall', 8, 8, 1),
      building('gold_storage', 7, 5, 1),
      building('gold_storage', 9, 11, 1),
      building('elixir_storage', 5, 8, 1),
      building('gold_mine', 11, 8, 1),
      building('elixir_collector', 8, 5, 1),
      building('barracks', 11, 11, 1),
    ],
  },
  {
    id: 'CDT-1003', name: 'Kube Karan', level: 9, trophies: 420, townhallLevel: 2,
    buildings: [
      building('townhall', 8, 8, 2),
      building('gold_storage', 6, 6, 2),
      building('elixir_storage', 10, 10, 2),
      building('gold_mine', 5, 10, 1),
      building('elixir_collector', 11, 6, 1),
      building('barracks', 8, 11, 2),
      building('firewall_tower', 5, 8, 1),
    ],
  },
  {
    id: 'CDT-1004', name: 'Jenkins Jiya', level: 11, trophies: 560, townhallLevel: 2,
    buildings: [
      building('townhall', 8, 8, 2),
      building('gold_storage', 6, 6, 2),
      building('gold_storage', 10, 6, 2),
      building('elixir_storage', 6, 10, 2),
      building('elixir_storage', 10, 10, 2),
      building('gold_mine', 5, 8, 2),
      building('elixir_collector', 11, 8, 2),
      building('barracks', 8, 11, 2),
      building('firewall_tower', 5, 5, 1),
      building('watchtower', 11, 11, 1),
    ],
  },
  {
    id: 'CDT-1005', name: 'Sentry Sara', level: 15, trophies: 890, townhallLevel: 3,
    buildings: [
      building('townhall', 8, 8, 3),
      building('gold_storage', 6, 6, 2),
      building('gold_storage', 10, 6, 2),
      building('elixir_storage', 6, 10, 2),
      building('elixir_storage', 10, 10, 2),
      building('gold_mine', 5, 8, 2),
      building('elixir_collector', 11, 8, 2),
      building('barracks', 8, 11, 3),
      building('firewall_tower', 5, 5, 2),
      building('firewall_tower', 11, 5, 2),
      building('watchtower', 5, 11, 1),
    ],
  },
  {
    id: 'CDT-1006', name: 'Root Ravi', level: 18, trophies: 1150, townhallLevel: 3,
    buildings: [
      building('townhall', 8, 8, 3),
      building('gold_storage', 6, 6, 3),
      building('gold_storage', 10, 6, 3),
      building('elixir_storage', 6, 10, 3),
      building('elixir_storage', 10, 10, 3),
      building('gold_mine', 5, 8, 2),
      building('gold_mine', 11, 8, 2),
      building('elixir_collector', 8, 5, 2),
      building('elixir_collector', 8, 11, 2),
      building('barracks', 5, 11, 3),
      building('firewall_tower', 5, 5, 2),
      building('firewall_tower', 11, 5, 2),
      building('watchtower', 5, 13, 2),
      building('watchtower', 11, 11, 2),
    ],
  },
];

export function opponentLoot(player: DemoPlayer): { gold: number; elixir: number } {
  return player.buildings.reduce(
    (total, item) => ({ gold: total.gold + item.lootGold, elixir: total.elixir + item.lootElixir }),
    { gold: 0, elixir: 0 },
  );
}

export function opponentDefenses(player: DemoPlayer): number {
  return player.buildings.filter((item) => item.isDefense).length;
}

export function searchDemoPlayers(query: string): DemoPlayer[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return DEMO_PLAYERS;
  return DEMO_PLAYERS.filter(
    (player) => player.id.toLowerCase().includes(needle) || player.name.toLowerCase().includes(needle),
  );
}

export function recommendedOpponents(townhallLevel: number, trophies: number): DemoPlayer[] {
  return [...DEMO_PLAYERS].sort((a, b) => {
    const thDiff = Math.abs(a.townhallLevel - townhallLevel) - Math.abs(b.townhallLevel - townhallLevel);
    if (thDiff !== 0) return thDiff;
    return Math.abs(a.trophies - trophies) - Math.abs(b.trophies - trophies);
  });
}
