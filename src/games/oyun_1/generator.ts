import type { Difficulty } from '../../core/game_types';
import { createGridFromLevel, DIR_DELTA, reflectDir, traceBeams } from './ray_engine';
import type { BeamColor, Dir, LevelDef, MirrorOrientation, PlacedCell } from './types';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Cozulebilirligi otomatik olarak dogrulanan sonsuz bolum ureticisi.
 */
export function generateProceduralLevel(difficulty: Difficulty, counter: number): LevelDef {
  const size = difficulty === 'kolay' ? 5 : difficulty === 'orta' ? 6 : 7;
  const targetTurns = difficulty === 'kolay' ? 3 : difficulty === 'orta' ? 4 : 5;
  const darkMode = difficulty === 'zor' && counter % 3 === 0;
  const beamColor: BeamColor = difficulty === 'zor' ? pick([1, 2, 3, 4]) : 3;

  for (let attempt = 0; attempt < 60; attempt++) {
    const built = tryBuildPathLevel(size, targetTurns, beamColor, darkMode, counter, difficulty);
    if (built) return built;
  }

  // Her ihtimale karsi guvenli yedek
  return {
    id: `gen_${counter}`,
    title: `Sonsuz Düzenek #${counter}`,
    size: 5,
    parMoves: 2,
    hint: 'Aynaları çevirerek ışığı kristale ulaştır!',
    cells: [
      { r: 3, c: 0, kind: 'source', dir: 'E', color: 3 },
      { r: 3, c: 3, kind: 'mirror', orientation: '\\' },
      { r: 1, c: 3, kind: 'mirror', orientation: '\\' },
      { r: 1, c: 4, kind: 'crystal', color: 3 },
      { r: 2, c: 1, kind: 'block' }
    ]
  };
}

function tryBuildPathLevel(
  size: number,
  targetTurns: number,
  beamColor: BeamColor,
  darkMode: boolean,
  counter: number,
  difficulty: Difficulty
): LevelDef | null {
  const used = new Set<string>();
  const pathCells: { r: number; c: number }[] = [];
  const cells: PlacedCell[] = [];

  // Sol kenardan saga dogru basla
  const startR = randInt(0, size - 1);
  let r = startR;
  let c = 0;
  let dir: Dir = 'E';

  used.add(`${r},${c}`);
  cells.push({ r, c, kind: 'source', dir, color: beamColor });

  const mirrorIndices: number[] = [];

  for (let turn = 0; turn <= targetTurns; turn++) {
    const { dr, dc } = DIR_DELTA[dir];
    const maxDist = size - 1;
    const validStops: { nr: number; nc: number; steps: { r: number; c: number }[] }[] = [];

    const stepsSoFar: { r: number; c: number }[] = [];
    for (let dist = 1; dist <= maxDist; dist++) {
      const nr = r + dr * dist;
      const nc = c + dc * dist;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) break;
      if (used.has(`${nr},${nc}`)) break;
      stepsSoFar.push({ r: nr, c: nc });
      if (dist >= 1) {
        validStops.push({ nr, nc, steps: [...stepsSoFar] });
      }
    }

    if (validStops.length === 0) return null;

    // Daha uzun ve ferah adimlari tercih et
    const chosen = validStops[randInt(Math.floor(validStops.length / 3), validStops.length - 1)];
    for (const s of chosen.steps) {
      used.add(`${s.r},${s.c}`);
      pathCells.push(s);
    }

    r = chosen.nr;
    c = chosen.nc;

    if (turn === targetTurns) {
      cells.push({ r, c, kind: 'crystal', color: beamColor });
    } else {
      const candidateOrientations: MirrorOrientation[] = ['/', '\\'];
      const validOrients = candidateOrientations.filter((orient) => {
        const nextD = reflectDir(dir, orient);
        const nd = DIR_DELTA[nextD];
        const tr = r + nd.dr;
        const tc = c + nd.dc;
        return tr >= 0 && tr < size && tc >= 0 && tc < size && !used.has(`${tr},${tc}`);
      });

      if (validOrients.length === 0) return null;
      const chosenOrient = pick(validOrients);
      mirrorIndices.push(cells.length);
      cells.push({ r, c, kind: 'mirror', orientation: chosenOrient });
      dir = reflectDir(dir, chosenOrient);
    }
  }

  // Yol uzerinde bos bir hucreye bonus yildiz koy
  const occupiedKeys = new Set(cells.map((x) => `${x.r},${x.c}`));
  const freePathSpots = pathCells.filter((p) => !occupiedKeys.has(`${p.r},${p.c}`));
  if (freePathSpots.length > 0) {
    const starSpot = pick(freePathSpots);
    cells.push({ r: starSpot.r, c: starSpot.c, kind: 'star' });
    occupiedKeys.add(`${starSpot.r},${starSpot.c}`);
  }

  // Yol disina birkaç engel blogu yerlestir
  const blockCount = difficulty === 'kolay' ? 2 : difficulty === 'orta' ? 4 : 5;
  let placedBlocks = 0;
  for (let tries = 0; tries < 40 && placedBlocks < blockCount; tries++) {
    const br = randInt(0, size - 1);
    const bc = randInt(0, size - 1);
    if (!used.has(`${br},${bc}`)) {
      used.add(`${br},${bc}`);
      cells.push({ r: br, c: bc, kind: 'block' });
      placedBlocks += 1;
    }
  }

  // 1) Cozum durumunu dogrula
  const solvedLevel: LevelDef = {
    id: `gen_${counter}`,
    title: `Sonsuz Düzenek #${counter}`,
    size,
    parMoves: mirrorIndices.length,
    darkMode,
    hint: darkMode
      ? 'Karanlık Mod! Aynaları zihninde hesapla ve Işığı Gönder butonuna bas.'
      : 'Aynalara dokunarak ışığı kristale ulaştır!',
    cells: cells.map((item) => ({ ...item }))
  };

  const verifySolved = traceBeams(createGridFromLevel(solvedLevel));
  if (!verifySolved.solved) return null;

  // 2) Aynalarin yonlerini karistir (en az 2 ayna bozulsun)
  let scrambledCount = 0;
  const scrambledCells = cells.map((item, idx) => {
    if (mirrorIndices.includes(idx)) {
      const shouldFlip = Math.random() < 0.78 || scrambledCount < 2;
      if (shouldFlip) {
        scrambledCount += 1;
        return {
          ...item,
          orientation: (item.orientation === '/' ? '\\' : '/') as MirrorOrientation
        };
      }
    }
    return { ...item };
  });

  const playableLevel: LevelDef = {
    ...solvedLevel,
    parMoves: Math.max(1, scrambledCount),
    cells: scrambledCells
  };

  // 3) Baslangicta zaten cozulu olmadigini dogrula
  const verifyStart = traceBeams(createGridFromLevel(playableLevel));
  if (verifyStart.solved) return null;

  return playableLevel;
}
