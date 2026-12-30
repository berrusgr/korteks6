import { buildMazeGraph, nodeId } from './maze_graph';
import type {
  EdgeConnection,
  FaceDef,
  FaceId,
  FacePosition,
  MissionSolveResult,
  SealId,
  SolutionStep
} from './types';

interface MissionHeapNode {
  key: string;
  nodeId: string;
  pos: FacePosition;
  progress: number;
  rotations: number;
  steps: number;
}

class MissionMinHeap {
  private data: MissionHeapNode[] = [];
  constructor(private compare: (a: MissionHeapNode, b: MissionHeapNode) => number) {}

  get size(): number {
    return this.data.length;
  }

  push(item: MissionHeapNode): void {
    this.data.push(item);
    let i = this.data.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(this.data[i], this.data[p]) >= 0) break;
      const tmp = this.data[i];
      this.data[i] = this.data[p];
      this.data[p] = tmp;
      i = p;
    }
  }

  pop(): MissionHeapNode | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      let i = 0;
      const n = this.data.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && this.compare(this.data[l], this.data[best]) < 0) best = l;
        if (r < n && this.compare(this.data[r], this.data[best]) < 0) best = r;
        if (best === i) break;
        const tmp = this.data[i];
        this.data[i] = this.data[best];
        this.data[best] = tmp;
        i = best;
      }
    }
    return top;
  }
}

export interface SolveMissionInput {
  faces: Record<FaceId, FaceDef>;
  gridSize: number;
  edgeConnections: readonly EdgeConnection[];
  sealPositions: Record<SealId, FacePosition>;
  start: FacePosition;
  targetSeals: readonly SealId[];
  ordered: boolean;
  /** Optional already-collected seals (for mid-level live feasibility checks) */
  alreadyCollected?: readonly SealId[];
  /** Optional rotation budget; omit/pass Infinity to solve without budget cap */
  allowedRotations?: number;
}

function advanceProgress(
  posKey: string,
  progress: number,
  ordered: boolean,
  targetSeals: readonly SealId[],
  sealAtNode: Map<string, SealId>,
  targetBitBySeal: Map<SealId, number>
): number {
  const sid = sealAtNode.get(posKey);
  if (!sid) return progress;
  if (ordered) {
    if (progress < targetSeals.length && targetSeals[progress] === sid) {
      return progress + 1;
    }
    return progress;
  }
  const bit = targetBitBySeal.get(sid);
  if (bit === undefined) return progress;
  return progress | (1 << bit);
}

function reconstructMissionPath(
  endKey: string,
  prev: Map<string, { parentKey: string; step: SolutionStep; collectedSeal?: SealId }>
): { path: SolutionStep[]; order: SealId[] } {
  const path: SolutionStep[] = [];
  const order: SealId[] = [];
  let cur = endKey;
  while (prev.has(cur)) {
    const entry = prev.get(cur)!;
    path.push(entry.step);
    if (entry.collectedSeal) {
      order.push(entry.collectedSeal);
    }
    cur = entry.parentKey;
  }
  path.reverse();
  order.reverse();
  return { path, order };
}

/**
 * Exact unified multi-seal solver over all 6 cube faces.
 *
 * - Unordered missions use a 6-bit bitmask (`progress = mask`).
 * - Ordered missions use `progress = nextTargetIndex` (out-of-order seals do NOT advance progress).
 * - Never sums independent single-target distances! Solves the ENTIRE mission globally.
 * - Pass 1 (lexicographic): minimizes `(rotations, walkSteps)` -> exact `minimumRotations` & `minWalkAtMinRotations`.
 * - Pass 2 (budgeted): minimizes `(walkSteps, rotations)` with `rotations <= allowedRotations`.
 */
