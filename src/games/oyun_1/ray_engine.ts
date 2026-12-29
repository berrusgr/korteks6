import type {
  BeamColor,
  BeamSegment,
  CellState,
  Dir,
  LevelDef,
  MirrorOrientation,
  TraceResult
} from './types';

export const DIR_DELTA: Record<Dir, { dr: number; dc: number }> = {
  N: { dr: -1, dc: 0 },
  E: { dr: 0, dc: 1 },
  S: { dr: 1, dc: 0 },
  W: { dr: 0, dc: -1 }
};

export function reflectDir(dir: Dir, orientation: MirrorOrientation): Dir {
  if (orientation === '/') {
    switch (dir) {
      case 'N':
        return 'E';
      case 'E':
        return 'N';
      case 'S':
        return 'W';
      case 'W':
        return 'S';
    }
  } else {
    switch (dir) {
      case 'N':
        return 'W';
      case 'W':
        return 'N';
      case 'S':
        return 'E';
      case 'E':
        return 'S';
    }
  }
}

export function createGridFromLevel(level: LevelDef): CellState[][] {
  const grid: CellState[][] = Array.from({ length: level.size }, () =>
    Array.from({ length: level.size }, () => ({ kind: 'empty' as const }))
  );

  for (const cell of level.cells) {
    if (cell.r >= 0 && cell.r < level.size && cell.c >= 0 && cell.c < level.size) {
      grid[cell.r][cell.c] = {
        kind: cell.kind,
        dir: cell.dir,
        color: cell.color,
        orientation: cell.orientation,
        fixed: cell.fixed,
        fragile: cell.fragile,
        used: false
      };
    }
  }

  return grid;
}

export function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

interface RayJob {
  r: number;
  c: number;
  dir: Dir;
  color: BeamColor;
}

export function traceBeams(grid: CellState[][]): TraceResult {
  const size = grid.length;
  const segments: BeamSegment[] = [];
  const crystalColors = new Map<string, number>();
  const collectedStars = new Set<string>();
  const visited = new Set<string>();
  const queue: RayJob[] = [];

  let totalCrystals = 0;
  let totalStars = 0;

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = grid[r][c];
      if (cell.kind === 'source' && cell.dir) {
        queue.push({
          r,
          c,
          dir: cell.dir,
          color: cell.color ?? 3
        });
      } else if (cell.kind === 'crystal') {
        totalCrystals += 1;
      } else if (cell.kind === 'star') {
        totalStars += 1;
      }
    }
  }

  let safetySteps = 0;
  const MAX_STEPS = size * size * 16;

  while (queue.length > 0 && safetySteps < MAX_STEPS) {
    safetySteps += 1;
    const job = queue.shift()!;
    const stateKey = `${job.r},${job.c},${job.dir},${job.color}`;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    const { dr, dc } = DIR_DELTA[job.dir];
    const nr = job.r + dr;
    const nc = job.c + dc;

    // Izgara sinirina ulasildiysa kenara kadar ciz ve dur
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
      segments.push({
        r1: job.r,
        c1: job.c,
        r2: job.r + dr * 0.5,
        c2: job.c + dc * 0.5,
        color: job.color
      });
      continue;
    }

    const target = grid[nr][nc];

    // Tas blok isigi kenarinda durdurur
    if (target.kind === 'block') {
      segments.push({
        r1: job.r,
        c1: job.c,
        r2: job.r + dr * 0.5,
        c2: job.c + dc * 0.5,
        color: job.color
      });
      continue;
    }

    // Bir sonraki hucrenin merkezine kadar ciz
    segments.push({
      r1: job.r,
      c1: job.c,
      r2: nr,
      c2: nc,
      color: job.color
    });

    switch (target.kind) {
      case 'empty':
        queue.push({ r: nr, c: nc, dir: job.dir, color: job.color });
        break;

      case 'star':
        collectedStars.add(cellKey(nr, nc));
        queue.push({ r: nr, c: nc, dir: job.dir, color: job.color });
        break;

      case 'filter': {
        const nextColor = target.color ?? job.color;
        queue.push({ r: nr, c: nc, dir: job.dir, color: nextColor });
        break;
      }

      case 'mirror': {
        const orient = target.orientation ?? '/';
        const nextDir = reflectDir(job.dir, orient);
        queue.push({ r: nr, c: nc, dir: nextDir, color: job.color });
        break;
      }

      case 'splitter': {
        const orient = target.orientation ?? '/';
        const reflectedDir = reflectDir(job.dir, orient);
        // Duz devam eden isin + 90 derece yansiyan isin
        queue.push({ r: nr, c: nc, dir: job.dir, color: job.color });
        queue.push({ r: nr, c: nc, dir: reflectedDir, color: job.color });
        break;
      }

      case 'crystal': {
        const k = cellKey(nr, nc);
        const prev = crystalColors.get(k) ?? 0;
        crystalColors.set(k, prev | job.color);
        // Kristal isigi emer (icerisinden gecmez)
        break;
      }

      case 'source':
        // Baska bir kaynak bloguna carpinca durur
        break;
    }
  }

  const litCrystals = new Set<string>();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = grid[r][c];
      if (cell.kind === 'crystal') {
        const k = cellKey(r, c);
        const received = crystalColors.get(k) ?? 0;
        const required = cell.color ?? 3;
        if (received === required) {
          litCrystals.add(k);
        }
      }
    }
  }

  return {
    segments,
    crystalColors,
    litCrystals,
    totalCrystals,
    collectedStars,
    totalStars,
    solved: totalCrystals > 0 && litCrystals.size === totalCrystals
  };
}
