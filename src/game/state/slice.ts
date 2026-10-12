import { create } from 'zustand';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/src/lib/firebase';
import { BUILDINGS } from '@/src/constants/game';

// ---- Vertical Slice #1 domain --------------------------------------------
// Isolated from the legacy UserStats schema: persisted under slice1_players/{uid}.

export type SliceBuildingType = 'townhall' | 'git_base';
export type BuildingStatus = 'active' | 'constructing';

export interface SliceBuilding {
  id: string;
  type: SliceBuildingType;
  gridX: number;
  gridY: number;
  level: number;
  status: BuildingStatus;
  /** ms timestamp when construction finishes, else null */
  underConstructionUntil: number | null;
  /** total construction duration in ms, for progress rendering */
  constructionDuration: number | null;
}

export type GuideStep =
  | 'intro'         // welcome + grant BuildPower
  | 'placeGit'      // directed to place the Git Base
  | 'constructing'  // build in progress
  | 'gitActive'     // git base done, explain version control
  | 'claim'         // mission claimable
  | 'techRevealed'; // CI/CD revealed

export const GRID_SIZE = 12;
export const GIT_CONSTRUCTION_MS = 15000;
export const GIT_MISSION_REWARD = 250;
export const INITIAL_BUILDPOWER = 500;
export const GIT_COST = BUILDINGS.git_base.baseCost.buildPower; // 50

interface PersistShape {
  buildPower: number;
  buildings: SliceBuilding[];
  missionGitComplete: boolean;
  missionGitClaimed: boolean;
  techCiCdRevealed: boolean;
  guideStep: GuideStep;
}

interface SliceState extends PersistShape {
  userId: string | null;
  loaded: boolean;
  placing: SliceBuildingType | null;
  selectedId: string | null;
  focusRequested: number; // increment to ask the camera to re-frame

  // lifecycle
  init: (userId: string) => Promise<void>;
  persist: () => void;

  // player actions
  advanceIntro: () => void;
  beginPlacingGit: () => void;
  placeGitBase: (gridX: number, gridY: number) => void;
  claimGitMission: () => void;
  select: (id: string | null) => void;
  requestFocus: () => void;

  // simulation
  tick: () => void;
}

function makeInitial(): PersistShape {
  return {
    buildPower: INITIAL_BUILDPOWER,
    buildings: [
      {
        id: 'main-repository',
        type: 'townhall',
        gridX: 6,
        gridY: 6,
        level: 1,
        status: 'active',
        underConstructionUntil: null,
        constructionDuration: null,
      },
    ],
    missionGitComplete: false,
    missionGitClaimed: false,
    techCiCdRevealed: false,
    guideStep: 'intro',
  };
}

function serialize(s: SliceState): PersistShape {
  return {
    buildPower: s.buildPower,
    buildings: s.buildings,
    missionGitComplete: s.missionGitComplete,
    missionGitClaimed: s.missionGitClaimed,
    techCiCdRevealed: s.techCiCdRevealed,
    guideStep: s.guideStep,
  };
}

export const useGame = create<SliceState>((set, get) => ({
  userId: null,
  loaded: false,
  placing: null,
  selectedId: null,
  focusRequested: 0,
  ...makeInitial(),

  init: async (userId: string) => {
    const ref = doc(db, 'slice1_players', userId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<PersistShape>;
      const base = makeInitial();
      set({
        userId,
        loaded: true,
        placing: null,
        selectedId: null,
        buildPower: data.buildPower ?? base.buildPower,
        buildings: data.buildings ?? base.buildings,
        missionGitComplete: data.missionGitComplete ?? base.missionGitComplete,
        missionGitClaimed: data.missionGitClaimed ?? base.missionGitClaimed,
        techCiCdRevealed: data.techCiCdRevealed ?? base.techCiCdRevealed,
        guideStep: (data.guideStep as GuideStep) ?? base.guideStep,
      });
      // Resolve construction that finished while offline.
      get().tick();
    } else {
      const base = makeInitial();
      set({ userId, loaded: true, ...base });
      await setDoc(ref, base);
    }
  },

  persist: () => {
    const s = get();
    if (!s.userId) return;
    const ref = doc(db, 'slice1_players', s.userId);
    // fire-and-forget; UI already reflects local state
    void setDoc(ref, serialize(s), { merge: true });
  },

  advanceIntro: () => {
    set({ guideStep: 'placeGit', placing: 'git_base' });
    get().persist();
  },

  beginPlacingGit: () => {
    if (get().buildPower < GIT_COST) return;
    set({ placing: 'git_base', guideStep: 'placeGit' });
  },

  placeGitBase: (gridX, gridY) => {
    const s = get();
    if (s.placing !== 'git_base') return;
    if (s.buildPower < GIT_COST) return;
    const occupied = s.buildings.some((b) => b.gridX === gridX && b.gridY === gridY);
    if (occupied) return;
    if (gridX < 0 || gridY < 0 || gridX >= GRID_SIZE || gridY >= GRID_SIZE) return;

    const now = Date.now();
    const building: SliceBuilding = {
      id: `git-${now}`,
      type: 'git_base',
      gridX,
      gridY,
      level: 1,
      status: 'constructing',
      underConstructionUntil: now + GIT_CONSTRUCTION_MS,
      constructionDuration: GIT_CONSTRUCTION_MS,
    };
    set({
      buildings: [...s.buildings, building],
      buildPower: s.buildPower - GIT_COST,
      placing: null,
      selectedId: building.id,
      guideStep: 'constructing',
    });
    get().persist();
  },

  claimGitMission: () => {
    const s = get();
    if (!s.missionGitComplete || s.missionGitClaimed) return;
    set({
      missionGitClaimed: true,
      buildPower: s.buildPower + GIT_MISSION_REWARD,
      techCiCdRevealed: true,
      guideStep: 'techRevealed',
    });
    get().persist();
  },

  select: (id) => set({ selectedId: id }),

  requestFocus: () => set((s) => ({ focusRequested: s.focusRequested + 1 })),

  tick: () => {
    const s = get();
    const now = Date.now();
    let changed = false;
    const buildings = s.buildings.map((b) => {
      if (b.status === 'constructing' && b.underConstructionUntil && now >= b.underConstructionUntil) {
        changed = true;
        return { ...b, status: 'active' as BuildingStatus, underConstructionUntil: null };
      }
      return b;
    });
    if (!changed) return;

    const gitDone = buildings.some((b) => b.type === 'git_base' && b.status === 'active');
    const patch: Partial<SliceState> = { buildings };
    if (gitDone && !s.missionGitComplete) {
      patch.missionGitComplete = true;
      // only advance the guide if the player hasn't moved past it
      if (s.guideStep === 'constructing') patch.guideStep = 'gitActive';
    }
    set(patch as SliceState);
    get().persist();
  },
}));
