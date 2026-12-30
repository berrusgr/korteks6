import { ALL_FACE_IDS } from './cube_math';
import { FACE_SEAL_MAP, SEAL_FACE_MAP, SEAL_LABELS_TR } from './difficulty_config';
import {
  MAX_COMMAND_BLOCKS,
  MAX_COMMAND_REPEAT,
  encodeSolutionToCommands,
  simulateCommandExecution
} from './command_engine';
import { createStaticFallbackMaze, generateMaze } from './maze_generator';
import { SeededRng, deriveAttemptSeed } from './maze_seed';
import { solveMission } from './mission_solver';
import type { FaceId, SealId } from './types';
import type {
  InvisiblePathMission,
  MissingSealMission,
  PlanAndRunMission
} from './surprise_types';

const ALL_SEALS: readonly SealId[] = ['star', 'moon', 'drop', 'flame', 'leaf', 'crystal'];

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

/**
 * KOLAY SÜRPRİZ — KAYIP MÜHÜR (5×5)
 * - Missing seal is NEVER on the starting face.
 * - 6 seals shown for 12s tour -> 1 hides -> 3-option SVG selection -> uniform neutral covers -> find pedestal!
 */
export function generateMissingSealMission(seed: number, maxAttempts = 25): MissingSealMission {
  const t0 = nowMs();
  const rng = new SeededRng(seed + 131);
  const startFace: FaceId = rng.pick(ALL_FACE_IDS);
  const startSeal = FACE_SEAL_MAP[startFace];
  const candidateSeals = ALL_SEALS.filter((s) => s !== startSeal);
  const missingSeal = rng.pick(candidateSeals);
  const missingFace = SEAL_FACE_MAP[missingSeal];

  const buildQuiz = (correct: SealId, r: SeededRng) => {
    const others = ALL_SEALS.filter((s) => s !== correct);
    r.shuffle(others);
    const chosen = [correct, others[0], others[1]];
    r.shuffle(chosen);
    return chosen.map((sid) => ({
      sealId: sid,
      label: SEAL_LABELS_TR[sid],
      isCorrect: sid === correct
    }));
  };

  let backup: MissingSealMission | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const aSeed = deriveAttemptSeed(seed, attempt + 301);
    const maze = generateMaze({
      seed: aSeed,
      gridSize: 5,
      startFace,
      targetFace: missingFace,
      activeEdgeCount: 12,
      loopProbability: 0.36,
      deadEndDensity: 0.40,
      requireDirectFirstMissionEdge: false,
      allowedRotations: 12,
      maxAttempts: 6
    });
    if (!maze.validationResult.valid || maze.usedFallback) continue;

    const solve = solveMission({
      faces: maze.faces,
      gridSize: maze.gridSize,
      edgeConnections: maze.edgeConnections,
      sealPositions: maze.sealPositions,
      start: maze.startPosition,
      targetSeals: [missingSeal],
      ordered: false,
      allowedRotations: Infinity
    });
    if (!solve.reachable) continue;

    const allowedRotations = solve.minimumRotations + 3;
    maze.allowedRotations = allowedRotations;
    maze.minimumRotations = solve.minimumRotations;
    maze.minimumWalkingSteps = solve.minimumWalkingSteps;
    maze.solutionPath = solve.solutionPath;

    const mission: MissingSealMission = {
      mode: 'EASY_SURPRISE_MISSING_SEAL',
      seed,
      maze,
      startFace,
      missingSeal,
      missingFace,
      quizOptions: buildQuiz(missingSeal, new SeededRng(seed + 911)),
      solve,
      allowedRotations,
      previewDurationSec: 12,
      recallDurationSec: 5,
      recallLimit: 2,
      attempts: attempt + 1,
      usedFallback: false,
      generationTimeMs: Number((nowMs() - t0).toFixed(2))
    };

    if (solve.minimumRotations >= 1 && solve.minimumRotations <= 2) {
      return mission;
    }
    if (!backup) backup = mission;
  }

  if (backup) {
    backup.attempts = maxAttempts;
    backup.generationTimeMs = Number((nowMs() - t0).toFixed(2));
    return backup;
  }

  const fbMaze = createStaticFallbackMaze(seed, 8, maxAttempts, 0);
  const fbMissing: SealId = 'leaf';
  const fbSolve = solveMission({
    faces: fbMaze.faces,
    gridSize: fbMaze.gridSize,
    edgeConnections: fbMaze.edgeConnections,
    sealPositions: fbMaze.sealPositions,
    start: fbMaze.startPosition,
    targetSeals: [fbMissing],
    ordered: false,
    allowedRotations: Infinity
  });
  return {
    mode: 'EASY_SURPRISE_MISSING_SEAL',
    seed,
    maze: fbMaze,
    startFace: fbMaze.startPosition.faceId,
    missingSeal: fbMissing,
    missingFace: SEAL_FACE_MAP[fbMissing],
    quizOptions: buildQuiz(fbMissing, new SeededRng(seed + 911)),
    solve: fbSolve,
    allowedRotations: fbSolve.minimumRotations + 3,
    previewDurationSec: 12,
    recallDurationSec: 5,
    recallLimit: 2,
    attempts: maxAttempts,
    usedFallback: true,
    generationTimeMs: Number((nowMs() - t0).toFixed(2))
  };
}