export function solveMission(input: SolveMissionInput): MissionSolveResult {
  const {
    faces,
    gridSize,
    edgeConnections,
    sealPositions,
    start,
    targetSeals,
    ordered,
    alreadyCollected = [],
    allowedRotations = Infinity
  } = input;

  if (targetSeals.length === 0) {
    return {
      reachable: true,
      withinBudget: true,
      minimumRotations: 0,
      minWalkAtMinRotations: 0,
      minimumWalkingSteps: 0,
      budgetUsedRotations: 0,
      solutionOrder: [],
      solutionPath: []
    };
  }

  const graph = buildMazeGraph(faces, gridSize, edgeConnections);
  const startId = nodeId(start);
  if (!graph.nodes.has(startId)) {
    return {
      reachable: false,
      withinBudget: false,
      minimumRotations: Infinity,
      minWalkAtMinRotations: Infinity,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionOrder: [],
      solutionPath: []
    };
  }

  const sealAtNode = new Map<string, SealId>();
  const targetBitBySeal = new Map<SealId, number>();
  for (let i = 0; i < targetSeals.length; i++) {
    const sid = targetSeals[i];
    const pos = sealPositions[sid];
    if (!pos) {
      return {
        reachable: false,
        withinBudget: false,
        minimumRotations: Infinity,
        minWalkAtMinRotations: Infinity,
        minimumWalkingSteps: Infinity,
        budgetUsedRotations: Infinity,
        solutionOrder: [],
        solutionPath: []
      };
    }
    const nid = nodeId(pos);
    if (!graph.nodes.has(nid)) {
      return {
        reachable: false,
        withinBudget: false,
        minimumRotations: Infinity,
        minWalkAtMinRotations: Infinity,
        minimumWalkingSteps: Infinity,
        budgetUsedRotations: Infinity,
        solutionOrder: [],
        solutionPath: []
      };
    }
    sealAtNode.set(nid, sid);
    targetBitBySeal.set(sid, i);
  }

  let initialProgress = 0;
  if (ordered) {
    const collectedSet = new Set(alreadyCollected);
    while (initialProgress < targetSeals.length && collectedSet.has(targetSeals[initialProgress])) {
      initialProgress++;
    }
  } else {
    for (const sid of alreadyCollected) {
      const bit = targetBitBySeal.get(sid);
      if (bit !== undefined) initialProgress |= 1 << bit;
    }
  }

  const goalProgress = ordered ? targetSeals.length : (1 << targetSeals.length) - 1;
  initialProgress = advanceProgress(
    startId,
    initialProgress,
    ordered,
    targetSeals,
    sealAtNode,
    targetBitBySeal
  );

  if (initialProgress === goalProgress) {
    return {
      reachable: true,
      withinBudget: true,
      minimumRotations: 0,
      minWalkAtMinRotations: 0,
      minimumWalkingSteps: 0,
      budgetUsedRotations: 0,
      solutionOrder: [],
      solutionPath: []
    };
  }

  // --- Pass 1: Lexicographic Dijkstra minimizing (rotations, walkSteps) ---
  const lexDist = new Map<string, { rotations: number; steps: number }>();
  const lexPrev = new Map<
    string,
    { parentKey: string; step: SolutionStep; collectedSeal?: SealId }
  >();
  const lexHeap = new MissionMinHeap((a, b) =>
    a.rotations !== b.rotations ? a.rotations - b.rotations : a.steps - b.steps
  );

  const lKey = (id: string, prog: number) => `${id}|${prog}`;
  const startKey = lKey(startId, initialProgress);
  lexDist.set(startKey, { rotations: 0, steps: 0 });
  lexHeap.push({
    key: startKey,
    nodeId: startId,
    pos: start,
    progress: initialProgress,
    rotations: 0,
    steps: 0
  });

  let bestLexKey: string | null = null;
  let bestLex: { rotations: number; steps: number } | null = null;

  while (lexHeap.size > 0) {
    const cur = lexHeap.pop()!;
    const known = lexDist.get(cur.key)!;
    if (
      cur.rotations > known.rotations ||
      (cur.rotations === known.rotations && cur.steps > known.steps)
    ) {
      continue;
    }
    if (cur.progress === goalProgress) {
      bestLexKey = cur.key;
      bestLex = { rotations: cur.rotations, steps: cur.steps };
      break;
    }
    const edges = graph.adjacency.get(cur.nodeId) ?? [];
    for (const edge of edges) {
      const nextProg = advanceProgress(
        edge.toId,
        cur.progress,
        ordered,
        targetSeals,
        sealAtNode,
        targetBitBySeal
      );
      const nRot = cur.rotations + (edge.kind === 'ROTATE' ? 1 : 0);
      const nSteps = cur.steps + (edge.kind === 'WALK' ? 1 : 0);
      const nk = lKey(edge.toId, nextProg);
      const prevBest = lexDist.get(nk);
      if (
        !prevBest ||
        nRot < prevBest.rotations ||
        (nRot === prevBest.rotations && nSteps < prevBest.steps)
      ) {
        lexDist.set(nk, { rotations: nRot, steps: nSteps });
        const collectedSeal = nextProg !== cur.progress ? sealAtNode.get(edge.toId) : undefined;
        lexPrev.set(nk, {
          parentKey: cur.key,
          step: { from: cur.pos, to: edge.to, kind: edge.kind, dir: edge.dir },
          collectedSeal
        });
        lexHeap.push({
          key: nk,
          nodeId: edge.toId,
          pos: edge.to,
          progress: nextProg,
          rotations: nRot,
          steps: nSteps
        });
      }
    }
  }

  if (!bestLex || !bestLexKey) {
    return {
      reachable: false,
      withinBudget: false,
      minimumRotations: Infinity,
      minWalkAtMinRotations: Infinity,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionOrder: [],
      solutionPath: []
    };
  }

  const lexRec = reconstructMissionPath(bestLexKey, lexPrev);

  if (bestLex.rotations > allowedRotations) {
    return {
      reachable: true,
      withinBudget: false,
      minimumRotations: bestLex.rotations,
      minWalkAtMinRotations: bestLex.steps,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionOrder: lexRec.order,
      solutionPath: []
    };
  }

  // If no finite budget cap was provided, Pass 1 already gives the exact solution
  if (!Number.isFinite(allowedRotations)) {
    return {
      reachable: true,
      withinBudget: true,
      minimumRotations: bestLex.rotations,
      minWalkAtMinRotations: bestLex.steps,
      minimumWalkingSteps: bestLex.steps,
      budgetUsedRotations: bestLex.rotations,
      solutionOrder: lexRec.order,
      solutionPath: lexRec.path
    };
  }

  // --- Pass 2: Budgeted Dijkstra minimizing (walkSteps, rotations) within allowedRotations ---
  const bKey = (id: string, prog: number, rot: number) => `${id}|${prog}#${rot}`;
  const budDist = new Map<string, { steps: number; rotations: number }>();
  const budPrev = new Map<
    string,
    { parentKey: string; step: SolutionStep; collectedSeal?: SealId }
  >();
  const budHeap = new MissionMinHeap((a, b) =>
    a.steps !== b.steps ? a.steps - b.steps : a.rotations - b.rotations
  );

  const bStartKey = bKey(startId, initialProgress, 0);
  budDist.set(bStartKey, { steps: 0, rotations: 0 });
  budHeap.push({
    key: bStartKey,
    nodeId: startId,
    pos: start,
    progress: initialProgress,
    rotations: 0,
    steps: 0
  });

  let bestBudKey: string | null = null;
  let bestBud: { steps: number; rotations: number } | null = null;

  while (budHeap.size > 0) {
    const cur = budHeap.pop()!;
    const known = budDist.get(cur.key)!;
    if (
      cur.steps > known.steps ||
      (cur.steps === known.steps && cur.rotations > known.rotations)
    ) {
      continue;
    }
    if (cur.progress === goalProgress) {
      bestBudKey = cur.key;
      bestBud = { steps: cur.steps, rotations: cur.rotations };
      break;
    }
    const edges = graph.adjacency.get(cur.nodeId) ?? [];
    for (const edge of edges) {
      const nRot = cur.rotations + (edge.kind === 'ROTATE' ? 1 : 0);
      if (nRot > allowedRotations) continue;
      const nextProg = advanceProgress(
        edge.toId,
        cur.progress,
        ordered,
        targetSeals,
        sealAtNode,
        targetBitBySeal
      );
      const nSteps = cur.steps + (edge.kind === 'WALK' ? 1 : 0);
      const nk = bKey(edge.toId, nextProg, nRot);
      const prevBest = budDist.get(nk);
      if (
        !prevBest ||
        nSteps < prevBest.steps ||
        (nSteps === prevBest.steps && nRot < prevBest.rotations)
      ) {
        budDist.set(nk, { steps: nSteps, rotations: nRot });
        const collectedSeal = nextProg !== cur.progress ? sealAtNode.get(edge.toId) : undefined;
        budPrev.set(nk, {
          parentKey: cur.key,
          step: { from: cur.pos, to: edge.to, kind: edge.kind, dir: edge.dir },
          collectedSeal
        });
        budHeap.push({
          key: nk,
          nodeId: edge.toId,
          pos: edge.to,
          progress: nextProg,
          rotations: nRot,
          steps: nSteps
        });
      }
    }
  }

  if (!bestBud || !bestBudKey) {
    return {
      reachable: true,
      withinBudget: false,
      minimumRotations: bestLex.rotations,
      minWalkAtMinRotations: bestLex.steps,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionOrder: lexRec.order,
      solutionPath: []
    };
  }

  const budRec = reconstructMissionPath(bestBudKey, budPrev);
  return {
    reachable: true,
    withinBudget: true,
    minimumRotations: bestLex.rotations,
    minWalkAtMinRotations: bestLex.steps,
    minimumWalkingSteps: bestBud.steps,
    budgetUsedRotations: bestBud.rotations,
    solutionOrder: budRec.order,
    solutionPath: budRec.path
  };
}

