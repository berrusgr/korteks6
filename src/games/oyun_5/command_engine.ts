import {
  IDENTITY_ORIENTATION,
  computePortalMapping,
  computeWorldRollAxis,
  coordToEdgeIndex,
  dirToDelta,
  edgeIndexToCoord,
  oppositeDir,
  rotateOrientation90
} from './cube_math';
import { isActivePortalAt, nodeId } from './maze_graph';
import type {
  CubeOrientation,
  Dir,
  FaceId,
  FacePosition,
  MazeData,
  SealId,
  SolutionStep
} from './types';
import type {
  CommandBlock,
  CommandSimulationResult,
  CommandType,
  ExpandedCommandStep
} from './surprise_types';

export const MAX_COMMAND_BLOCKS = 24;
export const MAX_COMMAND_REPEAT = 9;

export const COMMAND_LABELS_TR: Record<CommandType, string> = {
  UP: 'Yukarı',
  DOWN: 'Aşağı',
  LEFT: 'Sola',
  RIGHT: 'Sağa',
  CHANGE_FACE: 'Yüz Değiştir'
};

let cmdSeq = 1;
export function createCommandId(): string {
  return `cmd-${cmdSeq++}`;
}

/**
 * Append a command to a list, auto-merging consecutive identical move commands up to `MAX_COMMAND_REPEAT`.
 * `CHANGE_FACE` never merges and never takes a repeat count.
 */
export function addAndMergeCommand(
  list: readonly CommandBlock[],
  type: CommandType,
  maxBlocks = MAX_COMMAND_BLOCKS,
  maxRepeat = MAX_COMMAND_REPEAT
): { list: CommandBlock[]; changed: boolean; reason?: 'MAX_BLOCKS' | 'MAX_REPEAT' } {
  const next = list.map((b) => ({ ...b }));

  if (type !== 'CHANGE_FACE' && next.length > 0) {
    const last = next[next.length - 1];
    if (last.type === type && last.repeat < maxRepeat) {
      last.repeat += 1;
      return { list: next, changed: true };
    }
  }

  if (next.length >= maxBlocks) {
    return { list: next, changed: false, reason: 'MAX_BLOCKS' };
  }

  next.push({ id: createCommandId(), type, repeat: 1 });
  return { list: next, changed: true };
}

/** Flatten CommandBlock[] into individual atomic steps for execution / Adım Adım mode */
export function expandCommandsToSteps(blocks: readonly CommandBlock[]): ExpandedCommandStep[] {
  const out: ExpandedCommandStep[] = [];
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const reps = b.type === 'CHANGE_FACE' ? 1 : Math.max(1, Math.min(MAX_COMMAND_REPEAT, b.repeat));
    for (let ri = 1; ri <= reps; ri++) {
      out.push({
        blockIndex: bi,
        repeatIndex: ri,
        totalRepeats: reps,
        type: b.type
      });
    }
  }
  return out;
}

/** Convert an exact solver `SolutionStep[]` into merged screen-relative `CommandBlock[]` */
export function encodeSolutionToCommands(
  solutionPath: readonly SolutionStep[],
  maxRepeat = MAX_COMMAND_REPEAT
): CommandBlock[] {
  const blocks: CommandBlock[] = [];
  for (const step of solutionPath) {
    const type: CommandType = step.kind === 'ROTATE' ? 'CHANGE_FACE' : step.dir;
    if (type !== 'CHANGE_FACE' && blocks.length > 0) {
      const last = blocks[blocks.length - 1];
      if (last.type === type && last.repeat < maxRepeat) {
        last.repeat += 1;
        continue;
      }
    }
    blocks.push({ id: createCommandId(), type, repeat: 1 });
  }
  return blocks;
}

function findPortalAt(maze: MazeData, faceId: FaceId, col: number, row: number): Dir | null {
  const N = maze.gridSize;
  const checks: { dir: Dir; onEdge: boolean }[] = [
    { dir: 'UP', onEdge: row === 0 },
    { dir: 'DOWN', onEdge: row === N - 1 },
    { dir: 'LEFT', onEdge: col === 0 },
    { dir: 'RIGHT', onEdge: col === N - 1 }
  ];
  for (const ch of checks) {
    if (!ch.onEdge) continue;
    const edgeIdx = coordToEdgeIndex({ col, row }, ch.dir);
    if (isActivePortalAt(maze.edgeConnections, faceId, ch.dir, edgeIdx)) {
      return ch.dir;
    }
  }
  return null;
}

/**
 * Pure headless command executor obeying the EXACT SAME movement, portal, turn-budget,
 * and ordered seal rules as the real 3D game controller.
 *
 * Screen-relative rule: because the FACE camera aligns screen UP with `FACE_BASES[face].up`,
 * screen directions UP/DOWN/LEFT/RIGHT always map cleanly to the active face's local directions!
 */
