import type { FaceId, GridSize } from './types';

export const GENERATOR_VERSION = '3.0.0';

export const SUPPORTED_GRID_SIZES: readonly GridSize[] = [5, 7, 9, 11, 13];

/**
 * Active generation parameters.
 * Every field below is ACTUALLY consumed by maze_generator.ts (no dummy placeholders!).
 */
export interface MazeDifficultyProfile {
  readonly id: string;
  readonly gridSize: GridSize;
  /** Fraction [0..1] of eligible internal single-wall dividers opened into alternate loops */
  readonly loopProbability: number;
  /** Fraction [0..1] of non-essential dead-end spurs kept after pruning */
  readonly deadEndDensity: number;
  /** How many of the 12 physical cube edges are active portals (6..12) */
  readonly activeEdgeCount: number;
  /** Maximum face transitions allowed to solve the puzzle */
  readonly allowedRotations: number;
  /** Maximum retry attempts before falling back to the verified static maze */
  readonly maxAttempts: number;
  readonly startFace: FaceId;
  readonly targetFace: FaceId;
  /** Require direct TOP -> RIGHT opening for first mission ("Yaprak mührüne ulaş!") */
  readonly requireDirectFirstMissionEdge: boolean;
}

export const DEFAULT_MAZE_PROFILE: MazeDifficultyProfile = {
  id: 'faz3-default',
  gridSize: 9,
  loopProbability: 0.24,
  deadEndDensity: 0.65,
  activeEdgeCount: 12,
  allowedRotations: 3,
  maxAttempts: 20,
  startFace: 'TOP',
  targetFace: 'RIGHT',
  requireDirectFirstMissionEdge: true
};

export interface GenerateMazeOptions {
  seed?: number;
  gridSize?: GridSize;
  allowedRotations?: number;
  activeEdgeCount?: number;
  loopProbability?: number;
  deadEndDensity?: number;
  maxAttempts?: number;
  startFace?: FaceId;
  targetFace?: FaceId;
  /** Optional list of physical edge IDs to explicitly close (e.g. "TOP:RIGHT") for multi-face tests */
  closedEdges?: readonly string[];
  /** Optional exact minimum required face transitions */
  requireMinRotations?: number;
  requireDirectFirstMissionEdge?: boolean;
}
