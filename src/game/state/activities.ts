import {
  BASE_STORAGE_CAPACITY,
  BUILDING_CATALOG,
  EXPEDITION_RULES,
  MAX_OFFLINE_PRODUCTION_MS,
  SCOUT,
  type BuildingDefinition,
} from '../content/definitions';

export interface ActivityBuilding {
  type: string;
  level: number;
  status: 'active' | 'constructing' | 'queued';
  underConstructionUntil: number | null;
  pendingUpgradeLevel?: number | null;
}

export interface ExpeditionReadiness {
  guildOnline: boolean;
  scouts: number;
  trainingUntil: number | null;
  lastExpeditionAt: number;
  attemptsToday: number;
  attemptDay: string;
}

export interface ExpeditionState extends ExpeditionReadiness {
  xp: number;
  buildPower: number;
  gold: number;
  goldCap: number;
  expeditionCompletions: number;
}

export interface ExpeditionSummary {
  outcome: 'victory' | 'defeat';
  deployed: number;
  survivors: number;
  strength: number;
  threat: number;
  completedAt: number;
  reward: { xp: number; buildPower: number; gold: number };
}

export type ExpeditionGate =
  | { ready: true; today: string; attemptsToday: number }
  | { ready: false; reason: 'guild' | 'training' | 'army' | 'daily-limit' | 'cooldown' | 'deployment'; message: string; today: string; attemptsToday: number };

export function utcDayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function evaluateExpedition(
  state: ExpeditionReadiness,
  deployed: number,
  now: number,
): ExpeditionGate {
  const today = utcDayKey(now);
  const attemptsToday = state.attemptDay === today ? Math.max(0, state.attemptsToday) : 0;
  const blocked = (reason: Extract<ExpeditionGate, { ready: false }>['reason'], message: string): ExpeditionGate => ({ ready: false, reason, message, today, attemptsToday });
  if (!state.guildOnline) return blocked('guild', 'Build and finish the Automation Guild to train Scouts.');
  if (state.trainingUntil !== null && state.trainingUntil > now) return blocked('training', 'Scout training is still in progress.');
  if (state.scouts < 1) return blocked('army', 'Train at least one Scout before deploying an expedition.');
  if (!Number.isInteger(deployed) || deployed < 1 || deployed > Math.min(state.scouts, SCOUT.capacity)) {
    return blocked('deployment', `Choose between 1 and ${Math.min(state.scouts, SCOUT.capacity)} trained Scouts.`);
  }
  if (attemptsToday >= EXPEDITION_RULES.attemptsPerUtcDay) return blocked('daily-limit', 'The village has used today’s expedition allotment. A new allotment begins at 00:00 UTC.');
  if (now < state.lastExpeditionAt + EXPEDITION_RULES.cooldownMs) return blocked('cooldown', `Wait ${Math.ceil((state.lastExpeditionAt + EXPEDITION_RULES.cooldownMs - now) / 1000)} seconds before the next expedition.`);
  return { ready: true, today, attemptsToday };
}

export function resolveExpedition(deployed: number) {
  const strength = Math.max(0, deployed) * SCOUT.strength;
  const won = strength >= EXPEDITION_RULES.threat;
  const losses = won ? Math.max(1, Math.ceil(deployed / 2)) : deployed;
  return { won, strength, threat: EXPEDITION_RULES.threat, losses };
}

export function settleExpedition(state: ExpeditionState, deployed: number, now: number) {
  const gate = evaluateExpedition(state, deployed, now);
  if (gate.ready === false) return { ready: false as const, gate };
  const battle = resolveExpedition(deployed);
  const reward = battle.won
    ? {
        xp: EXPEDITION_RULES.reward.xp,
        buildPower: EXPEDITION_RULES.reward.buildPower,
        gold: Math.min(EXPEDITION_RULES.reward.gold, Math.max(0, state.goldCap - state.gold)),
      }
    : { xp: 0, buildPower: 0, gold: 0 };
  const summary: ExpeditionSummary = {
    outcome: battle.won ? 'victory' : 'defeat',
    deployed,
    survivors: deployed - battle.losses,
    strength: battle.strength,
    threat: battle.threat,
    completedAt: now,
    reward,
  };
  return {
    ready: true as const,
    today: gate.today,
    attemptsToday: gate.attemptsToday + 1,
    scouts: Math.max(0, state.scouts - battle.losses),
    lastExpeditionAt: now,
    expeditionCompletions: state.expeditionCompletions + (battle.won ? 1 : 0),
    lastExpeditionResult: summary,
    xp: state.xp + reward.xp,
    buildPower: state.buildPower + reward.buildPower,
    gold: state.gold + reward.gold,
  };
}

export function calculateProduction(
  buildings: ActivityBuilding[],
  gold: number,
  elixir: number,
  lastProductionAt: number,
  now: number,
) {
  const windowStart = Math.max(Math.min(lastProductionAt, now), now - MAX_OFFLINE_PRODUCTION_MS);
  const productionAt = (at: number) => {
    const rates = { gold: 0, elixir: 0 };
    const caps = { gold: BASE_STORAGE_CAPACITY, elixir: BASE_STORAGE_CAPACITY };

    for (const building of buildings) {
      if (building.type === 'townhall') continue;
      const definition = BUILDING_CATALOG[building.type as keyof typeof BUILDING_CATALOG] as BuildingDefinition | undefined;
      if (!definition) continue;
      const completed = building.status === 'constructing' && building.underConstructionUntil !== null && building.underConstructionUntil <= at;
      const level = Math.max(1, (completed && building.pendingUpgradeLevel ? building.pendingUpgradeLevel : building.level) || 1);
      const online = building.status === 'active' || completed;
      if (!online) continue;

      if (definition.produces && definition.productionPerSecond) {
        rates[definition.produces] += definition.productionPerSecond * level;
      }
      if (definition.capacityBonus) {
        if (building.type === 'gold_storage') caps.gold += definition.capacityBonus * level;
        if (building.type === 'elixir_storage') caps.elixir += definition.capacityBonus * level;
      }
    }

    return { rates, caps };
  };

  // Apply production in time segments so a storage building does not retroactively
  // raise the cap for resources produced while it was still under construction.
  const boundaries = new Set([windowStart, now]);
  for (const building of buildings) {
    const finish = building.underConstructionUntil;
    if (building.status === 'constructing' && finish !== null && finish > windowStart && finish < now) boundaries.add(finish);
  }
  const timeline = [...boundaries].sort((left, right) => left - right);
  const initial = productionAt(windowStart);
  let currentGold = Math.min(initial.caps.gold, gold);
  let currentElixir = Math.min(initial.caps.elixir, elixir);

  for (let index = 0; index < timeline.length - 1; index += 1) {
    const start = timeline[index];
    const elapsedSeconds = (timeline[index + 1] - start) / 1000;
    const interval = productionAt(start);
    currentGold = Math.min(interval.caps.gold, currentGold + interval.rates.gold * elapsedSeconds);
    currentElixir = Math.min(interval.caps.elixir, currentElixir + interval.rates.elixir * elapsedSeconds);
  }

  const current = productionAt(now);

  return {
    rates: current.rates,
    caps: current.caps,
    gold: Math.min(current.caps.gold, currentGold),
    elixir: Math.min(current.caps.elixir, currentElixir),
  };
}