/** Step-by-step replay verifier for multi-seal mission solution paths */
export function verifyMissionPath(
  input: SolveMissionInput,
  path: readonly SolutionStep[],
  allowedRotations: number
): string[] {
  const errors: string[] = [];
  const graph = buildMazeGraph(input.faces, input.gridSize, input.edgeConnections);
  const sealAtNode = new Map<string, SealId>();
  for (const sid of input.targetSeals) {
    sealAtNode.set(nodeId(input.sealPositions[sid]), sid);
  }

  let cur = input.start;
  let usedRotations = 0;
  const collected = new Set<SealId>(input.alreadyCollected ?? []);
  let nextIdx = 0;
  if (input.ordered) {
    while (nextIdx < input.targetSeals.length && collected.has(input.targetSeals[nextIdx])) {
      nextIdx++;
    }
  }

  const touchCurrent = (pos: FacePosition) => {
    const sid = sealAtNode.get(nodeId(pos));
    if (!sid) return;
    if (input.ordered) {
      if (nextIdx < input.targetSeals.length && input.targetSeals[nextIdx] === sid) {
        collected.add(sid);
        nextIdx++;
      }
    } else {
      collected.add(sid);
    }
  };

  touchCurrent(cur);

  for (let i = 0; i < path.length; i++) {
    const step = path[i];
    if (
      step.from.faceId !== cur.faceId ||
      step.from.row !== cur.row ||
      step.from.col !== cur.col
    ) {
      errors.push(`Step ${i}: discontinuity at ${nodeId(cur)}`);
      break;
    }
    const edges = graph.adjacency.get(nodeId(cur)) ?? [];
    const match = edges.find(
      (e) =>
        e.kind === step.kind &&
        e.dir === step.dir &&
        e.to.faceId === step.to.faceId &&
        e.to.row === step.to.row &&
        e.to.col === step.to.col
    );
    if (!match) {
      errors.push(`Step ${i}: illegal move ${step.kind} ${step.dir} from ${nodeId(cur)}`);
      break;
    }
    if (step.kind === 'ROTATE') usedRotations += 1;
    cur = step.to;
    touchCurrent(cur);
  }

  if (usedRotations > allowedRotations) {
    errors.push(`Used ${usedRotations} rotations > allowed ${allowedRotations}`);
  }
  for (const sid of input.targetSeals) {
    if (!collected.has(sid)) {
      errors.push(`Target seal ${sid} was not collected in replay`);
    }
  }
  if (input.ordered && nextIdx < input.targetSeals.length) {
    errors.push(`Ordered sequence incomplete (${nextIdx}/${input.targetSeals.length})`);
  }

  return errors;
}

/**
 * Live mid-level feasibility check: returns minimum face rotations still needed
 * from the explorer's current position to collect all remaining target seals.
 * Returns `0` when all remaining target seals are reachable on the current face!
 */
export function computeRemainingMinRotations(
  faces: Record<FaceId, FaceDef>,
  gridSize: number,
  edgeConnections: readonly EdgeConnection[],
  sealPositions: Record<SealId, FacePosition>,
  currentPos: FacePosition,
  targetSeals: readonly SealId[],
  ordered: boolean,
  alreadyCollected: readonly SealId[]
): number {
  const res = solveMission({
    faces,
    gridSize,
    edgeConnections,
    sealPositions,
    start: currentPos,
    targetSeals,
    ordered,
    alreadyCollected,
    allowedRotations: Infinity
  });
  return res.reachable ? res.minimumRotations : Infinity;
}
