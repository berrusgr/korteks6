import type { Difficulty } from '../../core/game_types';
import { createGridFromLevel, DIR_DELTA, reflectDir, traceBeams } from './ray_engine';
import type { BeamColor, Dir, LevelDef, MirrorOrientation, PlacedCell } from './types';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function solveMinMoves(level: LevelDef): { minMoves: number; totalRotatable: number; flipAllSolved: boolean } {
  const baseGrid = createGridFromLevel(level);
  const rotatable: { r: number; c: number; orig: MirrorOrientation }[] = [];

  for (let r = 0; r < level.size; r++) {
    for (let c = 0; c < level.size; c++) {
      const cell = baseGrid[r][c];
      if ((cell.kind === 'mirror' && !cell.fixed) || cell.kind === 'splitter') {
        rotatable.push({ r, c, orig: cell.orientation ?? '/' });
      }
    }
  }

  const totalRotatable = rotatable.length;
  if (totalRotatable > 10) {
    return { minMoves: Infinity, totalRotatable, flipAllSolved: false };
  }

  const allMask = (1 << totalRotatable) - 1;
  let minMoves = Infinity;
  let flipAllSolved = false;

  for (let mask = 0; mask <= allMask; mask++) {
    const g = createGridFromLevel(level);
    let flips = 0;
    for (let i = 0; i < totalRotatable; i++) {
      if (mask & (1 << i)) {
        const { r, c, orig } = rotatable[i];
        g[r][c].orientation = orig === '/' ? '\\' : '/';
        flips += 1;
      }
    }

    if (traceBeams(g).solved) {
      if (mask === allMask) {
        flipAllSolved = true;
      }
      if (flips < minMoves) {
        minMoves = flips;
      }
    }
  }

  return { minMoves, totalRotatable, flipAllSolved };
}

/**
 * Cozulebilirligi otomatik olarak dogrulanan, tuzak aynali ve aktif engelli sonsuz bolum ureticisi.
 */