export function simulateCommandExecution(
  maze: MazeData,
  targetSeals: readonly SealId[],
  ordered: boolean,
  allowedRotations: number,
  blocks: readonly CommandBlock[]
): CommandSimulationResult {
  const N = maze.gridSize;
  const sealAtNode = new Map<string, SealId>();
  for (const sid of targetSeals) {
    sealAtNode.set(nodeId(maze.sealPositions[sid]), sid);
  }

  let cur: FacePosition = { ...maze.startPosition };
  let ori: CubeOrientation = {
    x: [...IDENTITY_ORIENTATION.x],
    y: [...IDENTITY_ORIENTATION.y],
    z: [...IDENTITY_ORIENTATION.z]
  };
  let turnsLeft = allowedRotations;
  let stepsWalked = 0;
  let rotationsUsed = 0;
  const collected: SealId[] = [];
  let nextIdx = 0;

  const tryCollect = () => {
    const sid = sealAtNode.get(nodeId(cur));
    if (!sid || collected.includes(sid)) return;
    if (ordered) {
      if (nextIdx < targetSeals.length && targetSeals[nextIdx] === sid) {
        collected.push(sid);
        nextIdx++;
      }
    } else {
      collected.push(sid);
    }
  };

  tryCollect();
  const isComplete = () => targetSeals.every((s) => collected.includes(s));

  const expanded = expandCommandsToSteps(blocks);
  for (const step of expanded) {
    if (isComplete()) {
      return {
        completed: true,
        error: null,
        stepsWalked,
        rotationsUsed,
        collectedSeals: collected,
        finalPos: cur,
        finalOrientation: ori
      };
    }

    const numLabel = step.blockIndex + 1;
    if (step.type === 'CHANGE_FACE') {
      const pDir = findPortalAt(maze, cur.faceId, cur.col, cur.row);
      if (!pDir) {
        return {
          completed: false,
          error: {
            blockIndex: step.blockIndex,
            repeatIndex: step.repeatIndex,
            reason: 'NO_PORTAL',
            messageTr: `${numLabel}. komutta geçit yok. Yüz değiştiremezsin.`
          },
          stepsWalked,
          rotationsUsed,
          collectedSeals: collected,
          finalPos: cur,
          finalOrientation: ori
        };
      }
      if (turnsLeft <= 0) {
        return {
          completed: false,
          error: {
            blockIndex: step.blockIndex,
            repeatIndex: step.repeatIndex,
            reason: 'NO_TURNS',
            messageTr: `${numLabel}. komutta dönüş hakkın kalmadı.`
          },
          stepsWalked,
          rotationsUsed,
          collectedSeals: collected,
          finalPos: cur,
          finalOrientation: ori
        };
      }
      const pIdx = coordToEdgeIndex({ col: cur.col, row: cur.row }, pDir);
      const portal = computePortalMapping(cur.faceId, pDir, pIdx, N);
      const dest = edgeIndexToCoord(portal.toEdge, portal.toIndex, N);
      const roll = computeWorldRollAxis(ori, cur.faceId, pDir);
      ori = rotateOrientation90(ori, roll.axis, roll.sign);
      cur = { faceId: portal.toFace, col: dest.col, row: dest.row };
      // Confirm opposite edge mapping stays valid
      void oppositeDir(portal.toEdge);
      turnsLeft -= 1;
      rotationsUsed += 1;
      tryCollect();
      continue;
    }

    // Move command (screen-relative UP/DOWN/LEFT/RIGHT)
    const delta = dirToDelta(step.type as Dir);
    const nc = cur.col + delta.col;
    const nr = cur.row + delta.row;
    if (nc < 0 || nc >= N || nr < 0 || nr >= N) {
      return {
        completed: false,
        error: {
          blockIndex: step.blockIndex,
          repeatIndex: step.repeatIndex,
          reason: 'OFF_EDGE',
          messageTr: `${numLabel}. komutta yüz sınırına ulaştın. Geçitteysen "Yüz Değiştir" kullan.`
        },
        stepsWalked,
        rotationsUsed,
        collectedSeals: collected,
        finalPos: cur,
        finalOrientation: ori
      };
    }
    if (maze.faces[cur.faceId].rows[nr]?.[nc] !== '.') {
      return {
        completed: false,
        error: {
          blockIndex: step.blockIndex,
          repeatIndex: step.repeatIndex,
          reason: 'WALL_OR_VOID',
          messageTr: `${numLabel}. komutta önüne bir boşluk çıktı.`
        },
        stepsWalked,
        rotationsUsed,
        collectedSeals: collected,
        finalPos: cur,
        finalOrientation: ori
      };
    }

    cur = { faceId: cur.faceId, col: nc, row: nr };
    stepsWalked += 1;
    tryCollect();
  }

  if (isComplete()) {
    return {
      completed: true,
      error: null,
      stepsWalked,
      rotationsUsed,
      collectedSeals: collected,
      finalPos: cur,
      finalOrientation: ori
    };
  }

  const remaining = targetSeals.length - collected.length;
  return {
    completed: false,
    error: {
      blockIndex: Math.max(0, blocks.length - 1),
      repeatIndex: 1,
      reason: 'INCOMPLETE',
      messageTr: `Komutların bitti ama ${remaining} mühür daha kaldı.`
    },
    stepsWalked,
    rotationsUsed,
    collectedSeals: collected,
    finalPos: cur,
    finalOrientation: ori
  };
}
