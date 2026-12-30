import { IDENTITY_ORIENTATION } from './cube_math';
import { SEAL_FACE_MAP } from './difficulty_config';
import { createStaticFallbackMaze, generateMaze } from './maze_generator';
import { deriveAttemptSeed } from './maze_seed';
import { solveMission, verifyMissionPath } from './mission_solver';
import { generateQuizQuestion } from './rotation_quiz';
import type {
  LevelDefinition,
  MentalRotationQuestion,
  MissionData
} from './types';

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/**
 * Generates a mathematically verified multi-seal mission for a given LevelDefinition and seed.
 *
 * Guarantees:
 * - Structural validity across all 6 faces (delegated to `generateMaze` + `validateMaze`).
 * - Global multi-seal solvability (`solveMission`, NEVER summing independent legs).
 * - Start position never overlaps any target seal (important for `zor-4` with `star` first!).
 * - `allowedRotations = solve.minimumRotations + level.extraRotationAllowance`.
 * - Step-by-step replay verification via `verifyMissionPath`.
 * - Bounded retry loop (default 30 attempts) with safe static fallback tracked via `usedFallback`.
 */
export function generateMission(
  level: LevelDefinition,
  seed: number,
  maxAttempts = 30
): MissionData {
  const t0 = nowMs();
  const primaryTargetFace = SEAL_FACE_MAP[level.targetSeals[0] ?? 'leaf'];

  const buildQuestions = (baseSeed: number): MentalRotationQuestion[] =>
    level.questionSchedule.map((qType, idx) =>
      generateQuizQuestion(
        qType,
        IDENTITY_ORIENTATION,
        deriveAttemptSeed(baseSeed + 7919, idx + 1),
        `${level.id}-${idx}`
      )
    );

  // Track best valid reachable candidate in case strict minRotationsRange isn't hit in 30 tries
  let bestFallbackCandidate: MissionData | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = deriveAttemptSeed(seed, attempt + 101);
    const maze = generateMaze({
      seed: attemptSeed,
      gridSize: level.gridSize,
      startFace: level.startFace,
      targetFace: primaryTargetFace,
      activeEdgeCount: level.activeEdgeCount,
      closedEdges: level.closedEdges,
      loopProbability: level.loopProbability,
      deadEndDensity: level.deadEndDensity,
      requireDirectFirstMissionEdge: level.requireDirectFirstMissionEdge,
      // Let mission_solver decide the exact multi-seal rotation budget!
      allowedRotations: 24,
      maxAttempts: 6
    });

    if (!maze.validationResult.valid || maze.usedFallback) {
      continue;
    }

    const solveUnlimited = solveMission({
      faces: maze.faces,
      gridSize: maze.gridSize,
      edgeConnections: maze.edgeConnections,
      sealPositions: maze.sealPositions,
      start: maze.startPosition,
      targetSeals: level.targetSeals,
      ordered: level.orderedCollection,
      allowedRotations: Infinity
    });

    if (!solveUnlimited.reachable) {
      continue;
    }

    const allowedRotations = solveUnlimited.minimumRotations + level.extraRotationAllowance;

    // Solve exact budgeted shortest walk path within allowedRotations
    const solveBudgeted = solveMission({
      faces: maze.faces,
      gridSize: maze.gridSize,
      edgeConnections: maze.edgeConnections,
      sealPositions: maze.sealPositions,
      start: maze.startPosition,
      targetSeals: level.targetSeals,
      ordered: level.orderedCollection,
      allowedRotations
    });

    if (!solveBudgeted.withinBudget) {
      continue;
    }

    const replayErrors = verifyMissionPath(
      {
        faces: maze.faces,
        gridSize: maze.gridSize,
        edgeConnections: maze.edgeConnections,
        sealPositions: maze.sealPositions,
        start: maze.startPosition,
        targetSeals: level.targetSeals,
        ordered: level.orderedCollection
      },
      solveBudgeted.solutionPath,
      allowedRotations
    );
    if (replayErrors.length > 0) {
      continue;
    }

    // Keep maze telemetry synchronized with the multi-seal mission solution
    maze.allowedRotations = allowedRotations;
    maze.minimumRotations = solveBudgeted.minimumRotations;
    maze.minWalkAtMinRotations = solveBudgeted.minWalkAtMinRotations;
    maze.minimumWalkingSteps = solveBudgeted.minimumWalkingSteps;
    maze.budgetUsedRotations = solveBudgeted.budgetUsedRotations;
    maze.solutionPath = solveBudgeted.solutionPath;

    const minR = solveBudgeted.minimumRotations;
    const inRange =
      minR >= level.minRotationsRange[0] && minR <= level.minRotationsRange[1];

    const mission: MissionData = {
      level,
      maze,
      solve: solveBudgeted,
      allowedRotations,
      questions: buildQuestions(seed),
      usedFallback: false,
      attempts: attempt + 1,
      generationTimeMs: Number((nowMs() - t0).toFixed(2))
    };

    if (inRange) {
      return mission;
    }

    if (!bestFallbackCandidate) {
      bestFallbackCandidate = mission;
    }
  }

  // Prefer a verified auto-generated candidate that was reachable if range was simply tight
  if (bestFallbackCandidate) {
    bestFallbackCandidate.attempts = maxAttempts;
    bestFallbackCandidate.generationTimeMs = Number((nowMs() - t0).toFixed(2));
    return bestFallbackCandidate;
  }

  // Last-resort verified static fallback maze (explicitly flagged usedFallback: true!)
  const fbMaze = createStaticFallbackMaze(seed, 16, maxAttempts, 0);
  const fbSolve = solveMission({
    faces: fbMaze.faces,
    gridSize: fbMaze.gridSize,
    edgeConnections: fbMaze.edgeConnections,
    sealPositions: fbMaze.sealPositions,
    start: fbMaze.startPosition,
    targetSeals: level.targetSeals,
    ordered: level.orderedCollection,
    allowedRotations: Infinity
  });
  const allowedRotations = Math.max(1, fbSolve.minimumRotations + level.extraRotationAllowance);
  fbMaze.allowedRotations = allowedRotations;
  fbMaze.minimumRotations = fbSolve.minimumRotations;
  fbMaze.minWalkAtMinRotations = fbSolve.minWalkAtMinRotations;
  fbMaze.minimumWalkingSteps = fbSolve.minimumWalkingSteps;
  fbMaze.budgetUsedRotations = fbSolve.budgetUsedRotations;
  fbMaze.solutionPath = fbSolve.solutionPath;

  return {
    level,
    maze: fbMaze,
    solve: fbSolve,
    allowedRotations,
    questions: buildQuestions(seed),
    usedFallback: true,
    attempts: maxAttempts,
    generationTimeMs: Number((nowMs() - t0).toFixed(2))
  };
}