export function generateProceduralLevel(difficulty: Difficulty, counter: number): LevelDef {
  const size = difficulty === 'kolay' ? 5 : difficulty === 'orta' ? 6 : 7;
  const targetTurns = difficulty === 'kolay' ? 3 : difficulty === 'orta' ? 4 : 5;
  const darkMode = difficulty === 'zor' && counter % 3 === 0;
  const beamColor: BeamColor = difficulty === 'zor' ? pick([1, 2, 3, 4]) : 3;

  for (let attempt = 0; attempt < 100; attempt++) {
    const built = tryBuildPathLevel(size, targetTurns, beamColor, darkMode, counter, difficulty);
    if (built) return built;
  }

  // Her ihtimale karsi tuzak aynali, dogru duran aynali ve aktif engelli guvenli yedek
  return {
    id: `gen_${counter}`,
    title: `Sonsuz Düzenek #${counter}`,
    size: 5,
    parMoves: 2,
    hint: 'Bazı aynalar zaten doğru yönde! Işığı kayalara çarptırmadan elmasa ulaştır.',
    cells: [
      { r: 2, c: 0, kind: 'source', dir: 'E', color: 3 },
      { r: 2, c: 2, kind: 'mirror', orientation: '\\' },
      { r: 0, c: 2, kind: 'mirror', orientation: '/' },
      { r: 0, c: 4, kind: 'mirror', orientation: '/' },
      { r: 4, c: 2, kind: 'mirror', orientation: '\\' },
      { r: 3, c: 4, kind: 'crystal', color: 3 },
      { r: 4, c: 4, kind: 'block' },
      { r: 2, c: 3, kind: 'block' },
      { r: 0, c: 0, kind: 'block' }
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
  const cells: PlacedCell[] = [];
  const mirrorIncomingDir: Dir[] = [];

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
      validStops.push({ nr, nc, steps: [...stepsSoFar] });
    }

    if (validStops.length === 0) return null;

    // Daha uzun ve ferah adimlari tercih et
    const chosen = validStops[randInt(Math.floor(validStops.length / 3), validStops.length - 1)];
    for (const s of chosen.steps) {
      used.add(`${s.r},${s.c}`);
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
      mirrorIncomingDir.push(dir);
      cells.push({ r, c, kind: 'mirror', orientation: chosenOrient });
      dir = reflectDir(dir, chosenOrient);
    }
  }

  if (mirrorIndices.length < 3) return null;

  // 1) Cozum yolundaki aynalarin tamamini degil, yalnizca bir kismini boz (en az 1 tanesi dogru kalsin!)
  const maxFlips = mirrorIndices.length - 1;
  const desiredFlips = randInt(2, Math.max(2, maxFlips));
  const shuffledOrder = [...mirrorIndices.keys()].sort(() => Math.random() - 0.5);
  const flippedSet = new Set<number>(shuffledOrder.slice(0, desiredFlips));

  const playableCells: PlacedCell[] = cells.map((item) => ({ ...item }));
  for (const pos of flippedSet) {
    const cellIdx = mirrorIndices[pos];
    const orig = playableCells[cellIdx].orientation ?? '/';
    playableCells[cellIdx].orientation = orig === '/' ? '\\' : '/';
  }

  // 2) Bozulan aynalarin yanlis yansima yonu boyunca engel bloklari ve tuzak ayna yerlestir
  const decoyTarget = difficulty === 'kolay' ? 1 : 2;
  let placedDecoys = 0;
  let placedBlocks = 0;
  const blockTarget = difficulty === 'kolay' ? 3 : difficulty === 'orta' ? 4 : 5;

  for (const pos of flippedSet) {
    const cellIdx = mirrorIndices[pos];
    const mCell = playableCells[cellIdx];
    const inDir = mirrorIncomingDir[pos];
    const wrongOutDir = reflectDir(inDir, mCell.orientation ?? '/');
    const { dr, dc } = DIR_DELTA[wrongOutDir];

    // Yanlis isinin 1-2 kare ilerisine bir blok (veya bosluk uygunsa tuzak ayna) koy
    const dist1R = mCell.r + dr;
    const dist1C = mCell.c + dc;
    const dist2R = mCell.r + dr * 2;
    const dist2C = mCell.c + dc * 2;

    if (
      placedBlocks < blockTarget &&
      dist2R >= 0 &&
      dist2R < size &&
      dist2C >= 0 &&
      dist2C < size &&
      !used.has(`${dist2R},${dist2C}`)
    ) {
      used.add(`${dist2R},${dist2C}`);
      playableCells.push({ r: dist2R, c: dist2C, kind: 'block' });
      placedBlocks += 1;
    } else if (
      placedBlocks < blockTarget &&
      dist1R >= 0 &&
      dist1R < size &&
      dist1C >= 0 &&
      dist1C < size &&
      !used.has(`${dist1R},${dist1C}`)
    ) {
      used.add(`${dist1R},${dist1C}`);
      playableCells.push({ r: dist1R, c: dist1C, kind: 'block' });
      placedBlocks += 1;
    }
  }

  // Kalan tuzak aynalari bos hucrelere ekle
  for (let tries = 0; tries < 40 && placedDecoys < decoyTarget; tries++) {
    const dr = randInt(0, size - 1);
    const dc = randInt(0, size - 1);
    if (!used.has(`${dr},${dc}`)) {
      used.add(`${dr},${dc}`);
      playableCells.push({
        r: dr,
        c: dc,
        kind: 'mirror',
        orientation: pick(['/', '\\'])
      });
      placedDecoys += 1;
    }
  }

  // Eksik kalan engel bloklarini bos hucrelere serpiştir
  for (let tries = 0; tries < 40 && placedBlocks < blockTarget; tries++) {
    const br = randInt(0, size - 1);
    const bc = randInt(0, size - 1);
    if (!used.has(`${br},${bc}`)) {
      used.add(`${br},${bc}`);
      playableCells.push({ r: br, c: bc, kind: 'block' });
      placedBlocks += 1;
    }
  }

  const candidate: LevelDef = {
    id: `gen_${counter}`,
    title: `Sonsuz Düzenek #${counter}`,
    size,
    parMoves: desiredFlips,
    darkMode,
    hint: darkMode
      ? 'Karanlık Mod! Engelleri ve tuzak aynaları hesapla, sonra Işığı Gönder.'
      : 'Bazı aynalar zaten doğru yönde! Işığı kayalara çarptırmadan elmasa ulaştır.',
    cells: playableCells
  };

  // 3) Baslangicta cozulu olmamali
  const startTrace = traceBeams(createGridFromLevel(candidate));
  if (startTrace.solved) return null;

  // 4) Kesin cozucuyle minimum hamleyi ve tum aynalari cevirmenin COZUM OLMADIGINI dogrula
  const { minMoves, totalRotatable, flipAllSolved } = solveMinMoves(candidate);
  if (minMoves === Infinity || minMoves < 2 || minMoves >= totalRotatable || flipAllSolved) {
    return null;
  }

  candidate.parMoves = minMoves;
  return candidate;
}
