/**
 * Demo clans for the clan discovery screen.
 *
 * Four fixed demo clans plus any local clan the player creates. All of them
 * are local demo data — no other player is contacted, and nothing here is a
 * real online clan. Each clan has a default NPC roster (sample profiles from
 * clanDemo.ts) that a new member starts with.
 */

import { DEFAULT_DEMO_CLAN_OFFICERS, DEFAULT_DEMO_CLAN_ROSTER, type ClanDemoNpcId } from '../state/clanDemo';

export interface DemoClan {
  id: string;
  name: string;
  tagline: string;
  focus: string;
  trophies: number;
  requiredTrophies: number;
  defaultRoster: ClanDemoNpcId[];
  defaultOfficers: ClanDemoNpcId[];
}

export const DEMO_CLANS: DemoClan[] = [
  {
    id: 'id-hunters',
    name: 'ID Hunters',
    tagline: 'The clan for players learning the ropes.',
    focus: 'General',
    trophies: 1200,
    requiredTrophies: 0,
    defaultRoster: [...DEFAULT_DEMO_CLAN_ROSTER],
    defaultOfficers: [...DEFAULT_DEMO_CLAN_OFFICERS],
  },
  {
    id: 'merge-masters',
    name: 'Merge Masters',
    tagline: 'Clean branches, clean merges.',
    focus: 'Git',
    trophies: 2400,
    requiredTrophies: 0,
    defaultRoster: ['branch_guide', 'quality_bot'],
    defaultOfficers: ['branch_guide'],
  },
  {
    id: 'pipeline-pros',
    name: 'Pipeline Pros',
    tagline: 'Green builds, every time.',
    focus: 'CI/CD',
    trophies: 3600,
    requiredTrophies: 0,
    defaultRoster: ['release_coach', 'patch_helper'],
    defaultOfficers: ['release_coach'],
  },
  {
    id: 'container-crew',
    name: 'Container Crew',
    tagline: 'Ship it in a container.',
    focus: 'Docker',
    trophies: 5200,
    requiredTrophies: 15,
    defaultRoster: ['quality_bot', 'branch_guide', 'release_coach'],
    defaultOfficers: ['quality_bot'],
  },
];

export interface CustomClan {
  id: string;
  name: string;
  createdAt: number;
}

export function demoClanById(id: string): DemoClan | undefined {
  return DEMO_CLANS.find((clan) => clan.id === id);
}

export function clanDisplayName(clanId: string | null, customClans: CustomClan[]): string {
  if (!clanId) return 'No clan';
  const demo = demoClanById(clanId);
  if (demo) return demo.name;
  return customClans.find((clan) => clan.id === clanId)?.name ?? 'Local clan';
}

export function clanJoinError(clan: DemoClan, trophies: number): string | null {
  if (trophies < clan.requiredTrophies) {
    return `${clan.name} needs ${clan.requiredTrophies} trophies to join — you have ${trophies}. Win battles to earn trophies.`;
  }
  return null;
}

export function validateClanName(name: string, taken: string[]): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 3) return 'Clan names need at least 3 characters.';
  if (trimmed.length > 20) return 'Clan names can be at most 20 characters.';
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(trimmed)) {
    return 'Use letters, numbers, spaces, hyphens and underscores, starting with a letter or number.';
  }
  if (taken.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) {
    return `A clan called "${trimmed}" already exists. Pick a different name.`;
  }
  return null;
}
