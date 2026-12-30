import type {
  CubeOrientation,
  FaceId,
  FacePosition,
  MazeData,
  MissionSolveResult,
  SealId,
  SolutionStep
} from './types';

export type SurpriseModeId =
  | 'EASY_SURPRISE_MISSING_SEAL'
  | 'MEDIUM_SURPRISE_INVISIBLE_PATH'
  | 'HARD_SURPRISE_PLAN_AND_RUN';

export type SurprisePhase =
  | 'SURPRISE_INTRO'
  | 'MEMORY_PREVIEW'
  | 'MISSING_SEAL_HIDING'
  | 'MISSING_SEAL_SELECTION'
  | 'SEAL_SEARCH'
  | 'PATH_PREVIEW'
  | 'HIDDEN_PATH_PLAYING'
  | 'PATH_REVEAL'
  | 'COMMAND_EDITING'
  | 'COMMAND_RUNNING'
  | 'COMMAND_PAUSED'
  | 'COMMAND_ERROR'
  | 'SURPRISE_COMPLETED';

export type CommandType = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'CHANGE_FACE';

export interface CommandBlock {
  id: string;
  type: CommandType;
  /** 1..9 for move commands; always 1 for CHANGE_FACE */
  repeat: number;
}

export interface ExpandedCommandStep {
  blockIndex: number;
  repeatIndex: number; // 1-based
  totalRepeats: number;
  type: CommandType;
}

export interface CommandSimulationError {
  blockIndex: number;
  repeatIndex: number;
  reason: 'WALL_OR_VOID' | 'OFF_EDGE' | 'NO_PORTAL' | 'NO_TURNS' | 'INCOMPLETE';
  messageTr: string;
}

export interface CommandSimulationResult {
  completed: boolean;
  error: CommandSimulationError | null;
  stepsWalked: number;
  rotationsUsed: number;
  collectedSeals: SealId[];
  finalPos: FacePosition;
  finalOrientation: CubeOrientation;
}

export interface MissingSealMission {
  mode: 'EASY_SURPRISE_MISSING_SEAL';
  seed: number;
  maze: MazeData;
  startFace: FaceId;
  missingSeal: SealId;
  missingFace: FaceId;
  quizOptions: { sealId: SealId; label: string; isCorrect: boolean }[];
  solve: MissionSolveResult;
  allowedRotations: number;
  previewDurationSec: number;
  recallDurationSec: number;
  recallLimit: number;
  attempts: number;
  usedFallback: boolean;
  generationTimeMs: number;
}

export interface InvisiblePathMission {
  mode: 'MEDIUM_SURPRISE_INVISIBLE_PATH';
  seed: number;
  maze: MazeData;
  targetSeals: readonly SealId[];
  solve: MissionSolveResult;
  allowedRotations: number;
  visibilityRadius: number;
  previewStepMs: number;
  recallLimit: number;
  solutionPath: SolutionStep[];
  attempts: number;
  usedFallback: boolean;
  generationTimeMs: number;
}

export interface PlanAndRunMission {
  mode: 'HARD_SURPRISE_PLAN_AND_RUN';
  seed: number;
  maze: MazeData;
  targetSeals: readonly SealId[];
  solve: MissionSolveResult;
  allowedRotations: number;
  maxCommandBlocks: number;
  maxRepeat: number;
  /** Verified reference command solution (used strictly for validation & debug, NEVER shown!) */
  referenceCommands: CommandBlock[];
  attempts: number;
  usedFallback: boolean;
  generationTimeMs: number;
}

export type AnySurpriseMission =
  | MissingSealMission
  | InvisiblePathMission
  | PlanAndRunMission;
