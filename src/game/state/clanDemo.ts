export type ClanDemoResourceId = 'buildPower' | 'data' | 'containers';
export type ClanDemoNpcId = 'branch_guide' | 'release_coach' | 'patch_helper' | 'quality_bot';
export type ClanDemoInviteStatus = 'pending' | 'accepted' | 'declined';

export const DEMO_CLAN_NPCS = {
  branch_guide: { name: 'Branch Guide', level: 3, reputation: 180, contributions: { buildPower: 80, data: 12, containers: 0 } },
  release_coach: { name: 'Release Coach', level: 4, reputation: 260, contributions: { buildPower: 120, data: 18, containers: 1 } },
  patch_helper: { name: 'Patch Helper', level: 2, reputation: 90, contributions: { buildPower: 35, data: 5, containers: 0 } },
  quality_bot: { name: 'Quality Bot', level: 3, reputation: 140, contributions: { buildPower: 60, data: 8, containers: 1 } },
} satisfies Record<ClanDemoNpcId, { name: string; level: number; reputation: number; contributions: Record<ClanDemoResourceId, number> }>;

export const DEFAULT_DEMO_CLAN_ROSTER: ClanDemoNpcId[] = ['branch_guide', 'release_coach'];
export const DEFAULT_DEMO_CLAN_OFFICERS: ClanDemoNpcId[] = ['release_coach'];
export const DEMO_CLAN_REPUTATION_PER_UNIT: Record<ClanDemoResourceId, number> = {
  buildPower: 1 / 10,
  data: 2,
  containers: 20,
};

export function demoClanContributionReputation(resource: ClanDemoResourceId, amount: number) {
  return Math.floor(amount * DEMO_CLAN_REPUTATION_PER_UNIT[resource]);
}
