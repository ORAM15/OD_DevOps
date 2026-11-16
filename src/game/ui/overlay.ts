import type { ChapterId } from '@/src/game/content/definitions';

export type LearningTab = 'lesson' | 'challenge' | 'quiz';
export type OpenLearning = (tab: LearningTab, chapter?: ChapterId) => void;
export type GameOverlay =
  | { type: 'learning'; tab: LearningTab; chapter: ChapterId }
  | { type: 'buildings' }
  | { type: 'army' }
  | { type: 'opponents' }
  | { type: 'battle' }
  | { type: 'expedition' }
  | { type: 'economy' }
  | { type: 'orchestration' }
  | { type: 'repository-network' }
  | { type: 'docker-yard' }
  | { type: 'clan-demo' }
  | null;
