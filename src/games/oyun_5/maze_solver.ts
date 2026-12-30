import { buildMazeGraph, nodeId } from './maze_graph';
import type {
  EdgeConnection,
  FaceDef,
  FaceId,
  FacePosition,
  SolutionStep,
  SolveResult
} from './types';

interface MinHeapNode {
  key: string;
  nodeId: string;
  pos: FacePosition;
  rotations: number;
  steps: number;
}

/** Tiny binary min-heap keyed by custom comparator */
class BinaryMinHeap<T> {
  private data: T[] = [];
  constructor(private compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.data.length;
  }

  push(item: T): void {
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

  pop(): T | undefined {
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

function reconstructPath(
  endKey: string,
  prev: Map<string, { parentKey: string; step: SolutionStep }>
): SolutionStep[] {
  const steps: SolutionStep[] = [];
  let cur = endKey;
  while (prev.has(cur)) {
    const entry = prev.get(cur)!;
    steps.push(entry.step);
    cur = entry.parentKey;
  }
  steps.reverse();
  return steps;
}

/**
 * Exact 3-metric cube maze solver on the unified 6-face graph:
 * - A: `minimumRotations` (WALK cost = 0, ROTATE cost = 1)
 * - B: `minWalkAtMinRotations` (lexicographic: minimize (rotations, steps))
 * - C: `minimumWalkingSteps` + `budgetUsedRotations` within `allowedRotations`
 *      (state = (nodeId, rotationsUsed) minimizing steps, tie-broken by rotations)
 *
 * Cross-face transitions are NOT counted as walking steps.
 */
export function solveMaze(
  faces: Record<FaceId, FaceDef>,
  gridSize: number,
  edgeConnections: readonly EdgeConnection[],
  start: FacePosition,
  target: FacePosition,
  allowedRotations: number
): SolveResult {
  const graph = buildMazeGraph(faces, gridSize, edgeConnections);
  const startId = nodeId(start);
  const targetId = nodeId(target);

  if (!graph.nodes.has(startId) || !graph.nodes.has(targetId)) {
    return {
      reachable: false,
      withinBudget: false,
      minimumRotations: Infinity,
      minWalkAtMinRotations: Infinity,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionPath: [],
      minRotationPath: []
    };
  }

  // --- Pass 1: Lexicographic Dijkstra minimizing (rotations, walkSteps) -> A & B ---
  const lexDist = new Map<string, { rotations: number; steps: number }>();
  const lexPrev = new Map<string, { parentKey: string; step: SolutionStep }>();
  const lexHeap = new BinaryMinHeap<MinHeapNode>((a, b) =>
    a.rotations !== b.rotations ? a.rotations - b.rotations : a.steps - b.steps
  );

  lexDist.set(startId, { rotations: 0, steps: 0 });
  lexHeap.push({ key: startId, nodeId: startId, pos: start, rotations: 0, steps: 0 });

  let bestMinRot: { rotations: number; steps: number } | null = null;
  while (lexHeap.size > 0) {
    const cur = lexHeap.pop()!;
    const known = lexDist.get(cur.key)!;
    if (cur.rotations > known.rotations || (cur.rotations === known.rotations && cur.steps > known.steps)) {
      continue;
    }
    if (cur.nodeId === targetId) {
      bestMinRot = { rotations: cur.rotations, steps: cur.steps };
      break;
    }
    const edges = graph.adjacency.get(cur.nodeId) ?? [];
    for (const edge of edges) {
      const nRot = cur.rotations + (edge.kind === 'ROTATE' ? 1 : 0);
      const nSteps = cur.steps + (edge.kind === 'WALK' ? 1 : 0);
      const prevBest = lexDist.get(edge.toId);
      if (
        !prevBest ||
        nRot < prevBest.rotations ||
        (nRot === prevBest.rotations && nSteps < prevBest.steps)
      ) {
        lexDist.set(edge.toId, { rotations: nRot, steps: nSteps });
        lexPrev.set(edge.toId, {
          parentKey: cur.key,
          step: { from: cur.pos, to: edge.to, kind: edge.kind, dir: edge.dir }
        });
        lexHeap.push({ key: edge.toId, nodeId: edge.toId, pos: edge.to, rotations: nRot, steps: nSteps });
      }
    }
  }

  if (!bestMinRot) {
    return {
      reachable: false,
      withinBudget: false,
      minimumRotations: Infinity,
      minWalkAtMinRotations: Infinity,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionPath: [],
      minRotationPath: []
    };
  }

  const minRotationPath = reconstructPath(targetId, lexPrev);

  if (bestMinRot.rotations > allowedRotations) {
    return {
      reachable: true,
      withinBudget: false,
      minimumRotations: bestMinRot.rotations,
      minWalkAtMinRotations: bestMinRot.steps,
      minimumWalkingSteps: Infinity,
      budgetUsedRotations: Infinity,
      solutionPath: [],
      minRotationPath
    };
  }

  // --- Pass 2: Budgeted Dijkstra minimizing (walkSteps, rotations) for rotations <= allowedRotations -> C ---
  const bKey = (id: string, rot: number) => `${id}#${rot}`;
  const budDist = new Map<string, { steps: number; rotations: number }>();
  const budPrev = new Map<string, { parentKey: string; step: SolutionStep }>();
  const budHeap = new BinaryMinHeap<MinHeapNode>((a, b) =>
    a.steps !== b.steps ? a.steps - b.steps : a.rotations - b.rotations
  );

  const startKey = bKey(startId, 0);
  budDist.set(startKey, { steps: 0, rotations: 0 });
  budHeap.push({ key: startKey, nodeId: startId, pos: start, rotations: 0, steps: 0 });

  let bestBudKey: string | null = null;
  let bestBudResult: { steps: number; rotations: number } | null = null;

  while (budHeap.size > 0) {
    const cur = budHeap.pop()!;
    const known = budDist.get(cur.key)!;
    if (cur.steps > known.steps || (cur.steps === known.steps && cur.rotations > known.rotations)) {
      continue;
    }
    if (cur.nodeId === targetId) {
      bestBudKey = cur.key;
      bestBudResult = { steps: cur.steps, rotations: cur.rotations };
      break;
    }
    const edges = graph.adjacency.get(cur.nodeId) ?? [];
    for (const edge of edges) {
      const nRot = cur.rotations + (edge.kind === 'ROTATE' ? 1 : 0);
      if (nRot > allowedRotations) continue;
      const nSteps = cur.steps + (edge.kind === 'WALK' ? 1 : 0);
      const nk = bKey(edge.toId, nRot);
      const prevBest = budDist.get(nk);
      if (
        !prevBest ||
        nSteps < prevBest.steps ||
        (nSteps === prevBest.steps && nRot < prevBest.rotations)
      ) {
        budDist.set(nk, { steps: nSteps, rotations: nRot });
        budPrev.set(nk, {
          parentKey: cur.key,
          step: { from: cur.pos, to: edge.to, kind: edge.kind, dir: edge.dir }
        });
        budHeap.push({ key: nk, nodeId: edge.toId, pos: edge.to, rotations: nRot, steps: nSteps });
      }
    }
  }

  const solutionPath = bestBudKey ? reconstructPath(bestBudKey, budPrev) : [];

  return {
    reachable: true,
    withinBudget: bestBudResult !== null,
    minimumRotations: bestMinRot.rotations,
    minWalkAtMinRotations: bestMinRot.steps,
    minimumWalkingSteps: bestBudResult ? bestBudResult.steps : Infinity,
    budgetUsedRotations: bestBudResult ? bestBudResult.rotations : Infinity,
    solutionPath,
    minRotationPath
  };
}

/** Step-by-step replay validator checking a computed path against real movement & portal rules */
export function verifySolutionPath(
  faces: Record<FaceId, FaceDef>,
  gridSize: number,
  edgeConnections: readonly EdgeConnection[],
  start: FacePosition,
  target: FacePosition,
  path: readonly SolutionStep[],
  allowedRotations: number
): string[] {
  const errors: string[] = [];
  const graph = buildMazeGraph(faces, gridSize, edgeConnections);

  let cur = start;
  let usedRotations = 0;

  for (let i = 0; i < path.length; i++) {
    const step = path[i];
    if (
      step.from.faceId !== cur.faceId ||
      step.from.row !== cur.row ||
      step.from.col !== cur.col
    ) {
      errors.push(`Step ${i}: discontinuity from (${cur.faceId}:${cur.row},${cur.col}) to (${step.from.faceId}:${step.from.row},${step.from.col})`);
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
      errors.push(`Step ${i}: illegal ${step.kind} move ${step.dir} from ${nodeId(cur)} to ${nodeId(step.to)}`);
      break;
    }
    if (step.kind === 'ROTATE') usedRotations += 1;
    cur = step.to;
  }

  if (cur.faceId !== target.faceId || cur.row !== target.row || cur.col !== target.col) {
    errors.push(`Solution ends at ${nodeId(cur)}, expected target ${nodeId(target)}`);
  }
  if (usedRotations > allowedRotations) {
    errors.push(`Solution uses ${usedRotations} rotations > allowed ${allowedRotations}`);
  }

  return errors;
}