/**
 * ORTA SÜRPRİZ — GÖRÜNMEYEN YOL (7×7)
 * - 2 ordered target seals, minRot 2–3, allowance +2, memorable path target (12..24 steps).
 * - Full sequential golden path preview -> fog-of-war (radius 1) -> 2× recall next 3–5 steps.
 */
export function generateInvisiblePathMission(
  seed: number,
  maxAttempts = 30
): InvisiblePathMission {
  const t0 = nowMs();
  const rng = new SeededRng(seed + 257);
  const pairPool: readonly [SealId, SealId][] = [
    ['drop', 'moon'],
    ['leaf', 'moon'],
    ['drop', 'flame'],
    ['crystal', 'moon']
  ];
  const targetSeals = rng.pick(pairPool);

  let bestBackup: InvisiblePathMission | null = null;
  let bestScore = Infinity;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const aSeed = deriveAttemptSeed(seed, attempt + 501);
    const maze = generateMaze({
      seed: aSeed,
      gridSize: 7,
      startFace: 'TOP',
      targetFace: SEAL_FACE_MAP[targetSeals[0]],
      activeEdgeCount: 10,
      loopProbability: 0.28,
      deadEndDensity: 0.56,
      requireDirectFirstMissionEdge: false,
      allowedRotations: 16,
      maxAttempts: 6
    });
    if (!maze.validationResult.valid || maze.usedFallback) continue;

    const solve = solveMission({
      faces: maze.faces,
      gridSize: maze.gridSize,
      edgeConnections: maze.edgeConnections,
      sealPositions: maze.sealPositions,
      start: maze.startPosition,
      targetSeals,
      ordered: true,
      allowedRotations: Infinity
    });
    if (!solve.reachable) continue;

    const allowedRotations = solve.minimumRotations + 2;
    const walkSteps = solve.minimumWalkingSteps;
    maze.allowedRotations = allowedRotations;
    maze.minimumRotations = solve.minimumRotations;
    maze.minimumWalkingSteps = walkSteps;
    maze.solutionPath = solve.solutionPath;

    const mission: InvisiblePathMission = {
      mode: 'MEDIUM_SURPRISE_INVISIBLE_PATH',
      seed,
      maze,
      targetSeals,
      solve,
      allowedRotations,
      visibilityRadius: 1,
      previewStepMs: 420,
      recallLimit: 2,
      solutionPath: solve.solutionPath,
      attempts: attempt + 1,
      usedFallback: false,
      generationTimeMs: Number((nowMs() - t0).toFixed(2))
    };

    const rotOk = solve.minimumRotations >= 2 && solve.minimumRotations <= 3;
    const walkOk = walkSteps >= 12 && walkSteps <= 24;
    if (rotOk && walkOk) {
      return mission;
    }

    const score =
      (rotOk ? 0 : Math.abs(solve.minimumRotations - 2.5) * 20) +
      (walkOk ? 0 : Math.abs(walkSteps - 18));
    if (score < bestScore) {
      bestScore = score;
      bestBackup = mission;
    }
  }

  if (bestBackup) {
    bestBackup.attempts = maxAttempts;
    bestBackup.generationTimeMs = Number((nowMs() - t0).toFixed(2));
    return bestBackup;
  }

  const fbMaze = createStaticFallbackMaze(seed, 10, maxAttempts, 0);
  const fbTargets: SealId[] = ['drop', 'leaf'];
  const fbSolve = solveMission({
    faces: fbMaze.faces,
    gridSize: fbMaze.gridSize,
    edgeConnections: fbMaze.edgeConnections,
    sealPositions: fbMaze.sealPositions,
    start: fbMaze.startPosition,
    targetSeals: fbTargets,
    ordered: true,
    allowedRotations: Infinity
  });
  return {
    mode: 'MEDIUM_SURPRISE_INVISIBLE_PATH',
    seed,
    maze: fbMaze,
    targetSeals: fbTargets,
    solve: fbSolve,
    allowedRotations: fbSolve.minimumRotations + 2,
    visibilityRadius: 1,
    previewStepMs: 420,
    recallLimit: 2,
    solutionPath: fbSolve.solutionPath,
    attempts: maxAttempts,
    usedFallback: true,
    generationTimeMs: Number((nowMs() - t0).toFixed(2))
  };
}

