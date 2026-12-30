/** Deterministic Mulberry32 PRNG (no global Math.random side effects) */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Returns float in [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Inclusive integer in [min, max] */
  int(min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Pick random element from non-empty array */
  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  /** In-place Fisher-Yates shuffle returning the array */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }
}

/** Combine base seed and attempt index deterministically */
export function deriveAttemptSeed(baseSeed: number, attempt: number): number {
  let h = (baseSeed >>> 0) ^ Math.imul((attempt + 1) >>> 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Generate a fresh integer seed for new game sessions */
export function createRandomSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 900000) + 100000;
  }
  return Math.floor(((Date.now() % 900000) + 100000) % 999999);
}

/** Fast structural hash string for uniqueness testing across seeds */
export function computeMazeSignature(faceRows: readonly string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const joined = faceRows.join('|');
  for (let i = 0; i < joined.length; i++) {
    const c = joined.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (Math.imul(h2, 31) + c) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}
