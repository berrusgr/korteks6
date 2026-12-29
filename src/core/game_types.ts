import type { AudioManager } from './audio';

export type GameId = 1 | 2 | 3 | 4 | 5 | 6;

export type Difficulty = 'kolay' | 'orta' | 'zor';

export interface GameResult {
  title: string;
  summary: string;
  scoreLabel?: string;
  feedback: string;
}

export interface GameDefinition {
  id: GameId;
  slug: string;
  title: string;
  shortDescription: string;
  rules: string[];
  color: string;
  colorDark: string;
  colorSoft: string;
  iconSvg: string;
  supportsDifficulty: boolean;
  load: () => Promise<{ default: GameModule }>;
}

export interface GameContext {
  game: GameDefinition;
  difficulty: Difficulty;
  audio: AudioManager;
  finishGame: (result: GameResult) => void;
  restartGame: () => void;
  exitToMenu: () => void;
}

export interface GameModule {
  mount: (container: HTMLElement, context: GameContext) => void;
  unmount: () => void;
}