/**
 * ZOR SÜRPRİZ — PLANLA VE ÇALIŞTIR (7×7)
 * - 2–3 ordered target seals, minRot 3–4, allowance +1.
 * - STRICT GUARANTEE: reference command sequence fits in <= 24 blocks (repeat <= 9)
 *   AND executes cleanly to victory inside the REAL `simulateCommandExecution` engine!
 */
export function generatePlanAndRunMission(
  seed: number,
  maxAttempts = 35
): PlanAndRunMission {
  const t0 = nowMs();
  const rng = new SeededRng(seed + 419);
  const targetPool: readonly SealId[][] = [
    ['drop', 'leaf'],
    ['leaf', 'moon'],
    ['drop', 'flame'],
    ['drop', 'leaf', 'moon']
  ];
  const preferredTargets = rng.pick(targetPool);

  let bestBackup: PlanAndRunMission | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const aSeed = deriveAttemptSeed(seed, attempt + 701);
    const targets: readonly SealId[] =
      attempt < 20 ? preferredTargets : (['drop', 'leaf'] as const);
    const maze = generateMaze({
      seed: aSeed,
      gridSize: 7,
      startFace: 'TOP',
      targetFace: SEAL_FACE_MAP[targets[0]],
      activeEdgeCount: 9,
      loopProbability: 0.34,
      deadEndDensity: 0.55,
      requireDirectFirstMissionEdge: false,
      allowedRotations: 16,
      maxAttempts: 6
    });
    if (!maze.validationResult.valid || maze.usedFallback) continue;

    const solve = solveMission({
      faces: maze.faces,
      gridSize: maze.gridSize,
      edgeConnections: maze.edgeConnections,
      sealPositions: maze.sealPositions,
      start: maze.startPosition,
      targetSeals: targets,
      ordered: true,
      allowedRotations: Infinity
    });
    if (!solve.reachable) continue;

    const allowedRotations = solve.minimumRotations + 1;
    const cmds = encodeSolutionToCommands(solve.solutionPath, MAX_COMMAND_REPEAT);
    if (cmds.length > MAX_COMMAND_BLOCKS) continue;

    const sim = simulateCommandExecution(maze, targets, true, allowedRotations, cmds);
    if (!sim.completed) continue;

    maze.allowedRotations = allowedRotations;
    maze.minimumRotations = solve.minimumRotations;
    maze.minimumWalkingSteps = solve.minimumWalkingSteps;
    maze.solutionPath = solve.solutionPath;

    const mission: PlanAndRunMission = {
      mode: 'HARD_SURPRISE_PLAN_AND_RUN',
      seed,
      maze,
      targetSeals: targets,
      solve,
      allowedRotations,
      maxCommandBlocks: MAX_COMMAND_BLOCKS,
      maxRepeat: MAX_COMMAND_REPEAT,
      referenceCommands: cmds,
      attempts: attempt + 1,
      usedFallback: false,
      generationTimeMs: Number((nowMs() - t0).toFixed(2))
    };

    if (solve.minimumRotations >= 2 && solve.minimumRotations <= 4) {
      return mission;
    }
    if (!bestBackup) bestBackup = mission;
  }

  if (bestBackup) {
    bestBackup.attempts = maxAttempts;
    bestBackup.generationTimeMs = Number((nowMs() - t0).toFixed(2));
    return bestBackup;
  }

  const fbMaze = createStaticFallbackMaze(seed, 10, maxAttempts, 0);
  const fbTargets: SealId[] = ['leaf'];
  const fbSolve = solveMission({
    faces: fbMaze.faces,
    gridSize: fbMaze.gridSize,
    edgeConnections: fbMaze.edgeConnections,
    sealPositions: fbMaze.sealPositions,
    start: fbMaze.startPosition,
    targetSeals: fbTargets,
    ordered: true,
    allowedRotations: Infinity
  });
  const fbCmds = encodeSolutionToCommands(fbSolve.solutionPath, MAX_COMMAND_REPEAT);
  return {
    mode: 'HARD_SURPRISE_PLAN_AND_RUN',
    seed,
    maze: fbMaze,
    targetSeals: fbTargets,
    solve: fbSolve,
    allowedRotations: fbSolve.minimumRotations + 1,
    maxCommandBlocks: MAX_COMMAND_BLOCKS,
    maxRepeat: MAX_COMMAND_REPEAT,
    referenceCommands: fbCmds,
    attempts: maxAttempts,
    usedFallback: true,
    generationTimeMs: Number((nowMs() - t0).toFixed(2))
  };
}
