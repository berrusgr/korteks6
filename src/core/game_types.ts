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
  /** Optional hook so games can provide context-sensitive rules for the shared Yönerge modal */
  setHelpRules?: (rules: string[]) => void;
  /** Optional hook so games can pause/resume timers while the shared Yönerge modal is open */
  onHelpToggle?: (cb: (open: boolean) => void) => () => void;
}

export interface GameModule {
  mount: (container: HTMLElement, context: GameContext) => void;
  unmount: () => void;
}
